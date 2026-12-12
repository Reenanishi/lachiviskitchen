// Minimal SMTP client over any {readable, writable} socket (Workers `connect()` in prod, a fake in tests).
// Implicit TLS (port 465) is expected, e.g. smtp.gmail.com:465 with a Google "App Password".

const enc = new TextEncoder();
const dec = new TextDecoder();

export function stripHeaderInjection(value) {
  return String(value).replace(/[\r\n]+/g, ' ').trim();
}

function encodeHeader(value) {
  const v = stripHeaderInjection(value);
  // eslint-disable-next-line no-control-regex
  if (/^[\x20-\x7E]*$/.test(v)) return v;
  return `=?UTF-8?B?${toBase64(enc.encode(v))}?=`;
}

function toBase64(bytes) {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

function wrap76(b64) {
  return b64.match(/.{1,76}/g)?.join('\r\n') ?? '';
}

export function buildMessage({ from, fromName, to, replyTo, subject, text, messageId, date = new Date() }) {
  const headers = [
    `From: ${encodeHeader(fromName)} <${stripHeaderInjection(from)}>`,
    `To: ${stripHeaderInjection(to)}`,
    replyTo ? `Reply-To: ${stripHeaderInjection(replyTo)}` : null,
    `Subject: ${encodeHeader(subject)}`,
    `Date: ${date.toUTCString()}`,
    `Message-ID: <${messageId}@${from.split('@')[1] || 'localhost'}>`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
  ].filter(Boolean);
  return headers.join('\r\n') + '\r\n\r\n' + wrap76(toBase64(enc.encode(text))) + '\r\n';
}

class Reader {
  constructor(readable) {
    this.reader = readable.getReader();
    this.buffer = '';
  }

  /** Reads one full (possibly multi-line) SMTP reply and returns { code, text }. */
  async reply() {
    for (;;) {
      const lines = this.buffer.split('\r\n');
      // complete reply = a line like "250 text" (space after code) that is terminated by CRLF
      for (let i = 0; i < lines.length - 1; i++) {
        if (/^\d{3} /.test(lines[i]) || /^\d{3}$/.test(lines[i])) {
          const text = lines.slice(0, i + 1).join('\n');
          this.buffer = lines.slice(i + 1).join('\r\n');
          return { code: Number(lines[i].slice(0, 3)), text };
        }
      }
      const { value, done } = await this.reader.read();
      if (done) throw new Error('SMTP connection closed unexpectedly');
      this.buffer += dec.decode(value, { stream: true });
    }
  }
}

export async function sendViaSmtp(socket, { user, pass, from, fromName, to, replyTo, subject, text, heloHost = 'lachiviskitchen.com' }) {
  const reader = new Reader(socket.readable);
  const writer = socket.writable.getWriter();
  const send = (line) => writer.write(enc.encode(line + '\r\n'));
  const expect = async (...codes) => {
    const r = await reader.reply();
    if (!codes.includes(r.code)) throw new Error(`SMTP error ${r.code}: ${r.text.slice(0, 200)}`);
    return r;
  };
  const cmd = async (line, ...codes) => {
    await send(line);
    return expect(...codes);
  };

  try {
    await expect(220);
    await cmd(`EHLO ${heloHost}`, 250);
    await cmd(`AUTH PLAIN ${toBase64(enc.encode(`\0${user}\0${pass}`))}`, 235);
    await cmd(`MAIL FROM:<${stripHeaderInjection(from)}>`, 250);
    await cmd(`RCPT TO:<${stripHeaderInjection(to)}>`, 250, 251);
    await cmd('DATA', 354);
    const message = buildMessage({ from, fromName, to, replyTo, subject, text, messageId: crypto.randomUUID() });
    // dot-stuffing: lines beginning with "." must be doubled
    const body = message.replace(/^\./gm, '..');
    await send(body + '.');
    await expect(250);
    await cmd('QUIT', 221).catch(() => {});
  } finally {
    try { await writer.close(); } catch { /* ignore */ }
  }
}
