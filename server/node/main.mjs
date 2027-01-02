import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import api from "../index.ts";
import { openLibrary } from "./database.mjs";
import { imageCache } from "./images.mjs";
import { parseHtml } from "./metadata.mjs";
import { startPreviewBridge } from "./preview-bridge.mjs";

const directory = process.env.DATA_DIR || "./.favolink";
const port = Number(process.env.PORT || 8787);
const configuredOrigin = process.env.APP_ORIGIN;
const origin = configuredOrigin ? URL.parse(configuredOrigin) : null;
if (
  configuredOrigin &&
  (!origin || origin.protocol !== "https:" || origin.href !== origin.origin + "/")
)
  throw Error("APP_ORIGIN must be an HTTPS origin without a path.");

const db = openLibrary(directory);
const { bridge, address } = await startPreviewBridge();
const attempts = new Map();
setInterval(() => {
  for (const [key, entry] of attempts)
    if (entry.until <= Date.now()) attempts.delete(key);
}, 60000).unref();
const bindings = {
  DB: db,
  IMAGES: imageCache(directory),
  PREVIEW_BRIDGE: address,
  TEST_FIXTURE: process.env.TEST_FIXTURE,
  AUTH_LIMIT: {
    async limit({ key }) {
      const now = Date.now();
      let entry = attempts.get(key);
      if (!entry || now >= entry.until) {
        entry = { count: 0, until: now + 60000 };
        attempts.set(key, entry);
      }
      return { success: ++entry.count <= 12 };
    },
  },
};

const pending = new Set();
const execution = {
  waitUntil(task) {
    pending.add(task);
    task
      .catch((err) => console.error("Cache cleanup failed", err.message))
      .finally(() => pending.delete(task));
  },
};
const site = new Hono();
const headers = readFileSync("dist/_headers", "utf8")
  .split(/\r?\n/)
  .filter((line) => line.startsWith("  "))
  .map((line) => line.trim().split(/: (.*)/));
site.use("*", async (c, next) => {
  for (const [key, value] of headers) c.header(key, value);
  await next();
});
site.use("/api/*", bodyLimit({ maxSize: 1024 * 1024 }));
site.all("/api/*", (c) => {
  const ip = c.env.incoming.socket.remoteAddress || "local";
  return api.fetch(
    c.req.raw,
    {
      ...bindings,
      NODE: { origin: origin?.origin, ip, equal: timingSafeEqual, parseHtml },
    },
    execution,
  );
});
site.get("*", serveStatic({ root: "./dist" }));
site.get("*", serveStatic({ path: "./dist/index.html" }));

const server = serve(
  {
    fetch: site.fetch,
    port,
    hostname: "0.0.0.0",
    overrideGlobalObjects: false,
  },
  () => console.log("Favolink listening on port", port),
);
for (const signal of ["SIGTERM", "SIGINT"])
  process.once(signal, () => {
    server.close(async () => {
      await Promise.allSettled([...pending]);
      bridge.close();
      bridge.closeAllConnections();
      db.close();
    });
  });
