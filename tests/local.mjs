import { spawn, execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { chromium } from "playwright-core";
import { once } from "node:events";
import { resetAuth } from "../scripts/reset-auth.mjs";
import { dockerLibrary } from "./docker.mjs";
const container = process.argv.includes("--docker") ? dockerLibrary() : null;
mkdirSync(".wrangler", { recursive: true });
const dir = mkdtempSync(join(".wrangler", "test-"));
const cli = "node_modules/wrangler/bin/wrangler.js";
let base = "http://127.0.0.1:18789";
const args = ["--local", "--persist-to", dir];
const run = (...a) => execFileSync(process.execPath, [cli, ...a, ...args]);
if (!container) run("d1", "execute", "favolink", "--file", "schema.sql");
const server = container
  ? null
  : spawn(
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
  if (r.ok && ["auth/login", "auth/setup", "auth/change"].includes(path)) {
    assert.match(r.headers.get("set-cookie") ?? "", /Max-Age=2592000\b/i);
  }
  cookie = r.headers.get("set-cookie")?.split(";")[0] ?? cookie;
  return JSON.parse(text);
}
try {
  if (container) base = await container.start();
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(base + "/api/v1/auth/me")).ok) break;
    } catch {}
    await wait(200);
  }
  assert.equal((await api("auth/me")).setup, true);
  await api("bookmarks", null, 401);
  const user = { password: "sample-only-long" };
  const initial = { ...user, confirm_password: user.password };
  await api("auth/setup", user, 400);
  await api("auth/setup", { ...user, confirm_password: "does-not-match" }, 400);
  assert.deepEqual(await api("auth/me"), { setup: true, authenticated: false });
  if (!process.env.API_ONLY) {
    browser = await chromium.launch({
      channel: process.env.BROWSER_CHANNEL || "chrome",
    });
    const setup = await browser.newPage();
    setup.setDefaultTimeout(5000);
    setup.on("pageerror", console.error);
    await setup.goto(base);
    assert.equal(await setup.title(), "Favolink");
    await setup.getByText("Set your password", { exact: true }).waitFor();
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
    assert.equal(await setup.getByLabel("Username").count(), 0);
    await setup.getByLabel("Password", { exact: true }).fill(user.password);
    await setup.getByLabel("Confirm Password").fill("mismatched-password");
    await setup.getByRole("button", { name: "Set password" }).click();
    await setup.getByText("Passwords do not match.").waitFor();
    await setup.getByLabel("Confirm Password").fill(user.password);
    await setup.getByRole("button", { name: "Set password" }).click();
    await setup.waitForURL("**/setup/integrations");
    await setup.getByText("Skip for now").click();
    await setup.waitForURL("**/setup/import");
    await setup.getByText("Skip for now").click();
    await setup.getByText("No items.").waitFor();
    await setup.close();
    await api("auth/login", user);
  } else await api("auth/setup", initial);
  await api("auth/setup", initial, 409);
  assert.deepEqual(await api("auth/me"), { setup: false, authenticated: true });
  const parent = await api("folders", { title: "Design" }, 201);
  const child = await api("folders", { title: "Type", parent: parent.id }, 201);
  await api(
    "folders/" + parent.id,
    { ...parent, parent: child.id },
    400,
    "PATCH",
  );
  assert.deepEqual(child, { id: child.id, title: "Type", parent: parent.id });
  const colorPath = "folders/" + child.id + "/color";
  await api(colorPath, { color: "#123456" }, 400, "PATCH");
  await api(colorPath, { color: "#30d158" }, 200, "PATCH");
  const iconPath = "folders/" + child.id + "/icon";
  await api(iconPath, { icon: "Unknown" }, 400, "PATCH");
  await api(iconPath, { icon: "Reading" }, 200, "PATCH");
  const grandchild = await api(
    "folders",
    { title: "Serif", parent: child.id },
    201,
  );
  assert.equal(grandchild.color, "#30d158");
  assert.equal(grandchild.icon, "Reading");
  const storedGrandchild = (await api("folders")).find(
    (f) => f.id === grandchild.id,
  );
  assert.equal(storedGrandchild.color, "#30d158");
  assert.equal(storedGrandchild.icon, "Reading");
  const plainGrandchild = await api(
    "folders",
    { title: "Sans", parent: child.id, color: null, icon: null },
    201,
  );
  assert.equal(plainGrandchild.color, null);
  assert.equal(plainGrandchild.icon, null);
  await api("folders/" + grandchild.id, {}, 200, "DELETE");
  await api("folders/" + plainGrandchild.id, {}, 200, "DELETE");
  const label = await api("tags", { title: "Type" }, 201);
  const otherLabel = await api("tags", { title: "Reference" }, 201);
  await api("tags", { title: "type" }, 409);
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
  assert.equal(meta.favicon, url + "favicon.png");
  assert.equal(
    (await api("metadata", { url: url + "twitter" })).image,
    url + "twitter.png",
  );
  assert.equal(
    (await api("metadata", { url: url + "first" })).image,
    url + "first.png?w=1&h=2",
  );
  const saved = await api(
    "bookmarks",
    { ...meta, url, folder: child.id, tags: [label.id, otherLabel.id] },
    201,
  );
  const faviconRes = await fetch(base + "/api/v1/favicons/" + saved.id, {
    headers: { cookie },
  });
  assert.equal(faviconRes.status, 200);
  assert.equal(faviconRes.headers.get("content-type"), "image/png");
  const autoEnriched = await api(
    "bookmarks",
    { url: url + "twitter", title: url + "twitter" },
    201,
  );
  assert.equal(autoEnriched.title, "Fixture");
  assert.equal(autoEnriched.image, url + "twitter.png");
  assert.equal(autoEnriched.favicon, url + "favicon.png");
  const customEnriched = await api(
    "bookmarks",
    { url: url + "first", title: "Custom title" },
    201,
  );
  assert.equal(customEnriched.title, "Custom title");
  assert.equal(customEnriched.image, url + "first.png?w=1&h=2");
  await api("bookmarks/bulk", {
    action: "delete",
    ids: [autoEnriched.id, customEnriched.id],
  });
  await api("bookmarks", { ...meta, url }, 409);
  await api("bookmarks", { ...meta, url: "javascript:alert(1)" }, 400);
  await api("bookmarks", { url: "https://example.org", title: "Other" }, 201);
  assert.equal(
    (await api("bookmarks?folder=" + parent.id + "&deep=1&q=fix")).total,
    1,
  );
  assert.equal((await api("bookmarks?folder=" + parent.id)).total, 0);
  assert.equal((await api("bookmarks?folder=-1")).total, 1);
  assert.equal((await api("bookmarks?tags=none")).total, 1);
  assert.equal(
    (
      await api(
        "bookmarks?folder=" +
          parent.id +
          "&deep=1&tags=" +
          label.id +
          "," +
          otherLabel.id +
          "&q=fix",
      )
    ).total,
    1,
  );
  assert.equal((await api("bookmarks?tags=" + label.id + ",99999")).total, 1);
  assert.equal((await api("bookmarks?tags=99998,99999")).total, 0);
  const directCounts = (await api("counts")).byFolder;
  assert.equal(directCounts[parent.id] ?? 0, 0);
  assert.equal(directCounts[child.id], 1);
  const archive = { action: "archive", ids: [saved.id] };
  await api("bookmarks/bulk", archive);
  await api("bookmarks/bulk", archive);
  const counts = await api("counts");
  assert.equal(counts.archived, 1);
  assert.equal(counts.all, 1);
  assert.equal(counts.byTag[label.id] ?? 0, 0);
  assert.equal(counts.byFolder[child.id] ?? 0, 0);
  assert.equal((await api("bookmarks?q=fix")).total, 0);
  assert.equal((await api("bookmarks?tags=" + label.id)).total, 0);
  assert.equal((await api("bookmarks?scope=all")).total, 2);
  const archivedPage = await api("bookmarks?folder=-2&q=fix");
  assert.equal(archivedPage.total, 1);
  assert.equal(archivedPage.items[0].archived, true);
  assert.equal(archivedPage.items[0].folder, child.id);
  await api("bookmarks/bulk", { action: "restore", ids: [saved.id] });
  assert.deepEqual(
    (await api("bookmarks?folder=" + child.id)).items[0].tags,
    saved.tags,
  );
  await api("bookmarks/bulk", archive);
  const temp = await api("folders", { title: "Temp" }, 201);
  const tempChild = await api(
    "folders",
    { title: "Inside", parent: temp.id },
    201,
  );
  await api("bookmarks/bulk", {
    action: "move",
    ids: [saved.id],
    folder: tempChild.id,
  });
  assert.equal((await api("bookmarks?folder=" + temp.id)).total, 0);
  assert.equal((await api("bookmarks?folder=" + child.id)).total, 0);
  assert.equal(
    (await api("bookmarks?folder=" + tempChild.id)).items[0].id,
    saved.id,
  );
  assert.equal((await api("bookmarks?folder=" + temp.id + "&deep=1")).total, 1);
  await api("folders/" + temp.id, {}, 200, "DELETE");
  const released = (await api("bookmarks?q=fix")).items[0];
  assert.equal(released.folder, null);
  assert.deepEqual(released.tags, [label.id, otherLabel.id]);
  await api("bookmarks/bulk", {
    action: "move",
    ids: [saved.id],
    folder: child.id,
  });
  await api("bookmarks/bulk", { action: "move", ids: [saved.id] }, 400);
  assert.equal((await api("bookmarks?limit=1&offset=1")).items[0].id, saved.id);
  for (const expected of ["miss", "hit"]) {
    if (container && expected === "hit") base = await container.start();
    const r = await fetch(base + "/api/v1/images/" + saved.id, {
      headers: { cookie },
    });
    assert.equal(r.headers.get("x-cache"), expected);
    assert.ok((await r.arrayBuffer()).byteLength);
  }
  assert.equal((await api("storage")).count, 2);
  const { favicon: savedFavicon, ...legacyPayload } = saved;
  const updated = await api(
    "bookmarks/" + saved.id,
    { ...legacyPayload, title: "Updated" },
    200,
    "PATCH",
  );
  assert.equal(updated.favicon, savedFavicon);
  assert.equal((await api("bookmarks?q=updated")).total, 1);
  const changedSite = await api(
    "bookmarks/" + saved.id,
    { ...legacyPayload, title: "Updated", url: "https://different-site.invalid/" },
    200,
    "PATCH",
  );
  assert.equal(changedSite.favicon, "");
  await api("bookmarks/bulk", { action: "delete", ids: [saved.id] });
  assert.equal((await api("bookmarks?q=updated")).total, 0);
  await api("auth/logout", {});
  await api("bookmarks", null, 401);
  assert.deepEqual(await api("auth/login", { password: "short" }, 401), {
    error: "Wrong password",
  });
  await api("auth/login", user);
  assert.equal((await api("storage")).count, 0);
  const legacyBookmarks = [];
  for (const name of ["legacy-a", "legacy-b"]) {
    const row = await api("bookmarks", { ...meta, url: url + name }, 201);
    legacyBookmarks.push(row);
    const cleared = await api("bookmarks/" + row.id, { ...row, favicon: "" }, 200, "PATCH");
    assert.equal(cleared.favicon, "");
  }
  for (const [i, expected] of ["miss", "hit"].entries()) {
    const response = await fetch(base + "/api/v1/favicons/" + legacyBookmarks[i].id, { headers: { cookie } });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("x-cache"), expected);
    assert.ok((await response.arrayBuffer()).byteLength);
  }
  await api("bookmarks/bulk", { action: "delete", ids: [legacyBookmarks[0].id] });
  const sharedIcon = await fetch(base + "/api/v1/favicons/" + legacyBookmarks[1].id, { headers: { cookie } });
  assert.equal(sharedIcon.headers.get("x-cache"), "hit");
  await sharedIcon.arrayBuffer();
  await api("bookmarks/bulk", { action: "delete", ids: [legacyBookmarks[1].id] });
  let cached = (await api("storage")).count;
  for (let i = 0; cached && i < 20; i++) {
    await wait(50);
    cached = (await api("storage")).count;
  }
  assert.equal(cached, 0);
  console.log(
    container
      ? "Docker API, SQLite and image persistence passed"
      : "API + D1 + R2 checks passed",
  );
  if (process.argv.includes("--extension")) {
    const { testClipper } = await import("../extension/tests/clipper.mjs");
    await testClipper({ dir, base, api, user });
  }
  if (!process.env.API_ONLY) {
    const page = await browser.newPage();
    page.setDefaultTimeout(5000);
    const folderField = (name = "Folder") =>
      page.getByRole("combobox", { name, exact: true });
    const chooseFolder = async (path, name = "Folder", capture) => {
      const field = folderField(name);
      await field.click();
      const option = page.getByRole("option", { name: path, exact: true });
      await option.waitFor();
      if (capture && process.env.CAPTURE_UI) {
        await page
          .getByRole("listbox")
          .evaluate((el) =>
            Promise.all(el.getAnimations().map((a) => a.finished)),
          );
        await page.screenshot({ path: ".wrangler/" + capture + ".png" });
      }
      await option.click();
      await page.getByRole("listbox").waitFor({ state: "hidden" });
      assert.equal(await field.innerText(), path);
    };
    page.on("pageerror", (err) => console.error(err));
    await page.goto(base);
    await page.getByLabel("Password", { exact: true }).waitFor();
    assert.equal(await page.getByLabel("Username").count(), 0);
    await page.getByLabel("Password", { exact: true }).fill(user.password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.getByText("Other", { exact: true }).first().waitFor();
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await page.getByLabel("URL", { exact: true }).fill(url + "first");
    await page
      .locator('input[name="title"]')
      .evaluate(
        (el) =>
          new Promise((resolve, reject) => {
            const deadline = Date.now() + 3000;
            const check = () => {
              if (el.value === "Fixture") resolve(true);
              else if (Date.now() > deadline)
                reject(new Error("Auto-fetch title timed out: " + el.value));
              else setTimeout(check, 50);
            };
            check();
          }),
      );
    assert.equal(
      await page.getByLabel("Image URL", { exact: true }).inputValue(),
      url + "first.png?w=1&h=2",
    );
    await page.getByLabel("URL", { exact: true }).fill("https://test.example");
    await page.getByLabel("Title", { exact: true }).fill("Browser test");
    await page.getByLabel("Image URL", { exact: true }).fill(meta.image);
    await chooseFolder("Design / Type");
    await page.getByText("Save", { exact: true }).click();
    await page.getByText("Browser test", { exact: true }).first().waitFor();
    assert.equal(
      (await api("related", { url: "https://test.example/" }))[0].title,
      "Browser test",
    );
    const selectMode = page.getByRole("button", {
      name: "Select bookmarks",
      exact: true,
    });
    const actions = page.getByRole("toolbar", { name: "Bookmark actions" });
    const bookmarks = page.locator("[data-bookmark]");
    const checkboxes = bookmarks.getByRole("checkbox");
    for (const layout of ["list", "table", "cards"]) {
      await page.getByRole("button", { name: "Layout", exact: true }).click();
      await page.getByLabel(layout + " layout").click();
      assert.equal(
        await page
          .getByRole("menuitemcheckbox", { name: "Folder", exact: true })
          .count(),
        0,
      );
      await page.keyboard.press("Escape");
      await page.locator(".item-list--" + layout).waitFor();
      assert.equal(await checkboxes.count(), 0);
      await selectMode.click();
      assert.deepEqual(
        await page
          .locator("header button[aria-label]")
          .evaluateAll((buttons) =>
            buttons
              .slice(-4)
              .map((button) => button.getAttribute("aria-label")),
          ),
        ["Select bookmarks", "Select all", "Layout", "Sort"],
      );
      assert.ok(
        await page
          .getByRole("button", { name: "Sort", exact: true })
          .isVisible(),
      );
      assert.equal(await checkboxes.count(), await bookmarks.count());
      const firstCheck = checkboxes.first();
      assert.equal(await firstCheck.isChecked(), false);
      await firstCheck.click();
      assert.equal(await firstCheck.isChecked(), true);
      assert.equal(
        await bookmarks.first().getAttribute("aria-selected"),
        "true",
      );
      await firstCheck.press("Space");
      assert.equal(await firstCheck.isChecked(), false);
      await firstCheck.click();
      await actions
        .getByRole("button", { name: "Select all", exact: true })
        .click();
      await page
        .locator("header")
        .getByLabel("Clear all", { exact: true })
        .waitFor();
      assert.equal(
        await bookmarks.getByRole("checkbox", { checked: true }).count(),
        await bookmarks.count(),
      );
      await actions
        .getByRole("button", { name: "Clear all", exact: true })
        .click();
      await actions.waitFor({ state: "hidden" });
      await page
        .locator("header")
        .getByRole("button", { name: "Select all", exact: true })
        .click();
      await actions.waitFor();
      assert.equal(
        await bookmarks.getByRole("checkbox", { checked: true }).count(),
        await bookmarks.count(),
      );
      assert.equal(
        await page.locator("[data-bookmark][aria-selected=true]").count(),
        await page.locator("[data-bookmark]").count(),
      );
      await page
        .locator("header")
        .getByRole("button", { name: "Clear all", exact: true })
        .click();
      await actions.waitFor({ state: "hidden" });
      assert.equal(
        await bookmarks.getByRole("checkbox", { checked: true }).count(),
        0,
      );
      await selectMode.click();
      assert.equal(await checkboxes.count(), 0);
      assert.equal(
        await page.getByLabel("Open folder Design / Type").count(),
        0,
      );
    }
    const card = page
      .locator("[data-bookmark]")
      .filter({ hasText: "Browser test" })
      .first();
    const cover = card.locator("img.item__image");
    await cover.waitFor();
    const menuTrigger = card.getByRole("button", { name: "Open menu" });
    assert.equal(await menuTrigger.getAttribute("data-variant"), "ghost");
    await menuTrigger.click();
    const menu = page.getByRole("menu");
    await menu.getByText("Edit bookmark").waitFor();
    for (const name of ["Edit bookmark", "Refetch metadata", "Archive", "Delete"]) {
      assert.equal(await menu.getByRole("menuitem", { name }).locator("svg").count(), 1);
    }
    assert.equal(await menu.getByText("Make a copy").count(), 0);
    await page.keyboard.press("Escape");
    await menu.waitFor({ state: "hidden" });
    await menuTrigger.click();
    await menu.getByRole("menuitem", { name: "Delete" }).click();
    await page.getByRole("alertdialog").getByText("Cancel").click();
    await page.getByRole("alertdialog").waitFor({ state: "hidden" });
    await menu.waitFor({ state: "hidden" });
    const archiveTarget = page
      .getByRole("navigation", { name: "Library" })
      .getByRole("button", { name: /^Archived/ });
    const showAll = page
      .getByRole("navigation", { name: "Library" })
      .getByRole("button", { name: /^All bookmarks/ });
    await cover.click({ button: "right" });
    await menu.getByRole("menuitem", { name: "Archive", exact: true }).click();
    await card.waitFor({ state: "detached" });
    await archiveTarget.click();
    const headerPath = page.locator("header [data-slot=breadcrumb]");
    await headerPath.getByText("Archived", { exact: true }).waitFor();
    assert.equal(await headerPath.locator("svg:not(.lucide-x)").count(), 0);
    await card.getByRole("button", { name: "Open menu" }).click();
    await menu.getByRole("menuitem", { name: "Restore" }).click();
    await card.waitFor({ state: "detached" });
    await showAll.click();
    const dropOn = async (target) => {
      await cover.hover();
      await page.mouse.down();
      const point = await target.boundingBox();
      await page.mouse.move(point.x + 25, point.y + 16, { steps: 16 });
      await page.locator('[data-over="true"]').waitFor();
      await page.mouse.up();
      await card.waitFor({ state: "detached" });
      await page
        .locator(".library-drag-preview")
        .waitFor({ state: "detached" });
    };
    await dropOn(archiveTarget);
    await archiveTarget.click();
    await dropOn(showAll);
    await showAll.click();
    await cover.waitFor();
    console.log(
      "Archive context menu, restore and sidebar drag-and-drop passed",
    );
    const firstBox = await bookmarks.first().boundingBox();
    const secondBox = await bookmarks.nth(1).boundingBox();
    const dragBox = async () => {
      await page.mouse.move(firstBox.x - 7, firstBox.y + 8);
      await page.mouse.down();
      await page.mouse.move(secondBox.x + 40, secondBox.y + 70, { steps: 8 });
      await page.locator("[data-marquee]").waitFor();
      await actions.waitFor();
      assert.equal(
        await bookmarks.getByRole("checkbox", { checked: true }).count(),
        2,
      );
    };
    await dragBox();
    await page.keyboard.press("Escape");
    await page.mouse.up();
    await actions.waitFor({ state: "hidden" });
    assert.equal(await checkboxes.count(), 0);
    await dragBox();
    await page.mouse.up();
    await page.locator("[data-marquee]").waitFor({ state: "hidden" });
    assert.equal(
      await bookmarks.getByRole("checkbox", { checked: true }).count(),
      2,
    );
    await actions.getByLabel("Clear selection").click();
    await actions.waitFor({ state: "hidden" });
    console.log("Bookmark menu, marquee selection and cancellation passed");
    assert.equal(await card.getByLabel("Edit bookmark").count(), 0);
    await selectMode.click();
    await cover.click();
    await actions.waitFor();
    assert.equal(await page.getByRole("dialog").count(), 0);
    assert.equal(await card.getAttribute("aria-selected"), "true");
    assert.equal(await card.getByRole("checkbox").isChecked(), true);
    await actions.getByLabel("Clear selection").click();
    await actions.waitFor({ state: "hidden" });
    await cover.click();
    const editDialog = page.getByRole("dialog", { name: "Edit Bookmark" });
    await editDialog.waitFor();
    assert.equal(await editDialog.getByRole("button", { name: "Save as copy" }).count(), 0);
    assert.equal(
      await editDialog.getByRole("button", { name: "New folder" }).count(),
      0,
    );
    const expectFocus = async (locator) => {
      await page.waitForFunction(
        (element) => element === document.activeElement,
        await locator.elementHandle(),
      );
    };
    await expectFocus(editDialog.getByLabel("URL", { exact: true }));
    await editDialog.getByRole("button", { name: "Preview image" }).click();
    const imageDialog = page.getByRole("dialog", { name: "Image Preview" });
    await imageDialog.waitFor();
    await page.keyboard.press("Escape");
    await imageDialog.waitFor({ state: "detached" });
    await editDialog
      .getByRole("button", { name: "Delete", exact: true })
      .click();
    await page.getByRole("alertdialog").waitFor();
    await page.keyboard.press("Escape");
    await page.getByRole("alertdialog").waitFor({ state: "detached" });
    await chooseFolder("Unorganized");
    await page.keyboard.press("Escape");
    await editDialog.waitFor({ state: "detached" });
    await expectFocus(card);
    await page.getByText("Browser test", { exact: true }).first().click();
    await page.getByLabel("Title", { exact: true }).fill("Browser test edited");
    assert.equal(await folderField().innerText(), "Design / Type");
    const tagInput = page.getByPlaceholder("Type to search or create tags...");
    await tagInput.fill("live2d");
    await page.getByRole("option", { name: /Create new tag.*live2d/ }).click();
    await page.getByLabel("Title", { exact: true }).click();
    const [response] = await Promise.all([
      page.waitForResponse(
        (r) =>
          r.request().method() === "PATCH" &&
          r.url().includes("/api/v1/bookmarks/"),
      ),
      page.getByText("Save changes", { exact: true }).click(),
    ]);
    assert.equal(response.status(), 200, await response.text());
    const live = (await api("tags")).find((tag) => tag.title === "live2d");
    assert.ok(live);
    assert.deepEqual((await api("bookmarks?q=edited")).items[0].tags, [
      live.id,
    ]);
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
    assert.equal(
      await page.getByRole("button", { name: /^Export / }).count(),
      0,
    );
    await page.getByRole("tab", { name: "Export", exact: true }).click();
    const download = page.waitForEvent("download");
    await page.getByText("Export JSON").click();
    assert.equal((await download).suggestedFilename(), "favolink.json");
    const json = JSON.parse(
      readFileSync(await (await download).path(), "utf8"),
    );
    assert.equal(json.items.length, 3);
    assert.equal(json.tags.length, 4);
    assert.equal(json.folders.length, 2);
    assert.equal(json.folders.find((f) => f.id === child.id).color, "#30d158");
    assert.equal(json.folders.find((f) => f.id === child.id).icon, "Reading");
    assert.equal(
      json.items.find((b) => b.title === "Browser test edited").folder,
      child.id,
    );
    const htmlDownload = page.waitForEvent("download");
    await page.getByText("Export HTML").click();
    const exported = readFileSync(await (await htmlDownload).path(), "utf8");
    assert.match(
      exported,
      /<h3>Design<\/h3>[\s\S]*<h3>Type<\/h3>[\s\S]*tags="live2d"/i,
    );
    const restore = json.items.find((b) => b.title === "Browser test edited");
    await page.getByRole("tab", { name: "Import", exact: true }).click();
    await page.locator("#browser-bookmarks-html").setInputFiles({
      name: "test.json",
      mimeType: "application/json",
      buffer: Buffer.from(
        JSON.stringify({
          folders: [
            {
              id: 99,
              title: "Print",
              parent: 98,
              color: "#ff453a",
              icon: "Design",
            },
            { id: 98, title: "Artwork", parent: null },
          ],
          tags: [{ id: 97, title: "UX/UI" }],
          items: [
            {
              ...restore,
              title: "Imported artwork",
              url: "https://print.example",
              folder: 99,
              tags: [97],
            },
          ],
        }),
      ),
    });
    await page
      .getByRole("button", { name: "Import Browser Bookmarks" })
      .click();
    await page.getByText("Imported artwork", { exact: true }).waitFor();
    const restored = (await api("bookmarks?q=artwork")).items[0];
    const restoredFolders = await api("folders");
    const print = restoredFolders.find((f) => f.title === "Print");
    assert.equal(print.color, "#ff453a");
    assert.equal(print.icon, "Design");
    assert.equal(
      print.parent,
      restoredFolders.find((f) => f.title === "Artwork").id,
    );
    assert.equal(restored.folder, print.id);
    assert.deepEqual(restored.tags, [
      (await api("tags")).find((t) => t.title === "UX/UI").id,
    ]);
    await settings();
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
    const htmlItem = (await api("bookmarks?q=html")).items[0];
    assert.equal(
      (await api("folders")).find((f) => f.id === htmlItem.folder).title,
      "Links",
    );
    assert.deepEqual(htmlItem.tags, []);
    const library = page.getByRole("navigation", { name: "Library" });
    const findBookmark = page
      .getByText("Browser test edited", { exact: true })
      .first();
    const all = library.getByRole("button", { name: /All bookmarks/ });
    await page.getByTitle("Design", { exact: true }).click();
    await page.getByText("No items.").waitFor();
    const toggleShowSubfolders = async () => {
      await page.getByRole("button", { name: "Layout", exact: true }).click();
      await page.getByRole("menuitemcheckbox", { name: "Show subfolders" }).click();
      await page.getByRole("menu").waitFor({ state: "detached" });
      await library.waitFor();
    };
    assert.equal(await library.getByLabel("Folder settings").count(), 0);
    const folderRows = library.locator("[data-folder-name]");
    const countedRows = await folderRows.allTextContents();
    assert.ok(countedRows.includes("Design0"));
    assert.ok(countedRows.includes("Type1"));
    await toggleShowSubfolders();
    await findBookmark.waitFor();
    await page
      .locator("header")
      .getByText("Including subfolders", { exact: true })
      .waitFor();
    assert.deepEqual(await folderRows.allTextContents(), countedRows);
    await toggleShowSubfolders();
    await page.getByText("No items.").waitFor();
    assert.equal(
      await page
        .locator("header")
        .getByText("Including subfolders", { exact: true })
        .count(),
      0,
    );
    assert.deepEqual(await folderRows.allTextContents(), countedRows);
    await library.getByTitle("Type", { exact: true }).click();
    await findBookmark.waitFor();
    const folderPath = page
      .locator("header")
      .getByRole("navigation", { name: "Folder path" });
    await folderPath.getByText("Type", { exact: true }).waitFor();
    assert.equal(await folderPath.locator("[data-folder-icon]").count(), 0);
    await folderPath.getByText("Type", { exact: true }).click();
    await page.getByRole("menuitem", { name: "Design" }).waitFor();
    await page.keyboard.press("Escape");
    await page.getByRole("menu").waitFor({ state: "hidden" });
    const designIcon = library
      .getByTitle("Design", { exact: true })
      .locator("svg");
    const toggleDesign = library.getByLabel("Toggle Design", { exact: true });
    for (let i = 0; i < 2; i++) {
      await toggleDesign.click();
      assert.equal(
        await designIcon.getAttribute("data-folder-icon"),
        "Default",
      );
      assert.ok(
        await designIcon.evaluate((el) =>
          el.classList.contains("lucide-folder"),
        ),
      );
    }
    await folderPath
      .getByRole("button", { name: "Design", exact: true })
      .click();
    await page.getByText("No items.").waitFor();
    await library.getByTitle("Type", { exact: true }).click();
    await findBookmark.waitFor();
    const filterPanel = page.getByRole("region", { name: "Tags" });
    assert.equal(
      await page
        .locator("header")
        .getByRole("button", { name: "Filter by tags" })
        .count(),
      0,
    );
    assert.equal(await library.getByLabel("Find folder").count(), 0);
    assert.equal(await filterPanel.getByLabel("Find tag").count(), 0);
    const artworkTag = filterPanel.getByRole("button", { name: "#UX/UI" });
    const artwork = page.getByText("Imported artwork", { exact: true });
    const tagLayout = () =>
      filterPanel.locator("button[aria-pressed]").evaluateAll((buttons) =>
        buttons.map((button) => button.getBoundingClientRect().toJSON()),
      );
    const initialTags = await tagLayout();
    const resultsArea = page.locator("[data-library-scroll]");
    const initialArea = await resultsArea.boundingBox();
    await artworkTag.click();
    await artwork.waitFor();
    await folderPath.getByText("#UX/UI", { exact: true }).waitFor();
    assert.equal(await folderPath.getByLabel("Folder path: All bookmarks").count(), 0);
    assert.equal(new URL(page.url()).searchParams.has("folder"), false);
    await findBookmark.waitFor({ state: "hidden" });
    await filterPanel.getByRole("button", { name: /#live2d/ }).click();
    await filterPanel.getByRole("button", { name: "#live2d", pressed: true }).waitFor();
    await folderPath.getByText("2 tags", { exact: true }).waitFor();
    assert.deepEqual(await tagLayout(), initialTags);
    assert.deepEqual(await resultsArea.boundingBox(), initialArea);
    await findBookmark.waitFor();
    await artwork.waitFor();
    await artworkTag.click();
    await artwork.waitFor({ state: "hidden" });
    await filterPanel.getByRole("button", { name: "#UX/UI", pressed: false }).waitFor();
    await folderPath.getByText("#live2d", { exact: true }).waitFor();
    await findBookmark.waitFor();
    await library.getByTitle("Type", { exact: true }).click();
    await folderPath.getByText("Type", { exact: true }).waitFor();
    assert.equal(new URL(page.url()).searchParams.has("tags"), false);
    await filterPanel.getByRole("button", { name: /Untagged/ }).click();
    await page.getByText("HTML test", { exact: true }).waitFor();
    assert.equal(await folderPath.getByLabel("Folder path: All bookmarks").count(), 0);
    assert.deepEqual(await tagLayout(), initialTags);
    await folderPath.getByText("Untagged", { exact: true }).waitFor();
    await folderPath.getByLabel("Clear tag filters").click();
    await folderPath.getByText("All bookmarks", { exact: true }).waitFor();
    assert.equal(await folderPath.locator("svg").count(), 0);
    await findBookmark.waitFor();
    await page.getByText("HTML test", { exact: true }).waitFor();
    await library.getByRole("button", { name: "New folder" }).click();
    const folderName = library.getByLabel("Folder name", { exact: true });
    await folderName.waitFor();
    assert.equal(await folderName.inputValue(), "Untitled");
    assert.equal(await page.getByRole("dialog").count(), 0);
    await folderName.fill("Studio");
    await folderName.press("Enter");
    await library.getByTitle("Studio", { exact: true }).waitFor();
    await page.getByText("No items.").waitFor();
    await all.click();
    await findBookmark.waitFor();
    const studio = library.getByTitle("Studio", { exact: true });
    const studioTarget = library
      .locator('[data-over="true"]')
      .getByTitle("Studio", { exact: true });
    const studioIcon = await studio.locator("svg").getAttribute("class");
    const checkStudioTarget = async () => {
      await studioTarget.waitFor();
      assert.equal(
        await studio.locator("svg").getAttribute("class"),
        studioIcon,
      );
    };
    const beforeMove = await api("bookmarks?q=edited");
    await page.evaluate(() => {
      window.nativeDrags = 0;
      document.addEventListener("dragstart", () => window.nativeDrags++);
    });
    await cover.scrollIntoViewIfNeeded();
    const box = await cover.boundingBox();
    await page.mouse.move(box.x + 80, box.y + 48);
    await page.mouse.down();
    await page.mouse.move(box.x + 120, box.y + 55, { steps: 6 });
    const preview = page.locator(".library-drag-preview");
    await preview.locator("img").waitFor();
    assert.equal(await page.evaluate(() => window.nativeDrags), 0);
    assert.equal(await preview.count(), 1);
    assert.equal(await card.isVisible(), false);
    const floating = preview.locator(".drag-card");
    await floating.evaluate((el) =>
      Promise.all(el.getAnimations().map((a) => a.finished)),
    );
    const compact = await floating.boundingBox();
    assert.ok(compact.width < box.width && compact.height < box.height);
    await page.keyboard.press("Escape");
    await page.mouse.up();
    await preview.waitFor({ state: "detached" });
    await cover.waitFor();
    assert.equal(await page.getByRole("dialog").count(), 0);
    await page.mouse.move(box.x + 80, box.y + 48);
    await page.mouse.down();
    await page.mouse.move(box.x + 120, box.y + 55, { steps: 6 });
    await preview.locator("img").waitFor();
    assert.equal(
      await preview.locator("strong").innerText(),
      "Browser test edited",
    );
    const destination = await studio.boundingBox();
    await page.mouse.move(destination.x + 18, destination.y + 16, {
      steps: 10,
    });
    await checkStudioTarget();
    const [moved] = await Promise.all([
      page.waitForResponse((r) => r.url().endsWith("/bookmarks/bulk")),
      page.mouse.up(),
    ]);
    assert.equal(moved.status(), 200);
    await preview.waitFor({ state: "detached" });
    assert.equal(await page.locator("[data-dragging]").count(), 0);
    const afterMove = await api("bookmarks?q=edited");
    assert.equal(afterMove.total, 1);
    assert.equal(afterMove.items[0].id, beforeMove.items[0].id);
    assert.equal(
      (await api("bookmarks?folder=" + child.id + "&q=edited")).total,
      0,
    );
    await studio.click();
    await page
      .getByText("HTML test", { exact: true })
      .waitFor({ state: "hidden" });
    await findBookmark.waitFor();
    await selectMode.click();
    await card.click();
    await page.getByLabel("Move bookmarks").click();
    await chooseFolder("Design / Type", "Folder", "move-picker");
    await page.getByRole("button", { name: "Move bookmarks" }).last().click();
    await page.getByText("No items.").waitFor();
    await all.click();
    await findBookmark.waitFor();
    assert.equal((await api("bookmarks?q=edited")).items[0].folder, child.id);
    const other = page
      .locator("[data-bookmark]")
      .filter({ hasText: "Other" })
      .first();
    await selectMode.click();
    await other.click();
    await card.click();
    await actions.waitFor();
    await actions.getByLabel("Edit tags").click();
    const bulkTagInput = page.getByPlaceholder(
      "Type to search or create tags...",
    );
    await bulkTagInput.fill("Batch");
    await bulkTagInput.press("Enter");

    const applyTags = page.getByRole("button", { name: "Apply changes" });
    await applyTags.click();
    await applyTags.waitFor({ state: "detached" });
    const batch = (await api("tags")).find((tag) => tag.title === "Batch");
    const tagged = await api("bookmarks?tags=" + batch.id);
    assert.equal(tagged.total, 2);
    assert.deepEqual(tagged.items.find((item) => item.title === "Other").tags, [
      batch.id,
    ]);
    assert.ok(
      tagged.items
        .find((item) => item.title === "Browser test edited")
        .tags.includes(live.id),
    );
    await actions.getByLabel("Edit tags").click();
    await page.getByRole("button", { name: "Apply #live2d to all" }).click();
    await applyTags.click();
    await applyTags.waitFor({ state: "detached" });
    assert.ok(
      (await api("bookmarks?tags=" + batch.id)).items.every((item) =>
        item.tags.includes(live.id),
      ),
    );
    console.log("Bulk tag creation and partial tags passed");
    const grabSelection = async () => {
      await cover.hover();
      const start = await cover.boundingBox();
      await page.mouse.down();
      await page.mouse.move(
        start.x + start.width / 2 + 24,
        start.y + start.height / 2,
        { steps: 6 },
      );
      await preview.locator("b").waitFor();
      assert.equal(await preview.locator("b").innerText(), "2");
      assert.deepEqual(await preview.locator("strong").allTextContents(), [
        "Browser test edited",
        "Other",
      ]);
      assert.equal(await card.isVisible(), false);
      assert.equal(await other.isVisible(), false);
      assert.equal(await page.locator("[data-dragging]").count(), 2);
    };
    await grabSelection();
    if (process.env.CAPTURE_UI) {
      await preview.evaluate((el) =>
        Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)),
      );
      await page.screenshot({ path: ".wrangler/multi-drag.png" });
    }
    await page.keyboard.press("Escape");
    await page.mouse.up();
    await preview.waitFor({ state: "detached" });
    await card.waitFor();
    await other.waitFor();
    assert.equal((await api("bookmarks?q=edited")).items[0].folder, child.id);
    await grabSelection();
    const drop = await studio.boundingBox();
    await page.mouse.move(drop.x + 30, drop.y + 18, { steps: 10 });
    await checkStudioTarget();
    const [groupMove] = await Promise.all([
      page.waitForResponse((r) => r.url().endsWith("/bookmarks/bulk")),
      page.mouse.up(),
    ]);
    assert.equal(groupMove.status(), 200);
    await preview.waitFor({ state: "detached" });
    const studioId = (await api("folders")).find(
      (f) => f.title === "Studio",
    ).id;
    const contents = await api("bookmarks?folder=" + studioId);
    assert.deepEqual(contents.items.map((b) => b.title).sort(), [
      "Browser test edited",
      "Other",
    ]);
    assert.equal(await page.locator("[data-dragging]").count(), 0);
    console.log(
      "Multi-select preview, cancellation and two-bookmark move passed",
    );
    await actions.getByLabel("Clear selection").click();
    await studio.scrollIntoViewIfNeeded();
    const setColor = async (target, name, current) => {
      await target.click({ button: "right" });
      const colors = page.getByRole("group", { name: "Folder color" });
      await colors.waitFor();
      assert.equal(await colors.getByRole("menuitemradio").count(), 9);
      await colors
        .getByRole("menuitemradio", { name: current, checked: true })
        .waitFor();
      if (process.env.CAPTURE_UI && name === "Blue")
        await page
          .getByRole("menu")
          .screenshot({ path: ".wrangler/folder-colors.png" });
      const [response] = await Promise.all([
        page.waitForResponse(
          (r) => r.url().endsWith("/color") && r.request().method() === "PATCH",
        ),
        colors.getByRole("menuitemradio", { name }).click(),
      ]);
      assert.ok(response.ok());
      await colors.waitFor({ state: "hidden" });
    };
    await setColor(studio, "Blue", "Default");
    const chooseIcon = async (target, current, next) => {
      await target.click({ button: "right" });
      await page.getByRole("menuitem", { name: "Change icon" }).hover();
      const icons = page.getByRole("group", { name: "Folder icon" });
      await icons.waitFor();
      assert.equal(await icons.getByRole("menuitemradio").count(), 24);
      await icons
        .getByRole("menuitemradio", { name: current, checked: true })
        .waitFor();
      if (process.env.CAPTURE_UI && next === "Music")
        await page.screenshot({ path: ".wrangler/folder-icons.png" });
      const [response] = await Promise.all([
        page.waitForResponse(
          (r) => r.url().endsWith("/icon") && r.request().method() === "PATCH",
        ),
        icons.getByRole("menuitemradio", { name: next }).click(),
      ]);
      assert.ok(response.ok());
      await target.locator('[data-folder-icon="' + next + '"]').waitFor();
    };
    await chooseIcon(studio, "Default", "Music");
    await studio.locator('svg[style*="color"]').waitFor();
    assert.equal(
      await studio.locator("svg").evaluate((el) => el.style.color),
      "rgb(10, 171, 255)",
    );
    const labelBox = await studio.locator("[data-name]").boundingBox();
    const iconBox = await studio.locator("svg").boundingBox();
    await studio.dblclick();
    assert.deepEqual(await folderName.boundingBox(), labelBox);
    await folderName.fill("Cancel edit");
    const expanded = await folderName.boundingBox();
    assert.ok(expanded.width > labelBox.width);
    assert.equal(expanded.x, labelBox.x);
    assert.equal(expanded.height, labelBox.height);
    await folderName.fill("W".repeat(100));
    assert.ok(
      (await folderName.boundingBox()).width <
        (await library.boundingBox()).width,
    );
    await folderName.fill("A");
    assert.ok((await folderName.boundingBox()).width < labelBox.width);
    assert.deepEqual(
      await library
        .locator("[data-folder-handle]:has(+ span input) svg")
        .boundingBox(),
      iconBox,
    );
    await folderName.press("Escape");
    await studio.press("F2");
    await folderName.fill("Studio archive");
    await folderName.press("Enter");
    await library.getByTitle("Studio archive").click({ button: "right" });
    await page.getByRole("menuitem", { name: "Move folder" }).click();
    await chooseFolder("Design", "Parent folder");
    await page.getByRole("button", { name: "Move folder" }).click();
    const archive = library.getByTitle("Studio archive");
    await archive.waitFor();
    await archive.locator('[data-folder-icon="Music"]').waitFor();
    assert.equal(
      (await api("folders")).find((f) => f.title === "Studio archive").icon,
      "Music",
    );
    await chooseIcon(archive, "Music", "Default");
    assert.equal(
      (await api("folders")).find((f) => f.title === "Studio archive").color,
      "#0aabff",
    );
    await setColor(archive, "Default", "Blue");
    await archive.locator('svg[style*="color"]').waitFor({ state: "detached" });
    assert.equal(
      (await api("folders")).find((f) => f.title === "Studio archive").color,
      null,
    );
    const moveFolder = async (from, to, parentId) => {
      await from.hover();
      const start = await from.boundingBox();
      await page.mouse.down();
      await page.mouse.move(
        start.x + start.width / 2 + 18,
        start.y + start.height / 2,
        { steps: 5 },
      );
      await preview.waitFor();
      assert.equal(await preview.innerText(), "Studio archive");
      assert.equal(await preview.locator(".drag-card").count(), 0);
      const end = await to.boundingBox();
      await page.mouse.move(end.x + end.width / 2, end.y + end.height / 2, {
        steps: 10,
      });
      const [res] = await Promise.all([
        page.waitForResponse(
          (r) =>
            r.request().method() === "PATCH" &&
            r.url().includes("/api/v1/folders/"),
        ),
        page.mouse.up(),
      ]);
      assert.equal(res.status(), 200);
      const result = await res.json();
      assert.equal(result.parent, parentId);
      await page.waitForFunction((root) => {
        const row = document
          .querySelector('button[title="Studio archive"]')
          ?.closest("[data-library-item]");
        if (!row) return false;
        return (
          !row.parentElement.parentElement.closest("[data-library-item]") &&
          (row.parentElement.parentElement.tagName === "NAV") === root
        );
      }, parentId === null);
    };
    await moveFolder(archive, library.locator("[data-drop-root]"), null);
    await moveFolder(
      archive,
      library.getByTitle("Design", { exact: true }),
      parent.id,
    );
    await moveFolder(
      archive,
      library.getByRole("button", { name: /All bookmarks/ }),
      null,
    );
    await moveFolder(
      archive,
      library.getByTitle("Design", { exact: true }),
      parent.id,
    );
    await archive.click({ button: "right" });
    const moveMenu = page.getByRole("menuitem", { name: "Move folder" });
    await moveMenu.waitFor();
    assert.equal(
      await page
        .getByRole("menuitem", { name: /pin folder|move to root/i })
        .count(),
      0,
    );
    await moveMenu.click();
    await chooseFolder("Root", "Parent folder");
    const [rootMove] = await Promise.all([
      page.waitForResponse(
        (r) =>
          r.request().method() === "PATCH" &&
          r.url().includes("/api/v1/folders/"),
      ),
      page.getByRole("button", { name: "Move folder" }).click(),
    ]);
    assert.equal((await rootMove.json()).parent, null);
    console.log(
      "Card click, image drag and folder nesting and root moves passed",
    );
    await page.getByRole("button", { name: "Add", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Create Bookmark" });
    await dialog.getByLabel("Title", { exact: true }).fill("Keep my draft");
    await dialog.getByRole("button", { name: "New folder" }).click();
    await page.getByLabel("Folder name").fill("Reading");
    await page.getByLabel("Folder name").press("Enter");
    await folderField().filter({ hasText: "Reading" }).waitFor();
    assert.equal(
      await dialog.getByLabel("Title", { exact: true }).inputValue(),
      "Keep my draft",
    );
    await dialog.getByLabel("Title", { exact: true }).press("Escape");
    await dialog.waitFor({ state: "detached" });
    await expectFocus(page.getByRole("button", { name: "Add", exact: true }));
    console.log(
      "Folder navigation, library-wide tag filters, drag-and-drop and bulk move passed",
    );
    const addTag = filterPanel.getByRole("button", {
      name: "Add tag",
      exact: true,
    });
    await addTag.click();
    const newTag = filterPanel.getByLabel("Tag name", { exact: true });
    await newTag.waitFor();
    assert.equal(await newTag.inputValue(), "Untitled");
    await newTag.fill("Sketches");
    await newTag.press("Enter");
    const sketches = filterPanel.getByRole("button", { name: "#Sketches" });
    const tagBox = await sketches.boundingBox();
    await sketches.dblclick();
    assert.deepEqual(
      await filterPanel.locator("[aria-pressed]:has(input)").boundingBox(),
      tagBox,
    );
    const initialWidth = (await newTag.boundingBox()).width;
    await newTag.fill("Longer tag name");
    assert.ok((await newTag.boundingBox()).width > initialWidth);
    await newTag.fill("A");
    assert.ok((await newTag.boundingBox()).width < initialWidth);
    await newTag.fill("Textures");
    await newTag.blur();
    const textures = filterPanel.getByRole("button", { name: "#Textures" });
    await textures.waitFor();
    assert.equal(await textures.getAttribute("aria-pressed"), "false");
    await textures.press("F2");
    await newTag.fill("Discard");
    await newTag.press("Escape");
    await textures.waitFor();
    assert.ok((await api("tags")).some((t) => t.title === "Textures"));
    console.log("Inline sidebar tag creation, rename and cancellation passed");
    const tagButton = filterPanel.getByRole("button", {
      name: "#live2d",
      exact: true,
    });
    await tagButton.click();
    await filterPanel
      .getByRole("button", { name: "#live2d", pressed: true })
      .waitFor();
    assert.equal(await filterPanel.getByLabel("Delete tags").count(), 0);
    await tagButton.click({ button: "right" });
    const removeTag = page.getByRole("menuitem", { name: "Delete tag" });
    const confirmTag = page.getByRole("alertdialog", {
      name: "Delete #live2d?",
    });
    await removeTag.click();
    await confirmTag.getByRole("button", { name: "Cancel" }).click();
    await confirmTag.waitFor({ state: "detached" });
    assert.equal((await api("bookmarks?tags=" + live.id)).total, 2);
    await tagButton.click({ button: "right" });
    await removeTag.click();
    await confirmTag.getByRole("button", { name: "Delete tag" }).click();
    await tagButton.waitFor({ state: "detached" });
    await page.getByText("HTML test", { exact: true }).waitFor();
    assert.equal(
      (await api("tags")).some((tag) => tag.id === live.id),
      false,
    );
    assert.equal((await api("bookmarks?tags=" + batch.id)).total, 2);

    await page
      .getByRole("button", { name: "Settings", exact: true })
      .first()
      .click();
    const settingsDialog = page.getByRole("dialog", { name: "Settings" });
    assert.equal(await settingsDialog.getByLabel("Username").count(), 0);
    const changePassword = settingsDialog.getByRole("form", {
      name: "Change password",
    });
    await changePassword.getByLabel("Current password").fill("test");
    await changePassword
      .getByLabel("New password", { exact: true })
      .fill("example-only-123");
    await changePassword
      .getByLabel("Confirm new password")
      .fill("different-test-123");
    await changePassword
      .getByRole("button", { name: "Change password" })
      .click();
    await changePassword.getByText("Passwords don't match").waitFor();
    await settingsDialog.getByRole("tab", { name: "Integrations" }).click();
    await settingsDialog
      .getByText("Browser Extension", { exact: true })
      .waitFor();
    await settingsDialog.getByRole("tab", { name: "About" }).click();
    await settingsDialog.getByText("MIT License", { exact: true }).waitFor();
    const aboutText = await settingsDialog.innerText();
    const { version } = JSON.parse(readFileSync("package.json", "utf8"));
    assert.ok(aboutText.includes("Version " + version + " · By nekomaido"));
    assert.ok(!aboutText.includes("Your private bookmark library"));
    assert.ok(!aboutText.includes(new URL(page.url()).origin));
    assert.equal(await settingsDialog.locator('[data-slot="card"]').count(), 0);
    await page.getByRole("tab", { name: "Storage" }).click();
    const clearCache = page.getByRole("button", { name: "Clear cache" });
    const cacheDialog = page.getByRole("alertdialog", {
      name: "Clear image cache?",
    });
    await clearCache.click();
    await cacheDialog.waitFor();
    await page.keyboard.press("Escape");
    await cacheDialog.waitFor({ state: "detached" });
    assert.ok((await api("storage")).count > 0);
    await clearCache.click();
    await cacheDialog.getByRole("button", { name: "Clear cache" }).click();
    await cacheDialog.waitFor({ state: "detached" });
    await page.getByText(/^0 images/).waitFor();
    assert.equal((await api("bookmarks?q=edited")).items[0].image, meta.image);
    await page.keyboard.press("Escape");
    await page.getByRole("dialog").waitFor({ state: "detached" });
    console.log("Tag and image cache confirmation dialogs passed");
    if (process.env.CAPTURE_UI)
      await page.screenshot({ path: ".wrangler/folder-desktop.png" });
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
    if (process.env.CAPTURE_UI)
      await page.screenshot({ path: ".wrangler/folder-mobile.png" });
    await page.setViewportSize({ width: 320, height: 568 });
    const mobileSearch = page
      .locator('header [data-slot="input-group"]')
      .filter({
        has: page.getByLabel("Search bookmarks", { exact: true }),
      });
    assert.ok((await mobileSearch.boundingBox()).width >= 180);
    assert.ok(
      (await mobileSearch.boundingBox()).y > (await selectMode.boundingBox()).y,
    );
    for (const layout of ["list", "table", "cards"]) {
      await page.getByLabel("Layout", { exact: true }).click();
      await page.getByLabel(layout + " layout").click();
      await page.keyboard.press("Escape");
      await page.locator(".item-list--" + layout).waitFor();
      assert.ok(
        await page.evaluate(() =>
          [
            ...document.querySelectorAll(
              "header, [data-bookmark], [data-slot=table-container], [data-pagination]",
            ),
          ].every((element) => element.scrollWidth <= element.clientWidth + 1),
        ),
        layout + " fits the mobile viewport",
      );
    }
    await findBookmark.click();
    await editDialog.waitFor();
    const saveButton = editDialog.getByRole("button", { name: "Save changes" });
    await saveButton.evaluate((button) =>
      Promise.all(
        button
          .closest('[role="dialog"]')
          .getAnimations()
          .map((a) => a.finished),
      ),
    );
    const saveBox = await saveButton.boundingBox();
    assert.ok(saveBox.y + saveBox.height <= 568);
    await editDialog.getByRole("button", { name: "Cancel" }).click();
    await editDialog.waitFor({ state: "detached" });
    await selectMode.click();
    await checkboxes.first().click();
    await actions.getByLabel("Select all", { exact: true }).click();
    await actions.getByLabel("Clear all", { exact: true }).waitFor();
    assert.ok(
      await actions.evaluate((bar) => bar.scrollWidth <= bar.clientWidth),
    );
    await actions.getByLabel("Clear selection").click();
    await page.getByRole("button", { name: "Toggle Sidebar" }).first().click();
    await all.waitFor();
    await filterPanel.waitFor();
    const mobileLinks = library.getByTitle("Links", { exact: true }).first();
    await mobileLinks.evaluate((el) =>
      Promise.all(
        (el.closest('[data-slot="sheet-content"]') ?? el)
          .getAnimations()
          .map((a) => a.finished),
      ),
    );
    const linksBox = await mobileLinks.boundingBox();
    await mobileLinks.dispatchEvent("contextmenu", {
      bubbles: true,
      cancelable: true,
      clientX: linksBox.x + linksBox.width / 2,
      clientY: linksBox.y + linksBox.height / 2,
    });
    await page.getByRole("menuitem", { name: "Change icon" }).click();
    const iconPanel = page.getByRole("group", { name: "Folder icon" });
    await iconPanel.waitFor();
    const iconBounds = await iconPanel.boundingBox();
    assert.ok(iconBounds.x >= 0 && iconBounds.x + iconBounds.width <= 320);
    await page.keyboard.press("Escape");
    await iconPanel.waitFor({ state: "hidden" });
    await page.setViewportSize({ width: 390, height: 844 });
    if (process.env.CAPTURE_UI) {
      await filterPanel.getByLabel("Add tag").hover();
      await page.screenshot({ path: ".wrangler/drag-sidebar.png" });
    }
    await library.getByTitle("Links", { exact: true }).first().click();
    await page
      .getByText("Browser test edited", { exact: true })
      .first()
      .waitFor({ state: "hidden" });
    await page.getByText("HTML test", { exact: true }).first().waitFor();
    await api("auth/change", {
      confirm_password: "second-password",
      current: user.password,
      password: "second-password",
    });
    await api("auth/logout", {});
    await api("auth/login", user, 401);
    await api("auth/login", { ...user, password: "second-password" });
    console.log("Chrome desktop and mobile checks passed");
    await page.close();
    const { testOverviewAndAppearance } = await import("./overview-appearance.mjs");
    await testOverviewAndAppearance({ browser, base, api, cookie });
  }
  const beforeReset = await api("bookmarks");
  const recovered = { password: "new-test-password" };
  if (container) await container.reset(recovered);
  else
    await resetAuth(false, dir, {
      password: async () => recovered.password,
      confirm: async () => true,
    });
  await api("bookmarks", null, 401);
  await api("auth/login", recovered);
  assert.deepEqual(await api("bookmarks"), beforeReset);
  // Only the recovered session remains in the isolated test library.
  const setExpiry = (expires) =>
    container
      ? container.setSessionExpiry(expires)
      : run(
          "d1",
          "execute",
          "favolink",
          "--command",
          "UPDATE sessions SET expires=" + expires,
        );
  const checkSession = () =>
    fetch(base + "/api/v1/auth/me", { headers: { cookie } });
  assert.equal((await checkSession()).headers.has("set-cookie"), false);
  setExpiry(Date.now() + 3600000);
  const renewed = await checkSession();
  assert.equal((await renewed.json()).authenticated, true);
  const header = renewed.headers.get("set-cookie");
  assert.equal(header?.split(";")[0], cookie);
  assert.match(header, /Max-Age=2592000\b/i);
  assert.equal((await checkSession()).headers.has("set-cookie"), false);
  setExpiry(Date.now() - 1000);
  const expired = await checkSession();
  assert.equal((await expired.json()).authenticated, false);
  assert.equal(expired.headers.has("set-cookie"), false);
  await api("bookmarks", null, 401);
  console.log("30-day session renewal and inactivity expiry passed");
  console.log(
    "Password reset, session revocation and bookmark preservation passed",
  );
} finally {
  await browser?.close();
  container?.close();
  if (server?.exitCode === null) {
    const done = once(server, "exit");
    if (process.platform === "win32")
      execFileSync("taskkill", ["/pid", String(server.pid), "/T", "/F"]);
    else server.kill();
    await done;
  }
  await wait(800);
  rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
}
