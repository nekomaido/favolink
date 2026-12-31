# ![Favolink logo](public/favicons/favicon-32x32.png) Favolink

Favolink is a self-hosted bookmark manager for one person.

Search your notes when you forget a title, or filter by tag across folders. Archiving a bookmark keeps its folder and tags.

## Installation

Deploy to [Cloudflare](#cloudflare) or run [Docker](#docker) on your own server. Each installation has a separate library.

### Cloudflare

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/nekomaido/favolink)

[Enable R2](https://developers.cloudflare.com/r2/get-started/), click the button and connect your Git account. Choose a new D1 database and R2 bucket. Use `npm run build` to build and `npm run deploy` to deploy.

For an existing library, follow the [manual deployment steps](#manual-cloudflare-deployment).

### Docker

Run Docker Compose from the project root.

```sh
docker compose up -d --build
```

Open [http://127.0.0.1:8787](http://127.0.0.1:8787/). If the port is busy, set `FAVOLINK_PORT=8788` in the project's `.env` file, rerun Compose and open port 8788.

Compose listens on localhost. For remote access, put an HTTPS reverse proxy on the host. Set `APP_ORIGIN=https://bookmarks.example.com` in `.env`, replacing the example with your public origin.

To update, pull the latest code and repeat the build command.

> [!WARNING]
> Use `docker compose down` to stop Favolink. Adding `-v` deletes the `library` volume at `/data`, including your SQLite database and cached images.

### First sign-in

Set and confirm a password of 12 to 256 characters. Sign in with that password alone. You can change it in **Settings → Authentication**.

Your session renews as you use Favolink or Clipper and expires after 30 days of inactivity.

## Browser extension

[Favolink Clipper](extension/README.md) lets you save pages from Chrome. By default, clicking the toolbar icon opens the bookmark editor. You can turn on one-click saving in the extension settings.

## Local development

Use Node.js 24 or newer. Minimal Linux installations also need `ca-certificates`. Run these commands from the project root.

```sh
npm ci
npm run dev
```

Open [http://127.0.0.1:8787](http://127.0.0.1:8787/). Wrangler stores your development library in `.wrangler/library` and runs without a Cloudflare account. After editing the frontend, run `npm run build` and refresh the page.

## Manual Cloudflare deployment

<details>
<summary>Deploy or update a Worker with Wrangler</summary>

Use Node.js 24 or newer. [Enable R2](https://developers.cloudflare.com/r2/get-started/) and run `npm ci` from the project root if you skipped local setup.

```sh
npx wrangler login
npx wrangler whoami
```

If you have multiple accounts, set [`CLOUDFLARE_ACCOUNT_ID`](https://developers.cloudflare.com/workers/wrangler/system-environment-variables/) to the target account ID in your shell.

If you already have a library, verify the bindings in [wrangler.jsonc](wrangler.jsonc) and skip resource creation.

For a new library, create a [D1 database](https://developers.cloudflare.com/d1/get-started/) and a [private R2 bucket](https://developers.cloudflare.com/r2/buckets/create-buckets/).

```sh
npx wrangler d1 create favolink
npx wrangler r2 bucket create favolink-images
```

Decline prompts to add duplicate bindings. In `wrangler.jsonc`, replace the all-zero `database_id` under `DB` with the UUID from D1. Keep `IMAGES` pointed at `favolink-images`.

Build and publish the Worker.

```sh
npm run build
npm run deploy
```

The deploy script applies [schema.sql](schema.sql) to D1 before publishing the Worker. Your local password and bookmarks stay local.

To check the [Worker package](https://developers.cloudflare.com/workers/wrangler/commands/workers/#deploy) without publishing, run `npx wrangler deploy --dry-run` after building.

</details>

## Reset your password

Run the command for your library from the project root. Enter the new password twice and confirm. This signs out all devices and keeps your bookmarks, folders, tags and images.

| Library | Command |
| --- | --- |
| Docker | `docker compose exec favolink node reset.mjs` |
| Local Wrangler | `npm run reset-auth` |
| Cloudflare | `npm run reset-auth -- --remote` |

For Cloudflare, first run `npx wrangler login` with an account that has D1 write access. Set `CLOUDFLARE_ACCOUNT_ID` and check the database ID in `wrangler.jsonc`. Verify both IDs when prompted. You don't need to redeploy.

If `.wrangler/recovery.json` exists, remote recovery reads it instead of `wrangler.jsonc`. Git ignores this file. Update its `account_id` and `d1_databases` fields if you move the library.

## Tech stack

Both deployments serve the React app and Hono API from the same origin.

| Component | Technology |
| --- | --- |
| Frontend | TypeScript, MobX, Tailwind CSS, Radix UI, dnd kit |
| API | TypeScript, Zod |
| Cloudflare | Workers, D1 with FTS5 search, R2 preview cache |
| Docker | Node.js 24, SQLite with FTS5 search, local preview cache |
| Chrome extension | TypeScript, Manifest V3 |
| Build tools | Vite, Wrangler |

## Acknowledgements

Favolink grew out of [Faved](https://github.com/denho/faved) by Denis Dvali. I replaced the original PHP backend with a TypeScript API built with Hono and added new features.
