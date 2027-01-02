import assert from "node:assert/strict";

const button = (page, name) => page.getByRole("button", { name, exact: true });

async function testOverview(page, base, api, fixtures) {
  const { parent, child, archived, tag, older, newer } = fixtures;
  let failSecondPage = true;
  await page.route(
    (url) => url.pathname === "/api/v1/bookmarks" && url.searchParams.get("scope") === "all",
    async (route) => {
      const offset = new URL(route.request().url()).searchParams.get("offset");
      if (failSecondPage && offset === "100") {
        await route.fulfill({ status: 503, json: { error: "Test page unavailable" } });
        return;
      }
      const response = await route.fetch();
      const data = await response.json();
      for (const item of data.items) {
        const date = item.id === older.id ? "2025-12-10" : item.id === newer.id ? "2026-01-02" : null;
        if (date) item.created = item.updated = Date.parse(date);
      }
      await route.fulfill({ response, json: data });
    },
  );

  await page.goto(base + "/?folder=" + parent.id);
  await page.getByText(child.title, { exact: true }).first().waitFor();
  await button(page, "Overview").click();
  await page.getByRole("alert").filter({ hasText: "Test page unavailable" }).waitFor();
  assert.equal(await button(page, child.title).count(), 0);
  failSecondPage = false;
  await button(page, "Retry").click();
  await button(page, child.title).waitFor();

  await page.getByRole("region", { name: "Tags" }).getByRole("button", {
    name: "#" + tag.title,
    exact: true,
  }).click();
  await page.waitForURL((url) => url.searchParams.get("tags") === String(tag.id));
  await page.getByText("0 of 1 row(s) selected.", { exact: true }).waitFor();
  assert.equal(await button(page, archived.title).count(), 0);
  const clear = button(page.getByRole("main"), "Clear filters");
  assert.equal((await clear.innerText()).trim(), "Clear");
  await clear.click();

  const search = page.getByRole("textbox", { name: "Filter bookmarks" });
  await search.fill("Overview dated");
  const firstRow = page.locator("tbody tr").first();
  await button(firstRow, newer.title).waitFor();
  await button(page, "Created").click();
  await button(firstRow, older.title).waitFor();
  await button(page, "View").click();
  await page.getByRole("menuitemcheckbox", { name: "Updated", exact: true }).click();
  await button(page, "Updated").click();
  await button(firstRow, older.title).waitFor();
  await button(page, "Updated").click();
  await button(firstRow, newer.title).waitFor();

  await button(page, newer.title).click();
  const editor = page.getByRole("dialog", { name: "Edit Bookmark" });
  const urlField = editor.getByLabel("URL", { exact: true });
  const updatedUrl = "https://overview-review.invalid/updated";
  await urlField.fill(updatedUrl);
  await Promise.all([
    page.waitForResponse((response) => {
      const url = new URL(response.url());
      return url.pathname === "/api/v1/bookmarks" && url.searchParams.get("scope") === "all" && url.searchParams.get("offset") === "100";
    }),
    page.evaluate(() => window.dispatchEvent(new Event("favolink-sync"))),
  ]);
  await page.waitForFunction(() => !document.querySelector('[aria-label="Refresh overview"]').disabled);
  assert.equal(await urlField.inputValue(), updatedUrl);
  await button(editor, "Save changes").click();
  await editor.waitFor({ state: "hidden" });
  const changed = (await api("bookmarks?id=" + newer.id)).items[0];
  assert.equal(changed.url, updatedUrl);
  assert.equal(changed.favicon, "");

  const openDelete = async () => {
    await button(page, "Actions for " + older.title).click();
    await page.getByRole("menuitem", { name: "Delete", exact: true }).click();
  };
  const confirmDelete = page.getByRole("alertdialog", { name: "Delete item?" });
  await openDelete();
  await button(confirmDelete, "Cancel").click();
  assert.equal((await api("bookmarks?id=" + older.id)).total, 1);
  await openDelete();
  await button(confirmDelete, "Delete").click();
  await button(page, older.title).waitFor({ state: "hidden" });
  assert.equal((await api("bookmarks?id=" + older.id)).total, 0);

  await search.fill("Overview batch");
  await page.getByText("0 of 101 row(s) selected.", { exact: true }).waitFor();
  await button(page, "Next page").click();
  await page.getByText("Page 2 of 5", { exact: true }).waitFor();
  await page.getByRole("checkbox", { name: "Select all on page" }).click();
  await button(page, "Select all matching").click();
  await page.getByText("101 of 101 row(s) selected.", { exact: true }).waitFor();
  let batches = 0;
  await page.route("**/api/v1/bookmarks/bulk", (route) => {
    batches++;
    return batches === 2
      ? route.fulfill({ status: 503, json: { error: "Test archive unavailable" } })
      : route.continue();
  });
  await button(page, "Archive selected").click();
  await page.getByText("Updated 100 of 101 bookmarks. Test archive unavailable", { exact: true }).waitFor();
  assert.equal(batches, 2);
  assert.equal((await api("bookmarks?folder=-2&q=Overview+batch")).total, 100);
  await page.locator("tbody").getByText("Archived", { exact: true }).first().waitFor();
  await page.unroute("**/api/v1/bookmarks/bulk");
  await button(page, "Archive selected").click();
  await page.getByText("0 of 101 row(s) selected.", { exact: true }).waitFor();
  assert.equal((await api("bookmarks?folder=-2&q=Overview+batch")).total, 101);
}

