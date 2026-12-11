# What's On: a local events board with no backend

The code for the JSONPad tutorial
[Build a local events board with no backend](https://jsonpad.io/docs/tutorials/whats-on).

What's On is a single web page where anyone can browse upcoming local events,
and people who sign up can post their own events and RSVP to others. There's
no server: JSONPad stores the events, signs people in, and checks every write.

## What's here

| Path | What it is |
| --- | --- |
| [`starter/`](starter) | **Start the tutorial with these.** The page, its styles and its interface, with the JSONPad parts left for you to write in `jsonpad.js` |
| `index.html`, `style.css`, `app.js`, `jsonpad.js` | The finished app, as it is at the end of the tutorial |
| `realtime.js` | The optional addendum: live "just posted" toasts |
| `config.js` | Where your token goes |
| `token-permissions.json` | The token's permissions, to paste into the token's JSON tab if you'd rather not click through the editor |
| `jsonpad-schema.json`, `rules/` | Both lists, with their schemas, indexes and write rules (and the rules' tests), as a schema sync document |

## Run the finished app

1. Set up the two lists in your JSONPad account. Either follow the tutorial, or
   do it all at once with the [command line tool](https://jsonpad.io/docs/command-line-tool):

   ```sh
   npm install -g @basementuniverse/jsonpad-cli
   jsonpad sync-schema
   ```

   Run `jsonpad sync-schema` from this folder, with a token that can manage
   lists in `JSONPAD_TOKEN`. It creates `whats-on-events` and `whats-on-rsvps`, and
   tests the write rules first.
2. In the JSONPad dashboard, create a token for the app with the permissions in
   `token-permissions.json`.
3. Paste the token's value into `config.js`.
4. Open `index.html` in your browser.

The token in `config.js` ends up in a web page where anyone can read it. That's
fine, because it can only do what its permissions and the lists' write rules
allow. Never put a token there that can do more.
