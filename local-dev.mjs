import http from "node:http";
import https from "node:https";
import { lookup } from "node:dns/promises";
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { once } from "node:events";
import ipaddr from "ipaddr.js";

// Local workerd fetch cannot pin a checked DNS result. Connect directly to
// the public address and retain the original Host and TLS server name.
const secret = randomBytes(32).toString("hex");
const bridge = http.createServer(async (req, res) => {
  const fail = (status) => {
    if (!res.headersSent) res.writeHead(status).end();
    else res.destroy();
  };
  if (req.method !== "POST" || req.headers.authorization !== "Bearer " + secret)
    return fail(403);
  try {
    const url = new URL(req.headers["x-preview-url"]);
    if (
      !["http:", "https:"].includes(url.protocol) ||
      url.port ||
      url.username ||
      url.password ||
      !/^([a-z0-9-]+\.)+[a-z]{2,}$/i.test(url.hostname)
    )
      return fail(403);
    const addresses = await lookup(url.hostname, { all: true });
    if (
      !addresses.length ||
      addresses.some(
        ({ address }) => ipaddr.parse(address).range() !== "unicast",
      )
    )
      return fail(403);
    const ip = addresses.find((a) => a.family === 4) ?? addresses[0];
    if (res.destroyed) return;
    const transport = url.protocol === "https:" ? https : http;
    const upstream = transport.get(
      {
        hostname: ip.address,
        servername: url.hostname,
        agent: false,
        path: url.pathname + url.search,
        signal: AbortSignal.timeout(7500),
        headers: {
          host: url.hostname,
          "user-agent": "Mozilla/5.0 (compatible; Favolink/2.0; bookmark preview)",
          "accept-encoding": "identity",
          accept: "text/html,image/*;q=0.9,*/*;q=0.1",
        },
      },
      (r) => {
        const headers = {};
        for (const name of ["content-type", "content-encoding", "location"])
          if (r.headers[name]) headers[name] = r.headers[name];
        res.writeHead(r.statusCode, headers);
        r.on("error", () => res.destroy());
        if (r.statusCode >= 300) {
          res.end();
          r.destroy();
          return;
        }
        r.pipe(res);
      },
    );
    upstream.on("error", () => fail(502));
    res.on("close", () => upstream.destroy());
  } catch {
    fail(502);
  }
});
bridge.listen(0, "127.0.0.1");
await once(bridge, "listening");
const worker = spawn(
  process.execPath,
  [
    "node_modules/wrangler/bin/wrangler.js",
    "dev",
    "--local",
    "--ip",
    "127.0.0.1",
    "--var",
    "PREVIEW_BRIDGE:" + bridge.address().port + "-" + secret,
    ...process.argv.slice(2),
  ],
  { stdio: "inherit" },
);
for (const signal of ["SIGINT", "SIGTERM"])
  process.once(signal, () => worker.kill(signal));
const [code] = await once(worker, "exit");
bridge.close();
bridge.closeAllConnections();
process.exitCode = code ?? 1;
