/* E-Katalog KWT Sejahtera — Terintegrasi Web Desktop, Mobile & APK */
const IS_APP = !!window.Capacitor;
const DEFAULT_SERVER = 'https://kwt-sejahtera.onrender.com';
let BASE = IS_APP ? DEFAULT_SERVER : '';
const $app = document.getElementById('app');

const S = {
  token: localStorage.getItem('token'),
  user: null,
  screen: 'home',
  params: {},
  products: [],
  orders: [],
  cashflow: [],
  threads: [],
  chat: null,
  unread: 0,
  notifSeen: +localStorage.getItem('notifSeen') || 0,
  kwt: { lat: -5.111977, lng: 105.345115, label: 'Sekretariat KWT Sejahtera, Dusun Cepaka' },
  googleClientId: '',
  typing: null,
  typingBy: {},
  es: null,
  call: null,
  filter: 'semua',
  catFilter: 'Semua',
  search: '',
  sort: 'default',
  adminProdSearch: '',
  dash: null,
  signup: { otpSent: false, verified: false, otpCode: '', delivery: '', cooldown: 0, email: '' },
  chatRef: null,
  attachOpen: false,
  rev: 5,
  detailQty: 1,
  kasCat: '',
  returnOrder: null,
  loading: true,
  online: navigator.onLine !== false,
  qris: { image: '', name: 'KWT Sejahtera Cepaka' },
  cart: (() => { try { return JSON.parse(localStorage.getItem('kwt_cart') || '[]'); } catch { return []; } })(),
  forgot: { sent: false, email: '', delivery: '', code: '', cooldown: 0 },
  origin: (() => { try { return JSON.parse(sessionStorage.getItem('kwt_origin') || '{}'); } catch { return {}; } })()
};

// ---------------- HELPERS & SVG ICONS ----------------
const rp = n => 'Rp ' + Number(n || 0).toLocaleString('id-ID');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hm = ts => new Date(ts).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false }).replace('.', ':');
const day = ts => {
  const d = new Date(ts), t = new Date();
  return d.toDateString() === t.toDateString() ? 'Hari ini' : d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
};
const isAdmin = () => S.user?.role === 'admin';
const img = p => p; // Aset /img/* dibundel lokal di APK & same-origin di Web agar langsung tampil 0ms
const LOGO = img('/img/logo-kwt.png');

// Cache Blob URL di memori agar foto base64 tidak didekode ulang setiap render() di Android WebView
const _blobCache = new Map();
function imgSrc(src) {
  if (!src) return '';
  if (src.startsWith('data:image/') && src.includes(';base64,')) {
    const cached = _blobCache.get(src);
    if (cached) return cached;
    try {
      const [meta, b64] = src.split(',');
      const mime = meta.slice(5, meta.indexOf(';')) || 'image/jpeg';
      const bin = atob(b64);
      const arr = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      const url = URL.createObjectURL(new Blob([arr], { type: mime }));
      if (_blobCache.size > 120) {
        const firstKey = _blobCache.keys().next().value;
        URL.revokeObjectURL(_blobCache.get(firstKey));
        _blobCache.delete(firstKey);
      }
      _blobCache.set(src, url);
      return url;
    } catch { return src; }
  }
  return src;
}

const ICO = {
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-6.5h-5V21H4a1 1 0 0 1-1-1z"/></svg>',
  notif: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M15 17h5l-1.4-1.4A2 2 0 0 1 18 14.2V11a6 6 0 1 0-12 0v3.2a2 2 0 0 1-.6 1.4L4 17h5m6 0a3 3 0 1 1-6 0h6z"/></svg>',
  bag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M6 7h12l1 13H5L6 7zm3 0V5a3 3 0 0 1 6 0v2"/></svg>',
  user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M20 21a8 8 0 0 0-16 0m8-10a4 4 0 1 0 0-8 4 4 0 0 0 0 8z"/></svg>',
  dash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><rect x="3" y="3" width="7" height="9" rx="2"/><rect x="14" y="3" width="7" height="5" rx="2"/><rect x="14" y="12" width="7" height="9" rx="2"/><rect x="3" y="16" width="7" height="5" rx="2"/></svg>',
  box: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="m21 16-9 5-9-5V8l9-5 9 5v8zM3.3 8.2 12 13l8.7-4.8M12 21v-8"/></svg>',
  order: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2M9 5h6M9 12h6M9 16h4"/></svg>',
  wallet: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7zm14 5h4"/></svg>',
  chart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M4 20h16M7 16v-5m5 5V7m5 9v-8"/></svg>',
  chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path stroke-linecap="round" stroke-linejoin="round" d="M21 11.5a8.5 8.5 0 0 1-12.5 7.5L3 20l1.2-4.8A8.5 8.5 0 1 1 21 11.5z"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><circle cx="11" cy="11" r="7"/><path stroke-linecap="round" d="m20 20-3.5-3.5"/></svg>',
  phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M22 16.9v3a2 2 0 0 1-2.2 2A19.8 19.8 0 0 1 3.1 5.2 2 2 0 0 1 5.1 3h3a2 2 0 0 1 2 1.7c.1 1 .4 2 .7 2.8a2 2 0 0 1-.5 2.1L9 10.9a16 16 0 0 0 4.1 4.1l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/></svg>',
  phoneFill: '<svg viewBox="0 0 24 24" fill="currentColor" style="width:20px;height:20px"><path d="M6.62 10.79a15.05 15.05 0 0 0 6.59 6.59l2.2-2.2a1 1 0 0 1 1.01-.24c1.12.37 2.33.57 3.58.57a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1C10.61 21 3 13.39 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.46.57 3.58a1 1 0 0 1-.25 1.01l-2.2 2.2z"/></svg>',
  callAccept: '<svg viewBox="0 0 24 24" fill="currentColor" style="width:28px;height:28px"><path d="M6.62 10.79a15.05 15.05 0 0 0 6.59 6.59l2.2-2.2a1 1 0 0 1 1.01-.24c1.12.37 2.33.57 3.58.57a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1C10.61 21 3 13.39 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.46.57 3.58a1 1 0 0 1-.25 1.01l-2.2 2.2z"/></svg>',
  callHangup: '<svg viewBox="0 0 24 24" fill="currentColor" style="width:30px;height:30px"><path d="M12 9c-1.6 0-3.15.25-4.6.72v3.1c0 .39-.23.74-.56.9-.98.49-1.87 1.12-2.66 1.85-.18.18-.43.28-.7.28-.28 0-.53-.11-.71-.29L.29 13.08a.996.996 0 0 1 0-1.41C2.96 9.19 7.26 7.5 12 7.5s9.04 1.69 11.71 4.17c.39.39.39 1.02 0 1.41l-2.48 2.48c-.18.18-.43.29-.71.29-.27 0-.52-.11-.7-.28a11.27 11.27 0 0 0-2.67-1.85.996.996 0 0 1-.56-.9v-3.1C15.15 9.25 13.6 9 12 9z"/></svg>',
  mic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" style="width:22px;height:22px"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3zM19 10v2a7 7 0 0 1-14 0v-2M12 19v4M8 23h8"/></svg>',
  micOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" style="width:22px;height:22px"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M1 1l22 22M9 9v3a3 3 0 0 0 5.12 2.12M15 9.34V4a3 3 0 0 0-5.94-.6M17 16.95A7 7 0 0 1 5 12v-2m14 0v2c0 .76-.12 1.5-.35 2.18M12 19v4M8 23h8"/></svg>',
  speaker: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" style="width:22px;height:22px"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5 6 9H2v6h4l5 4V5zm4.54 3.46a5 5 0 0 1 0 7.07m3.54-10.61a10 10 0 0 1 0 14.14"/></svg>',
  lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" style="width:13px;height:13px"><rect x="4" y="11" width="16" height="10" rx="2" stroke-width="2"/><path stroke-width="2" d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" style="width:20px;height:20px"><path stroke-linecap="round" stroke-width="2.4" d="M12 5v14M5 12h14"/></svg>',
  camera: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" style="width:18px;height:18px"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4" stroke-width="2"/></svg>',
  gallery: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" style="width:18px;height:18px"><rect x="3" y="3" width="18" height="18" rx="3" stroke-width="2"/><circle cx="8.5" cy="8.5" r="1.5" fill="currentColor"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="m21 15-5-5L5 21"/></svg>',
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" style="width:18px;height:18px"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.2" d="M15 19l-7-7 7-7"/></svg>',
  logout: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" style="width:16px;height:16px"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 16l4-4m0 0l-4-4m4 4H9m4 4v1a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v1"/></svg>',
  send: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" style="width:18px;height:18px"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.2" d="M22 2 11 13M22 2l-7 20-4-9-9-4 20-7z"/></svg>',
  eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg>',
  eyeOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M3 3l18 18M10.6 10.6a3 3 0 1 0 4.2 4.2M9.9 5.1A10.4 10.4 0 0 1 12 5c6.5 0 10 7 10 7a17.5 17.5 0 0 1-3.2 4.2M6.6 6.6C4 8.3 2 12 2 12s3.5 7 10 7a9.8 9.8 0 0 0 4.4-1"/></svg>',
  cart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path stroke-linecap="round" stroke-linejoin="round" d="M2.5 4h2.2l1.9 9.6a1.5 1.5 0 0 0 1.47 1.2h8.86a1.5 1.5 0 0 0 1.46-1.15L20 7.5H6.1"/><circle cx="9.2" cy="19.5" r="1.4" fill="currentColor" stroke="none"/><circle cx="16.8" cy="19.5" r="1.4" fill="currentColor" stroke="none"/></svg>',
  refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" style="width:16px;height:16px"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h5M20 20v-5h-5M5.6 15a8 8 0 0 0 14-2M18.4 9a8 8 0 0 0-14 2"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path stroke-linecap="round" stroke-linejoin="round" d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2m2 0v13a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V6h12zM10 11v6M14 11v6"/></svg>'
};

// ---------------- KERANJANG BELANJA ----------------
function saveCart() {
  try { localStorage.setItem('kwt_cart', JSON.stringify(S.cart)); } catch {}
}
function cartItems() {
  const out = [];
  for (const c of (S.cart || [])) {
    const p = S.products.find(x => x.id === c.productId);
    if (!p || p.stock <= 0) continue;
    const qty = Math.min(p.stock, Math.max(1, +c.qty || 1));
    out.push({ p, qty });
  }
  return out;
}
function cartCount() {
  return cartItems().reduce((a, x) => a + x.qty, 0);
}
function addToCart(productId, qty = 1, silent = false) {
  const p = S.products.find(x => x.id === +productId);
  if (!p) return toast('Produk tidak ditemukan');
  if (p.stock <= 0) return toast('Stok produk habis');
  const cur = S.cart.find(x => x.productId === p.id);
  const next = Math.min(p.stock, (cur ? cur.qty : 0) + Math.max(1, +qty || 1));
  if (cur) cur.qty = next;
  else S.cart.push({ productId: p.id, qty: next });
  saveCart();
  if (!silent) { toast(`${p.name} masuk ke keranjang`); render(); }
}

const defAv = (name = 'U') => {
  const ch = (name || 'U').trim().charAt(0).toUpperCase();
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#10b981"/><stop offset="100%" stop-color="#047857"/></linearGradient></defs><rect width="80" height="80" fill="url(#g)"/><text x="40" y="50" text-anchor="middle" fill="#fff" font-family="sans-serif" font-size="32" font-weight="700">${ch}</text></svg>`);
};
const avatar = (u, cls = '') => {
  const fb = defAv(u?.name);
  const src = u?.avatar ? imgSrc(u.avatar) : fb;
  return `<img class="av ${cls}" src="${src}" referrerpolicy="no-referrer" decoding="async" onerror="this.onerror=null;this.src='${fb}'" alt="">`;
};

const greeting = () => {
  const h = new Date().getHours();
  if (h < 11) return 'Selamat Pagi';
  if (h < 15) return 'Selamat Siang';
  if (h < 18) return 'Selamat Sore';
  return 'Selamat Malam';
};

const catVisual = (cat, name = '') => {
  const s = `${cat || ''} ${name || ''}`.toLowerCase();
  if (s.includes('ayam')) return { cls: 'cat-olahan', art: '🍗' };
  if (s.includes('pempek')) return { cls: 'cat-olahan', art: '🥟' };
  if (s.includes('asap') || s.includes('panggang')) return { cls: 'cat-olahan', art: '🐟' };
  if (s.includes('lele') || s.includes('nila') || s.includes('gabus') || s.includes('ikan')) return { cls: 'cat-bibit', art: '🐟' };
  if (s.includes('sayur')) return { cls: 'cat-sayur', art: '🥬' };
  if (s.includes('bibit')) return { cls: 'cat-bibit', art: '🌱' };
  return { cls: '', art: '🌿' };
};

function toast(t) {
  const el = document.getElementById('toast');
  el.textContent = t;
  el.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => el.classList.remove('show'), 2600);
}

async function api(path, method = 'GET', body) {
  const ac = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const tm = ac ? setTimeout(() => ac.abort(), 15000) : null;
  let r;
  try {
    r = await fetch(BASE + '/api' + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(S.token ? { Authorization: 'Bearer ' + S.token } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: ac?.signal
    });
  } catch (e) {
    throw new Error(e?.name === 'AbortError' ? 'Koneksi ke server lambat, coba lagi' : 'Tidak dapat terhubung ke server');
  } finally {
    if (tm) clearTimeout(tm);
  }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (r.status === 401 && S.token && path !== '/login') doLogout(true);
    throw new Error(j.error || 'Terjadi kesalahan');
  }
  return j;
}

function saveRoute(screen, params = {}) {
  try { sessionStorage.setItem('kwt_route', JSON.stringify({ screen, params })); } catch {}
  if (!IS_APP && !location.hash.startsWith('#auth')) {
    const q = new URLSearchParams();
    q.set('p', screen);
    if (params.id != null) q.set('id', String(params.id));
    if (params.cid != null) q.set('cid', String(params.cid));
    if (params.fromCart) q.set('cart', '1');
    history.replaceState(null, '', location.pathname + '#' + q.toString());
  }
}

function loadRoute() {
  try {
    const raw = sessionStorage.getItem('kwt_route');
    if (raw) {
      const r = JSON.parse(raw);
      if (r && typeof r.screen === 'string') return { screen: r.screen, params: r.params || {} };
    }
  } catch {}
  if (location.hash.startsWith('#p=')) {
    const q = new URLSearchParams(location.hash.slice(1));
    const scr = q.get('p');
    if (scr) {
      const params = {};
      if (q.has('id')) params.id = /^\d+$/.test(q.get('id')) ? +q.get('id') : q.get('id');
      if (q.has('cid')) params.cid = q.get('cid');
      if (q.get('cart') === '1') params.fromCart = true;
      return { screen: scr, params };
    }
  }
  return null;
}

function go(screen, params = {}) {
  if (!S.user && ['order', 'orderForm', 'editprofil', 'chat', 'odetail', 'rate'].includes(screen)) {
    toast('Silakan masuk atau buat akun terlebih dahulu');
    screen = 'login';
    params = {};
  }
  if (screen === 'cart' && S.screen && !['cart', 'order', 'orderForm'].includes(S.screen)) {
    S.origin.cart = { screen: S.screen, params: S.params };
    try { sessionStorage.setItem('kwt_origin', JSON.stringify(S.origin)); } catch {}
  } else if (screen === 'chat' && S.screen && S.screen !== 'chat') {
    S.origin.chat = { screen: S.screen, params: S.params };
    try { sessionStorage.setItem('kwt_origin', JSON.stringify(S.origin)); } catch {}
  } else if (screen === 'detail' && ['home', 'ekatalog'].includes(S.screen)) {
    S.origin.detail = { screen: S.screen, params: S.params };
    try { sessionStorage.setItem('kwt_origin', JSON.stringify(S.origin)); } catch {}
  }
  if (S.screen === 'editprofil' && screen !== 'editprofil' && _epMap) {
    try { _epMap.remove(); } catch {}
    _epMap = null; _epPin = null;
  }
  S.screen = screen;
  S.params = params;
  S.attachOpen = false;
  saveRoute(screen, params);
  closeModal();
  const lb = document.getElementById('lightbox');
  if (lb) lb.innerHTML = '';
  document.body.classList.remove('kb-open');
  if (screen === 'detail') S.detailQty = 1;
  render();
}

async function resizeImage(file, max = 720, quality = 0.78) {
  const drawToDataUrl = (source, w, h) => {
    const k = Math.min(1, max / Math.max(w, h));
    const cw = Math.max(1, Math.round(w * k));
    const ch = Math.max(1, Math.round(h * k));
    const c = document.createElement('canvas');
    c.width = cw; c.height = ch;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, cw, ch);
    ctx.drawImage(source, 0, 0, cw, ch);
    return c.toDataURL('image/jpeg', quality);
  };
  // createImageBitmap otomatis memperbaiki orientasi EXIF kamera HP Android
  if (typeof createImageBitmap === 'function') {
    try {
      const bm = await createImageBitmap(file);
      const out = drawToDataUrl(bm, bm.width, bm.height);
      bm.close && bm.close();
      return out;
    } catch {}
  }
  return new Promise(res => {
    const fr = new FileReader();
    fr.onload = () => {
      const im = new Image();
      im.onload = () => res(drawToDataUrl(im, im.width, im.height));
      im.onerror = () => res(null);
      im.src = fr.result;
    };
    fr.onerror = () => res(null);
    fr.readAsDataURL(file);
  });
}

function pickFile(capture, max = 720) {
  return new Promise(res => {
    let done = false;
    const finish = val => {
      if (done) return;
      done = true;
      window.removeEventListener('focus', onFocus);
      res(val);
    };
    const onFocus = () => setTimeout(() => { if (!i.files || !i.files.length) finish(null); }, 450);
    const i = document.createElement('input');
    i.type = 'file'; i.accept = 'image/*';
    if (capture) i.capture = 'environment';
    i.onchange = () => i.files[0] ? resizeImage(i.files[0], max).then(finish) : finish(null);
    i.oncancel = () => finish(null);
    window.addEventListener('focus', onFocus);
    i.click();
  });
}

const stars = (avg, n) => n
  ? `<span class="rating-chip">★ ${avg} <span style="opacity:.75;font-weight:500">(${n})</span></span>`
  : `<span class="mu" style="font-size:11.5px">★ Baru</span>`;

const stCls = s => ({
  'Menunggu Konfirmasi': 'y',
  'Diproses': 'b',
  'Siap Diambil / Diantar': '',
  'Selesai': '',
  'Dibatalkan': 'r'
}[s] || 'g');

const sponsor = (size = '') => `<div class="sponsor ${size}">
  <span>Disponsori oleh:</span>
  <img src="${img('/img/sponsor-kaditrack.png?v=27')}" alt="Kaditrack Sejahtera" title="Kaditrack Sejahtera">
  <img src="${img('/img/sponsor-ummetro.png?v=27')}" alt="UM Metro" title="Universitas Muhammadiyah Metro">
</div>`;

const fee_ = km => km <= 1 ? 2000 : km <= 3 ? 5000 : km <= 5 ? 8000 : 8000 + Math.ceil(km - 5) * 2000;
function hav(a, b, c, d) {
  const t = x => x * Math.PI / 180;
  const h = Math.sin(t(c - a) / 2) ** 2 + Math.cos(t(a)) * Math.cos(t(c)) * Math.sin(t(d - b) / 2) ** 2;
  return +(2 * 6371 * Math.asin(Math.sqrt(h))).toFixed(1);
}
const PRESET_LOCS = [
  { label: 'Area Dusun Cepaka (Sekitar KWT)', addr: 'Dusun Cepaka', lat: -5.111977, lng: 105.345115 }
];

// ---------------- INTERACTIVE MAP PICKER & ROAD DISTANCE ----------------
let _lfPromise = null, _epMap = null, _epPin = null;
function loadLeaflet() {
  if (window.L) return Promise.resolve(window.L);
  if (_lfPromise) return _lfPromise;
  _lfPromise = new Promise((resolve, reject) => {
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.min.css';
    document.head.appendChild(css);
    const sc = document.createElement('script');
    sc.src = 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.min.js';
    sc.onload = () => resolve(window.L);
    sc.onerror = () => { _lfPromise = null; reject(new Error('Leaflet gagal dimuat')); };
    document.head.appendChild(sc);
  });
  return _lfPromise;
}

let _distTimer = null;
function updateEpDist(lat, lng, known) {
  const el = document.getElementById('ep-dist');
  if (!el || isNaN(lat) || isNaN(lng)) return;
  const show = (km, fee, src) => {
    if (!document.contains(el)) return;
    el.innerHTML = `<span class="pill b">Jarak ${src === 'jalan' ? 'jalan ' : '±'}${km} km</span><span class="pill">Ongkir ${rp(fee)}</span><button type="button" class="xs sec" data-act="openmap" data-lat="${lat}" data-lng="${lng}">🗺️ Buka GMap ↗</button>`;
  };
  if (known) { show(known.km, known.fee, known.source); return; }
  const est = hav(S.kwt.lat, S.kwt.lng, lat, lng);
  show(est, fee_(est), 'garis_lurus');
  clearTimeout(_distTimer);
  _distTimer = setTimeout(() => {
    api(`/map/distance?lat=${lat}&lng=${lng}`).then(r => {
      S.routeDist = { key: `${lat},${lng}`, ...r };
      show(r.km, r.fee, r.source);
    }).catch(() => 0);
  }, 350);
}

function moveEditPin(lat, lng, known) {
  const la = +(+lat).toFixed(6), lo = +(+lng).toFixed(6);
  if (isNaN(la) || isNaN(lo)) return;
  const iLa = document.getElementById('ep-lat'), iLo = document.getElementById('ep-lng');
  if (iLa) iLa.value = la;
  if (iLo) iLo.value = lo;
  if (_epMap && _epPin) {
    _epPin.setLatLng([la, lo]);
    _epMap.setView([la, lo], Math.max(_epMap.getZoom(), 15));
  } else {
    initEditMap(la, lo);
  }
  updateEpDist(la, lo, known);
}