async function testAppearance(page, base, api) {
  await api("branding", { name: "Saved Library" }, 200, "PATCH");
  let release;
  const brandingReady = new Promise((resolve) => { release = resolve; });
  await page.route("**/api/v1/branding", async (route) => {
    if (route.request().method() !== "GET") return route.continue();
    const response = await route.fetch();
    await brandingReady;
    await route.fulfill({ response });
  });
  try {
    await page.goto(base);
    await button(page, "Settings").click();
    await page.getByRole("tab", { name: "Appearance", exact: true }).click();
    const appName = page.getByLabel("App name");
    const save = button(page, "Save appearance");
    assert.equal(await appName.inputValue(), "");
    assert.equal(await save.isEnabled(), false);

    release();
    await page.waitForFunction(() => document.querySelector("#branding-name")?.value === "Saved Library");
    assert.equal(await save.isEnabled(), false);
    const theme = page.getByRole("combobox", { name: "Theme", exact: true });
    await theme.click();
    await page.getByRole("option", { name: "Dark", exact: true }).click();
    await page.locator("html.dark").waitFor();
    const image = await page.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = 300;
      canvas.height = 100;
      const ctx = canvas.getContext("2d");
      for (const [i, color] of ["red", "blue", "green"].entries()) {
        ctx.fillStyle = color;
        ctx.fillRect(i * 100, 0, 100, 100);
      }
      return canvas.toDataURL().split(",")[1];
    });
    const uploadImage = async () => {
      const [chooser] = await Promise.all([
        page.waitForEvent("filechooser"),
        button(page, "Upload logo").click(),
      ]);
      await chooser.setFiles({
        name: "wide.png",
        mimeType: "image/png",
        buffer: Buffer.from(image, "base64"),
      });
      await page.getByAltText("Crop logo").evaluate((img) => img.decode());
    };
    await uploadImage();
    await page.getByRole("slider", { name: "Zoom" }).press("End");
    await button(page, "Apply crop").click();
    const [saved] = await Promise.all([
      page.waitForRequest((request) => request.method() === "PATCH" && request.url().endsWith("/branding")),
      save.click(),
    ]);
    assert.equal(Object.hasOwn(saved.postDataJSON(), "name"), false);
    await page.getByText("Appearance updated", { exact: true }).waitFor();
    assert.equal((await api("branding")).name, "Saved Library");
    const crop = await page.evaluate(async () => {
      const response = await fetch("/api/v1/branding/logo");
      const bitmap = await createImageBitmap(await response.blob());
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const ctx = canvas.getContext("2d");
      ctx.drawImage(bitmap, 0, 0);
      const pixel = Array.from(ctx.getImageData(64, 4, 1, 1).data);
      bitmap.close();
      return [canvas.width, canvas.height, ...pixel];
    });
    assert.deepEqual(crop, [128, 128, 0, 0, 255, 255]);
    assert.match(await page.locator('link[rel="icon"]').first().getAttribute("href"), /^\/api\/v1\/branding\/logo\?v=/);
    await button(page, "Reset to default").click();
    await page.waitForFunction(() => document.title === "Favolink");
    assert.deepEqual(await api("branding"), { name: "", hasLogo: false, version: "" });
    assert.equal(
      await page.locator('link[rel="apple-touch-icon"]').getAttribute("href"),
      "/favicons/apple-touch-icon.png",
    );
    await uploadImage();
    const cropper = page.locator('[data-slot="cropper"]');
    await cropper.hover();
    const devtools = await page.context().newCDPSession(page);
    const { result: { objectId } } = await devtools.send("Runtime.evaluate", { expression: "document" });
    const dragListenerCount = async () => {
      const { listeners } = await devtools.send("DOMDebugger.getEventListeners", { objectId });
      return listeners.filter(({ type }) => type === "mousemove" || type === "mouseup").length;
    };
    const baselineCount = await dragListenerCount();
    try {
      await page.mouse.down();
      assert.equal(await dragListenerCount(), baselineCount + 2);
      await button(page, "Cancel").focus();
      await page.keyboard.press("Enter");
      await cropper.waitFor({ state: "detached" });
      assert.equal(await dragListenerCount(), baselineCount);
    } finally {
      await page.mouse.up();
      await devtools.detach();
    }
  } finally {
    release();
  }
}

