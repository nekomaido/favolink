import { decodeHTMLAttribute } from "entities";
import { app, hash, type Env } from "./auth";
import { web, id } from "../shared";
type Bindings = Env["Bindings"];
const budget = 8_000_000_000;
const HTML_MAX_BYTES = 2_000_000;
const MEDIA_MAX_BYTES = 5_000_000;
const USER_AGENT =
  "Mozilla/5.0 (compatible; Favolink/2.0; bookmark preview)";
const IMAGE_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "image/avif",
  "image/bmp",
  "image/svg+xml",
  "image/x-icon",
  "image/vnd.microsoft.icon",
]);
const SNIFFABLE_TYPES = new Set([
  "",
  "application/octet-stream",
  "binary/octet-stream",
  "application/binary",
  "text/plain",
]);

function normalizeContentType(header: string | null) {
  const raw = header?.split(";")[0].trim().toLowerCase() || "";
  if (raw === "image/jpg" || raw === "image/pjpeg") return "image/jpeg";
  if (raw === "image/x-png") return "image/png";
  if (raw === "image/x-ms-bmp") return "image/bmp";
  if (
    raw === "image/ico" ||
    raw === "image/icon" ||
    raw === "application/ico" ||
    raw === "application/x-ico"
  )
    return "image/x-icon";
  return raw;
}

function sniffImageType(bytes: Uint8Array): string {
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  )
    return "image/png";
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  )
    return "image/jpeg";
  if (
    bytes.length >= 6 &&
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38 &&
    (bytes[4] === 0x37 || bytes[4] === 0x39) &&
    bytes[5] === 0x61
  )
    return "image/gif";
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  )
    return "image/webp";
  if (
    bytes.length >= 12 &&
    bytes[4] === 0x66 &&
    bytes[5] === 0x74 &&
    bytes[6] === 0x79 &&
    bytes[7] === 0x70
  ) {
    const brand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
    if (
      brand === "avif" ||
      brand === "avis" ||
      brand === "mif1" ||
      brand === "msf1"
    )
      return "image/avif";
  }
  if (bytes.length >= 2 && bytes[0] === 0x42 && bytes[1] === 0x4d)
    return "image/bmp";
  if (
    bytes.length >= 4 &&
    bytes[0] === 0x00 &&
    bytes[1] === 0x00 &&
    (bytes[2] === 0x01 || bytes[2] === 0x02) &&
    bytes[3] === 0x00
  )
    return "image/x-icon";
  const head = new TextDecoder("utf-8", { fatal: false })
    .decode(bytes.subarray(0, 512))
    .replace(/^\uFEFF/, "")
    .replace(/^(?:\s|<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!DOCTYPE[^>]*>)+/i, "");
  if (/^<svg(?:\s|>|\/)/i.test(head)) return "image/svg+xml";
  return "";
}

