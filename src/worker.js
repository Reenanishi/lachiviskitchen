// Cloudflare Worker entry: /api/* is handled by the modular API in src/server; everything else is served from
// the static assets binding (dist/). run_worker_first in wrangler.toml sends only /api/* here.
import { handleApi } from './server/app.js';

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    if (pathname === '/api' || pathname.startsWith('/api/')) return handleApi(request, env, ctx);
    return env.ASSETS.fetch(request);
  },
};
