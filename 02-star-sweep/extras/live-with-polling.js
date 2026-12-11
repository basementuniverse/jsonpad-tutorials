// Star Sweep: live updates, with polling when there's no realtime connection.
//
// An optional replacement for live.js (see the last chapter of the tutorial).
// Polling costs requests: every open lobby or race page asks for changes every
// few seconds, about 20 requests a minute each, from your account's allowance.
//
// The lobby and the race scoreboard update as things happen. JSONPad's
// realtime service sends us every change to the rooms and runs lists over one
// connection, so most updates cost no requests at all.
//
// Your plan limits how many realtime connections your whole account can have
// open at once (three, on the free plan), and every player's browser needs
// its own. That's plenty for testing a two-player race, but a released game
// will have more players than that. So the game never depends on it: when
// there's no connection, it asks for changes every few seconds instead, and
// switches back as soon as a connection opens.

const Live = (() => {
  const POLL_SECONDS = 3;
  const listeners = new Set();
  let realtime = null;
  let pollTimer = null;
  let connected = false;

  function notify(change) {
    // Loop over a copy: a listener can subscribe a new one (a view that
    // re-renders does), and a Set would hand the same change to that one too
    for (const listener of [...listeners]) {
      listener(change);
    }
  }

  function startPolling() {
    if (!pollTimer) {
      pollTimer = setInterval(() => notify({ type: 'resync' }), POLL_SECONDS * 1000);
    }
  }

  function stopPolling() {
    clearInterval(pollTimer);
    pollTimer = null;
  }

  async function start() {
    // Until we know whether we'll get a connection, poll
    startPolling();

    if (typeof JSONPadRealtime === 'undefined') {
      return;
    }

    realtime = new JSONPadRealtime.default(JSONPAD_TOKEN);

    realtime.addEventListener('connected', () => {
      connected = true;
      stopPolling();
      // We may have missed something while we weren't connected
      notify({ type: 'resync' });
    });

    realtime.addEventListener('disconnected', () => {
      connected = false;
      startPolling();
    });

    // Most often REALTIME_CONNECTION_LIMIT_EXCEEDED: every connection your
    // plan allows is in use. The SDK keeps trying, and we keep polling
    realtime.addEventListener('error', event => {
      console.info(`Realtime: ${event.errorName ?? event.detail}; polling instead`);
    });

    for (const type of ['item-created', 'item-updated', 'item-deleted']) {
      realtime.addEventListener(type, event => {
        // listPathName is the list's path name, the same as ROOMS and RUNS
        const { listPathName, itemId, model } = event.detail;
        notify({ type, list: listPathName, itemId, item: model });
      });
    }

    realtime.listen(['item-created', 'item-updated', 'item-deleted'], [ROOMS, RUNS]);
  }

  return {
    start,

    /**
     * Call listener with every change ({ type, list, itemId, item }), and with
     * { type: 'resync' } whenever it's time to fetch things again. Returns a
     * function that stops listening
     */
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    get connected() {
      return connected;
    },
  };
})();
