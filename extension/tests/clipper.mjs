import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { cpSync, appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { createHash } from "node:crypto";

export async function testClipper({ dir, base, api, user }) {
  // Headless Chromium has no clickable toolbar. In the test copy only, grant the
  // fixture origin and expose the same callback as the action button to Playwright.
  const unpacked = resolve(dir, "clipper");
  cpSync("extension/dist", unpacked, { recursive: true });
  const manifest = JSON.parse(
    readFileSync(unpacked + "/manifest.json", "utf8"),
  );
  assert.equal(manifest.name, "Favolink Clipper");
  assert.equal(manifest.action.default_title, "Save to Favolink");
  const id = createHash("sha256")
    .update(Buffer.from(manifest.key, "base64"))
    .digest("hex")
    .slice(0, 32)
    .replace(/./g, (c) => String.fromCharCode(97 + parseInt(c, 16)));
  manifest.host_permissions = ["http://127.0.0.1/*"];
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
    await options.goto("chrome-extension://" + id + "/options.html");
    await options.locator("#origin").fill("http://example.com");
    await options.getByText("Save settings").click();
    await options.getByText(/HTTP is only supported/).waitFor();
    await options.locator("#origin").fill(base);
    await options.getByText("Save settings").click();
    await options.getByText("Settings saved.").waitFor();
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
    await popup.getByLabel("Username").fill(user.username);
    await popup.getByLabel("Password", { exact: true }).fill(user.password);
    await popup.getByRole("button", { name: "Sign in" }).click();
    await popup.getByText("Create Bookmark", { exact: true }).first().waitFor();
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
    await popup
      .getByPlaceholder("Type to search or create tags...")
      .fill("Type");
    await popup
      .getByRole("option")
      .filter({ hasText: "Design" })
      .first()
      .click();
    await popup.keyboard.press("Escape");
    await popup.getByRole("button", { name: "Save", exact: true }).click();
    await popup.getByText("Bookmark Saved!").waitFor();
    const saved = (await api("bookmarks")).items.find((r) => r.url === sample);
    assert.equal(saved.notes, "From clipper");
    assert.equal(saved.tags.length, 1);
    await popup.waitForEvent("close");
    console.log(
      "Clipper review, login, URL encoding, metadata, nested tags and notes passed",
    );
    await options.bringToFront();
    await options.locator("#quick").check();
    await options.getByText("Save settings").click();
    await options.getByText("Settings saved.").waitFor();
    const other = base + "/sample?quick=1";
    await fixture.goto(other);
    await click();
    assert.equal(
      (await api("bookmarks")).items.filter((r) => r.url === other).length,
      1,
    );
    const duplicate = await editor();
    await duplicate
      .getByText(/Possible duplicate/)
      .first()
      .waitFor();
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
    const forced = await editor(true);
    await forced
      .getByText("Create Bookmark", { exact: true })
      .first()
      .waitFor();
    await forced.close();
    const ids = (await api("bookmarks")).items
      .filter((r) => r.url === sample || r.url === other)
      .map((r) => r.id);
    await api("bookmarks/bulk", { action: "delete", ids });
    await context.clearCookies();
    const signedOut = await editor();
    await signedOut.getByText("Sign in to your account").waitFor();
    console.log(
      "Clipper quick save, duplicates, forced review and signed-out fallback passed",
    );
  } finally {
    await context.close();
  }
}
