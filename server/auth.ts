import { Hono } from "hono";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import { z } from "zod";
export type Env = {
  Bindings: {
    AUTH_LIMIT: RateLimit;
    SETUP_KEY?: string;
    DB: D1Database;
    IMAGES: R2Bucket;
    TEST_FIXTURE?: string;
    PREVIEW_BRIDGE?: string;
  };
  Variables: { username: string };
};
export const app = new Hono<Env>().basePath("/api/v1");
const credentials = z.object({
  username: z.string().trim().min(1).max(64),
  password: z.string().min(12).max(256),
});
const bytes = (s: string) => new TextEncoder().encode(s);
const hex = (b: ArrayBuffer) =>
  Array.from(new Uint8Array(b), (v) => v.toString(16).padStart(2, "0")).join(
    "",
  );
export async function hash(s: string) {
  return hex(await crypto.subtle.digest("SHA-256", bytes(s)));
}
async function derive(password: string, salt: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    bytes(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  return hex(
    await crypto.subtle.deriveBits(
      {
        name: "PBKDF2",
        hash: "SHA-256",
        salt: bytes(salt),
        iterations: 100000,
      },
      key,
      256,
    ),
  );
}
app.onError((e, c) => {
  if (e instanceof z.ZodError)
    return c.json(
      { error: e.issues[0].path.join(".") + " " + e.issues[0].message },
      400,
    );
  if (e instanceof SyntaxError) return c.json({ error: "Invalid input" }, 400);
  if (/constraint/i.test(e.message))
    return c.json(
      {
        error:
          "Duplicate address or tag, or invalid relationship. Move nested tags before deleting.",
      },
      409,
    );
  console.error(e.name, e.message.slice(0, 100));
  return c.json({ error: "Request failed" }, 500);
});
app.use("*", async (c, next) => {
  c.header("Cache-Control", "private, no-store");
  c.header("X-Content-Type-Options", "nosniff");
  const url = new URL(c.req.url);
  // Only the clipper's one-click create request may come from this other
  // origin. It must still have an active owner session and both headers.
  const origin = c.req.header("Origin");
  const clipper =
    origin === "chrome-extension://nmkglmpdpcmlhnlhehhmbclllhmgcleg" &&
    c.req.method === "POST" &&
    url.pathname === "/api/v1/bookmarks";
  if (
    c.req.method !== "GET" &&
    ((!clipper && origin !== url.origin) ||
      c.req.header("X-Favolink") !== "1" ||
      !c.req.header("Content-Type")?.startsWith("application/json"))
  )
    return c.json({ error: "Origin denied" }, 403);
  const db = c.env.DB;
  const token = await hash(getCookie(c, "session") || "");
  const owner = await db
    .prepare(
      "SELECT *,exists(select 1 from sessions where token=? and expires>?) active FROM owner",
    )
    .bind(token, Date.now())
    .first<{
      username: string;
      password: string;
      salt: string;
      active: number;
    }>();
  const path = url.pathname.slice("/api/v1".length);
  if (
    url.protocol === "http:" &&
    !["localhost", "127.0.0.1"].includes(url.hostname)
  )
    return c.json({ error: "HTTPS required" }, 403);
  if (path === "/auth/me")
    return c.json({
      setup: !owner,
      username: owner?.active ? owner.username : null,
    });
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
          key: c.req.header("CF-Connecting-IP") || "local",
        })
      ).success
    )
      return c.json(
        { error: "Please wait a minute before trying again." },
        429,
      );
    const input = await c.req.json<{ key?: string }>();
    const { username, password } = credentials.parse(input);
    const change = path === "/auth/change";
    if (change && !owner?.active)
      return c.json({ error: "Sign in first" }, 401);
    if (path === "/auth/setup") {
      if (owner) return c.json({ error: "Already initialized" }, 409);
      if (
        !["127.0.0.1", "localhost"].includes(url.hostname) &&
        (!c.env.SETUP_KEY || input.key !== c.env.SETUP_KEY)
      )
        return c.json({ error: "A valid setup key is required." }, 403);
    } else if (
      !owner ||
      (!change && username !== owner.username) ||
      !crypto.subtle.timingSafeEqual(
        bytes(owner.password),
        bytes(
          await derive(
            change
              ? z
                  .string()
                  .max(256)
                  .parse((input as { current: string }).current)
              : password,
            owner.salt,
          ),
        ),
      )
    )
      return c.json({ error: "Invalid credentials" }, 401);
    const operations = [];
    if (path !== "/auth/login") {
      const salt = crypto.randomUUID();
      operations.push(
        db
          .prepare(
            change
              ? "UPDATE owner SET username=?,salt=?,password=? WHERE id=1"
              : "INSERT INTO owner VALUES(1,?,?,?)",
          )
          .bind(username, salt, await derive(password, salt)),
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
        .bind(await hash(session), Date.now() + 604800000),
    );
    await db.batch(operations);
    setCookie(c, "session", session, {
      path: "/",
      httpOnly: true,
      sameSite: "Strict",
      secure: url.protocol === "https:",
      maxAge: 604800,
    });
    return c.json({ username });
  }
  if (!owner?.active) return c.json({ error: "Sign in required" }, 401);
  c.set("username", owner.username);
  await next();
});