async function initEditMap(lat, lng) {
  const wrap = document.getElementById('ep-mapwrap');
  if (!wrap) return;
  const la = lat != null && !isNaN(+lat) ? +lat : S.kwt.lat;
  const lo = lng != null && !isNaN(+lng) ? +lng : S.kwt.lng;
  if (_epMap) { try { _epMap.remove(); } catch {} _epMap = null; _epPin = null; }
  try {
    const L = await loadLeaflet();
    if (!document.contains(wrap)) return;
    wrap.innerHTML = '<div id="ep-map" class="map-picker"></div><div class="mu" style="font-size:11.5px;margin-top:4px">Ketuk peta atau geser pin biru untuk menentukan titik rumah Anda dengan akurat.</div>';
    const box = document.getElementById('ep-map');
    _epMap = L.map(box, { zoomControl: true, attributionControl: false }).setView([la, lo], 15);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(_epMap);
    // Titik KWT Sejahtera (hijau)
    L.circleMarker([S.kwt.lat, S.kwt.lng], { radius: 7, color: '#047857', fillColor: '#10b981', fillOpacity: 0.9, weight: 2 })
      .addTo(_epMap).bindTooltip('KWT Sejahtera');
    _epPin = L.marker([la, lo], { draggable: true }).addTo(_epMap);
    _epPin.on('dragend', () => {
      const p = _epPin.getLatLng();
      moveEditPin(p.lat, p.lng);
    });
    _epMap.on('click', ev => moveEditPin(ev.latlng.lat, ev.latlng.lng));
    setTimeout(() => _epMap && _epMap.invalidateSize(), 150);
    if (lat != null && !isNaN(+lat)) updateEpDist(la, lo);
  } catch {
    if (document.contains(wrap)) {
      wrap.innerHTML = `<iframe class="map" src="https://maps.google.com/maps?q=${la},${lo}&z=16&output=embed"></iframe>`;
    }
  }
}

// ---------------- BOOT & AUTH ----------------
window.__onNativeAuth = async (token, err) => {
  if (err) { toast(decodeURIComponent(err).replace(/_/g, ' ')); return; }
  if (!token) return;
  S.token = token;
  localStorage.setItem('token', token);
  try {
    S.user = (await api('/me')).user;
    toast(`Masuk sebagai ${S.user.name}`);
    await afterAuth(true);
  } catch (e) {
    toast(e.message || 'Gagal masuk dengan Google');
  }
};

function renderBootSplash() {
  $app.innerHTML = `<div class="shell"><div class="auth-wrap" style="justify-content:center;gap:12px">
    <img class="auth-logo" src="${LOGO}" alt="Logo KWT" style="width:68px;height:68px">
    <div class="row" style="gap:8px;color:var(--tx2);font-weight:600;font-size:13.5px"><span class="btn-spin" style="color:var(--p)"></span><span>Memuat halaman...</span></div>
  </div></div>`;
}

async function boot() {
  let freshAuth = false;
  if (location.hash.startsWith('#auth=')) {
    const tok = decodeURIComponent(location.hash.slice(6));
    history.replaceState(null, '', location.pathname);
    if (tok) { S.token = tok; localStorage.setItem('token', tok); freshAuth = true; }
  } else if (location.hash.startsWith('#auth_err=')) {
    const msg = decodeURIComponent(location.hash.slice(10)).replace(/_/g, ' ');
    history.replaceState(null, '', location.pathname);
    setTimeout(() => toast(msg), 250);
  }
  if (IS_APP) BASE = DEFAULT_SERVER;
  const saved = !freshAuth ? loadRoute() : null;
  if (saved && screens[saved.screen]) {
    S.screen = saved.screen;
    S.params = saved.params || {};
  }
  const cachedRole = S.token ? localStorage.getItem('kwt_role') : '';
  if (cachedRole === 'admin') document.body.classList.add('admin');
  S.loading = true;

  // Tampilkan UI langsung (tidak pernah layar putih polos saat refresh)
  const PUBLIC_SAFE = ['home', 'notif', 'ekatalog', 'cart', 'profil', 'login', 'signup', 'forgot'];
  if (!S.token && PUBLIC_SAFE.includes(S.screen)) {
    render();
  } else if (!S.token && !PUBLIC_SAFE.includes(S.screen)) {
    S.screen = 'home';
    S.params = {};
    render();
  } else {
    renderBootSplash();
  }

  try {
    const cfg = await api('/config');
    S.kwt = cfg.kwt;
    S.googleClientId = cfg.googleClientId || '';
    if (Array.isArray(cfg.iceServers) && cfg.iceServers.length) S.iceServers = cfg.iceServers;
    if (cfg.qris) S.qris = cfg.qris;
  } catch {
    toast('Gagal terhubung ke server. Periksa koneksi internet Anda.');
  }
  if (S.token) {
    try {
      S.user = (await api('/me')).user;
      localStorage.setItem('kwt_role', S.user.role || 'customer');
    } catch {
      S.token = null; localStorage.removeItem('token'); localStorage.removeItem('kwt_role');
    }
  }
  await afterAuth(freshAuth);
}

async function afterAuth(fresh = false) {
  const admin = isAdmin();
  document.body.classList.toggle('admin', admin);
  if (S.user) localStorage.setItem('kwt_role', S.user.role || 'customer');
  const ADMIN_ONLY = ['dash', 'produk', 'kas', 'rekap', 'achats', 'achat'];
  const CUST_ONLY = ['home', 'notif', 'ekatalog', 'detail', 'cart', 'profil', 'odetail', 'rate', 'editprofil', 'chat'];
  const NEED_LOGIN = ['order', 'orderForm', 'editprofil', 'chat', 'odetail', 'rate'];
  if (fresh || !S.screen || !screens[S.screen]) {
    S.screen = admin ? 'dash' : 'home';
    S.params = {};
  } else {
    if (S.user && ['login', 'signup', 'forgot'].includes(S.screen)) { S.screen = admin ? 'dash' : 'home'; S.params = {}; }
    if (admin && CUST_ONLY.includes(S.screen)) { S.screen = 'dash'; S.params = {}; }
    if (!admin && ADMIN_ONLY.includes(S.screen)) { S.screen = 'home'; S.params = {}; }
    if (!S.user && NEED_LOGIN.includes(S.screen)) { S.screen = 'login'; S.params = {}; }
  }
  await loadAll();
  if (S.screen === 'chat' && S.user && !admin) {
    await openChat(S.user.id).catch(() => { S.screen = 'profil'; S.params = {}; });
  } else if (S.screen === 'achat' && admin) {
    if (S.params?.cid) await openChat(S.params.cid).catch(() => { S.screen = 'achats'; S.params = {}; });
    else { S.screen = 'achats'; S.params = {}; }
  }
  S.loading = false;
  saveRoute(S.screen, S.params);
  if (S.user && S.token) {
    try { window.KwtNative?.setAuth?.(S.token, S.user.role || 'customer', BASE); } catch {}
  } else {
    try { window.KwtNative?.clearAuth?.(); } catch {}
  }
  connectSSE();
  render();
}

async function loadAll() {
  const jobs = [api('/products').then(r => S.products = r.products)];
  if (S.user) {
    jobs.push(api('/orders').then(r => S.orders = r.orders));
    jobs.push(loadChatSummary());
    if (isAdmin()) {
      jobs.push(api('/cashflow').then(r => S.cashflow = r.cashflow));
      jobs.push(api('/dashboard').then(r => S.dash = r));
    }
  }
  await Promise.all(jobs.map(p => p.catch(() => 0)));
}

async function loadChatSummary() {
  const r = await api('/chats');
  if (isAdmin()) {
    S.threads = r.threads;
    S.unread = r.threads.reduce((a, t) => a + t.unread, 0);
  } else {
    S.unread = r.unread;
  }
}

function connectSSE() {
  if (S.es) S.es.close();
  S.es = new EventSource(BASE + '/api/events' + (S.token ? '?token=' + encodeURIComponent(S.token) : ''));
  S.es.addEventListener('products', () => api('/products').then(r => { S.products = r.products; softRender(); }));
  S.es.addEventListener('orders', e => {
    if (!S.user) return;
    const d = JSON.parse(e.data || '{}');
    if (d.action === 'updated' && !isAdmin()) notifyApp('Update Pesanan', `Pesanan ${d.orderId}: ${d.status}`, `ord-${d.orderId}`);
    if (d.action === 'created' && isAdmin()) notifyApp('Pesanan Baru Masuk', `Pesanan ${d.orderId} siap dikonfirmasi`, `ord-new-${d.orderId}`);
    if (d.action === 'proof' && isAdmin()) notifyApp('Bukti QRIS Masuk', `Pembeli mengirim bukti bayar untuk ${d.orderId}`, `qris-${d.orderId}`);
    api('/orders').then(r => {
      S.orders = r.orders;
      if (isAdmin()) api('/dashboard').then(ds => S.dash = ds);
      softRender();
    });
  });
  S.es.addEventListener('cashflow', () => {
    if (!isAdmin()) return;
    Promise.all([
      api('/cashflow').then(r => S.cashflow = r.cashflow),
      api('/dashboard').then(d => S.dash = d)
    ]).then(softRender);
  });
  S.es.addEventListener('chat', async e => {
    if (!S.user) return;
    const d = JSON.parse(e.data || '{}');
    const viewing = S.chat && (isAdmin() ? S.chat.customerId === d.customerId : true) && ['chat', 'achat'].includes(S.screen);
    const fromOther = !d.readReceipt && ((isAdmin() && d.from === 'customer') || (!isAdmin() && d.from === 'admin'));
    // Tampilkan notifikasi segera sebelum fetch ringkasan chat agar tidak terhambat jaringan lambat
    if (fromOther && d.type !== 'call' && !(viewing && document.visibilityState === 'visible')) {
      const sender = isAdmin() ? 'Pelanggan' : 'Admin KWT';
      const preview = d.preview ? String(d.preview).slice(0, 80) : (d.text ? String(d.text).slice(0, 80) : (d.media ? 'Mengirim lampiran foto' : 'Pesan baru masuk'));
      notifyApp(`Pesan dari ${sender}`, preview, `chat-${d.customerId}`);
    }
    await loadChatSummary().catch(() => 0);
    if (viewing) {
      await openChat(S.chat.customerId, true, !!d.readReceipt).catch(() => 0);
    } else {
      softRender();
    }
  });
  S.es.addEventListener('typing', e => {
    if (!S.user) return;
    const d = JSON.parse(e.data);
    S.typingBy[d.customerId] = d.by;
    if (S.chat && S.chat.customerId === d.customerId) { S.typing = d.by; updateTyping(); }
    if (isAdmin() && S.screen === 'achats') softRender();
  });
  S.es.addEventListener('call', e => { if (S.user) onCallEvent(JSON.parse(e.data)); });
  S.es.addEventListener('open', () => { if (S.user) checkActiveCall(); });
  S.es.addEventListener('config', e => {
    const d = JSON.parse(e.data || '{}');
    if (d.qris) S.qris = d.qris;
    softRender();
  });
  if (S.user) checkActiveCall();
}

window.__onAppResume = () => { if (S.user) checkActiveCall(); softRender(); };
window.__onNotifPermChanged = () => softRender();
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.user) checkActiveCall(); });

window.addEventListener('offline', () => { S.online = false; softRender(); });
window.addEventListener('online', () => {
  S.online = true;
  toast('Koneksi tersambung, menyinkronkan data...');
  loadAll().then(() => { connectSSE(); softRender(); });
});

function softRender() {
  const skip = ['chat', 'achat', 'login', 'signup', 'forgot', 'editprofil', 'rate', 'kas', 'cart'];
  if (!isAdmin()) skip.push('order');
  if (skip.includes(S.screen)) return;
  if (document.getElementById('active-modal')) return;
  const ae = document.activeElement;
  if (ae && ['INPUT', 'TEXTAREA', 'SELECT'].includes(ae.tagName)) return;
  render();
}

function doLogout(silent) {
  if (S.token && !silent) api('/logout', 'POST').catch(() => 0);
  if (S.call) endCallUI('silent');
  closeModal();
  const lb = document.getElementById('lightbox');
  if (lb) lb.innerHTML = '';
  S.token = null; S.user = null;
  localStorage.removeItem('token');
  localStorage.removeItem('kwt_role');
  try { window.KwtNative?.clearAuth?.(); } catch {}
  try { sessionStorage.removeItem('kwt_route'); sessionStorage.removeItem('kwt_origin'); } catch {}
  S.origin = {};
  S.orders = []; S.chat = null; S.unread = 0; S.threads = []; S.attachOpen = false;
  S.cart = []; saveCart();
  document.body.classList.remove('admin');
  connectSSE();
  go('home');
  if (!silent) toast('Berhasil keluar dari akun');
}

// ---------------- RENDER ROOT ----------------
function notifCount() {
  return S.user && !isAdmin() ? S.orders.filter(o => (o.updated || o.ts) > S.notifSeen).length : 0;
}

function render() {
  const a = isAdmin();
  let scr = S.screen;
  const noNav = ['login', 'signup', 'forgot', 'chat', 'achat'].includes(scr);
  let out;
  try {
    const V = screens[scr] || (a ? screens.dash : screens.home);
    out = V();
  } catch (err) {
    console.error('[RENDER ERROR]', scr, err);
    scr = a ? 'dash' : 'home';
    S.screen = scr;
    out = (a ? screens.dash : screens.home)();
  }

  const nav = a
    ? [
        ['dash', ICO.dash, 'Dash', 'Dashboard'],
        ['produk', ICO.box, 'Produk', 'Kelola Produk'],
        ['order', ICO.order, 'Pesanan', 'Kelola Pesanan'],
        ['kas', ICO.wallet, 'Kas', 'Kelola Cashflow'],
        ['rekap', ICO.chart, 'Rekap', 'Rekap & Laporan'],
        ['achats', ICO.chat, 'Chat', 'Chat Pelanggan']
      ]
    : [
        ['home', ICO.home, 'Home', 'Home'],
        ['notif', ICO.notif, 'Notifikasi', 'Notifikasi'],
        ['ekatalog', ICO.bag, 'Ekatalog', 'E-Katalog'],
        ['profil', ICO.user, 'Profil', 'Profil']
      ];
  const tabSet = ['home', 'notif', 'ekatalog', 'profil'];
  const cartTab = tabSet.includes(S.origin.cart?.screen) ? S.origin.cart.screen : 'home';
  const detailTab = tabSet.includes(S.origin.detail?.screen) ? S.origin.detail.screen : 'ekatalog';
  const navOn = scr === 'achat' ? 'achats' : (scr === 'cart' ? cartTab : (scr === 'detail' ? detailTab : (scr === 'editprofil' || scr === 'odetail' || scr === 'rate' ? 'profil' : scr)));

  const navHtml = `<nav class="nav">
    ${a ? `<div class="sidebar-brand"><img src="${LOGO}" alt=""><div><div class="b" style="font-size:14px">Admin KWT</div><div class="mu" style="font-size:11px">Dusun Cepaka</div></div></div>` : ''}
    ${nav.map(([k, ic, sh, fl]) => `<button class="${navOn === k ? 'on' : ''}" data-go="${k}">
      <span class="ic-wrap">${ic}</span>
      <span class="lbl-short">${sh}</span><span class="lbl-full">${fl}</span>
      ${k === 'achats' && S.unread ? `<span class="badge">${S.unread}</span>` : ''}
      ${k === 'notif' && notifCount() ? `<span class="badge">${notifCount()}</span>` : ''}
    </button>`).join('')}
  </nav>`;

  const topNavHtml = !a && !noNav ? `<div class="top-nav">${nav.map(([k, ic, sh]) =>
    `<button class="${navOn === k ? 'on' : ''}" data-go="${k}">${ic}<span>${sh}</span>${k === 'notif' && notifCount() ? `<span class="badge">${notifCount()}</span>` : ''}</button>`
  ).join('')}</div>` : '';

  const cc = !a ? cartCount() : 0;
  const cartBtn = `<button class="sec icon-btn" data-go="cart" title="Keranjang Belanja" style="position:relative">${ICO.cart}${cc ? `<span class="badge tr">${cc}</span>` : ''}</button>`;
  const rightHeader = a
    ? `<button class="red-soft sm" data-act="logout">${ICO.logout} Keluar</button>`
    : `<div class="row" style="gap:6px;flex:none">${cartBtn}${S.user
        ? `<button class="sec icon-btn" data-go="chat" title="Chat Admin KWT" style="position:relative">${ICO.chat}${S.unread ? `<span class="badge tr">${S.unread}</span>` : ''}</button>`
        : `<button class="sm" data-go="login">Masuk</button>`}</div>`;

  const header = out.noHeader ? '' : `<header class="top">
    ${out.backTo === '__back' ? `<button class="sec icon-btn" data-act="goback">${ICO.back}</button>` : (out.backTo ? `<button class="sec icon-btn" data-go="${out.backTo}">${ICO.back}</button>` : `<img class="brand-logo" src="${LOGO}" alt="Logo KWT">`)}
    <h1>${esc(out.title || 'KWT Sejahtera')}<small>${out.sub || '<span class="live-dot"></span>Dusun Cepaka'}</small></h1>
    ${topNavHtml}
    ${rightHeader}
  </header>`;

  document.body.dataset.scr = scr;
  const netBanner = !S.online ? `<div class="net-banner"><span>Koneksi internet terputus — mencoba menyambung ulang...</span><button type="button" class="xs sec" data-act="syncnow">${ICO.refresh}</button></div>` : '';
  $app.innerHTML = `<div class="shell">
    ${a && (!noNav || scr === 'achat') ? navHtml : ''}
    <div class="pane">
      ${header}
      ${netBanner}
      ${out.fullBody ? out.html : `<main class="main">${out.html}</main>`}
      ${!a && !noNav ? navHtml : ''}
    </div>
  </div>`;
  out.after && out.after();
}

// ---------------- EVENT DELEGATION ----------------
document.addEventListener('click', async e => {
  const lb = document.getElementById('lightbox');
  if (e.target.closest('#lightbox')) { lb.innerHTML = ''; return; }
  if (e.target.matches('img.m')) { lb.innerHTML = `<img src="${e.target.src}" alt="Preview">`; return; }

  const t = e.target.closest('[data-go],[data-act]');
  if (!t) {
    if (S.attachOpen && !e.target.closest('.attach,.plus')) {
      S.attachOpen = false;
      document.querySelector('.attach')?.remove();
      document.querySelector('.compose .plus')?.classList.remove('open');
    }
    return;
  }
  if (['SELECT', 'TEXTAREA'].includes(t.tagName) || (t.tagName === 'INPUT' && t.type !== 'checkbox')) return;
  if (t.dataset.go) {
    e.preventDefault();
    const g = t.dataset.go;
    if (g === 'chat') {
      if (!S.user) return go('login');
      return openChat(S.user.id).then(() => go('chat'));
    }
    if (g === 'notif') { S.notifSeen = Date.now(); localStorage.setItem('notifSeen', S.notifSeen); }
    if (g === 'editprofil') S.returnOrder = null;
    if (g === 'achats') await loadChatSummary().catch(() => 0);
    return go(g, t.dataset.p ? JSON.parse(t.dataset.p) : {});
  }
  const fn = actions[t.dataset.act];
  if (fn) {
    e.stopPropagation();
    if (t.dataset.busy) return;
    const spinActs = ['login', 'sendotp', 'verifyotp', 'signup', 'sendreset', 'confirmreset', 'submitorder', 'uploadproof', 'saveprofile', 'addkas', 'submitrate', 'pickavatar', 'cam', 'media', 'resolvelink'];
    const showSpin = t.tagName === 'BUTTON' && spinActs.includes(t.dataset.act);
    const origHtml = showSpin ? t.innerHTML : null;
    t.dataset.busy = '1';
    if (showSpin) { t.disabled = true; t.innerHTML = `<span class="btn-spin"></span> Memproses...`; }
    try { await fn(t); } catch (er) { toast(er.message); }
    finally {
      delete t.dataset.busy;
      if (showSpin && document.contains(t)) { t.disabled = false; t.innerHTML = origHtml; }
    }
  }
});

document.addEventListener('input', e => {
  if (e.target.id === 'chat-input') sendTyping(!!e.target.value);
  if (e.target.id === 'q-search') {
    S.search = e.target.value;
    updateProductGrid();
  }
  if (e.target.id === 'adm-psearch') {
    S.adminProdSearch = e.target.value;
    updateAdminProdList();
  }
});

window.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset?.act === 'setstatus' || t.dataset?.act === 'orderchg') {
    Promise.resolve(actions[t.dataset.act](t)).catch(er => toast(er.message));
  }
  if (t.id === 'ep-lat' || t.id === 'ep-lng') {
    const la = v('ep-lat').trim(), lo = v('ep-lng').trim();
    if (la && lo && !isNaN(+la) && !isNaN(+lo)) moveEditPin(+la, +lo);
  }
});

// ---------------- CUSTOMER SCREENS ----------------
const screens = {};

function filteredProducts() {
  const q = S.search.trim().toLowerCase();
  let list = S.products.filter(p =>
    (S.catFilter === 'Semua' || p.category === S.catFilter) &&
    (!q || p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q) || (p.desc || '').toLowerCase().includes(q))
  );
  if (S.sort === 'cheap') list = list.slice().sort((a, b) => a.price - b.price);
  if (S.sort === 'rating') list = list.slice().sort((a, b) => (b.rating.avg || 0) - (a.rating.avg || 0));
  return list;
}

const skelGrid = (n = 4) => Array.from({ length: n }, () =>
  `<div class="skel-card"><div class="skel skel-thumb"></div><div class="skel skel-line"></div><div class="skel skel-line w60"></div><div class="skel skel-line w40"></div></div>`
).join('');

function prodCard(p) {
  const v = catVisual(p.category, p.name);
  const low = p.stock <= 5;
  return `<div class="p-card" data-go="detail" data-p='{"id":${p.id}}'>
    <div class="p-thumb ${v.cls}">
      ${p.image ? `<img src="${imgSrc(p.image)}" loading="lazy" decoding="async" onerror="this.style.display='none'" alt="${esc(p.name)}">` : `<span class="p-art">${v.art}</span>`}
      <span class="p-cat-tag">${esc(p.category)}</span>
      <span class="p-stock-tag ${low ? 'low' : ''}">${p.stock > 0 ? `Stok ${p.stock}` : 'Habis'}</span>
    </div>
    <div class="p-body">
      <div class="p-name">${esc(p.name)}</div>
      <div>${stars(p.rating.avg, p.rating.count)}</div>
      <div class="p-foot">
        <div><div class="p-price">${rp(p.price)}</div><div class="p-unit">/ ${esc(p.unit)}</div></div>
        <button class="q-add" data-act="addcart" data-id="${p.id}" title="Tambah ke keranjang" ${p.stock ? '' : 'disabled'}>+</button>
      </div>
    </div>
  </div>`;
}

