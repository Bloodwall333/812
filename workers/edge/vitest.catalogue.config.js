import { defineConfig } from 'vitest/config';
export default defineConfig({test:{include:['workers/edge/test/catalogue.test.js'],environment:'node'}});