async function testLoginErrors(browser, base) {
  const page = await browser.newPage();
  try {
    let rateLimited = false;
    await page.route("**/api/v1/auth/login", (route) =>
      rateLimited
        ? route.fulfill({ status: 429, json: { error: "Please wait a minute before trying again." } })
        : route.fulfill({ status: 401, json: { error: "Wrong password" } }),
    );
    await page.goto(base + "/login");
    const password = page.getByLabel("Password", { exact: true });
    await password.fill("first attempt");
    await button(page, "Sign in").click();
    const fieldError = page.locator('[data-slot="form-message"]');
    await fieldError.waitFor();
    assert.equal(await fieldError.textContent(), "Wrong password");
    rateLimited = true;
    await password.fill("second attempt");
    await button(page, "Sign in").click();
    await page.getByRole("alert").filter({ hasText: "Please wait a minute before trying again." }).waitFor();
    assert.equal(await fieldError.count(), 0);
  } finally {
    await page.close();
  }
}

async function testMobileOverview(page, base) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(base);
  await button(page, "Toggle Sidebar").click();
  await button(page, "Overview").click();
  await page.getByRole("heading", { name: "Overview", exact: true }).waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  await button(page, "Toggle Sidebar").click();
  await button(page, "Settings").click();
  await page.getByRole("tab", { name: "Appearance", exact: true }).click();
  await page.getByLabel("App name").waitFor();
  await page.getByRole("combobox", { name: "Theme", exact: true }).click();
  await page.getByRole("option", { name: "Light", exact: true }).click();
  await page.locator("html.light").waitFor();
}

export async function testOverviewAndAppearance({ browser, base, api, cookie }) {
  const context = await browser.newContext({ locale: "en-US", timezoneId: "UTC", viewport: { width: 1280, height: 850 } });
  await context.addCookies([{ name: "session", value: cookie.slice("session=".length), url: base }]);
  await context.addInitScript(() => {
    localStorage.setItem("library:preferences", JSON.stringify({ folderScope: "tree" }));
  });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const ids = [];
  let parent;
  let tag;
  const save = async (title, path, extras = {}) => {
    const result = await api("bookmarks", {
      title,
      url: "https://fixture.invalid/overview-" + path,
      image: "https://fixture.invalid/test.png",
      favicon: "https://fixture.invalid/favicon.png",
      description: "Overview test",
      ...extras,
    }, 201);
    ids.push(result.id);
    return result;
  };
  try {
    parent = await api("folders", { title: "Overview parent" }, 201);
    const folder = await api("folders", { title: "Overview child", parent: parent.id }, 201);
    tag = await api("tags", { title: "Overview tag" }, 201);
    const child = await save("Child folder bookmark", "child", { folder: folder.id, tags: [tag.id] });
    const archived = await save("Archived tag bookmark", "archived", { tags: [tag.id], archived: true });
    const older = await save("Overview dated older", "older");
    const newer = await save("Overview dated newer", "newer");
    for (let i = 0; i < 101; i++) await save("Overview batch " + i, "batch-" + i);
    await testOverview(page, base, api, { parent, child, archived, tag, older, newer });
    await testAppearance(page, base, api);
    await testMobileOverview(page, base);
    await testLoginErrors(browser, base);
    assert.deepEqual(errors, []);
    console.log("Overview recovery, filters, sorting, deletion, branding, mobile navigation and login errors passed");
  } finally {
    await context.close();
    for (let i = 0; i < ids.length; i += 100) {
      await api("bookmarks/bulk", { action: "delete", ids: ids.slice(i, i + 100) });
    }
    if (parent) await api("folders/" + parent.id, {}, 200, "DELETE");
    if (tag) await api("tags/" + tag.id, {}, 200, "DELETE");
  }
}
