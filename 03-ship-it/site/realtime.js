// What's On: live "new event" toasts. Optional: see the addendum at the end of
// the tutorial.
//
// When anyone posts an event, JSONPad sends an `item-created` message to every
// page that's listening, and this shows it as a toast. It needs realtime
// turned on for the events list, and the realtime SDK loaded before this file
// (see index.html). The token needs nothing new: `view` on the list and its
// items is what lets it receive their realtime events.
//
// Every plan limits how many realtime connections an account can have open at
// once, counted across every visitor (the Free plan allows three). A page that
// can't connect simply doesn't show toasts: everything else works as before,
// and the SDK keeps trying to connect in the background.

(() => {
  const realtime = new JSONPadRealtime.default(JSONPAD_TOKEN);

  realtime.addEventListener('item-created', event => {
    // event.detail.model is the new item. Guarded values (the organiser's
    // email) are removed before it's sent, so it's safe to show anyone
    const item = event.detail.model;
    if (!item?.data) {
      return;
    }

    // No need to tell people about the event they've just posted. Realtime
    // items say who owns them the same way the API's items do, with an
    // `identity` object (or null when no one signed in created it)
    if (state.me && item.identity?.id === state.me.id) {
      return;
    }

    showToast(item);

    // If they're looking at the list of events, show the new one there too
    if (location.hash === '' || location.hash === '#/') {
      renderEvents();
    }
  });

  realtime.addEventListener('error', event => {
    // Most likely the account's realtime connections are all in use. The SDK
    // retries by itself, so there's nothing to do but say so in the console
    console.warn(`Live updates aren't available right now: ${event.detail}`);
  });

  // Only new events, and only from the events list
  realtime.listen(['item-created'], [EVENTS]);

  function showToast(item) {
    const toast = document.createElement('a');
    toast.className = 'toast';
    toast.href = `#/e/${encodeURIComponent(item.data.slug)}`;
    toast.innerHTML = `
      <strong>Just posted</strong>
      ${escape(item.data.title)}
      <span class="muted">${escape(formatWhen(item))}</span>
    `;
    toast.addEventListener('click', () => toast.remove());
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 8000);
  }
})();
