// What's On: everything that talks to JSONPad.
//
// Events, RSVPs, attendance and reports are items in JSONPad lists, and the
// people posting them are JSONPad identities. Tutorial 3 changed what's marked
// "(tutorial 3)". The lists' JSON schemas decide what an event
// looks like, their indexes do the sorting, filtering and searching, and their
// write rules check everything a browser could get wrong (or lie about).
//
// The page itself (app.js) only calls the functions in this file, so if you'd
// rather use React, Vue or anything else, this file comes with you unchanged.

const EVENTS = 'whats-on-events';
const RSVPS = 'whats-on-rsvps';
const ATTENDANCE = 'whats-on-attendance';
const REPORTS = 'whats-on-reports';
const IDENTITY_GROUP = 'whats-on';
const PAGE_SIZE = 12;

// -----------------------------------------------------------------------------
// The client (chapters 3 and 6)
// -----------------------------------------------------------------------------

// Someone stays signed in between visits: we keep their session token
function savedSession() {
  try {
    return localStorage.getItem('whats-on-session') ?? undefined;
  } catch {
    return undefined;
  }
}

function saveSession(token) {
  try {
    if (token) {
      localStorage.setItem('whats-on-session', token);
    } else {
      localStorage.removeItem('whats-on-session');
    }
  } catch {}
}

// Every plan limits how quickly an account can make requests, and the limit
// is shared by everyone using the app, so two quick requests can be told to
// slow down (a 429). With retry, the SDK waits as long as the API asks and
// sends the request again. A wait longer than maxWait seconds (e.g. the
// per-minute limit) isn't worth it, so that error is thrown at once
const RETRY = { retry: { attempts: 4, maxWait: 2 } };

// Once someone signs in, this client sends their identity with every request
const jsonpad = new JSONPad.default(JSONPAD_TOKEN, {
  identityGroup: IDENTITY_GROUP,
  identityToken: savedSession(),
  ...RETRY,
});

/**
 * Something readable from an SDK error
 */
function describeError(error) {
  switch (error?.errorName) {
    case 'IDENTITY_NOT_AUTHENTICATED':
      return "That name and password don't match.";
    case 'IDENTITY_NAME_IN_USE':
      return 'That name is taken.';
    case 'RATE_LIMIT_EXCEEDED':
      return 'Lots of people are using this right now. Try again in a moment.';
  }

  // The SDK's error message is the API's message. When a write rule refuses a
  // write, that's the one written after `else` in the rules, and when a flow
  // refuses, it's its require node's message: both are meant for people. They're
  // written in lower case (they read better in logs), so add a capital here
  const message = error?.message ?? String(error);
  return message.charAt(0).toUpperCase() + message.slice(1);
}

// -----------------------------------------------------------------------------
// Reading events (chapters 3, 4 and 5)
// -----------------------------------------------------------------------------

/**
 * A page of events that haven't started yet, soonest first
 */
async function loadUpcoming({ page = 1, category = '', identityId = null } = {}) {
  // The parameter names are the path names of the list's indexes
  const parameters = {
    includeData: true,
    order: 'starts',
    direction: 'asc',
    starts: `after:${new Date().toISOString()}`,
    // Not events that moderation has hidden (tutorial 3). ne: keeps events
    // that have no status at all, like the ones from before this tutorial
    status: 'ne:hidden',
    page,
    limit: PAGE_SIZE,
  };

  // eq: matches the whole value, so "art" wouldn't match "party"
  if (category) {
    parameters.category = `eq:${category}`;
  }

  // Every item remembers the identity that created it, so "my events" is a
  // filter on that
  if (identityId) {
    parameters.identityId = identityId;
  }

  return jsonpad.fetchItems(EVENTS, parameters);
}

/**
 * Upcoming events you've tagged "featured" in the dashboard
 */