function updateProductGrid() {
  const clr = document.getElementById('clr-search');
  if (clr) clr.style.display = S.search ? '' : 'none';
  const g = document.getElementById('prod-grid');
  if (!g) return;
  const list = filteredProducts();
  g.innerHTML = list.map(prodCard).join('') || `<div class="card c mu" style="grid-column:1/-1;padding:24px">Produk "${esc(S.search)}" tidak ditemukan.</div>`;
}

screens.home = () => {
  const cats = ['Semua', ...new Set(S.products.map(p => p.category))];
  const featured = filteredProducts().slice(0, 6);
  const activeOrders = S.orders.filter(o => !['Selesai', 'Dibatalkan'].includes(o.status)).length;
  return {
    title: 'KWT Sejahtera',
    html: `
      <div class="hero">
        <div class="hero-in">
          <img class="hero-logo" src="${LOGO}" alt="Logo KWT">
          <div class="sp">
            <span class="hero-tag">🌿 ${greeting()}${S.user ? ', ' + esc(S.user.name.split(' ')[0]) : ''}</span>
            <div class="hero-title">Kelompok Wanita Tani Sejahtera</div>
            <div class="hero-sub">Aneka olahan ikan, ayam &amp; bumbu siap saji khas Dusun Cepaka</div>
          </div>
        </div>
        <div class="hero-actions">
          <button class="h-pri" data-go="ekatalog">🛍️ Belanja Sekarang</button>
          ${S.user
            ? `<button class="h-sec" data-go="profil">🧾 Pesanan${activeOrders ? ` (${activeOrders})` : ''}</button>`
            : `<button class="h-sec" data-go="signup">✨ Buat Akun</button>`}
        </div>
      </div>

      <div class="search-wrap">
        ${ICO.search}
        <input id="q-search" value="${esc(S.search)}" placeholder="Cari lele marinasi, nila asap, ayam ungkep...">
        <button class="clr" id="clr-search" data-act="clrsearch" style="${S.search ? '' : 'display:none'}">✕</button>
      </div>

      <div class="tabs">
        ${cats.map(c => {
          const n = c === 'Semua' ? S.products.length : S.products.filter(p => p.category === c).length;
          return `<button class="${S.catFilter === c ? 'on' : ''}" data-act="cat" data-v="${esc(c)}">${esc(c)} <span class="cnt">${n}</span></button>`;
        }).join('')}
      </div>

      <div class="section-hd">
        <h2>Produk Pilihan</h2>
        <button class="ghost xs" data-go="ekatalog">Lihat semua →</button>
      </div>
      <div class="prod-grid" id="prod-grid">
        ${S.loading ? skelGrid(4) : (featured.map(prodCard).join('') || '<div class="card c col" style="grid-column:1/-1;padding:26px 16px"><div style="font-size:32px">🌿</div><div class="b">Katalog Produk Belum Tersedia</div><div class="mu">Produk hasil tani &amp; olahan KWT Sejahtera akan tampil di sini setelah ditambahkan oleh Admin.</div></div>')}
      </div>
      ${sponsor()}
    `
  };
};

screens.ekatalog = () => {
  const cats = ['Semua', ...new Set(S.products.map(p => p.category))];
  const list = filteredProducts();
  return {
    title: 'E-Katalog Produk',
    sub: `${S.products.length} produk tersedia`,
    html: `
      <div class="search-wrap">
        ${ICO.search}
        <input id="q-search" value="${esc(S.search)}" placeholder="Cari produk KWT...">
        <button class="clr" id="clr-search" data-act="clrsearch" style="${S.search ? '' : 'display:none'}">✕</button>
      </div>
      <div class="tabs">
        ${cats.map(c => {
          const n = c === 'Semua' ? S.products.length : S.products.filter(p => p.category === c).length;
          return `<button class="${S.catFilter === c ? 'on' : ''}" data-act="cat" data-v="${esc(c)}">${esc(c)} <span class="cnt">${n}</span></button>`;
        }).join('')}
      </div>
      <div class="row" style="gap:6px">
        <span class="mu" style="font-size:12px">Urutkan:</span>
        <button class="xs ${S.sort === 'default' ? '' : 'sec'}" data-act="sort" data-v="default">Terbaru</button>
        <button class="xs ${S.sort === 'cheap' ? '' : 'sec'}" data-act="sort" data-v="cheap">Termurah</button>
        <button class="xs ${S.sort === 'rating' ? '' : 'sec'}" data-act="sort" data-v="rating">★ Terbaik</button>
      </div>
      <div class="prod-grid" id="prod-grid">
        ${S.loading ? skelGrid(4) : (list.map(prodCard).join('') || '<div class="card c col" style="grid-column:1/-1;padding:26px 16px"><div style="font-size:32px">🛍️</div><div class="b">Belum Ada Produk</div><div class="mu">Produk akan muncul otomatis setelah ditambahkan oleh Admin KWT.</div></div>')}
      </div>
    `
  };
};

screens.cart = () => {
  const items = cartItems();
  const total = items.reduce((a, x) => a + x.p.price * x.qty, 0);
  const count = items.reduce((a, x) => a + x.qty, 0);
  return {
    title: 'Keranjang Belanja',
    sub: items.length ? `${count} item dipilih` : 'Belum ada produk dipilih',
    backTo: '__back',
    html: items.length ? `
      <div class="col">
        ${items.map(({ p, qty }) => {
          const vis = catVisual(p.category, p.name);
          return `<div class="card row" style="align-items:center">
            <div class="p-thumb ${vis.cls}" style="width:58px;height:58px;border-radius:12px;flex:none">
              ${p.image ? `<img src="${imgSrc(p.image)}" loading="lazy" decoding="async" onerror="this.style.display='none'" alt="">` : `<span style="font-size:24px">${vis.art}</span>`}
            </div>
            <div class="col sp" style="gap:3px">
              <div class="b" style="font-size:13.5px">${esc(p.name)}</div>
              <div class="mu">${rp(p.price)} / ${esc(p.unit)} • Stok ${p.stock}</div>
              <div class="row" style="margin-top:4px">
                <div class="stepper">
                  <button type="button" data-act="cartqty" data-id="${p.id}" data-d="-1">−</button>
                  <span class="val">${qty}</span>
                  <button type="button" data-act="cartqty" data-id="${p.id}" data-d="1">+</button>
                </div>
                <b class="sp" style="text-align:right;color:var(--pl)">${rp(p.price * qty)}</b>
              </div>
            </div>
            <button type="button" class="ghost xs" data-act="cartrm" data-id="${p.id}" title="Hapus">✕</button>
          </div>`;
        }).join('')}
      </div>
      <div class="card col" style="gap:8px">
        <div class="row b" style="font-size:16px"><span class="sp">Total Produk (${count})</span><span style="color:var(--pl)">${rp(total)}</span></div>
        <div class="mu">Ongkos kirim dihitung pada tahap checkout jika memilih pengantaran.</div>
        <button class="full" data-act="checkoutcart">🛍️ Lanjut Checkout (${count} item)</button>
        <button class="red-soft sm full" data-act="cartclear">Kosongkan Keranjang</button>
      </div>
    ` : `<div class="card c col" style="padding:28px 16px;gap:10px">
      <div style="font-size:34px">🛒</div>
      <div class="b" style="font-size:16px">Keranjang Masih Kosong</div>
      <div class="mu">Tambahkan beberapa produk dari E-Katalog untuk memesan sekaligus dalam 1× ongkir.</div>
      <button class="full" data-go="ekatalog">Lihat E-Katalog</button>
    </div>`
  };
};

screens.detail = () => {
  const p = S.products.find(x => x.id === S.params.id);
  if (!p) return { title: 'Detail Produk', backTo: 'ekatalog', html: '<div class="card c mu">Produk tidak ditemukan</div>' };
  const vis = catVisual(p.category, p.name);
  const stockPct = Math.min(100, Math.round((p.stock / 40) * 100));
  return {
    title: 'Detail Produk',
    sub: p.category,
    backTo: '__back',
    html: `
      <div class="card col" style="padding:0;overflow:hidden">
        <div class="p-thumb ${vis.cls}" style="height:180px">
          ${p.image ? `<img src="${imgSrc(p.image)}" class="m" decoding="async" style="max-height:180px;border-radius:0;margin:0" onerror="this.style.display='none'" alt="${esc(p.name)}">` : `<span class="p-art" style="font-size:66px">${vis.art}</span>`}
          <span class="p-cat-tag">${esc(p.category)}</span>
          <span class="p-stock-tag ${p.stock <= 5 ? 'low' : ''}">Stok ${p.stock} ${esc(p.unit)}</span>
        </div>
        <div class="col" style="padding:16px;gap:10px">
          <div class="row" style="align-items:flex-start">
            <div class="sp">
              <div class="b" style="font-size:18px;line-height:1.25">${esc(p.name)}</div>
              <div style="margin-top:4px">${stars(p.rating.avg, p.rating.count)}</div>
            </div>
            <div style="text-align:right">
              <div class="b" style="font-size:18px;color:var(--pl)">${rp(p.price)}</div>
              <div class="mu">/ ${esc(p.unit)}</div>
            </div>
          </div>
          <p style="color:var(--tx2);font-size:13.5px">${esc(p.desc || 'Produk unggulan hasil Kelompok Wanita Tani Sejahtera Dusun Cepaka.')}</p>
          <div class="col" style="gap:4px">
            <div class="row"><span class="mu sp">Ketersediaan stok</span><span class="b" style="font-size:12px">${p.stock} ${esc(p.unit)}</span></div>
            <div class="bar-track"><div class="bar-fill ${p.stock <= 5 ? 'red' : ''}" style="width:${stockPct}%"></div></div>
          </div>
          <div class="row" style="padding-top:6px;border-top:1px solid var(--bd);flex-wrap:wrap">
            <div class="stepper">
              <button data-act="dq" data-v="-1">−</button>
              <span class="val" id="dq-val">${S.detailQty}</span>
              <button data-act="dq" data-v="1">+</button>
            </div>
            <button class="sec sm" data-act="addcartdetail" data-id="${p.id}" ${p.stock ? '' : 'disabled'}>+ Keranjang</button>
            <button class="sp" data-act="orderdetail" data-id="${p.id}" ${p.stock ? '' : 'disabled'}>
              Pesan • <span id="dq-tot">${rp(p.price * S.detailQty)}</span>
            </button>
          </div>
        </div>
      </div>

      <div class="section-hd">
        <h2>Ulasan Pembeli (${p.reviews.length})</h2>
        ${p.rating.count ? `<span class="stars">★ ${p.rating.avg} / 5.0</span>` : ''}
      </div>
      ${p.reviews.map(r => `<div class="card row" style="align-items:flex-start">
        <img class="av" style="width:36px;height:36px" src="${defAv(r.user)}" alt="">
        <div class="col sp" style="gap:3px">
          <div class="row"><b class="sp">${esc(r.user)}</b><span class="stars">${'★'.repeat(r.stars)}${'☆'.repeat(5 - r.stars)}</span></div>
          <div style="color:var(--tx2);font-size:13px">${esc(r.text || 'Produk bagus dan sesuai.')}</div>
        </div>
      </div>`).join('') || '<div class="card c mu">Belum ada ulasan. Jadilah pembeli pertama yang memberi penilaian!</div>'}
    `
  };
};

function notifPermState() {
  if (IS_APP) {
    try {
      if (typeof window.KwtNative?.isNotifEnabled === 'function') {
        return window.KwtNative.isNotifEnabled() ? 'granted' : 'denied';
      }
    } catch {}
    return 'granted';
  }
  if (!('Notification' in window)) return 'unsupported';
  return Notification.permission;
}
function notifStatusCard(onlyIfMissing = false) {
  const st = notifPermState();
  if (st === 'unsupported') return '';
  if (onlyIfMissing && st === 'granted') return '';
  if (st === 'granted') {
    return `<div class="card row" style="gap:10px">
      <div style="font-size:19px">🔔</div>
      <div class="sp">
        <div class="b" style="font-size:13px">Notifikasi Aktif</div>
        <div class="mu" style="font-size:11.5px">Panggilan, chat, dan status pesanan tampil otomatis.</div>
      </div>
      <button type="button" class="xs sec" data-act="testnotif">Tes</button>
    </div>`;
  }
  const title = IS_APP
    ? 'Izin notifikasi APK belum aktif'
    : (st === 'denied' ? 'Notifikasi browser diblokir' : 'Aktifkan notifikasi');
  const desc = IS_APP
    ? 'Aktifkan di Pengaturan HP agar dering telepon, chat, dan pesanan muncul.'
    : (st === 'denied' ? 'Izinkan notifikasi di pengaturan situs browser agar telepon & chat muncul.' : 'Supaya panggilan masuk, chat, dan pesanan tampil otomatis.');
  const btn = IS_APP
    ? '<button type="button" class="xs" data-act="enablenotif">Aktifkan</button>'
    : (st === 'default' ? '<button type="button" class="xs" data-act="enablenotif">Aktifkan</button>' : '');
  return `<div class="card row" style="gap:10px;background:var(--ps);border-color:rgba(5,150,105,.25)">
    <div style="font-size:20px">🔔</div>
    <div class="sp">
      <div class="b" style="font-size:13px">${title}</div>
      <div class="mu" style="font-size:12px">${desc}</div>
    </div>
    ${btn}
  </div>`;
}
screens.notif = () => ({
  title: 'Notifikasi',
  sub: 'Update pesanan realtime',
  html: !S.user
    ? guestBox('Masuk untuk melihat notifikasi status pesanan Anda secara realtime.')
    : notifStatusCard(false) + (S.orders.map(o => `<div class="card tap row" data-go="odetail" data-p='{"id":"${o.id}"}'>
        <div class="st-ic" style="width:40px;height:40px;border-radius:12px;display:grid;place-items:center;background:var(--ps);font-size:18px;flex:none">🧾</div>
        <div class="sp">
          <div class="row"><b class="sp">${o.id}</b><span class="pill ${stCls(o.status)}">${o.status}</span></div>
          <div style="font-size:13px;margin-top:2px">${esc(o.product)} ×${o.qty} • <b>${rp(o.total)}</b></div>
          <div class="mu" style="font-size:11.5px;margin-top:2px">${new Date(o.ts).toLocaleString('id-ID')}</div>
        </div>
      </div>`).join('') || '<div class="card c col" style="padding:28px"><div style="font-size:34px">🔔</div><div class="b">Belum ada notifikasi</div><div class="mu">Pesanan Anda akan muncul di sini otomatis.</div><button class="sm" data-go="ekatalog">Mulai Belanja</button></div>')
});

function guestBox(msg = 'Buat akun untuk memesan produk, melacak pesanan, dan chat langsung dengan Admin KWT.') {
  return `<div class="card col c" style="padding:24px 18px;gap:10px">
    <img src="${LOGO}" style="width:68px;height:68px;border-radius:50%;background:#fff;padding:3px;margin:0 auto" alt="">
    <div class="b" style="font-size:16px">Belum Masuk ke Akun</div>
    <div class="mu">${esc(msg)}</div>
    <button class="full" data-go="signup">✨ Daftar Akun Baru</button>
    <button class="google-btn full" data-act="google">
      <svg width="18" height="18" viewBox="0 0 24 24"><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/></svg>
      Daftar / Masuk dengan Google
    </button>
    <button class="sec full" data-go="login">Sudah punya akun? Masuk</button>
  </div>`;
}

screens.profil = () => {
  if (!S.user) return { title: 'Profil', html: guestBox() + sponsor('sm') };
  const u = S.user;
  const f = {
    semua: () => true,
    berjalan: o => !['Selesai', 'Dibatalkan'].includes(o.status),
    selesai: o => o.status === 'Selesai',
    dibatalkan: o => o.status === 'Dibatalkan'
  }[S.filter];
  const nRun = S.orders.filter(o => !['Selesai', 'Dibatalkan'].includes(o.status)).length;
  const nDone = S.orders.filter(o => o.status === 'Selesai').length;
  return {
    title: 'Profil Saya',
    html: `
      <div class="prof-hero">
        <div class="row">
          ${avatar(u, 'lg')}
          <div class="col sp" style="gap:2px">
            <div class="b" style="font-size:17px">${esc(u.name)}</div>
            <div class="mu">@${esc(u.username)}</div>
            <span class="id-chip" data-act="copyid" title="Salin ID Pelanggan">🆔 ${u.id} • Salin</span>
          </div>
        </div>
        <div class="mini-stats">
          <div class="mini-stat"><b>${S.orders.length}</b><span>Total</span></div>
          <div class="mini-stat"><b style="color:var(--bll)">${nRun}</b><span>Berjalan</span></div>
          <div class="mini-stat"><b style="color:var(--pl)">${nDone}</b><span>Selesai</span></div>
        </div>
      </div>

      <div class="card col" style="gap:9px">
        <div class="row" style="align-items:flex-start"><span style="font-size:15px">📍</span><div class="sp"><div class="prof-info">${esc(u.address || 'Alamat belum diatur')}</div>${u.lat != null ? `<div class="mu">Titik GMap: ${(+u.lat).toFixed(5)}, ${(+u.lng).toFixed(5)}</div>` : ''}</div></div>
        <div class="row"><span style="font-size:15px">📱</span><span class="sp prof-info">${esc(u.phone || 'No. HP belum diisi')}</span></div>
        <div class="row"><span style="font-size:15px">✉️</span><span class="sp prof-info">${esc(u.email || '-')}</span></div>
        <div class="grid2" style="margin-top:4px">
          <button class="sec sm" data-go="editprofil">✏️ Edit Profil</button>
          <button class="blue sm" data-go="chat">💬 Chat Admin${S.unread ? ` (${S.unread})` : ''}</button>
        </div>
      </div>
      ${notifStatusCard(true)}

      <div class="section-hd"><h2>Riwayat Pesanan</h2></div>
      <div class="tabs">
        ${[['semua', 'Semua'], ['berjalan', 'Berjalan'], ['selesai', 'Selesai'], ['dibatalkan', 'Dibatalkan']].map(([k, lb]) =>
          `<button class="${S.filter === k ? 'on' : ''}" data-act="filter" data-v="${k}">${lb}</button>`
        ).join('')}
      </div>
      ${S.orders.filter(f).map(o => `<div class="card tap col" style="gap:6px" data-go="odetail" data-p='{"id":"${o.id}"}'>
        <div class="row"><b class="sp">${o.id}</b><span class="pill ${stCls(o.status)}">${o.status}</span></div>
        <div class="row"><div class="sp b" style="font-size:14px">${esc(o.product)} ×${o.qty}</div><b style="color:var(--pl)">${rp(o.total)}</b></div>
        <div class="row"><span class="mu sp">${new Date(o.ts).toLocaleString('id-ID')}</span><span class="mu" style="font-size:11.5px">Lihat rincian →</span></div>
      </div>`).join('') || '<div class="card c mu" style="padding:20px">Belum ada pesanan pada kategori ini.</div>'}

      <button class="red-soft full" data-act="logout">${ICO.logout} Keluar (Logout)</button>
      ${sponsor('sm')}
    `
  };
};

