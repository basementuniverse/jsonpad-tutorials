// Star Sweep: live updates.
//
// Chapter 6 replaces this with JSONPad's realtime service, so the lobby, a
// room and the race scoreboard update as things happen. Until then, nothing
// does.

const Live = {
  async start() {},

  // Returns a function that stops listening
  subscribe(listener) {
    return () => {};
  },

  get connected() {
    return false;
  },
};
