// What's On: everything that talks to JSONPad.
//
// This is the file you'll build in the tutorial. For now every function is a
// placeholder, so the page (app.js) runs from the start and each chapter
// lights up another part of it.

const EVENTS = 'whats-on-events';
const RSVPS = 'whats-on-rsvps';
const IDENTITY_GROUP = 'whats-on';
const PAGE_SIZE = 12;

function notYet(chapter) {
  return new Error(`This part isn't built yet: it's in chapter ${chapter}.`);
}

/**
 * Something readable from an SDK error
 */
function describeError(error) {
  return error?.message ?? String(error);
}

// -----------------------------------------------------------------------------
// Reading events (chapters 3, 4 and 5)
// -----------------------------------------------------------------------------

async function loadUpcoming({ page = 1, category = '', identityId = null } = {}) {
  return { data: [], total: 0 };
}

async function loadFeatured() {
  return [];
}

async function searchEvents(query, { category = '' } = {}) {
  return [];
}

async function loadEvent(slug) {
  throw notYet(4);
}

async function loadEventForEditing(slug) {
  throw notYet(7);
}

// -----------------------------------------------------------------------------
// Writing events (chapter 7)
// -----------------------------------------------------------------------------

async function createEvent(fields) {
  throw notYet(7);
}

async function updateEvent(id, fields) {
  throw notYet(7);
}

async function deleteEvent(id) {
  throw notYet(7);
}

// -----------------------------------------------------------------------------
// RSVPs (chapter 9)
// -----------------------------------------------------------------------------

async function countRsvps(eventId) {
  throw notYet(9);
}

async function loadMyRsvp(eventId, me) {
  throw notYet(9);
}

async function createRsvp(eventId, me, fields) {
  throw notYet(9);
}

async function updateRsvp(id, fields) {
  throw notYet(9);
}

async function cancelRsvp(id) {
  throw notYet(9);
}

// -----------------------------------------------------------------------------
// Signing in and out (chapter 6)
// -----------------------------------------------------------------------------

async function restoreSession() {
  return null;
}

async function signIn(mode, { name, displayName, password }) {
  throw notYet(6);
}

async function signOut() {}
