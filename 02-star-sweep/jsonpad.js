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

// Every player's requests count against your account's rate limit, so when
// the API asks us to slow down (a 429), wait as long as it asks and try again
const jsonpad = new JSONPad.default(JSONPAD_TOKEN, {
  identityGroup: IDENTITY_GROUP,
  identityToken: savedSession(),
  retry: { attempts: 4, maxWait: 2 },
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
      return 'Lots of people are playing right now. Try again in a moment.';
    case 'QUOTA_EXCEEDED':
      return "The game has used this month's requests. Scores can't be saved until next month.";
  }

  // A write refused by a write rule, or a flow's require node, carries the
  // message written in the rule or the node: it's meant for people
  return error?.message ?? String(error);
}

// -----------------------------------------------------------------------------
// Signing in (chapter 2)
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
    if (error?.status === 401) {
      saveSession(null);
      location.reload();
    }
    return null;
  }
}

/**
 * Register (if mode is "register") and sign in with a name and password
 */
async function signIn(mode, { name, displayName, password }) {
  const credentials = { group: IDENTITY_GROUP, name, password };

  if (mode === 'register') {
    // Leaderboards show display names, so the game asks for one
    await jsonpad.registerIdentity({ ...credentials, displayName });
  }

  const [identity, token] = await jsonpad.loginIdentity(credentials);
  saveSession(token);
  return identity;
}

async function signOut() {
  try {
    await jsonpad.logoutIdentity();
  } catch {}
  saveSession(null);
}

/**
 * The sign-in providers you've turned on for the group, e.g. Discord
 */
async function loadProviders() {
  try {
    return await jsonpad.fetchIdentityOAuthProviders();
  } catch {
    return [];
  }
}

// Providers send players back to this page. It must be one of the identity
// group's redirect URLs, exactly
function returnUrl() {
  return location.origin + location.pathname;
}

/**
 * Send the player to the provider (e.g. Discord) to sign in
 */
async function signInWith(provider) {
  await jsonpad.startIdentityOAuth(provider, { redirectUrl: returnUrl() });
}

/**
 * If the player has just come back from a provider, finish signing them in.
 * Returns the identity, or null if they haven't
 */
async function finishSigningInWith() {
  const parameters = new URLSearchParams(location.search);
  if (!parameters.has('state')) {
    return null;
  }

  try {
    const { identity, token } = await jsonpad.completeIdentityOAuth();
    saveSession(token);
    return identity;
  } catch (error) {
    // They clicked Cancel at the provider: that's not an error
    if (error?.errorName === 'IDENTITY_OAUTH_CANCELLED') {
      return null;
    }
    throw error;
  }
}

// The name the game shows for a player, and the one the rules check
function playerName(me) {
  return me.displayName ?? me.name;
}

// -----------------------------------------------------------------------------
// Runs (chapter 3)
// -----------------------------------------------------------------------------

/**
 * Start an arcade run. JSONPad picks the seed, and stamps the start time with
 * its own clock, so the rules can tell when the round really started
 */
async function startArcadeRun(me) {
  return jsonpad.createItem(RUNS, {
    data: {
      mode: 'arcade',
      status: 'playing',
      player: playerName(me),
      seed: '$jsonpad-var:random-integer(1, 2147483647)',
      score: 0,
      startedAt: '$jsonpad-var:now',
    },
    tags: [SEASON],
  });
}

/**
 * Start your run in a race: everyone in the room plays the room's seed
 */
async function startRaceRun(room, me) {
  return jsonpad.createItem(RUNS, {
    data: {
      mode: 'race',
      roomId: room.id,
      raceKey: `${room.id}:${me.id}`,
      status: 'playing',
      player: playerName(me),
      seed: room.data.seed,
      score: 0,
      startedAt: '$jsonpad-var:now',
    },
    tags: [SEASON],
  });
}

/**
 * Send the score when the round ends. The rules only let this happen once
 */
async function finishRun(run, score) {
  return jsonpad.updateItemData(RUNS, run.id, {
    status: 'finished',
    score,
    finishedAt: '$jsonpad-var:now',
  });
}

// -----------------------------------------------------------------------------
// Leaderboards (chapters 4 and 5)
// -----------------------------------------------------------------------------

/**
 * This season's best arcade runs
 */
