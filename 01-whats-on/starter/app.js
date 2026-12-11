// What's On: the page.
//
// Rendering, routing and forms. Everything that talks to JSONPad is in
// jsonpad.js: this file only calls its functions. You'll get this file ready
// made, so the tutorial can be about JSONPad rather than about the DOM.

const CATEGORIES = {
  music: 'Music',
  food: 'Food & drink',
  arts: 'Arts',
  sport: 'Sport',
  community: 'Community',
  family: 'Family',
  learning: 'Learning',
};

const state = {
  me: null,
  filters: { category: '', mine: false },
  search: '',
  page: 1,
};

// -----------------------------------------------------------------------------
// Rendering
// -----------------------------------------------------------------------------

const $ = selector => document.querySelector(selector);

// Anyone can post an event, so everything they write is escaped before it's
// put into the page
function escape(value) {
  return String(value ?? '').replace(
    /[&<>"']/g,
    c =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        c
      ]
  );
}

function formatWhen(event) {
  const options = {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  };
  return new Date(event.data.startsAt).toLocaleString(undefined, options);
}

function isMine(item) {
  return state.me !== null && item.identity?.id === state.me.id;
}

function eventCard(event) {
  const { title, category, venue, price } = event.data;
  return `
    <a class="card" href="#/e/${encodeURIComponent(event.data.slug)}">
      <span class="tag tag-${escape(category)}">${escape(CATEGORIES[category])}</span>
      <h3>${escape(title)}</h3>
      <p class="when">${escape(formatWhen(event))}</p>
      <p class="where">${escape(venue?.name)}${price ? ` · ${escape(price)}` : ''}</p>
    </a>
  `;
}

function renderHeader() {
  $('#account').innerHTML = state.me
    ? `
      <span>Hi, ${escape(state.me.displayName ?? state.me.name)}</span>
      <a class="button" href="#/new">Post an event</a>
      <button type="button" data-action="sign-out">Sign out</button>
    `
    : `
      <button type="button" data-action="sign-in">Sign in</button>
      <button type="button" data-action="register">Register</button>
    `;
}

async function renderHome() {
  const main = $('#main');
  main.innerHTML = `
    <section id="featured"></section>
    <form id="toolbar">
      <input type="search" name="search" placeholder="Search events" value="${escape(state.search)}">
      <select name="category">
        <option value="">Every category</option>
        ${Object.entries(CATEGORIES)
          .map(
            ([value, label]) =>
              `<option value="${value}" ${state.filters.category === value ? 'selected' : ''}>${label}</option>`
          )
          .join('')}
      </select>
      ${
        state.me
          ? `<label><input type="checkbox" name="mine" ${state.filters.mine ? 'checked' : ''}> My events</label>`
          : ''
      }
    </form>
    <section id="events"><p class="muted">Loading…</p></section>
  `;

  $('#toolbar').addEventListener('change', event => {
    const form = event.currentTarget;
    state.filters.category = form.category.value;
    state.filters.mine = form.mine?.checked ?? false;
    state.page = 1;
    if (event.target.name !== 'search') {
      renderEvents();
    }
  });

  $('#toolbar').addEventListener('submit', event => {
    event.preventDefault();
    state.search = event.currentTarget.search.value.trim();
    state.page = 1;
    renderEvents();
  });

  renderFeatured();
  renderEvents();
}

async function renderFeatured() {
  try {
    const featured = await loadFeatured();
    $('#featured').innerHTML = featured.length
      ? `<h2>Featured</h2><div class="grid">${featured.map(eventCard).join('')}</div>`
      : '';
  } catch {
    $('#featured').innerHTML = '';
  }
}

