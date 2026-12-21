// Server E-Katalog KWT Sejahtera - tanpa dependensi (Node.js >= 18)
// Satu server melayani Web Desktop, Web Mobile & APK, semua tersinkron lewat API + SSE.
const http = require('http');
const tls = require('tls');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');

const PORT = process.env.PORT || 3000;
const DB_FILE = process.env.DB_FILE || path.join(__dirname, 'data', 'db.json');
const PUBLIC = path.join(__dirname, 'public');
const KWT_COORD = { lat: -5.111977, lng: 105.345115, label: 'Sekretariat KWT Sejahtera, Dusun Cepaka' };
function getEnv(key) {
  if (process.env[key]) return String(process.env[key]).trim();
  try {
    const raw = fs.readFileSync(path.join(__dirname, '.env'), 'utf8');
    const re = new RegExp('^\\s*' + key + '\\s*=\\s*([^\\r\\n#]+)', 'm');
    const m = raw.match(re);
    return m ? m[1].replace(/^["']|["']$/g, '').trim() : '';
  } catch { return ''; }
}
function sendSmtpEmail(to, subject, text) {
  const host = getEnv('SMTP_HOST') || 'smtp.gmail.com';
  const port = +(getEnv('SMTP_PORT') || 465);
  const user = getEnv('SMTP_USER');
  const pass = getEnv('SMTP_PASS');
  if (!user || !pass) return Promise.resolve(false);
  return new Promise((resolve, reject) => {
    const sock = tls.connect({ host, port, servername: host });
    const cmds = [
      `EHLO kwt.local`,
      `AUTH LOGIN`,
      Buffer.from(user).toString('base64'),
      Buffer.from(pass).toString('base64'),
      `MAIL FROM:<${user}>`,
      `RCPT TO:<${to}>`,
      `DATA`,
      `From: "KWT Sejahtera Dusun Cepaka" <${user}>\r\nTo: <${to}>\r\nSubject: ${subject}\r\nContent-Type: text/plain; charset=utf-8\r\n\r\n${text}\r\n.`,
      `QUIT`
    ];
    let step = 0, buf = '';
    sock.setTimeout(10000, () => { sock.destroy(); reject(new Error('SMTP timeout')); });
    sock.on('error', reject);
    sock.on('data', chunk => {
      buf += chunk.toString();
      if (!/(^|\r\n)\d{3} .*\r\n$/.test(buf)) return;
      const code = parseInt(buf.slice(-buf.length).match(/(\d{3}) [^\r\n]*\r\n$/)?.[1] || '0', 10);
      buf = '';
      if (code >= 400) { sock.destroy(); return reject(new Error('SMTP error ' + code)); }
      if (step < cmds.length) sock.write(cmds[step++] + '\r\n');
      else { sock.end(); resolve(true); }
    });
  });
}

// ---------------- DATABASE (JSON file) ----------------
function hash(pw, salt = crypto.randomBytes(8).toString('hex')) {
  return salt + ':' + crypto.scryptSync(pw, salt, 32).toString('hex');
}
function verify(pw, stored) {
  const [salt] = stored.split(':');
  return hash(pw, salt) === stored;
}
let db;
function seed() {
  return {
    seq: { user: 1, order: 1, msg: 1, cash: 1, prod: 1 },
    users: [{
      id: 'ADM-001',
      role: 'admin',
      username: 'kwtsejahtera01',
      name: 'Admin KWT Sejahtera',
      password: hash('kwtdusuncempaka'),
      phone: '',
      email: 'kwtsejahtera01@gmail.com',
      address: 'Dusun Cepaka',
      lat: KWT_COORD.lat,
      lng: KWT_COORD.lng,
      avatar: ''
    }],
    products: [],
    orders: [], messages: [], cashflow: [], sessions: {},
    settings: { qrisImage: '', qrisName: 'KWT Sejahtera Cepaka' }
  };
}
let pgPool = null;
let saveTimer = null;
let saveQueue = Promise.resolve();

async function initStorage() {
  const dbUrl = getEnv('DATABASE_URL');
  if (dbUrl) {
    const { Pool } = require('pg');
    const isLocal = /localhost|127\.0\.0\.1/.test(dbUrl);
    pgPool = new Pool({ connectionString: dbUrl, ssl: isLocal ? false : { rejectUnauthorized: false } });
    await pgPool.query('CREATE TABLE IF NOT EXISTS kwt_store (id TEXT PRIMARY KEY, data JSONB NOT NULL, updated_at TIMESTAMPTZ DEFAULT NOW())');
    const r = await pgPool.query("SELECT data FROM kwt_store WHERE id = 'main'");
    if (r.rows.length) {
      db = r.rows[0].data;
    } else {
      db = seed();
      await persistNow();
    }
    console.log('  Storage : PostgreSQL Cloud (permanen)');
  } else {
    try { db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); } catch { db = seed(); await persistNow(); }
    console.log('  Storage : File lokal (' + DB_FILE + ')');
  }
  if (!db.settings) db.settings = { qrisImage: '', qrisName: 'KWT Sejahtera Cepaka' };
}

async function persistNow() {
  if (!db) return;
  if (pgPool) {
    const snap = JSON.stringify(db);
    saveQueue = saveQueue.then(() =>
      pgPool.query("INSERT INTO kwt_store (id, data, updated_at) VALUES ('main', $1::jsonb, NOW()) ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()", [snap])
    ).catch(e => console.error('[PG SAVE]', e.message));
    return saveQueue;
  }
  fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
  fs.writeFileSync(DB_FILE, JSON.stringify(db));
}

function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { persistNow(); }, 150);
}

