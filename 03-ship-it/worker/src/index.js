// What's On: the server.
//
// A Cloudflare Worker that does the one thing the site can't do from a
// browser: send email. JSONPad tells it what happened, with signed webhooks,
// and it emails whoever needs to know:
//
//   POST /jsonpad   your account's webhook (chapters 3, 4 and 6):
//                   a new event, an RSVP, an event hidden by reports
//   POST /identity  the identity group's token delivery (chapter 5):
//                   password reset and email verification links
//
// It never talks to JSONPad itself, so it needs no API token: everything it
// needs is in the webhook.
//
// Settings (wrangler.toml, and `wrangler secret put` for the secrets):
//   SITE_URL                 the site's address, for links in emails
//   ADMIN_EMAIL              where your own notifications go
//   EMAIL_FROM               optional: who emails come from
//   JSONPAD_WEBHOOK_SECRET   the webhook's signing secret (secret)
//   JSONPAD_IDENTITY_SECRET  the identity group's signing secret (secret)
//   RESEND_API_KEY           optional: without it, emails are only logged
//   SEEN                     a KV namespace, to handle each event once

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);

    if (request.method === 'POST' && pathname === '/jsonpad') {
      return receive(request, env, env.JSONPAD_WEBHOOK_SECRET, onAccountEvent);
    }

    if (request.method === 'POST' && pathname === '/identity') {
      return receive(request, env, env.JSONPAD_IDENTITY_SECRET, onIdentityEvent);
    }

    // A POST anywhere else is almost always a webhook with the wrong URL. Say
    // so in the log: `wrangler tail` shows a 404 as "Ok" (the Worker didn't
    // crash), so it would otherwise be easy to miss
    if (request.method === 'POST') {
      console.log(`Nothing here for POST ${pathname}: webhook URLs end in /jsonpad or /identity`);
    }
    return new Response('Not found', { status: 404 });
  },
};

// -----------------------------------------------------------------------------
// Receiving a webhook
// -----------------------------------------------------------------------------

async function receive(request, env, secret, handle) {
  // The signature is over the exact bytes JSONPad sent, so read the body as
  // text before parsing it
  const body = await request.text();

  if (!(await verify(body, request.headers.get('x-jsonpad-signature'), secret))) {
    return new Response('Bad signature', { status: 401 });
  }

  const event = JSON.parse(body);

  // The dashboard's "Send ping" and "Send test" buttons
  if (event.type === 'ping') {
    return new Response(null, { status: 204 });
  }

  // A delivery can arrive twice (a retry after a timeout, say), with the same
  // id. Remember each id for two days, and only handle it the first time
  if (await env.SEEN.get(event.id)) {
    return new Response(null, { status: 204 });
  }

  // If this fails (the email service is down, say), we answer 500 and JSONPad
  // tries again later. Only a handled event is remembered
  try {
    await handle(event, env);
  } catch (error) {
    console.error(`Couldn't handle ${event.type} ${event.id}: ${error.message}`);
    return new Response(null, { status: 500 });
  }
  await env.SEEN.put(event.id, new Date().toISOString(), {
    expirationTtl: 2 * 24 * 60 * 60,
  });

  return new Response(null, { status: 204 });
}

// x-jsonpad-signature is "t=<timestamp>,v1=<signature>": the hex HMAC-SHA256
// of "<timestamp>.<body>", with the signing secret as the key
async function verify(body, header, secret) {
  const [, timestamp, signature] =
    (header ?? '').match(/^t=(\d+),v1=([0-9a-f]{64})$/) ?? [];
  if (!signature || !secret) {
    return false;
  }

  // Refuse old deliveries, so a copied request can't be replayed later
  if (Math.abs(Date.now() / 1000 - Number(timestamp)) > 5 * 60) {
    return false;
  }

  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['verify']
  );

  // crypto.subtle.verify compares in constant time
  return crypto.subtle.verify(
    'HMAC',
    key,
    new Uint8Array(signature.match(/../g).map(byte => parseInt(byte, 16))),
    new TextEncoder().encode(`${timestamp}.${body}`)
  );
}

// -----------------------------------------------------------------------------
// What happened, and who to tell
// -----------------------------------------------------------------------------