screens.odetail = () => {
  const o = S.orders.find(x => x.id === S.params.id);
  if (!o) return { title: 'Rincian Pesanan', backTo: isAdmin() ? 'order' : 'profil', html: '<div class="card c mu">Pesanan tidak ditemukan</div>' };
  const steps = ['Menunggu Konfirmasi', 'Diproses', 'Siap Diambil / Diantar', 'Selesai'];
  const idx = steps.indexOf(o.status);
  return {
    title: 'Rincian Pesanan',
    sub: o.id,
    backTo: isAdmin() ? 'order' : 'profil',
    html: `
      <div class="card col" style="gap:10px">
        <div class="row"><b class="sp" style="font-size:16px">${o.id}</b><span class="pill ${stCls(o.status)}">${o.status}</span></div>
        ${o.status === 'Dibatalkan'
          ? '<div class="pill r" style="justify-content:center;padding:8px">Pesanan ini telah dibatalkan</div>'
          : `<div class="timeline">${steps.map((s, i) => {
              const cls = i < idx ? 'done' : i === idx ? 'cur' : '';
              const short = ['Konfirmasi', 'Diproses', 'Siap/Antar', 'Selesai'][i];
              return `<div class="t-step ${cls}"><div class="t-dot">${i < idx ? '✓' : i + 1}</div><div class="t-lbl">${short}</div></div>`;
            }).join('')}</div>`}
      </div>

      <div class="card col" style="gap:6px">
        ${Array.isArray(o.items) && o.items.length > 1
          ? `<div class="b" style="font-size:14.5px">Rincian Produk (${o.items.length} menu)</div>
             ${o.items.map(it => `<div class="row" style="font-size:13px"><span class="sp">${esc(it.name)} ×${it.qty}</span><span>${rp(it.price * it.qty)}</span></div>`).join('')}`
          : `<div class="b" style="font-size:15px">${esc(o.product)} ×${o.qty}</div>`}
        <div class="mu">${o.delivery === 'ambil' ? '🏪 Ambil di Tempat Produksi KWT' : `🛵 Diantar (${o.distanceKm} km)`} • ${o.payment === 'qris' ? '📱 Non-Tunai / QRIS' : '💵 Tunai'}</div>
        <div class="mu">📍 ${esc(o.address)}</div>
        <div style="border-top:1px solid var(--bd);margin:4px 0"></div>
        <div class="row"><span class="mu sp">Subtotal (${o.qty} item)</span><span>${rp(o.subtotal)}</span></div>
        <div class="row"><span class="mu sp">Ongkos Kirim</span><span>${rp(o.deliveryFee)}</span></div>
        <div class="row b" style="font-size:16px"><span class="sp">Total Bayar</span><span style="color:var(--pl)">${rp(o.total)}</span></div>
      </div>

      ${o.payment === 'qris' && o.status !== 'Dibatalkan' ? `<div class="qris-box">
        <div class="qris-head"><span class="qris-badge">QRIS</span><span style="font-size:12px;font-weight:700">${esc(S.qris?.name || 'KWT Sejahtera Cepaka')}</span></div>
        ${o.status === 'Menunggu Konfirmasi' ? (
          S.qris?.image
            ? `<img class="m" src="${imgSrc(S.qris.image)}" decoding="async" style="max-width:210px;max-height:240px;border-radius:10px;border:1px solid var(--bd);cursor:zoom-in" alt="QRIS Toko">
               <div class="row" style="justify-content:center;gap:8px;flex-wrap:wrap">
                 <span style="font-size:14px;font-weight:800;color:var(--pl)">${rp(o.total)}</span>
                 <button type="button" class="xs sec" data-act="copyamount" data-v="${o.total}">📋 Salin Nominal</button>
               </div>
               <div class="mu" style="font-size:11.5px">Ketuk gambar QRIS untuk memperbesar / scan, lalu upload bukti transfer.</div>`
            : `<div style="font-size:12.5px;color:#475569;padding:6px 0">Kode QRIS toko belum diunggah Admin. Silakan hubungi Admin lewat chat untuk info pembayaran QRIS atau upload bukti transfer.</div>
               <button type="button" class="blue sm" data-act="chatorder" data-id="${o.id}">💬 Minta QRIS via Chat Admin</button>`
        ) : ''}
        ${o.paymentProof
          ? `<div class="pill" style="margin:2px auto">✓ Bukti pembayaran QRIS terkirim</div>
             <img class="m" src="${imgSrc(o.paymentProof)}" decoding="async" style="max-height:190px;border-radius:10px;cursor:zoom-in;margin:4px auto" alt="Bukti QRIS">
             ${o.status !== 'Selesai' ? `<button type="button" class="sec sm" data-act="uploadproof" data-id="${o.id}">🔄 Ganti Foto Bukti</button>` : ''}`
          : (o.status !== 'Selesai' ? `<button type="button" class="full sm" data-act="uploadproof" data-id="${o.id}">📷 Upload Bukti Bayar QRIS</button>` : '')}
      </div>` : ''}

      ${o.rating ? `<div class="card row"><span class="sp">Penilaian Anda</span><span class="stars">${'★'.repeat(o.rating)}</span></div>` : ''}

      <div class="col">
        <button class="sec full" data-act="receipt" data-id="${o.id}">🧾 Lihat / Cetak Struk</button>
        ${isAdmin() ? '' : `<button class="blue full" data-act="chatorder" data-id="${o.id}">💬 Chat dengan Admin KWT</button>`}
        ${!isAdmin() && o.status === 'Menunggu Konfirmasi' ? `<button class="red-soft full" data-act="cancelorder" data-id="${o.id}">✕ Batalkan Pesanan</button>` : ''}
        ${!isAdmin() && o.status === 'Selesai' && !o.rating ? `<button class="full" data-go="rate" data-p='{"id":"${o.id}"}'>★ Beri Penilaian Pesanan</button>` : ''}
        ${!isAdmin() ? `<button class="sec full" data-act="reorder" data-id="${o.id}">🔄 Pesan Lagi</button>` : ''}
      </div>
    `
  };
};

screens.rate = () => {
  const labels = ['', 'Sangat Kurang', 'Kurang', 'Cukup Baik', 'Bagus', 'Sangat Puas!'];
  const tags = ['Produk segar!', 'Rasa enak & gurih', 'Pengantaran cepat', 'Kemasan rapi', 'Penjual ramah'];
  return {
    title: 'Beri Penilaian',
    sub: S.params.id,
    backTo: 'profil',
    html: `<div class="card col c" style="gap:10px">
      <div class="b" style="font-size:16px">Bagaimana pengalaman belanja Anda?</div>
      <div class="star-picker" id="starrow">${[1, 2, 3, 4, 5].map(i => `<button type="button" class="${i <= S.rev ? 'lit' : ''}" data-act="star" data-v="${i}">★</button>`).join('')}</div>
      <div class="pill" id="star-lbl" style="margin:0 auto">${labels[S.rev]}</div>
      <div class="tabs" style="justify-content:center;flex-wrap:wrap">${tags.map(tg => `<button type="button" class="xs sec" data-act="addtag" data-v="${esc(tg)}">+ ${esc(tg)}</button>`).join('')}</div>
      <textarea id="rv" rows="3" placeholder="Tulis ulasan Anda untuk membantu pembeli lain..."></textarea>
      <button class="full" data-act="submitrate">Kirim Penilaian</button>
    </div>`
  };
};

screens.orderForm = () => {
  const u = S.user;
  if (!u) return screens.login();
  const fromCart = !!S.params.fromCart;
  const cItems = fromCart ? cartItems() : [];
  if (fromCart && !cItems.length) return screens.cart();
  const p = !fromCart ? S.products.find(x => x.id === (S.params.id || S.products[0]?.id)) : null;
  if (!fromCart && !p) return { title: 'Form Pemesanan', backTo: 'ekatalog', html: '<div class="card c mu">Produk belum tersedia</div>' };
  const d = S.params.draft || {};
  const delivery = d.delivery || 'ambil';
  const qty = !fromCart ? Math.min(p.stock || 1, Math.max(1, d.qty || 1)) : 1;
  const payment = d.payment || 'tunai';
  const dKey = u.lat != null && u.lng != null ? `${u.lat},${u.lng}` : '';
  const cachedDist = S.routeDist && S.routeDist.key === dKey ? S.routeDist : null;
  const km = delivery === 'diantar' && u.lat != null ? (cachedDist ? cachedDist.km : hav(S.kwt.lat, S.kwt.lng, u.lat, u.lng)) : 0;
  const distSrc = cachedDist?.source || 'garis_lurus';
  const fee = delivery === 'ambil' ? 0 : (cachedDist ? cachedDist.fee : fee_(km));
  const subtotal = fromCart ? cItems.reduce((a, x) => a + x.p.price * x.qty, 0) : p.price * qty;
  const total = subtotal + fee;

  return {
    title: 'Form Pemesanan',
    backTo: fromCart ? 'cart' : 'ekatalog',
    html: `
      ${fromCart ? `<div class="card col" style="gap:6px">
        <div class="row"><b class="sp">Ringkasan Keranjang (${cItems.reduce((a, x) => a + x.qty, 0)} item)</b><button type="button" class="xs sec" data-go="cart">Ubah</button></div>
        ${cItems.map(x => `<div class="row" style="font-size:13px"><span class="sp">${esc(x.p.name)} ×${x.qty}</span><b>${rp(x.p.price * x.qty)}</b></div>`).join('')}
        <label style="margin-top:4px">Nama Pemesan</label>
        <input value="${esc(u.name)}" disabled>
      </div>` : `<div class="card col">
        <label style="margin-top:0">Pilih Produk</label>
        <select id="o-prod" data-act="orderchg">${S.products.map(x => `<option value="${x.id}" ${x.id === p.id ? 'selected' : ''}>${esc(x.name)} — ${rp(x.price)} (stok ${x.stock})</option>`).join('')}</select>
        <div class="row" style="margin-top:6px">
          <div class="sp"><div class="b">Jumlah (${esc(p.unit)})</div><div class="mu">${rp(p.price)} / ${esc(p.unit)}</div></div>
          <div class="stepper">
            <button type="button" data-act="oqty" data-v="-1">−</button>
            <span class="val">${qty}</span>
            <button type="button" data-act="oqty" data-v="1">+</button>
          </div>
          <input type="hidden" id="o-qty" value="${qty}">
        </div>
        <label>Nama Pemesan</label>
        <input value="${esc(u.name)}" disabled>
      </div>`}

      <div class="card col">
        <div class="b">Metode Pengambilan</div>
        <div class="choice-grid">
          <button type="button" class="choice ${delivery === 'ambil' ? 'on' : ''}" data-act="setdel" data-v="ambil">
            <span class="c-ic">🏪</span><span class="c-t">Ambil di Tempat</span><span class="c-s">Gratis (Rp 0)</span>
          </button>
          <button type="button" class="choice ${delivery === 'diantar' ? 'on' : ''}" data-act="setdel" data-v="diantar">
            <span class="c-ic">🛵</span><span class="c-t">Diantar</span><span class="c-s">Sesuai jarak GMap</span>
          </button>
        </div>
        ${delivery === 'diantar' ? `
          <div style="margin-top:6px;padding:10px;border-radius:12px;background:var(--bg2);border:1px solid var(--bd)">
            <div class="row"><span class="b sp" style="font-size:13px">📍 Alamat Pengantaran</span><button type="button" class="xs sec" data-act="editaddr">Ubah</button></div>
            <div class="mu" style="margin-top:3px;color:var(--tx2)">${esc(u.address || 'Alamat belum diisi')}</div>
            ${u.lat != null
              ? `<iframe class="map" style="margin-top:8px" src="https://maps.google.com/maps?q=${u.lat},${u.lng}&z=16&output=embed"></iframe>
                 <div class="row" style="margin-top:6px;flex-wrap:wrap" id="o-dist-row">
                   <span class="pill b" id="o-dist-pill">Jarak ${distSrc === 'jalan' ? 'jalan ' : '±'}${km} km</span>
                   <span class="pill" id="o-fee-pill">Ongkir ${rp(fee)}</span>
                   <button type="button" class="xs sec" data-act="openmap" data-lat="${u.lat}" data-lng="${u.lng}">🗺️ Cek Rute ↗</button>
                 </div>`
              : '<div class="err" style="margin-top:6px">Titik lokasi GMap belum diatur.</div><button type="button" class="sm full" style="margin-top:6px" data-act="editaddr">📍 Atur Alamat &amp; Titik GMap Sekarang</button>'}
          </div>
          <div class="mu" style="font-size:11.5px">Tarif: 0–1 km Rp 2.000 • &gt;1–3 km Rp 5.000 • &gt;3–5 km Rp 8.000 • &gt;5 km +Rp 2.000/km</div>
        ` : ''}
      </div>

      <div class="card col">
        <div class="b">Metode Pembayaran</div>
        <div class="choice-grid">
          <button type="button" class="choice ${payment === 'tunai' ? 'on' : ''}" data-act="setpay" data-v="tunai">
            <span class="c-ic">💵</span><span class="c-t">Tunai / COD</span><span class="c-s">Bayar saat terima</span>
          </button>
          <button type="button" class="choice ${payment === 'qris' ? 'on' : ''}" data-act="setpay" data-v="qris">
            <span class="c-ic">📱</span><span class="c-t">Non-Tunai / QRIS</span><span class="c-s">Scan QR otomatis</span>
          </button>
        </div>
      </div>

      <div class="card col" style="gap:6px">
        <div class="row"><span class="mu sp">Subtotal</span><span>${rp(subtotal)}</span></div>
        <div class="row"><span class="mu sp">Ongkos Kirim</span><span id="o-fee-val">${rp(fee)}</span></div>
        <div class="row b" style="font-size:17px;padding-top:4px;border-top:1px solid var(--bd)"><span class="sp">Total</span><span id="o-tot-val" style="color:var(--pl)">${rp(total)}</span></div>
        <div class="err" id="oerr"></div>
        <button class="full" data-act="submitorder">✓ Konfirmasi Pesanan</button>
      </div>
    `,
    after() {
      if (delivery === 'diantar' && u.lat != null && !cachedDist) {
        api(`/map/distance?lat=${u.lat}&lng=${u.lng}`).then(r => {
          S.routeDist = { key: dKey, ...r };
          const dp = document.getElementById('o-dist-pill'), fp = document.getElementById('o-fee-pill'), fv = document.getElementById('o-fee-val'), tv = document.getElementById('o-tot-val');
          if (dp) dp.textContent = `Jarak ${r.source === 'jalan' ? 'jalan ' : '±'}${r.km} km`;
          if (fp) fp.textContent = `Ongkir ${rp(r.fee)}`;
          if (fv) fv.textContent = rp(r.fee);
          if (tv) tv.textContent = rp(subtotal + r.fee);
        }).catch(() => 0);
      }
    }
  };
};

screens.editprofil = () => {
  const u = S.user;
  if (!u) return screens.login();
  return {
    title: 'Edit Profil',
    sub: 'Alamat otomatis tersinkron ke pemesanan',
    backTo: S.returnOrder ? '__back' : 'profil',
    html: `<div class="card col">
      <div class="c" style="margin-bottom:4px">
        <img class="av lg" id="ep-av" src="${u.avatar ? imgSrc(u.avatar) : defAv(u.name)}" referrerpolicy="no-referrer" decoding="async" onerror="this.onerror=null;this.src='${defAv(u.name)}'" alt=""><br>
        <button type="button" class="sec sm" data-act="pickavatar" style="margin-top:8px">📷 Ganti Foto Profil</button>
      </div>
      <label>Username</label><input id="ep-un" value="${esc(u.username)}">
      <label>Nama Lengkap</label><input id="ep-nm" value="${esc(u.name)}">
      <label>No. HP / WhatsApp</label><input id="ep-ph" value="${esc(u.phone)}" placeholder="08xx-xxxx-xxxx">
      <label>Email</label><input id="ep-em" type="email" value="${esc(u.email)}">
      <label>Alamat Pemesanan</label><textarea id="ep-ad" rows="2" spellcheck="false" placeholder="Nama jalan, RT/RW, patokan rumah...">${esc(u.address)}</textarea>

      <label>Titik Lokasi Google Maps</label>
      <div class="tabs">
        ${PRESET_LOCS.map((l, idx) => `<button type="button" class="xs sec" data-act="presetloc" data-i="${idx}">📍 ${esc(l.label)}</button>`).join('')}
      </div>
      <button type="button" class="sec sm" data-act="mylocation">🎯 Deteksi Lokasi GPS Saya</button>
      <div class="row" style="gap:6px">
        <input id="ep-link" placeholder="Tempel link Google Maps (maps.app.goo.gl / koordinat)">
        <button type="button" class="sm blue" data-act="resolvelink" style="flex:none">Baca</button>
      </div>
      <div id="ep-mapwrap"></div>
      <div class="row" id="ep-dist" style="gap:6px;flex-wrap:wrap"></div>
      <div class="row" style="margin-top:2px">
        <input id="ep-lat" placeholder="Latitude" value="${u.lat ?? ''}">
        <input id="ep-lng" placeholder="Longitude" value="${u.lng ?? ''}">
      </div>
      <div class="err" id="eperr"></div>
      <button class="full" data-act="saveprofile">💾 Simpan Perubahan</button>
    </div>`,
    after() {
      initEditMap(u.lat, u.lng);
      const lk = document.getElementById('ep-link');
      if (lk) {
        lk.onkeydown = ev => { if (ev.key === 'Enter') { ev.preventDefault(); actions.resolvelink().catch(e => toast(e.message)); } };
        lk.onpaste = () => setTimeout(() => { if (v('ep-link').trim()) actions.resolvelink().catch(() => 0); }, 80);
      }
    }
  };
};

// ---------------- UNIFIED LOGIN & SIGNUP ----------------
screens.login = () => ({
  noHeader: true,
  fullBody: true,
  html: `<div class="auth-wrap">
    <div class="auth-card">
      <img class="auth-logo" src="${LOGO}" alt="Logo KWT">
      <h2 class="c" style="font-size:18px;font-weight:800">Masuk ke Akun</h2>
      <div class="mu c">E-Katalog KWT Sejahtera • Dusun Cepaka</div>
      <label>Username atau Email</label>
      <input id="l-un" autocomplete="username" placeholder="Masukkan username / email">
      <label>Password</label>
      <div class="pw-wrap">
        <input id="l-pw" type="password" autocomplete="current-password" placeholder="Masukkan password">
        <button type="button" class="pw-eye" data-act="togglepw" data-for="l-pw" title="Tampilkan password">${ICO.eye}</button>
      </div>
      <div style="text-align:right;margin-top:2px"><a href="#" data-go="forgot" style="font-size:12px;font-weight:600">Lupa password?</a></div>
      <div class="err" id="lerr"></div>
      <button class="full" data-act="login">Masuk</button>
      <div class="divider">atau</div>
      <button type="button" class="google-btn full" data-act="google">
        <svg width="18" height="18" viewBox="0 0 24 24"><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/></svg>
        Lanjutkan dengan Google
      </button>
      <div class="c mu" style="margin-top:8px">Belum punya akun? <a href="#" data-go="signup"><b>Daftar di sini</b></a></div>
      <div class="c mu"><a href="#" data-go="home">← Kembali ke Beranda</a></div>
    </div>
    ${sponsor()}
  </div>`,
  after() {
    document.getElementById('l-pw')?.addEventListener('keydown', e => { if (e.key === 'Enter') actions.login(); });
  }
});

screens.signup = () => {
  const s = S.signup;
  return {
    noHeader: true,
    fullBody: true,
    html: `<div class="auth-wrap">
      <div class="auth-card">
        <img class="auth-logo" src="${LOGO}" alt="Logo KWT" style="width:74px;height:74px">
        <h2 class="c" style="font-size:18px;font-weight:800">Buat Akun Pelanggan</h2>
        <button type="button" class="google-btn full" data-act="google" style="margin-top:6px">
          <svg width="18" height="18" viewBox="0 0 24 24"><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/></svg>
          Daftar Langsung dengan Google
        </button>
        <div class="divider">atau daftar manual</div>
        <div class="grid2">
          <div><label>Username</label><input id="s-un" placeholder="dewi.kwt"></div>
          <div><label>No. WhatsApp</label><input id="s-ph" placeholder="08xx-xxxx"></div>
        </div>
        <label>Nama Lengkap</label><input id="s-nm" placeholder="Contoh: Ibu Siti Aminah">
        <label>Email &amp; Verifikasi OTP</label>
        <div class="row">
          <input id="s-em" type="email" placeholder="nama@email.com" value="${esc(s.email || '')}" ${s.verified ? 'disabled' : ''}>
          <button type="button" id="btn-sendotp" class="sm ${s.verified ? '' : 'blue'}" data-act="sendotp" ${s.cooldown > 0 || s.verified ? 'disabled' : ''}>
            ${s.verified ? '✓ Aktif' : s.cooldown > 0 ? s.cooldown + 's' : 'Kirim OTP'}
          </button>
        </div>
        ${s.otpSent && !s.verified ? `
          ${s.delivery === 'email'
            ? `<div class="otp-banner"><div>📩 Kode OTP telah dikirim ke <b>${esc(s.email)}</b>. Periksa kotak masuk atau folder spam.</div></div>`
            : `<div class="otp-banner"><div>📩 Kode Verifikasi OTP: <b style="font-size:14px;color:var(--bll);letter-spacing:2px">${s.otpCode}</b></div><button type="button" class="xs sec" data-act="fillotp">Isi Otomatis</button></div>`}
          <div class="row">
            <input id="s-otp" maxlength="6" inputmode="numeric" placeholder="Masukkan 6 digit OTP" style="letter-spacing:4px;font-weight:700;text-align:center">
            <button type="button" class="sm" data-act="verifyotp">Verifikasi</button>
          </div>
        ` : ''}
        ${s.verified ? '<div class="pill" style="width:fit-content">✓ Email terverifikasi via OTP</div>' : ''}
        <div class="grid2">
          <div><label>Password</label><input id="s-pw" type="password" placeholder="Min. 6 karakter"></div>
          <div><label>Ulangi Password</label><input id="s-pw2" type="password" placeholder="Ulangi"></div>
        </div>
        <label style="display:flex;align-items:center;gap:8px;font-weight:500;cursor:pointer;margin-top:8px">
          <input type="checkbox" id="s-tos" style="width:18px;height:18px;accent-color:var(--p)">
          <span>Saya menyetujui syarat &amp; ketentuan layanan E-Katalog KWT</span>
        </label>
        <div class="err" id="serr"></div>
        <button class="full" data-act="signup">Daftar Akun</button>
        <div class="c mu" style="margin-top:6px">Sudah punya akun? <a href="#" data-go="login"><b>Masuk</b></a> • <a href="#" data-go="home">Beranda</a></div>
      </div>
    </div>`
  };
};

screens.forgot = () => {
  const f = S.forgot;
  return {
    noHeader: true,
    fullBody: true,
    html: `<div class="auth-wrap">
      <div class="auth-card">
        <img class="auth-logo" src="${LOGO}" alt="Logo KWT" style="width:74px;height:74px">
        <h2 class="c" style="font-size:18px;font-weight:800">Reset Kata Sandi</h2>
        <div class="mu c">Masukkan email akun terdaftar untuk menerima kode OTP</div>
        <label>Email Terdaftar</label>
        <div class="row">
          <input id="f-em" type="email" placeholder="nama@email.com" value="${esc(f.email || '')}">
          <button type="button" id="btn-sendreset" class="sm blue" data-act="sendreset" ${f.cooldown > 0 ? 'disabled' : ''}>
            ${f.cooldown > 0 ? f.cooldown + 's' : 'Kirim OTP'}
          </button>
        </div>
        ${f.sent ? `
          ${f.delivery === 'email'
            ? `<div class="otp-banner"><div>📩 Kode OTP reset sudah dikirim ke <b>${esc(f.email)}</b>. Periksa kotak masuk/spam.</div></div>`
            : `<div class="otp-banner"><div>📩 Kode OTP Reset: <b style="font-size:14px;color:var(--bll);letter-spacing:2px">${f.code}</b></div><button type="button" class="xs sec" data-act="fillresetotp">Isi Otomatis</button></div>`}
          <label>Kode OTP (6 digit)</label>
          <input id="f-otp" maxlength="6" inputmode="numeric" placeholder="Masukkan 6 digit OTP" style="letter-spacing:4px;font-weight:700;text-align:center">
          <label>Password Baru</label>
          <div class="pw-wrap">
            <input id="f-pw" type="password" placeholder="Min. 6 karakter">
            <button type="button" class="pw-eye" data-act="togglepw" data-for="f-pw" title="Tampilkan password">${ICO.eye}</button>
          </div>
          <label>Ulangi Password Baru</label>
          <input id="f-pw2" type="password" placeholder="Ulangi password baru">
          <button class="full" style="margin-top:6px" data-act="confirmreset">Simpan Password Baru</button>
        ` : ''}
        <div class="err" id="ferr"></div>
        <div class="c mu" style="margin-top:6px"><a href="#" data-go="login">← Kembali ke Login</a></div>
      </div>
    </div>`
  };
};

