import { api, download } from "./api";
import { bookmark, tag, type Item, type Tag } from "../shared";
import Papa from "papaparse";
import { z } from "zod";
export async function exportData(tags: Tag[], format: string) {
  const items: Item[] = [];
  for (;;) {
    const page = await api<{ items: Item[]; total: number }>(
      "bookmarks?sort=oldest&limit=100&offset=" + items.length,
    );
    items.push(...page.items);
    if (!page.items.length || items.length >= page.total) break;
  }
  if (format === "JSON")
    return download(
      "favolink.json",
      JSON.stringify({ tags, items }),
      "application/json",
    );
  const rows = items.map((b) => {
    const a = document.createElement("a");
    a.href = b.url;
    a.textContent = b.title;
    a.setAttribute(
      "TAGS",
      tags
        .filter((t) => b.tags.includes(t.id))
        .map((t) => t.title)
        .join(","),
    );
    return "<DT>" + a.outerHTML;
  });
  download(
    "favolink.html",
    '<!DOCTYPE NETSCAPE-Bookmark-file-1>\n<meta charset="utf-8"><TITLE>Favolink</TITLE><H1>Favolink</H1><DL><p>\n' +
      rows.join("\n") +
      "\n</DL>",
    "text/html",
  );
}
export async function importData(
  file: File,
  existing: Tag[],
  progress: (s: string) => void,
) {
  const raw = await file.text(),
    tags = [...existing];
  async function ensure(data: Omit<Tag, "id">) {
    let t = tags.find(
      (t) =>
        t.parent === data.parent &&
        t.title.toLowerCase() === data.title.toLowerCase(),
    );
    if (!t) {
      t = await api<Tag>("tags", data);
      tags.push(t);
    }
    return t.id;
  }
  let added = 0,
    skipped = 0;
  async function save(data: unknown) {
    const parsed = bookmark.safeParse(data);
    if (!parsed.success) {
      skipped++;
      return;
    }
    try {
      await api("bookmarks", parsed.data);
      added++;
    } catch (e) {
      if (!String(e).includes("Duplicate")) throw e;
      skipped++;
    }
    progress("Imported " + added + " · skipped " + skipped);
  }
  async function labels(names: string[]) {
    const ids = [];
    for (const title of names.map((s) => s.trim()).filter(Boolean))
      ids.push(await ensure(tag.parse({ title })));
    return ids;
  }
  if (/\.json$/i.test(file.name)) {
    const input = z
      .object({
        tags: z.array(tag.extend({ id: z.number() })),
        items: z.array(bookmark),
      })
      .parse(JSON.parse(raw));
    const map = new Map<number, number>(),
      pending = new Set(input.tags);
    while (pending.size) {
      const before = pending.size;
      for (const t of pending)
        if (!t.parent || map.has(t.parent)) {
          map.set(
            t.id,
            await ensure({
              ...t,
              parent: t.parent ? map.get(t.parent)! : null,
            }),
          );
          pending.delete(t);
        }
      if (before === pending.size) throw Error("Invalid tag tree");
    }
    for (const b of input.items)
      await save({ ...b, tags: b.tags.map((k) => map.get(k)) });
  } else if (/\.csv$/i.test(file.name)) {
    const rows = Papa.parse<Record<string, string>>(raw, {
      header: true,
      skipEmptyLines: true,
    }).data;
    for (const row of rows) {
      const url = row.url || row.given_url;
      await save({
        url,
        title: row.title || url,
        tags: await labels((row.tags || "").split(/[,|]/)),
      });
    }
  } else {
    const doc = document.createElement("template");
    doc.innerHTML = raw;
    for (const a of doc.content.querySelectorAll("a[href]")) {
      const url = a.getAttribute("href");
      let parent: number | null = null;
      const folders = [];
      for (let p = a.parentElement; p; p = p.parentElement)
        if (p.tagName === "DL" && p.previousElementSibling?.tagName === "H3")
          folders.unshift(p.previousElementSibling.textContent || "");
      for (const title of folders)
        parent = await ensure(tag.parse({ title, parent }));
      const ids = await labels((a.getAttribute("tags") || "").split(","));
      if (parent) ids.push(parent);
      await save({ url, title: a.textContent?.trim() || url, tags: ids });
    }
  }
  progress("Imported " + added + " · skipped " + skipped);
}
