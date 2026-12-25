import sharp from 'sharp';

const source = 'assets/icon-source.webp';

// The source is a rounded green square on a white background with a soft shadow.
// Trim the white background and shadow, then keep the logo square only.
const trimmed = await sharp(source)
  .resize(1024, 1024, { fit: 'cover' })
  .trim({ background: { r: 255, g: 255, b: 255 }, threshold: 45 })
  .png()
  .toBuffer({ resolveWithObject: true });

const w = trimmed.info.width;
const h = trimmed.info.height;

// Crop inside the rounded edges so no white or shadow ring remains.
const coreSize = Math.round(Math.min(w, h) * 0.84);
const core = await sharp(trimmed.data)
  .extract({
    left: Math.round((w - coreSize) / 2),
    top: Math.round((h - coreSize) / 2),
    width: coreSize,
    height: coreSize,
  })
  .png()
  .toBuffer();

// Sample the logo's own green so the full-bleed icon matches it.
const { data: coreRaw, info: coreInfo } = await sharp(core)
  .raw()
  .toBuffer({ resolveWithObject: true });
const si =
  (Math.round(coreInfo.height * 0.08) * coreInfo.width + Math.round(coreInfo.width * 0.12)) *
  coreInfo.channels;
const bg = { r: coreRaw[si], g: coreRaw[si + 1], b: coreRaw[si + 2], alpha: 1 };
console.log('Logo green:', bg);

const iconSize = 1024;

// App icon: full-bleed logo on its own green (no white corners).
await sharp(core)
  .resize(iconSize, iconSize, { fit: 'cover' })
  .flatten({ background: bg })
  .png()
  .toFile('assets/icon.png');

// Rounded-square cutout of the logo on a transparent canvas.
async function roundedLogo(size) {
  const radius = Math.round(size * 0.22);
  const mask = Buffer.from(
    `<svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg">` +
      `<rect width="${size}" height="${size}" rx="${radius}" ry="${radius}" fill="#ffffff"/></svg>`,
  );
  return sharp(core)
    .resize(size, size, { fit: 'cover' })
    .composite([{ input: mask, blend: 'dest-in' }])
    .png()
    .toBuffer();
}

function padCanvas(buffer, size, inner) {
  const pad = Math.round((size - inner) / 2);
  return sharp(buffer).extend({
    top: pad,
    bottom: pad,
    left: pad,
    right: pad,
    background: { r: 0, g: 0, b: 0, alpha: 0 },
  });
}

// Adaptive foreground: the logo with transparent padding for the Android mask.
const adaptive = await roundedLogo(700);
await padCanvas(adaptive, iconSize, 700).png().toFile('assets/adaptive-icon.png');

// Splash: the logo with transparent padding.
const splash = await roundedLogo(700);
await padCanvas(splash, iconSize, 700).png().toFile('assets/splash-icon.png');

await sharp(core).resize(64, 64).png().toFile('assets/favicon.png');

console.log('Icons written to assets/.');
