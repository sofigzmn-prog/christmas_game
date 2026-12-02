import { defineConfig } from 'vite';
import { resolve } from 'node:path';

export default defineConfig({
  build: {
    target: 'es2020',
    rollupOptions: {
      input: {
        join: resolve(import.meta.dirname, 'index.html'), // players: /
        host: resolve(import.meta.dirname, 'host.html'), // host screen: /host
      },
    },
  },
});