// ---------------- REALTIME (SSE) ----------------
const clients = new Set(); // { res, userId, role }
function emit(event, data, { toUser, toAdmins } = {}) {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data || {})}\n\n`;
  for (const c of [...clients]) {
    if (!((toUser && c.userId === toUser) || (toAdmins && c.role === 'admin') || (!toUser && !toAdmins))) continue;
    try {
      if (c.res.writableEnded || c.res.destroyed) { clients.delete(c); continue; }
      c.res.write(payload);
    } catch {
      clients.delete(c);
    }
  }
}
const calls = {}; // customerId -> { from:'admin'|'customer', status:'ringing'|'active', startedAt }

// ---------------- HELPERS ----------------
const otps = {}; // email -> { code, exp, tries, last }
const resetOtps = {}; // email -> { code, exp, tries, last }
const csvCell = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.json': 'application/json', '.ico': 'image/x-icon' };

function send(res, code, obj) {
  const raw = Buffer.from(JSON.stringify(obj));
  const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*' };
  const ae = res._req && res._req.headers ? String(res._req.headers['accept-encoding'] || '') : '';
  if (raw.length > 1024 && ae.includes('gzip')) {
    const gz = zlib.gzipSync(raw);
    headers['Content-Encoding'] = 'gzip';
    headers['Vary'] = 'Accept-Encoding';
    res.writeHead(code, headers);
    return res.end(gz);
  }
  res.writeHead(code, headers);
  res.end(raw);
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let s = '';
    req.on('data', d => { s += d; if (s.length > 12e6) { reject(new Error('Terlalu besar')); req.destroy(); } });
    req.on('end', () => {
      if (!s) return resolve({});
      const ct = String(req.headers['content-type'] || '');
      if (ct.includes('application/x-www-form-urlencoded')) {
        return resolve(Object.fromEntries(new URLSearchParams(s)));
      }
      try { resolve(JSON.parse(s)); } catch { reject(new Error('JSON tidak valid')); }
    });
  });
}
const pub = u => u && ({ id: u.id, role: u.role, username: u.username, name: u.name, phone: u.phone, email: u.email, address: u.address, lat: u.lat, lng: u.lng, avatar: u.avatar });
const rating = p => ({ avg: p.reviews.length ? +(p.reviews.reduce((a, r) => a + r.stars, 0) / p.reviews.length).toFixed(1) : 0, count: p.reviews.length });
const prodOut = p => ({ ...p, rating: rating(p) });
function haversine(a, b, c, d) {
  const R = 6371, t = x => x * Math.PI / 180;
  const dLat = t(c - a), dLng = t(d - b);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(t(a)) * Math.cos(t(c)) * Math.sin(dLng / 2) ** 2;
  return +(2 * R * Math.asin(Math.sqrt(h))).toFixed(1);
}
function extractCoords(raw) {
  let s = String(raw || '');
  try { s = decodeURIComponent(s); } catch {}
  const patterns = [
    /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/,
    /[?&](?:q|ll|destination)=(-?\d+\.\d+)[,\s+]+(-?\d+\.\d+)/i,
    /\/(?:search|place)\/(-?\d+\.\d+)[,\s+]+(-?\d+\.\d+)/i,
    /@(-?\d+\.\d+)[,\s+]+(-?\d+\.\d+)/,
    /(-?\d+\.\d+)\s*,\s*\+?(-?\d+\.\d+)/
  ];
  for (const re of patterns) {
    const m = s.match(re);
    if (m) {
      const lat = +m[1], lng = +m[2];
      if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) return { lat: +lat.toFixed(6), lng: +lng.toFixed(6) };
    }
  }
  return null;
}
async function resolveGoogleMapInput(input) {
  const direct = extractCoords(input);
  if (direct) return direct;
  const um = String(input || '').match(/https?:\/\/[^\s]+/i);
  if (!um) return null;
  let cur = um[0];
  const ALLOWED = new Set(['maps.app.goo.gl', 'goo.gl', 'maps.google.com', 'www.google.com', 'google.com', 'm.google.com']);
  for (let hop = 0; hop < 6; hop++) {
    let parsed;
    try { parsed = new URL(cur); } catch { return null; }
    if (!['https:', 'http:'].includes(parsed.protocol) || !ALLOWED.has(parsed.hostname.toLowerCase())) return null;
    const ac = new AbortController();
    const tm = setTimeout(() => ac.abort(), 5000);
    let r;
    try {
      r = await fetch(cur, { method: 'GET', redirect: 'manual', headers: { 'User-Agent': 'Mozilla/5.0' }, signal: ac.signal });
    } catch { return null; } finally { clearTimeout(tm); }
    const loc = r.headers.get('location');
    if (loc) {
      const next = new URL(loc, cur).toString();
      const found = extractCoords(next);
      if (found) return found;
      cur = next;
      continue;
    }
    const text = await r.text().catch(() => '');
    return extractCoords(cur) || extractCoords(text);
  }
  return null;
}
async function routeDistance(lat, lng) {
  const straight = haversine(KWT_COORD.lat, KWT_COORD.lng, lat, lng);
  if (straight < 0.05) return { km: 0, source: 'jalan' };
  const ac = new AbortController();
  const tm = setTimeout(() => ac.abort(), 3500);
  try {
    const u = `https://router.project-osrm.org/route/v1/driving/${KWT_COORD.lng},${KWT_COORD.lat};${lng},${lat}?overview=false`;
    const r = await fetch(u, { signal: ac.signal });
    const j = await r.json().catch(() => null);
    const distM = j?.routes?.[0]?.distance;
    if (typeof distM === 'number' && distM >= 0) {
      return { km: +(distM / 1000).toFixed(1), source: 'jalan' };
    }
  } catch {} finally { clearTimeout(tm); }
  return { km: straight, source: 'garis_lurus' };
}
function deliveryFee(type, km) {
  if (type === 'ambil') return 0;
  if (km <= 1) return 2000;
  if (km <= 3) return 5000;
  if (km <= 5) return 8000;
  return 8000 + Math.ceil(km - 5) * 2000;
}
function newSession(user) {
  const token = crypto.randomBytes(24).toString('hex');
  db.sessions[token] = user.id; save();
  return token;
}
function createCustomer({ username, name, phone, email, password, googleId, avatar }) {
  const id = 'USR-' + String(db.seq.user++).padStart(3, '0');
  let un = String(username || 'user').toLowerCase().replace(/[^a-z0-9._]/g, '') || 'user';
  while (db.users.some(x => x.username.toLowerCase() === un)) un = un + db.seq.user;
  const u = { id, role: 'customer', username: un, name, phone: phone || '', email: email || '', password: hash(password || crypto.randomBytes(8).toString('hex')), address: '', lat: null, lng: null, avatar: avatar || '', googleId };
  db.users.push(u); save();
  return u;
}
function addMessage(m) {
  const msg = { id: db.seq.msg++, ts: Date.now(), readByAdmin: false, readByCustomer: false, ...m };
  db.messages.push(msg); save();
  const preview = m.text ? String(m.text).slice(0, 80) : (m.media ? 'Mengirim lampiran foto' : (m.productRef ? 'Konfirmasi barang' : ''));
  emit('chat', { customerId: m.customerId, from: m.from, type: m.type, preview }, { toUser: m.customerId, toAdmins: true });
  return msg;
}