async function loadFeatured() {
  const response = await jsonpad.fetchItems(EVENTS, {
    includeData: true,
    tagged: 'featured',
    order: 'starts',
    direction: 'asc',
    starts: `after:${new Date().toISOString()}`,
    status: 'ne:hidden',
    limit: 3,
  });
  return response.data;
}

/**
 * Upcoming events matching a search, best matches first
 */
async function searchEvents(query, { category = '' } = {}) {
  // Searches the indexes with searching turned on (title and description).
  // Searches take the same filters as fetchItems(), so we only search events
  // that haven't started yet, in the chosen category
  const parameters = {
    includeItems: true,
    includeData: true,
    starts: `after:${new Date().toISOString()}`,
    status: 'ne:hidden',
    limit: PAGE_SIZE,
  };

  if (category) {
    parameters.category = `eq:${category}`;
  }

  const results = await jsonpad.searchList(EVENTS, query, parameters);
  return results.map(result => result.item);
}

/**
 * One event, by its slug
 */
async function loadEvent(slug) {
  // The slug index is an alias, so an event can be fetched by its slug
  return jsonpad.fetchItem(EVENTS, slug, { includeData: true });
}

/**
 * One of your own events, with its guarded contact email, for editing
 */
async function loadEventForEditing(slug) {
  // includeGuarded gives back the guarded values, but only in items the
  // signed-in identity owns: for anyone else's event it's simply ignored
  return jsonpad.fetchItem(EVENTS, slug, {
    includeData: true,
    includeGuarded: true,
  });
}

// -----------------------------------------------------------------------------
// Writing events (chapters 4 and 7)
// -----------------------------------------------------------------------------

function slugify(title) {
  return (
    title
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'event'
  );
}

async function createEvent(fields) {
  return jsonpad.createItem(EVENTS, {
    data: {
      ...fields,
      // JSONPad fills in a short id, unique within the list, so two
      // "Quiz Night"s don't clash
      slug: `${slugify(fields.title)}-$jsonpad-var:short-uid`,
      // Replaced with JSONPad's clock. The write rules insist on it
      createdAt: '$jsonpad-var:now',
      // Only the moderation flow, and editors, can change this (tutorial 3)
      status: 'listed',
    },
  });
}

async function updateEvent(id, fields) {
  // Merged into the event, so slug and createdAt stay as they are
  return jsonpad.updateItemData(EVENTS, id, fields);
}

async function deleteEvent(id) {
  return jsonpad.deleteItem(EVENTS, id);
}

// -----------------------------------------------------------------------------
// RSVPs (tutorial 1, chapter 9; tutorial 3, chapter 4)
// -----------------------------------------------------------------------------

/**
 * How many people are going to an event: every RSVP, and its guests
 */
async function loadAttendance(eventId) {
  // The RSVP flow keeps the count, in an item whose alias is the event's id
  try {
    const attendance = await jsonpad.fetchItem(ATTENDANCE, eventId, {
      includeData: true,
    });
    return attendance.data.attendees;
  } catch (error) {
    // Nobody has RSVP'd yet
    if (error?.status === 404) {
      return 0;
    }
    throw error;
  }
}

// Each person's RSVP to an event has the key "<event id>:<identity id>"
function rsvpKey(eventId, me) {
  return `${eventId}:${me.id}`;
}

/**
 * Your RSVP to an event, with its guarded contact details and notes, or null
 */
async function loadMyRsvp(eventId, me) {
  try {
    return await jsonpad.fetchItem(RSVPS, rsvpKey(eventId, me), {
      includeData: true,
      includeGuarded: true,
    });
  } catch (error) {
    if (error?.status === 404) {
      return null;
    }
    throw error;
  }
}

/**
 * Say you're going (or change who's coming), or cancel: { going: false }.
 * Returns { going, attendees, capacity }
 */
async function rsvp(eventId, { going, name, guests, contact, notes }) {
  // The RSVP and the event's attendance change together in the flow, or not
  // at all, and only if there's room. A FlowError's message is the reason
  const input = going
    ? { eventId, going, name, guests, contact, notes }
    : { eventId, going };
  const response = await jsonpad.runFlow('whats-on-rsvp', input);
  return response.body;
}

