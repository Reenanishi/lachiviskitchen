// Cloudflare Pages Function: every /api/* request is handled by the modular API in src/server.
import { handleApi } from '../../src/server/app.js';

export const onRequest = (context) => handleApi(context.request, context.env, context);
