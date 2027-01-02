import { api, download } from "./api";
import { ensureTag } from "./tags";
import {
  bookmark,
  folder,
  type Folder,
  tag,
  type Item,
  type Tag,
} from "../shared";
import Papa from "papaparse";
import { z } from "zod";
export async function exportData(
  tags: Tag[],
  folders: Folder[],
  format: string,
) {
  const items: Item[] = [];
  for (;;) {
    const page = await api<{ items: Item[]; total: number }>(
      "bookmarks?scope=all&sort=oldest&limit=100&offset=" + items.length,
    );
    items.push(...page.items);
    if (!page.items.length || items.length >= page.total) break;
  }
  if (format === "JSON")
    return download(
      "favolink.json",
      JSON.stringify({ folders, tags, items }),
      "application/json",
    );
  const groups = new Map<number | null, string[]>();
  for (const b of items) {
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
    if (!groups.has(b.folder)) groups.set(b.folder, []);
    groups.get(b.folder)!.push("<DT>" + a.outerHTML);
  }
  function render(parent: number | null): string {
    const lines = [...(groups.get(parent) || [])];
    for (const f of folders.filter((f) => f.parent === parent)) {
      const h = document.createElement("h3");
      h.textContent = f.title;
      lines.push("<DT>" + h.outerHTML, "<DL><p>", render(f.id), "</DL><p>");
    }
    return lines.join("\n");
  }
  download(
    "favolink.html",
    '<!DOCTYPE NETSCAPE-Bookmark-file-1>\n<meta charset="utf-8"><TITLE>Favolink</TITLE><H1>Favolink</H1><DL><p>\n' +
      render(null) +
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
  const ensure = (data: Omit<Tag, "id">) => ensureTag(tags, data);
  const folders = await api<Folder[]>("folders");
  async function ensureFolder(data: Omit<Folder, "id">) {
    const existing = folders.find(
      (f) =>
        f.parent === data.parent &&
        f.title.toLowerCase() === data.title.toLowerCase(),
    );
    if (existing) return existing.id;
    const saved = await api<Folder>("folders", data);
    folders.push(saved);
    return saved.id;
  }
  let added = 0,
    skipped = 0;
  const queue: unknown[] = [];
  async function save(data: unknown) {
    const parsed = bookmark.safeParse(data);
    if (!parsed.success) {
      skipped++;
      progress("Imported " + added + " · skipped " + skipped);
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
  async function flush() {
    let index = 0;
    await Promise.all(
      Array.from({ length: Math.min(4, queue.length) }, async () => {
        while (index < queue.length) await save(queue[index++]);
      }),
    );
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
        folders: z.array(folder.extend({ id: z.number() })),
        tags: z.array(tag.extend({ id: z.number() })),
        items: z.array(bookmark),
      })
      .parse(JSON.parse(raw));
    const map = new Map<number, number>(),
      pending = new Set(input.folders);
    while (pending.size) {
      const before = pending.size;
      for (const t of pending)
        if (!t.parent || map.has(t.parent)) {
          map.set(
            t.id,
            await ensureFolder({
              ...t,
              parent: t.parent ? map.get(t.parent)! : null,
            }),
          );
          pending.delete(t);
        }
      if (before === pending.size) throw Error("Invalid folder tree");
    }
    const labels = new Map<number, number>();
    for (const t of input.tags) labels.set(t.id, await ensure(tag.parse(t)));
    for (const b of input.items) {
      if (
        (b.folder && !map.has(b.folder)) ||
        b.tags.some((k) => !labels.has(k))
      )
        throw Error("Invalid bookmark references");
      queue.push({
        ...b,
        folder: b.folder ? map.get(b.folder) : null,
        tags: b.tags.map((k) => labels.get(k)),
      });
    }
  } else if (/\.csv$/i.test(file.name)) {
    const rows = Papa.parse<Record<string, string>>(raw, {
      header: true,
      skipEmptyLines: true,
    }).data;
    for (const row of rows) {
      const url = row.url || row.given_url;
      queue.push({
        url,
        title: row.title || url,
        tags: await labels((row.tags || "").split(/[,|]/)),
      });
    }
  } else {
    const doc = document.createElement("template");
    doc.innerHTML = raw;
    const destinations = new Map<Element, number>();
    for (const a of doc.content.querySelectorAll("dl, a[href]")) {
      const parent = a.parentElement?.closest("dl");
      const dest = parent ? (destinations.get(parent) ?? null) : null;
      if (a.tagName === "DL") {
        const heading = a.previousElementSibling;
        const title =
          heading?.tagName === "H3" ? heading.textContent?.trim() : null;
        if (title)
          destinations.set(
            a,
            await ensureFolder(folder.parse({ title, parent: dest })),
          );
        else if (dest) destinations.set(a, dest);
        continue;
      }
      const url = a.getAttribute("href");
      queue.push({
        url,
        title: a.textContent?.trim() || url,
        folder: dest,
        tags: await labels((a.getAttribute("tags") || "").split(",")),
      });
    }
  }
  await flush();
  progress("Imported " + added + " · skipped " + skipped);
}
