import { defineConfig } from 'vitest/config';

export default defineConfig({
  define: { __APP_BUILD__: '0', __APP_VERSION__: '"test"' },
  test: { environment: 'happy-dom', include: ['tests/unit/**/*.test.ts','src/lib/kit/__tests__/*.test.ts'] },
});
