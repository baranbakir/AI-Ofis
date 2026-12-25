import { defineConfig } from 'vite';

// Sabit dosya adları: eklentinin sunucusu yalnızca bu adları sunar (src/server/bridge.ts).
export default defineConfig({
  root: 'src/webview',
  base: './',
  server: { host: '127.0.0.1', port: 5178, strictPort: true },
  preview: { host: '127.0.0.1', port: 5179, strictPort: true },
  build: {
    outDir: '../../plugin/web',
    emptyOutDir: true,
    target: 'es2022',
    modulePreload: false,
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: { entryFileNames: 'webview.js', assetFileNames: 'webview[extname]' },
    },
  },
});
