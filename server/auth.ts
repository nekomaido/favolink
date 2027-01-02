import { credentials, newPassword, bytes, derive, hash } from "./credentials";
export { hash } from "./credentials";
import { Hono } from "hono";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import { z } from "zod";
const sessionSeconds = 30 * 24 * 60 * 60;
const renewalIntervalMs = 60_000;

export type Env = {
  Bindings: {
    NODE?: {
      origin?: string;
      ip: string;
      equal: (a: Uint8Array, b: Uint8Array) => boolean;
      parseHtml: (response: Response) => Promise<{
        title: string;
        firstImage: string;
        meta: Record<string, string>;
        icons: string[];
      }>;
    };
    AUTH_LIMIT: RateLimit;
    DB: D1Database;
    IMAGES: R2Bucket;
    TEST_FIXTURE?: string;
    PREVIEW_BRIDGE?: string;
  };
};
export const app = new Hono<Env>().basePath("/api/v1");
app.onError((e, c) => {
  if (e instanceof z.ZodError)
    return c.json(
      { error: e.issues[0].path.join(".") + " " + e.issues[0].message },
      400,
    );
  if (e instanceof SyntaxError) return c.json({ error: "Invalid input" }, 400);
  if (
    /constraint/i.test(e.message) ||
    (e.cause instanceof Error && /constraint/i.test(e.cause.message))
  )
    return c.json(
      {
        error: "Duplicate bookmark, tag or folder, or invalid destination.",
      },
      409,
    );
  console.error(e.name, e.message.split("\n")[0].slice(0, 100));
  return c.json({ error: "Request failed" }, 500);
});
app.use("*", async (c, next) => {
  c.header("Cache-Control", "private, no-store");
  c.header("X-Content-Type-Options", "nosniff");
  const url = new URL(c.req.url);
  const originUrl = c.env.NODE?.origin ? new URL(c.env.NODE.origin) : url;
  // Only the clipper's one-click create request may come from this other
  // origin. It must still have an active owner session and both headers.
  const origin = c.req.header("Origin");
  const clipper =
    origin === "chrome-extension://nmkglmpdpcmlhnlhehhmbclllhmgcleg" &&
    c.req.method === "POST" &&
    url.pathname === "/api/v1/bookmarks";
  if (
    c.req.method !== "GET" &&
    ((!clipper && origin !== originUrl.origin) ||
      c.req.header("X-Favolink") !== "1" ||
      !c.req.header("Content-Type")?.startsWith("application/json"))
  )
    return c.json({ error: "Origin denied" }, 403);
  const db = c.env.DB;
  const cookie = getCookie(c, "session") || "";
  const token = await hash(cookie);
  const now = Date.now();
  const expires = now + sessionSeconds * 1000;
  const issueCookie = (value: string) =>
    setCookie(c, "session", value, {
      path: "/",
      httpOnly: true,
      sameSite: "Strict",
      secure: originUrl.protocol === "https:",
      maxAge: sessionSeconds,
    });
  const owner = await db
    .prepare(
      "SELECT password,salt,(SELECT expires FROM sessions WHERE token=? AND expires>?) AS expires FROM owner",
    )
    .bind(token, now)
    .first<{
      password: string;
      salt: string;
      expires: number | null;
    }>();
  const path = url.pathname.slice("/api/v1".length);
  if (
    originUrl.protocol === "http:" &&
    !["localhost", "127.0.0.1"].includes(originUrl.hostname)
  )
    return c.json({ error: "HTTPS required" }, 403);
  if (c.req.method === "POST" && path === "/auth/logout") {
    await db.prepare("delete from sessions where token=?").bind(token).run();
    deleteCookie(c, "session", { path: "/" });
    return c.json({ ok: true });
  }
  if (
    c.req.method === "POST" &&
    ["/auth/setup", "/auth/login", "/auth/change"].includes(path)
  ) {
    if (
      !(
        await c.env.AUTH_LIMIT.limit({
          key: c.env.NODE?.ip || c.req.header("CF-Connecting-IP") || "local",
        })
      ).success
    )
      return c.json(
        { error: "Please wait a minute before trying again." },
        429,
      );
    const input = await c.req.json<{ current?: string }>();
    const { password } = (
      path === "/auth/login"
        ? z.object({ password: z.string().min(1).max(256) })
        : newPassword
    ).parse(input);
    const change = path === "/auth/change";
    if (change && !owner?.expires)
      return c.json({ error: "Sign in first" }, 401);
    if (path === "/auth/setup") {
      if (owner) return c.json({ error: "Already initialized" }, 409);
    } else if (
      !owner ||
      !(c.env.NODE?.equal ?? crypto.subtle.timingSafeEqual.bind(crypto.subtle))(
        bytes(owner.password),
        bytes(
          await derive(
            change ? z.string().max(256).parse(input.current) : password,
            owner.salt,
          ),
        ),
      )
    )
      return c.json({ error: "Wrong password" }, 401);
    const operations = [];
    if (path !== "/auth/login") {
      const salt = crypto.randomUUID();
      operations.push(
        db
          .prepare(
            change
              ? "UPDATE owner SET salt=?,password=? WHERE id=1"
              : "INSERT INTO owner(id,salt,password) VALUES(1,?,?)",
          )
          .bind(salt, await derive(password, salt)),
      );
    }
    const session = crypto.randomUUID() + crypto.randomUUID();
    operations.push(
      change
        ? db.prepare("delete from sessions")
        : db
            .prepare("delete from sessions where expires<=? or token=?")
            .bind(Date.now(), token),
      db
        .prepare("insert into sessions values(?,?)")
        .bind(await hash(session), expires),
    );
    await db.batch(operations);
    issueCookie(session);
    return c.json({ authenticated: true });
  }
  // Coalesce page-load and preview requests. Never recreate a revoked session.
  if (owner?.expires && expires - owner.expires >= renewalIntervalMs) {
    const renewed = await db
      .prepare(
        "UPDATE sessions SET expires=? WHERE token=? AND expires=? AND expires>?",
      )
      .bind(expires, token, owner.expires, Date.now())
      .run();
    if (renewed.meta.changes) issueCookie(cookie);
  }
  if (path === "/auth/me")
    return c.json({ setup: !owner, authenticated: Boolean(owner?.expires) });
  if (c.req.method === "GET" && path === "/branding") {
    const rows = await db
      .prepare(
        "SELECT key,value FROM app_settings WHERE key IN ('app_name','app_logo','app_logo_v')",
      )
      .all<{ key: string; value: string }>();
    const map = Object.fromEntries(rows.results.map((r) => [r.key, r.value]));
    return c.json({
      name: map.app_name || "",
      hasLogo: Boolean(map.app_logo),
      version: map.app_logo_v || "",
    });
  }
  if (c.req.method === "GET" && path === "/branding/logo") {
    const value = await db
      .prepare("SELECT value FROM app_settings WHERE key='app_logo'")
      .first<string>("value");
    if (!value) return c.body(null, 404);
    const match = value.match(
      /^data:(image\/(?:png|jpeg|webp|gif|svg\+xml|x-icon|vnd\.microsoft\.icon));base64,([A-Za-z0-9+/=]+)$/,
    );
    if (!match) return c.body(null, 404);
    const [, mime, b64] = match;
    const raw = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));
    const headers: Record<string, string> = {
      "content-type": mime,
      "x-content-type-options": "nosniff",
      "cache-control": "no-cache",
    };
    if (mime === "image/svg+xml")
      headers["content-security-policy"] = "sandbox";
    return new Response(raw, { headers });
  }
  if (!owner?.expires) return c.json({ error: "Sign in required" }, 401);
  await next();
});