// -----------------------------------------------------------------------------
// Reports (tutorial 3, chapter 6)
// -----------------------------------------------------------------------------

/**
 * Your report of an event, or null if you haven't reported it
 */
async function loadMyReport(eventId, me) {
  try {
    return await jsonpad.fetchItem(REPORTS, `${eventId}:${me.id}`, {
      includeData: true,
    });
  } catch (error) {
    if (error?.status === 404) {
      return null;
    }
    throw error;
  }
}

async function reportEvent(eventId, me, { reason, details }) {
  return jsonpad.createItem(REPORTS, {
    data: {
      eventId,
      // One report per person per event: the key is an alias, like an RSVP's
      key: `${eventId}:${me.id}`,
      reason,
      details,
      createdAt: '$jsonpad-var:now',
    },
  });
}

// -----------------------------------------------------------------------------
// Signing in and out (chapter 6)
// -----------------------------------------------------------------------------

/**
 * Whoever was signed in last time, or null
 */
async function restoreSession() {
  if (!savedSession()) {
    return null;
  }

  try {
    return await jsonpad.fetchSelfIdentity();
  } catch (error) {
    // The session has expired: forget it, and start again without it
    if (error?.status === 401) {
      saveSession(null);
      window.location.reload();
    }
    return null;
  }
}

/**
 * Register (if mode is "register") and sign in. Returns the identity
 */
async function signIn(mode, { name, displayName, email, password }) {
  const credentials = { group: IDENTITY_GROUP, name, password };

  if (mode === 'register') {
    await jsonpad.registerIdentity({
      ...credentials,
      // Every event shows its organiser's display name, so the app asks for
      // one, and the events list's rules refuse anyone without one
      displayName,
      // So they can reset their password if they forget it (tutorial 3)
      email,
    });
  }

  // loginIdentity() remembers the session, so from now on every request this
  // client makes is made as this person
  const [identity, token] = await jsonpad.loginIdentity(credentials);

  saveSession(token);

  // A new address isn't verified: send them a link to confirm it
  if (mode === 'register' && email) {
    await requestEmailVerification(identity);
  }

  return identity;
}

async function signOut() {
  try {
    await jsonpad.logoutIdentity();
  } catch {
    // The session had already ended, which is what we wanted anyway
  }

  saveSession(null);
}

// -----------------------------------------------------------------------------
// Email addresses and passwords (tutorial 3, chapter 5)
// -----------------------------------------------------------------------------

// The identity group sends password reset and email verification tokens to
// our Worker, which emails them. They never come back to the browser, which
// is what makes it safe for the app's token to ask for them

/**
 * Email a password reset link to whoever has this address, if anyone does
 */
async function requestPasswordReset(email) {
  // The answer is the same whether or not there's an account with that
  // address, so this can't be used to find out who has one
  await jsonpad.requestIdentityPasswordReset({ group: IDENTITY_GROUP, email });
}

/**
 * Set a new password with the token from a reset link. This signs the person
 * out everywhere: they sign in again with the new password
 */
async function resetPassword(resetToken, password) {
  await jsonpad.confirmIdentityPasswordReset({ resetToken, password });
}

/**
 * Email a link to confirm the signed-in person's address
 */
async function requestEmailVerification(me) {
  await jsonpad.requestIdentityEmailVerification({
    group: IDENTITY_GROUP,
    identityId: me.id,
  });
}

/**
 * Confirm an address with the token from a verification link
 */
async function verifyEmail(verificationToken) {
  return jsonpad.confirmIdentityEmailVerification({ verificationToken });
}

/**
 * Add or change the signed-in person's email address. Changing it needs
 * their password, so a borrowed laptop can't take over an account
 */
async function changeEmail(email, currentPassword) {
  const identity = await jsonpad.updateSelfIdentity({ email, currentPassword });
  await requestEmailVerification(identity);
  return identity;
}

