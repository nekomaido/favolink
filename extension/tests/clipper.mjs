import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { cpSync, appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { createHash } from "node:crypto";

export async function testClipper({ dir, base, api, user }) {
  // Headless Chromium has no clickable toolbar. In the test copy only, grant the
  // page permissions and expose the same callback as the action button to Playwright.
  const unpacked = resolve(dir, "clipper");
  cpSync("extension/dist", unpacked, { recursive: true });
  const manifest = JSON.parse(
    readFileSync(unpacked + "/manifest.json", "utf8"),
  );
  assert.equal(manifest.name, "Favolink Clipper");
  assert.equal(manifest.action.default_title, "Save to Favolink");
  assert.equal(manifest.commands, undefined);
  const id = createHash("sha256")
    .update(Buffer.from(manifest.key, "base64"))
    .digest("hex")
    .slice(0, 32)
    .replace(/./g, (c) => String.fromCharCode(97 + parseInt(c, 16)));
  manifest.host_permissions = manifest.optional_host_permissions;
  delete manifest.optional_host_permissions;
  writeFileSync(unpacked + "/manifest.json", JSON.stringify(manifest));
  appendFileSync(
    unpacked + "/background.js",
    "\nglobalThis.testClick = capture;\n",
  );
  const context = await chromium.launchPersistentContext(
    resolve(dir, "profile"),
    {
      channel: "chromium",
      headless: true,
      args: [
        "--disable-extensions-except=" + unpacked,
        "--load-extension=" + unpacked,
      ],
    },
  );
  context.setDefaultTimeout(8500);
  try {
    const worker =
      context.serviceWorkers()[0] ??
      (await context.waitForEvent("serviceworker"));
    assert.equal(worker.url(), "chrome-extension://" + id + "/background.js");
    const options = await context.newPage();
    options.on("pageerror", (e) => console.error(e));
    await options.goto("chrome-extension://" + id + "/options.html");
    await options.waitForFunction(
      () => !!document.querySelector("form")?.onsubmit,
    );
    assert.equal(
      await options
        .locator(".fields p:visible, #manageKeys, #nativeKeys")
        .count(),
      0,
    );
    await options.locator("#origin").fill("http://example.com");
    await options.getByRole("button", { name: "Save settings" }).click();
    await options.getByText(/HTTP is only supported/).waitFor();
    await options.locator("#origin").fill(base);
    await options.getByRole("button", { name: "Save settings" }).click();
    await options.getByText("Settings saved.").waitFor();
    assert.equal(
      await options
        .getByRole("link", { name: "Sign in to Favolink" })
        .getAttribute("href"),
      base + "/login",
    );
    const fixture = await context.newPage();
    const sample = base + "/sample?x=a%26b&ref=test#heading";
    await fixture.route("**/sample*", (route) =>
      route.fulfill({
        contentType: "text/html",
        body: '<title>Fallback</title><meta property="og:title" content="Tea &amp; coffee"><meta name="description" content="A test description"><meta name="twitter:image" content="https://fixture.invalid/picture.png?x=1&amp;y=2"><img src="/other.png">',
      }),
    );
    await fixture.goto(sample);
    async function click(review = false) {
      await fixture.bringToFront();
      await worker.evaluate(async (mode) => {
        const [tab] = await chrome.tabs.query({
          active: true,
          lastFocusedWindow: true,
        });
        await globalThis.testClick(tab, mode);
      }, review);
    }
    async function editor(review = false) {
      const popup = context.waitForEvent(
        "page",
        (p) =>
          p.url().startsWith(base + "/create-item") ||
          p.url() === "about:blank" ||
          p.url().startsWith(base + "/login"),
      );
      await click(review);
      return popup;
    }
    const popup = await editor();
    await popup.getByLabel("Password", { exact: true }).waitFor();
    assert.equal(await popup.getByLabel("Username").count(), 0);
    await popup.getByLabel("Password", { exact: true }).fill(user.password);
    await popup.getByRole("button", { name: "Sign in" }).click();
    await popup.getByText("Create Bookmark", { exact: true }).first().waitFor();
    const controlStyle = (element) => {
      const { height, borderRadius, fontSize, fontFamily } =
        getComputedStyle(element);
      return { height, borderRadius, fontSize, fontFamily };
    };
    const fieldStyle = await popup
      .getByLabel("URL", { exact: true })
      .evaluate(controlStyle);
    assert.deepEqual(
      await options.locator("#origin").evaluate(controlStyle),
      fieldStyle,
    );
    assert.deepEqual(
      await options.locator("button[type=submit]").evaluate(controlStyle),
      fieldStyle,
    );
    assert.deepEqual(
      await popup
        .getByRole("combobox", { name: "Folder" })
        .evaluate(controlStyle),
      fieldStyle,
    );
    assert.equal(
      await popup.getByLabel("URL", { exact: true }).inputValue(),
      sample,
    );
    assert.equal(
      await popup.getByLabel("Title", { exact: true }).inputValue(),
      "Tea & coffee",
    );
    assert.equal(
      await popup.getByLabel("Description", { exact: true }).inputValue(),
      "A test description",
    );
    assert.equal(
      await popup.getByLabel("Image URL", { exact: true }).inputValue(),
      "https://fixture.invalid/picture.png?x=1&y=2",
    );
    await popup.getByLabel("Notes", { exact: true }).fill("From clipper");
    const tagInput = popup.getByRole("combobox", { name: "Tags", exact: true });
    await tagInput.fill("Type");
    await popup
      .getByRole("option")
      .filter({ hasText: "#Type" })
      .first()
      .click();
    await tagInput.fill("Animation");
    await popup
      .getByRole("option", { name: /Create new tag.*Animation/ })
      .click();
    await popup.getByRole("combobox", { name: "Folder", exact: true }).click();
    await popup
      .getByRole("option", { name: "Design / Type", exact: true })
      .click();
    await popup.getByLabel("Notes", { exact: true }).click();
    await popup.getByRole("button", { name: "Save", exact: true }).click();
    await popup.getByText("Bookmark Saved!").waitFor();
    const saved = (await api("bookmarks")).items.find((r) => r.url === sample);
    assert.equal(saved.notes, "From clipper");
    const tags = await api("tags");
    const animation = tags.find((t) => t.title === "Animation");
    const folders = await api("folders");
    const design = folders.find((f) => f.title === "Design");
    const type = folders.find((f) => f.title === "Type");
    assert.equal(saved.folder, type.id);
    assert.equal(animation.parent, undefined);
    assert.deepEqual(
      new Set(saved.tags),
      new Set([tags.find((t) => t.title === "Type").id, animation.id]),
    );
    await popup.waitForEvent("close");
    console.log(
      "Clipper review, login, URL encoding, metadata, folder, flat tags and notes passed",
    );
    await options.bringToFront();
    await options.locator("#quick").check();
    assert.deepEqual(
      await options.locator("#folder").evaluate(controlStyle),
      fieldStyle,
    );
    // Folders must be available as soon as one-click saving is enabled.
    await options
      .locator("#folder option")
      .filter({ hasText: "Design / Type" })
      .waitFor({ state: "attached" });
    await options.locator("#folder").selectOption(String(design.id));
    await options.locator("#saveKey").click();
    await options.keyboard.press("Control+Shift+8");
    await options.locator("#reviewKey").click();
    await options.keyboard.press("Control+Shift+8");
    await options.getByText(/Already assigned/).waitFor();
    await options.keyboard.press("Control+Shift+9");
    await options.getByRole("button", { name: "Save settings" }).click();
    await options.getByText("Settings saved.").waitFor();
    await options.reload();
    await options.getByText("Ctrl+Shift+8").waitFor();
    const other = base + "/sample?quick=1";
    await fixture.bringToFront();
    await fixture.goto(other);
    await fixture.evaluate(() =>
      document.body.append(document.createElement("input")),
    );
    await fixture.locator("input").focus();
    await fixture.keyboard.press("Control+Shift+8");
    await fixture.waitForTimeout(250);
    assert.equal(
      (await api("bookmarks")).items.some((r) => r.url === other),
      false,
    );
    await fixture.locator("input").blur();
    await fixture.keyboard.press("Control+Shift+8");
    for (let i = 0; i < 40; i++) {
      await fixture.waitForTimeout(100);
      if ((await api("bookmarks")).items.some((r) => r.url === other)) break;
    }
    assert.equal(
      (await api("bookmarks")).items.filter((r) => r.url === other).length,
      1,
    );
    assert.equal(
      (await api("bookmarks")).items.find((b) => b.url === other).folder,
      design.id,
    );
    const duplicate = await editor();
    await duplicate
      .getByText(/Possible duplicate/)
      .first()
      .waitFor();
    assert.equal(
      await duplicate
        .getByRole("combobox", { name: "Folder", exact: true })
        .innerText(),
      "Design / Type",
    );
    await duplicate.getByLabel("Notes", { exact: true }).fill("Keep my draft");
    await duplicate
      .getByText(/Possible duplicate/)
      .first()
      .click();
    await duplicate.waitForURL("**/*expand-duplicates=1*");
    assert.equal(
      await duplicate.getByLabel("URL", { exact: true }).inputValue(),
      other,
    );
    assert.equal(
      await duplicate.getByLabel("Notes", { exact: true }).inputValue(),
      "Keep my draft",
    );
    assert.equal(
      (await api("bookmarks")).items.filter((r) => r.url === other).length,
      1,
    );
    await duplicate.close();
    await fixture.bringToFront();
    const pending = context.waitForEvent("page", { timeout: 5000 });
    await fixture.keyboard.press("Control+Shift+9");
    const forced = await pending;
    await forced
      .getByText("Create Bookmark", { exact: true })
      .first()
      .waitFor();
    await forced.close();
    await options.bringToFront();
    // Chrome cannot revoke required hosts in this pre-granted test manifest.
    await options.evaluate(() => {
      chrome.permissions.remove = async ({ origins }) => {
        window.removedHosts = origins;
        return true;
      };
    });
    await options.locator("[data-clear=saveKey]").click();
    await options.locator("[data-clear=reviewKey]").click();
    await options.getByRole("button", { name: "Save settings" }).click();
    await options.getByText("Settings saved.").waitFor({ timeout: 5000 });
    assert.deepEqual(
      await options.evaluate(() => window.removedHosts),
      manifest.host_permissions,
    );
    assert.equal(
      await worker.evaluate(
        async () =>
          (await chrome.scripting.getRegisteredContentScripts()).length,
      ),
      0,
    );
    const ids = (await api("bookmarks")).items
      .filter((r) => r.url === sample || r.url === other)
      .map((r) => r.id);
    await api("bookmarks/bulk", { action: "delete", ids });
    await api("tags/" + animation.id, {}, 200, "DELETE");
    await context.clearCookies();
    await options.reload();
    await options
      .getByText("Sign in with your Favolink password to load folders.")
      .waitFor();
    assert.equal(await options.locator("#folder").isDisabled(), true);
    await worker.evaluate(() => {
      const original = globalThis.fetch;
      globalThis.attemptedWrites = 0;
      globalThis.fetch = (...args) => {
        if (args[1]?.method === "POST") globalThis.attemptedWrites++;
        return original(...args);
      };
    });
    const signedOut = await editor();
    await signedOut.getByText("Sign in to Favolink").waitFor();
    assert.equal(await worker.evaluate(() => globalThis.attemptedWrites), 0);
    await signedOut.getByLabel("Password", { exact: true }).fill(user.password);
    await signedOut.getByRole("button", { name: "Sign in" }).click();
    await signedOut.getByLabel("URL", { exact: true }).waitFor();
    assert.equal(
      await signedOut.getByLabel("URL", { exact: true }).inputValue(),
      other,
    );
    await signedOut.close();
    await options.bringToFront();
    await options.locator("#destination").hover();
    await options.getByRole("link", { name: "Open Favolink" }).waitFor();
    assert.equal(
      await options.locator("#folder").inputValue(),
      String(design.id),
    );
    assert.equal(
      await options
        .evaluate(async () =>
          JSON.stringify(await chrome.storage.local.get(null)),
        )
        .then((s) => s.includes(user.password)),
      false,
    );
    console.log(
      "Clipper quick save, duplicates, forced review and signed-out fallback passed",
    );
  } finally {
    await context.close();
  }
}
