# Favolink

Favolink is a private, self-hosted bookmark manager for one person.

**Author** · [nekomaido](https://github.com/nekomaido)

## What changed

Favolink replaces the original PHP backend with a TypeScript API built with Hono. A single Cloudflare Worker serves the React app and API, so you don’t need a PHP server.

- Organize bookmarks in nested folders and use flat tags to filter across folders.
- Drag to select multiple bookmarks, then move them together or edit their tags in bulk.
- Search titles, URLs, descriptions and notes with full-text search.
- Save pages from Chrome with customizable shortcuts and an optional one-click save mode.

## Quick deploy to Cloudflare

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/nekomaido/favolink)

For a new library, [enable R2](https://developers.cloudflare.com/r2/get-started/), click the button, and connect your Git account. Choose a new D1 database and R2 bucket. Keep the build and deploy commands set to `npm run build` and `npm run deploy`. Cloudflare creates the resources and the deploy script initializes the database.

**Open the deployed URL immediately and create your account.** The first person to register becomes the owner.

## Tech stack

| Component | Technology |
| --- | --- |
| Frontend | React, TypeScript, MobX, Tailwind CSS, Radix UI, dnd kit |
| API | Hono, TypeScript, Zod |
| Hosting | Cloudflare Workers and static assets |
| Database | Cloudflare D1 (SQLite with FTS5 for full-text search) |
| Preview image cache | Cloudflare R2 |
| Chrome extension | TypeScript, Manifest V3 |
| Development and build | Node.js, Vite, Wrangler |

## Run locally

Install Node.js 24 or newer, then run these commands from the project root.

```sh
npm ci
npm run dev
```

Open [http://127.0.0.1:8787](http://127.0.0.1:8787/) and create your account. Use at least 12 characters for the password.

Local data stays in `.wrangler/library`. No Cloudflare account is required. After editing the frontend, run `npm run build` and refresh.

## Manual Cloudflare deployment

### 1. Connect your account

[Enable R2](https://developers.cloudflare.com/r2/get-started/) and run `npm ci` if you skipped local setup.

```sh
npx wrangler login
npx wrangler whoami
```

If you have multiple accounts, set [`CLOUDFLARE_ACCOUNT_ID`](https://developers.cloudflare.com/workers/wrangler/system-environment-variables/) to the target account ID in your shell before continuing.

### 2. Set up storage once

**Already deployed?** Check that [wrangler.jsonc](wrangler.jsonc) points to your existing database and bucket, then skip to step 3.

For a fresh installation, create a [D1 database](https://developers.cloudflare.com/d1/get-started/) and a [private R2 bucket](https://developers.cloudflare.com/r2/buckets/create-buckets/).

```sh
npx wrangler d1 create favolink
npx wrangler r2 bucket create favolink-images
```

The bindings already exist in [wrangler.jsonc](wrangler.jsonc). Decline any prompts to add them again. Replace the all-zero `database_id` in the `DB` binding with the UUID from D1. Keep `IMAGES` pointed at `favolink-images`.

Initialize the new remote database with [schema.sql](schema.sql).

```sh
npx wrangler d1 execute DB --remote --file=./schema.sql
```

### 3. Publish or update

```sh
npm run build
npx wrangler deploy
```

**On first deployment, open the URL Wrangler prints and register immediately.** The first person to register becomes the sole owner. Local accounts and bookmarks stay local.

To check the [Worker package](https://developers.cloudflare.com/workers/wrangler/commands/workers/#deploy) without publishing, run `npx wrangler deploy --dry-run` after building.

## Recover your account

Run the command from the project root. It shows your username first. Press Ctrl+C if that’s all you need. To reset access, enter a username and a new password, then confirm. This signs out all devices and keeps your bookmarks, folders, tags and images.

- **Local library** — Run `npm run reset-auth`.
- **Cloudflare** — Sign in with `npx wrangler login` using an account with D1 write access. Set `CLOUDFLARE_ACCOUNT_ID` and verify the deployed database ID in `wrangler.jsonc`. Run `npm run reset-auth -- --remote` and check the printed account and database IDs before confirming. No redeploy is needed.

If present, the Git-ignored `.wrangler/recovery.json` takes precedence for remote recovery. It uses the same `account_id` and `d1_databases` fields as Wrangler. Update it if you move the library.

## Acknowledgements

Favolink grew out of [Faved](https://github.com/denho/faved) by Denis Dvali.

[MIT license](LICENSE) · [Report a security issue](SECURITY.md)
