import * as v from '../validate.js';
import { json } from '../http.js';
import { notify } from '../mail/index.js';

const COLUMNS = 'id, sender, body, created_at AS createdAt';

export function register(r) {
  // Customer side: their single thread with the owner. Poll with ?after=<lastId>.
  r.get('/chat', async ({ db, user, url }) => {
    const after = v.int(url.searchParams.get('after') ?? 0, 'after', { min: 0, max: 2 ** 31 });
    const { results } = await db
      .prepare(`SELECT ${COLUMNS} FROM chat_messages WHERE thread_user_id = ? AND id > ? ORDER BY id LIMIT 100`)
      .bind(user.id, after)
      .all();
    return { messages: results };
  }, { auth: true });

  r.post('/chat', async (ctx) => {
    const body = v.str((await ctx.body()).body, 'body', { min: 1, max: 1000, multiline: true });
    const msg = await ctx.db
      .prepare(`INSERT INTO chat_messages (thread_user_id, sender, body) VALUES (?, 'customer', ?) RETURNING ${COLUMNS}`)
      .bind(ctx.user.id, body)
      .first();
    // Email the owner only when the thread was quiet for 10+ minutes, so a chatty conversation does not flood the inbox.
    const prev = await ctx.db
      .prepare('SELECT MAX(created_at) AS t FROM chat_messages WHERE thread_user_id = ? AND id < ?')
      .bind(ctx.user.id, msg.id)
      .first();
    if (!prev.t || Math.floor(Date.now() / 1000) - prev.t > 600) notify(ctx, 'chatMessage', { user: ctx.user, body });
    return json({ message: msg }, { status: 201 });
  }, { auth: true, limit: { name: 'chat', limit: 20, window: 60, perUser: true } });
}
