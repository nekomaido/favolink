import { copyFileSync, mkdirSync, readdirSync, watch } from "node:fs";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
const theme = "../frontend/src/theme.css";
function assets() {
  mkdirSync("dist", { recursive: true });
  copyFileSync(theme, "dist/theme.css");
  for (const f of readdirSync("static"))
    copyFileSync("static/" + f, "dist/" + f);
  for (const [size, file] of Object.entries({
    16: "favicon-16x16",
    32: "favicon-32x32",
    48: "favicon-48x48",
    128: "icon-128x128",
    96: "android-chrome-96x96",
    192: "icon-192x192",
  }))
    copyFileSync(
      "../public/favicons/" + file + ".png",
      "dist/icon-" + size + ".png",
    );
}
assets();
if (process.argv.includes("--watch")) {
  const watcher = watch("static", assets);
  const themeWatcher = watch(theme, assets);
  const compiler = spawn(
    process.execPath,
    [
      createRequire(import.meta.url).resolve("typescript/bin/tsc"),
      "-p",
      ".",
      "--watch",
    ],
    { stdio: "inherit" },
  );
  compiler.once("exit", (code) => {
    watcher.close();
    themeWatcher.close();
    process.exitCode = code ?? 1;
  });
}
