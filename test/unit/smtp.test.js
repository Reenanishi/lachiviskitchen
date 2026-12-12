import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sendViaSmtp, buildMessage } from '../../src/server/mail/smtp.js';

function fakeServer(script) {
  const received = [];
  const enc = new TextEncoder();
  const dec = new TextDecoder();
  let push;
  const readable = new ReadableStream({ start(c) { push = (s) => c.enqueue(enc.encode(s)); } });
  let inData = false;
  let buf = '';
  const writable = new WritableStream({
    write(chunk) {
      buf += dec.decode(chunk);
      let i;
      while (inData ? (i = buf.indexOf('\r\n.\r\n')) >= 0 : (i = buf.indexOf('\r\n')) >= 0) {
        if (inData) { received.push(['BODY', buf.slice(0, i)]); buf = buf.slice(i + 5); inData = false; push('250 queued\r\n'); continue; }
        const line = buf.slice(0, i); buf = buf.slice(i + 2);
        received.push(line);
        const reply = script(line);
        if (line === 'DATA') inData = true;
        push(reply);
      }
    },
  });
  push('220 smtp.test ready\r\n');
  return { socket: { readable, writable }, received };
}

const happy = (line) => {
  if (line.startsWith('EHLO')) return '250-smtp.test\r\n250-AUTH PLAIN\r\n250 8BITMIME\r\n';
  if (line.startsWith('AUTH PLAIN')) return '235 ok\r\n';
  if (line.startsWith('MAIL FROM') || line.startsWith('RCPT TO')) return '250 ok\r\n';
  if (line === 'DATA') return '354 go\r\n';
  if (line === 'QUIT') return '221 bye\r\n';
  return '500 what\r\n';
};

const msg = { user: 'me@gmail.com', pass: 'app pass', from: 'me@gmail.com', fromName: 'Kitchen é', to: 'you@example.com', subject: 'Héllo\r\nBcc: evil@x.com', text: 'Line1\n.dot line\nünïcode' };

test('SMTP happy path with auth, dot-stuffing and header-injection protection', async () => {
  const { socket, received } = fakeServer(happy);
  await sendViaSmtp(socket, msg);
  assert.equal(received[0].startsWith('EHLO'), true);
  assert.equal(received[1], 'AUTH PLAIN ' + btoa('\0me@gmail.com\0app pass'));
  assert.ok(received.includes('MAIL FROM:<me@gmail.com>'));
  assert.ok(received.includes('RCPT TO:<you@example.com>'));
  const body = received.find((r) => Array.isArray(r))[1];
  assert.ok(!/^Bcc:/m.test(body), 'subject must not inject headers');
  assert.match(body, /^Subject: =\?UTF-8\?B\?/m);
});

test('SMTP auth failure surfaces', async () => {
  const { socket } = fakeServer((l) => (l.startsWith('AUTH') ? '535 bad credentials\r\n' : happy(l)));
  await assert.rejects(sendViaSmtp(socket, msg), /535/);
});

test('message body is base64 utf-8 and dot-safe', () => {
  const m = buildMessage({ from: 'a@b.co', fromName: 'N', to: 'c@d.co', subject: 'S', text: '.\nhi', messageId: 'id' });
  const [, b64] = m.split('\r\n\r\n');
  assert.equal(Buffer.from(b64.replace(/\r\n/g, ''), 'base64').toString(), '.\nhi');
});
