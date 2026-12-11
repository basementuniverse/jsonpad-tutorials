# JSONPad tutorials

The code for the [JSONPad](https://jsonpad.io) tutorials. Each tutorial builds
a real app, one step at a time, and this repository has everything you need to
follow along: the starter files you begin with, and the finished app to check
your work against.

The tutorials themselves are in the [JSONPad documentation](https://jsonpad.io/docs).

| Folder | Tutorial | What you'll learn |
| --- | --- | --- |
| [`01-whats-on`](01-whats-on) | [**Build a local events board with no backend**](https://jsonpad.io/docs/tutorials/whats-on) | **Start here.** Lists and items, JSON schemas, indexes (sorting, filtering, searching, aliases and guards), tokens with just the permissions a web page needs, sign-up and sign-in with identities, write rules, version history, and realtime updates. All from the JSONPad dashboard, in plain HTML and JavaScript |
| [`02-star-sweep`](02-star-sweep) | [**Add leaderboards and a multiplayer lobby to your browser game**](https://jsonpad.io/docs/tutorials/star-sweep) | For game developers, and it stands on its own. The command line tool and schema sync, write rules that make cheating hard, flows, realtime, OAuth sign-in with Discord, seasons with tags, and a race-mode lobby with a live scoreboard. Code-first, in plain JavaScript, with the same calls in C# and GDScript |
| [`03-ship-it`](03-ship-it) | [**Ship it: take your events board to production**](https://jsonpad.io/docs/tutorials/ship-it) | The sequel to tutorial 1. The backend in git, tested and deployed by GitHub Actions; the site on GitHub Pages; a Cloudflare Worker for webhooks and emails; a capacity-limited RSVP flow; password reset and email verification; moderation; running it day to day; and an AI agent to help, through JSONPad's MCP servers |

## What you'll need

- A free [JSONPad account](https://jsonpad.io/register). The free plan is
  enough for every tutorial.
- A web browser and a text editor. None of the apps has a build step.
- For tutorials 2 and 3, [Node.js](https://nodejs.org) 22.12 or later, for
  JSONPad's [command line tool](https://jsonpad.io/docs/command-line-tool).
- For tutorial 3, free accounts with [GitHub](https://github.com) and
  [Cloudflare](https://dash.cloudflare.com/sign-up), and optionally
  [Resend](https://resend.com) to send real emails.

## Find out more

- [JSONPad documentation](https://jsonpad.io/docs)
- [Getting started](https://jsonpad.io/docs/getting-started)
- [JSONPad samples](https://github.com/basementuniverse/jsonpad-samples): more
  small apps, each focused on one feature

## Licence

[MIT](LICENSE)