// ---------------- API ----------------
async function api(req, res, url) {
  const route = req.method + ' ' + url.pathname;
  const body = req.method === 'POST' || req.method === 'PUT' || req.method === 'DELETE' ? await readBody(req).catch(e => ({ __err: e.message })) : {};
  if (body.__err) return send(res, 400, { error: body.__err });

  const token = (req.headers.authorization || '').replace('Bearer ', '') || url.searchParams.get('token');
  const me = db.users.find(u => u.id === db.sessions[token]);
  const needAuth = () => { if (!me) { send(res, 401, { error: 'Silakan login' }); return false; } return true; };
  const needAdmin = () => { if (!needAuth()) return false; if (me.role !== 'admin') { send(res, 403, { error: 'Khusus admin' }); return false; } return true; };

  // ---- AUTH ----
  if (route === 'POST /api/login') {
    const u = db.users.find(x => x.username.toLowerCase() === String(body.username || '').toLowerCase() || (x.email && x.email.toLowerCase() === String(body.username || '').toLowerCase()));
    if (!u || !verify(String(body.password || ''), u.password)) return send(res, 401, { error: 'Username atau password salah' });
    return send(res, 200, { token: newSession(u), user: pub(u) });
  }
  if (route === 'POST /api/otp/send') {
    const email = String(body.email || '').trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(email)) return send(res, 400, { error: 'Format email tidak valid' });
    if (db.users.some(u => u.email && u.email.toLowerCase() === email)) return send(res, 400, { error: 'Email sudah terdaftar' });
    const o = otps[email];
    if (o && Date.now() - o.last < 60000) return send(res, 429, { error: 'Tunggu 60 detik sebelum kirim ulang' });
    const code = String(crypto.randomInt(100000, 999999));
    otps[email] = { code, exp: Date.now() + 5 * 60000, tries: 3, last: Date.now(), verified: false };
    try {
      const sent = await sendSmtpEmail(email, 'Kode Verifikasi OTP — KWT Sejahtera', `Halo,\n\nKode OTP pendaftaran akun E-Katalog KWT Sejahtera Dusun Cepaka Anda adalah: ${code}\n\nKode berlaku selama 5 menit. Jangan bagikan kode ini kepada siapa pun.`);
      if (sent) return send(res, 200, { ok: true, delivery: 'email' });
    } catch (e) {
      console.error('[SMTP OTP]', e.message);
    }
    return send(res, 200, { ok: true, delivery: 'instant', code });
  }
  if (route === 'POST /api/otp/verify') {
    const email = String(body.email || '').trim().toLowerCase();
    const o = otps[email];
    if (!o || Date.now() > o.exp) return send(res, 400, { error: 'Kode kedaluwarsa, kirim ulang' });
    if (o.tries <= 0) return send(res, 400, { error: 'Percobaan habis, kirim ulang kode' });
    if (o.code !== String(body.code)) { o.tries--; return send(res, 400, { error: `Kode salah. Sisa percobaan ${o.tries}` }); }
    o.verified = true; return send(res, 200, { ok: true });
  }
  if (route === 'POST /api/signup') {
    const { username, name, phone, email, password } = body;
    if (!username || !name || !phone || !email || !password) return send(res, 400, { error: 'Lengkapi semua data' });
    if (String(password).length < 6) return send(res, 400, { error: 'Password minimal 6 karakter' });
    if (!otps[String(email).toLowerCase()]?.verified) return send(res, 400, { error: 'Verifikasi email dengan OTP terlebih dahulu' });
    if (db.users.some(u => u.username.toLowerCase() === String(username).toLowerCase())) return send(res, 400, { error: 'Username sudah dipakai' });
    const u = createCustomer({ username, name, phone, email: String(email).toLowerCase(), password });
    delete otps[String(email).toLowerCase()];
    return send(res, 200, { token: newSession(u), user: pub(u) });
  }
  if (route === 'GET /api/google/start') {
    const clientId = getEnv('GOOGLE_CLIENT_ID');
    const source = url.searchParams.get('source') === 'apk' ? 'apk' : 'web';
    const proto = String(req.headers['x-forwarded-proto'] || 'http').split(',')[0].trim();
    const origin = `${proto}://${req.headers.host}`;
    if (!clientId) {
      res.writeHead(302, { Location: source === 'apk' ? 'kwtsejahtera://auth?error=GOOGLE_CLIENT_ID_belum_diatur' : '/#auth_err=GOOGLE_CLIENT_ID_belum_diatur' });
      return res.end();
    }
    const nonce = crypto.randomBytes(12).toString('hex');
    const state = `${source}:${crypto.randomBytes(8).toString('hex')}`;
    const q = new URLSearchParams({
      client_id: clientId,
      redirect_uri: `${origin}/api/google/callback`,
      response_type: 'id_token',
      response_mode: 'form_post',
      scope: 'openid email profile',
      nonce,
      state,
      prompt: 'select_account'
    });
    res.writeHead(302, { Location: `https://accounts.google.com/o/oauth2/v2/auth?${q.toString()}` });
    return res.end();
  }
  if (route === 'POST /api/google/callback' || route === 'GET /api/google/callback') {
    const state = String(body.state || url.searchParams.get('state') || 'web:');
    const isApk = state.startsWith('apk:');
    const finishErr = msg => {
      const enc = encodeURIComponent(msg);
      if (isApk) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body style="font:15px system-ui;text-align:center;padding:40px 20px"><h3>Login Google Dibatalkan</h3><p>${msg}</p><a href="intent://auth?error=${enc}#Intent;scheme=kwtsejahtera;package=id.kwt.sejahtera;end" style="display:inline-block;padding:12px 20px;background:#059669;color:#fff;border-radius:12px;text-decoration:none;font-weight:700">Kembali ke Aplikasi KWT</a><script>location.href="kwtsejahtera://auth?error=${enc}";</script></body>`);
      }
      res.writeHead(302, { Location: `/#auth_err=${enc}` });
      return res.end();
    };
    const idToken = body.id_token || url.searchParams.get('id_token');
    if (body.error || url.searchParams.get('error') || !idToken) return finishErr('Login Google dibatalkan atau gagal');
    const clientId = getEnv('GOOGLE_CLIENT_ID');
    let info;
    try {
      const tRes = await fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(idToken));
      info = await tRes.json();
      if (!tRes.ok || info.aud !== clientId || !info.email) return finishErr('Token Google tidak valid');
    } catch {
      return finishErr('Gagal verifikasi ke server Google');
    }
    const email = String(info.email).toLowerCase();
    let u = db.users.find(x => x.email && x.email.toLowerCase() === email);
    if (!u) {
      u = createCustomer({ username: email.split('@')[0], name: info.name || email.split('@')[0], email, googleId: info.sub || email, avatar: info.picture || '' });
    } else {
      if (!u.avatar && info.picture) { u.avatar = info.picture; save(); }
      if (!u.googleId) { u.googleId = info.sub || email; save(); }
    }
    const sessToken = newSession(u);
    if (isApk) {
      const deep = `kwtsejahtera://auth?token=${encodeURIComponent(sessToken)}`;
      const intentUri = `intent://auth?token=${encodeURIComponent(sessToken)}#Intent;scheme=kwtsejahtera;package=id.kwt.sejahtera;end`;
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(`<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Masuk Berhasil — KWT Sejahtera</title></head><body style="font:15px system-ui;text-align:center;padding:48px 20px;background:#fff;color:#0f172a"><img src="/img/logo-kwt.png" style="width:72px;height:72px;border-radius:50%"><h2 style="margin:14px 0 6px;color:#047857">Login Google Berhasil!</h2><p style="color:#64748b">Mengembalikan Anda ke aplikasi KWT Sejahtera...</p><a id="go" href="${intentUri}" style="display:inline-block;margin-top:16px;padding:13px 22px;background:#059669;color:#fff;border-radius:12px;text-decoration:none;font-weight:700">Buka Aplikasi KWT Sejahtera</a><script>setTimeout(()=>{location.href=${JSON.stringify(deep)};},150);setTimeout(()=>{location.href=${JSON.stringify(intentUri)};},900);</script></body></html>`);
    }
    res.writeHead(302, { Location: `/#auth=${encodeURIComponent(sessToken)}` });
    return res.end();
  }
  if (route === 'POST /api/google') {
    const clientId = getEnv('GOOGLE_CLIENT_ID');
    if (!clientId) return send(res, 503, { error: 'GOOGLE_CLIENT_ID belum diatur di file .env server' });
    let info;
    try {
      if (body.accessToken) {
        const tRes = await fetch('https://oauth2.googleapis.com/tokeninfo?access_token=' + encodeURIComponent(body.accessToken));
        const tData = await tRes.json();
        if (!tRes.ok || (tData.aud !== clientId && tData.azp !== clientId)) return send(res, 401, { error: 'Token Google tidak valid' });
        const uRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: 'Bearer ' + body.accessToken } });
        info = await uRes.json();
        if (!uRes.ok || !info.email) return send(res, 401, { error: 'Gagal mengambil profil Google' });
      } else if (body.credential) {
        const tRes = await fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(body.credential));
        info = await tRes.json();
        if (!tRes.ok || info.aud !== clientId || !info.email) return send(res, 401, { error: 'ID Token Google tidak valid' });
      } else {
        return send(res, 400, { error: 'Token Google wajib dikirim' });
      }
    } catch {
      return send(res, 502, { error: 'Tidak dapat menghubungi server Google. Cek koneksi internet.' });
    }
    const email = String(info.email).toLowerCase();
    let u = db.users.find(x => x.email && x.email.toLowerCase() === email);
    if (!u) {
      u = createCustomer({ username: email.split('@')[0], name: info.name || email.split('@')[0], email, googleId: info.sub || email, avatar: info.picture || '' });
    } else {
      if (!u.avatar && info.picture) { u.avatar = info.picture; save(); }
      if (!u.googleId) { u.googleId = info.sub || email; save(); }
    }
    return send(res, 200, { token: newSession(u), user: pub(u) });
  }
  if (route === 'POST /api/logout') { delete db.sessions[token]; save(); return send(res, 200, { ok: true }); }
  if (route === 'POST /api/reset/send') {
    const email = String(body.email || '').trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(email)) return send(res, 400, { error: 'Format email tidak valid' });
    const u = db.users.find(x => x.email && x.email.toLowerCase() === email);
    if (!u) return send(res, 404, { error: 'Email tidak terdaftar' });
    const o = resetOtps[email];
    if (o && Date.now() - o.last < 60000) return send(res, 429, { error: 'Tunggu 60 detik sebelum kirim ulang' });
    const code = String(crypto.randomInt(100000, 999999));
    resetOtps[email] = { code, exp: Date.now() + 5 * 60000, tries: 3, last: Date.now() };
    try {
      const sent = await sendSmtpEmail(email, 'Reset Kata Sandi — KWT Sejahtera', `Halo ${u.name},\n\nKode OTP untuk mengatur ulang kata sandi akun E-Katalog KWT Sejahtera Anda adalah: ${code}\n\nKode berlaku selama 5 menit. Abaikan email ini jika Anda tidak merasa meminta reset sandi.`);
      if (sent) return send(res, 200, { ok: true, delivery: 'email' });
    } catch (e) {
      console.error('[SMTP RESET]', e.message);
    }
    return send(res, 200, { ok: true, delivery: 'instant', code });
  }
  if (route === 'POST /api/reset/confirm') {
    const email = String(body.email || '').trim().toLowerCase();
    const pw = String(body.password || '');
    if (pw.length < 6) return send(res, 400, { error: 'Password baru minimal 6 karakter' });
    const o = resetOtps[email];
    if (!o || Date.now() > o.exp) return send(res, 400, { error: 'Kode OTP kedaluwarsa, kirim ulang' });
    if (o.tries <= 0) return send(res, 400, { error: 'Percobaan habis, kirim ulang kode' });
    if (o.code !== String(body.code || '').trim()) { o.tries--; return send(res, 400, { error: `Kode OTP salah. Sisa percobaan ${o.tries}` }); }
    const u = db.users.find(x => x.email && x.email.toLowerCase() === email);
    if (!u) return send(res, 404, { error: 'Akun tidak ditemukan' });
    u.password = hash(pw);
    delete resetOtps[email];
    for (const [tk, uid] of Object.entries(db.sessions)) if (uid === u.id) delete db.sessions[tk];
    save();
    return send(res, 200, { ok: true });
  }
  if (route === 'GET /api/me') { if (!needAuth()) return; return send(res, 200, { user: pub(me) }); }
  if (route === 'PUT /api/me') {
    if (!needAuth()) return;
    if (body.username && db.users.some(u => u.id !== me.id && u.username.toLowerCase() === body.username.toLowerCase())) return send(res, 400, { error: 'Username sudah dipakai' });
    for (const k of ['username', 'name', 'phone', 'email', 'address', 'lat', 'lng', 'avatar']) if (body[k] !== undefined) me[k] = body[k];
    save();
    if (me.role === 'customer') emit('chat', { customerId: me.id, readReceipt: true }, { toAdmins: true });
    return send(res, 200, { user: pub(me) });
  }
  if (route === 'GET /api/config') {
    const q = db.settings || {};
    const iceServers = [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun2.l.google.com:19302' },
      { urls: 'stun:stun.cloudflare.com:3478' }
    ];
    const turnUrl = getEnv('TURN_URL');
    if (turnUrl) {
      iceServers.push({ urls: turnUrl, username: getEnv('TURN_USER'), credential: getEnv('TURN_PASS') });
    }
    return send(res, 200, {
      kwt: KWT_COORD,
      googleClientId: getEnv('GOOGLE_CLIENT_ID'),
      iceServers,
      qris: { image: q.qrisImage || '', name: q.qrisName || 'KWT Sejahtera Cepaka' }
    });
  }
  if (route === 'POST /api/map/resolve') {
    const pt = await resolveGoogleMapInput(body.input);
    if (!pt) return send(res, 400, { error: 'Link / koordinat Google Maps tidak terbaca. Pastikan link valid.' });
    const dist = await routeDistance(pt.lat, pt.lng);
    return send(res, 200, { ...pt, km: dist.km, source: dist.source, fee: deliveryFee('diantar', dist.km) });
  }
  if (route === 'GET /api/map/distance') {
    const lat = +url.searchParams.get('lat'), lng = +url.searchParams.get('lng');
    if (isNaN(lat) || isNaN(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) return send(res, 400, { error: 'Koordinat tidak valid' });
    const dist = await routeDistance(lat, lng);
    return send(res, 200, { km: dist.km, source: dist.source, fee: deliveryFee('diantar', dist.km) });
  }
  if (route === 'PUT /api/qris') {
    if (!needAdmin()) return;
    const image = body.image === '' ? '' : String(body.image || '');
    if (image && !image.startsWith('data:image/')) return send(res, 400, { error: 'Format gambar QRIS tidak valid' });
    const name = String(body.name || 'KWT Sejahtera Cepaka').trim().slice(0, 60) || 'KWT Sejahtera Cepaka';
    db.settings = { ...(db.settings || {}), qrisImage: image, qrisName: name };
    save();
    const qris = { image: db.settings.qrisImage, name: db.settings.qrisName };
    emit('config', { qris });
    return send(res, 200, { qris });
  }

  // ---- EVENTS (SSE: tamu tetap dapat update produk realtime, data privat hanya untuk user/admin terkait) ----
  if (route === 'GET /api/events') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'X-Accel-Buffering': 'no', 'Access-Control-Allow-Origin': '*' });
    res.write('retry: 2000\n\n');
    const c = { res, userId: me ? me.id : null, role: me ? me.role : 'guest' };
    clients.add(c);
    const ping = setInterval(() => {
      try {
        if (res.writableEnded || res.destroyed) { clearInterval(ping); clients.delete(c); return; }
        res.write(': ping\n\n');
      } catch {
        clearInterval(ping); clients.delete(c);
      }
    }, 25000);
    req.on('close', () => { clearInterval(ping); clients.delete(c); });
    res.on('error', () => { clearInterval(ping); clients.delete(c); });
    return;
  }

  // ---- PRODUK ----
  if (route === 'GET /api/products') return send(res, 200, { products: db.products.map(prodOut) });
  if (route === 'POST /api/products') {
    if (!needAdmin()) return;
    const p = { id: db.seq.prod++, name: body.name, category: body.category || 'Lainnya', price: +body.price || 0, stock: +body.stock || 0, unit: body.unit || 'pcs', desc: body.desc || '', image: body.image || '', reviews: [] };
    if (!p.name) return send(res, 400, { error: 'Nama produk wajib' });
    db.products.push(p); save(); emit('products'); return send(res, 200, { product: prodOut(p) });
  }
  let m;
  if ((m = url.pathname.match(/^\/api\/products\/(\d+)$/))) {
    const p = db.products.find(x => x.id === +m[1]);
    if (!p) return send(res, 404, { error: 'Produk tidak ditemukan' });
    if (req.method === 'PUT') {
      if (!needAdmin()) return;
      for (const k of ['name', 'category', 'unit', 'desc', 'image']) if (body[k] !== undefined) p[k] = body[k];
      if (body.price !== undefined) p.price = +body.price; if (body.stock !== undefined) p.stock = +body.stock;
      save(); emit('products'); return send(res, 200, { product: prodOut(p) });
    }
    if (req.method === 'DELETE') {
      if (!needAdmin()) return;
      db.products = db.products.filter(x => x.id !== p.id); save(); emit('products'); return send(res, 200, { ok: true });
    }
    if (req.method === 'GET') return send(res, 200, { product: prodOut(p) });
  }

  // ---- PESANAN ----
  if (route === 'GET /api/orders') {
    if (!needAuth()) return;
    const list = me.role === 'admin' ? db.orders : db.orders.filter(o => o.customerId === me.id);
    return send(res, 200, { orders: list.slice().reverse() });
  }
  if (route === 'POST /api/orders') {
    if (!needAuth()) return;
    if (me.role === 'admin') return send(res, 403, { error: 'Admin tidak dapat memesan' });
    const rawItems = Array.isArray(body.items) && body.items.length
      ? body.items
      : [{ productId: body.productId, qty: body.qty }];
    const merged = new Map();
    for (const it of rawItems) {
      const pid = +it.productId;
      const q = Math.max(1, +it.qty || 1);
      if (!pid) continue;
      merged.set(pid, (merged.get(pid) || 0) + q);
    }
    if (!merged.size) return send(res, 400, { error: 'Pilih produk terlebih dahulu' });
    const lineItems = [];
    for (const [pid, qty] of merged.entries()) {
      const p = db.products.find(x => x.id === pid);
      if (!p) return send(res, 400, { error: 'Produk tidak ada' });
      if (p.stock < qty) return send(res, 400, { error: `Stok ${p.name} tidak cukup (sisa ${p.stock})` });
      lineItems.push({ p, productId: p.id, name: p.name, price: p.price, qty, unit: p.unit });
    }
    const delivery = body.delivery === 'diantar' ? 'diantar' : 'ambil';
    let distanceKm = 0;
    if (delivery === 'diantar') {
      if (body.lat == null || body.lng == null) return send(res, 400, { error: 'Pilih titik lokasi pengantaran' });
      const dist = await routeDistance(+body.lat, +body.lng);
      distanceKm = dist.km;
    }
    const fee = deliveryFee(delivery, distanceKm);
    const subtotal = lineItems.reduce((a, x) => a + x.price * x.qty, 0);
    const totalQty = lineItems.reduce((a, x) => a + x.qty, 0);
    const first = lineItems[0];
    const prodLabel = lineItems.length === 1 ? first.name : `${first.name} (+${lineItems.length - 1} produk lainnya)`;
    const itemsClean = lineItems.map(({ productId, name, price, qty, unit }) => ({ productId, name, price, qty, unit }));
    const o = {
      id: 'KWT-' + String(db.seq.order++).padStart(3, '0'), ts: Date.now(), updated: Date.now(), customerId: me.id, customer: me.name, phone: me.phone,
      productId: first.productId, product: prodLabel, unitPrice: first.price, qty: totalQty, items: itemsClean,
      subtotal, delivery, distanceKm, deliveryFee: fee, total: subtotal + fee,
      address: delivery === 'ambil' ? 'Ambil di ' + KWT_COORD.label : (body.address || me.address), lat: body.lat ?? null, lng: body.lng ?? null,
      payment: body.payment === 'qris' ? 'qris' : 'tunai', paymentProof: '', proofAt: null,
      status: 'Menunggu Konfirmasi', rating: null, review: ''
    };
    lineItems.forEach(x => { x.p.stock -= x.qty; });
    db.orders.push(o); save();
    emit('orders', { orderId: o.id, status: o.status, action: 'created' }, { toUser: me.id, toAdmins: true }); emit('products');
    return send(res, 200, { order: o });
  }
  if ((m = url.pathname.match(/^\/api\/orders\/(KWT-\d+)\/proof$/)) && req.method === 'POST') {
    if (!needAuth()) return;
    const o = db.orders.find(x => x.id === m[1] && x.customerId === me.id);
    if (!o) return send(res, 404, { error: 'Pesanan tidak ditemukan' });
    if (o.payment !== 'qris') return send(res, 400, { error: 'Pesanan ini tidak memakai QRIS' });
    const proof = String(body.proof || '');
    if (!proof.startsWith('data:image/')) return send(res, 400, { error: 'Foto bukti pembayaran tidak valid' });
    o.paymentProof = proof;
    o.proofAt = Date.now();
    o.updated = Date.now();
    save();
    emit('orders', { orderId: o.id, status: o.status, action: 'proof' }, { toUser: me.id, toAdmins: true });
    return send(res, 200, { order: o });
  }
  if ((m = url.pathname.match(/^\/api\/orders\/(KWT-\d+)\/cancel$/)) && req.method === 'PUT') {
    if (!needAuth()) return;
    const o = db.orders.find(x => x.id === m[1] && x.customerId === me.id);
    if (!o) return send(res, 404, { error: 'Pesanan tidak ditemukan' });
    if (o.status !== 'Menunggu Konfirmasi') return send(res, 400, { error: 'Pesanan yang sudah diproses tidak dapat dibatalkan' });
    const oItems = Array.isArray(o.items) && o.items.length ? o.items : [{ productId: o.productId, qty: o.qty }];
    oItems.forEach(it => { const p = db.products.find(x => x.id === it.productId); if (p) p.stock += it.qty; });
    o.status = 'Dibatalkan';
    o.updated = Date.now();
    save();
    emit('orders', { orderId: o.id, status: o.status, action: 'updated' }, { toUser: me.id, toAdmins: true });
    emit('products');
    return send(res, 200, { order: o });
  }
  if ((m = url.pathname.match(/^\/api\/orders\/(KWT-\d+)\/status$/)) && req.method === 'PUT') {
    if (!needAdmin()) return;
    const o = db.orders.find(x => x.id === m[1]);
    const ST = ['Menunggu Konfirmasi', 'Diproses', 'Siap Diambil / Diantar', 'Selesai', 'Dibatalkan'];
    if (!o || !ST.includes(body.status)) return send(res, 400, { error: 'Data tidak valid' });
    if (o.status === body.status) return send(res, 200, { order: o });
    const oItems = Array.isArray(o.items) && o.items.length ? o.items : [{ productId: o.productId, qty: o.qty }];
    if (body.status === 'Dibatalkan' && o.status !== 'Dibatalkan') {
      oItems.forEach(it => { const p = db.products.find(x => x.id === it.productId); if (p) p.stock += it.qty; });
    } else if (o.status === 'Dibatalkan' && body.status !== 'Dibatalkan') {
      oItems.forEach(it => { const p = db.products.find(x => x.id === it.productId); if (p) p.stock = Math.max(0, p.stock - it.qty); });
    }
    o.status = body.status;
    o.updated = Date.now();
    if (body.status === 'Selesai' && !db.cashflow.some(c => c.orderId === o.id)) {
      db.cashflow.push({ id: db.seq.cash++, type: 'masuk', category: 'Penjualan', amount: o.total, note: `Pesanan ${o.id} - ${o.product}`, date: new Date().toISOString().slice(0, 10), orderId: o.id });
      emit('cashflow', {}, { toAdmins: true });
    }
    save(); emit('orders', { orderId: o.id, status: o.status, action: 'updated' }, { toUser: o.customerId, toAdmins: true }); emit('products');
    return send(res, 200, { order: o });
  }
  if ((m = url.pathname.match(/^\/api\/orders\/(KWT-\d+)\/rate$/)) && req.method === 'POST') {
    if (!needAuth()) return;
    const o = db.orders.find(x => x.id === m[1] && x.customerId === me.id);
    if (!o || o.status !== 'Selesai') return send(res, 400, { error: 'Pesanan belum selesai' });
    if (o.rating) return send(res, 400, { error: 'Sudah dinilai' });
    const stars = Math.min(5, Math.max(1, +body.stars || 5));
    o.rating = stars; o.review = body.review || '';
    const oItems = Array.isArray(o.items) && o.items.length ? o.items : [{ productId: o.productId }];
    const seenPid = new Set();
    oItems.forEach(it => {
      if (seenPid.has(it.productId)) return;
      seenPid.add(it.productId);
      const p = db.products.find(x => x.id === it.productId);
      if (p) p.reviews.push({ user: me.name, stars, text: o.review, ts: Date.now() });
    });
    save(); emit('products'); emit('orders', {}, { toUser: me.id, toAdmins: true });
    return send(res, 200, { order: o });
  }

  // ---- CASHFLOW & REKAP (admin) ----
  if (route === 'GET /api/cashflow') { if (!needAdmin()) return; return send(res, 200, { cashflow: db.cashflow.slice().reverse() }); }
  if (route === 'POST /api/cashflow') {
    if (!needAdmin()) return;
    if (!['masuk', 'keluar'].includes(body.type) || !(+body.amount > 0)) return send(res, 400, { error: 'Data tidak valid' });
    const c = { id: db.seq.cash++, type: body.type, category: body.category || 'Lainnya', amount: +body.amount, note: body.note || '', date: body.date || new Date().toISOString().slice(0, 10) };
    db.cashflow.push(c); save(); emit('cashflow', {}, { toAdmins: true }); return send(res, 200, { entry: c });
  }
  if ((m = url.pathname.match(/^\/api\/cashflow\/(\d+)$/)) && req.method === 'DELETE') {
    if (!needAdmin()) return;
    db.cashflow = db.cashflow.filter(c => c.id !== +m[1]); save(); emit('cashflow', {}, { toAdmins: true }); return send(res, 200, { ok: true });
  }

  // ---- CHAT (terisolasi per customerId) ----
  if (route === 'GET /api/chats') {
    if (!needAuth()) return;
    if (me.role === 'admin') {
      const ids = [...new Set(db.messages.map(x => x.customerId))];
      const threads = ids.map(id => {
        const msgs = db.messages.filter(x => x.customerId === id); const u = db.users.find(x => x.id === id);
        return { customerId: id, name: u?.name || id, avatar: u?.avatar || '', last: msgs[msgs.length - 1], unread: msgs.filter(x => x.from === 'customer' && !x.readByAdmin).length };
      }).sort((a, b) => b.last.ts - a.last.ts);
      return send(res, 200, { threads });
    }
    const msgs = db.messages.filter(x => x.customerId === me.id);
    return send(res, 200, { unread: msgs.filter(x => x.from === 'admin' && !x.readByCustomer).length, last: msgs[msgs.length - 1] || null });
  }
  if (route === 'GET /api/chat') {
    if (!needAuth()) return;
    const cid = me.role === 'admin' ? url.searchParams.get('customerId') : me.id; // pelanggan hanya bisa melihat miliknya
    const msgs = db.messages.filter(x => x.customerId === cid);
    const u = db.users.find(x => x.id === cid);
    return send(res, 200, { customerId: cid, customer: pub(u), messages: msgs });
  }
  if (route === 'POST /api/chat/read') {
    if (!needAuth()) return;
    const cid = me.role === 'admin' ? body.customerId : me.id;
    let changed = false;
    for (const x of db.messages) {
      if (x.customerId === cid) {
        if (me.role === 'admin' && x.from === 'customer' && !x.readByAdmin) { x.readByAdmin = true; changed = true; }
        if (me.role !== 'admin' && x.from === 'admin' && !x.readByCustomer) { x.readByCustomer = true; changed = true; }
      }
    }
    if (changed) {
      save();
      emit('chat', { customerId: cid, readReceipt: true }, { toUser: cid, toAdmins: true });
    }
    return send(res, 200, { ok: true, changed });
  }
  if (route === 'POST /api/chat') {
    if (!needAuth()) return;
    const cid = me.role === 'admin' ? body.customerId : me.id;
    if (!db.users.some(u => u.id === cid && u.role === 'customer')) return send(res, 400, { error: 'Pelanggan tidak ditemukan' });
    if (!body.text && !body.media && !body.productRef) return send(res, 400, { error: 'Pesan kosong' });
    const msg = addMessage({ customerId: cid, from: me.role === 'admin' ? 'admin' : 'customer', type: 'text', text: String(body.text || '').slice(0, 2000), media: body.media || '', productRef: body.productRef || null });
    emit('typing', { customerId: cid, by: null });
    return send(res, 200, { message: msg });
  }
  if ((m = url.pathname.match(/^\/api\/chat\/msg\/(\d+)$/)) && req.method === 'DELETE') {
    if (!needAdmin()) return;
    const msg = db.messages.find(x => x.id === +m[1]);
    if (!msg) return send(res, 404, { error: 'Pesan tidak ditemukan' });
    db.messages = db.messages.filter(x => x.id !== msg.id);
    save();
    emit('chat', { customerId: msg.customerId, readReceipt: true, deleted: true }, { toUser: msg.customerId, toAdmins: true });
    return send(res, 200, { ok: true });
  }
  if ((m = url.pathname.match(/^\/api\/chat\/([^/]+)$/)) && req.method === 'DELETE') {
    if (!needAdmin()) return;
    const cid = decodeURIComponent(m[1]);
    const before = db.messages.length;
    db.messages = db.messages.filter(x => x.customerId !== cid);
    const removed = before - db.messages.length;
    save();
    emit('typing', { customerId: cid, by: null });
    emit('chat', { customerId: cid, readReceipt: true, deleted: true }, { toUser: cid, toAdmins: true });
    return send(res, 200, { ok: true, removed });
  }
  if (route === 'POST /api/typing') {
    if (!needAuth()) return;
    const cid = me.role === 'admin' ? body.customerId : me.id;
    // POV: admin mengetik -> hanya pelanggan tsb yang melihat; pelanggan mengetik -> hanya admin yang melihat
    if (me.role === 'admin') emit('typing', { customerId: cid, by: body.typing ? 'admin' : null }, { toUser: cid });
    else emit('typing', { customerId: cid, by: body.typing ? 'customer' : null }, { toAdmins: true });
    return send(res, 200, { ok: true });
  }

  // ---- TELEPON (signaling terisolasi per customerId) ----
  if (route === 'GET /api/call/active') {
    if (!needAuth()) return;
    if (me.role === 'admin') {
      for (const [cid, c] of Object.entries(calls)) {
        if (c.status === 'ringing' && c.from === 'customer') {
          return send(res, 200, { call: { customerId: cid, from: c.from, status: c.status, customer: pub(db.users.find(u => u.id === cid)) } });
        }
      }
      return send(res, 200, { call: null });
    }
    const c = calls[me.id];
    if (c && c.status === 'ringing' && c.from === 'admin') {
      return send(res, 200, { call: { customerId: me.id, from: c.from, status: c.status, customer: pub(me) } });
    }
    return send(res, 200, { call: null });
  }
  if (route === 'POST /api/call/start') {
    if (!needAuth()) return;
    const cid = me.role === 'admin' ? body.customerId : me.id;
    if (calls[cid]) return send(res, 400, { error: 'Sedang ada panggilan' });
    calls[cid] = { from: me.role === 'admin' ? 'admin' : 'customer', status: 'ringing', startedAt: Date.now() };
    const info = { customerId: cid, from: calls[cid].from, customer: pub(db.users.find(u => u.id === cid)) };
    if (me.role === 'admin') emit('call', { action: 'incoming', ...info }, { toUser: cid }); else emit('call', { action: 'incoming', ...info }, { toAdmins: true });
    setTimeout(() => { if (calls[cid]?.status === 'ringing') finishCall(cid, 'missed'); }, 30000);
    return send(res, 200, { ok: true });
  }
  if (route === 'POST /api/call/answer') {
    if (!needAuth()) return;
    const cid = me.role === 'admin' ? body.customerId : me.id; const c = calls[cid];
    if (!c || c.status !== 'ringing') return send(res, 400, { error: 'Tidak ada panggilan' });
    c.status = 'active'; c.answeredAt = Date.now();
    emit('call', { action: 'answered', customerId: cid }, { toUser: cid, toAdmins: true });
    return send(res, 200, { ok: true });
  }
  if (route === 'POST /api/call/signal') { // relay WebRTC offer/answer/ice
    if (!needAuth()) return;
    const cid = me.role === 'admin' ? body.customerId : me.id;
    if (!calls[cid]) return send(res, 400, { error: 'Tidak ada panggilan' });
    const data = { action: 'signal', customerId: cid, signal: body.signal };
    if (me.role === 'admin') emit('call', data, { toUser: cid }); else emit('call', data, { toAdmins: true });
    return send(res, 200, { ok: true });
  }
  if (route === 'POST /api/call/end') {
    if (!needAuth()) return;
    const cid = me.role === 'admin' ? body.customerId : me.id; const c = calls[cid];
    if (!c) return send(res, 200, { ok: true });
    finishCall(cid, c.status === 'active' ? 'answered' : (body.reject ? 'rejected' : 'missed'));
    return send(res, 200, { ok: true });
  }

  // ---- REKAP & EKSPOR CSV ----
  if (route === 'GET /api/export/cashflow.csv') {
    if (!needAdmin()) return;
    const rows = [['Tanggal', 'Jenis', 'Kategori', 'Keterangan', 'Nominal (Rp)']];
    for (const c of db.cashflow) rows.push([c.date, c.type === 'masuk' ? 'Pendapatan' : 'Pengeluaran', c.category, c.note || '', c.amount]);
    const masuk = db.cashflow.filter(c => c.type === 'masuk').reduce((a, c) => a + c.amount, 0);
    const keluar = db.cashflow.filter(c => c.type === 'keluar').reduce((a, c) => a + c.amount, 0);
    rows.push([], ['TOTAL PENDAPATAN', '', '', '', masuk], ['TOTAL PENGELUARAN', '', '', '', keluar], ['SALDO BERSIH', '', '', '', masuk - keluar]);
    const csv = '\uFEFF' + rows.map(r => r.map(csvCell).join(',')).join('\r\n');
    const fn = `laporan-kas-kwt-${new Date().toISOString().slice(0, 10)}.csv`;
    res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${fn}"`, 'Access-Control-Allow-Origin': '*' });
    return res.end(csv);
  }
  if (route === 'GET /api/export/orders.csv') {
    if (!needAdmin()) return;
    const rows = [['ID Pesanan', 'Tanggal', 'ID Pelanggan', 'Pelanggan', 'No HP', 'Rincian Produk', 'Jumlah Item', 'Pengiriman', 'Pembayaran', 'Bukti QRIS', 'Subtotal (Rp)', 'Ongkir (Rp)', 'Total (Rp)', 'Status']];
    for (const o of db.orders) {
      const det = Array.isArray(o.items) && o.items.length ? o.items.map(it => `${it.name} x${it.qty}`).join('; ') : `${o.product} x${o.qty}`;
      rows.push([
        o.id, new Date(o.ts).toISOString().slice(0, 19).replace('T', ' '), o.customerId, o.customer, o.phone || '',
        det, o.qty, o.delivery === 'diantar' ? `Diantar (${o.distanceKm} km)` : 'Ambil di KWT',
        o.payment === 'qris' ? 'QRIS' : 'Tunai', o.payment === 'qris' ? (o.paymentProof ? 'Sudah Upload' : 'Belum Upload') : '-',
        o.subtotal, o.deliveryFee || 0, o.total, o.status
      ]);
    }
    const csv = '\uFEFF' + rows.map(r => r.map(csvCell).join(',')).join('\r\n');
    const fn = `laporan-pesanan-kwt-${new Date().toISOString().slice(0, 10)}.csv`;
    res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${fn}"`, 'Access-Control-Allow-Origin': '*' });
    return res.end(csv);
  }
  if (route === 'GET /api/dashboard') {
    if (!needAdmin()) return;
    const today = new Date().toISOString().slice(0, 10);
    const masuk = db.cashflow.filter(c => c.type === 'masuk').reduce((a, c) => a + c.amount, 0);
    const keluar = db.cashflow.filter(c => c.type === 'keluar').reduce((a, c) => a + c.amount, 0);
    const byStatus = {}; db.orders.forEach(o => byStatus[o.status] = (byStatus[o.status] || 0) + 1);
    const salesMap = {};
    for (const o of db.orders) {
      if (o.status === 'Dibatalkan') continue;
      const items = Array.isArray(o.items) && o.items.length ? o.items : [{ productId: o.productId, name: o.product, price: o.unitPrice, qty: o.qty }];
      for (const it of items) {
        const k = it.name || ('Produk #' + it.productId);
        salesMap[k] = salesMap[k] || { name: k, qty: 0, revenue: 0 };
        salesMap[k].qty += +it.qty || 0;
        salesMap[k].revenue += (+it.price || 0) * (+it.qty || 0);
      }
    }
    const topProducts = Object.values(salesMap).sort((a, b) => b.qty - a.qty).slice(0, 5);
    return send(res, 200, { orders: db.orders.length, today: db.orders.filter(o => new Date(o.ts).toISOString().slice(0, 10) === today).length, byStatus, masuk, keluar, saldo: masuk - keluar, customers: db.users.filter(u => u.role === 'customer').length, lowStock: db.products.filter(p => p.stock <= 5).map(p => p.name), topProducts });
  }
  return send(res, 404, { error: 'Endpoint tidak ditemukan' });
}

