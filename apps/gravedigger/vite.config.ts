import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const from = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  root: from('./client'),
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@gsk/core': from('../../packages/core/src/index.ts'),
      '@gsk/ui': from('../../packages/ui/src/index.ts'),
    },
  },
  server: {
    port: 5173,
    proxy: { '/api': 'http://localhost:3000' },
  },
  build: {
    outDir: from('../../dist/gravedigger/client'),
    emptyOutDir: true,
  },
});
