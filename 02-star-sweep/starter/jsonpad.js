// Star Sweep: everything that talks to JSONPad.
//
// Three lists hold the game's data: runs (one per round played), players (one
// per player: their best score, kept up to date by a flow) and rooms (race
// lobbies). Players are JSONPad identities in the "star-sweep" group. The
// lists, their indexes, write rules and flows are all in jsonpad-schema.json.
//
// The game (game.js) and the menus (app.js) only call the functions in this
// file, so the same calls work from any engine: see the appendix for them as
// plain HTTP requests.

const RUNS = 'star-sweep-runs';
const PLAYERS = 'star-sweep-players';
const ROOMS = 'star-sweep-rooms';
const IDENTITY_GROUP = 'star-sweep';
const SEASON = 'season-1';

// -----------------------------------------------------------------------------
// The client (chapter 2)
// -----------------------------------------------------------------------------

function savedSession() {
  try {
    return localStorage.getItem('star-sweep-session') ?? undefined;
  } catch {
    return undefined;
  }
}

function saveSession(token) {
  try {
    if (token) {
      localStorage.setItem('star-sweep-session', token);
    } else {
      localStorage.removeItem('star-sweep-session');
    }
  } catch {}
}

function notYet(chapter) {
  return new Error(`This arrives in chapter ${chapter} of the tutorial.`);
}

/**
 * Something readable from an SDK error
 */
function describeError(error) {
  return error?.message ?? String(error);
}

// -----------------------------------------------------------------------------
// Signing in (chapter 2)
// -----------------------------------------------------------------------------

async function restoreSession() {
  return null;
}

async function signIn(mode, { name, displayName, password }) {
  throw notYet(2);
}

async function signOut() {}

async function loadProviders() {
  return [];
}

async function signInWith(provider) {
  throw notYet(2);
}

async function finishSigningInWith() {
  return null;
}

function playerName(me) {
  return me.displayName ?? me.name;
}

// -----------------------------------------------------------------------------
// Runs (chapter 3)
// -----------------------------------------------------------------------------

async function startArcadeRun(me) {
  throw notYet(3);
}

async function startRaceRun(room, me) {
  throw notYet(7);
}

async function finishRun(run, score) {
  throw notYet(3);
}

// -----------------------------------------------------------------------------
// Leaderboards (chapters 4 and 5)
// -----------------------------------------------------------------------------

async function loadSeasonBoard(limit = 10) {
  return [];
}

async function loadAllTimeBoard(limit = 10) {
  return [];
}

async function loadMyRecord(me) {
  return null;
}

async function countBetterRuns(score) {
  return 0;
}

// -----------------------------------------------------------------------------
// Rooms (chapters 6 and 7)
// -----------------------------------------------------------------------------

async function loadOpenRooms() {
  return [];
}

async function loadRoom(id) {
  throw notYet(6);
}

async function hostRoom(me, { name, visibility, capacity }) {
  throw notYet(6);
}

async function joinRoom(roomId, joinCode) {
  throw notYet(6);
}

async function leaveRoom(room, me) {
  throw notYet(6);
}

async function startRace(room) {
  throw notYet(7);
}

async function closeRoom(room) {
  throw notYet(6);
}

async function loadRaceResults(roomId) {
  return [];
}
