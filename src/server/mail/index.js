// Email sending. Choose a transport with MAIL_PROVIDER. Secrets come from env only.
//   gmail-smtp   free: SMTP over Workers TCP sockets to smtp.gmail.com:465 (GMAIL_USER + GMAIL_APP_PASSWORD)
//   resend       free tier 3,000/mo: HTTPS API (RESEND_API_KEY, MAIL_FROM = verified sender)
//   mailchannels HTTPS API (MAILCHANNELS_API_KEY, MAIL_FROM = sender on a domain you verified)
//   none         log only (default when nothing is configured)
import { sendViaSmtp } from './smtp.js';
import * as templates from './templates.js';

async function sendGmail(env, msg) {
  if (!env.GMAIL_USER || !env.GMAIL_APP_PASSWORD) throw new Error('GMAIL_USER / GMAIL_APP_PASSWORD not configured');
  const { connect } = await import('cloudflare:sockets');
  const socket = connect({ hostname: 'smtp.gmail.com', port: 465 }, { secureTransport: 'on', allowHalfOpen: false });
  await sendViaSmtp(socket, {
    user: env.GMAIL_USER,
    pass: env.GMAIL_APP_PASSWORD,
    from: env.GMAIL_USER,
    fromName: env.MAIL_FROM_NAME || env.SITE_NAME || "La Chivis's Kitchen",
    ...msg,
  });
}

async function sendResend(env, msg) {
  if (!env.RESEND_API_KEY || !env.MAIL_FROM) throw new Error('RESEND_API_KEY / MAIL_FROM not configured');
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: `${env.MAIL_FROM_NAME || "La Chivis's Kitchen"} <${env.MAIL_FROM}>`,
      to: [msg.to],
      reply_to: msg.replyTo,
      subject: msg.subject,
      text: msg.text,
    }),
  });
  if (!res.ok) throw new Error(`Resend error ${res.status}`);
}

async function sendMailChannels(env, msg) {
  if (!env.MAILCHANNELS_API_KEY || !env.MAIL_FROM) throw new Error('MAILCHANNELS_API_KEY / MAIL_FROM not configured');
  const res = await fetch('https://api.mailchannels.net/tx/v1/send', {
    method: 'POST',
    headers: { 'X-Api-Key': env.MAILCHANNELS_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      personalizations: [{ to: [{ email: msg.to }] }],
      from: { email: env.MAIL_FROM, name: env.MAIL_FROM_NAME || "La Chivis's Kitchen" },
      reply_to: msg.replyTo ? { email: msg.replyTo } : undefined,
      subject: msg.subject,
      content: [{ type: 'text/plain', value: msg.text }],
    }),
  });
  if (!res.ok) throw new Error(`MailChannels error ${res.status}`);
}

const providers = { 'gmail-smtp': sendGmail, resend: sendResend, mailchannels: sendMailChannels };

/** Sends one email. Never throws: failures are logged so a flaky mailer cannot break a booking. */
export async function sendMail(env, msg) {
  const provider = env.MAIL_PROVIDER || 'none';
  const send = providers[provider];
  if (!send) {
    console.log(`[mail:none] to=${msg.to} subject=${msg.subject}`);
    return false;
  }
  try {
    await send(env, msg);
    return true;
  } catch (err) {
    console.error(`[mail:${provider}] failed: ${err.message}`);
    return false;
  }
}

/**
 * Queue a templated email without blocking the response.
 * notify(ctx, 'bookingCreated', { booking, user })
 */
export function notify(ctx, templateName, data) {
  const env = ctx.env;
  const messages = templates[templateName]?.(env, data) ?? [];
  const work = Promise.all(messages.map((m) => sendMail(env, m)));
  ctx.waitUntil(work);
}
