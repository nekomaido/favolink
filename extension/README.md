# Favolink Clipper

Chrome Manifest V3 extension for this Favolink project. The default toolbar action opens the Favolink editor. It uses the theme and account from your Favolink browser session.

## Install from GitHub

Download the Clipper ZIP from [Releases](https://github.com/nekomaido/favolink/releases/latest), extract it and open `chrome://extensions`. Enable **Developer mode**, choose **Load unpacked** and select the extracted folder containing `manifest.json`.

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
4. Pin Favolink Clipper in Chrome's Extensions menu. Open an ordinary web page and click the pin's toolbar icon. Review the title, URL, description, image, folder, tags and notes, then select **Save**.

The current app and extension should be built together.

## Controls

| Action | Shortcut |
| --- | --- |
| Toolbar action | Ctrl+Shift+S or Command+Shift+S on macOS |
| Always open the editor | Alt+Shift+S or Option+Shift+S on macOS |

### Custom page shortcuts

Open **Favolink Clipper → Options → Keyboard shortcuts**. Click **Record** next to either action, press a combination such as **Ctrl+Shift+8**, then choose **Save settings**. Allow site access and refresh existing tabs. To replace a shortcut, click its current combination. Use **Clear** and save to remove it.

These extra shortcuts run on ordinary HTTP and HTTPS pages with focus outside editable fields. They require optional access to those pages. Chrome or the operating system can intercept reserved keys. Clearing both shortcuts disables the page listener and requests removal of broad site access.

Chrome's own toolbar and editor shortcuts remain active. Options shows their current assignments. Use **Customize in Chrome** to change them at `chrome://extensions/shortcuts`.

The editor remembers your last folder on this site. Use the folder button to create a new folder. After enabling one-click saves, save settings once to load available folders, choose your default folder and save again. A deleted destination opens the editor for review.

Enable **Save in one click** to skip the editor. Accept Chrome's optional permission for the Favolink host. The check mark means Favolink confirmed the save. Duplicates, sign-in requirements and failed requests open the editor. If Chrome blocks session cookies for the request, use the editor. Chrome internal pages cannot be saved.

## Development

Run `npm run extension:dev` in another terminal to watch TypeScript, HTML, CSS and the manifest. Reload the extension on `chrome://extensions` after changes. The same scripts are available as `npm run build` and `npm run dev` inside this directory once the root dependencies are installed.

- `src/background.ts` captures metadata on the active tab in response to a toolbar or keyboard action. Image priority is Open Graph, Twitter and then the first image.
- `src/settings.ts` and `src/options.ts` handle the instance address, one-click preference and default folder ID. Only these settings are stored locally. No password or session token is copied into extension storage.
- `src/shortcuts.ts` records optional page shortcuts. The isolated page listener sends the action to the extension only when a shortcut matches.
- `static/` contains the manifest and options page. The editor gets draft fields in the URL fragment, which can appear in browser history. No automatic background browsing takes place.
- `assets.mjs` copies the icons, static files and [shared theme](../frontend/src/theme.css). The options page follows the system theme. The bookmark editor uses your Favolink theme. Rebuild both after changing shared colors or corner sizes.
- The manifest public key keeps the unpacked ID stable. If a published build uses another ID, update the exact clipper origin in `server/auth.ts` for one-click saving. Server requests still require a valid session. The origin exception only applies to bookmark creation.

## Release

Push a numeric version tag such as `1.0.1` to publish a GitHub release. The workflow uses the tag for the packaged manifest version and ZIP filename. It runs the extension tests before publishing. For a matching local build, update the version in `extension/package.json` and `extension/static/manifest.json` before tagging.

## Testing

```sh
npx playwright-core install chromium --no-shell
npm run extension:test
```

Run from the repository root. Chrome runs the app suite and Playwright Chromium tests the extension with a temporary profile and Worker on port 18789. The test copy pre-grants web access, simulates permission removal and invokes the toolbar handler programmatically. Tests press the custom shortcuts on a fixture page. Verify Chrome's permission prompts, toolbar button and native shortcuts manually when packaging.
