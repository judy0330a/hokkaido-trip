// Mock of the Firebase Realtime Database REST + streaming API, for local two-phone tests.
// NOT the real Firebase. Implements: GET / PUT / PATCH (multi-path) / DELETE on <path>.json,
// ETag (X-Firebase-ETag + if-match → 412), server timestamp {".sv":"timestamp"},
// EventSource streaming (put / patch / keep-alive), and serves the site itself on the same origin.
'use strict';
const https = require('https');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const SITE = process.env.SITE_DIR ? path.resolve(process.env.SITE_DIR) : path.resolve(__dirname, '../..');

function cert() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fbmock-'));
  const key = path.join(dir, 'k.pem'), crt = path.join(dir, 'c.pem');
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', key, '-out', crt,
    '-days', '2', '-subj', '/CN=localhost'], { stdio: 'ignore' });
  return { key: fs.readFileSync(key), cert: fs.readFileSync(crt) };
}

const seg = p => p.split('/').filter(Boolean);
const clone = v => v === undefined ? null : JSON.parse(JSON.stringify(v));
function prune(o) {
  if (!o || typeof o !== 'object') return o;
  for (const k of Object.keys(o)) {
    o[k] = prune(o[k]);
    if (o[k] === null || o[k] === undefined || (typeof o[k] === 'object' && !Object.keys(o[k]).length)) delete o[k];
  }
  return o;
}
function sv(v, now) { // resolve {".sv":"timestamp"}
  if (v && typeof v === 'object') {
    if (v['.sv'] === 'timestamp') return now;
    for (const k of Object.keys(v)) v[k] = sv(v[k], now);
  }
  return v;
}

function createServer() {
  const S = { root: {}, log: [], streams: new Set(), now: () => Date.now() };
  const get = p => { let o = S.root; for (const k of seg(p)) { if (!o || typeof o !== 'object' || !(k in o)) return null; o = o[k]; } return clone(o); };
  const setRaw = (p, v) => {
    const s = seg(p);
    if (!s.length) { S.root = (v && typeof v === 'object') ? v : {}; prune(S.root); return; }
    let o = S.root;
    for (let i = 0; i < s.length - 1; i++) { if (!o[s[i]] || typeof o[s[i]] !== 'object') o[s[i]] = {}; o = o[s[i]]; }
    if (v === null) delete o[s[s.length - 1]]; else o[s[s.length - 1]] = v;
    prune(S.root);
  };
  const etag = p => crypto.createHash('sha1').update(JSON.stringify(get(p))).digest('hex');
  // notify every stream whose listened path is an ancestor of (or equal to) the written path
  function notify(writePath, kind, payload) {
    const w = '/' + seg(writePath).join('/');
    for (const st of S.streams) {
      const L = '/' + seg(st.path).join('/');
      if (w === L || w.startsWith(L === '/' ? '/' : L + '/')) {
        const rel = '/' + seg(w).slice(seg(L).length).join('/');
        st.res.write(`event: ${kind}\ndata: ${JSON.stringify({ path: rel, data: payload })}\n\n`);
      } else if (L.startsWith(w + '/') || w === '/') { // write above the listener: resend its subtree
        st.res.write(`event: put\ndata: ${JSON.stringify({ path: '/', data: get(L) })}\n\n`);
      }
    }
  }
  S.get = get;
  S.set = (p, v) => { setRaw(p, clone(v)); notify(p, 'put', get(p)); };
  S.reset = () => { S.root = {}; S.log = []; S.loseReply = null; };
  S.dropStreams = (tag) => { for (const st of [...S.streams]) if (!tag || st.tag === tag) { st.res.destroy(); S.streams.delete(st); } };

  const handler = (req, res) => {
    const u = new URL(req.url, 'https://x');
    const tag = req.headers['x-test-phone'] || '?';
    if (!u.pathname.endsWith('.json') || u.pathname.startsWith('/img/')) { // serve the site (img/*.json are site files, not database paths)
      let f = u.pathname === '/' ? '/index.html' : u.pathname;
      f = path.join(SITE, path.normalize(f).replace(/^(\.\.[/\\])+/, ''));
      if (!f.startsWith(SITE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
      const type = f.endsWith('.html') ? 'text/html; charset=utf-8' : f.endsWith('.js') ? 'text/javascript' : f.endsWith('.png') ? 'image/png' : f.endsWith('.webp') ? 'image/webp' : f.endsWith('.json') ? 'application/json' : f.endsWith('.css') ? 'text/css' : f.endsWith('.svg') ? 'image/svg+xml' : f.endsWith('.webmanifest') ? 'application/manifest+json' : 'application/octet-stream';
      res.writeHead(200, { 'content-type': type }); return fs.createReadStream(f).pipe(res);
    }
    const p = decodeURIComponent(u.pathname.replace(/\.json$/, ''));
    if ((req.headers.accept || '').includes('text/event-stream')) {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' });
      const st = { path: p, res, tag };
      S.streams.add(st);
      res.write(`event: put\ndata: ${JSON.stringify({ path: '/', data: get(p) })}\n\n`);
      const ka = setInterval(() => res.write('event: keep-alive\ndata: null\n\n'), 15000);
      req.on('close', () => { clearInterval(ka); S.streams.delete(st); });
      return;
    }
    let body = '';
    req.on('data', c => body += c);
    req.on('end', () => {
      const now = S.now();
      const wantEtag = req.headers['x-firebase-etag'] === 'true';
      const ifm = req.headers['if-match'];
      if (ifm && ifm !== etag(p)) {
        S.log.push({ t: now, phone: tag, m: req.method, p, status: 412 });
        res.writeHead(412, { 'content-type': 'application/json', etag: etag(p) });
        return res.end(JSON.stringify(get(p)));
      }
      const send = (code, v) => { const h = { 'content-type': 'application/json' }; if (wantEtag || ifm) h.etag = etag(p); res.writeHead(code, h); res.end(JSON.stringify(v)); };
      try {
        if (req.method === 'GET') return send(200, get(p));
        if (req.method === 'PUT') {
          const v = sv(JSON.parse(body || 'null'), now);
          setRaw(p, v); S.log.push({ t: now, phone: tag, m: 'PUT', p, ...(process.env.SIM_BODY ? { body: v } : {}) });
          notify(p, 'put', get(p));
          if (S.loseReply && S.loseReply(req, p, get(p))) { S.log.push({ t: now, phone: tag, m: 'LOST-REPLY', p }); return res.destroy(); } // the write landed but the phone never hears back
          return send(200, get(p));
        }
        if (req.method === 'PATCH') {
          const v = sv(JSON.parse(body || '{}'), now);
          for (const k of Object.keys(v)) setRaw(p + '/' + k, v[k]);
          S.log.push({ t: now, phone: tag, m: 'PATCH', p, keys: Object.keys(v) });
          const out = {}; for (const k of Object.keys(v)) out[k] = get(p + '/' + k);
          notify(p, 'patch', out); return send(200, v);
        }
        if (req.method === 'DELETE') {
          setRaw(p, null); S.log.push({ t: now, phone: tag, m: 'DELETE', p });
          notify(p, 'put', null); return send(200, null);
        }
        res.writeHead(405); res.end();
      } catch (e) { res.writeHead(400); res.end(JSON.stringify({ error: String(e) })); }
    });
  };
  const srv = https.createServer(cert(), handler);
  S.listen = () => new Promise(r => srv.listen(0, '127.0.0.1', () => { S.origin = 'https://localhost:' + srv.address().port; r(S); }));
  S.close = () => new Promise(r => { S.dropStreams(); srv.close(() => r()); });
  return S;
}
module.exports = { createServer };
