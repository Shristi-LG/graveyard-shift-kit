import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const from = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@gsk/core': from('./packages/core/src/index.ts'),
      '@gsk/server': from('./packages/server/src/index.ts'),
    },
  },
  test: {
    include: ['{apps,packages}/*/test/**/*.test.ts'],
  },
});