function finishCall(cid, result) {
  const c = calls[cid]; if (!c) return;
  const dur = result === 'answered' ? Math.round((Date.now() - c.answeredAt) / 1000) : 0;
  delete calls[cid];
  addMessage({ customerId: cid, from: c.from, type: 'call', text: '', call: { result, duration: dur }, readByAdmin: true, readByCustomer: true });
  emit('call', { action: 'ended', customerId: cid, result }, { toUser: cid, toAdmins: true });
}

// ---------------- SERVER ----------------
const server = http.createServer(async (req, res) => {
  res._req = req;
  const url = new URL(req.url, 'http://x');
  if (req.method === 'OPTIONS') { res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE' }); return res.end(); }
  if (url.pathname === '/health') {
    return send(res, 200, { ok: true, status: 'online', storage: pgPool ? 'postgres' : 'file', uptime: Math.floor(process.uptime()) });
  }
  if (url.pathname.startsWith('/api/')) {
    try { await api(req, res, url); } catch (e) { console.error(e); if (!res.headersSent) send(res, 500, { error: 'Kesalahan server' }); }
    return;
  }
  let file = path.join(PUBLIC, decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname));
  if (!file.startsWith(PUBLIC) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(PUBLIC, 'index.html');
  const ext = path.extname(file);
  const isImg = ['.png', '.jpg', '.jpeg', '.webp', '.svg', '.ico'].includes(ext);
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': isImg ? 'public, max-age=604800' : 'no-cache'
  });
  fs.createReadStream(file).pipe(res);
});

async function shutdown() {
  clearTimeout(saveTimer);
  try { await persistNow(); } catch {}
  if (pgPool) try { await pgPool.end(); } catch {}
  process.exit(0);
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

initStorage().then(() => {
  server.listen(PORT, '0.0.0.0', () => {
    const nets = require('os').networkInterfaces();
    console.log(`\nE-Katalog KWT Sejahtera berjalan:\n  Lokal   : http://localhost:${PORT}`);
    for (const n of Object.values(nets).flat()) if (n.family === 'IPv4' && !n.internal) console.log(`  Jaringan: http://${n.address}:${PORT}   (buka dari HP / APK)`);
    console.log('  Admin   : kwtsejahtera01@gmail.com\n');
  });
}).catch(err => {
  console.error('Gagal inisialisasi storage:', err);
  process.exit(1);
});
