import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { readFile, mkdir } from "node:fs/promises";

const logo = await readFile(new URL("../public/favolink.svg", import.meta.url));
const icons = new URL("../public/favicons/", import.meta.url);
await mkdir(icons, { recursive: true });
const files = {
  "favicon-16x16": 16,
  "favicon-32x32": 32,
  "favicon-48x48": 48,
  "android-chrome-96x96": 96,
  "icon-128x128": 128,
  "mstile-150x150": 150,
  "apple-touch-icon": 180,
  "icon-192x192": 192,
  "icon-512x512": 512,
};
for (const [name, size] of Object.entries(files)) {
  const image = sharp(logo, { density: 1152 }).resize(size, size);
  if (name === "apple-touch-icon") image.flatten({ background: "#493ee9" });
  await image.png().toFile(fileURLToPath(new URL(name + ".png", icons)));
}
