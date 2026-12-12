import { defineConfig } from 'vite';
import fs from 'node:fs';
import path from 'node:path';

// transformers.js loads its ONNX WebAssembly runtime from jsDelivr at run time (allowed in _headers). Vite also
// emits a bundled 21 MB copy that is never requested; drop it so deploys stay small and under Pages' 25 MiB file limit.
const dropUnusedWasm = () => ({
  name: 'drop-unused-onnx-wasm',
  apply: 'build',
  closeBundle() {
    const dir = path.resolve(import.meta.dirname, 'dist/assets');
    if (fs.existsSync(dir)) for (const f of fs.readdirSync(dir)) if (f.endsWith('.wasm')) fs.rmSync(path.join(dir, f));
  },
});

// Static front-end lives in web/, builds to dist/ (Cloudflare Pages output). The API is served by
// Pages Functions (functions/ + src/server), so in dev we proxy /api to `wrangler pages dev`.
export default defineConfig({
  root: 'web',
  plugins: [dropUnusedWasm()],
  publicDir: 'public',
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    target: 'es2022',
    chunkSizeWarningLimit: 1200,
  },
  server: {
    port: 5173,
    proxy: { '/api': 'http://localhost:8788' },
  },
});
