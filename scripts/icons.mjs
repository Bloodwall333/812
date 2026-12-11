// Generates every Android launcher icon + splash from scripts/icon-source.jpg (the pinned photo).
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const src = 'scripts/icon-source.jpg';
const res = 'android/app/src/main/res';
const dens = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
const square = (s) => sharp(src).resize(s, s, { fit: 'cover', position: 'centre' });
const roundMask = (s) => Buffer.from(`<svg width="${s}" height="${s}"><circle cx="${s / 2}" cy="${s / 2}" r="${s / 2}"/></svg>`);
const squircleMask = (s) => Buffer.from(`<svg width="${s}" height="${s}"><rect width="${s}" height="${s}" rx="${s * 0.22}"/></svg>`);

for (const [d, k] of Object.entries(dens)) {
  const dir = path.join(res, `mipmap-${d}`);
  const legacy = Math.round(48 * k), fg = Math.round(108 * k);
  // adaptive foreground: full-bleed photo; launcher masks it to its own shape
  await square(fg).png().toFile(path.join(dir, 'ic_launcher_foreground.png'));
  await square(legacy).composite([{ input: squircleMask(legacy), blend: 'dest-in' }]).png().toFile(path.join(dir, 'ic_launcher.png'));
  await square(legacy).composite([{ input: roundMask(legacy), blend: 'dest-in' }]).png().toFile(path.join(dir, 'ic_launcher_round.png'));
}
fs.writeFileSync(path.join(res, 'values/ic_launcher_background.xml'),
  '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#000000</color>\n</resources>\n');
for (const [d, k] of Object.entries(dens)) {
  const fg = Math.round(108 * k);
}
for (const f of ['ic_launcher.xml', 'ic_launcher_round.xml'])
  fs.writeFileSync(path.join(res, 'mipmap-anydpi-v26', f), `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
</adaptive-icon>
`);
// AMOLED splash everywhere
const black = (w, h) => sharp({ create: { width: w, height: h, channels: 3, background: '#000000' } }).png();
for (const dir of fs.readdirSync(res).filter((x) => x.startsWith('drawable'))) {
  const f = path.join(res, dir, 'splash.png');
  if (!fs.existsSync(f)) continue;
  const m = await sharp(f).metadata();
  await black(m.width, m.height).toFile(f + '.tmp');
  fs.renameSync(f + '.tmp', f);
}
// Play-store style 512 icon for reference
await square(512).png().toFile('scripts/icon-512.png');
console.log('icons ok');
