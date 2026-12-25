// A small WebSocket server for browser tests, on the http server a test serves the page from (no package needed).
//   sockets(srv, /^\/room\//, (ws) => { ws.url(); ws.onMessage((text) => {}); ws.onClose(() => {}); ws.send(text); ws.close(); });
// The same calls as Playwright's routeWebSocket, but a socket of the browser's own: what comes in waits its turn in the page
// as a player's does (routeWebSocket hands it over as a script to run), and it can go quiet without closing.
// Texts only, 127.0.0.1 only; an address that doesn't fit the pattern is refused (404).
'use strict';
const crypto = require('node:crypto');

function frame(op, body) {
  const n = body.length, head = Buffer.alloc(n < 126 ? 2 : n < 65536 ? 4 : 10);
  head[0] = 0x80 | op;
  if (n < 126) head[1] = n; else if (n < 65536) { head[1] = 126; head.writeUInt16BE(n, 2); } else { head[1] = 127; head.writeBigUInt64BE(BigInt(n), 2); }
  return Buffer.concat([head, body]);
}

function sockets(srv, pattern, open) {
  srv.on('upgrade', (q, s) => {
    s.on('error', () => { /* (close follows) */ });
    if (!pattern.test(q.url)) { s.end('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n'); return; }
    const key = crypto.createHash('sha1').update(q.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
    s.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${key}\r\n\r\n`);
    let buf = Buffer.alloc(0), parts = [], heard = () => {}, gone = () => {}, over = false;
    const end = () => { if (over) return; over = true; gone(); };
    s.on('data', (d) => {
      buf = Buffer.concat([buf, d]);
      while (buf.length >= 6) {
        let n = buf[1] & 127, at = 2;
        if (n === 126) { if (buf.length < 8) return; n = buf.readUInt16BE(2); at = 4; } else if (n === 127) { if (buf.length < 14) return; n = Number(buf.readBigUInt64BE(2)); at = 10; }
        if (buf.length < at + 4 + n) return;
        const op = buf[0] & 15, last = buf[0] & 128, mask = buf.subarray(at, at + 4), body = Buffer.from(buf.subarray(at + 4, at + 4 + n));
        for (let k = 0; k < n; k++) body[k] ^= mask[k & 3]; // (a page always masks what it sends)
        buf = buf.subarray(at + 4 + n);
        if (op === 8) { if (!s.destroyed) s.end(frame(8, body)); end(); return; }
        if (op === 9) { s.write(frame(10, body)); continue; }
        if (op > 2) continue;
        parts.push(body);
        if (last) { const text = Buffer.concat(parts).toString(); parts = []; heard(text); }
      }
    });
    s.on('close', end);
    open({
      url: () => 'ws://' + q.headers.host + q.url,
      onMessage: (f) => { heard = f; }, onClose: (f) => { gone = f; },
      send: (t) => { if (!over && !s.destroyed) s.write(frame(1, Buffer.from(t))); },
      close: ({ code = 1000 } = {}) => { if (s.destroyed) return; const b = Buffer.alloc(2); b.writeUInt16BE(code); s.end(frame(8, b)); end(); },
    });
  });
}
module.exports = { sockets };