// ---------------- ADMIN SCREENS ----------------
const STAT = ['Menunggu Konfirmasi', 'Diproses', 'Siap Diambil / Diantar', 'Selesai', 'Dibatalkan'];

screens.dash = () => {
  const d = S.dash || {};
  const tot = Math.max(1, d.orders || 0);
  const sumCash = Math.max(1, (d.masuk || 0) + (d.keluar || 0));
  const inPct = Math.round(((d.masuk || 0) / sumCash) * 100);
  return {
    title: 'Dashboard Admin',
    sub: 'Ringkasan realtime 1 server',
    html: `
      ${notifStatusCard(true)}
      <div class="adm-grid">
        <div class="stat"><div class="st-ic">${ICO.order}</div><span class="mu">Total Pesanan</span><b>${d.orders ?? 0}</b></div>
        <div class="stat blue"><div class="st-ic">${ICO.chart}</div><span class="mu">Pesanan Hari Ini</span><b>${d.today ?? 0}</b></div>
        <div class="stat gold"><div class="st-ic">${ICO.user}</div><span class="mu">Pelanggan</span><b>${d.customers ?? 0}</b></div>
        <div class="stat"><div class="st-ic">${ICO.wallet}</div><span class="mu">Saldo Kas</span><b style="color:var(--pl)">${rp(d.saldo)}</b></div>
      </div>

      <div class="card col">
        <div class="section-hd"><h2>Arus Kas Singkat</h2><button class="ghost xs" data-go="kas">Kelola Kas →</button></div>
        <div class="row">
          <div class="sp"><span class="mu">Pendapatan</span><div class="b" style="color:var(--pl)">${rp(d.masuk)}</div></div>
          <div class="sp" style="text-align:right"><span class="mu">Pengeluaran</span><div class="b" style="color:var(--red)">${rp(d.keluar)}</div></div>
        </div>
        <div class="bar-track" style="height:10px;display:flex">
          <div class="bar-fill" style="width:${inPct}%"></div>
          <div class="bar-fill red" style="width:${100 - inPct}%"></div>
        </div>
      </div>

      <div class="card col">
        <div class="section-hd"><h2>Distribusi Status Pesanan</h2><button class="ghost xs" data-go="order">Kelola →</button></div>
        ${STAT.map(st => {
          const n = (d.byStatus || {})[st] || 0;
          const pct = Math.round((n / tot) * 100);
          const barCls = st === 'Dibatalkan' ? 'red' : st === 'Diproses' ? 'blue' : st === 'Menunggu Konfirmasi' ? 'gold' : '';
          return `<div class="col" style="gap:4px">
            <div class="row"><span class="sp" style="font-size:13px">${st}</span><b>${n}</b></div>
            <div class="bar-track"><div class="bar-fill ${barCls}" style="width:${n ? Math.max(8, pct) : 0}%"></div></div>
          </div>`;
        }).join('')}
      </div>

      <div class="grid2">
        <button class="sec" data-go="produk">📦 Kelola Produk</button>
        <button class="blue" data-go="achats">💬 Inbox Chat${S.unread ? ` (${S.unread})` : ''}</button>
        <button class="sec" data-act="qrismodal">📱 QRIS (${S.qris?.image ? 'Aktif' : 'Belum'})</button>
        <button class="sec" data-act="syncnow">${ICO.refresh} Sinkronkan Data</button>
      </div>

      ${d.lowStock?.length ? `<div class="card" style="border-color:rgba(244,63,94,.35);background:var(--reds)">
        <div class="b" style="color:var(--red)">⚠️ Peringatan Stok Menipis</div>
        <div style="font-size:13px;margin-top:3px">${d.lowStock.map(esc).join(', ')}</div>
      </div>` : ''}
    `
  };
};

function renderAdminProdCards() {
  const q = S.adminProdSearch.trim().toLowerCase();
  const list = S.products.filter(p => !q || p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q));
  return list.map(p => {
    const vis = catVisual(p.category, p.name);
    return `<div class="card row" style="align-items:flex-start">
      <div class="p-thumb ${vis.cls}" style="width:68px;height:68px;border-radius:12px;flex:none">
        ${p.image ? `<img src="${imgSrc(p.image)}" loading="lazy" decoding="async" onerror="this.style.display='none'" alt="">` : `<span style="font-size:28px">${vis.art}</span>`}
      </div>
      <div class="col sp" style="gap:4px">
        <div class="row"><b class="sp">${esc(p.name)}</b><span class="pill ${p.stock <= 5 ? 'r' : ''}">Stok ${p.stock}</span></div>
        <div class="mu">${esc(p.category)} • <b style="color:var(--pl)">${rp(p.price)}</b> / ${esc(p.unit)}</div>
        <div>${stars(p.rating.avg, p.rating.count)}</div>
        <div class="row" style="margin-top:4px;flex-wrap:wrap">
          <button class="sec xs" data-act="adjstock" data-id="${p.id}" data-d="-1">− Stok</button>
          <button class="sec xs" data-act="adjstock" data-id="${p.id}" data-d="1">+ Stok</button>
          <button class="blue xs" data-act="pform" data-id="${p.id}">✏️ Edit</button>
          <button class="red-soft xs" data-act="delprod" data-id="${p.id}">Hapus</button>
        </div>
      </div>
    </div>`;
  }).join('') || '<div class="card c mu">Produk tidak ditemukan.</div>';
}
function updateAdminProdList() {
  const el = document.getElementById('adm-plist');
  if (el) el.innerHTML = renderAdminProdCards();
}

screens.produk = () => ({
  title: 'Kelola Produk',
  sub: `${S.products.length} produk di katalog`,
  html: `
    <div class="row">
      <div class="search-wrap sp">
        ${ICO.search}
        <input id="adm-psearch" value="${esc(S.adminProdSearch)}" placeholder="Cari produk...">
      </div>
      <button class="sm" data-act="pform" data-id="0">+ Produk</button>
    </div>
    <div class="col" id="adm-plist">${renderAdminProdCards()}</div>
  `
});