async function renderEvents() {
  const section = $('#events');

  try {
    if (state.search) {
      if (state.search.length < 3) {
        section.innerHTML = `<p class="error">Search for at least 3 letters.</p>`;
        return;
      }
      const results = await searchEvents(state.search, {
        category: state.filters.category,
      });
      section.innerHTML = `
        <h2>Results for “${escape(state.search)}”</h2>
        ${results.length ? `<div class="grid">${results.map(eventCard).join('')}</div>` : '<p class="muted">Nothing found.</p>'}
      `;
      return;
    }

    const { data, total } = await loadUpcoming({
      page: state.page,
      category: state.filters.category,
      identityId: state.filters.mine && state.me ? state.me.id : null,
    });
    const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    section.innerHTML = `
      <h2>Coming up</h2>
      ${data.length ? `<div class="grid">${data.map(eventCard).join('')}</div>` : '<p class="muted">No events coming up. Why not post one?</p>'}
      ${
        pages > 1
          ? `<nav class="pages">
              <button type="button" data-page="${state.page - 1}" ${state.page === 1 ? 'disabled' : ''}>Earlier</button>
              <span>Page ${state.page} of ${pages}</span>
              <button type="button" data-page="${state.page + 1}" ${state.page === pages ? 'disabled' : ''}>Later</button>
            </nav>`
          : ''
      }
    `;
  } catch (error) {
    section.innerHTML = `<p class="error">${escape(describeError(error))}</p>`;
  }
}

async function renderEvent(slug) {
  const main = $('#main');
  main.innerHTML = `<p class="muted">Loading…</p>`;

  let event;
  try {
    event = await loadEvent(slug);
  } catch (error) {
    main.innerHTML =
      error?.status === 404
        ? `<p>That event doesn't exist, or it's been taken down. <a href="#/">See what's on</a></p>`
        : `<p class="error">${escape(describeError(error))}</p>`;
    return;
  }

  const { title, description, category, venue, price, endsAt } =
    event.data;
  const started = new Date(event.data.startsAt) <= new Date();

  main.innerHTML = `
    <article class="event">
      <p><a href="#/">← All events</a></p>
      <span class="tag tag-${escape(category)}">${escape(CATEGORIES[category])}</span>
      <h2>${escape(title)}</h2>
      <p class="when">${escape(formatWhen(event))}${endsAt ? ` – ${escape(new Date(endsAt).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }))}` : ''}</p>
      <p class="where">${escape(venue?.name)}${venue?.address ? `, ${escape(venue.address)}` : ''}</p>
      ${price ? `<p class="price">${escape(price)}</p>` : ''}
      <div class="description">${escape(description).replace(/\n/g, '<br>')}</div>
      <p class="muted">Posted by ${escape(event.identity?.displayName ?? 'someone')}</p>
      ${
        isMine(event)
          ? `<p class="actions">
              <a class="button" href="#/edit/${encodeURIComponent(event.data.slug)}">Edit</a>
              <button type="button" data-action="delete-event">Delete</button>
            </p>`
          : ''
      }
      <section id="rsvp"><p class="muted">Loading RSVPs…</p></section>
    </article>
  `;

  main.querySelector('[data-action="delete-event"]')?.addEventListener(
    'click',
    async () => {
      if (!confirm(`Delete "${title}"?`)) {
        return;
      }
      try {
        await deleteEvent(event.id);
        location.hash = '#/';
      } catch (error) {
        alert(describeError(error));
      }
    }
  );

  renderRsvp(event, started);
}

