// Generates every Android launcher icon + splash from scripts/icon-source.png (Misanthropy mark on black).
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const src = 'scripts/icon-source.png';
const res = 'android/app/src/main/res';
const dens = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
// The mark fills ~66% of the source. `fill` scales the whole source relative to the canvas:
// > 1 crops in (bigger mark), < 1 pads with black (adaptive icons keep the mark in the 61% safe zone).
const square = (s, fill = 1) => {
  const n = Math.round(s * fill);
  const base = sharp(src).resize(n, n, { fit: 'cover' });
  if (n === s) return base;
  if (n > s) { const o = Math.floor((n - s) / 2); return sharp(src).resize(n, n).extract({ left: o, top: o, width: s, height: s }); }
  const p = Math.floor((s - n) / 2);
  return base.extend({ top: p, left: p, bottom: s - n - p, right: s - n - p, background: '#000000' });
};
const roundMask = (s) => Buffer.from(`<svg width="${s}" height="${s}"><circle cx="${s / 2}" cy="${s / 2}" r="${s / 2}"/></svg>`);
const squircleMask = (s) => Buffer.from(`<svg width="${s}" height="${s}"><rect width="${s}" height="${s}" rx="${s * 0.22}"/></svg>`);

for (const [d, k] of Object.entries(dens)) {
  const dir = path.join(res, `mipmap-${d}`);
  const legacy = Math.round(48 * k), fg = Math.round(108 * k);
  // adaptive foreground: full-bleed photo; launcher masks it to its own shape
  await square(fg, 0.9).png().toFile(path.join(dir, 'ic_launcher_foreground.png'));
  await sharp(await square(legacy, 1.2).png().toBuffer()).composite([{ input: squircleMask(legacy), blend: 'dest-in' }]).png().toFile(path.join(dir, 'ic_launcher.png'));
  await sharp(await square(legacy, 1.12).png().toBuffer()).composite([{ input: roundMask(legacy), blend: 'dest-in' }]).png().toFile(path.join(dir, 'ic_launcher_round.png'));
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
await square(512, 1.2).png().toFile('scripts/icon-512.png');
console.log('icons ok');

// ── round splash mark (Android 12+ SplashScreen icon, 288dp canvas, safe circle 192dp) ──
// Pre-masked circle + soft halo, so it is round even on launchers/ROMs that do not mask the icon.
const splashMark = async (k) => {
  const S = Math.round(288 * k), D = Math.round(168 * k), off = Math.round((S - D) / 2);
  const photo = await sharp(await square(D, 1.18).png().toBuffer())
    .composite([
      { input: Buffer.from(`<svg width="${D}" height="${D}"><defs><radialGradient id="v" cx="50%" cy="38%" r="62%"><stop offset="70%" stop-color="#000" stop-opacity="0"/><stop offset="100%" stop-color="#000" stop-opacity=".45"/></radialGradient><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/></linearGradient></defs><circle cx="${D / 2}" cy="${D / 2}" r="${D / 2}" fill="url(#v)"/><ellipse cx="${D / 2}" cy="${D * 0.2}" rx="${D * 0.36}" ry="${D * 0.16}" fill="url(#s)"/></svg>`) },
      { input: roundMask(D), blend: 'dest-in' },
    ]).png().toBuffer();
  const halo = Buffer.from(`<svg width="${S}" height="${S}"><defs><radialGradient id="h" cx="50%" cy="50%" r="50%"><stop offset="${(D / S) * 0.98}" stop-color="#fff" stop-opacity=".16"/><stop offset="${(D / S) * 1.0}" stop-color="#ffffff" stop-opacity=".07"/><stop offset=".66" stop-color="#000" stop-opacity="0"/></radialGradient></defs><circle cx="${S / 2}" cy="${S / 2}" r="${S / 2}" fill="url(#h)"/></svg>`);
  return sharp({ create: { width: S, height: S, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: halo }, { input: photo, left: off, top: off }]).png();
};
for (const [d, k] of Object.entries(dens)) {
  const dir = path.join(res, `drawable-${d}`);
  fs.mkdirSync(dir, { recursive: true });
  await (await splashMark(k)).toFile(path.join(dir, 'splash_icon.png'));
}
// in-app logo (update card, intro)
await square(256, 1.2).webp({ quality: 88 }).toFile('src/assets/logo.webp');
console.log('splash ok');
