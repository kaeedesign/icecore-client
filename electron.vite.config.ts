import { defineConfig, externalizeDepsPlugin } from 'electron-vite';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()],
  },
  preload: {
    plugins: [externalizeDepsPlugin()],
    build: {
      rollupOptions: {
        output: {
          format: 'cjs',
          entryFileNames: 'index.cjs',
        },
      },
    },
  },
  renderer: {
    root,
    base: './',
    build: {
      rollupOptions: {
        input: { index: resolve(root, 'index.html'), recorder: resolve(root, 'recorder.html'), tray: resolve(root, 'tray.html') },
      },
    },
  },
});