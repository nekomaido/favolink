import { settings, hostPattern } from "./settings.js";

// Executed in the active tab's isolated world. Do not reference module variables.
function readPage() {
  const content = (key: string) =>
    document
      .querySelector<HTMLMetaElement>(
        'meta[property="' + key + '"],meta[name="' + key + '"]',
      )
      ?.content.trim();
  let image = "";
  for (const candidate of [
    content("og:image"),
    content("twitter:image"),
    document.querySelector<HTMLImageElement>("img[src]")?.getAttribute("src"),
  ]) {
    if (!candidate?.trim()) continue;
    try {
      const url = new URL(candidate, document.baseURI);
      if (
        /^https?:$/.test(url.protocol) &&
        !url.username &&
        !url.password &&
        url.href.length <= 4096
      ) {
        image = url.href;
        break;
      }
    } catch {}
  }
  return {
    url: location.href,
    title: content("og:title") || document.title,
    description: content("og:description") || content("description") || "",
    image,
  };
}
async function badge(tabId: number, text: string, title: string) {
  await chrome.action.setTitle({ tabId, title });
  await chrome.action.setBadgeBackgroundColor({
    tabId,
    color: text === "✓" ? "#168451" : "#B04F17",
  });
  await chrome.action.setBadgeText({ tabId, text });
}
async function capture(tab: chrome.tabs.Tab, review = false) {
  if (tab.id === undefined) return;
  const tabId = tab.id;
  try {
    const { origin, quick, folder } = await settings();
    if (!tab.url || !/^https?:\/\//i.test(tab.url))
      return badge(tabId, "!", "Open an HTTP or HTTPS page to save it.");
    const url = new URL(tab.url);
    if (url.username || url.password || url.href.length > 4096)
      return badge(tabId, "!", "This address cannot be saved.");
    await badge(tabId, "", "Save to Favolink");
    let page;
    try {
      const [frame] = await chrome.scripting.executeScript({
        target: { tabId },
        func: readPage,
      });
      if (frame.result?.url === tab.url) page = frame.result;
    } catch {
      // Browser-protected pages may expose just the URL and title.
    }
    const data = {
      url: url.href,
      title: (page?.title?.trim() || tab.title || url.hostname).slice(0, 500),
      description: (page?.description || "").slice(0, 4000),
      image: page?.image || "",
    };
    const editor = () =>
      chrome.windows.create({
        type: "popup",
        width: 700,
        height: 800,
        focused: true,
        // The site handles password entry and resumes this draft after login.
        url:
          origin + "/create-item#clip=" + new URLSearchParams(data).toString(),
      });
    if (
      quick &&
      !review &&
      (await chrome.permissions.contains({ origins: [hostPattern(origin)] }))
    ) {
      try {
        const session = await fetch(origin + "/api/v1/auth/me", {
          credentials: "include",
          redirect: "error",
          cache: "no-store",
          signal: AbortSignal.timeout(8000),
        });
        if (!session.ok || (await session.json()).authenticated !== true) {
          return await editor();
        }
        const r = await fetch(origin + "/api/v1/bookmarks", {
          method: "POST",
          credentials: "include",
          redirect: "error",
          signal: AbortSignal.timeout(10000),
          headers: { "Content-Type": "application/json", "X-Favolink": "1" },
          body: JSON.stringify({ ...data, folder }),
        });
        if (r.status === 201 && (await r.json()).id) {
          await badge(tabId, "✓", "Saved to Favolink");
          return;
        }
      } catch {
        /* Recover in the editor without automatically retrying the write. */
      }
    }
    await editor();
  } catch {
    await badge(
      tabId,
      "!",
      "Unable to open Favolink. Check the extension options.",
    );
  }
}
chrome.action.onClicked.addListener((tab) => capture(tab));
chrome.runtime.onMessage.addListener((message, sender) => {
  if (
    message?.action !== "page-shortcut" ||
    sender.frameId !== 0 ||
    !sender.tab?.active ||
    sender.id !== chrome.runtime.id
  )
    return;
  void capture(sender.tab, message.review === true);
});
chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === "install") void chrome.runtime.openOptionsPage();
});
