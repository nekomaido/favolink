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
  let favicon = "";
  const linkHref = (selector: string) =>
    document.querySelector<HTMLLinkElement>(selector)?.getAttribute("href");
  for (const candidate of [
    linkHref('link[rel~="apple-touch-icon"][href]'),
    linkHref('link[rel~="icon"][href]'),
    "/favicon.ico",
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
        favicon = url.href;
        break;
      }
    } catch {}
  }
  return {
    url: location.href,
    title: content("og:title") || document.title,
    description: content("og:description") || content("description") || "",
    image,
    favicon,
  };
}
// Executed in the active tab's isolated world. Do not reference module variables.
function renderToast(
  state: "saving" | "saved" | "dismiss",
  label: string,
  detail: string,
) {
  const id = "favolink-clipper-toast";
  const existing = document.getElementById(id) as
    | (HTMLDivElement & { _timer?: number })
    | null;
  if (state === "dismiss") {
    if (existing) {
      clearTimeout(existing._timer);
      existing.remove();
    }
    return;
  }
  const host = existing ?? (document.createElement("div") as HTMLDivElement & { _timer?: number });
  if (!existing) {
    host.id = id;
    host.style.cssText =
      "position:fixed;top:16px;right:16px;z-index:2147483647;pointer-events:none;";
    host.attachShadow({ mode: "open" });
    (document.body || document.documentElement).append(host);
  }
  clearTimeout(host._timer);
  const root = host.shadowRoot!;
  const icon =
    state === "saving"
      ? '<span class="icon saving" aria-hidden="true"><svg viewBox="0 0 20 20" fill="none"><circle class="track" cx="10" cy="10" r="7.5" stroke-width="2"/><path class="arc" d="M10 2.5A7.5 7.5 0 0 1 17.5 10" stroke-width="2" stroke-linecap="round"/></svg></span>'
      : '<span class="icon saved" aria-hidden="true"><svg viewBox="0 0 20 20" fill="none"><circle class="bg" cx="10" cy="10" r="9"/><path class="check" d="M6.2 10.3L8.8 12.9L14 7.5" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/></svg></span>';
  root.innerHTML =
    "<style>" +
    ":host{all:initial;position:fixed;top:16px;right:16px;z-index:2147483647;pointer-events:none;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;}" +
    ".card{display:flex;align-items:center;gap:10px;max-width:300px;padding:10px 14px;border-radius:12px;background:#ffffff;color:#111111;border:1px solid rgba(0,0,0,.09);box-shadow:0 10px 30px rgba(0,0,0,.14),0 2px 6px rgba(0,0,0,.06);opacity:0;transform:translateY(-8px) scale(.96);transition:opacity .2s cubic-bezier(.16,1,.3,1),transform .24s cubic-bezier(.16,1,.3,1);}" +
    ".card.show{opacity:1;transform:translateY(0) scale(1);}" +
    ".card.hide{opacity:0;transform:translateY(-6px) scale(.97);}" +
    ".icon{display:grid;place-items:center;width:20px;height:20px;flex:none;}" +
    ".icon svg{width:20px;height:20px;display:block;}" +
    ".saving svg{animation:spin .75s linear infinite;}" +
    ".saving .track{stroke:rgba(0,0,0,.14);}" +
    ".saving .arc{stroke:#111111;}" +
    ".saved{animation:pop .28s cubic-bezier(.22,1.25,.36,1) both;}" +
    ".saved .bg{fill:#16a34a;}" +
    ".saved .check{stroke:#ffffff;stroke-dasharray:16;stroke-dashoffset:16;animation:draw .26s .08s ease-out forwards;}" +
    ".text{min-width:0;display:flex;flex-direction:column;gap:1px;}" +
    ".label{font-size:13px;font-weight:600;line-height:1.25;white-space:nowrap;}" +
    ".detail{font-size:11.5px;line-height:1.25;color:#666666;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}" +
    "@keyframes spin{to{transform:rotate(360deg);}}" +
    "@keyframes pop{0%{transform:scale(.6);opacity:0;}100%{transform:scale(1);opacity:1;}}" +
    "@keyframes draw{to{stroke-dashoffset:0;}}" +
    "@media(prefers-color-scheme:dark){.card{background:#18181b;color:#fafafa;border-color:rgba(255,255,255,.12);box-shadow:0 12px 32px rgba(0,0,0,.5);}.saving .track{stroke:rgba(255,255,255,.18);}.saving .arc{stroke:#fafafa;}.detail{color:#a1a1aa;}}" +
    "@media(prefers-reduced-motion:reduce){.card,.saving svg,.saved,.saved .check{animation:none;transition:none;}.saved .check{stroke-dashoffset:0;}}" +
    "</style>" +
    '<div class="card" role="status" aria-live="polite">' +
    icon +
    '<div class="text"><div class="label"></div><div class="detail"></div></div></div>';
  const card = root.querySelector(".card")!;
  root.querySelector(".label")!.textContent = label;
  const detailEl = root.querySelector(".detail") as HTMLDivElement;
  if (detail) detailEl.textContent = detail;
  else detailEl.remove();
  if (existing) card.classList.add("show");
  else requestAnimationFrame(() => card.classList.add("show"));
  if (state === "saved") {
    host._timer = window.setTimeout(() => {
      card.classList.remove("show");
      card.classList.add("hide");
      host._timer = window.setTimeout(() => host.remove(), 220);
    }, 2200);
  }
}
async function notifyTab(
  tabId: number,
  state: "saving" | "saved" | "dismiss",
  label = "",
  detail = "",
) {
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      func: renderToast,
      args: [state, label, detail],
    });
  } catch {
    // Protected pages fall back to the extension toolbar badge.
  }
}
async function badge(tabId: number, text: string, title: string) {
  await chrome.action.setTitle({ tabId, title });
  await chrome.action.setBadgeBackgroundColor({
    tabId,
    color: text === "✓" ? "#168451" : text === "…" ? "#52525b" : "#B04F17",
  });
  await chrome.action.setBadgeText({ tabId, text });
}
async function capture(tab: chrome.tabs.Tab) {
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
      favicon: page?.favicon || "",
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
        await Promise.all([
          badge(tabId, "…", "Saving to Favolink…"),
          notifyTab(tabId, "saving", "Saving to Favolink…", data.title),
        ]);
        const r = await fetch(origin + "/api/v1/bookmarks", {
          method: "POST",
          credentials: "include",
          redirect: "error",
          signal: AbortSignal.timeout(10000),
          headers: { "Content-Type": "application/json", "X-Favolink": "1" },
          body: JSON.stringify({ ...data, folder }),
        });
        if (r.status === 201 && (await r.json()).id) {
          await Promise.all([
            badge(tabId, "✓", "Saved to Favolink"),
            notifyTab(tabId, "saved", "Saved to Favolink", data.title),
            chrome.tabs
              .query({ url: origin + "/*" })
              .then((tabs) => {
                const target = tabs.find((t) => t.id !== undefined)?.id;
                if (target === undefined) return;
                return chrome.scripting.executeScript({
                  target: { tabId: target },
                  func: () => {
                    window.dispatchEvent(new Event("favolink-sync"));
                    if (typeof BroadcastChannel === "undefined") return;
                    const ch = new BroadcastChannel("favolink-sync");
                    ch.postMessage("sync");
                    ch.close();
                  },
                });
              })
              .catch(() => {}),
          ]);
          return;
        }
        await Promise.all([
          badge(tabId, "", "Save to Favolink"),
          notifyTab(tabId, "dismiss"),
        ]);
      } catch {
        await Promise.all([
          badge(tabId, "", "Save to Favolink"),
          notifyTab(tabId, "dismiss"),
        ]);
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
  void capture(sender.tab);
});
chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === "install") void chrome.runtime.openOptionsPage();
});