async function readBounded(
  stream: ReadableStream<Uint8Array>,
  maxBytes: number,
) {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        throw Error("Too large");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const out = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

function mediaHeaders(contentType: string, cache?: "hit" | "miss") {
  const headers: Record<string, string> = {
    "content-type": contentType,
    "x-content-type-options": "nosniff",
  };
  if (cache) headers["x-cache"] = cache;
  if (contentType === "image/svg+xml")
    headers["content-security-policy"] = "sandbox";
  return headers;
}

async function download(
  input: string,
  env: Bindings,
  local: boolean,
  mode: "html" | "image" | "favicon" = "html",
) {
  let url = new URL(input);
  const signal = AbortSignal.timeout(8000);
  for (let i = 0; i < 5; i++) {
    if (
      env.TEST_FIXTURE === "1" &&
      local &&
      url.hostname === "fixture.invalid"
    ) {
      return mode !== "html"
        ? new Response(
            Uint8Array.from(
              atob(
                "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
              ),
              (x) => x.charCodeAt(0),
            ),
            { headers: { "content-type": "image/png" } },
          )
        : new Response(
            '<title>Fixture</title><link rel="icon" href="/favicon.png"><img src="/first.png?w=1&amp;h=2">' +
              (url.pathname === "/first"
                ? ""
                : '<meta name="twitter:image" content="/twitter.png">') +
              (url.pathname === "/"
                ? '<meta property="og:image" content="/test.png">'
                : ""),
            { headers: { "content-type": "text/html" } },
          );
    }

    if (
      !web.safeParse(url.href).success ||
      url.port ||
      !/^([a-z0-9-]+\.)+[a-z]{2,}$/i.test(url.hostname) ||
      /\.(localhost|local|internal|lan|home|arpa|invalid)$/i.test(url.hostname)
    )
      throw Error("Blocked");
    const bridge = env.PREVIEW_BRIDGE?.split("-");
    if (local && !bridge)
      throw Error("Start the local server with npm run dev to fetch previews.");
    const accept =
      mode === "html"
        ? "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8"
        : "image/avif,image/webp,image/png,image/jpeg,image/gif,image/svg+xml,image/*;q=0.8,*/*;q=0.5";
    const r = bridge
      ? await fetch("http://127.0.0.1:" + bridge[0] + "/", {
          method: "POST",
          redirect: "manual",
          signal,
          headers: {
            authorization: "Bearer " + bridge[1],
            "x-preview-url": url.href,
          },
        })
      : await fetch(url.href, {
          redirect: "manual",
          signal,
          headers: { "user-agent": USER_AGENT, accept },
        });
    if (r.status >= 300 && r.status < 400 && r.headers.has("location")) {
      await r.body?.cancel();
      url = new URL(r.headers.get("location")!, url);
      continue;
    }
    const type = normalizeContentType(r.headers.get("content-type"));
    if (!r.ok || !r.body) {
      await r.body?.cancel();
      throw Error(
        !r.ok ? "Website returned HTTP " + r.status : "Unsupported content type",
      );
    }
    if (mode === "html") {
      if (type !== "text/html" && type !== "application/xhtml+xml") {
        await r.body.cancel();
        throw Error("Unsupported content type");
      }
      let size = 0;
      const body = r.body.pipeThrough(
        new TransformStream<Uint8Array, Uint8Array>({
          transform(chunk, controller) {
            size += chunk.length;
            if (size > HTML_MAX_BYTES) throw Error("Too large");
            controller.enqueue(chunk);
          },
        }),
      );
      return new Response(body, {
        headers: { "content-type": type, "x-final-url": url.href },
      });
    }
    if (!IMAGE_TYPES.has(type) && !SNIFFABLE_TYPES.has(type)) {
      await r.body.cancel();
      throw Error("Unsupported content type");
    }
    const data = await readBounded(r.body, MEDIA_MAX_BYTES);
    if (!data.byteLength) throw Error("Unsupported content type");
    const sniffed = sniffImageType(data);
    const resolvedType = sniffed || (IMAGE_TYPES.has(type) ? type : "");
    if (!resolvedType) throw Error("Unsupported content type");
    return new Response(data, {
      headers: { "content-type": resolvedType, "x-final-url": url.href },
    });
  }
  throw Error("Redirects");
}
async function remove(env: Bindings, key: string) {
  await env.IMAGES.delete(key);
  await env.DB.prepare("DELETE FROM cache WHERE key=?").bind(key).run();
}
export function faviconUrl(url: string, favicon = "") {
  if (favicon) return favicon;
  try {
    return web.parse(new URL("/favicon.ico", url).href);
  } catch {
    return "";
  }
}
export async function forget(env: Bindings, url: string) {
  if (!url) return;
  const referenced = await env.DB.prepare(
    "SELECT 1 FROM bookmarks WHERE image=? UNION ALL SELECT 1 FROM bookmark_favicons WHERE favicon=? LIMIT 1",
  )
    .bind(url, url)
    .first();
  if (referenced) return;
  if (url === faviconUrl(url)) {
    const prefix = new URL("/", url).href;
    const fallbackInUse = await env.DB.prepare(
      "SELECT 1 FROM bookmarks b WHERE b.url>=? AND b.url<? AND NOT EXISTS(SELECT 1 FROM bookmark_favicons f WHERE f.bookmark=b.id) LIMIT 1",
    )
      .bind(prefix, prefix.slice(0, -1) + "0")
      .first();
    if (fallbackInUse) return;
  }
  await remove(env, await hash(url));
}
async function usage(db: D1Database) {
  return db
    .prepare("SELECT count(*) count,coalesce(sum(size),0) bytes FROM cache")
    .first<{ count: number; bytes: number }>();
}
async function parseWorkerHtml(r: Response) {
  let title = "",
    firstImage = "",
    appleIcon = "",
    icon = "",
    shortcutIcon = "";
  const meta: Record<string, string> = Object.create(null);
  await new HTMLRewriter()
    .on("title", {
      text(t) {
        title += t.text;
      },
    })
    .on("meta", {
      element(e) {
        const name = e.getAttribute("property") || e.getAttribute("name");
        if (name)
          meta[name.toLowerCase()] ||= e.getAttribute("content")?.trim() || "";
      },
    })
    .on("link[href]", {
      element(e) {
        const href = e.getAttribute("href")?.trim();
        if (!href) return;
        const rel = (e.getAttribute("rel") || "").toLowerCase().split(/\s+/);
        if (rel.includes("apple-touch-icon")) appleIcon ||= href;
        else if (rel.includes("icon") && rel.includes("shortcut"))
          shortcutIcon ||= href;
        else if (rel.includes("icon")) icon ||= href;
      },
    })
    .on("img[src]", {
      element(e) {
        firstImage ||= e.getAttribute("src")?.trim() || "";
      },
    })
    .transform(r)
    .arrayBuffer();
  return {
    title,
    firstImage,
    meta,
    icons: [appleIcon, icon, shortcutIcon].filter(Boolean),
  };
}
export async function fetchMetadata(
  url: string,
  env: Bindings,
  local: boolean,
) {
  const r = await download(url, env, local, "html");
  const { title, firstImage, meta, icons } = await (
    env.NODE?.parseHtml ?? parseWorkerHtml
  )(r);
  const finalUrl = r.headers.get("x-final-url") || url;
  let image = "";
  for (const candidate of [
    meta["og:image"],
    meta["og:image:secure_url"],
    meta["twitter:image"],
    meta["twitter:image:src"],
    firstImage,
  ]) {
    if (!candidate) continue;
    try {
      image = web.parse(new URL(decodeHTMLAttribute(candidate), finalUrl).href);
      break;
    } catch {
      continue;
    }
  }
  let favicon = "";
  for (const candidate of [...icons, "/favicon.ico"]) {
    if (!candidate) continue;
    try {
      favicon = web.parse(
        new URL(decodeHTMLAttribute(candidate), finalUrl).href,
      );
      break;
    } catch {
      continue;
    }
  }
  return {
    title: (meta["og:title"] || title).trim().slice(0, 500),
    description: (meta["og:description"] || meta.description || "").slice(
      0,
      4000,
    ),
    image,
    favicon,
  };
}
export function cacheRoutes() {
  app.post("/metadata", async (c) => {
    const url = web.parse((await c.req.json<{ url: string }>()).url);
    try {
      return c.json(
        await fetchMetadata(url, c.env, new URL(c.req.url).protocol === "http:"),
      );
    } catch (e) {
      const reason = e instanceof Error ? e.message : "";
      const detail =
        /^(Website returned HTTP \d{3}|Start the local server.*|Unsupported content type|Too large|Blocked|Redirects)$/.test(
          reason,
        )
          ? reason
          : "Could not load this website";
      return c.json(
        {
          error:
            "Preview unavailable. " + detail + ". You can still save manually.",
        },
        422,
      );
    }
  });
  app.get("/preview", async (c) => {
    const url = web.parse(c.req.query("url"));
    try {
      const r = await download(
        url,
        c.env,
        new URL(c.req.url).protocol === "http:",
        "image",
      );
      return new Response(await r.arrayBuffer(), {
        headers: mediaHeaders(r.headers.get("content-type")!),
      });
    } catch {
      return c.body(null, 404);
    }
  });
  app.delete("/images/:id", async (c) => {
    const key = id.parse(+c.req.param("id"));
    const row = await c.env.DB.prepare(
      "SELECT b.url, b.image, coalesce(f.favicon,'') favicon FROM bookmarks b LEFT JOIN bookmark_favicons f ON f.bookmark=b.id WHERE b.id=?",
    )
      .bind(key)
      .first<{ url: string; image: string; favicon: string }>();
    if (row) {
      for (const url of new Set([row.image, faviconUrl(row.url, row.favicon)])) {
        if (url) await remove(c.env, await hash(url));
      }
    }
    return c.json({ ok: true });
  });
  async function serveCached(
    env: Bindings,
    ctx: { waitUntil(promise: Promise<unknown>): void },
    local: boolean,
    url: string,
    mode: "image" | "favicon",
  ) {
    const key = await hash(url);
    const cached = await env.IMAGES.get(key);
    if (cached) {
      if (Date.now() - cached.uploaded.valueOf() > 86400000)
        ctx.waitUntil(
          env.DB.prepare("UPDATE cache SET used=? WHERE key=? AND used<?")
            .bind(Date.now(), key, Date.now() - 86400000)
            .run(),
        );
      return new Response(cached.body, {
        headers: mediaHeaders(cached.httpMetadata!.contentType!, "hit"),
      });
    }
    try {
      const r = await download(url, env, local, mode);
      const data = await r.arrayBuffer(),
        contentType = r.headers.get("content-type")!;
      const db = env.DB;
      const reserved = await db
        .prepare(
          "INSERT OR IGNORE INTO cache SELECT ?,?,? WHERE (SELECT coalesce(sum(size),0) FROM cache)+?<=?",
        )
        .bind(key, data.byteLength, Date.now(), data.byteLength, budget)
        .run();
      if (reserved.meta.changes) {
        try {
          await env.IMAGES.put(key, data, { httpMetadata: { contentType } });
        } catch {
          await db.prepare("DELETE FROM cache WHERE key=?").bind(key).run();
        }
      } else if ((await usage(db))!.bytes + data.byteLength > budget) {
        const oldest = await db
          .prepare("SELECT key FROM cache ORDER BY used LIMIT 1")
          .first<string>("key");
        if (oldest) await remove(env, oldest);
      }
      return new Response(data, {
        headers: mediaHeaders(contentType, "miss"),
      });
    } catch (e) {
      console.warn(
        "Media fetch failed:",
        mode,
        url,
        e instanceof Error ? e.message : String(e),
      );
      return null;
    }
  }
  app.get("/images/:id", async (c) => {
    const url = await c.env.DB.prepare("SELECT image FROM bookmarks WHERE id=?")
      .bind(id.parse(+c.req.param("id")))
      .first<string>("image");
    if (!url) return c.body(null, 404);
    const res = await serveCached(
      c.env,
      c.executionCtx,
      new URL(c.req.url).protocol === "http:",
      url,
      "image",
    );
    return res ?? c.body(null, 404);
  });
  app.get("/favicons/:id", async (c) => {
    const row = await c.env.DB.prepare(
      "SELECT b.url, coalesce(f.favicon,'') favicon FROM bookmarks b LEFT JOIN bookmark_favicons f ON f.bookmark=b.id WHERE b.id=?",
    )
      .bind(id.parse(+c.req.param("id")))
      .first<{ url: string; favicon: string }>();
    if (!row) return c.body(null, 404);
    const url = faviconUrl(row.url, row.favicon);
    if (!url) return c.body(null, 404);
    const res = await serveCached(
      c.env,
      c.executionCtx,
      new URL(c.req.url).protocol === "http:",
      url,
      "favicon",
    );
    return res ?? c.body(null, 404);
  });
  app.get("/storage", async (c) =>
    c.json({ ...(await usage(c.env.DB)), budget }),
  );
  app.delete("/storage", async (c) => {
    const rows = await c.env.DB.prepare("SELECT key FROM cache LIMIT 500").all<{
      key: string;
    }>();
    if (rows.results.length) {
      const keys = rows.results.map((r) => r.key);
      await c.env.IMAGES.delete(keys);
      await c.env.DB.prepare(
        "DELETE FROM cache WHERE key IN (SELECT value FROM json_each(?))",
      )
        .bind(JSON.stringify(keys))
        .run();
    }
    return c.json(await usage(c.env.DB));
  });
}
