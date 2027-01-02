import { Parser } from "htmlparser2";

// The shared metadata route handles candidate ranking and URL normalization.
export async function parseHtml(response) {
  const meta = Object.create(null);
  let title = "",
    firstImage = "",
    appleIcon = "",
    icon = "",
    shortcutIcon = "",
    inTitle = false;
  const parser = new Parser({
    onopentag(name, attrs) {
      if (name === "title") inTitle = true;
      if (name === "img") firstImage ||= attrs.src?.trim() || "";
      if (name === "link" && attrs.href?.trim()) {
        const rel = (attrs.rel || "").toLowerCase().split(/\s+/);
        const href = attrs.href.trim();
        if (rel.includes("apple-touch-icon")) appleIcon ||= href;
        else if (rel.includes("icon") && rel.includes("shortcut"))
          shortcutIcon ||= href;
        else if (rel.includes("icon")) icon ||= href;
      }
      if (name === "meta") {
        const key = attrs.property || attrs.name;
        if (key) meta[key.toLowerCase()] ||= attrs.content?.trim() || "";
      }
    },
    ontext(text) {
      if (inTitle) title += text;
    },
    onclosetag(name) {
      if (name === "title") inTitle = false;
    },
  });
  parser.end(await response.text());
  return {
    title,
    firstImage,
    meta,
    icons: [appleIcon, icon, shortcutIcon].filter(Boolean),
  };
}
