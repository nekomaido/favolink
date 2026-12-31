import { execFileSync, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { setTimeout as wait } from "node:timers/promises";

const docker = (...args) =>
  execFileSync("docker", args, { encoding: "utf8" }).trim();

export function dockerLibrary() {
  const name = "favolink-test-" + randomUUID();
  let running = false;
  return {
    async start() {
      if (running) docker("rm", "-f", name);
      running = false;
      docker(
        "run",
        "-d",
        "--name",
        name,
        "-p",
        "127.0.0.1::8787",
        "-e",
        "TEST_FIXTURE=1",
        "-v",
        name + ":/data",
        "favolink:local-test",
      );
      running = true;
      const base = "http://" + docker("port", name, "8787/tcp");
      for (let i = 0; i < 60; i++) {
        try {
          if ((await fetch(base + "/api/v1/auth/me")).ok) return base;
        } catch {}
        await wait(200);
      }
      throw Error(docker("logs", name) || "Container startup timed out");
    },
    setSessionExpiry(expires) {
      docker(
        "exec",
        name,
        "node",
        "-e",
        "const db = new (require('node:sqlite').DatabaseSync)('/data/favolink.sqlite');" +
          "db.prepare('UPDATE sessions SET expires=?').run(Number(process.argv[1]));db.close();",
        String(expires),
      );
    },
    async reset({ password }) {
      const proc = spawn("docker", ["exec", "-i", name, "node", "reset.mjs"], {
        timeout: 15000,
        stdio: ["pipe", "pipe", "inherit"],
      });
      const answers = [
        ["New password", password],
        ["Repeat password", password],
        ["sign out all devices?", "y"],
      ];
      let output = "";
      proc.stdout.on("data", (chunk) => {
        output += chunk;
        if (answers.length && output.includes(answers[0][0])) {
          output = "";
          proc.stdin.write(answers.shift()[1] + "\n");
        }
      });
      const [status] = await once(proc, "exit");
      if (status !== 0 || answers.length)
        throw Error("Docker account reset failed");
    },
    close() {
      if (running) docker("rm", "-f", name);
      docker("volume", "rm", name);
    },
  };
}
