import { defineConfig } from 'vite';
// 5199 is only for development; the game itself is served by server/main.ts on 4517
export default defineConfig({ base: './', build: { target: 'es2022', chunkSizeWarningLimit: 1600, assetsInlineLimit: 0 }, server: { port: 5199, strictPort: true, proxy: { '/ws': { target: 'ws://localhost:4517', ws: true }, '/health': 'http://localhost:4517' } } });