async function renderRsvp(event, started) {
  const section = $('#rsvp');

  let count, mine;
  try {
    [count, mine] = await Promise.all([
      countRsvps(event.id),
      state.me ? loadMyRsvp(event.id, state.me) : null,
    ]);
  } catch (error) {
    section.innerHTML = `<p class="error">${escape(describeError(error))}</p>`;
    return;
  }

  // A count of RSVPs, not of people: each RSVP can bring guests, and adding
  // those up would mean fetching every RSVP (tutorial 3 keeps a running total)
  const going = `<p><strong>${count}</strong> ${count === 1 ? 'RSVP' : 'RSVPs'} so far.</p>`;

  if (started) {
    section.innerHTML = `${going}<p class="muted">This event has started, so RSVPs are closed.</p>`;
    return;
  }

  if (!state.me) {
    section.innerHTML = `${going}<p><button type="button" data-action="sign-in">Sign in to RSVP</button></p>`;
    return;
  }

  const values = mine?.data ?? {
    name: state.me.displayName ?? state.me.name,
    guests: 0,
    contact: '',
    notes: '',
  };

  section.innerHTML = `
    ${going}
    <h3>${mine ? "You're going" : 'RSVP'}</h3>
    <form id="rsvp-form" class="stack">
      <label>Your name <input name="name" required maxlength="80" value="${escape(values.name)}"></label>
      <label>Guests <input name="guests" type="number" min="0" max="4" value="${escape(values.guests)}"></label>
      <label>Email or phone <input name="contact" maxlength="200" value="${escape(values.contact)}">
        <small>Only you and the site's editors can see this.</small></label>
      <label>Anything we should know? <textarea name="notes" maxlength="500">${escape(values.notes)}</textarea>
        <small>Access needs, dietary requirements… Only you and the site's editors can see this.</small></label>
      <p class="error" hidden></p>
      <p class="actions">
        <button type="submit">${mine ? 'Save' : "I'm going"}</button>
        ${mine ? '<button type="button" data-action="cancel-rsvp">Cancel my RSVP</button>' : ''}
      </p>
    </form>
  `;

  const form = $('#rsvp-form');
  const showError = message => {
    const p = form.querySelector('.error');
    p.textContent = message;
    p.hidden = false;
  };

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const fields = {
      name: form.name.value.trim(),
      guests: Number(form.guests.value),
      contact: form.contact.value.trim(),
      notes: form.notes.value.trim(),
    };
    try {
      if (mine) {
        await updateRsvp(mine.id, fields);
      } else {
        await createRsvp(event.id, state.me, fields);
      }
      renderRsvp(event, started);
    } catch (error) {
      showError(describeError(error));
    }
  });

  form
    .querySelector('[data-action="cancel-rsvp"]')
    ?.addEventListener('click', async () => {
      try {
        await cancelRsvp(mine.id);
        renderRsvp(event, started);
      } catch (error) {
        showError(describeError(error));
      }
    });
}

// <input type="datetime-local"> works in local time, without a time zone
function toLocalInput(iso) {
  if (!iso) {
    return '';
  }
  const date = new Date(iso);
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
}

function fromLocalInput(value) {
  return value ? new Date(value).toISOString() : undefined;
}

async function renderEventForm(slug = null) {
  const main = $('#main');

  if (!state.me) {
    main.innerHTML = `<p>Sign in to post an event.</p>`;
    return;
  }

  let event = null;
  if (slug) {
    try {
      event = await loadEventForEditing(slug);
    } catch (error) {
      main.innerHTML = `<p class="error">${escape(describeError(error))}</p>`;
      return;
    }

    // The token can view every event, so fetching one with the identity
    // doesn't mean it's ours: check who owns it
    if (event.identity?.id !== state.me.id) {
      main.innerHTML = `<p class="error">You can only edit your own events.</p>`;
      return;
    }
  }

  const values = event?.data ?? { venue: {}, category: 'community' };

  main.innerHTML = `
    <form id="event-form" class="stack">
      <h2>${event ? 'Edit your event' : 'Post an event'}</h2>
      <label>Title <input name="title" required maxlength="100" value="${escape(values.title)}"></label>
      <label>Category
        <select name="category">
          ${Object.entries(CATEGORIES)
            .map(
              ([value, label]) =>
                `<option value="${value}" ${values.category === value ? 'selected' : ''}>${label}</option>`
            )
            .join('')}
        </select>
      </label>
      <div class="row">
        <label>Starts <input name="startsAt" type="datetime-local" required value="${toLocalInput(values.startsAt)}"></label>
        <label>Ends <input name="endsAt" type="datetime-local" value="${toLocalInput(values.endsAt)}"></label>
      </div>
      <label>Venue <input name="venueName" required maxlength="100" value="${escape(values.venue?.name)}"></label>
      <label>Address <input name="venueAddress" maxlength="200" value="${escape(values.venue?.address)}"></label>
      <label>Price <input name="price" maxlength="40" placeholder="Free" value="${escape(values.price)}"></label>
      <label>Description <textarea name="description" required maxlength="2000" rows="6">${escape(values.description)}</textarea></label>
      <label>Your email <input name="contactEmail" type="email" required maxlength="200" value="${escape(values.contactEmail)}">
        <small>Never shown on the site. Only the site's editors can see it, in case they need to get in touch.</small></label>
      <p class="error" hidden></p>
      <p class="actions">
        <button type="submit">${event ? 'Save' : 'Post'}</button>
        <a href="${event ? `#/e/${encodeURIComponent(event.data.slug)}` : '#/'}">Cancel</a>
      </p>
    </form>
  `;

  const form = $('#event-form');
  form.addEventListener('submit', async e => {
    e.preventDefault();

    const fields = {
      title: form.title.value.trim(),
      category: form.category.value,
      startsAt: fromLocalInput(form.startsAt.value),
      venue: {
        name: form.venueName.value.trim(),
        address: form.venueAddress.value.trim(),
      },
      price: form.price.value.trim(),
      description: form.description.value.trim(),
      contactEmail: form.contactEmail.value.trim(),
    };

    const endsAt = fromLocalInput(form.endsAt.value);
    if (endsAt) {
      fields.endsAt = endsAt;
    }

    try {
      const saved = event
        ? await updateEvent(event.id, fields)
        : await createEvent(fields);
      location.hash = `#/e/${encodeURIComponent(saved.data?.slug ?? event.data.slug)}`;
    } catch (error) {
      const p = form.querySelector('.error');
      p.textContent = describeError(error);
      p.hidden = false;
    }
  });
}

