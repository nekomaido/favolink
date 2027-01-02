import { z } from "zod";
import { drizzle } from "drizzle-orm/d1";
import { sqliteTable, integer, text } from "drizzle-orm/sqlite-core";
import { eq } from "drizzle-orm";
import { app } from "./auth";
import {
  ARCHIVED,
  bookmark,
  web,
  id,
  tag,
  folder,
  folderColor,
  folderIcon,
  type Folder,
  type Item,
} from "../shared";
import { cacheRoutes, fetchMetadata, forget } from "./media";
cacheRoutes();
const tags = sqliteTable("tags", {
  id: integer().primaryKey(),
  title: text().notNull(),
});
const folders = sqliteTable("folders", {
  id: integer().primaryKey(),
  title: text().notNull(),
  parent: integer(),
});
app.get("/tags", async (c) =>
  c.json(await drizzle(c.env.DB).select().from(tags).orderBy(tags.title)),
);
app.post("/tags", async (c) =>
  c.json(
    (
      await drizzle(c.env.DB)
        .insert(tags)
        .values(tag.parse(await c.req.json()))
        .returning()
    )[0],
    201,
  ),
);
app.patch("/tags/:id", async (c) => {
  const key = id.parse(+c.req.param("id")),
    data = tag.parse(await c.req.json());
  const [row] = await drizzle(c.env.DB)
    .update(tags)
    .set(data)
    .where(eq(tags.id, key))
    .returning();
  return row ? c.json(row) : c.json({ error: "Missing tag" }, 404);
});
app.delete("/tags/:id", async (c) => {
  await drizzle(c.env.DB)
    .delete(tags)
    .where(eq(tags.id, id.parse(+c.req.param("id"))));
  return c.json({ ok: true });
});
app.get("/folders", async (c) => {
  const rows = await c.env.DB.prepare(
    "SELECT id,title,parent,color,icon FROM folders " +
      "LEFT JOIN folder_colors ON folder_colors.folder_id=id " +
      "LEFT JOIN folder_icons ON folder_icons.folder_id=id ORDER BY title",
  ).all();
  return c.json(rows.results);
});
app.post("/folders", async (c) => {
  const { title, parent, color, icon } = folder.parse(await c.req.json());
  const db = c.env.DB;
  let resolvedColor = color;
  let resolvedIcon = icon;
  if (
    parent !== null &&
    (resolvedColor === undefined || resolvedIcon === undefined)
  ) {
    const inherited = await db
      .prepare(
        "SELECT (SELECT color FROM folder_colors WHERE folder_id=?) AS color," +
          "(SELECT icon FROM folder_icons WHERE folder_id=?) AS icon",
      )
      .bind(parent, parent)
      .first<{ color: Folder["color"] | null; icon: Folder["icon"] | null }>();
    if (resolvedColor === undefined && inherited?.color)
      resolvedColor = inherited.color;
    if (resolvedIcon === undefined && inherited?.icon)
      resolvedIcon = inherited.icon;
  }
  const statements = [
    db
      .prepare(
        "INSERT INTO folders(title,parent) VALUES(?,?) RETURNING id,title,parent",
      )
      .bind(title, parent),
  ];
  for (const field of ["color", "icon"] as const) {
    const value = field === "color" ? resolvedColor : resolvedIcon;
    if (!value) continue;
    // The unique sibling name identifies the new folder within this transaction.
    statements.push(
      db
        .prepare(
          `INSERT INTO folder_${field}s(folder_id,${field}) SELECT id,? FROM folders WHERE title=? AND parent IS ?`,
        )
        .bind(value, title, parent),
    );
  }
  const [created] = await db.batch<{
    id: number;
    title: string;
    parent: number | null;
  }>(statements);
  return c.json(
    { ...created.results[0], color: resolvedColor, icon: resolvedIcon },
    201,
  );
});
for (const field of ["color", "icon"] as const) {
  const schema = field === "color" ? folderColor : folderIcon.nullable();
  app.patch(`/folders/:id/${field}`, async (c) => {
    const key = id.parse(+c.req.param("id"));
    const value = z.object({ [field]: schema }).parse(await c.req.json())[
      field
    ];
    const db = c.env.DB;
    if (value === null) {
      await db
        .prepare(`DELETE FROM folder_${field}s WHERE folder_id=?`)
        .bind(key)
        .run();
    } else {
      await db
        .prepare(
          `INSERT OR REPLACE INTO folder_${field}s(folder_id,${field}) VALUES(?,?)`,
        )
        .bind(key, value)
        .run();
    }
    return c.json({ [field]: value });
  });
}
app.patch("/folders/:id", async (c) => {
  const key = id.parse(+c.req.param("id"));
  const data = folder.parse(await c.req.json());
  // Check the proposed parent and move in the same statement.
  const row = await c.env.DB.prepare(
    "WITH RECURSIVE subtree(id) AS (SELECT ? UNION SELECT folders.id FROM folders JOIN subtree ON folders.parent=subtree.id) " +
      "UPDATE folders SET title=?,parent=? WHERE id=? AND (? IS NULL OR ? NOT IN subtree) " +
      "RETURNING id,title,parent,(SELECT color FROM folder_colors WHERE folder_id=?) AS color," +
      "(SELECT icon FROM folder_icons WHERE folder_id=?) AS icon",
  )
    .bind(key, data.title, data.parent, key, data.parent, data.parent, key, key)
    .first();
  return row
    ? c.json(row)
    : c.json({ error: "Missing folder or circular folder hierarchy" }, 400);
});
app.delete("/folders/:id", async (c) => {
  await drizzle(c.env.DB)
    .delete(folders)
    .where(eq(folders.id, id.parse(+c.req.param("id"))));
  return c.json({ ok: true });
});
app.get("/counts", async (c) => {
  const db = c.env.DB;
  const [all, labels, folderCounts] = await db.batch<{
    total: number;
    archived: number;
    unorganized: number;
    untagged: number;
    id: number;
  }>([
    db.prepare(
      "SELECT (SELECT count(*) FROM archived) archived,count(*) total,count(*) FILTER(WHERE folder IS NULL) unorganized,count(*) FILTER(WHERE NOT EXISTS(SELECT 1 FROM links WHERE bookmark=bookmarks.id)) untagged FROM bookmarks WHERE id NOT IN (SELECT bookmark FROM archived)",
    ),
    db.prepare(
      "SELECT tag id,count(*) total FROM links WHERE bookmark NOT IN (SELECT bookmark FROM archived) GROUP BY tag",
    ),
    db.prepare(
      "SELECT folder id,count(*) total FROM bookmarks WHERE folder IS NOT NULL AND id NOT IN (SELECT bookmark FROM archived) GROUP BY folder",
    ),
  ]);
  return c.json({
    all: all.results[0].total,
    archived: all.results[0].archived,
    unorganized: all.results[0].unorganized,
    untagged: all.results[0].untagged,
    byTag: Object.fromEntries(labels.results.map((r) => [r.id, r.total])),
    byFolder: Object.fromEntries(
      folderCounts.results.map((r) => [r.id, r.total]),
    ),
  });
});
app.post("/related", async (c) => {
  const url = web.parse((await c.req.json<{ url: string }>()).url);
  const domain = new URL(url).host.replace(/^www\./, "");
  const prefixes = ["http://", "https://", "http://www.", "https://www."].map(
    (prefix) => prefix + domain + "/",
  );
  const rows = await c.env.DB.prepare(
    "SELECT id,title,url,image,updated FROM bookmarks WHERE " +
      prefixes.map(() => "(url>=? AND url<?)").join(" OR ") +
      " ORDER BY url=? DESC,id DESC LIMIT 100",
  )
    .bind(...prefixes.flatMap((p) => [p, p.slice(0, -1) + "0"]), url)
    .all();
  return c.json(rows.results);
});
const sorts = {
  titleDesc: "title COLLATE NOCASE DESC,id",
  urlDesc: "url DESC,id",
  updatedAsc: "updated,id",
  description: "description COLLATE NOCASE,id",
  descriptionDesc: "description COLLATE NOCASE DESC,id",
  comments: "notes COLLATE NOCASE,id",
  commentsDesc: "notes COLLATE NOCASE DESC,id",
  newest: "id DESC",
  oldest: "id ASC",
  title: "title COLLATE NOCASE,id",
  updated: "updated DESC,id DESC",
  url: "url,id",
};
app.get("/bookmarks", async (c) => {
  const { q, folder, tags, sort, limit, offset, deep, scope } = z
    .object({
      q: z.string().max(250).default(""),
      tags: z.string().max(850).default(""),
      folder: z.coerce.number().int().min(ARCHIVED).default(0),
      scope: z.enum(["active", "all"]).default("active"),
      sort: z
        .enum(
          Object.keys(sorts) as [keyof typeof sorts, ...(keyof typeof sorts)[]],
        )
        .default("newest"),
      limit: z.coerce.number().int().min(1).max(100).default(50),
      offset: z.coerce.number().int().nonnegative().default(0),
      deep: z.enum(["0", "1"]).default("0"),
    })
    .parse(c.req.query());
  const key = c.req.query("id");
  const where: string[] = [],
    args: (string | number)[] = [];
  if (key) {
    where.push("id=?");
    args.push(id.parse(Number(key)));
  }
  if (folder === ARCHIVED) where.push("id IN (SELECT bookmark FROM archived)");
  else if (!key && scope !== "all")
    where.push("id NOT IN (SELECT bookmark FROM archived)");
  const words = q.match(/[\p{L}\p{N}]+/gu);
  if (words) {
    where.push("id IN (SELECT rowid FROM search WHERE search MATCH ?)");
    args.push(words.map((w) => '"' + w + '"*').join(" AND "));
  }
  if (folder === -1) where.push("folder IS NULL");
  if (folder > 0) {
    where.push(
      deep === "1"
        ? "folder IN (WITH RECURSIVE tree(id) AS (SELECT ? UNION SELECT folders.id FROM folders JOIN tree ON folders.parent=tree.id) SELECT id FROM tree)"
        : "folder=?",
    );
    args.push(folder);
  }
  if (tags === "none")
    where.push("NOT EXISTS(SELECT 1 FROM links WHERE bookmark=b.id)");
  else if (tags) {
    const selected = [
      ...new Set(z.array(id).max(50).parse(tags.split(",").map(Number))),
    ];
    where.push(
      "id IN (SELECT bookmark FROM links WHERE tag IN (SELECT value FROM json_each(?)))",
    );
    args.push(JSON.stringify(selected));
  }
  const clause =
    " FROM bookmarks b " + (where.length ? "WHERE " + where.join(" AND ") : "");
  const db = c.env.DB;
  const [count, rows] = await db.batch<Record<string, unknown>>([
    db.prepare("SELECT count(*) total" + clause).bind(...args),
    db
      .prepare(
        "SELECT b.*,b.id IN (SELECT bookmark FROM archived) archived,(SELECT json_group_array(tag) FROM links WHERE bookmark=b.id) tags" +
          clause +
          " ORDER BY " +
          sorts[sort] +
          " LIMIT ? OFFSET ?",
      )
      .bind(...args, limit, offset),
  ]);
  return c.json({
    total: count.results[0].total,
    items: rows.results.map((r) => ({
      ...r,
      archived: Boolean(r.archived),
      tags: JSON.parse(String(r.tags)),
    })),
  });
});
function statements(db: D1Database, b: z.infer<typeof bookmark>, key?: number) {
  const now = Date.now(),
    values = [b.url, b.title, b.description, b.notes, b.image, b.folder, now];
  const ops = key
    ? [
        db
          .prepare(
            "UPDATE bookmarks SET url=?,title=?,description=?,notes=?,image=?,folder=?,updated=? WHERE id=?",
          )
          .bind(...values, key),
        db.prepare("delete from links where bookmark=?").bind(key),
      ]
    : [
        db
          .prepare(
            "insert into bookmarks(url,title,description,notes,image,folder,updated,created) values(?,?,?,?,?,?,?,?) returning id",
          )
          .bind(...values, now),
      ];
  if (!key && b.archived)
    ops.push(
      db
        .prepare("INSERT INTO archived SELECT id FROM bookmarks WHERE url=?")
        .bind(b.url),
    );
  if (b.tags.length)
    ops.push(
      db
        .prepare(
          "INSERT INTO links SELECT bookmarks.id,value FROM bookmarks,json_each(?) WHERE bookmarks.url=?",
        )
        .bind(JSON.stringify([...new Set(b.tags)]), b.url),
    );
  return ops;
}
app.post("/bookmarks", async (c) => {
  let b = bookmark.parse(await c.req.json());
  const db = c.env.DB;
  if (!b.image || !b.description || b.title === b.url) {
    const exists = await db
      .prepare("SELECT 1 FROM bookmarks WHERE url=?")
      .bind(b.url)
      .first();
    if (!exists) {
      try {
        const meta = await fetchMetadata(
          b.url,
          c.env,
          new URL(c.req.url).protocol === "http:",
        );
        b = {
          ...b,
          title: b.title === b.url && meta.title ? meta.title : b.title,
          description: b.description || meta.description,
          image: b.image || meta.image,
        };
      } catch {
        // Save the bookmark even if the target site is unreachable or blocks previews.
      }
    }
  }
  const [r] = await db.batch<{ id: number }>(statements(db, b));
  return c.json({ ...b, id: r.results[0].id }, 201);
});
app.patch("/bookmarks/:id", async (c) => {
  const db = c.env.DB,
    key = id.parse(+c.req.param("id")),
    b = bookmark.parse(await c.req.json());
  const old = await db
    .prepare("select image from bookmarks where id=?")
    .bind(key)
    .first<Item>();
  if (!old) return c.json({ error: "Missing bookmark" }, 404);
  await db.batch(statements(db, b, key));
  if (old.image !== b.image) c.executionCtx.waitUntil(forget(c.env, old.image));
  return c.json({ ...b, id: key });
});
app.post("/bookmarks/bulk", async (c) => {
  const { ids, action, tag, folder } = z
    .object({
      ids: z.array(id).min(1).max(100),
      action: z.enum(["delete", "add", "remove", "move", "archive", "restore"]),
      tag: id.optional(),
      folder: id.nullable().optional(),
    })
    .parse(await c.req.json());
  const db = c.env.DB,
    params = JSON.stringify(ids);
  const restore = db
    .prepare(
      "DELETE FROM archived WHERE bookmark IN (SELECT value FROM json_each(?))",
    )
    .bind(params);
  if (action === "archive") {
    await db
      .prepare(
        "INSERT OR IGNORE INTO archived SELECT id FROM bookmarks WHERE id IN (SELECT value FROM json_each(?))",
      )
      .bind(params)
      .run();
  } else if (action === "restore") {
    await restore.run();
  } else if (action === "move") {
    await db.batch([
      db
        .prepare(
          "UPDATE bookmarks SET folder=?,updated=? WHERE id IN (SELECT value FROM json_each(?))",
        )
        .bind(id.nullable().parse(folder), Date.now(), params),
      restore,
    ]);
  } else if (action === "delete") {
    const rows = await db
      .prepare(
        "DELETE FROM bookmarks WHERE id IN (SELECT value FROM json_each(?)) RETURNING image",
      )
      .bind(params)
      .all<{ image: string }>();
    c.executionCtx.waitUntil(
      Promise.all(
        [...new Set(rows.results.map((r) => r.image))].map((url) =>
          forget(c.env, url),
        ),
      ),
    );
  } else
    await db
      .prepare(
        action === "add"
          ? "INSERT OR IGNORE INTO links SELECT value,? FROM json_each(?)"
          : "DELETE FROM links WHERE tag=? AND bookmark IN (SELECT value FROM json_each(?))",
      )
      .bind(id.parse(tag), params)
      .run();
  return c.json({ ok: true });
});
app.notFound((c) => c.json({ error: "Unknown route" }, 404));
export default app;
