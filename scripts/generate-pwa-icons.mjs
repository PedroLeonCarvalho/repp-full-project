// Generates the PWA PNG icons from public/logo.svg.
// Usage: node scripts/generate-pwa-icons.mjs
// Re-run whenever the logo changes, then commit the generated files.
import sharp from "sharp";
import { readFile } from "node:fs/promises";

const BRAND_BACKGROUND = "#1DB954";
const svg = await readFile(new URL("../public/logo.svg", import.meta.url));
const out = (name) => new URL(`../public/icons/${name}`, import.meta.url).pathname;

const render = (size) =>
  sharp(svg, { density: 384 }).resize(size, size).png().toBuffer();

// "any" icons keep the logo's own rounded shape on a transparent background.
for (const size of [192, 512]) {
  await sharp(await render(size)).toFile(out(`icon-${size}.png`));
}

// Maskable: full-bleed background, logo inside the 80% safe zone.
const inner = await render(Math.round(512 * 0.8));
await sharp({
  create: { width: 512, height: 512, channels: 4, background: BRAND_BACKGROUND },
})
  .composite([{ input: inner, gravity: "center" }])
  .png()
  .toFile(out("icon-maskable-512.png"));

// iOS applies its own rounding and fills transparency with black, so use an opaque square.
await sharp({
  create: { width: 180, height: 180, channels: 4, background: BRAND_BACKGROUND },
})
  .composite([{ input: await render(180), gravity: "center" }])
  .png()
  .toFile(out("apple-touch-icon.png"));

console.log("PWA icons generated in public/icons");
