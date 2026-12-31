import { spawn } from "node:child_process";
import { once } from "node:events";
import { startPreviewBridge } from "./server/node/preview-bridge.mjs";

const { bridge, address } = await startPreviewBridge();
const worker = spawn(
  process.execPath,
  [
    "node_modules/wrangler/bin/wrangler.js",
    "dev",
    "--local",
    "--ip",
    "127.0.0.1",
    "--var",
    "PREVIEW_BRIDGE:" + address,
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