async function onAccountEvent(event, env) {
  // Chapter 3: someone posted an event
  if (event.type === 'item.created' && event.data.list.pathName === 'whats-on-events') {
    const { data, identity } = event.data.item;
    return sendEmail(env, {
      to: env.ADMIN_EMAIL,
      subject: `New event: ${data.title}`,
      html: `
        <p><strong>${escape(identity?.displayName ?? 'Someone')}</strong> posted
          <a href="${eventUrl(env, data.slug)}">${escape(data.title)}</a>,
          on ${escape(formatDate(data.startsAt))}.</p>
        <p>Contact: ${escape(data.contactEmail)}</p>`,
    });
  }

  if (event.type !== 'flow.emit') {
    return;
  }

  const { payload } = event.data;

  // Chapter 4: the RSVP flow tells us who's going
  if (payload.kind === 'rsvp') {
    const { change, event: what, name, guests, attendees, capacity } = payload;
    const subjects = {
      new: `${name} is going to ${what.title}`,
      changed: `${name} changed their RSVP to ${what.title}`,
      cancelled: `${name} can't make it to ${what.title} any more`,
    };
    const party = guests ? `${name} and ${guests} ${guests === 1 ? 'guest' : 'guests'}` : name;

    return sendEmail(env, {
      to: what.contactEmail,
      subject: subjects[change],
      html: `
        <p>${change === 'cancelled'
          ? `${escape(name)} has cancelled their RSVP.`
          : `${escape(party)} ${change === 'new' ? 'will be there' : 'will be there now'}.`}</p>
        <p>${attendees} ${attendees === 1 ? 'person is' : 'people are'} going to
          <a href="${eventUrl(env, what.slug)}">${escape(what.title)}</a>${
            capacity ? `, out of ${capacity}` : ''}.</p>`,
    });
  }

  // Chapter 6: the moderation flow hid an event
  if (payload.kind === 'hidden') {
    const { event: what, reports, reasons } = payload;
    return sendEmail(env, {
      to: env.ADMIN_EMAIL,
      subject: `Hidden after ${reports} reports: ${what.title}`,
      html: `
        <p><a href="${eventUrl(env, what.slug)}">${escape(what.title)}</a> was
          reported ${reports} times (${escape(reasons.join(', '))}), so it's
          hidden until you look at it.</p>
        <p>To list it again:</p>
        <pre>jsonpad items data set whats-on-events ${escape(what.id)} --data '{"status": "listed"}'</pre>`,
    });
  }
}

// Chapter 5: links for resetting a password and verifying an email address
async function onIdentityEvent(event, env) {
  const { identity } = event.data;
  const name = escape(identity.displayName ?? identity.name);

  if (event.type === 'identity.password-reset-requested') {
    const link = `${env.SITE_URL}/#/reset?token=${encodeURIComponent(event.data.resetToken)}`;
    return sendEmail(env, {
      to: identity.email,
      subject: "Reset your What's On password",
      html: `
        <p>Hi ${name},</p>
        <p><a href="${link}">Choose a new password</a>. The link works once,
          for an hour.</p>
        <p>If you didn't ask for this, ignore this email: nothing changes.</p>`,
    });
  }

  if (event.type === 'identity.email-verification-requested') {
    const link = `${env.SITE_URL}/#/verify?token=${encodeURIComponent(event.data.verificationToken)}`;
    return sendEmail(env, {
      to: identity.email,
      subject: "Confirm your email address for What's On",
      html: `
        <p>Hi ${name},</p>
        <p><a href="${link}">Confirm this is your email address</a>.</p>`,
    });
  }
}

// -----------------------------------------------------------------------------
// Sending email
// -----------------------------------------------------------------------------

async function sendEmail(env, { to, subject, html }) {
  // No email service yet? Log it instead: `npx wrangler tail` shows it
  if (!env.RESEND_API_KEY) {
    console.log(`Email to ${to}: ${subject}\n${plainText(html)}`);
    return;
  }

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: env.EMAIL_FROM ?? "What's On <onboarding@resend.dev>",
      to,
      subject,
      html,
    }),
  });

  // Throwing makes us answer 500, so JSONPad delivers the event again later
  if (!response.ok) {
    throw new Error(`Resend: ${response.status} ${await response.text()}`);
  }
}

// An email's HTML as readable text, for the log: a line per paragraph, and
// each link's address after its text, so you can open it from the log
function plainText(html) {
  return html
    .replace(/\s+/g, ' ')
    .replace(/<a href="([^"]*)">(.*?)<\/a>/g, '$2 ($1)')
    .replace(/<\/(p|pre)>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&(amp|lt|gt|quot|#39);/g, (_, entity) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" })[entity])
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean)
    .join('\n');
}

function eventUrl(env, slug) {
  return `${env.SITE_URL}/#/e/${encodeURIComponent(slug)}`;
}

function formatDate(iso) {
  return new Date(iso).toUTCString().replace(':00 GMT', ' UTC');
}

// Event titles and names are written by anyone, so escape them in HTML
function escape(value) {
  return String(value ?? '').replace(
    /[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
}
