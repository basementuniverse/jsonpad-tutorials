// What's On: count the RSVPs people made before the RSVP flow existed.
//
// Tutorial 1's RSVPs were written straight to whats-on-rsvps, so nothing
// counted them into whats-on-attendance. Run this once, after syncing the
// flow, with your CLI's token (the one tagged "editor"; the app's token isn't
// allowed to write counts):
//
//   JSONPAD_TOKEN=<your CLI token> node scripts/count-rsvps.mjs
//
// It adds up each event's RSVPs (one person, plus their guests) and writes the
// totals. Running it again just counts again. Needs Node 18 or newer (for fetch).

const API = 'https://api.jsonpad.io';
const TOKEN = process.env.JSONPAD_TOKEN;

if (!TOKEN) {
  console.error('Set JSONPAD_TOKEN to your CLI token first');
  process.exit(1);
}

const sleep = seconds => new Promise(resolve => setTimeout(resolve, seconds * 1000));

// One request to the API. A 404 comes back as null; if the plan's rate limit
// says "slow down" (a 429), wait as long as it asks and try again
async function api(method, path, body) {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(`${API}${path}`, {
      method,
      headers: { 'x-api-token': TOKEN, 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (response.status === 429 && attempt < 5) {
      await sleep(Number(response.headers.get('retry-after') ?? 1));
      continue;
    }
    if (response.status === 404) {
      return null;
    }
    const json = await response.json().catch(() => null);
    if (!response.ok) {
      throw new Error(`${method} ${path}: ${response.status} ${json?.message ?? ''}`);
    }
    return json;
  }
}

// 1. Add up every event's RSVPs, 100 at a time
const going = new Map();
for (let page = 1; ; page++) {
  const response = await api(
    'GET',
    `/lists/whats-on-rsvps/items?includeData=true&limit=100&page=${page}`
  );
  for (const rsvp of response.data) {
    const { eventId, guests } = rsvp.data;
    going.set(eventId, (going.get(eventId) ?? 0) + 1 + guests);
  }
  if (page >= response.pages) {
    break;
  }
}

// 2. Write each event's count. The attendance list's alias is the event's id,
// so we can look a count up by it
for (const [eventId, attendees] of going) {
  const data = { eventId, attendees };
  const count = await api('GET', `/lists/whats-on-attendance/items/${eventId}`);
  if (count) {
    await api('PUT', `/lists/whats-on-attendance/items/${count.id}/data`, data);
  } else {
    await api('POST', '/lists/whats-on-attendance/items', { data });
  }
  console.log(`${eventId}: ${attendees} going`);
}

console.log(`Counted the RSVPs for ${going.size} event${going.size === 1 ? '' : 's'}`);
