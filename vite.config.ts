import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  base: './',
  build: { target: 'chrome100', outDir: 'dist', assetsInlineLimit: 0, chunkSizeWarningLimit: 1200 },
});
