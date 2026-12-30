# Favolink Clipper

Chrome Manifest V3 extension for this Favolink project. The default toolbar action opens the Favolink editor. It uses the theme and account from your Favolink browser session.

## Build and load

From the repository root, use Node.js 24 or newer and run

```sh
npm ci
npm run extension:build
npm run dev
```

1. Open `chrome://extensions` and enable **Developer mode**.
2. Select **Load unpacked** and choose the generated **extension/dist** directory.
3. In the extension options, enter the address you use for Favolink, such as `http://127.0.0.1:8787`. Use HTTPS for remote instances. Save the settings and open Favolink to sign in.
4. Pin Favolink Clipper in Chrome's Extensions menu. Open an ordinary web page and click the pin's toolbar icon. Review the title, URL, description, image, tags and notes, then select **Save**.

The current app and extension should be built together.

## Controls

| Action | Shortcut |
| --- | --- |
| Toolbar action | Ctrl+Shift+S or Command+Shift+S on macOS |
| Always open the editor | Alt+Shift+S or Option+Shift+S on macOS |

If an existing shortcut conflicts, assign a different one at `chrome://extensions/shortcuts`.

Enable **Save in one click** to skip the editor. Accept Chrome's optional permission for the Favolink host. The check mark means Favolink confirmed the save. Duplicates, sign-in requirements and failed requests open the editor. If Chrome blocks session cookies for the request, use the editor. Chrome internal pages cannot be saved.

## Development

Run `npm run extension:dev` in another terminal to watch TypeScript, HTML, CSS and the manifest. Reload the extension on `chrome://extensions` after changes. The same scripts are available as `npm run build` and `npm run dev` inside this directory once the root dependencies are installed.

- `src/background.ts` captures metadata on the active tab in response to a toolbar or keyboard action. Image priority is Open Graph, Twitter and then the first image.
- `src/settings.ts` and `src/options.ts` handle the instance address and one-click preference. Only these settings are stored locally. No password or session token is copied into extension storage.
- `static/` contains the manifest and options page. The editor gets draft fields in the URL fragment, which can appear in browser history. No automatic background browsing takes place.
- `assets.mjs` copies static files and icons from the project. The built extension has no third-party runtime dependencies.
- The manifest public key keeps the unpacked ID stable. If a published build uses another ID, update the exact clipper origin in `server/auth.ts` for one-click saving. Server requests still require a valid session. The origin exception only applies to bookmark creation.

## Testing

```sh
npx playwright-core install chromium --no-shell
npm run extension:test
```

Run from the repository root. Chrome is used for the regular app suite and Playwright Chromium for the extension. Tests use temporary browser profiles and a separate Worker on port 18789. In the test copy, the local host permission is pre-granted and the toolbar handler is invoked programmatically. Verify the actual toolbar button, Chrome permission prompt and keyboard shortcuts manually when packaging.
