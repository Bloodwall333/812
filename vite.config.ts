import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  define: { __APP_BUILD__: JSON.stringify(Number(process.env.APP_BUILD || process.env.GITHUB_RUN_NUMBER || 0)) },
  base: './',
  build: { target: 'chrome100', outDir: 'dist', assetsInlineLimit: 0, chunkSizeWarningLimit: 1200 },
});
