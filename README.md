# Favolink

A private, single-owner bookmark manager. The browser interface uses React, MobX, Vite and TanStack Query. One Hono Worker serves the API alongside static assets. D1 stores the library and full-text index. A private R2 bucket caches previews by image URL.

## Local setup

Use Node.js 24 or newer with npm. From the project root run

```sh
npm ci
npm run dev
```

Open http://127.0.0.1:8787 and create the owner account. Use a password of at least 12 characters. No default credentials are supplied. The SQL file initializes a fresh database and is safe to rerun. There is no upgrade or migration path from the PHP version.

Wrangler stores local data under `.wrangler/state`. Keep this directory private. The dev command builds the client once and watches Worker changes. Run `npm run build` after changing the client and reload the page.

### Chrome extension

The [Favolink Clipper development guide](extension/README.md) covers setup, permissions, keyboard shortcuts and tests. Run `npm run extension:build` and load `extension/dist` as an unpacked extension. Run `npm run extension:dev` to watch extension sources.

### Website previews

The dev command starts a loopback-only Node helper for public website previews. It checks the resolved addresses at each redirect and connects to a verified public IP. No per-domain configuration is needed. Use npm run dev so the local helper starts with Wrangler. Use **the download icon beside the URL** in the editor or **Refetch metadata** on selected bookmarks. Manual saves work without network access. Responses are capped at 2 MB. Images load on demand through the authenticated API. The cache budget is 8 GB per installation and covers tracked objects only. It is not an account billing limit.

### Library

- Create tags from the bookmark editor. Use the sidebar tag menu to change colors, pin tags or set a parent. Use page selection for batch actions.
- Search matches word prefixes in titles, addresses, descriptions and notes. The tag tree filters results independently. Choose 10, 25, 50 or 100 items per page.
- Settings imports Netscape bookmark HTML, Pocket CSV with url or given_url, and Favolink JSON. Import runs in the open browser tab. Completed records remain if interrupted. Existing URLs are skipped.
- JSON export preserves bookmark fields and tag relationships. Restoring assigns fresh IDs and timestamps. HTML export is for browser interchange. Neither includes account credentials or cached image bytes.

## Verification

```sh
npm run check
npm test
```

The test command builds the frontend and runs an isolated local Worker on port 18789 using temporary D1 and R2 state. Install Chrome, or set BROWSER_CHANNEL to msedge if Edge is installed. Set API_ONLY=1 to omit browser checks. Mock website responses exercise HTML parsing and R2 without external traffic. The test runner removes its own state after shutdown.

## Files

| Path | Responsibility |
| --- | --- |
| frontend/src | Favolink React views, forms and application state |
| src | Worker API client, import and export |
| shared.ts | Shared Zod schemas |
| server/auth.ts | Setup, authentication, rate limiting and sessions |
| server/index.ts | Bookmarks, tag tree, search and bulk actions |
| server/media.ts | Outbound fetch, metadata parsing and cache management |
| schema.sql | Initial D1 tables, indexes and FTS5 triggers |
| wrangler.jsonc | Local Worker configuration and binding names |

## Visual identity

The app and Clipper share [the Favolink vector mark](public/favolink.svg). Run `npm run brand:icons` after editing the SVG, then rebuild the app and extension. The MIT license and original copyright notice are in [LICENSE](LICENSE).

## Hosting considerations

The checked-in D1 identifier is a placeholder. Local work requires no live buckets or databases. For production, provision a database and private bucket, configure the bindings and initialize the schema. Keep the test fixture flag unset. Verify outbound URL policy, password hashing costs and platform quotas on the intended hosting plan before opening access. The CI workflow tests only and does not publish resources.

**Create your account immediately after deployment.** The first person to complete registration becomes the sole owner. Further registration closes automatically.
