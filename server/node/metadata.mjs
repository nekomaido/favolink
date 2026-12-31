import { Parser } from "htmlparser2";

// The shared metadata route handles candidate ranking and URL normalization.
export async function parseHtml(response) {
  const meta = Object.create(null);
  let title = "",
    firstImage = "",
    inTitle = false;
  const parser = new Parser({
    onopentag(name, attrs) {
      if (name === "title") inTitle = true;
      if (name === "img") firstImage ||= attrs.src?.trim() || "";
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
  return { title, firstImage, meta };
}