const adminOrders = () => {
  const cur = S.params.st || 'Semua';
  const list = S.orders.filter(o => cur === 'Semua' || o.status === cur);
  return {
    title: 'Kelola Pesanan',
    sub: `${S.orders.length} total pesanan`,
    html: `
      <div class="row" style="justify-content:space-between;flex-wrap:wrap">
        <span class="mu">QRIS Toko: <b style="color:${S.qris?.image ? 'var(--pl)' : 'var(--gold)'}">${S.qris?.image ? 'Sudah Diatur' : 'Belum Diatur'}</b></span>
        <button type="button" class="xs sec" data-act="qrismodal">📱 Atur QRIS Toko</button>
      </div>
      <div class="tabs">
        ${['Semua', ...STAT].map(s => {
          const n = s === 'Semua' ? S.orders.length : S.orders.filter(o => o.status === s).length;
          return `<button class="${cur === s ? 'on' : ''}" data-act="ofilter" data-v="${s}">${s} <span class="cnt">${n}</span></button>`;
        }).join('')}
      </div>
      ${list.map(o => {
        const nextIdx = STAT.indexOf(o.status) + 1;
        const nextSt = nextIdx > 0 && nextIdx <= 3 ? STAT[nextIdx] : null;
        return `<div class="card col" style="gap:7px">
          <div class="row"><b class="sp">${o.id} • ${esc(o.customer)}</b><span class="pill ${stCls(o.status)}">${o.status}</span></div>
          ${Array.isArray(o.items) && o.items.length > 1
            ? `<div class="col" style="gap:2px;padding:6px 8px;background:var(--bg2);border-radius:10px;font-size:12.5px">
                ${o.items.map(it => `<div class="row"><span class="sp">${esc(it.name || it.product)} ×${it.qty}</span><b>${rp((it.price || 0) * (it.qty || 1))}</b></div>`).join('')}
                <div class="row" style="border-top:1px solid var(--bd);padding-top:4px;margin-top:2px"><b class="sp">Total (+ongkir)</b><b style="color:var(--pl)">${rp(o.total)}</b></div>
              </div>`
            : `<div class="row"><span class="sp">${esc(o.product)} ×${o.qty}</span><b style="color:var(--pl)">${rp(o.total)}</b></div>`}
          <div class="mu">${o.delivery === 'ambil' ? '🏪 Ambil di tempat' : `🛵 Diantar (${o.distanceKm ?? 0} km): ${esc(o.address)}`} • ${(o.payment || 'cod').toUpperCase()}</div>
          ${o.payment === 'qris' ? `<div class="row" style="gap:6px;flex-wrap:wrap">
            ${o.paymentProof
              ? `<span class="pill">✓ Bukti QRIS terkirim</span><button type="button" class="xs sec" data-act="viewproof" data-id="${o.id}">🖼️ Lihat Bukti QRIS</button>`
              : `<span class="pill y">⏳ Belum upload bukti QRIS</span>`}
          </div>` : ''}
          ${o.lat != null ? `<button type="button" class="xs sec" style="width:fit-content" data-act="openmap" data-lat="${o.lat}" data-lng="${o.lng}">📍 Buka Rute di Google Maps ↗</button>` : ''}
          <div class="row" style="gap:6px;flex-wrap:wrap">
            <select class="sp" style="min-width:160px;padding:8px 10px" data-act="setstatus" data-id="${o.id}">
              ${STAT.map(s => `<option ${s === o.status ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
            ${nextSt ? `<button class="sm" data-act="nextstatus" data-id="${o.id}" data-st="${nextSt}">→ ${nextSt.split(' ')[0]}</button>` : ''}
            <button class="sec sm" data-act="receipt" data-id="${o.id}">🧾 Struk</button>
            <button class="blue sm" data-act="chatcust" data-id="${o.customerId}">💬 Chat</button>
          </div>
        </div>`;
      }).join('') || '<div class="card c mu" style="padding:24px">Belum ada pesanan pada status ini.</div>'}
    `
  };
};
screens.order = () => isAdmin() ? adminOrders() : screens.orderForm();

screens.kas = () => {
  const tab = S.params.t || 'masuk';
  const cats = tab === 'keluar'
    ? ['Bibit & Pakan', 'Peralatan', 'Operasional', 'Transport', 'Lainnya']
    : ['Penjualan', 'Donasi / Hibah', 'Iuran Anggota', 'Lainnya'];
  if (!cats.includes(S.kasCat)) S.kasCat = cats[0];
  const f = S.params.f || 'semua';
  const list = S.cashflow.filter(c => f === 'semua' || c.type === f);

  return {
    title: 'Kelola Cashflow',
    sub: 'Pendapatan & pengeluaran KWT',
    html: `
      <div class="cash-grid">
        <div class="stat"><span class="mu">Pendapatan</span><b style="color:var(--pl)">${rp(S.dash?.masuk)}</b></div>
        <div class="stat red"><span class="mu">Pengeluaran</span><b style="color:var(--red)">${rp(S.dash?.keluar)}</b></div>
        <div class="stat blue"><span class="mu">Saldo Bersih</span><b>${rp(S.dash?.saldo)}</b></div>
      </div>

      <div class="card col">
        <div class="tabs">
          <button class="${tab === 'masuk' ? 'on' : ''}" data-act="kastab" data-v="masuk">＋ Catat Pendapatan</button>
          <button class="${tab === 'keluar' ? 'on' : ''}" data-act="kastab" data-v="keluar">－ Catat Pengeluaran</button>
        </div>
        <label style="margin-top:4px">Pilih Kategori</label>
        <div class="tabs">
          ${cats.map(c => `<button type="button" class="xs ${S.kasCat === c ? 'on' : ''}" data-act="kascat" data-v="${esc(c)}">${esc(c)}</button>`).join('')}
        </div>
        <div class="grid2">
          <div><label>Nominal (Rp)</label><input id="k-amt" type="number" min="1" placeholder="50000"></div>
          <div><label>Keterangan</label><input id="k-note" placeholder="Catatan singkat..."></div>
        </div>
        <button class="full ${tab === 'keluar' ? 'red' : ''}" data-act="addkas">Simpan ${tab === 'masuk' ? 'Pendapatan' : 'Pengeluaran'}</button>
      </div>

      <div class="tabs">
        ${[['semua', 'Semua'], ['masuk', 'Pendapatan'], ['keluar', 'Pengeluaran']].map(([k, lb]) =>
          `<button class="${f === k ? 'on' : ''}" data-act="kasfilter" data-v="${k}">${lb}</button>`
        ).join('')}
      </div>
      ${list.map(c => `<div class="card row">
        <div class="sp">
          <div class="b">${esc(c.category)}</div>
          <div class="mu">${c.date} • ${esc(c.note || '-')}</div>
        </div>
        <b style="color:${c.type === 'masuk' ? 'var(--pl)' : 'var(--red)'}">${c.type === 'masuk' ? '+' : '−'}${rp(c.amount)}</b>
        <button class="red-soft xs" data-act="delkas" data-id="${c.id}">✕</button>
      </div>`).join('') || '<div class="card c mu">Belum ada catatan arus kas.</div>'}
    `
  };
};

function monthly() {
  const m = {};
  S.cashflow.forEach(c => {
    const k = c.date.slice(0, 7);
    m[k] = m[k] || { k, i: 0, o: 0 };
    if (c.type === 'masuk') m[k].i += c.amount; else m[k].o += c.amount;
  });
  return Object.values(m).sort((a, b) => b.k.localeCompare(a.k));
}

screens.rekap = () => {
  const d = S.dash || {};
  const mons = monthly();
  const maxVal = Math.max(1, ...mons.flatMap(m => [m.i, m.o]));
  return {
    title: 'Rekap & Laporan',
    sub: 'Siap cetak / simpan PDF',
    html: `
      <div class="card col">
        <div class="b" style="font-size:15px">Rekap Pesanan Sederhana</div>
        <div class="table-wrap"><table>
          <tr><th>Status</th><th style="text-align:right">Jumlah</th></tr>
          ${STAT.map(s => `<tr><td>${s}</td><td style="text-align:right"><b>${(d.byStatus || {})[s] || 0}</b></td></tr>`).join('')}
          <tr><td><b>Total Pesanan</b></td><td style="text-align:right"><b style="color:var(--pl)">${d.orders || 0}</b></td></tr>
        </table></div>
      </div>

      <div class="card col">
        <div class="b" style="font-size:15px">Grafik Arus Kas Bulanan</div>
        ${mons.length ? mons.map(m => `<div class="chart-row">
          <b>${m.k}</b>
          <div class="chart-bars">
            <div class="bar-track"><div class="bar-fill" style="width:${Math.round((m.i / maxVal) * 100)}%"></div></div>
            <div class="bar-track"><div class="bar-fill red" style="width:${Math.round((m.o / maxVal) * 100)}%"></div></div>
          </div>
          <div style="text-align:right;font-size:11.5px">
            <div style="color:var(--pl)">+${rp(m.i)}</div>
            <div style="color:var(--red)">−${rp(m.o)}</div>
          </div>
        </div>`).join('') : '<div class="mu">Belum ada data kas bulanan.</div>'}
      </div>

      <div class="card col">
        <div class="b" style="font-size:15px">Tabel Arus Kas Bulanan</div>
        <div class="table-wrap"><table>
          <tr><th>Bulan</th><th>Masuk</th><th>Keluar</th><th>Saldo</th></tr>
          ${mons.map(m => `<tr><td>${m.k}</td><td style="color:var(--pl)">${rp(m.i)}</td><td style="color:var(--red)">${rp(m.o)}</td><td><b>${rp(m.i - m.o)}</b></td></tr>`).join('') || '<tr><td colspan="4" class="c mu">Belum ada transaksi</td></tr>'}
        </table></div>
      </div>

      <div class="card col">
        <div class="b" style="font-size:15px">Produk Terlaris</div>
        ${(d.topProducts || []).length
          ? `<div class="table-wrap"><table>
              <tr><th>Produk</th><th style="text-align:right">Terjual</th><th style="text-align:right">Omzet</th></tr>
              ${d.topProducts.map(tp => `<tr><td>${esc(tp.name)}</td><td style="text-align:right"><b>${tp.qty}</b></td><td style="text-align:right;color:var(--pl)"><b>${rp(tp.revenue)}</b></td></tr>`).join('')}
            </table></div>`
          : '<div class="mu">Belum ada transaksi produk.</div>'}
      </div>

      <div class="grid2">
        <button class="sec" data-act="exportcsv" data-kind="cashflow">📊 Export Kas (.csv)</button>
        <button class="sec" data-act="exportcsv" data-kind="orders">🧾 Export Pesanan (.csv)</button>
      </div>
      <button class="full" onclick="window.print()">🖨️ Cetak / Simpan Laporan PDF</button>
    `
  };
};

// ---------------- CHAT & PRIVATE CALL ----------------
const snippet = m => !m ? ''
  : m.type === 'call' ? (m.call.result === 'answered' ? '📞 Panggilan diangkat' : '📵 Panggilan tidak diangkat')
  : m.text ? esc(m.text)
  : m.productRef ? `🛒 Konfirmasi: ${esc(m.productRef.product)}`
  : '🖼️ Foto / Media';

screens.achats = () => ({
  title: 'Chat Pelanggan',
  sub: 'Terisolasi per ID Pelanggan',
  html: S.threads.length
    ? `<div class="col">${S.threads.map(t => `<div class="thread-item" data-act="openthread" data-id="${t.customerId}">
        ${avatar(t)}
        <div class="sp" style="min-width:0">
          <div class="row"><b class="sp" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(t.name)}</b><span class="mu" style="font-size:11px">${hm(t.last.ts)}</span></div>
          <div class="mu" style="font-size:11px">${t.customerId}</div>
          <div class="mu" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px;color:${S.typingBy[t.customerId] === 'customer' ? 'var(--pl)' : 'var(--tx2)'}">
            ${S.typingBy[t.customerId] === 'customer' ? 'Sedang membalas<span class="dots"><span>.</span><span>.</span><span>.</span><span>.</span><span>.</span></span>' : snippet(t.last)}
          </div>
        </div>
        <button type="button" class="red-soft icon-btn" style="width:34px;height:34px;border-radius:10px" data-act="delchat" data-id="${t.customerId}" data-name="${esc(t.name)}" title="Hapus Riwayat Chat">${ICO.trash}</button>
        ${t.unread ? `<span class="badge tr">${t.unread}</span>` : ''}
      </div>`).join('')}</div>`
    : '<div class="card c col" style="padding:32px 18px"><div style="font-size:36px">💬</div><div class="b">Belum ada pesan masuk</div><div class="mu">Klik pesan pelanggan yang masuk di sini untuk mulai membalas atau menelepon.</div></div>'
});

screens.achat = () => chatScreen(true);
screens.chat = () => chatScreen(false);

async function openChat(cid, soft, skipRead) {
  const r = await api('/chat?customerId=' + (cid || ''));
  S.chat = r;
  if (!skipRead) await api('/chat/read', 'POST', { customerId: r.customerId }).catch(() => 0);
  await loadChatSummary();
  if (soft) renderChatBody();
}

function chatScreen(admin) {
  const c = S.chat;
  if (!c) return { html: '<div class="c mu" style="padding:30px">Memuat percakapan...</div>' };
  const peer = admin ? (c.customer || { name: c.customerId || 'Pelanggan', avatar: '' }) : { name: 'Admin KWT Sejahtera', avatar: LOGO };
  const myOrders = !admin ? S.orders : [];
  return {
    noHeader: true,
    fullBody: true,
    html: `
      <header class="top">
        <button class="sec icon-btn" ${admin ? 'data-go="achats"' : 'data-act="goback"'}>${ICO.back}</button>
        <img class="av" src="${peer.avatar ? imgSrc(peer.avatar) : defAv(peer.name)}" referrerpolicy="no-referrer" decoding="async" onerror="this.onerror=null;this.src='${defAv(peer.name)}'" style="width:38px;height:38px" alt="">
        <h1>${esc(peer.name)}<small>${admin ? `ID: ${c.customerId} • Privat` : '<span class="live-dot"></span>Online • Dusun Cepaka'}</small></h1>
        <div class="row" style="gap:6px;flex:none">
          ${admin ? `<button type="button" class="red-soft icon-btn" data-act="delchat" data-id="${c.customerId}" data-name="${esc(peer.name)}" title="Hapus Semua Chat">${ICO.trash}</button>` : ''}
          <button class="call-hdr-btn icon-btn" data-act="startcall" title="Telepon Privat">${ICO.phoneFill}</button>
        </div>
      </header>
      <div class="chat" id="chatbox"></div>
      <div class="typing" id="typing"></div>
      ${S.chatRef ? `<div class="compose sub">
        <span class="pcard sp" style="margin:0">Konfirmasi barang: <b>${esc(S.chatRef.product)}</b> ×${S.chatRef.qty} (${S.chatRef.orderId})</span>
        <button class="sec xs" data-act="rmref">✕</button>
      </div>` : (!admin && myOrders.length ? `<div class="compose sub">
        <select id="refsel" style="padding:7px 11px;font-size:12.5px">
          <option value="">Lampirkan konfirmasi barang yang dibeli...</option>
          ${myOrders.map(o => `<option value="${o.id}">${o.id} — ${esc(o.product)} ×${o.qty}</option>`).join('')}
        </select>
      </div>` : '')}
      <div class="compose">
        <button type="button" class="plus" data-act="attach" title="Kamera / Media">${ICO.plus}</button>
        <input id="chat-input" placeholder="Tulis pesan..." autocomplete="off">
        <button type="button" class="blue send-btn" data-act="sendchat" title="Kirim">${ICO.send}</button>
      </div>
    `,
    after() {
      renderChatBody();
      updateTyping();
      const rs = document.getElementById('refsel');
      if (rs) rs.onchange = () => {
        const o = S.orders.find(x => x.id === rs.value);
        if (o) { S.chatRef = { orderId: o.id, product: o.product, qty: o.qty }; chatScreenRefresh(); }
      };
      const i = document.getElementById('chat-input');
      if (i) i.onkeydown = ev => { if (ev.key === 'Enter') actions.sendchat(); };
    }
  };
}

function chatScreenRefresh() {
  const val = document.getElementById('chat-input')?.value;
  render();
  const i = document.getElementById('chat-input');
  if (i) { i.value = val || ''; i.focus(); }
}

function renderChatBody() {
  const box = document.getElementById('chatbox');
  if (!box || !S.chat) return;
  const me = isAdmin() ? 'admin' : 'customer';
  let last = '', h = '';
  for (const m of (S.chat.messages || [])) {
    const d = day(m.ts);
    if (d !== last) { h += `<div class="day">${d}</div>`; last = d; }
    if (m.type === 'call') {
      const cinfo = m.call || { duration: 0, result: 'missed' };
      const dur = `${Math.floor((cinfo.duration || 0) / 60)}:${String((cinfo.duration || 0) % 60).padStart(2, '0')}`;
      const ok = cinfo.result === 'answered';
      const ic = `<span style="display:inline-flex;color:${ok ? 'var(--pd)' : 'var(--red)'}">${ok ? ICO.phoneFill : ICO.callHangup}</span>`;
      const txt = ok ? `Panggilan diangkat • ${dur}` : cinfo.result === 'rejected' ? 'Panggilan ditolak' : 'Panggilan tidak diangkat';
      h += `<div class="call-log">${ic}<span>${txt} • ${hm(m.ts)}</span></div>`;
      continue;
    }
    const mine = m.from === me;
    const read = mine && (me === 'admin' ? m.readByCustomer : m.readByAdmin);
    const parts = [];
    if (m.productRef) parts.push(`<div class="pcard"><b>Konfirmasi Barang</b><br>${esc(m.productRef.product)} ×${m.productRef.qty} • ${esc(m.productRef.orderId)}</div>`);
    if (m.media) parts.push(`<img class="m" src="${imgSrc(m.media)}" loading="lazy" decoding="async" alt="Lampiran">`);
    if (m.text) parts.push(`<div class="btxt">${esc(m.text)}</div>`);
    const delBtn = isAdmin() ? `<button type="button" class="msg-del" data-act="delmsg" data-id="${m.id}" title="Hapus pesan">✕</button>` : '';
    parts.push(`<div class="meta">${delBtn}<span>${hm(m.ts)}</span>${mine ? `<span class="tick ${read ? 'rd' : ''}">✓✓</span>` : ''}</div>`);
    h += `<div class="bub ${mine ? 'me' : 'you'}">${parts.join('')}</div>`;
  }
  box.innerHTML = h || '<div class="day">Mulai percakapan privat dengan KWT Sejahtera</div>';
  box.scrollTop = box.scrollHeight;
}

function updateTyping() {
  const t = document.getElementById('typing');
  if (!t) return;
  t.innerHTML = S.typing
    ? `<span class="typing-pill">Sedang membalas<span class="dots"><span>.</span><span>.</span><span>.</span><span>.</span><span>.</span></span></span>`
    : '';
}

let typingTimer, typingOn = false;
function sendTyping(on) {
  if (!S.chat) return;
  clearTimeout(typingTimer);
  if (on !== typingOn) {
    typingOn = on;
    api('/typing', 'POST', { customerId: S.chat.customerId, typing: on }).catch(() => 0);
  }
  if (on) typingTimer = setTimeout(() => {
    typingOn = false;
    api('/typing', 'POST', { customerId: S.chat.customerId, typing: false }).catch(() => 0);
  }, 2800);
}

async function sendMsg(extra = {}) {
  const i = document.getElementById('chat-input');
  const text = i ? i.value.trim() : '';
  if (!text && !extra.media && !S.chatRef) return;
  const hadRef = !!S.chatRef;
  await api('/chat', 'POST', { customerId: S.chat.customerId, text, productRef: S.chatRef, ...extra });
  S.chatRef = null;
  if (i) i.value = '';
  typingOn = false;
  await openChat(S.chat.customerId, true);
  if (hadRef) chatScreenRefresh();
  else i?.focus();
}

// ---------------- TELEPON (WebRTC + Signaling Privat + Profil Speaker/Earpiece) ----------------
let pc, localStream, localAudioSender = null, callTimer, callSecs = 0, remoteAudio, rtcPromise = null, sigChain = Promise.resolve(), pendingIce = [];
let callAudioCtx = null, callSrcNode = null, callHpFilter = null, callPresenceFilter = null, callLpFilter = null, callGainNode = null, callCompNode = null;
let ringInterval = null, ringAudioCtx = null, ringbackInterval = null, activeWebNotif = null;
const DEFAULT_ICE = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' }
];
const MIC_DENIED_MSG = 'Izin mikrofon ditolak. Aktifkan di Pengaturan > Aplikasi > KWT Sejahtera > Izin > Mikrofon';

function ensureNotifPermission() {
  if (IS_APP || !('Notification' in window)) return;
  if (Notification.permission === 'default') {
    Notification.requestPermission().then(() => softRender()).catch(() => 0);
  }
}
function playNotifChime() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    if (ctx.state === 'suspended') ctx.resume().catch(() => 0);
    const now = ctx.currentTime;
    const notes = [659.25, 880]; // E5 -> A5 lembut
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.11);
      g.gain.setValueAtTime(0.0001, now + idx * 0.11);
      g.gain.linearRampToValueAtTime(0.11, now + idx * 0.11 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.11 + 0.28);
      osc.connect(g); g.connect(ctx.destination);
      osc.start(now + idx * 0.11);
      osc.stop(now + idx * 0.11 + 0.3);
    });
    setTimeout(() => { try { ctx.close(); } catch {} }, 600);
  } catch {}
}
function notifyApp(title, body, tag = 'kwt-notif') {
  toast(`${title}: ${body}`);
  if (IS_APP) {
    // Pada APK Android, bunyi & getar dikelola langsung oleh channel kwt_general_channel (anti bunyi ganda)
    try { window.KwtNative?.showAppNotification?.(title, body, tag); } catch {}
    return;
  }
  playNotifChime();
  try { navigator.vibrate?.([140, 80, 140]); } catch {}
  if ('Notification' in window && Notification.permission === 'granted') {
    try {
      const n = new Notification(title, { body, icon: '/img/logo-kwt.png', tag, silent: true });
      n.onclick = () => { try { window.focus(); } catch {} n.close(); };
    } catch {}
  }
}
function getRingCtx() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  if (!ringAudioCtx || ringAudioCtx.state === 'closed') ringAudioCtx = new AC();
  if (ringAudioCtx.state === 'suspended') ringAudioCtx.resume().catch(() => 0);
  return ringAudioCtx;
}
// Pola dering ganda khas telepon (ring-ring... jeda)
function playRingPulse() {
  try {
    const ctx = getRingCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [0, 0.55].forEach(offset => {
      const gain = ctx.createGain();
      const s = now + offset;
      gain.gain.setValueAtTime(0.0001, s);
      gain.gain.linearRampToValueAtTime(0.2, s + 0.03);
      gain.gain.setValueAtTime(0.2, s + 0.36);
      gain.gain.exponentialRampToValueAtTime(0.0001, s + 0.42);
      gain.connect(ctx.destination);
      [440, 480].forEach(freq => {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, s);
        osc.connect(gain);
        osc.start(s);
        osc.stop(s + 0.44);
      });
    });
  } catch {}
}
// Nada tunggu penelepon (tuut... tuut...)
function playRingbackPulse() {
  try {
    const ctx = getRingCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.08, now + 0.04);
    gain.gain.setValueAtTime(0.08, now + 0.92);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.0);
    gain.connect(ctx.destination);
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(425, now);
    osc.connect(gain);
    osc.start(now);
    osc.stop(now + 1.02);
  } catch {}
}
// Efek suara pendek sintetis (tanpa file MP3, jalan di Web & APK)
function playCallTone(steps) {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    if (ctx.state === 'suspended') ctx.resume().catch(() => 0);
    const base = ctx.currentTime;
    let endAt = 0;
    for (const [freq, start, dur, vol = 0.14] of steps) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, base + start);
      g.gain.setValueAtTime(0.0001, base + start);
      g.gain.linearRampToValueAtTime(vol, base + start + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, base + start + dur);
      osc.connect(g); g.connect(ctx.destination);
      osc.start(base + start);
      osc.stop(base + start + dur + 0.02);
      if (start + dur > endAt) endAt = start + dur;
    }
    setTimeout(() => { try { ctx.close(); } catch {} }, Math.round((endAt + 0.25) * 1000));
  } catch {}
}
// Suara angkat / tersambung (nada naik lembut C5 -> G5)
function playCallConnectTone() {
  playCallTone([[523.25, 0, 0.1, 0.12], [783.99, 0.09, 0.14, 0.13]]);
}
// Suara matikan / ditolak (nada turun khas telepon)
function playCallEndTone(reason) {
  if (reason === 'rejected' || reason === 'missed') {
    playCallTone([[480, 0, 0.11, 0.14], [380, 0.12, 0.11, 0.13], [300, 0.24, 0.16, 0.12]]);
  } else {
    playCallTone([[480, 0, 0.12, 0.14], [360, 0.13, 0.18, 0.13]]);
  }
}
function startRingbackTone() {
  stopCallAlert();
  playRingbackPulse();
  ringbackInterval = setInterval(playRingbackPulse, 3000);
}
function startCallAlert(peerName, cid) {
  stopCallAlert();
  const title = `Panggilan Masuk — ${peerName || 'KWT Sejahtera'}`;
  const body = `Jalur privat ${cid} • Ketuk untuk mengangkat`;
  toast(`📞 ${title}`);
  // Pada APK Android, notifikasi heads-up + getar + dering bawaan HP dijalankan oleh MainActivity
  try { window.KwtNative?.showCallNotification?.(title, body); } catch {}
  if (!IS_APP) {
    try { navigator.vibrate?.([500, 300, 500, 300]); } catch {}
    playRingPulse();
    ringInterval = setInterval(() => {
      playRingPulse();
      try { navigator.vibrate?.([500, 300, 500]); } catch {}
    }, 2800);
    if ('Notification' in window && Notification.permission === 'granted') {
      try {
        activeWebNotif = new Notification(title, {
          body,
          icon: '/img/logo-kwt.png',
          tag: 'kwt-incoming-call',
          requireInteraction: true,
          silent: true
        });
        activeWebNotif.onclick = () => {
          try { window.focus(); } catch {}
          activeWebNotif?.close();
          activeWebNotif = null;
        };
      } catch {}
    }
  }
}
function stopCallAlert() {
  if (ringInterval) { clearInterval(ringInterval); ringInterval = null; }
  if (ringbackInterval) { clearInterval(ringbackInterval); ringbackInterval = null; }
  if (ringAudioCtx) { try { ringAudioCtx.close(); } catch {} ringAudioCtx = null; }
  try { navigator.vibrate?.(0); } catch {}
  try { window.KwtNative?.cancelCallNotification?.(); } catch {}
  if (activeWebNotif) { try { activeWebNotif.close(); } catch {} activeWebNotif = null; }
}
async function checkActiveCall() {
  if (!S.user || S.call) return;
  try {
    const r = await api('/call/active');
    if (r?.call && !S.call) {
      onCallEvent({ action: 'incoming', ...r.call });
    }
  } catch {}
}
function micErrorMsg(e) {
  if (!e) return MIC_DENIED_MSG;
  if (e.name === 'NotFoundError' || e.name === 'DevicesNotFoundError') return 'Mikrofon tidak ditemukan di perangkat ini';
  if (e.name === 'NotReadableError' || e.name === 'TrackStartError') return 'Mikrofon sedang dipakai aplikasi lain';
  return MIC_DENIED_MSG;
}
// Ambil mikrofon dengan fallback otomatis bila driver admin/PC menolak constraint lanjutan
async function acquireMicStream() {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw Object.assign(new Error('No getUserMedia'), { name: 'NotSupportedError' });
  }
  try {
    return await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  } catch (e) {
    if (e && (e.name === 'OverconstrainedError' || e.name === 'TypeError')) {
      return await navigator.mediaDevices.getUserMedia({ audio: true });
    }
    throw e;
  }
}
// Minta izin mikrofon sebelum menelepon (dialog izin Android muncul di awal, bukan di tengah panggilan)
async function preflightMic() {
  if (!navigator.mediaDevices?.getUserMedia) { toast('Perangkat/browser ini belum mendukung panggilan suara (butuh HTTPS)'); return false; }
  try {
    const s = await acquireMicStream();
    s.getTracks().forEach(t => t.stop());
    return true;
  } catch (e) { toast(micErrorMsg(e)); return false; }
}
// Rantai audio Web (filter frekuensi + gain + limiter) agar mode Earpiece vs Speaker berbeda jelas di Web & APK
function ensureAudioCtx() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  if (!callAudioCtx || callAudioCtx.state === 'closed') {
    callAudioCtx = new AC();
  }
  if (callAudioCtx.state === 'suspended') {
    callAudioCtx.resume().catch(() => 0);
  }
  return callAudioCtx;
}
function disconnectRemoteAudioGraph() {
  try { callSrcNode?.disconnect(); } catch {}
  try { callHpFilter?.disconnect(); } catch {}
  try { callPresenceFilter?.disconnect(); } catch {}
  try { callLpFilter?.disconnect(); } catch {}
  try { callGainNode?.disconnect(); } catch {}
  try { callCompNode?.disconnect(); } catch {}
  callSrcNode = callHpFilter = callPresenceFilter = callLpFilter = callGainNode = callCompNode = null;
}
function setupRemoteAudio(stream) {
  remoteAudio = remoteAudio || new Audio();
  remoteAudio.autoplay = true;
  remoteAudio.playsInline = true;
  remoteAudio.srcObject = stream;
  disconnectRemoteAudioGraph();
  // Pada APK Android, biarkan remoteAudio selalu aktif agar bebas bug Chromium WebView AudioContext bisu.
  // Perpindahan fisik earpiece <-> loudspeaker ditangani langsung oleh MainActivity (MODE_IN_COMMUNICATION).
  if (IS_APP) {
    remoteAudio.muted = false;
    remoteAudio.volume = S.call?.speaker ? 1 : 0.6;
    remoteAudio.play().catch(() => 0);
    return;
  }
  const ctx = ensureAudioCtx();
  if (ctx) {
    try {
      callSrcNode = ctx.createMediaStreamSource(stream);
      callHpFilter = ctx.createBiquadFilter();
      callHpFilter.type = 'highpass';
      callPresenceFilter = ctx.createBiquadFilter();
      callPresenceFilter.type = 'peaking';
      callPresenceFilter.frequency.value = 2400;
      callPresenceFilter.Q.value = 1.1;
      callLpFilter = ctx.createBiquadFilter();
      callLpFilter.type = 'lowpass';
      callGainNode = ctx.createGain();
      callCompNode = ctx.createDynamicsCompressor();
      callCompNode.threshold.value = -8;
      callCompNode.knee.value = 12;
      callCompNode.ratio.value = 6;
      callCompNode.attack.value = 0.005;
      callCompNode.release.value = 0.1;
      callSrcNode.connect(callHpFilter);
      callHpFilter.connect(callPresenceFilter);
      callPresenceFilter.connect(callLpFilter);
      callLpFilter.connect(callGainNode);
      callGainNode.connect(callCompNode);
      callCompNode.connect(ctx.destination);
      ctx.onstatechange = () => {
        if (!remoteAudio) return;
        const running = ctx.state === 'running';
        remoteAudio.muted = running;
        if (!running) remoteAudio.volume = S.call?.speaker ? 1 : 0.6;
      };
      // Hanya mute elemen <audio> asli ketika AudioContext benar-benar running (tidak bisu!)
      const running = ctx.state === 'running';
      remoteAudio.muted = running;
      remoteAudio.volume = running ? 1 : (S.call?.speaker ? 1 : 0.6);
      remoteAudio.play().catch(() => 0);
      applySpeakerProfile(!!S.call?.speaker, true);
      return;
    } catch {
      disconnectRemoteAudioGraph();
    }
  }
  remoteAudio.muted = false;
  remoteAudio.volume = S.call?.speaker ? 1 : 0.6;
  remoteAudio.play().catch(() => 0);
}
function applySpeakerProfile(on, immediate = false) {
  if (!IS_APP && callAudioCtx && callHpFilter && callPresenceFilter && callLpFilter && callGainNode) {
    const t = callAudioCtx.currentTime;
    const tc = immediate ? 0.001 : 0.04;
    if (on) {
      // Mode Loudspeaker: rentang frekuensi lebar & jernih + vokal menonjol + volume lebih lantang
      callHpFilter.frequency.setTargetAtTime(90, t, tc);
      callLpFilter.frequency.setTargetAtTime(10500, t, tc);
      callPresenceFilter.gain.setTargetAtTime(5, t, tc);
      callGainNode.gain.setTargetAtTime(1.85, t, tc);
    } else {
      // Mode Earpiece / Normal: band suara telepon hangat & sempit + volume lembut
      callHpFilter.frequency.setTargetAtTime(320, t, tc);
      callLpFilter.frequency.setTargetAtTime(3100, t, tc);
      callPresenceFilter.gain.setTargetAtTime(0, t, tc);
      callGainNode.gain.setTargetAtTime(0.65, t, tc);
    }
    if (callAudioCtx.state === 'suspended') {
      callAudioCtx.resume().catch(() => 0);
    }
    if (remoteAudio) {
      const running = callAudioCtx.state === 'running';
      remoteAudio.muted = running;
      if (!running) remoteAudio.volume = on ? 1 : 0.6;
    }
  } else if (remoteAudio) {
    remoteAudio.muted = false;
    remoteAudio.volume = on ? 1 : 0.6;
  }
}
function refreshCallButtons() {
  const c = S.call;
  if (!c) return;
  const mb = document.querySelector('#call-layer [data-act="mute"]');
  if (mb) {
    const mOff = !!c.muted || !c.micReady;
    mb.classList.toggle('on', !!c.muted);
    mb.innerHTML = mOff ? ICO.micOff : ICO.mic;
    const ml = mb.nextElementSibling;
    if (ml) ml.textContent = !c.micReady ? 'Aktifkan Mic' : c.muted ? 'Dibisukan' : 'Bisukan';
  }
  const sb = document.querySelector('#call-layer [data-act="speaker"]');
  if (sb) {
    sb.classList.toggle('on', !!c.speaker);
    const sl = sb.nextElementSibling;
    if (sl) sl.textContent = c.speaker ? 'Speaker Aktif' : 'Speaker';
  }
  const st = document.getElementById('cmic-note');
  if (st) st.textContent = c.micError || (c.peerMuted ? `${c.peer?.name || 'Lawan bicara'} sedang membisukan mikrofon` : '');
}
function onCallEvent(d) {
  if (d.action === 'incoming') {
    if (S.call) return;
    const peer = isAdmin() ? (d.customer || { name: d.customerId || 'Pelanggan', avatar: '' }) : { name: 'Admin KWT', avatar: LOGO };
    S.call = { cid: d.customerId, role: 'callee', state: 'ringing', peer, muted: false, speaker: false, peerMuted: false, micReady: false, micError: '' };
    drawCall();
    startCallAlert(peer.name, d.customerId);
  } else if (d.action === 'answered') {
    stopCallAlert();
    if (S.call) {
      if (!S.call.connectTonePlayed) { S.call.connectTonePlayed = true; playCallConnectTone(); }
      S.call.state = 'active';
      try { window.KwtNative?.startCallAudio?.(); } catch {}
      startTimer(); drawCall();
      if (S.call.role === 'caller') ensureRTC(true);
    }
  } else if (d.action === 'signal') handleSignal(d.signal);
  else if (d.action === 'ended') endCallUI(d.result);
}
// Satu koneksi WebRTC saja per panggilan (mencegah balapan saat dialog izin masih terbuka)
function ensureRTC(offerer) {
  if (!rtcPromise) rtcPromise = startRTC(offerer).catch(e => { console.error(e); });
  return rtcPromise;
}
async function attachLocalMicToPC() {
  if (!pc || !localStream) return;
  const track = localStream.getAudioTracks()[0];
  if (!track) return;
  track.enabled = !S.call?.muted;
  if (localAudioSender) {
    await localAudioSender.replaceTrack(track).catch(() => 0);
  } else {
    const existing = pc.getSenders().find(s => s.track?.kind === 'audio' || (!s.track && pc.getTransceivers?.().some(tr => tr.sender === s && tr.receiver?.track?.kind === 'audio')));
    if (existing) {
      localAudioSender = existing;
      await existing.replaceTrack(track).catch(() => 0);
    } else {
      localAudioSender = pc.addTrack(track, localStream);
    }
  }
}
async function startRTC(offerer) {
  ensureAudioCtx();
  try { window.KwtNative?.startCallAudio?.(); } catch {}
  try {
    localStream = await acquireMicStream();
    if (S.call) { S.call.micReady = true; S.call.micError = ''; }
  } catch (e) {
    const msg = micErrorMsg(e);
    if (S.call) { S.call.micReady = false; S.call.micError = 'Mic belum aktif — ketuk tombol Mic untuk ulangi'; }
    toast(msg);
  }
  pendingIce = [];
  pc = new RTCPeerConnection({ iceServers: Array.isArray(S.iceServers) && S.iceServers.length ? S.iceServers : DEFAULT_ICE });
  localAudioSender = null;
  if (localStream) {
    const track = localStream.getAudioTracks()[0];
    if (track) {
      track.enabled = !S.call?.muted;
      localAudioSender = pc.addTrack(track, localStream);
    }
  } else if (pc.addTransceiver) {
    // Tetap buka jalur audio dua arah supaya admin bisa menyalakan mic di tengah panggilan tanpa putus
    const tr = pc.addTransceiver('audio', { direction: 'sendrecv' });
    localAudioSender = tr.sender;
  }
  refreshCallButtons();
  pc.onconnectionstatechange = () => {
    const st = pc?.connectionState;
    const note = document.getElementById('cmic-note');
    if (st === 'connected' && remoteAudio) {
      remoteAudio.play?.().catch(() => 0);
      refreshCallButtons();
    } else if (st === 'failed') {
      if (note) note.textContent = 'Koneksi suara terputus, mencoba sambung ulang...';
      try { pc?.restartIce?.(); } catch {}
    } else if (st === 'disconnected') {
      if (note) note.textContent = 'Sinyal suara lemah, menyambung ulang...';
    }
  };
  pc.ontrack = e => {
    const stream = e.streams && e.streams[0] ? e.streams[0] : new MediaStream([e.track]);
    setupRemoteAudio(stream);
  };
  pc.onicecandidate = e => e.candidate && S.call && api('/call/signal', 'POST', { customerId: S.call.cid, signal: { ice: e.candidate } }).catch(() => 0);
  if (offerer) {
    const o = await pc.createOffer({ offerToReceiveAudio: true });
    await pc.setLocalDescription(o);
    api('/call/signal', 'POST', { customerId: S.call.cid, signal: { sdp: pc.localDescription } });
  }
}
// Sinyal diproses berurutan agar kandidat ICE tidak mendahului SDP
function handleSignal(sig) {
  if (sig && typeof sig.peerMuted === 'boolean') {
    if (S.call) {
      S.call.peerMuted = sig.peerMuted;
      refreshCallButtons();
    }
    return;
  }
  sigChain = sigChain.then(() => processSignal(sig)).catch(() => 0);
}
async function flushPendingIce() {
  if (!pc || !pc.remoteDescription) return;
  while (pendingIce.length) {
    const c = pendingIce.shift();
    await pc.addIceCandidate(c).catch(() => 0);
  }
}
async function processSignal(sig) {
  if (!S.call) return;
  await ensureRTC(false);
  if (!pc) return;
  if (sig.sdp) {
    await pc.setRemoteDescription(sig.sdp);
    await flushPendingIce();
    if (sig.sdp.type === 'offer') {
      const a = await pc.createAnswer();
      await pc.setLocalDescription(a);
      api('/call/signal', 'POST', { customerId: S.call.cid, signal: { sdp: pc.localDescription } });
    }
  } else if (sig.ice) {
    if (!pc.remoteDescription) pendingIce.push(sig.ice);
    else await pc.addIceCandidate(sig.ice).catch(() => 0);
  }
}
function startTimer() {
  callSecs = 0; clearInterval(callTimer);
  callTimer = setInterval(() => {
    callSecs++;
    const t = document.getElementById('ctime');
    if (t) t.textContent = fmtT(callSecs);
  }, 1000);
}
const fmtT = s => String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
function drawCall() {
  const L = document.getElementById('call-layer'), c = S.call;
  if (!c) { L.innerHTML = ''; return; }
  const peer = c.peer || {};
  const incoming = c.role === 'callee' && c.state === 'ringing';
  const mOff = !!c.muted || (c.state === 'active' && localStream == null && !c.micReady && !!c.micError);
  const mLbl = !c.micReady && c.micError ? 'Aktifkan Mic' : c.muted ? 'Dibisukan' : 'Bisukan';
  L.innerHTML = `
    <div class="c">
      <div class="call-badge">${ICO.lock}<span>Jalur Privat • ${esc(c.cid)}</span></div>
      <div class="callav"><i></i><i></i><i></i><img src="${peer.avatar ? imgSrc(peer.avatar) : defAv(peer.name)}" referrerpolicy="no-referrer" onerror="this.onerror=null;this.src='${defAv(peer.name)}'" alt=""></div>
      <div class="b" style="font-size:22px">${esc(peer.name || 'Pelanggan')}</div>
      <div style="opacity:.85;margin-top:6px;font-size:15px" id="ctime">${c.state === 'active' ? fmtT(callSecs) : incoming ? 'Panggilan suara masuk...' : 'Memanggil...'}</div>
      <div id="cmic-note" style="color:#fde68a;font-size:12px;margin-top:6px;min-height:16px">${esc(c.micError || (c.peerMuted ? `${c.peer?.name || 'Lawan bicara'} sedang membisukan mikrofon` : ''))}</div>
    </div>
    ${c.state === 'active' ? `<div class="cbtns">
      <div class="cbtn-col"><button class="cb plain ${c.muted ? 'on' : ''}" data-act="mute" title="${mLbl}">${mOff ? ICO.micOff : ICO.mic}</button><span>${mLbl}</span></div>
      <div class="cbtn-col"><button class="cb plain ${c.speaker ? 'on' : ''}" data-act="speaker" title="Speaker">${ICO.speaker}</button><span>${c.speaker ? 'Speaker Aktif' : 'Speaker'}</span></div>
    </div>` : '<div></div>'}
    <div class="cbtns">
      ${incoming
        ? `<div class="cbtn-col"><button class="cb rej" data-act="callreject" title="Tolak">${ICO.callHangup}</button><span>Tolak</span></div>
           <div class="cbtn-col"><button class="cb acc" data-act="callanswer" title="Angkat">${ICO.callAccept}</button><span>Angkat</span></div>`
        : `<div class="cbtn-col"><button class="cb rej" data-act="callend" title="Akhiri">${ICO.callHangup}</button><span>Akhiri</span></div>`}
    </div>
  `;
}
function endCallUI(reason) {
  const hadCall = !!S.call;
  stopCallAlert();
  if (hadCall && reason !== 'silent') playCallEndTone(reason);
  clearInterval(callTimer);
  localStream && localStream.getTracks().forEach(t => t.stop());
  localStream = null;
  localAudioSender = null;
  pc && pc.close(); pc = null;
  pendingIce = [];
  rtcPromise = null; sigChain = Promise.resolve();
  disconnectRemoteAudioGraph();
  if (remoteAudio) {
    try { remoteAudio.pause(); remoteAudio.srcObject = null; } catch {}
  }
  if (callAudioCtx) {
    try { callAudioCtx.close(); } catch {}
    callAudioCtx = null;
  }
  try { window.KwtNative?.endCallAudio?.(); } catch {}
  S.call = null;
  drawCall();
  if (S.chat) openChat(S.chat.customerId, true).catch(() => 0);
  loadChatSummary().then(softRender);
}

// ---------------- INTERACTIVE MODALS ----------------
function openModal(html) {
  const root = document.getElementById('modal-root');
  root.innerHTML = `<div class="modal" id="active-modal"><div class="modal-box">${html}</div></div>`;
  root.querySelector('#active-modal').addEventListener('click', e => {
    if (e.target.id === 'active-modal') closeModal();
  });
}
function closeModal() {
  const root = document.getElementById('modal-root');
  if (root) root.innerHTML = '';
}

async function openGoogleModal() {
  try {
    const cfg = await api('/config');
    S.googleClientId = cfg.googleClientId || '';
  } catch {}

  if (!S.googleClientId) {
    toast('Login Google belum dikonfigurasi di server');
    return;
  }

  if (IS_APP) {
    const url = `${BASE}/api/google/start?source=apk`;
    if (window.KwtNative?.openExternal) {
      window.KwtNative.openExternal(url);
    } else {
      window.open(url, '_system');
    }
    return;
  }

  // Pada Web (PC & HP): gunakan alur Redirect OAuth penuh (tidak pernah stuck di popup)
  location.href = `${BASE}/api/google/start?source=web`;
}

// ---------------- ACTIONS ----------------
const v = id => document.getElementById(id)?.value ?? '';

function keepSignup() {
  const keep = ['s-un', 's-nm', 's-ph', 's-em', 's-pw', 's-pw2'].map(i => [i, v(i)]);
  render();
  keep.forEach(([i, x]) => { const el = document.getElementById(i); if (el && x) el.value = x; });
  if (S.signup.email) { const e = document.getElementById('s-em'); if (e) e.value = S.signup.email; }
}

const actions = {
  logout: () => doLogout(),
  goback: () => {
    if (S.screen === 'editprofil' && S.returnOrder) {
      const ret = S.returnOrder;
      S.returnOrder = null;
      return go('order', ret);
    }
    const prev = S.origin[S.screen];
    if (prev && prev.screen && prev.screen !== S.screen && screens[prev.screen]) {
      return go(prev.screen, prev.params || {});
    }
    go(isAdmin() ? 'dash' : 'home');
  },
  cat: t => { S.catFilter = t.dataset.v; render(); },
  sort: t => { S.sort = t.dataset.v; render(); },
  clrsearch: () => { S.search = ''; render(); },
  filter: t => { S.filter = t.dataset.v; render(); },
  ofilter: t => { S.params.st = t.dataset.v; render(); },
  kastab: t => { S.params.t = t.dataset.v; S.kasCat = ''; render(); },
  kascat: t => { S.kasCat = t.dataset.v; render(); },
  kasfilter: t => { S.params.f = t.dataset.v; render(); },
  togglepw: t => {
    const i = document.getElementById(t.dataset.for);
    if (!i) return;
    const show = i.type === 'password';
    i.type = show ? 'text' : 'password';
    t.innerHTML = show ? ICO.eyeOff : ICO.eye;
  },
  copyid: () => {
    navigator.clipboard?.writeText(S.user.id).catch(() => 0);
    toast(`ID Pelanggan ${S.user.id} disalin`);
  },
  dq: t => {
    const p = S.products.find(x => x.id === S.params.id);
    if (!p) return;
    S.detailQty = Math.min(p.stock || 1, Math.max(1, S.detailQty + (+t.dataset.v)));
    const el = document.getElementById('dq-val'), tot = document.getElementById('dq-tot');
    if (el) el.textContent = S.detailQty;
    if (tot) tot.textContent = rp(p.price * S.detailQty);
  },
  addcart: t => {
    addToCart(+t.dataset.id, 1);
  },
  addcartdetail: t => {
    addToCart(+t.dataset.id, S.detailQty || 1);
  },
  cartqty: t => {
    const id = +t.dataset.id, d = +t.dataset.d;
    const p = S.products.find(x => x.id === id);
    const cur = S.cart.find(x => x.productId === id);
    if (!cur) return;
    const nq = cur.qty + d;
    if (nq <= 0) S.cart = S.cart.filter(x => x.productId !== id);
    else cur.qty = Math.min(p?.stock || 99, nq);
    saveCart(); render();
  },
  cartrm: t => {
    S.cart = S.cart.filter(x => x.productId !== +t.dataset.id);
    saveCart(); render();
  },
  cartclear: () => {
    S.cart = []; saveCart(); render();
  },
  checkoutcart: () => {
    if (!cartItems().length) return toast('Keranjang masih kosong');
    if (!S.user) { toast('Masuk atau buat akun untuk checkout'); return go('login'); }
    if (isAdmin()) return;
    go('order', { fromCart: true, draft: { delivery: 'ambil', payment: 'tunai' } });
  },
  reorder: t => {
    if (!S.user) { toast('Masuk atau buat akun untuk memesan'); return go('signup'); }
    if (isAdmin()) return;
    const o = S.orders.find(x => x.id === t.dataset.id);
    if (!o) return;
    const list = Array.isArray(o.items) && o.items.length ? o.items : [{ productId: o.productId, qty: o.qty }];
    if (list.length === 1) {
      return go('order', { id: list[0].productId, draft: { delivery: 'ambil', qty: list[0].qty, payment: 'tunai' } });
    }
    list.forEach(it => addToCart(it.productId, it.qty, true));
    toast('Produk pesanan ditambahkan ke keranjang');
    go('cart');
  },
  orderdetail: t => {
    if (!S.user) { toast('Masuk atau buat akun untuk memesan'); return go('signup'); }
    if (isAdmin()) return;
    go('order', { id: +t.dataset.id, draft: { delivery: 'ambil', qty: S.detailQty, payment: 'tunai' } });
  },
  quickorder: t => {
    if (!S.user) { toast('Masuk atau buat akun untuk memesan'); return go('signup'); }
    if (isAdmin()) return;
    go('order', { id: +t.dataset.id, draft: { delivery: 'ambil', qty: 1, payment: 'tunai' } });
  },
  orderchg: () => {
    const d = { ...(S.params.draft || {}), qty: Math.max(1, +v('o-qty') || 1) };
    go('order', { id: +v('o-prod'), draft: d });
  },
  oqty: t => {
    const p = S.products.find(x => x.id === (S.params.id || S.products[0]?.id));
    const d = { ...(S.params.draft || {}) };
    d.qty = Math.min(p?.stock || 99, Math.max(1, (d.qty || 1) + (+t.dataset.v)));
    go('order', { id: p.id, draft: d });
  },
  setdel: t => {
    const d = { ...(S.params.draft || {}), delivery: t.dataset.v };
    go('order', { id: S.params.id || S.products[0]?.id, fromCart: !!S.params.fromCart, draft: d });
  },
  setpay: t => {
    const d = { ...(S.params.draft || {}), payment: t.dataset.v };
    go('order', { id: S.params.id || S.products[0]?.id, fromCart: !!S.params.fromCart, draft: d });
  },
  editaddr: () => {
    S.returnOrder = { id: S.params.id || S.products[0]?.id, fromCart: !!S.params.fromCart, draft: { ...(S.params.draft || {}), delivery: 'diantar' } };
    go('editprofil');
  },
  async submitorder() {
    const u = S.user;
    const d = S.params.draft || {};
    const delivery = d.delivery || 'ambil';
    const payment = d.payment || 'tunai';
    if (delivery === 'diantar' && (u.lat == null || !u.address)) {
      document.getElementById('oerr').textContent = 'Isi alamat & titik lokasi GMap di Edit Profil terlebih dahulu';
      return;
    }
    const fromCart = !!S.params.fromCart;
    const payload = fromCart
      ? { items: cartItems().map(x => ({ productId: x.p.id, qty: x.qty })), delivery, payment, address: u.address, lat: u.lat, lng: u.lng }
      : { productId: +v('o-prod'), qty: +v('o-qty'), delivery, payment, address: u.address, lat: u.lat, lng: u.lng };
    const r = await api('/orders', 'POST', payload);
    if (fromCart) { S.cart = []; saveCart(); }
    S.orders.unshift(r.order);
    toast('Pesanan berhasil dibuat!');
    go('odetail', { id: r.order.id });
  },
  async uploadproof(t) {
    const id = t.dataset.id;
    const d = await pickFile(false, 900);
    if (!d) return;
    const r = await api(`/orders/${id}/proof`, 'POST', { proof: d });
    const idx = S.orders.findIndex(x => x.id === id);
    if (idx >= 0) S.orders[idx] = r.order;
    toast('Bukti pembayaran QRIS terkirim ke Admin');
    render();
  },
  viewproof: t => {
    const o = S.orders.find(x => x.id === t.dataset.id);
    if (!o?.paymentProof) return toast('Bukti pembayaran belum diupload');
    document.getElementById('lightbox').innerHTML = `<img src="${imgSrc(o.paymentProof)}" alt="Bukti QRIS">`;
  },
  receipt: t => {
    const o = S.orders.find(x => x.id === t.dataset.id);
    if (!o) return;
    const items = Array.isArray(o.items) && o.items.length ? o.items : [{ name: o.product, price: o.unitPrice, qty: o.qty }];
    const lines = [
      'KWT SEJAHTERA — DUSUN CEPAKA',
      `No. Struk : ${o.id}`,
      `Tanggal   : ${new Date(o.ts).toLocaleString('id-ID')}`,
      `Pelanggan : ${o.customer} (${o.customerId})`,
      '--------------------------------',
      ...items.map(it => `${it.name} x${it.qty} = ${rp(it.price * it.qty)}`),
      '--------------------------------',
      `Subtotal  : ${rp(o.subtotal)}`,
      `Ongkir    : ${rp(o.deliveryFee)}`,
      `TOTAL     : ${rp(o.total)}`,
      `Bayar     : ${o.payment === 'qris' ? 'QRIS' : 'Tunai / COD'}`,
      `Status    : ${o.status}`
    ].join('\n');
    openModal(`<div class="col" style="gap:10px">
      <div class="row"><b class="sp" style="font-size:16px">Struk Pesanan</b><button class="ghost xs" id="rc-x">✕</button></div>
      <div class="receipt-box">
        <div class="c b" style="font-size:14px">KWT SEJAHTERA — DUSUN CEPAKA</div>
        <div class="c mu" style="font-size:11px;margin-bottom:8px">${o.id} • ${new Date(o.ts).toLocaleString('id-ID')}</div>
        <div style="border-top:1px dashed var(--bd2);padding-top:8px;margin-bottom:6px;font-size:12.5px">
          <div><b>Pelanggan:</b> ${esc(o.customer)} (${esc(o.customerId)})</div>
          <div><b>Metode:</b> ${o.delivery === 'ambil' ? 'Ambil di Tempat' : `Diantar (${o.distanceKm} km)`} • ${o.payment.toUpperCase()}</div>
        </div>
        <div style="border-top:1px dashed var(--bd2);border-bottom:1px dashed var(--bd2);padding:8px 0;margin:6px 0;display:flex;flex-direction:column;gap:4px;font-size:13px">
          ${items.map(it => `<div class="row"><span class="sp">${esc(it.name)} ×${it.qty}</span><span>${rp(it.price * it.qty)}</span></div>`).join('')}
        </div>
        <div class="col" style="gap:4px;font-size:13px">
          <div class="row"><span class="mu sp">Subtotal</span><span>${rp(o.subtotal)}</span></div>
          <div class="row"><span class="mu sp">Ongkos Kirim</span><span>${rp(o.deliveryFee)}</span></div>
          <div class="row b" style="font-size:15px"><span class="sp">Total Bayar</span><span style="color:var(--pl)">${rp(o.total)}</span></div>
          <div class="row" style="margin-top:4px"><span class="mu sp">Status</span><span class="pill ${stCls(o.status)}">${o.status}</span></div>
        </div>
      </div>
      <div class="grid2">
        <button type="button" class="sec" id="rc-cp">📋 Salin Struk</button>
        <button type="button" id="rc-pr">🖨️ Cetak</button>
      </div>
    </div>`);
    document.getElementById('rc-x').onclick = closeModal;
    document.getElementById('rc-cp').onclick = () => {
      navigator.clipboard?.writeText(lines).catch(() => 0);
      toast('Struk disalin ke clipboard');
    };
    document.getElementById('rc-pr').onclick = () => window.print();
  },
  async chatorder(t) {
    const o = S.orders.find(x => x.id === t.dataset.id);
    S.chatRef = { orderId: o.id, product: o.product, qty: o.qty };
    await openChat(S.user.id);
    go('chat');
  },
  async chatcust(t) { await openChat(t.dataset.id); go('achat', { cid: t.dataset.id }); },
  async openthread(t) { await openChat(t.dataset.id); go('achat', { cid: t.dataset.id }); },
  delchat: t => {
    const cid = t.dataset.id;
    const nm = t.dataset.name || cid;
    openModal(`<div class="col c" style="gap:10px">
      <div style="font-size:32px">🗑️</div>
      <div class="b" style="font-size:16px">Hapus Chat dengan "${esc(nm)}"?</div>
      <div class="mu">Seluruh riwayat pesan dengan pelanggan ini akan dihapus permanen.</div>
      <div class="grid2"><button type="button" class="sec" id="dc-x">Batal</button><button type="button" class="red" id="dc-ok">Ya, Hapus</button></div>
    </div>`);
    document.getElementById('dc-x').onclick = closeModal;
    document.getElementById('dc-ok').onclick = async () => {
      closeModal();
      await api('/chat/' + encodeURIComponent(cid), 'DELETE');
      if (S.chat?.customerId === cid) S.chat = null;
      await loadChatSummary().catch(() => 0);
      toast('Riwayat chat dihapus');
      if (S.screen === 'achat') go('achats'); else render();
    };
  },
  async delmsg(t) {
    const id = +t.dataset.id;
    await api('/chat/msg/' + id, 'DELETE');
    if (S.chat) S.chat.messages = (S.chat.messages || []).filter(m => m.id !== id);
    await loadChatSummary().catch(() => 0);
    renderChatBody();
    toast('Pesan dihapus');
  },
  star: t => {
    const labels = ['', 'Sangat Kurang', 'Kurang', 'Cukup Baik', 'Bagus', 'Sangat Puas!'];
    S.rev = +t.dataset.v;
    document.querySelectorAll('#starrow button').forEach((b, i) => b.classList.toggle('lit', i < S.rev));
    const lbl = document.getElementById('star-lbl');
    if (lbl) lbl.textContent = labels[S.rev];
  },
  addtag: t => {
    const rv = document.getElementById('rv');
    if (!rv) return;
    rv.value = rv.value ? `${rv.value.trim()}, ${t.dataset.v}` : t.dataset.v;
  },
  async submitrate() {
    await api(`/orders/${S.params.id}/rate`, 'POST', { stars: S.rev, review: v('rv') });
    await loadAll();
    toast('Terima kasih atas penilaian Anda!');
    go('profil');
  },
  async login() {
    try {
      const r = await api('/login', 'POST', { username: v('l-un'), password: v('l-pw') });
      S.token = r.token; S.user = r.user;
      localStorage.setItem('token', r.token);
      toast(`Selamat datang, ${r.user.name}`);
      await afterAuth(true);
    } catch (e) { document.getElementById('lerr').textContent = e.message; }
  },
  google: () => openGoogleModal(),
  async sendotp() {
    const email = v('s-em');
    const r = await api('/otp/send', 'POST', { email });
    Object.assign(S.signup, { otpSent: true, otpCode: r.code || '', delivery: r.delivery || 'instant', email, cooldown: 60 });
    keepSignup();
    toast(r.delivery === 'email' ? 'Kode OTP dikirim ke email Anda' : 'Kode OTP siap diverifikasi');
    clearInterval(S.cdT);
    S.cdT = setInterval(() => {
      S.signup.cooldown--;
      const btn = document.getElementById('btn-sendotp');
      if (S.signup.cooldown <= 0) {
        clearInterval(S.cdT);
        if (btn && !S.signup.verified) { btn.disabled = false; btn.textContent = 'Kirim OTP'; }
      } else if (btn && !S.signup.verified) {
        btn.disabled = true; btn.textContent = S.signup.cooldown + 's';
      }
    }, 1000);
  },
  fillotp: () => {
    const el = document.getElementById('s-otp');
    if (el && S.signup.otpCode) { el.value = S.signup.otpCode; toast('Kode OTP terisi'); }
  },
  async verifyotp() {
    await api('/otp/verify', 'POST', { email: S.signup.email, code: v('s-otp') });
    S.signup.verified = true;
    toast('Email berhasil diverifikasi!');
    keepSignup();
  },
  async signup() {
    const er = document.getElementById('serr');
    try {
      if (!S.signup.verified) throw new Error('Verifikasi email dengan OTP terlebih dahulu');
      if (v('s-pw') !== v('s-pw2')) throw new Error('Konfirmasi password tidak cocok');
      if (!document.getElementById('s-tos').checked) throw new Error('Centang persetujuan syarat & ketentuan');
      const r = await api('/signup', 'POST', {
        username: v('s-un'), name: v('s-nm'), phone: v('s-ph'), email: S.signup.email, password: v('s-pw')
      });
      S.token = r.token; S.user = r.user;
      localStorage.setItem('token', r.token);
      S.signup = { otpSent: false, verified: false, otpCode: '', delivery: '', cooldown: 0, email: '' };
      toast('Akun berhasil dibuat!');
      await afterAuth(true);
    } catch (e) { er.textContent = e.message; }
  },
  async sendreset() {
    const email = v('f-em').trim();
    const r = await api('/reset/send', 'POST', { email });
    Object.assign(S.forgot, { sent: true, email, delivery: r.delivery || 'instant', code: r.code || '', cooldown: 60 });
    render();
    toast(r.delivery === 'email' ? 'Kode OTP reset dikirim ke email Anda' : 'Kode OTP reset siap dipakai');
    clearInterval(S.rCdT);
    S.rCdT = setInterval(() => {
      S.forgot.cooldown--;
      const btn = document.getElementById('btn-sendreset');
      if (S.forgot.cooldown <= 0) {
        clearInterval(S.rCdT);
        if (btn) { btn.disabled = false; btn.textContent = 'Kirim OTP'; }
      } else if (btn) {
        btn.disabled = true; btn.textContent = S.forgot.cooldown + 's';
      }
    }, 1000);
  },
  fillresetotp: () => {
    const el = document.getElementById('f-otp');
    if (el && S.forgot.code) { el.value = S.forgot.code; toast('Kode OTP terisi'); }
  },
  async confirmreset() {
    const er = document.getElementById('ferr');
    try {
      if (v('f-pw') !== v('f-pw2')) throw new Error('Konfirmasi password baru tidak cocok');
      await api('/reset/confirm', 'POST', { email: S.forgot.email || v('f-em'), code: v('f-otp'), password: v('f-pw') });
      S.forgot = { sent: false, email: '', delivery: '', code: '', cooldown: 0 };
      clearInterval(S.rCdT);
      toast('Password berhasil diubah! Silakan login');
      go('login');
    } catch (e) { if (er) er.textContent = e.message; else toast(e.message); }
  },
  async pickavatar() {
    const d = await pickFile(false, 360);
    if (d) { S.user.avatar = d; document.getElementById('ep-av').src = imgSrc(d); toast('Foto dipilih — tekan Simpan'); }
  },
  presetloc: t => {
    const l = PRESET_LOCS[+t.dataset.i];
    if (!l) return;
    document.getElementById('ep-ad').value = l.addr;
    moveEditPin(l.lat, l.lng);
    toast('Titik lokasi terpilih');
  },
  mylocation: () => navigator.geolocation
    ? navigator.geolocation.getCurrentPosition(p => {
        moveEditPin(p.coords.latitude, p.coords.longitude);
        toast('Lokasi GPS berhasil dideteksi');
      }, () => toast('Izin lokasi ditolak — geser pin peta atau tempel link GMap'), { enableHighAccuracy: true, timeout: 10000 })
    : toast('GPS tidak didukung browser'),
  async resolvelink() {
    const raw = v('ep-link').trim();
    if (!raw) return toast('Tempel link atau koordinat Google Maps terlebih dahulu');
    if (actions._resolving) return;
    actions._resolving = true;
    try {
      const r = await api('/map/resolve', 'POST', { input: raw });
      S.routeDist = { key: `${r.lat},${r.lng}`, km: r.km, fee: r.fee, source: r.source };
      moveEditPin(r.lat, r.lng, r);
      toast(`Titik Google Maps terbaca (${r.source === 'jalan' ? 'jarak jalan ' : '±'}${r.km} km)`);
    } finally { actions._resolving = false; }
  },
  openmap: t => {
    const la = t.dataset.lat, lo = t.dataset.lng;
    if (la == null || lo == null) return;
    const url = `https://www.google.com/maps/dir/?api=1&origin=${S.kwt.lat},${S.kwt.lng}&destination=${la},${lo}`;
    if (IS_APP && window.KwtNative?.openExternal) window.KwtNative.openExternal(url);
    else window.open(url, '_blank', 'noopener');
  },
  async saveprofile() {
    const lat = v('ep-lat'), lng = v('ep-lng');
    const r = await api('/me', 'PUT', {
      username: v('ep-un'), name: v('ep-nm'), phone: v('ep-ph'), email: v('ep-em'),
      address: v('ep-ad'), lat: lat === '' ? null : +lat, lng: lng === '' ? null : +lng, avatar: S.user.avatar
    });
    S.user = r.user;
    toast('Profil disimpan & alamat terintegrasi ke pemesanan');
    if (S.returnOrder) {
      const ret = S.returnOrder;
      S.returnOrder = null;
      go('order', ret);
    } else go('profil');
  },
  attach() {
    S.attachOpen = !S.attachOpen;
    document.querySelectorAll('.attach').forEach(x => x.remove());
    const btn = document.querySelector('.compose .plus');
    btn?.classList.toggle('open', S.attachOpen);
    if (S.attachOpen) {
      document.querySelector('.compose:last-child')?.insertAdjacentHTML('beforeend',
        `<div class="attach">
          <button type="button" data-act="cam"><span class="at-ic g">${ICO.camera}</span><span><b>Kamera</b><small class="mu" style="display:block">Ambil foto langsung</small></span></button>
          <button type="button" data-act="media"><span class="at-ic b">${ICO.gallery}</span><span><b>Upload Media</b><small class="mu" style="display:block">Pilih dari galeri</small></span></button>
        </div>`
      );
    }
  },
  async cam() { S.attachOpen = false; document.querySelectorAll('.attach').forEach(x => x.remove()); const d = await pickFile(true, 900); if (d) await sendMsg({ media: d }); },
  async media() { S.attachOpen = false; document.querySelectorAll('.attach').forEach(x => x.remove()); const d = await pickFile(false, 900); if (d) await sendMsg({ media: d }); },
  sendchat: () => sendMsg(),
  rmref: () => { S.chatRef = null; chatScreenRefresh(); },
  enablenotif: () => {
    if (IS_APP) {
      try {
        if (window.KwtNative?.isNotifEnabled?.()) {
          notifyApp('Notifikasi Aktif', 'Dering telepon, chat, dan pesanan akan tampil otomatis.', 'kwt-test');
          render();
          return;
        }
        window.KwtNative?.requestNotifPerm?.();
        setTimeout(() => {
          try {
            if (!window.KwtNative?.isNotifEnabled?.()) window.KwtNative?.openNotifSettings?.();
          } catch {}
        }, 450);
      } catch {}
      return;
    }
    if (!('Notification' in window)) return toast('Browser ini tidak mendukung notifikasi sistem');
    Notification.requestPermission().then(p => {
      toast(p === 'granted' ? 'Notifikasi aktif!' : 'Izin notifikasi belum diaktifkan');
      if (p === 'granted') notifyApp('Notifikasi Aktif', 'Dering telepon, chat, dan pesanan akan tampil otomatis.', 'kwt-test');
      render();
    }).catch(() => 0);
  },
  testnotif: () => {
    if (notifPermState() !== 'granted') return actions.enablenotif();
    notifyApp('Tes Notifikasi KWT Sejahtera', 'Notifikasi telepon, chat & pesanan sudah siap!', 'kwt-test');
  },
  async startcall() {
    ensureNotifPermission();
    if (!(await preflightMic())) return;
    ensureAudioCtx();
    const cid = S.chat.customerId;
    await api('/call/start', 'POST', { customerId: cid });
    S.call = { cid, role: 'caller', state: 'ringing', peer: isAdmin() ? S.chat.customer : { name: 'Admin KWT', avatar: LOGO }, muted: false, speaker: false, peerMuted: false, micReady: false, micError: '' };
    drawCall();
    startRingbackTone();
  },
  async callanswer() {
    if (!S.call) return;
    stopCallAlert();
    ensureAudioCtx();
    if (!S.call.connectTonePlayed) { S.call.connectTonePlayed = true; playCallConnectTone(); }
    S.call.state = 'active';
    try { window.KwtNative?.startCallAudio?.(); } catch {}
    ensureRTC(false); // dialog izin mikrofon muncul tepat saat tombol Angkat ditekan
    await api('/call/answer', 'POST', { customerId: S.call.cid });
    startTimer(); drawCall();
  },
  async callreject() { stopCallAlert(); await api('/call/end', 'POST', { customerId: S.call.cid, reject: true }); },
  async callend() { stopCallAlert(); await api('/call/end', 'POST', { customerId: S.call.cid }); },
  async mute() {
    if (!S.call) return;
    ensureAudioCtx();
    if (!localStream || !localStream.getAudioTracks().length) {
      try {
        localStream = await acquireMicStream();
        S.call.micReady = true;
        S.call.micError = '';
        S.call.muted = false;
        await attachLocalMicToPC();
        refreshCallButtons();
        api('/call/signal', 'POST', { customerId: S.call.cid, signal: { peerMuted: false } }).catch(() => 0);
        toast('Mikrofon aktif');
      } catch (e) {
        S.call.micReady = false;
        S.call.micError = 'Mic belum aktif — ketuk tombol Mic untuk ulangi';
        refreshCallButtons();
        toast(micErrorMsg(e));
      }
      return;
    }
    S.call.muted = !S.call.muted;
    // HANYA mematikan input mikrofon perangkat INI (tidak memengaruhi mikrofon atau suara lawan bicara)
    localStream.getAudioTracks().forEach(a => { a.enabled = !S.call.muted; });
    if (localAudioSender?.track) localAudioSender.track.enabled = !S.call.muted;
    refreshCallButtons();
    api('/call/signal', 'POST', { customerId: S.call.cid, signal: { peerMuted: S.call.muted } }).catch(() => 0);
    toast(S.call.muted ? 'Mikrofon Anda dibisukan' : 'Mikrofon Anda aktif');
  },
  speaker() {
    if (!S.call) return;
    ensureAudioCtx();
    S.call.speaker = !S.call.speaker;
    const on = S.call.speaker;
    try { window.KwtNative?.setSpeaker?.(on); } catch {}
    applySpeakerProfile(on);
    refreshCallButtons();
    toast(on ? 'Loudspeaker aktif (suara lantang)' : 'Mode normal / earpiece aktif');
  },

  // Admin actions
  async setstatus(t) {
    await api(`/orders/${t.dataset.id}/status`, 'PUT', { status: t.value });
    toast(`Status diubah ke ${t.value}`);
    await loadAll(); render();
  },
  async nextstatus(t) {
    await api(`/orders/${t.dataset.id}/status`, 'PUT', { status: t.dataset.st });
    toast(`Pesanan → ${t.dataset.st}`);
    await loadAll(); render();
  },
  async adjstock(t) {
    const p = S.products.find(x => x.id === +t.dataset.id);
    if (!p) return;
    const ns = Math.max(0, p.stock + (+t.dataset.d));
    await api('/products/' + p.id, 'PUT', { stock: ns });
    await loadAll(); render();
    toast(`Stok ${p.name}: ${ns}`);
  },
  async addkas() {
    const amt = +v('k-amt');
    if (!(amt > 0)) return toast('Masukkan nominal lebih dari Rp 0');
    await api('/cashflow', 'POST', { type: S.params.t || 'masuk', category: S.kasCat || 'Lainnya', amount: amt, note: v('k-note') });
    toast('Catatan kas tersimpan');
    await loadAll(); render();
  },
  async delkas(t) {
    await api('/cashflow/' + t.dataset.id, 'DELETE');
    toast('Catatan kas dihapus');
    await loadAll(); render();
  },
  async syncnow(t) {
    const ic = t.querySelector('svg');
    ic?.classList.add('spinning');
    try {
      const cfg = await api('/config');
      if (cfg.qris) S.qris = cfg.qris;
      await loadAll();
      toast('Data tersinkron dengan server');
      render();
    } finally { ic?.classList.remove('spinning'); }
  },
  copyamount: t => {
    navigator.clipboard?.writeText(String(t.dataset.v || '')).catch(() => 0);
    toast(`Nominal ${rp(t.dataset.v)} disalin`);
  },
  cancelorder: t => {
    const id = t.dataset.id;
    openModal(`<div class="col c" style="gap:10px">
      <div style="font-size:32px">⚠️</div>
      <div class="b" style="font-size:16px">Batalkan Pesanan ${esc(id)}?</div>
      <div class="mu">Stok produk akan otomatis dikembalikan dan Admin mendapat pemberitahuan.</div>
      <div class="grid2"><button type="button" class="sec" id="co-x">Kembali</button><button type="button" class="red" id="co-ok">Ya, Batalkan</button></div>
    </div>`);
    document.getElementById('co-x').onclick = closeModal;
    document.getElementById('co-ok').onclick = async () => {
      closeModal();
      const r = await api(`/orders/${id}/cancel`, 'PUT');
      const idx = S.orders.findIndex(x => x.id === id);
      if (idx >= 0) S.orders[idx] = r.order;
      await loadAll();
      toast('Pesanan dibatalkan & stok dikembalikan');
      render();
    };
  },
  qrismodal: () => {
    let curImg = S.qris?.image || '';
    const curName = S.qris?.name || 'KWT Sejahtera Cepaka';
    openModal(`<div class="col" style="gap:8px">
      <div class="row"><b class="sp" style="font-size:16px">Pengaturan QRIS Toko</b><button type="button" class="ghost xs" id="qr-x">✕</button></div>
      <div class="mu">Upload gambar QRIS resmi milik KWT Sejahtera (dari BRI/BSI/GoPay/DANA Bisnis/ShopeePay) agar pelanggan bisa langsung scan &amp; bayar.</div>
      <div class="c" id="qr-prev" style="padding:10px;background:var(--bg2);border:1px solid var(--bd);border-radius:14px">
        ${curImg
          ? `<img src="${imgSrc(curImg)}" style="max-width:190px;max-height:210px;border-radius:10px;margin:0 auto" alt="QRIS">`
          : `<div class="mu" style="padding:18px 0">Belum ada gambar QRIS diunggah</div>`}
      </div>
      <div class="row">
        <button type="button" class="sec sm sp" id="qr-pick">📷 Pilih Foto QRIS</button>
        ${curImg ? `<button type="button" class="red-soft sm" id="qr-del">Hapus QRIS</button>` : ''}
      </div>
      <label>Nama Merchant / Penerima QRIS</label>
      <input id="qr-nm" value="${esc(curName)}" placeholder="Contoh: KWT Sejahtera Cepaka">
      <div class="grid2" style="margin-top:4px">
        <button type="button" class="sec" id="qr-c">Batal</button>
        <button type="button" id="qr-ok">💾 Simpan QRIS</button>
      </div>
    </div>`);
    document.getElementById('qr-x').onclick = document.getElementById('qr-c').onclick = closeModal;
    document.getElementById('qr-pick').onclick = async () => {
      const btn = document.getElementById('qr-pick');
      const orig = btn.innerHTML;
      btn.disabled = true; btn.innerHTML = `<span class="btn-spin"></span> Memuat...`;
      try {
        const d = await pickFile(false, 900);
        if (d) {
          curImg = d;
          document.getElementById('qr-prev').innerHTML = `<img src="${imgSrc(d)}" style="max-width:190px;max-height:210px;border-radius:10px;margin:0 auto" alt="QRIS">`;
          toast('Gambar QRIS dipilih — tekan Simpan');
        }
      } finally { if (document.contains(btn)) { btn.disabled = false; btn.innerHTML = orig; } }
    };
    const delBtn = document.getElementById('qr-del');
    if (delBtn) delBtn.onclick = () => {
      curImg = '';
      document.getElementById('qr-prev').innerHTML = `<div class="mu" style="padding:18px 0">QRIS akan dihapus setelah disimpan</div>`;
    };
    document.getElementById('qr-ok').onclick = async () => {
      const btn = document.getElementById('qr-ok');
      const orig = btn.innerHTML;
      btn.disabled = true; btn.innerHTML = `<span class="btn-spin"></span> Menyimpan...`;
      try {
        const r = await api('/qris', 'PUT', { image: curImg, name: v('qr-nm') });
        S.qris = r.qris;
        closeModal();
        toast(r.qris.image ? 'QRIS toko berhasil disimpan & aktif!' : 'QRIS toko dihapus');
        render();
      } catch (e) {
        toast(e.message);
        if (document.contains(btn)) { btn.disabled = false; btn.innerHTML = orig; }
      }
    };
  },
  exportcsv: t => {
    if (!S.token) return;
    const kind = t.dataset.kind === 'orders' ? 'orders' : 'cashflow';
    const url = `${BASE}/api/export/${kind}.csv?token=${encodeURIComponent(S.token)}`;
    if (IS_APP && window.KwtNative?.openExternal) {
      window.KwtNative.openExternal(url);
      toast('Mengunduh file CSV...');
      return;
    }
    const a = document.createElement('a');
    a.href = url;
    a.download = `laporan-${kind}-kwt.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    toast('Mengunduh laporan CSV...');
  },
  async delprod(t) {
    const p = S.products.find(x => x.id === +t.dataset.id);
    openModal(`<div class="col c" style="gap:10px">
      <div style="font-size:34px">🗑️</div>
      <div class="b" style="font-size:16px">Hapus "${esc(p?.name)}"?</div>
      <div class="mu">Produk akan dihapus dari E-Katalog.</div>
      <div class="grid2"><button class="sec" id="dp-x">Batal</button><button class="red" id="dp-ok">Ya, Hapus</button></div>
    </div>`);
    document.getElementById('dp-x').onclick = closeModal;
    document.getElementById('dp-ok').onclick = async () => {
      closeModal();
      await api('/products/' + t.dataset.id, 'DELETE');
      toast('Produk dihapus');
      await loadAll(); render();
    };
  },
  pform(t) {
    const p = S.products.find(x => x.id === +t.dataset.id) || { name: '', category: 'Olahan', price: '', stock: '', unit: 'bungkus', desc: '', image: '' };
    S.editImg = p.image;
    openModal(`
      <div class="col" style="gap:6px">
        <div class="row"><b class="sp" style="font-size:16px">${p.id ? 'Edit Produk' : 'Tambah Produk Baru'}</b><button class="ghost xs" id="p-x">✕</button></div>
        <div class="row">
          <div class="p-thumb" id="p-prev" style="width:64px;height:64px;border-radius:12px;flex:none">${p.image ? `<img src="${imgSrc(p.image)}" decoding="async">` : '<span style="font-size:26px">🌿</span>'}</div>
          <button type="button" class="sec sm" id="p-img">📷 Pilih Foto Produk</button>
        </div>
        <label>Nama Produk</label><input id="p-nm" value="${esc(p.name)}" placeholder="Contoh: Lele Marinasi">
        <label>Kategori</label><input id="p-ct" value="${esc(p.category)}" placeholder="Ikan Marinasi / Ikan Asap / Olahan Ayam / Olahan Ikan">
        <div class="grid2">
          <div><label>Harga (Rp)</label><input id="p-pr" type="number" value="${p.price}"></div>
          <div><label>Stok</label><input id="p-st" type="number" value="${p.stock}"></div>
        </div>
        <label>Satuan</label><input id="p-un" value="${esc(p.unit)}" placeholder="pack / porsi / ekor / kg">
        <label>Deskripsi</label><textarea id="p-ds" rows="2">${esc(p.desc)}</textarea>
        <div class="grid2" style="margin-top:8px">
          <button type="button" class="sec" id="p-c">Batal</button>
          <button type="button" id="p-ok">💾 Simpan</button>
        </div>
      </div>
    `);
    document.getElementById('p-x').onclick = document.getElementById('p-c').onclick = closeModal;
    document.getElementById('p-img').onclick = async () => {
      const btn = document.getElementById('p-img');
      if (btn.disabled) return;
      const orig = btn.innerHTML;
      btn.disabled = true; btn.innerHTML = `<span class="btn-spin"></span> Memuat foto...`;
      try {
        const d = await pickFile(false, 720);
        if (d) { S.editImg = d; document.getElementById('p-prev').innerHTML = `<img src="${imgSrc(d)}" decoding="async">`; toast('Foto produk dipilih'); }
      } finally {
        if (document.contains(btn)) { btn.disabled = false; btn.innerHTML = orig; }
      }
    };
    document.getElementById('p-ok').onclick = async () => {
      const btn = document.getElementById('p-ok');
      if (btn.disabled) return;
      const orig = btn.innerHTML;
      btn.disabled = true; btn.innerHTML = `<span class="btn-spin"></span> Menyimpan...`;
      try {
        const b = { name: v('p-nm'), category: v('p-ct'), price: v('p-pr'), stock: v('p-st'), unit: v('p-un'), desc: v('p-ds'), image: S.editImg };
        await (p.id ? api('/products/' + p.id, 'PUT', b) : api('/products', 'POST', b));
        closeModal(); toast('Produk tersimpan');
        await loadAll(); render();
      } catch (e) {
        toast(e.message);
        if (document.contains(btn)) { btn.disabled = false; btn.innerHTML = orig; }
      }
    };
  }
};

// Cegah bottom nav / sidebar naik ke atas keyboard saat mengetik form di layar mobile
(function setupKeyboardGuard() {
  const isEditable = el => el && (
    el.tagName === 'TEXTAREA' ||
    el.tagName === 'SELECT' ||
    (el.tagName === 'INPUT' && !['checkbox', 'radio', 'file', 'button', 'submit', 'reset', 'range', 'color'].includes((el.type || '').toLowerCase()))
  );
  let blurTimer = null;
  let maxVh = window.visualViewport ? window.visualViewport.height : window.innerHeight;

  const setKb = open => {
    if (window.innerWidth >= 900) { document.body.classList.remove('kb-open'); return; }
    document.body.classList.toggle('kb-open', !!open);
  };

  document.addEventListener('focusin', e => {
    if (!isEditable(e.target)) return;
    clearTimeout(blurTimer);
    setKb(true);
    setTimeout(() => {
      try { e.target.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch {}
    }, 260);
  });

  document.addEventListener('focusout', () => {
    clearTimeout(blurTimer);
    blurTimer = setTimeout(() => {
      const vpShrunk = window.visualViewport && (maxVh - window.visualViewport.height > 130);
      if (!isEditable(document.activeElement) && !vpShrunk) setKb(false);
    }, 120);
  });

  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', () => {
      const h = window.visualViewport.height;
      if (h > maxVh) maxVh = h;
      const shrunk = (maxVh - h) > 130;
      if (shrunk) setKb(true);
      else if (!isEditable(document.activeElement)) setKb(false);
    });
  }
})();

boot();
