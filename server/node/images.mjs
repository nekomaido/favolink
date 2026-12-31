import { mkdirSync } from "node:fs";
import { readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";

export function imageCache(directory) {
  const root = join(directory, "images");
  mkdirSync(root, { recursive: true });
  const path = (key) => {
    if (!/^[a-f0-9]{64}$/.test(key)) throw Error("Invalid cache key");
    return join(root, key);
  };
  return {
    async get(key) {
      try {
        const file = await readFile(path(key));
        const end = file.indexOf(10);
        const { contentType, uploaded } = JSON.parse(
          file.toString("utf8", 0, end),
        );
        return {
          body: file.subarray(end + 1),
          uploaded: new Date(uploaded),
          httpMetadata: { contentType },
        };
      } catch (error) {
        if (error.code === "ENOENT") return null;
        throw error;
      }
    },
    async put(key, data, { httpMetadata: { contentType } }) {
      const dest = path(key);
      const temp = dest + "." + randomUUID();
      const header =
        JSON.stringify({ contentType, uploaded: Date.now() }) + "\n";
      try {
        await writeFile(
          temp,
          Buffer.concat([Buffer.from(header), Buffer.from(data)]),
        );
        await rename(temp, dest);
      } finally {
        await rm(temp, { force: true });
      }
    },
    async delete(keys) {
      await Promise.all(
        [keys].flat().map((key) => rm(path(key), { force: true })),
      );
    },
  };
}
