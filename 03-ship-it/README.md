# What's On, shipped: take your events board to production

The code for the JSONPad tutorial
[Ship it: take your events board to production](https://jsonpad.io/docs/tutorials/star-sweep).

This tutorial is a sequel to [tutorial 1](../01-whats-on): it starts from the
finished What's On app, and turns it into something you could run for real. The
backend lives in git and is tested and deployed by GitHub Actions, the site is
on GitHub Pages, and a small Cloudflare Worker receives JSONPad's webhooks and
sends emails. Events get a capacity and a running count of who's going, people
can reset a forgotten password and verify their email address, and three
reports hide an event until you've looked at it.

## What's here

These files are laid out the way your own `whats-on` repository will be by the
end of the tutorial.

| Path | What it is | Chapter |
| --- | --- | --- |
| `site/` | The finished app. Copy it over tutorial 1's, keeping your `config.js` | 4 |
| `.github/workflows/` | `jsonpad.yml` tests the rules and flows and deploys the backend; `site.yml` publishes `site/` to GitHub Pages. GitHub only runs workflows in a repository's top-level `.github` folder, so these are for copying into yours | 2 |
| `worker/` | The server: a Cloudflare Worker that checks webhook signatures, handles each delivery once, and sends emails with [Resend](https://resend.com) (or logs them) | 3 |
| `jsonpad-schema.json`, `rules/` | The four lists (events, RSVPs, attendance, reports) with their schemas, indexes and write rules, and the rules' tests, as a schema sync document with the scope `whats-on` | 1, 4, 6 |
| `flows/` | The RSVP flow (capacity-limited, all or nothing) and the moderation flow (three reports hide an event), with their tests | 4, 6 |
| `scripts/count-rsvps.mjs` | Counts the RSVPs made in tutorial 1 into the attendance list, once | 4 |
| `token-permissions.json` | The app's token's permissions at the end of the tutorial | 4 to 6 |

## Before you deploy them

The files have placeholders where your own values go:

- `site/config.js`: your app's token (tutorial 1's)
- `flows/*.flow.json`: `YOUR-WEBHOOK-ID`, the id of your webhook, in both flows
- `worker/wrangler.toml`: your KV namespace's id, your site's address and your
  email address. The Worker's secrets (`JSONPAD_WEBHOOK_SECRET`,
  `JSONPAD_IDENTITY_SECRET` and, optionally, `RESEND_API_KEY`) never go in a
  file: set them with `npx wrangler secret put`

The tutorial goes through each one. The token in `site/config.js` is public by
design, like tutorial 1's. Your CLI's token and CI's token can do much more, so
they never go in the repository: CI's is a GitHub secret.
