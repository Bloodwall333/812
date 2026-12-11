import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };
const build = Number(process.env.APP_BUILD || pkg.version.split('.')[2] || 0);

export default defineConfig({
  plugins: [react()],
  // version and versionCode come from package.json (1.0.N ⇔ versionCode N), the same source the workflow uses
  define: { __APP_BUILD__: JSON.stringify(build), __APP_VERSION__: JSON.stringify(process.env.APP_VERSION || pkg.version) },
  base: './',
  build: { target: 'chrome100', outDir: 'dist', assetsInlineLimit: 0, chunkSizeWarningLimit: 1200 },
});
