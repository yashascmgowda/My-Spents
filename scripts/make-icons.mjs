import sharp from 'sharp';

const source = 'assets/icon-source.jpg';
const scaled = 1280;
const cropSize = 1024;
const offset = Math.round((scaled - cropSize) / 2);

// Zoom past the rounded edges so the source becomes a full-bleed icon.
const cropped = await sharp(source)
  .resize(scaled, scaled, { fit: 'cover' })
  .extract({ left: offset, top: offset, width: cropSize, height: cropSize })
  .png()
  .toBuffer();

await sharp(cropped).png().toFile('assets/icon.png');

await sharp(cropped)
  .resize(780, 780)
  .extend({
    top: 122,
    bottom: 122,
    left: 122,
    right: 122,
    background: { r: 0, g: 0, b: 0, alpha: 0 },
  })
  .png()
  .toFile('assets/adaptive-icon.png');

await sharp(cropped)
  .resize(700, 700)
  .extend({
    top: 162,
    bottom: 162,
    left: 162,
    right: 162,
    background: { r: 0, g: 0, b: 0, alpha: 0 },
  })
  .png()
  .toFile('assets/splash-icon.png');

await sharp(cropped).resize(64, 64).png().toFile('assets/favicon.png');

console.log('Icons written to assets/.');
