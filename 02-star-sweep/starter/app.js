// Star Sweep: the menus beside the game.
//
// Signing in, the leaderboards, the race lobby and the scoreboard. Everything
// it knows about JSONPad is in jsonpad.js and live.js; everything it knows
// about the game is StarSweep.create() and play(seed).

const panel = document.querySelector('#panel');
const game = StarSweep.create(document.querySelector('#game'));

// Until there's a token in config.js, the game works offline: you can play,
// but nothing is saved
const online = typeof JSONPAD_TOKEN === 'string' && !JSONPAD_TOKEN.startsWith('PASTE');

const state = {
  me: null,
  view: null,
  // Stops the current view listening for live changes
  unsubscribe: null,
};

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

function escape(text) {
  return String(text ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
}

function show(view, html) {
  state.unsubscribe?.();
  state.unsubscribe = null;
  state.view = view;
  panel.onclick = null;
  panel.innerHTML = html;
}

function listen(handler) {
  state.unsubscribe = Live.subscribe(handler);
}

function errorBox(error) {
  return `<p class="error">${escape(describeError(error))}</p>`;
}

function board(rows, empty) {
  if (!rows.length) {
    return `<p class="muted">${empty}</p>`;
  }
  return `<ol class="board">${rows
    .map(row => `<li><span>${escape(row.name)}</span><b>${row.score}</b></li>`)
    .join('')}</ol>`;
}

// -----------------------------------------------------------------------------
// Home: sign in, play, leaderboards
// -----------------------------------------------------------------------------

async function showHome(note = '') {
  game.message(['Star Sweep', 'Catch the stars. Dodge the rocks.', '60 seconds.']);

  const account = !online
    ? '<p class="muted">Playing offline. Paste your token into config.js to save scores and race.</p>'
    : state.me
    ? `<p>Signed in as <b>${escape(playerName(state.me))}</b>
         <button class="link" data-action="sign-out">Sign out</button></p>`
    : `<p class="muted">Sign in to get on the leaderboard and race other players.</p>
       <form id="sign-in">
         <input name="name" placeholder="Name" autocomplete="username" required>
         <input name="displayName" placeholder="Display name (to register)" maxlength="32">
         <input name="password" type="password" placeholder="Password" autocomplete="current-password" required>
         <div class="row">
           <button name="mode" value="login">Sign in</button>
           <button name="mode" value="register" class="secondary">Register</button>
         </div>
       </form>
       <div id="providers" class="row"></div>`;

  show(
    'home',
    `${note}
     ${account}
     <div class="row">
       <button data-action="arcade">Play</button>
       <button data-action="lobby" class="secondary" ${state.me ? '' : 'disabled'}>Race</button>
     </div>
     ${online ? '<h2>This season</h2><div id="season">…</div><h2>All-time bests</h2><div id="all-time">…</div>' : ''}`
  );

  if (!online) {
    return;
  }

  if (!state.me) {
    const providers = await loadProviders();
    document.querySelector('#providers').innerHTML = providers
      .map(p => `<button class="secondary" data-provider="${escape(p.provider)}">Sign in with ${escape(p.name)}</button>`)
      .join('');
  }

  try {
    const [season, allTime] = await Promise.all([loadSeasonBoard(), loadAllTimeBoard()]);
    if (state.view !== 'home') return;
    document.querySelector('#season').innerHTML = board(
      season.map(run => ({ name: run.data.player, score: run.data.score })),
      'No scores yet this season.'
    );
    document.querySelector('#all-time').innerHTML = board(
      allTime.map(player => ({ name: player.data.name, score: player.data.best })),
      'Nobody has finished a round yet.'
    );
  } catch (error) {
    document.querySelector('#season').innerHTML = errorBox(error);
  }
}

// -----------------------------------------------------------------------------
// Arcade: one round, then the score goes on the board
// -----------------------------------------------------------------------------

async function playArcade() {
  // Without an account you can still play, but the score isn't saved
  if (!state.me) {
    show('playing', '<p class="muted">Playing as a guest: this score won\'t be saved.</p>');
    const score = await game.play(StarSweep.randomSeed());
    return showHome(`<p class="result">You scored <b>${score}</b>.</p>`);
  }

  show('playing', '<p class="muted">Starting…</p>');
  let run;
  try {
    run = await startArcadeRun(state.me);
  } catch (error) {
    return showHome(errorBox(error));
  }

  panel.innerHTML = '<p class="muted">Go!</p>';
  const score = await game.play(run.data.seed);
  panel.innerHTML = '<p class="muted">Saving your score…</p>';

  try {
    await finishRun(run, score);
    const [better, record] = await Promise.all([countBetterRuns(score), loadMyRecord(state.me)]);
    // The flow updates your record a moment after the run is finished, so it
    // may not have caught up yet
    const best = Math.max(score, record?.data.best ?? 0);
    showHome(
      `<p class="result">You scored <b>${score}</b>: number ${better + 1} this season.
       Your best is ${best}.</p>`
    );
  } catch (error) {
    showHome(errorBox(error));
  }
}

// -----------------------------------------------------------------------------
// The lobby: open rooms, and hosting one
// -----------------------------------------------------------------------------

async function showLobby(note = '') {
  game.message(['Race', 'Everyone plays the same level,', 'at the same time.']);
  show(
    'lobby',
    `${note}
     <h2>Open races</h2>
     <div id="rooms">…</div>
     <h2>Host a race</h2>
     <form id="host">
       <input name="name" placeholder="Room name" maxlength="32" required
              value="${escape(playerName(state.me))}'s race">
       <div class="row">
         <select name="capacity">
           <option value="2">2 players</option><option value="3">3 players</option>
           <option value="4" selected>4 players</option>
         </select>
         <label><input type="checkbox" name="private"> Private</label>
       </div>
       <button>Host</button>
     </form>
     <button class="link" data-action="home">Back</button>`
  );

  const refresh = async () => {
    try {
      const rooms = await loadOpenRooms();
      if (state.view !== 'lobby') return;
      document.querySelector('#rooms').innerHTML = rooms.length
        ? `<ul class="rooms">${rooms
            .map(
              room => `<li>
                <span>${room.data.visibility === 'private' ? '🔒 ' : ''}${escape(room.data.name)}
                  <small>${room.data.players.length}/${room.data.capacity}</small></span>
                <button class="secondary" data-join="${room.id}"
                  data-private="${room.data.visibility === 'private'}">Join</button>
              </li>`
            )
            .join('')}</ul>`
        : '<p class="muted">No open races. Host one!</p>';
    } catch (error) {
      document.querySelector('#rooms').innerHTML = errorBox(error);
    }
  };

  await refresh();
  listen(change => {
    if (change.type === 'resync' || change.list === ROOMS) refresh();
  });
}

async function join(roomId, isPrivate) {
  const joinCode = isPrivate ? prompt('Join code') : undefined;
  if (isPrivate && !joinCode) return;

  try {
    await joinRoom(roomId, joinCode);
    showRoom(roomId);
  } catch (error) {
    showLobby(errorBox(error));
  }
}

// -----------------------------------------------------------------------------
// A room: waiting for players, then the race
// -----------------------------------------------------------------------------

async function showRoom(roomId) {
  let room;
  try {
    room = await loadRoom(roomId);
  } catch (error) {
    return showLobby(errorBox(error));
  }

  const isHost = () => room.data.host === state.me.id;

  const render = () => {
    if (room.data.status === 'started') {
      return race(room);
    }
    show(
      'room',
      `<h2>${escape(room.data.name)}</h2>
       ${room.data.joinCode ? `<p>Join code: <b class="code">${escape(room.data.joinCode)}</b></p>` : ''}
       <ul class="players">${room.data.players
         .map(p => `<li>${escape(p.name)}${p.id === room.data.host ? ' <small>(host)</small>' : ''}</li>`)
         .join('')}</ul>
       <p class="muted">${room.data.players.length} of ${room.data.capacity} players</p>
       <div class="row">
         ${isHost()
           ? `<button data-action="start" ${room.data.players.length < 2 ? 'disabled' : ''}>Start the race</button>
              <button class="secondary" data-action="close">Close the room</button>`
           : '<button class="secondary" data-action="leave">Leave</button>'}
       </div>
       <p class="muted" id="live">${Live.connected ? 'Live' : 'Connecting…'}</p>`
    );
    listen(async change => {
      if (change.type === 'resync') {
        try {
          room = await loadRoom(room.id);
        } catch (error) {
          // The host closed the room
          if (error?.status === 404) return showLobby('<p class="error">The host closed that room.</p>');
          return;
        }
        render();
      } else if (change.list === ROOMS && change.itemId === room.id) {
        if (change.type === 'item-deleted') {
          return showLobby('<p class="error">The host closed that room.</p>');
        }
        // Realtime never carries guarded values, so keep the join code we have
        room = { ...room, data: { ...change.item.data, joinCode: room.data.joinCode } };
        render();
      }
    });

    panel.onclick = async event => {
      const action = event.target.dataset.action;
      try {
        if (action === 'start') {
          room = await startRace(room);
          render();
        } else if (action === 'close') {
          await closeRoom(room);
          showLobby();
        } else if (action === 'leave') {
          await leaveRoom(room, state.me);
          showLobby();
        }
      } catch (error) {
        panel.insertAdjacentHTML('afterbegin', errorBox(error));
      }
    };
  };

  render();
}

async function race(room) {
  show('racing', '<p class="muted">Get ready…</p>');

  // Everyone sees the race start within a few seconds of each other: this
  // isn't netcode, and doesn't need to be. Everyone plays the same level
  for (const n of [3, 2, 1]) {
    game.message([`${n}`, room.data.name]);
    await new Promise(resolve => setTimeout(resolve, 1000));
  }

  let run;
  try {
    run = await startRaceRun(room, state.me);
  } catch (error) {
    return showLobby(errorBox(error));
  }

  // Show the other players' scores as they finish
  const results = new Map();
  const renderResults = () => {
    const rows = [...results.values()]
      .sort((a, b) => b.data.score - a.data.score)
      .map(r => ({
        name: r.data.player,
        score: r.data.status === 'finished' ? r.data.score : '…',
      }));
    const element = document.querySelector('#results');
    if (element) element.innerHTML = board(rows, 'Waiting for the others…');
  };

  show('racing', `<h2>${escape(room.data.name)}</h2><div id="results"></div>`);
  listen(async change => {
    if (change.type === 'resync') {
      for (const r of await loadRaceResults(room.id)) results.set(r.id, r);
      renderResults();
    } else if (change.list === RUNS && change.item?.data?.roomId === room.id) {
      results.set(change.itemId, change.item);
      renderResults();
    }
  });
  results.set(run.id, run);
  renderResults();

  // Catch up with anyone who started while we were counting down, before we
  // were listening
  loadRaceResults(room.id)
    .then(runs => {
      for (const r of runs) if (!results.has(r.id)) results.set(r.id, r);
      renderResults();
    })
    .catch(() => {});

  const score = await game.play(run.data.seed);
  try {
    results.set(run.id, await finishRun(run, score));
    renderResults();
    panel.insertAdjacentHTML('beforeend', '<button data-action="home">Done</button>');
  } catch (error) {
    panel.insertAdjacentHTML('afterbegin', errorBox(error));
  }
}

// -----------------------------------------------------------------------------
// Buttons and forms
// -----------------------------------------------------------------------------

document.addEventListener('click', event => {
  const target = event.target;
  if (target.dataset.action === 'arcade') playArcade();
  if (target.dataset.action === 'lobby') showLobby();
  if (target.dataset.action === 'home') showHome();
  if (target.dataset.action === 'sign-out') signOut().then(() => location.reload());
  if (target.dataset.provider) signInWith(target.dataset.provider);
  if (target.dataset.join) join(target.dataset.join, target.dataset.private === 'true');
});

document.addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.target;
  const fields = Object.fromEntries(new FormData(form));

  try {
    if (form.id === 'sign-in') {
      const mode = event.submitter?.value ?? 'login';
      if (mode === 'register' && !fields.displayName.trim()) {
        throw new Error('Choose a display name: it goes on the leaderboard.');
      }
      state.me = await signIn(mode, fields);
      showHome();
    } else if (form.id === 'host') {
      const room = await hostRoom(state.me, {
        name: fields.name.trim(),
        visibility: fields.private ? 'private' : 'public',
        capacity: Number(fields.capacity),
      });
      showRoom(room.id);
    }
  } catch (error) {
    form.insertAdjacentHTML('beforebegin', errorBox(error));
  }
});

// -----------------------------------------------------------------------------
// Start
// -----------------------------------------------------------------------------

(async () => {
  if (!online) {
    return showHome();
  }

  try {
    state.me = (await finishSigningInWith()) ?? (await restoreSession());
  } catch (error) {
    return showHome(errorBox(error));
  }

  Live.start().catch(error => console.warn('Live updates', error));
  showHome();
})();
