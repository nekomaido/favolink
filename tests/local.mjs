import { spawn, execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { chromium } from "playwright-core";
import { once } from "node:events";
mkdirSync(".wrangler", { recursive: true });
const dir = mkdtempSync(join(".wrangler", "test-"));
const cli = "node_modules/wrangler/bin/wrangler.js";
const base = "http://127.0.0.1:18789";
const args = ["--local", "--persist-to", dir];
const run = (...a) => execFileSync(process.execPath, [cli, ...a, ...args]);
run("d1", "execute", "favolink", "--file", "schema.sql");
const server = spawn(
  process.execPath,
  [
    "local-dev.mjs",
    "--port",
    "18789",
    "--assets",
    "./dist-test",
    "--var",
    "TEST_FIXTURE:1",
    "--persist-to",
    dir,
  ],
  { stdio: ["ignore", "inherit", "inherit"] },
);
let cookie = "",
  browser;
async function api(path, body, status = 200, method = body ? "POST" : "GET") {
  const r = await fetch(base + "/api/v1/" + path, {
    method,
    body: body ? JSON.stringify(body) : undefined,
    headers: {
      cookie,
      origin: base,
      "X-Favolink": "1",
      "Content-Type": "application/json",
    },
  });
  const text = await r.text();
  assert.equal(r.status, status, path + " " + text.slice(0, 200));
  cookie = r.headers.get("set-cookie")?.split(";")[0] ?? cookie;
  return JSON.parse(text);
}
try {
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(base + "/api/v1/auth/me")).ok) break;
    } catch {}
    await wait(200);
  }
  assert.equal((await api("auth/me")).setup, true);
  await api("bookmarks", null, 401);
  const user = { username: "test", password: "sample-only-long" };
  if (!process.env.API_ONLY) {
    browser = await chromium.launch({
      channel: process.env.BROWSER_CHANNEL || "chrome",
    });
    const setup = await browser.newPage();
    setup.setDefaultTimeout(5000);
    setup.on("pageerror", console.error);
    await setup.goto(base);
    assert.equal(await setup.title(), "Favolink");
    await setup.getByText("Welcome to Favolink!", { exact: true }).waitFor();
    const manifest = await (await fetch(base + "/manifest.webmanifest")).json();
    assert.equal(manifest.name, "Favolink");
    assert.equal(manifest.short_name, "Favolink");
    for (const icon of manifest.icons) {
      assert.equal(
        await setup.evaluate(async (icon) => {
          const img = new Image();
          img.src = icon.src;
          await img.decode();
          return img.naturalWidth + "x" + img.naturalHeight;
        }, icon),
        icon.sizes,
      );
    }
    await setup.getByText("Get started").click();
    await setup.getByLabel("Username").fill(user.username);
    await setup.getByLabel("Password", { exact: true }).fill(user.password);
    await setup.getByLabel("Confirm Password").fill(user.password);
    await setup.getByRole("button", { name: "Create User" }).click();
    await setup.waitForURL("**/setup/integrations");
    await setup.getByText("Skip for now").click();
    await setup.waitForURL("**/setup/import");
    await setup.getByText("Skip for now").click();
    await setup.getByText("No items.").waitFor();
    await setup.close();
    await api("auth/login", user);
  } else await api("auth/setup", user);
  await api("auth/setup", user, 409);
  const parent = await api("tags", { title: "Design" }, 201);
  const child = await api("tags", { title: "Type", parent: parent.id }, 201);
  await api("tags/" + parent.id, { ...parent, parent: child.id }, 400, "PATCH");
  const url = "https://fixture.invalid/";
  await api("metadata", { url: "http://127.0.0.1/" }, 422);
  await api("metadata", { url: "http://localhost/" }, 422);
  if (process.env.LIVE_PREVIEW) {
    const live = await api("metadata", { url: "https://example.com/" });
    assert.equal(live.title, "Example Domain");
    const site = await api("metadata", { url: "https://dohaonya.com/" });
    console.log("Doha image", site.image);
    assert.ok(site.image && !site.image.includes("&amp;"));
    const preview = await fetch(
      base + "/api/v1/preview?url=" + encodeURIComponent(site.image),
      { headers: { cookie } },
    );
    assert.equal(preview.status, 200);
    assert.match(preview.headers.get("content-type"), /^image\//);
    console.log(
      "Live preview passed:",
      site.title,
      (await preview.arrayBuffer()).byteLength,
    );
  }
  const meta = await api("metadata", { url });
  assert.equal(meta.title, "Fixture");
  assert.equal(meta.image, url + "test.png");
  assert.equal(
    (await api("metadata", { url: url + "twitter" })).image,
    url + "twitter.png",
  );
  assert.equal(
    (await api("metadata", { url: url + "first" })).image,
    url + "first.png?w=1&h=2",
  );
  const saved = await api("bookmarks", { ...meta, url, tags: [child.id] }, 201);
  await api("bookmarks", { ...meta, url }, 409);
  await api("bookmarks", { ...meta, url: "javascript:alert(1)" }, 400);
  await api("bookmarks", { url: "https://example.org", title: "Other" }, 201);
  assert.equal(
    (await api("bookmarks?filter=" + parent.id + "&q=fix")).total,
    1,
  );
  assert.equal((await api("bookmarks?filter=-1")).total, 1);
  assert.equal((await api("bookmarks?limit=1&offset=1")).items[0].id, saved.id);
  for (const expected of ["miss", "hit"]) {
    const r = await fetch(base + "/api/v1/images/" + saved.id, {
      headers: { cookie },
    });
    assert.equal(r.headers.get("x-cache"), expected);
    assert.ok((await r.arrayBuffer()).byteLength);
  }
  assert.equal((await api("storage")).count, 1);
  await api(
    "bookmarks/" + saved.id,
    { ...saved, title: "Updated" },
    200,
    "PATCH",
  );
  assert.equal((await api("bookmarks?q=updated")).total, 1);
  await api("bookmarks/bulk", { action: "delete", ids: [saved.id] });
  assert.equal((await api("bookmarks?q=updated")).total, 0);
  await api("auth/logout", {});
  await api("bookmarks", null, 401);
  await api("auth/login", user);
  assert.equal((await api("storage")).count, 0);
  console.log("API + D1 + R2 checks passed");
  if (process.argv.includes("--extension")) {
    const { testClipper } = await import("../extension/tests/clipper.mjs");
    await testClipper({ dir, base, api, user });
  }
  if (!process.env.API_ONLY) {
    const page = await browser.newPage();
    page.setDefaultTimeout(5000);
    page.on("pageerror", (err) => console.error(err));
    await page.goto(base);
    await page.getByLabel("Username").fill(user.username);
    await page.getByLabel("Password", { exact: true }).fill(user.password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.getByText("Other", { exact: true }).first().waitFor();
    await page.getByText("Add", { exact: true }).first().click();
    await page.getByLabel("URL", { exact: true }).fill("https://test.example");
    await page.getByLabel("Title", { exact: true }).fill("Browser test");
    await page.getByText("Save", { exact: true }).click();
    await page.getByText("Browser test", { exact: true }).first().waitFor();
    assert.equal(
      (await api("related", { url: "https://test.example/" }))[0].title,
      "Browser test",
    );
    for (const layout of ["cards", "table", "list"]) {
      await page.getByRole("button", { name: "View", exact: true }).click();
      await page.getByLabel(layout + " layout").click();
      await page.keyboard.press("Escape");
      await page.locator(".item-list--" + layout).waitFor();
    }
    await page.getByText("Browser test", { exact: true }).first().hover();
    await page.getByLabel("Edit bookmark").first().click();
    await page.getByLabel("Title", { exact: true }).fill("Browser test edited");
    await page.getByText("Save changes", { exact: true }).click();
    await page
      .getByText("Browser test edited", { exact: true })
      .first()
      .waitFor();
    await page.getByPlaceholder("Search...", { exact: true }).fill("Browser");
    await page
      .getByText("Other", { exact: true })
      .first()
      .waitFor({ state: "hidden" });
    await page.getByPlaceholder("Search...", { exact: true }).fill("");
    await page.getByText("Other", { exact: true }).first().waitFor();
    const settings = async () => {
      await page
        .getByRole("button", { name: "Settings", exact: true })
        .first()
        .click();
      await page.getByRole("tab", { name: "Import", exact: true }).click();
    };
    await settings();
    await page.getByRole("tab", { name: /Pocket/ }).click();
    await page.locator("#pocket-csv").setInputFiles({
      name: "test.csv",
      mimeType: "text/csv",
      buffer: Buffer.from("title,url,tags\nImported,https://csv.example,New"),
    });
    await page.getByRole("button", { name: "Import Pocket Bookmarks" }).click();
    await page.getByText("Imported", { exact: true }).first().waitFor();
    await settings();
    const download = page.waitForEvent("download");
    await page.getByText("Export JSON").click();
    assert.equal((await download).suggestedFilename(), "favolink.json");
    const json = JSON.parse(
      readFileSync(await (await download).path(), "utf8"),
    );
    assert.equal(json.items.length, 3);
    assert.equal(json.tags.length, 3);
    await page.locator("#browser-bookmarks-html").setInputFiles({
      name: "test.html",
      mimeType: "text/html",
      buffer: Buffer.from(
        '<DL><DT><H3>Links</H3><DL><DT><A HREF="https://html.example">HTML test</A></DL></DL>',
      ),
    });
    await page
      .getByRole("button", { name: "Import Browser Bookmarks" })
      .click();
    await page.getByText("HTML test", { exact: true }).first().waitFor();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload();
    await page
      .getByText("Browser test edited", { exact: true })
      .first()
      .waitFor();
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.getByRole("button", { name: "Toggle Sidebar" }).first().click();
    await page.getByText("All items", { exact: true }).first().waitFor();
    await page.getByTitle("Links", { exact: true }).first().click();
    await page
      .getByText("Browser test edited", { exact: true })
      .first()
      .waitFor({ state: "hidden" });
    await api("auth/change", {
      ...user,
      current: user.password,
      password: "second-password",
    });
    await api("auth/logout", {});
    await api("auth/login", user, 401);
    await api("auth/login", { ...user, password: "second-password" });
    console.log("Chrome desktop and mobile checks passed");
  }
} finally {
  await browser?.close();
  if (server.exitCode === null) {
    const done = once(server, "exit");
    if (process.platform === "win32")
      execFileSync("taskkill", ["/pid", String(server.pid), "/T", "/F"]);
    else server.kill();
    await done;
  }
  await wait(800);
  rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
}