// -----------------------------------------------------------------------------
// Signing in: a dialog
// -----------------------------------------------------------------------------

function showAuth(mode) {
  const dialog = $('#auth');
  dialog.innerHTML = `
    <form method="dialog" class="stack">
      <h2>${mode === 'register' ? 'Register' : 'Sign in'}</h2>
      <label>Username <input name="name" required autocomplete="username"></label>
      ${mode === 'register' ? '<label>Display name <input name="displayName" required maxlength="80" placeholder="How your name appears on events"></label>' : ''}
      <label>Password <input name="password" type="password" required minlength="8" autocomplete="${mode === 'register' ? 'new-password' : 'current-password'}"></label>
      <p class="error" hidden></p>
      <p class="actions">
        <button type="submit" value="ok">${mode === 'register' ? 'Register' : 'Sign in'}</button>
        <button type="button" data-action="close">Cancel</button>
      </p>
    </form>
  `;

  const form = dialog.querySelector('form');
  form.addEventListener('submit', async e => {
    e.preventDefault();
    try {
      state.me = await signIn(mode, {
        name: form.name.value.trim(),
        displayName: form.displayName?.value.trim(),
        password: form.password.value,
      });
      dialog.close();
      renderHeader();
      route();
    } catch (error) {
      const p = form.querySelector('.error');
      p.textContent = describeError(error);
      p.hidden = false;
    }
  });
  form
    .querySelector('[data-action="close"]')
    .addEventListener('click', () => dialog.close());

  dialog.showModal();
}

// -----------------------------------------------------------------------------
// Routing: #/, #/e/<slug>, #/new, #/edit/<slug>
// -----------------------------------------------------------------------------

function route() {
  const [, page, slug] = location.hash.split('/');
  switch (page) {
    case 'e':
      return renderEvent(decodeURIComponent(slug));
    case 'new':
      return renderEventForm();
    case 'edit':
      return renderEventForm(decodeURIComponent(slug));
    default:
      return renderHome();
  }
}

document.addEventListener('click', async event => {
  const action = event.target.closest('[data-action]')?.dataset.action;
  const page = event.target.closest('[data-page]')?.dataset.page;

  if (action === 'sign-in') {
    showAuth('login');
  } else if (action === 'register') {
    showAuth('register');
  } else if (action === 'sign-out') {
    await signOut();
    state.me = null;
    state.filters.mine = false;
    renderHeader();
    route();
  } else if (page) {
    state.page = Number(page);
    renderEvents();
    window.scrollTo(0, 0);
  }
});

window.addEventListener('hashchange', route);

(async () => {
  if (JSONPAD_TOKEN.startsWith('PASTE')) {
    $('#main').innerHTML = `<p class="error">Paste your token into config.js first.</p>`;
    return;
  }
  state.me = await restoreSession();
  renderHeader();
  route();
})();
