# Star Sweep: leaderboards and a multiplayer lobby for a browser game

The code for the JSONPad tutorial
[Add leaderboards and a multiplayer lobby to your browser game](https://jsonpad.io/docs/tutorials/ship-it).

Star Sweep is a small canvas arcade game: steer your ship, catch the falling
stars and dodge the rocks, for sixty seconds. The tutorial gives it player accounts (with a password, or
"Sign in with Discord"), leaderboards with seasons and personal bests, and race
mode: a lobby where players make or join a room, start together on the same
level, and watch each other's scores come in live. There's no game server:
JSONPad stores everything, checks every write, and runs the two flows.

## What's here

| Path | What it is |
| --- | --- |
| [`starter/`](starter) | **Start the tutorial with these.** The finished single-player game, the backend as a schema sync document, and `jsonpad.js` and `live.js` with the JSONPad parts left for you to write |
| `index.html`, `style.css`, `game.js`, `app.js`, `jsonpad.js`, `live.js` | The finished game, as it is at the end of the tutorial |
| `config.js` | Where your token goes |
| `token-permissions.json` | The game's token's permissions, to paste into the token's JSON tab |
| `jsonpad-schema.json`, `rules/`, `flows/` | The three lists (players, runs, rooms) with their schemas, indexes and write rules, and the two flows (joining a room, personal bests), all with their tests, as a schema sync document |
| `extras/live-with-polling.js` | An alternative `live.js` that falls back to polling when realtime isn't available |

## Run the finished game

You'll need [Node.js](https://nodejs.org) 22.12 or later, for the command line
tool.

1. Set up the backend in your JSONPad account with the
   [command line tool](https://jsonpad.io/docs/command-line-tool):

   ```sh
   npm install -g @basementuniverse/jsonpad-cli
   jsonpad config set-profile star-sweep
   jsonpad sync-schema
   ```

   Run `jsonpad sync-schema` from this folder. Syncing flows needs a token
   that's allowed everything, such as your account's default token. It creates
   the `star-sweep-*` lists and flows, and runs the rules' and flows' tests
   first.
2. In the JSONPad dashboard, create an identity group called `star-sweep`, and
   a token for the game with the permissions in `token-permissions.json`.
3. Paste the token's value into `config.js`.
4. Serve this folder (`npx serve`) and open the address it prints.

The token in `config.js` ends up in the game, where anyone can read it. That's
fine, because it can only do what its permissions, the lists' write rules and
the flows allow. Never put a token there that can do more: the one you use with
the command line tool stays on your computer.

"Sign in with Discord" needs a Discord application of your own; the tutorial
shows how to set one up.
