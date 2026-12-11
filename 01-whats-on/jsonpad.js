// What's On: everything that talks to JSONPad.
//
// Events and RSVPs are items in two JSONPad lists, and the people posting
// them are JSONPad identities. The lists' JSON schemas decide what an event
// looks like, their indexes do the sorting, filtering and searching, and their
// write rules check everything a browser could get wrong (or lie about).
//
// The page itself (app.js) only calls the functions in this file, so if you'd
// rather use React, Vue or anything else, this file comes with you unchanged.

const EVENTS = 'whats-on-events';
const RSVPS = 'whats-on-rsvps';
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
  // write, that's the one written after `else` in the rules: it's meant for
  // people
  return error?.message ?? String(error);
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
// RSVPs (chapter 9)
// -----------------------------------------------------------------------------

/**
 * How many RSVPs an event has
 */
async function countRsvps(eventId) {
  // We only want the total, so ask for the smallest page there is
  const response = await jsonpad.fetchItems(RSVPS, {
    event: eventId,
    limit: 1,
  });
  return response.total;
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

async function createRsvp(eventId, me, fields) {
  return jsonpad.createItem(RSVPS, {
    data: {
      ...fields,
      eventId,
      // The key is an alias, so JSONPad refuses a second RSVP with the same
      // one, and the write rules check it really is yours
      key: rsvpKey(eventId, me),
      createdAt: '$jsonpad-var:now',
    },
  });
}

async function updateRsvp(id, fields) {
  return jsonpad.updateItemData(RSVPS, id, fields);
}

async function cancelRsvp(id) {
  return jsonpad.deleteItem(RSVPS, id);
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
async function signIn(mode, { name, displayName, password }) {
  const credentials = { group: IDENTITY_GROUP, name, password };

  if (mode === 'register') {
    await jsonpad.registerIdentity({
      ...credentials,
      // Every event shows its organiser's display name, so the app asks for
      // one, and the events list's rules refuse anyone without one
      displayName,
    });
  }

  // loginIdentity() remembers the session, so from now on every request this
  // client makes is made as this person
  const [identity, token] = await jsonpad.loginIdentity(credentials);

  saveSession(token);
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
