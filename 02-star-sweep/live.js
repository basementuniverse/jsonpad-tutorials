// Star Sweep: live updates (chapter 6).
//
// The lobby, a room and the race scoreboard update as things happen. JSONPad's
// realtime service sends every change to the rooms and runs lists over one
// connection, and realtime messages don't count as requests.
//
// Your plan limits how many realtime connections your whole account can have
// open at once (three on the free plan), and every player's browser needs its
// own. A browser over the limit is refused; the SDK keeps trying, and the page
// says "Connecting…" until it gets in.

const Live = (() => {
  const listeners = new Set();
  let connected = false;

  function notify(change) {
    // Loop over a copy: a listener can subscribe a new one (a view that
    // re-renders does), and a Set would hand the same change to that one too
    for (const listener of [...listeners]) {
      listener(change);
    }
  }

  async function start() {
    const realtime = new JSONPadRealtime.default(JSONPAD_TOKEN);

    realtime.addEventListener('connected', () => {
      connected = true;
      // Realtime only tells us what happens while we're connected, so fetch
      // whatever we're showing again, in case we missed something
      notify({ type: 'resync' });
    });

    realtime.addEventListener('disconnected', () => {
      connected = false;
    });

    // Most often REALTIME_CONNECTION_LIMIT_EXCEEDED: every connection your
    // plan allows is in use. The SDK tries again by itself
    realtime.addEventListener('error', event => {
      console.info(`Realtime: ${event.errorName ?? event.detail}`);
    });

    for (const type of ['item-created', 'item-updated', 'item-deleted']) {
      realtime.addEventListener(type, event => {
        const { listPathName, itemId, model } = event.detail;
        notify({ type, list: listPathName, itemId, item: model });
      });
    }

    realtime.listen(['item-created', 'item-updated', 'item-deleted'], [ROOMS, RUNS]);
  }

  return {
    start,

    /**
     * Call listener with every change to a room or a run
     * ({ type, list, itemId, item }), and with { type: 'resync' } when it
     * should fetch what it's showing again. Returns a function that stops
     * listening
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