async function loadSeasonBoard(limit = 10) {
  const response = await jsonpad.fetchItems(RUNS, {
    includeData: true,
    tagged: SEASON,
    mode: 'eq:arcade',
    status: 'eq:finished',
    order: 'score',
    direction: 'desc',
    limit,
  });
  return response.data;
}

/**
 * Every player's best score, best first. The personal-best flow keeps these
 * up to date
 */
async function loadAllTimeBoard(limit = 10) {
  const response = await jsonpad.fetchItems(PLAYERS, {
    includeData: true,
    order: 'best',
    direction: 'desc',
    limit,
  });
  return response.data;
}

/**
 * Your own record, or null before your first finished round
 */
async function loadMyRecord(me) {
  try {
    // The players list's identity index is an alias, so a player's record can
    // be fetched by their identity id
    return await jsonpad.fetchItem(PLAYERS, me.id, { includeData: true });
  } catch (error) {
    if (error?.status === 404) {
      return null;
    }
    throw error;
  }
}

/**
 * Where a score would come on this season's board: how many runs beat it
 */
async function countBetterRuns(score) {
  const response = await jsonpad.fetchItems(RUNS, {
    tagged: SEASON,
    mode: 'eq:arcade',
    status: 'eq:finished',
    score: `gt:${score}`,
    limit: 1,
  });
  return response.total;
}

// -----------------------------------------------------------------------------
// Rooms (chapters 6 and 7)
// -----------------------------------------------------------------------------

/**
 * Open rooms from the last half hour, newest first
 */
async function loadOpenRooms() {
  const since = new Date(Date.now() - 30 * 60 * 1000).toISOString();
  const response = await jsonpad.fetchItems(ROOMS, {
    includeData: true,
    status: 'eq:open',
    created: `after:${since}`,
    order: 'created',
    direction: 'desc',
    limit: 20,
  });
  return response.data;
}

/**
 * One room. Its join code is guarded: only the host gets it back
 */
async function loadRoom(id) {
  return jsonpad.fetchItem(ROOMS, id, {
    includeData: true,
    includeGuarded: true,
  });
}

async function hostRoom(me, { name, visibility, capacity }) {
  return jsonpad.createItem(
    ROOMS,
    {
      data: {
        name,
        host: me.id,
        hostName: playerName(me),
        visibility,
        // Random, from JSONPad, and behind a guard index
        joinCode: visibility === 'private' ? '$jsonpad-var:random-string(XXXXXX)' : null,
        capacity,
        players: [{ id: me.id, name: playerName(me) }],
        status: 'open',
        seed: null,
        startedAt: null,
        createdAt: '$jsonpad-var:now',
      },
    },
    // So the host sees the join code they're going to share
    { includeGuarded: true }
  );
}

/**
 * Join a room through the star-sweep-join flow, which checks the code and
 * that there's a seat
 */
async function joinRoom(roomId, joinCode) {
  const input = joinCode ? { roomId, joinCode } : { roomId };
  const response = await jsonpad.runFlow('star-sweep-join', input);
  return response.body;
}

async function leaveRoom(room, me) {
  // A JSON Patch: check you're still where you were in the list of players,
  // then remove yourself. (Merging can't remove from an array.) The rules
  // check that you only took yourself out
  const index = room.data.players.findIndex(player => player.id === me.id);
  return jsonpad.patchItemData(ROOMS, room.id, [
    { op: 'test', path: `/players/${index}/id`, value: me.id },
    { op: 'remove', path: `/players/${index}` },
  ]);
}

/**
 * The host starts the race: JSONPad picks the seed and the start time
 */
async function startRace(room) {
  return jsonpad.updateItemData(ROOMS, room.id, {
    status: 'started',
    seed: '$jsonpad-var:random-integer(1, 2147483647)',
    startedAt: '$jsonpad-var:now',
  });
}

async function closeRoom(room) {
  return jsonpad.deleteItem(ROOMS, room.id);
}

/**
 * Everyone's runs in a race, best first
 */
async function loadRaceResults(roomId) {
  const response = await jsonpad.fetchItems(RUNS, {
    includeData: true,
    room: `eq:${roomId}`,
    order: 'score',
    direction: 'desc',
    limit: 4,
  });
  return response.data;
}
