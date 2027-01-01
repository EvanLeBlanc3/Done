/* ============================================================
   Done — daily check-in tracker
   Plain JavaScript, no dependencies. Data lives in localStorage
   (selfies live in IndexedDB).
   ============================================================ */
(function () {
'use strict';

/* ---------- tiny helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const keyOf = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const parseKey = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const addDays = (k, n) => { const d = parseKey(k); d.setDate(d.getDate() + n); return keyOf(d); };
const todayKey = () => keyOf(new Date());
const diffDays = (a, b) => Math.round((parseKey(a) - parseKey(b)) / 864e5);
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const pct = v => Math.round(v * 100);
const mean = a => a.reduce((x, y) => x + y, 0) / (a.length || 1);

/* ---------- palette ---------- */
function hsl2hex(h, s, l) {
  s /= 100; l /= 100;
  const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const x = v => Math.round(255 * v).toString(16).padStart(2, '0');
  return '#' + x(f(0)) + x(f(8)) + x(f(4));
}
const PALETTE = Array.from({ length: 28 }, (_, i) => hsl2hex((i * 360 / 28 + 352) % 360, 74, i % 2 ? 62 : 54));
function ink(hex) {
  const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) > 150 ? '#10131f' : '#ffffff';
}
const labelOf = q => { const t = q.text.replace(/^did you\s+/i, '').replace(/\?\s*$/, ''); return t.charAt(0).toUpperCase() + t.slice(1) + (q.good === 0 ? ' (avoid)' : ''); };

/* ---------- theme list ---------- */
const THEMES = [
  { id: 'midnight', name: 'Midnight', h1: '#1b2250', h2: '#3a3f9e', a: '#8b97ff', bg: '#0d1020' },
  { id: 'daylight', name: 'Daylight', h1: '#3730a3', h2: '#6d5dfc', a: '#4f46e5', bg: '#f3f4fb' },
  { id: 'forest', name: 'Forest', h1: '#12392a', h2: '#1f7a4d', a: '#5fd68f', bg: '#0b1511' },
  { id: 'sunset', name: 'Sunset', h1: '#6a2150', h2: '#d4533f', a: '#ff9566', bg: '#1a0f1f' },
  { id: 'ocean', name: 'Ocean', h1: '#0a4f6b', h2: '#1798ac', a: '#0e8fa8', bg: '#eaf5f8' },
  { id: 'blossom', name: 'Blossom', h1: '#9c2a63', h2: '#e0689a', a: '#d6417f', bg: '#fdf1f5' },
  { id: 'graphite', name: 'Graphite', h1: '#26262b', h2: '#46464f', a: '#e9e9ef', bg: '#101012' }
];

/* ---------- starter questions (in time-of-day order) ----------
   good: 1 = "Yes" is the win, 0 = "No" is the win                */
const SEED = [
  ['sleep',    'Did you get 7–9 hours of sleep last night?', 1],
  ['dream',    'Did you dream last night?', 1],
  ['bed',      'Did you make your bed?', 1],
  ['teeth_am', 'Did you brush your teeth this morning?', 1],
  ['shower',   'Did you take a shower?', 1],
  ['face',     'Did you wash your face?', 1],
  ['shave',    'Did you shave?', 1],
  ['cologne',  'Did you put on cologne?', 1],
  ['vitamins', 'Did you take your vitamins?', 1],
  ['creatine', 'Did you take creatine?', 1],
  ['caffeine', 'Did you have caffeine today?', 0],
  ['breakfast','Did you eat breakfast?', 1],
  ['walk',     'Did you take a walk?', 1],
  ['steps',    'Did you hit 10K steps?', 1],
  ['workout',  'Did you work out?', 1],
  ['abs',      'Did you do an ab exercise?', 1],
  ['lunch',    'Did you eat lunch?', 1],
  ['veg',      'Did you eat a vegetable?', 1],
  ['protein',  'Did you get protein?', 1],
  ['outside',  'Did you spend 30+ minutes outside?', 1],
  ['skill',    'Did you practice a new skill?', 1],
  ['read',     'Did you read a chapter of a book?', 1],
  ['photo',    'Did you take a photo with your camera?', 1],
  ['write',    'Did you write something besides a journal entry?', 1],
  ['newthing', 'Did you try something new?', 1],
  ['artist',   'Did you discover a new artist?', 1],
  ['record',   'Did you listen to a record?', 1],
  ['joy',      'Did you do something purely for the joy of it?', 1],
  ['laugh',    'Did you laugh?', 1],
  ['compliment','Did you compliment someone?', 1],
  ['kind',     'Did you do something kind for someone besides a compliment?', 1],
  ['dinner',   'Did you eat dinner?', 1],
  ['scratch',  'Did you cook a meal from scratch?', 1],
  ['junk',     'Did you eat junk food?', 0],
  ['processed','Did you eat processed food?', 0],
  ['orderout', 'Did you order food out?', 0],
  ['drink',    'Did you drink alcohol?', 0],
  ['smoke',    'Did you smoke anything?', 0],
  ['water',    'Did you drink 3 liters of water?', 1],
  ['buy',      'Did you buy something you didn’t need?', 0],
  ['doom',     'Did you doomscroll?', 0],
  ['social',   'Did you use social media?', 0],
  ['game',     'Did you play a video game?', 0],
  ['mom',      'Did you call Mom?', 1],
  ['dad',      'Did you call Dad?', 1],
  ['sibs',     'Did you call your siblings?', 1],
  ['friend',   'Did you talk to a friend?', 1],
  ['seefriend','Did you see a friend in person?', 1],
  ['cry',      'Did you cry?', 1],
  ['journal',  'Did you journal?', 1],
  ['screens',  'Did you put screens away an hour before bed?', 1],
  ['teeth_pm', 'Did you brush your teeth tonight?', 1],
  ['bed10',    'Did you go to bed before 10 PM?', 1]
];
// the original 26 ids, in their v1.0 order (their colors are fixed by this order)
const ORIG = ['sleep','bed','teeth_am','vitamins','creatine','breakfast','walk','lunch','veg','protein','outside','skill','read','photo','write','joy','dinner','junk','processed','water','mom','dad','sibs','journal','teeth_pm','bed10'];
const SEED_VERSION = 7;
const V2_IDS = ['workout','abs','newthing','artist','compliment','kind','drink','smoke','buy','doom','game','friend','screens'];
const V3_IDS = ['laugh','seefriend','cry'];
const V4_IDS = ['dream','orderout'];
const V6_IDS = ['shower','face','shave','cologne'];
const V7_IDS = ['caffeine'];
// only used to read older backups that predate seedSeen; any starter question added in the future counts as new (99)
const rowVersion = id => ORIG.includes(id) ? 1 : V2_IDS.includes(id) ? 2 : V3_IDS.includes(id) ? 3 : V4_IDS.includes(id) ? 4 : V6_IDS.includes(id) ? 6 : V7_IDS.includes(id) ? 7 : 99;
function hueOf(hex) {
  const n = parseInt(hex.slice(1), 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  if (!d) return 0; const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return (h * 60 + 360) % 360;
}
// pick the color whose hue is farthest from every color already in use
function pickColor(used) {
  const hs = used.map(hueOf); let best = null, bs = -1;
  for (let h = 0; h < 360; h += 4) {
    const sc = hs.length ? Math.min(...hs.map(u => { const d = Math.abs(u - h); return Math.min(d, 360 - d); })) : 999;
    if (sc > bs) { bs = sc; best = h; }
  }
  return hsl2hex(best, 74, used.length % 2 ? 62 : 54);
}
const seedQuestions = () => {
  const used = ORIG.map((_, i) => PALETTE[(i * 9) % 28]);
  return SEED.map(s => {
    const oi = ORIG.indexOf(s[0]); let color;
    if (oi >= 0) color = PALETTE[(oi * 9) % 28]; else { color = pickColor(used); used.push(color); }
    return { id: s[0], text: s[1], good: s[2], color, addedOn: '2000-01-01', off: [] };
  });
};
// Any starter question this install has never seen is slipped into its place (starting today).
// Questions the user deleted forever stay deleted, because their ids are remembered in seedSeen.
function migrateSeed(st) {
  const ver = st.seedV || 1;
  const seen = new Set(Array.isArray(st.seedSeen) ? st.seedSeen : SEED.filter(r => rowVersion(r[0]) <= ver).map(r => r[0]));
  const have = new Set(st.questions.map(q => q.id)), used = st.questions.map(q => q.color), today = todayKey(); let added = 0;
  SEED.forEach((row, i) => {
    if (seen.has(row[0]) || have.has(row[0])) return;
    let idx = st.questions.length;
    for (let j = i - 1; j >= 0; j--) { const k = st.questions.findIndex(q => q.id === SEED[j][0]); if (k >= 0) { idx = k + 1; break; } }
    const color = pickColor(used); used.push(color);
    st.questions.splice(idx, 0, { id: row[0], text: row[1], good: row[2], color, addedOn: today, off: [] });
    have.add(row[0]); added++;
  });
  st.seedSeen = SEED.map(r => r[0]); st.seedV = SEED_VERSION;
  return added;
}

/* ---------- state & storage ---------- */
const STORE = 'done.app.v1';
let persist = true;
/* moodFrom: from this date on, rating mood AND energy is required to finish a day's check-in.
   New installs start at 2000-01-01 (always required). Older installs get "today", so past days keep their streaks. */
const freshState = () => ({ v: 1, questions: seedQuestions(), days: {}, milestones: {}, recapSeen: {}, seedV: SEED_VERSION, seedSeen: SEED.map(r => r[0]), secrets: {}, wxQueue: [], settings: { theme: 'midnight', sound: true, volume: 0.6, weekStart: 0, lastBackup: null, backupNudge: true, backupSnooze: 0, memories: true, memHidden: '', moodFrom: '2000-01-01', freezes: true, freezeFrom: '2000-01-01', weather: false, wxAsked: false, units: /-(US|LR|BS|BZ|KY)\b/i.test(navigator.language || '') ? 'F' : 'C', cbDismiss: '' } });

/* answers: 1 = Yes, 0 = No, 2 = Skip ("doesn't apply today").  A day can also carry mood / energy (1–5), a note and a selfie flag. */
function normalize(s) {
  const out = { v: 1, seedV: Number(s && s.seedV) || 1, seedSeen: Array.isArray(s && s.seedSeen) ? s.seedSeen.map(String) : null, questions: [], days: {}, milestones: null, secrets: null, wxQueue: [], recapSeen: {}, settings: Object.assign(freshState().settings, (s && s.settings) || {}) };
  const qs = Array.isArray(s && s.questions) ? s.questions : [];
  qs.forEach((q, i) => {
    if (!q || !q.id || !q.text) return;
    out.questions.push({
      id: String(q.id), text: String(q.text).slice(0, 160),
      color: /^#[0-9a-f]{6}$/i.test(q.color || '') ? q.color : PALETTE[i % 28],
      good: q.good === 0 ? 0 : 1, addedOn: /^\d{4}-\d{2}-\d{2}$/.test(q.addedOn || '') ? q.addedOn : '2000-01-01',
      off: Array.isArray(q.off) ? q.off.filter(r => r && r.from).map(r => ({ from: r.from, to: r.to || null })) : []
    });
  });
  if (s && s.days && typeof s.days === 'object') {
    Object.keys(s.days).forEach(k => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(k)) return;
      const d = s.days[k]; if (!d || typeof d.a !== 'object' || !d.a) return;
      const a = {}; Object.keys(d.a).forEach(id => { const v = d.a[id]; if (v === 1 || v === 0 || v === 2) a[id] = v; });
      const dd = { a, done: d.done || null }; if (typeof d.note === 'string' && d.note.trim()) dd.note = d.note.slice(0, 500); if (d.photo === true) dd.photo = true;
      if (Array.isArray(d.cb) && d.cb.length) dd.cb = d.cb.filter(x => typeof x === 'string').slice(0, 12);
      if (d.wx && typeof d.wx === 'object') { const w = d.wx, nn = v => (v == null || v === '' || !Number.isFinite(Number(v))) ? null : Number(v); if (nn(w.t) !== null) dd.wx = { t: nn(w.t), f: nn(w.f), c: nn(w.c) || 0, d: w.d === 0 ? 0 : 1, h: nn(w.h), w: nn(w.w), p: nn(w.p), at: nn(w.at), loc: Array.isArray(w.loc) && w.loc.length === 2 ? w.loc.map(Number) : null, a: w.a ? 1 : 0, s: w.s === 'nws' ? 'nws' : 'om' }; }
      [['mood', d.mood], ['energy', d.energy]].forEach(([key, val]) => { val = Math.round(Number(val)); if (val >= 1 && val <= 5) dd[key] = val; });
      out.days[k] = dd;
    });
  }
  if (s && s.milestones && typeof s.milestones === 'object') { out.milestones = {}; Object.keys(s.milestones).forEach(id => { if (/^\d{4}-\d{2}-\d{2}$/.test(s.milestones[id])) out.milestones[id] = s.milestones[id]; }); }
  if (s && s.secrets && typeof s.secrets === 'object') { out.secrets = {}; Object.keys(s.secrets).forEach(id => { if (/^\d{4}-\d{2}-\d{2}$/.test(s.secrets[id])) out.secrets[id] = s.secrets[id]; }); }
  if (s && Array.isArray(s.wxQueue)) out.wxQueue = s.wxQueue.filter(x => x && /^\d{4}-\d{2}-\d{2}$/.test(x.k || '') && Number.isFinite(Number(x.at)) && Number.isFinite(Number(x.lat)) && Number.isFinite(Number(x.lon))).slice(0, 20).map(x => ({ k: x.k, at: Number(x.at), lat: Number(x.lat), lon: Number(x.lon) }));
  if (s && s.recapSeen && typeof s.recapSeen === 'object') Object.keys(s.recapSeen).forEach(id => { out.recapSeen[id] = 1; });
  const t = out.settings; if (!THEMES.some(x => x.id === t.theme)) t.theme = 'midnight';
  t.volume = clamp(Number(t.volume) || 0.6, 0, 1); t.weekStart = t.weekStart === 1 ? 1 : 0; t.sound = t.sound !== false;
  t.backupNudge = t.backupNudge !== false; t.memories = t.memories !== false; t.backupSnooze = Number(t.backupSnooze) || 0; t.memHidden = typeof t.memHidden === 'string' ? t.memHidden : '';
  // data from before this rule existed: the rating requirement starts today, so old days keep their streaks
  const hadFrom = !!(s && s.settings && /^\d{4}-\d{2}-\d{2}$/.test(s.settings.moodFrom || ''));
  if (!hadFrom) t.moodFrom = Object.keys(out.days).length ? todayKey() : '2000-01-01';
  const hadFz = !!(s && s.settings && /^\d{4}-\d{2}-\d{2}$/.test(s.settings.freezeFrom || ''));   // streak freezes start counting from the day you update
  if (!hadFz) t.freezeFrom = Object.keys(out.days).length ? todayKey() : '2000-01-01';
  t.freezes = t.freezes !== false; t.weather = t.weather === true; t.wxAsked = t.wxAsked === true; t.units = t.units === 'C' ? 'C' : 'F'; t.cbDismiss = typeof t.cbDismiss === 'string' ? t.cbDismiss : '';
  return out;
}
function load() {
  try { const raw = localStorage.getItem(STORE); if (raw) { const s = normalize(JSON.parse(raw)); if (s.questions.length) return s; } } catch (e) {}
  return freshState();
}
let state = load();
let saveT = null;
function save() { if (!persist) return; clearTimeout(saveT); saveT = setTimeout(flush, 150); }
function flush() { if (!persist) return; clearTimeout(saveT); try { localStorage.setItem(STORE, JSON.stringify(state)); } catch (e) {} }
window.addEventListener('pagehide', flush);
document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); else onResume(); });
try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}

/* ---------- question / day logic ---------- */
const isActive = q => !(q.off.length && !q.off[q.off.length - 1].to);
const applies = (q, k) => q.addedOn <= k && !q.off.some(r => k >= r.from && (!r.to || k < r.to));
const dayQs = k => { const d = state.days[k], qs = state.questions.filter(q => applies(q, k)); return d && d.cb && d.cb.length ? qs.filter(q => d.cb.includes(q.id)) : qs; };   // a comeback day only asks its lighter list
const isAns = v => v === 1 || v === 0 || v === 2;
/* A skipped question counts as answered (so the day can still be completed and streaks keep going),
   but it's neither a win nor a miss: it's left out of the score, win rates and habit streaks.
   From settings.moodFrom on, a day is only complete once every question is answered AND mood + energy are rated. */
function dayInfo(k) {
  const qs = dayQs(k), d = state.days[k], a = d ? d.a : {};
  let answered = 0, wins = 0, skips = 0;
  qs.forEach(q => { const v = a[q.id]; if (v === 2) { answered++; skips++; } else if (v === 1 || v === 0) { answered++; if (v === q.good) wins++; } });
  const total = qs.length, scorable = total - skips;
  const need = total > 0 && k >= state.settings.moodFrom ? 2 : 0;
  const ratedN = need ? ((d && d.mood >= 1 ? 1 : 0) + (d && d.energy >= 1 ? 1 : 0)) : 0;
  const complete = total > 0 && answered === total && ratedN === need;
  return { qs, a, total, answered, wins, skips, scorable, need, ratedN, prog: answered + ratedN, progTotal: total + need, any: answered > skips, complete, perfect: complete && scorable > 0 && wins === scorable && !(d && d.cb), score: scorable > 0 ? wins / scorable : 0, done: d && d.done };
}
function ensureDay(k) { return state.days[k] || (state.days[k] = { a: {}, done: null }); }
function firstDataKey() { const ks = Object.keys(state.days).filter(k => Object.keys(state.days[k].a).length); return ks.sort()[0] || null; }

/* ---------- sound ---------- */
const Sound = {
  ctx: null, master: null,
  ensure() {
    if (this.ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
      this.ctx = new AC(); this.master = this.ctx.createGain();
      const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3000;
      this.master.connect(lp); lp.connect(this.ctx.destination); return true;
    } catch (e) { return false; }
  },
  unlock() { if (this.ensure() && this.ctx.state === 'suspended') this.ctx.resume(); },
  note(f, at, dur, gain, slide) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at;
    o.type = 'sine'; o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(f * slide, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.05);
  },
  play(name) {
    if (!state.settings.sound || !this.ensure()) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();
    this.master.gain.value = state.settings.volume;
    switch (name) {
      case 'yes': this.note(659, 0, .16, .16); this.note(988, .065, .24, .13); break;
      case 'no': this.note(330, 0, .22, .16, .78); break;
      case 'skip': this.note(494, 0, .11, .1); this.note(440, .08, .16, .08); break;
      case 'clear': this.note(520, 0, .07, .08); break;
      case 'tab': this.note(760, 0, .06, .06, 1.12); break;
      case 'tick': this.note(620, 0, .05, .07); break;
      case 'add': this.note(523, 0, .14, .13); this.note(784, .08, .22, .12); break;
      case 'remove': this.note(440, 0, .2, .12, .6); break;
      case 'milestone': [523, 659, 784, 1047, 1319].forEach((f, i) => this.note(f, i * .08, .5, .1)); this.note(2093, .45, .45, .045); break;
      case 'done': [523, 659, 784, 1047].forEach((f, i) => this.note(f, i * .09, .38, .12)); break;
    }
  }
};
document.addEventListener('pointerdown', () => Sound.unlock(), { passive: true });

/* ---------- toast ---------- */
let toastT;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2200);
}

/* ---------- theme ---------- */
function applyTheme(id, animate) {
  const th = THEMES.find(t => t.id === id) || THEMES[0];
  const root = document.documentElement;
  if (animate) { root.classList.add('theming'); setTimeout(() => root.classList.remove('theming'), 500); }
  root.dataset.theme = th.id;
  $('#themeColor').setAttribute('content', th.h1);
}

/* ---------- portrait lock ----------
   iOS web apps can't truly lock orientation, so when the phone is turned
   sideways the whole app is counter-rotated to stay upright on the device. */
function applyOrientation() {
  const app = $('#app'), w = window.innerWidth, h = window.innerHeight, vv = window.visualViewport;
  app.style.cssText = '';
  if (w <= h) {
    // portrait: when the keyboard is up, shrink the app to the visible area so nothing hides behind it
    const kb = !!(vv && h - vv.height > 120);
    app.classList.toggle('kb', kb);
    if (kb) { app.style.height = vv.height + 'px'; app.style.top = vv.offsetTop + 'px'; }
    return;
  }
  app.classList.remove('kb');
  let ang = typeof window.orientation === 'number' ? window.orientation : ((screen.orientation && screen.orientation.angle) || 90);
  if (ang === 270) ang = -90;
  if (ang === 0 || ang === 180) ang = 90;
  app.style.width = h + 'px'; app.style.height = w + 'px';
  if (ang === 90) {
    app.style.transform = 'translateY(' + h + 'px) rotate(-90deg)';
    app.style.setProperty('--sat', 'env(safe-area-inset-left, 0px)');
  } else {
    app.style.transform = 'translateX(' + w + 'px) rotate(90deg)';
    app.style.setProperty('--sat', 'env(safe-area-inset-right, 0px)');
  }
  app.style.setProperty('--sab', '8px');
}
if (window.visualViewport) { window.visualViewport.addEventListener('resize', () => applyOrientation()); window.visualViewport.addEventListener('scroll', () => applyOrientation()); }
window.addEventListener('resize', applyOrientation);
window.addEventListener('orientationchange', () => { applyOrientation(); setTimeout(applyOrientation, 250); });

/* ============================================================
   NAVIGATION
   ============================================================ */
const TABS = ['checkin', 'trends', 'questions', 'settings'];
let tab = 'checkin';

function setTabIndicator() {
  const i = TABS.indexOf(tab);
  $('#tabInd').style.setProperty('--ti', i);
  $$('.tab').forEach((b, j) => b.classList.toggle('on', j === i));
}
function go(name, silent) {
  flushNote();
  if (name === tab) { const sc = $('#page-' + name + ' .scroll'); if (sc) sc.scrollTo({ top: 0, behavior: 'smooth' }); return; }
  const from = $('#page-' + tab), to = $('#page-' + name);
  const dir = TABS.indexOf(name) > TABS.indexOf(tab) ? 1 : -1;
  to.classList.add('noanim'); to.style.setProperty('--dx', (dir * 26) + 'px');
  renderPage(name);
  void to.offsetWidth;
  to.classList.remove('noanim');
  from.style.setProperty('--dx', (-dir * 26) + 'px');
  from.classList.remove('active'); to.classList.add('active');
  tab = name; setTabIndicator();
  if (!silent) Sound.play('tab');
}
function renderPage(name) {
  ({ checkin: () => renderCheckin('enter'), trends: renderTrends, questions: renderQuestions, settings: renderSettings })[name]();
}

/* ============================================================
   CHECK-IN
   ============================================================ */
let viewKey = todayKey();
let followToday = true;
const ui = { only: false };   // "show only unanswered" speed filter

function renderCheckin(anim) {
  flushNote();
  const k = viewKey, today = todayKey(), d = parseKey(k), info = dayInfo(k);
  $('#weekday').textContent = WEEKDAYS[d.getDay()];
  $('#fulldate').textContent = MONTHS[d.getMonth()] + ' ' + d.getDate() + ', ' + d.getFullYear();
  const chip = $('#todayChip');
  if (k === today) { chip.textContent = 'Today'; chip.className = 'chip'; chip.disabled = true; }
  else { chip.textContent = 'Back to today'; chip.className = 'chip link'; chip.disabled = false; }
  $('#nextDay').disabled = k >= today;
  const pick = $('#datePick'); pick.max = today; pick.value = k;

  const list = $('#qlist');
  list.className = '';
  let shown = info.qs;
  if (ui.only) shown = info.qs.filter(q => !isAns(info.a[q.id]));   // rows stay put once answered, so the list never jumps under your thumb
  if (!info.total) {
    list.innerHTML = '<div class="empty"><b>Nothing to ask yet</b>Add some questions on the Questions tab.</div>';
  } else if (!shown.length) {
    list.innerHTML = '<div class="empty"><b>Everything’s answered</b>Nothing left to do for this day.</div>';
  } else {
    list.innerHTML = shown.map((q, i) => rowHTML(q, info.a[q.id], i)).join('');
  }
  void list.offsetWidth;
  if (anim) list.classList.add(anim === 'enter' ? 'enter' : anim);
  updateProgress(info, false);
  renderStatus(); renderNote(k); renderMood(k); renderPhoto(k); renderWx(k); renderBanner(); renderBackupBanner(); renderMemory();
  $('#checkinScroll').scrollTop = 0;
}
const ybCls = (q, b, v) => 'yb ' + (b === 1 ? 'yes' : b === 0 ? 'no' : 'skip') + (b === v ? ' sel ' + (b === 2 ? 'skp' : b === q.good ? 'win' : 'loss') : '');
const rowCls = (q, v) => v === 2 ? 's' : (v === 1 || v === 0) ? (v === q.good ? 'w' : 'l') : '';
function rowHTML(q, v, i) {
  return '<div class="q ' + rowCls(q, v) + '" data-id="' + esc(q.id) + '" style="--qc:' + q.color + ';--qi:' + ink(q.color) + ';--i:' + Math.min(i, 14) + '">' +
    '<i class="q-bar"></i><div class="q-text">' + esc(q.text) + '</div>' +
    '<div class="yn" role="group" aria-label="' + esc(q.text) + '">' +
    '<button type="button" class="' + ybCls(q, 1, v) + '" data-act="answer" data-a="1" aria-pressed="' + (v === 1) + '">Yes</button>' +
    '<button type="button" class="' + ybCls(q, 0, v) + '" data-act="answer" data-a="0" aria-pressed="' + (v === 0) + '">No</button>' +
    '<button type="button" class="' + ybCls(q, 2, v) + '" data-act="answer" data-a="2" aria-pressed="' + (v === 2) + '" aria-label="Skip, does not apply today">Skip</button>' +
    '</div></div>';
}
function wonText(info) {
  if (info.scorable <= 0) return 'Everything skipped today';
  return info.wins + ' of ' + info.scorable + ' habits won' + (info.skips ? ' · ' + info.skips + ' skipped' : '');
}
function updateProgress(info, animate) {
  const ring = $('#ring'), C = 125.66;
  $('#ringTxt').innerHTML = info.complete ? '<svg viewBox="0 0 24 24" aria-label="Complete"><path d="M6 12.5l4 4 8-9"/></svg>' : (info.total ? info.prog + '/' + info.progTotal : '–');
  $('#ringArc').style.strokeDashoffset = C * (1 - (info.progTotal ? info.prog / info.progTotal : 0));
  ring.classList.toggle('full', info.complete);
  const foot = $('#qfoot');
  if (info.complete) {
    const t = info.done ? new Date(info.done) : null;
    const when = t ? t.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';
    if (!foot.querySelector('.logged')) {
      foot.innerHTML = '<div class="logged"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M7.5 12.5l3.2 3.2L16.5 9"/></svg><div><b>Check-in logged</b><span>' +
        wonText(info) + (when ? ' · ' + when : '') + '</span></div></div>';
    } else foot.querySelector('span').textContent = wonText(info) + (when ? ' · ' + when : '');
  } else if (info.total && info.answered === info.total && info.ratedN < info.need) {
    foot.innerHTML = '<div class="hint last">One last step: tell me how ' + (viewKey === todayKey() ? 'today' : 'that day') + ' felt.<br>' + (info.ratedN ? 'Rate ' + (rated(viewKey, 'mood') == null ? 'your mood' : 'your energy') + ' to finish the check-in.' : 'Rate your mood and energy to finish the check-in.') + '</div>';
  } else foot.innerHTML = info.total ? '<div class="hint">Tap an answer again to clear it.<br>“Skip” means it doesn’t apply today.</div>' : '';
  renderTools(info);
}
function burst() {
  const ring = $('#ring'); const cols = PALETTE.filter((_, i) => i % 2 === 0);
  for (let i = 0; i < 16; i++) {
    const s = document.createElement('i'), a = (i / 16) * Math.PI * 2, r = 34 + Math.random() * 22;
    s.className = 'burst'; s.style.background = cols[i % cols.length];
    s.style.setProperty('--bx', Math.cos(a) * r + 'px'); s.style.setProperty('--by', Math.sin(a) * r + 'px');
    ring.appendChild(s); setTimeout(() => s.remove(), 1000);
  }
}
// when all the questions are answered but mood/energy still need a rating, nudge the user down to the rating card
function nudgeRating(info) {
  if (!(info.total && info.answered === info.total && info.ratedN < info.need)) return false;
  toast('Last step: how did ' + (viewKey === todayKey() ? 'today' : 'that day') + ' feel?');
  setTimeout(() => { const c = $('#qmood .mood-card'); if (c) scrollInto(c, 'center'); }, 420);
  return true;
}
function setAnswer(row, val) {
  const q = state.questions.find(x => x.id === row.dataset.id); if (!q) return;
  const before = dayInfo(viewKey), day = ensureDay(viewKey);
  let cleared = false;
  if (day.a[q.id] === val) { delete day.a[q.id]; cleared = true; } else day.a[q.id] = val;
  const after = dayInfo(viewKey);
  if (after.complete && !before.complete) { day.done = Date.now(); after.done = day.done; }
  if (!after.complete) day.done = null;
  save();
  // repaint row in place
  const v = cleared ? undefined : val;
  row.className = 'q ' + rowCls(q, v);
  $$('.yb', row).forEach(b => {
    const bv = Number(b.dataset.a), sel = bv === v;
    b.className = ybCls(q, bv, v);
    b.setAttribute('aria-pressed', sel);
    if (sel) { void b.offsetWidth; b.classList.add('pop'); }
  });
  updateProgress(after, true); renderMood(viewKey);
  if (cleared) Sound.play('clear'); else if (after.complete && !before.complete) { Sound.play('done'); burst(); toast('Check-in logged ✓'); onCompleted(viewKey); setTimeout(() => { const l = $('#qfoot .logged'); if (l) scrollInto(l, 'nearest'); }, 250); }
  else { Sound.play(val === 1 ? 'yes' : val === 0 ? 'no' : 'skip'); if (!before.complete && after.answered === after.total && before.answered < before.total) nudgeRating(after); }
}
function changeDay(delta) {
  const today = todayKey(), nk = addDays(viewKey, delta);
  if (nk > today) return;
  viewKey = nk; followToday = nk === today;
  renderCheckin(delta > 0 ? 'slide-r' : 'slide-l'); Sound.play('tick');
}
function openDay(k) {
  viewKey = k; followToday = k === todayKey();
  if (tab === 'checkin') renderCheckin('enter'); else { go('checkin'); }
}
function onResume() {
  wxRetry();
  const t = todayKey();
  if (followToday && viewKey !== t) { viewKey = t; if (tab === 'checkin') renderCheckin('enter'); }
  else if (tab === 'checkin') { renderBackupBanner(); renderMemory(); }
  if (tab === 'trends') renderTrends(true);
}

/* ============================================================
   TRENDS
   ============================================================ */
const tr = { view: 'week', anchor: todayKey() };

function periodRange(view, anchor) {
  const a = parseKey(anchor);
  if (view === 'week') { const off = (a.getDay() - state.settings.weekStart + 7) % 7, s = addDays(anchor, -off); return { start: s, end: addDays(s, 6) }; }
  if (view === 'month') return { start: keyOf(new Date(a.getFullYear(), a.getMonth(), 1, 12)), end: keyOf(new Date(a.getFullYear(), a.getMonth() + 1, 0, 12)) };
  return { start: a.getFullYear() + '-01-01', end: a.getFullYear() + '-12-31' };
}
function shiftAnchor(view, anchor, dir) {
  const a = parseKey(anchor);
  if (view === 'week') return addDays(anchor, 7 * dir);
  if (view === 'month') return keyOf(new Date(a.getFullYear(), a.getMonth() + dir, 1, 12));
  return keyOf(new Date(a.getFullYear() + dir, 0, 1, 12));
}
function rangeKeys(s, e) { const out = []; for (let k = s; k <= e; k = addDays(k, 1)) out.push(k); return out; }
function periodLabel(view, r) {
  const s = parseKey(r.start), e = parseKey(r.end);
  if (view === 'week') return MONTHS[s.getMonth()].slice(0, 3) + ' ' + s.getDate() + ' – ' + (s.getMonth() !== e.getMonth() ? MONTHS[e.getMonth()].slice(0, 3) + ' ' : '') + e.getDate();
  if (view === 'month') return MONTHS[s.getMonth()] + ' ' + s.getFullYear();
  return String(s.getFullYear());
}

function mosaic(k, cols, qsOverride) {
  const info = dayInfo(k), qs = qsOverride || info.qs;
  const cells = qs.map(q => { const v = info.a[q.id]; return v === 2 ? '<i class="s"></i>' : v === 1 || v === 0 ? (v === q.good ? '<i style="background:' + q.color + '"></i>' : '<i class="l"></i>') : '<i class="n"></i>'; }).join('');
  return '<div class="mosaic" style="--cols:' + cols + '">' + cells + '</div>';
}

function overallStreaks() { return scanStreak(); }   // streak freezes are part of the streak, see scanStreak()
function habitStreaks() {
  const today = todayKey(), first = firstDataKey(); const res = [];
  if (!first) return res;
  state.questions.filter(isActive).forEach(q => {
    let cur = 0, k = today;
    // 1 = win, 0 = miss, 2 = skipped (doesn't break a streak or add to it), null = blank
    const st = d => { const rec = state.days[d]; if (!rec || !applies(q, d)) return null; const v = rec.a[q.id]; return v === 2 ? 2 : v === 1 || v === 0 ? (v === q.good ? 1 : 0) : null; };
    if (st(k) === null) k = addDays(k, -1);
    while (k >= first) { const s = st(k); if (s === 1) cur++; else if (s !== 2) break; k = addDays(k, -1); }
    let best = 0, run = 0;
    for (let d = first; d <= today; d = addDays(d, 1)) { const s = st(d); if (s === 1) { run++; best = Math.max(best, run); } else if (s !== 2) run = 0; }
    res.push({ q, cur, best });
  });
  return res;
}
function habitRates(keys) {
  const m = {};
  keys.forEach(k => {
    const rec = state.days[k]; if (!rec) return;
    state.questions.forEach(q => {
      if (!applies(q, k)) return; const v = rec.a[q.id]; if (v !== 1 && v !== 0) return;
      const o = m[q.id] || (m[q.id] = { q, a: 0, w: 0 }); o.a++; if (v === q.good) o.w++;
    });
  });
  return Object.values(m).map(o => ({ q: o.q, a: o.a, w: o.w, rate: o.w / o.a }));
}

function renderTrends(keepScroll) {
  const el = $('#trendsScroll'), today = todayKey(), view = tr.view, r = periodRange(view, tr.anchor);
  const keys = rangeKeys(r.start, r.end), elapsed = keys.filter(k => k <= today);
  // header
  $('#trLabel').textContent = periodLabel(view, r);
  $('#trNext').disabled = r.end >= today;
  const tchip = $('#trToday'), here = r.start <= today && today <= r.end;   // does this page already show today?
  tchip.textContent = here ? 'Today' : 'Back to today'; tchip.className = here ? 'chip' : 'chip link'; tchip.disabled = here;
  $('#trSub').textContent = '';
  const seg = $('#trSeg'); seg.style.setProperty('--n', 3); seg.style.setProperty('--i', ['week', 'month', 'year'].indexOf(view));
  $$('button', seg).forEach(b => b.classList.toggle('on', b.dataset.v === view));

  const infos = {}; elapsed.forEach(k => infos[k] = dayInfo(k));
  const withData = elapsed.filter(k => infos[k].any);
  const totalDataDays = Object.keys(state.days).filter(k => Object.keys(state.days[k].a).length).length;
  const sc = overallStreaks();
  const done = elapsed.filter(k => infos[k].complete).length;
  const perfect = elapsed.filter(k => infos[k].perfect).length;
  const avg = withData.length ? mean(withData.map(k => infos[k].score)) : null;
  const periodWord = view === 'week' ? 'week' : view === 'month' ? 'month' : 'year';

  let h = recapCard(view, r);
  h += '<div class="stats">' +
    '<div class="stat hero"><div class="n">' + done + '</div><div class="l">Check-ins done</div><div class="s">of ' + elapsed.length + ' days this ' + periodWord + '</div></div>' +
    '<div class="stat"><div class="n">' + (avg == null ? '–' : pct(avg) + '%') + '</div><div class="l">Average score</div><div class="s">habits won per day</div></div>' +
    '<div class="stat"><div class="n">' + perfect + '</div><div class="l">Perfect days</div><div class="s">every habit won</div></div>' +
    '<div class="stat"><div class="n">' + sc.cur + (sc.cur >= 3 ? ' 🔥' : '') + '</div><div class="l">Day streak</div><div class="s">best ever: ' + sc.best + (state.settings.freezes !== false ? ' · ❄️ ' + sc.bank : '') + '</div></div></div>';

  // --- Day blocks ---
  h += '<div class="card"><div class="card-hd"><h3>' + (view === 'year' ? 'Your year in blocks' : 'Day blocks') + '</h3><button type="button" class="photo-btn" data-act="xpOpen" aria-label="Save as a photo"><svg viewBox="0 0 24 24"><path d="M4 8.5A2.5 2.5 0 016.5 6h1.2l1.1-1.6A1.5 1.5 0 0110 3.8h4a1.5 1.5 0 011.2.6L16.3 6h1.2A2.5 2.5 0 0120 8.5v8a2.5 2.5 0 01-2.5 2.5h-11A2.5 2.5 0 014 16.5z"/><circle cx="12" cy="12.5" r="3.4"/></svg>Save photo</button></div><div class="cap">' +
    (view === 'year' ? 'Brighter = a better day. Tap any day to open it.' : 'Each square is a habit, filled with its color when you won it. Tap a day to open it.') + '</div>';
  if (view === 'week') {
    const cols = Math.ceil(Math.max(1, state.questions.filter(isActive).length) / 2);
    h += keys.map(k => {
      const d = parseKey(k), inf = infos[k], fut = k > today, qs = fut ? state.questions.filter(isActive) : dayQs(k);
      return '<button type="button" class="wrow' + (k === today ? ' today' : '') + '" data-act="openDay" data-day="' + k + '"' + (fut ? ' disabled' : '') + '>' +
        '<div class="wl"><b>' + WEEKDAYS[d.getDay()].slice(0, 3) + '</b><span>' + d.getDate() + '</span>' + (hasNote(k) ? '<em class="ndot"></em>' : '') + wxMini(k) + '</div>' +
        (fut ? '<div class="mosaic" style="--cols:' + cols + '">' + qs.map(() => '<i class="n"></i>').join('') + '</div>' : mosaic(k, Math.ceil(Math.max(1, qs.length) / 2))) +
        '<div class="wr' + (inf && inf.complete ? ' cmp' : '') + '">' + (inf && inf.any ? pct(inf.score) + '%' : sc.frozen[k] ? '❄️' : '—') + '</div></button>';
    }).join('');
  } else if (view === 'month') {
    const first = parseKey(r.start), lead = (first.getDay() - state.settings.weekStart + 7) % 7, cols = Math.ceil(Math.sqrt(Math.max(1, state.questions.filter(isActive).length)));
    const heads = []; for (let i = 0; i < 7; i++) heads.push(WEEKDAYS[(i + state.settings.weekStart) % 7].charAt(0));
    h += '<div class="mhead">' + heads.map(x => '<span>' + x + '</span>').join('') + '</div><div class="mgrid">';
    for (let i = 0; i < lead; i++) h += '<div class="mtile blank"></div>';
    keys.forEach(k => {
      const inf = infos[k], d = parseKey(k), fut = k > today;
      h += '<button type="button" class="mtile' + (fut ? ' fut' : '') + (k === today ? ' today' : '') + (inf && inf.complete ? ' cmp' : '') + '" data-act="openDay" data-day="' + k + '"><span class="dn">' + d.getDate() + '</span>' + (hasNote(k) ? '<em class="ndot abs"></em>' : '') + wxMini(k, true) +
        (inf && inf.any ? mosaic(k, cols) : '') + '</button>';
    });
    h += '</div>';
  } else {
    const y = parseKey(r.start).getFullYear();
    h += '<div class="ygrid">';
    for (let m = 0; m < 12; m++) {
      const first = new Date(y, m, 1, 12), days = new Date(y, m + 1, 0).getDate(), lead = (first.getDay() - state.settings.weekStart + 7) % 7;
      h += '<div class="ym"><b>' + MONTHS[m].slice(0, 3) + '</b><div class="yd">';
      for (let i = 0; i < lead; i++) h += '<span class="yc blank"></span>';
      for (let d = 1; d <= days; d++) {
        const k = y + '-' + pad(m + 1) + '-' + pad(d);
        if (k > today) { h += '<span class="yc fut"></span>'; continue; }
        const inf = infos[k];
        h += inf && inf.any
          ? '<button type="button" class="yc has' + (inf.complete ? ' cmp' : '') + '" style="opacity:' + (0.22 + 0.78 * inf.score).toFixed(2) + '" data-act="openDay" data-day="' + k + '" aria-label="' + k + '"></button>'
          : '<button type="button" class="yc" data-act="openDay" data-day="' + k + '" aria-label="' + k + '"></button>';
      }
      h += '</div></div>';
    }
    h += '</div><div class="legend">Rough day <i style="opacity:.25"></i><i style="opacity:.5"></i><i style="opacity:.75"></i><i></i> Great day</div>';
  }
  h += '</div>';
  h += selfieCard();

  if (!withData.length && !totalDataDays) {
    h += '<div class="card"><div class="empty" style="padding:18px 8px"><b>Trends are warming up</b>Finish a few check-ins and your patterns, streaks and habit stats will show up here.</div></div>';
    el.innerHTML = h; el.classList.add('fade-in'); $$('#trendsScroll > *').forEach((c, i) => c.style.setProperty('--i', i)); return;
  }

  // --- Score chart ---
  let pts = [], labs = [];
  if (view === 'year') {
    const y = parseKey(r.start).getFullYear();
    for (let m = 0; m < 12; m++) {
      const ks = withData.filter(k => parseKey(k).getMonth() === m);
      pts.push(ks.length ? mean(ks.map(k => infos[k].score)) : null); labs.push(MONTHS[m].charAt(0));
    }
  } else {
    keys.forEach((k, i) => {
      pts.push(infos[k] && infos[k].any ? infos[k].score : null);
      const d = parseKey(k);
      labs.push(view === 'week' ? WEEKDAYS[d.getDay()].slice(0, 1) : (d.getDate() === 1 || d.getDate() % 7 === 0 ? String(d.getDate()) : ''));
    });
  }
  if (pts.some(v => v != null)) {
    const showAvg = view === 'month' && pts.filter(x => x != null).length >= 10;
    h += '<div class="card"><h3>Score trend</h3><div class="cap">How many habits you won each ' + (view === 'year' ? 'month (average)' : 'day') + '.' + (showAvg ? ' The dashed line is your 7-day average.' : '') + '</div>' + lineChart(pts, labs, showAvg) + '</div>';
  }

  h += moodCard(view, r, elapsed);
  h += weatherCard(view, r, elapsed);

  // --- Habit board ---
  const rates = habitRates(elapsed).sort((a, b) => b.rate - a.rate || b.a - a.a);
  if (rates.length) {
    h += '<div class="card"><h3>Habit scoreboard</h3><div class="cap">Share of answered days you won each habit this ' + periodWord + '. Skipped days don’t count.</div>';
    if (rates.length > 3) {
      const best = rates[0], worst = rates[rates.length - 1];
      h += '<div class="callouts"><div class="callout" style="--c:' + best.q.color + '"><small>🏆 Strongest</small><b><i></i>' + esc(labelOf(best.q)) + '</b></div>' +
        '<div class="callout" style="--c:' + worst.q.color + '"><small>🌱 Needs love</small><b><i></i>' + esc(labelOf(worst.q)) + '</b></div></div>';
    }
    h += rates.map(o => '<div class="hrow" style="--c:' + o.q.color + ';--w:' + pct(o.rate) + '%"><div class="hn"><i></i><span>' + esc(labelOf(o.q)) + '</span></div><div class="hp">' + pct(o.rate) + '%</div><div class="tr"><i></i></div></div>').join('');
    h += '</div>';
  }

  h += explorerCard(elapsed);

  // --- Hot streaks (all-time) ---
  const hs = habitStreaks();
  const hot = hs.filter(s => s.cur >= 2).sort((a, b) => b.cur - a.cur).slice(0, 8);
  const rec = hs.filter(s => s.best >= 3).sort((a, b) => b.best - a.best)[0];
  if (hot.length || rec) {
    h += '<div class="card"><h3>Hot streaks</h3><div class="cap">Habits you’re winning back-to-back right now.</div>';
    h += hot.length ? '<div class="chips">' + hot.map(s => '<div class="sk" style="--c:' + s.q.color + '"><i></i>' + esc(labelOf(s.q)) + ' <b>' + s.cur + 'd</b></div>').join('') + '</div>' : '<div class="cap" style="margin:0">No active streaks yet — win a habit two days in a row to start one.</div>';
    if (rec) h += '<div class="meta">Record: <b style="color:var(--text)">' + esc(labelOf(rec.q)) + '</b> — ' + rec.best + ' days in a row.</div>';
    h += '</div>';
  }

  // --- Power day (weekday averages, all-time) ---
  if (totalDataDays >= 5) {
    const sums = Array.from({ length: 7 }, () => []);
    Object.keys(state.days).forEach(k => { const inf = dayInfo(k); if (inf.any) sums[parseKey(k).getDay()].push(inf.score); });
    const order = []; for (let i = 0; i < 7; i++) order.push((i + state.settings.weekStart) % 7);
    const avgs = order.map(d => sums[d].length ? mean(sums[d]) : null);
    const bestV = Math.max(...avgs.map(v => v == null ? -1 : v)), bi = avgs.indexOf(bestV);
    const have = avgs.filter(v => v != null), minV = Math.min(...have), rngV = Math.max(...have) - minV;
    if (bestV >= 0) {
      const wkend = [].concat(sums[0], sums[6]), wkday = [].concat(sums[1], sums[2], sums[3], sums[4], sums[5]);
      let note = 'Your best day is <b style="color:var(--text)">' + WEEKDAYS[order[bi]] + '</b> (' + pct(bestV) + '% average).';
      if (wkend.length >= 2 && wkday.length >= 2) { const diff = pct(mean(wkend)) - pct(mean(wkday)); if (Math.abs(diff) >= 3) note += ' Weekends run ' + Math.abs(diff) + ' points ' + (diff > 0 ? 'higher' : 'lower') + ' than weekdays.'; }
      h += '<div class="card"><h3>Power day</h3><div class="cap">Average score by day of the week, all-time.</div><div class="bars">' +
        order.map((d, i) => '<div class="bar' + (i === bi ? ' best' : '') + '"><em>' + (avgs[i] == null ? '' : pct(avgs[i])) + '</em><i style="height:' + (avgs[i] == null ? 4 : (rngV < 0.02 ? 50 : 22 + (avgs[i] - minV) / rngV * 56)) + 'px"></i><span>' + WEEKDAYS[d].slice(0, 1) + '</span></div>').join('') +
        '</div><div class="meta">' + note + '</div></div>';
    }
  }

  // --- Momentum (last 7 vs previous 7) ---
  const win7 = n0 => { const ks = []; for (let i = n0; i < n0 + 7; i++) ks.push(addDays(today, -i)); return habitRates(ks); };
  const cur7 = win7(0), prev7 = win7(7), pm = {}; prev7.forEach(o => pm[o.q.id] = o);
  const moves = cur7.filter(o => pm[o.q.id] && o.a >= 3 && pm[o.q.id].a >= 3 && isActive(o.q)).map(o => ({ q: o.q, from: pm[o.q.id].rate, to: o.rate, d: o.rate - pm[o.q.id].rate }));
  const rising = moves.filter(m => m.d >= .15).sort((a, b) => b.d - a.d).slice(0, 3), slipping = moves.filter(m => m.d <= -.15).sort((a, b) => a.d - b.d).slice(0, 3);
  if (rising.length || slipping.length) {
    const row = (m, up) => '<div class="mv-row" style="--c:' + m.q.color + '"><i></i><span>' + esc(labelOf(m.q)) + '</span><b class="' + (up ? 'up' : 'down') + '">' + (up ? '▲ +' : '▼ −') + Math.abs(pct(m.d)) + '</b></div>';
    h += '<div class="card"><h3>Momentum</h3><div class="cap">Last 7 days vs. the 7 before (percentage points).</div>' + rising.map(m => row(m, true)).join('') + slipping.map(m => row(m, false)).join('') + '</div>';
  }

  // --- Domino effect (all-time) ---
  const dom = dominoes();
  if (dom.length) {
    h += '<div class="card"><h3>Domino effect</h3><div class="cap">Habits that tend to fall together. Based on all your check-ins.</div>' +
      dom.map(d => '<div class="dom"><div class="arrow">When you win</div><div class="t" style="--c:' + d.a.color + '"><i></i>' + esc(labelOf(d.a)) + '</div><div class="arrow">…you’re more likely to also win ↓</div><div class="t" style="--c:' + d.b.color + '"><i></i>' + esc(labelOf(d.b)) + '</div>' +
        '<div class="arrow">You win it <span class="pc">' + pct(d.p1) + '%</span> of the time then, versus ' + pct(d.p0) + '% when you miss the first.</div></div>').join('') + '</div>';
  }

  h += deepDives(view, r, elapsed);
  h += trophyCard(sc);

  el.innerHTML = h;
  el.classList.remove('fade-in'); void el.offsetWidth; el.classList.add('fade-in');
  $$('#trendsScroll > *').forEach((c, i) => c.style.setProperty('--i', Math.min(i, 8)));
  if (keepScroll !== true) el.scrollTop = 0;
}

function dominoes(keys) {
  const qs = state.questions.filter(isActive), rows = [];
  (keys || Object.keys(state.days)).forEach(k => {
    const rec = state.days[k]; if (!rec || !Object.keys(rec.a).length) return;
    const m = {}; qs.forEach(q => { if (!applies(q, k)) return; const v = rec.a[q.id]; if (v === 1 || v === 0) m[q.id] = v === q.good ? 1 : 0; });
    rows.push(m);
  });
  if (rows.length < 14) return [];
  const cands = [];
  for (let i = 0; i < qs.length; i++) for (let j = 0; j < qs.length; j++) {
    if (i === j) continue;
    const A = qs[i], B = qs[j]; let n1 = 0, w1 = 0, n0 = 0, w0 = 0;
    rows.forEach(m => { if (m[A.id] === undefined || m[B.id] === undefined) return; if (m[A.id] === 1) { n1++; w1 += m[B.id]; } else { n0++; w0 += m[B.id]; } });
    if (n1 < 6 || n0 < 4) continue;
    const p1 = w1 / n1, p0 = w0 / n0, lift = p1 - p0;
    if (lift >= .2) cands.push({ a: A, b: B, p1, p0, lift });
  }
  cands.sort((x, y) => y.lift - x.lift);
  const used = new Set(), out = [];
  for (const c of cands) { if (used.has(c.a.id) || used.has(c.b.id)) continue; used.add(c.a.id); used.add(c.b.id); out.push(c); if (out.length === 3) break; }
  return out;
}

/* ============================================================
   QUESTIONS
   ============================================================ */
function flip(container, fn) {
  const first = {}; $$('[data-id]', container).forEach(e => first[e.dataset.id] = e.offsetTop);
  fn();
  $$('[data-id]', container).forEach(e => {
    const f = first[e.dataset.id]; if (f == null) return; const dy = f - e.offsetTop;
    if (dy && e.animate) e.animate([{ transform: 'translateY(' + dy + 'px)' }, { transform: 'none' }], { duration: 280, easing: 'cubic-bezier(.2,.9,.3,1)' });
  });
}
const chevUp = '<svg viewBox="0 0 24 24"><path d="M6 15l6-6 6 6"/></svg>', chevDown = '<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>';
function renderQuestions() {
  const act = state.questions.filter(isActive), ret = state.questions.filter(q => !isActive(q));
  $('#qSub').textContent = act.length + ' daily question' + (act.length === 1 ? '' : 's');
  let h = '<p class="note">Tap a question to edit it. Use the arrows to reorder. Removed questions keep their history.</p><div id="qmanage">';
  h += act.map((q, i) => '<div class="qrow" data-id="' + esc(q.id) + '" style="--qc:' + q.color + '"><button type="button" class="qrow-main" data-act="qEdit" data-id="' + esc(q.id) + '"><i class="dot"></i><span><span class="qt">' + esc(q.text) + '</span>' +
    (q.good === 0 ? '<small>Counts as a win when you answer No</small>' : '') + '</span></button><div class="mv"><button type="button" data-act="qUp" data-id="' + esc(q.id) + '" aria-label="Move up"' + (i === 0 ? ' disabled' : '') + '>' + chevUp + '</button><button type="button" data-act="qDown" data-id="' + esc(q.id) + '" aria-label="Move down"' + (i === act.length - 1 ? ' disabled' : '') + '>' + chevDown + '</button></div></div>').join('');
  h += '</div>';
  if (!act.length) h += '<div class="empty"><b>No questions</b>Tap Add to create your first one.</div>';
  if (ret.length) {
    h += '<div class="sect">Removed questions</div><div class="retired">' + ret.map(q => '<div class="qrow" style="--qc:' + q.color + '"><div class="qrow-main" style="pointer-events:none"><i class="dot"></i><span class="qt">' + esc(q.text) + '</span></div><div class="rbtns"><button type="button" class="mini" data-act="qRestore" data-id="' + esc(q.id) + '">Restore</button><button type="button" class="mini warn" data-act="qPurge" data-id="' + esc(q.id) + '">Delete</button></div></div>').join('') +
      '</div><p class="note">Restoring brings a question back from today on. “Delete” erases it and all its past answers.</p>';
  }
  $('#questionsScroll').innerHTML = h;
}
function moveQ(id, dir) {
  const act = state.questions.filter(isActive), i = act.findIndex(q => q.id === id), j = i + dir;
  if (i < 0 || j < 0 || j >= act.length) return;
  const ai = state.questions.indexOf(act[i]), aj = state.questions.indexOf(act[j]);
  [state.questions[ai], state.questions[aj]] = [state.questions[aj], state.questions[ai]];
  save(); Sound.play('tick');
  const sc = $('#questionsScroll'), top = sc.scrollTop;
  flip($('#qmanage'), () => { renderQuestions(); $('#questionsScroll').scrollTop = top; });
}

/* ---------- sheets ---------- */
function openSheet(html) {
  const root = $('#sheets');
  root.classList.toggle('top', !!((typeof rc !== 'undefined' && rc.open) || (typeof sf !== 'undefined' && sf.open)));   // sit above the recap player when opened from it
  root.innerHTML = '<div class="backdrop" data-act="closeSheet"></div><div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>' + html + '</div>';
  void root.offsetWidth; root.classList.add('open');
  return $('.sheet', root);
}
function closeSheet() {
  const root = $('#sheets'); root.classList.remove('open');
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  setTimeout(() => { if (!root.classList.contains('open')) { root.innerHTML = ''; root.classList.remove('top'); } }, 450);
}
function questionSheet(id) {
  const q = id ? state.questions.find(x => x.id === id) : null;
  const used = new Set(state.questions.filter(isActive).map(x => x.color));
  let color = q ? q.color : (PALETTE.find(c => !used.has(c)) || pickColor(state.questions.filter(isActive).map(x => x.color)));
  let good = q ? q.good : 1;
  const sw = () => PALETTE.map(c => '<button type="button" class="swatch' + (c === color ? ' on' : '') + '" style="--c:' + c + '" data-c="' + c + '" aria-label="Color ' + c + '"></button>').join('');
  const sheet = openSheet('<h2>' + (q ? 'Edit question' : 'New question') + '</h2><p class="sub">' + (q ? 'Changes apply everywhere, including past days.' : 'It will show up on your Check-In starting today.') + '</p>' +
    '<label class="lbl" for="qText">Question</label><input class="field" id="qText" maxlength="120" placeholder="Did you…?" autocomplete="off" autocapitalize="sentences" value="' + (q ? esc(q.text) : '') + '">' +
    '<label class="lbl">Color</label><div class="swatches" id="swatches">' + sw() + '</div>' +
    '<label class="lbl">It’s a win when you answer</label><div class="seg" id="goodSeg" style="--n:2;--i:' + (good === 1 ? 0 : 1) + '"><button type="button" data-g="1" class="' + (good === 1 ? 'on' : '') + '">Yes</button><button type="button" data-g="0" class="' + (good === 0 ? 'on' : '') + '">No</button><i class="seg-ind"></i></div>' +
    '<div class="meta" style="margin-top:8px">Use “No” for things you’re avoiding, like junk food.</div>' +
    '<div class="btns"><button type="button" class="btn primary" id="qSave">' + (q ? 'Save changes' : 'Add question') + '</button>' +
    (q ? '<button type="button" class="btn danger" id="qDel">Remove question</button>' : '') + '<button type="button" class="btn" data-act="closeSheet">Cancel</button></div>');
  $('#swatches', sheet).addEventListener('click', e => {
    const b = e.target.closest('.swatch'); if (!b) return; color = b.dataset.c; $$('.swatch', sheet).forEach(s => s.classList.toggle('on', s === b)); Sound.play('tick');
  });
  $('#goodSeg', sheet).addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; good = Number(b.dataset.g);
    $$('#goodSeg button', sheet).forEach(x => x.classList.toggle('on', x === b)); $('#goodSeg', sheet).style.setProperty('--i', good === 1 ? 0 : 1); Sound.play('tick');
  });
  $('#qSave', sheet).addEventListener('click', () => {
    const text = $('#qText', sheet).value.trim().replace(/\s+/g, ' ');
    if (!text) { $('#qText', sheet).focus(); toast('Type a question first'); return; }
    if (q) { q.text = text; q.color = color; q.good = good; toast('Saved'); Sound.play('add'); }
    else { state.questions.push({ id: 'q' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), text, color, good, addedOn: todayKey(), off: [] }); toast('Question added'); Sound.play('add'); }
    save(); closeSheet(); renderQuestions(); if (tab === 'checkin') renderCheckin();
  });
  const del = $('#qDel', sheet);
  if (del) del.addEventListener('click', () => confirmSheet('Remove this question?', '“' + q.text + '” disappears from your Check-In from today on. Your past answers stay in your history and trends, and you can restore it anytime.', 'Remove', () => {
    q.off.push({ from: todayKey(), to: null }); save(); Sound.play('remove'); renderQuestions(); toast('Question removed');
  }));
}
function confirmSheet(title, body, label, onYes, danger) {
  const sheet = openSheet('<h2>' + esc(title) + '</h2><p class="sub">' + esc(body) + '</p><div class="btns"><button type="button" class="btn ' + (danger ? 'danger' : 'primary') + '" id="cfYes">' + esc(label) + '</button><button type="button" class="btn" data-act="closeSheet">Cancel</button></div>');
  $('#cfYes', sheet).addEventListener('click', () => { closeSheet(); onYes(); });
}

/* ============================================================
   SETTINGS & BACKUP
   ============================================================ */
const icoUp = '<svg viewBox="0 0 24 24"><path d="M12 15V4M7.5 8.5L12 4l4.5 4.5M5 14v5h14v-5"/></svg>';
const icoDown = '<svg viewBox="0 0 24 24"><path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 14v5h14v-5"/></svg>';
const icoCopy = '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="11" height="11" rx="2.5"/><path d="M5 15V6.5A1.5 1.5 0 016.5 5H15"/></svg>';
const icoPaste = '<svg viewBox="0 0 24 24"><path d="M9 4h6v3H9zM7 6H6a1.5 1.5 0 00-1.5 1.5v11A1.5 1.5 0 006 20h12a1.5 1.5 0 001.5-1.5v-11A1.5 1.5 0 0018 6h-1M8 12h8M8 16h5"/></svg>';

function renderSettings() {
  Photos.warm();   // get the selfies ready so the backup export is instant
  const s = state.settings, dayCount = Object.keys(state.days).filter(k => Object.keys(state.days[k].a).length).length;
  const bk = s.lastBackup ? 'Last backup: ' + new Date(s.lastBackup).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }) + '.' : 'You haven’t made a backup yet.';
  let h = '<div class="sect">Color theme</div><div class="themes">' + THEMES.map(t =>
    '<button type="button" class="theme' + (s.theme === t.id ? ' on' : '') + '" data-act="theme" data-t="' + t.id + '"><div class="pv" style="background:linear-gradient(150deg,' + t.h1 + ',' + t.h2 + ')"><i style="background:' + t.a + '"></i><i style="background:' + t.bg + '"></i></div>' +
    '<div class="nm">' + t.name + '<span class="ck"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span></div></button>').join('') + '</div>';
  h += '<div class="sect">Preferences</div><div class="card">' +
    '<div class="set-row"><div>Sound effects<small>Soft sounds on answers and page changes</small></div><label class="sw"><input type="checkbox" id="sndSw"' + (s.sound ? ' checked' : '') + '><i></i></label></div>' +
    '<div class="set-row" style="display:block"><div>Volume</div><input type="range" id="volSl" min="0" max="100" value="' + pct(s.volume) + '" aria-label="Volume"></div>' +
    '<div class="set-row"><div>Week starts on</div><div class="seg" id="wkSeg" style="--n:2;--i:' + s.weekStart + ';width:150px"><button type="button" data-act="weekStart" data-v="0" class="' + (s.weekStart === 0 ? 'on' : '') + '">Sun</button><button type="button" data-act="weekStart" data-v="1" class="' + (s.weekStart === 1 ? 'on' : '') + '">Mon</button><i class="seg-ind"></i></div></div>' +
    '<div class="set-row"><div>Backup reminder<small>Nudge me on Check-In if I haven’t backed up in 2 weeks</small></div><label class="sw"><input type="checkbox" id="bkSw"' + (s.backupNudge ? ' checked' : '') + '><i></i></label></div>' +
    '<div class="set-row"><div>Memories<small>Show “a year ago today” on Check-In</small></div><label class="sw"><input type="checkbox" id="memSw"' + (s.memories ? ' checked' : '') + '><i></i></label></div></div>';
  h += '<div class="sect">Streaks & weather</div><div class="card">' +
    '<div class="set-row"><div>Streak freezes<small>Earn one per 7 check-ins in a row. They cover missed days automatically</small></div><label class="sw"><input type="checkbox" id="frzSw"' + (s.freezes !== false ? ' checked' : '') + '><i></i></label></div>' +
    '<div class="set-row"><div>Log the weather<small>Notes the temperature and conditions where you are when you finish a check-in</small></div><label class="sw"><input type="checkbox" id="wxSw"' + (s.weather ? ' checked' : '') + '><i></i></label></div>' +
    '<div class="set-row"><div>Temperature</div><div class="seg" id="unitSeg" style="--n:2;--i:' + (s.units === 'C' ? 1 : 0) + ';width:150px"><button type="button" data-act="units" data-v="F" class="' + (s.units !== 'C' ? 'on' : '') + '">°F</button><button type="button" data-act="units" data-v="C" class="' + (s.units === 'C' ? 'on' : '') + '">°C</button><i class="seg-ind"></i></div></div>' +
    (s.weather ? '<div class="btns" style="margin-top:6px"><button type="button" class="btn" data-act="wxTest">Check the weather now</button></div>' : '') +
    '<div class="meta">Weather comes from Open-Meteo (free, no account), with the U.S. National Weather Service as a backup. To look it up, your location is sent to them and nothing else. Done keeps only the weather and your location rounded to about 100 m, on this phone and in your backups.</div></div>';
  h += '<div class="sect">Backup & restore</div><div class="card"><div class="btns">' +
    '<button type="button" class="btn primary" data-act="export">' + icoUp + 'Export backup file</button>' +
    '<button type="button" class="btn" data-act="importFile">' + icoDown + 'Import from file</button>' +
    '<div class="btns two"><button type="button" class="btn" data-act="copyBackup">' + icoCopy + 'Copy</button><button type="button" class="btn" data-act="importPaste">' + icoPaste + 'Paste</button></div></div>' +
    '<div class="meta">' + bk + ' Backups include all your questions (the ones you add, remove or reorder too), every answer, note, mood and energy rating, weather, your trophies and secrets, and your settings. Restoring also adds any newer starter questions. Your data lives only on this phone — <b style="color:var(--text)">' + dayCount + ' day' + (dayCount === 1 ? '' : 's') + '</b> and <b style="color:var(--text)">' + state.questions.filter(isActive).length + ' questions</b> right now. ' + selfieMeta() + 'On iPhone, choose “Save to Files” in the share sheet.</div></div>';
  h += '<div class="sect">Danger zone</div><div class="card"><button type="button" class="btn danger" data-act="erase">Erase all data</button></div><div class="about">Done · v2.6</div>';
  $('#settingsScroll').innerHTML = h;
}
function backupPayload() { return { app: 'Done', version: 1, exportedAt: new Date().toISOString(), questions: state.questions, days: state.days, milestones: state.milestones, secrets: state.secrets, recapSeen: state.recapSeen, seedV: state.seedV, seedSeen: state.seedSeen, appVersion: '2.6', settings: state.settings }; }
function markBackup() { save(); if (tab === 'settings') renderSettings(); renderBackupBanner(); }
async function exportBackup() {
  const prev = state.settings.lastBackup; state.settings.lastBackup = Date.now();   // stamped first so the file itself carries the right date
  const payload = backupPayload(), ph = await Photos.all(), np = Object.keys(ph).length; if (np) payload.photos = ph;   // selfies ride along inside the file
  const json = np ? JSON.stringify(payload) : JSON.stringify(payload, null, 2), name = 'Done-backup-' + todayKey() + '.json', withN = np ? ' with ' + np + ' selfie' + (np === 1 ? '' : 's') : '';
  try {
    const file = new File([json], name, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: 'Done backup' }); markBackup(); toast('Backup exported' + withN); return; }
  } catch (e) { if (e && e.name === 'AbortError') { state.settings.lastBackup = prev; return; } }
  try {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' })); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500); markBackup(); toast('Backup saved' + withN);
  } catch (e) { state.settings.lastBackup = prev; toast('Couldn’t save — try Copy instead'); }
}
async function copyBackup() {
  const prev = state.settings.lastBackup; state.settings.lastBackup = Date.now();
  const json = JSON.stringify(backupPayload());
  try { await navigator.clipboard.writeText(json); markBackup(); toast(countSelfies() ? 'Copied. Selfies aren’t included; use Export' : 'Backup copied to clipboard'); }
  catch (e) {
    const sheet = openSheet('<h2>Copy backup</h2><p class="sub">Select all the text below, copy it, and save it somewhere safe (Notes works well).' + (countSelfies() ? ' Selfies aren’t included in a copied backup; use “Export backup file” for those.' : '') + '</p><textarea class="field" id="cpTxt" readonly></textarea><div class="btns"><button type="button" class="btn" data-act="closeSheet">Done</button></div>');
    const t = $('#cpTxt', sheet); t.value = json; t.focus(); t.select(); markBackup();
  }
}
function parseBackup(text) {
  let o; try { o = JSON.parse(text); } catch (e) { throw new Error('That doesn’t look like a Done backup.'); }
  if (!o || !Array.isArray(o.questions) || typeof o.days !== 'object') throw new Error('That file isn’t a Done backup.');
  const s = normalize(o); s.photos = Photos.clean(o.photos); if (!s.questions.length) throw new Error('The backup has no questions in it.'); return s;
}
function offerImport(text) {
  let inc; try { inc = parseBackup(text); } catch (e) { toast(e.message); return; }
  const ph = inc.photos || {}, pn = Object.keys(ph).length; delete inc.photos;
  const n = Object.keys(inc.days).length, customQs = inc.questions.filter(q => !SEED.some(r => r[0] === q.id)).length;
  const sheet = openSheet('<h2>Import this backup?</h2><p class="sub">It contains <b>' + inc.questions.length + ' questions</b>' + (customQs ? ' (' + customQs + ' of your own)' : '') + ' and <b>' + n + ' day' + (n === 1 ? '' : 's') + '</b> of check-ins' + (pn ? ' and <b>' + pn + ' selfie' + (pn === 1 ? '' : 's') + '</b>' : '') + '.</p>' +
    '<div class="btns"><button type="button" class="btn primary" id="imRep">Replace everything on this phone</button><button type="button" class="btn" id="imMerge">Merge with what’s here</button><button type="button" class="btn" data-act="closeSheet">Cancel</button></div>' +
    '<div class="meta">Merge keeps both sets of days; if the same answer exists in both, the backup wins.</div>');
  $('#imRep', sheet).addEventListener('click', async () => { state = inc; const pc = await importPhotos(ph, true); afterImport('Backup restored' + (pc ? ' · ' + pc + ' selfie' + (pc === 1 ? '' : 's') : '')); });
  $('#imMerge', sheet).addEventListener('click', async () => {
    let prev = -1;   // keep the backup's order: new questions go right after the one before them
    inc.questions.forEach(q => { const i = state.questions.findIndex(x => x.id === q.id); if (i >= 0) { state.questions[i] = q; prev = i; } else { state.questions.splice(prev + 1, 0, q); prev++; } });
    state.seedSeen = Array.from(new Set([].concat(state.seedSeen || [], inc.seedSeen || [])));
    Object.keys(inc.days).forEach(k => {
      const l = state.days[k] || (state.days[k] = { a: {}, done: null }), s = inc.days[k];
      Object.assign(l.a, s.a); l.done = s.done || l.done;
      if (s.wx) l.wx = s.wx; if (s.cb) l.cb = s.cb; if (s.note) l.note = s.note; if (s.mood) l.mood = s.mood; if (s.energy) l.energy = s.energy;
    });
    state.milestones = Object.assign({}, state.milestones || {}, inc.milestones || {}); state.secrets = Object.assign({}, state.secrets || {}, inc.secrets || {}); Object.assign(state.recapSeen, inc.recapSeen || {});
    const pc = await importPhotos(ph, false);
    afterImport('Backup merged' + (pc ? ' · ' + pc + ' selfie' + (pc === 1 ? '' : 's') : ''));
  });
}
function afterImport(msg) {
  if (!state.milestones) state.milestones = {};
  if (!state.secrets) state.secrets = {};
  const added = migrateSeed(state);
  if (added) msg += ' · ' + added + ' new starter question' + (added === 1 ? '' : 's') + ' added';
  if (!state.settings.lastBackup) state.settings.lastBackup = Date.now();   // you just restored from a backup, so there's no need to nag right away
  checkMilestones(false); save(); flush(); closeSheet(); applyTheme(state.settings.theme, true);
  Sound.play('add'); toast(msg); viewKey = todayKey(); followToday = true; renderSettings(); renderCheckin(); renderQuestions();
}
function pasteSheet() {
  const sheet = openSheet('<h2>Paste a backup</h2><p class="sub">Paste the backup text you copied earlier.</p><textarea class="field" id="psTxt" placeholder="{ &quot;app&quot;: &quot;Done&quot; … }"></textarea><div class="btns"><button type="button" class="btn primary" id="psGo">Continue</button><button type="button" class="btn" data-act="closeSheet">Cancel</button></div>');
  $('#psGo', sheet).addEventListener('click', () => { const v = $('#psTxt', sheet).value.trim(); if (!v) { toast('Paste your backup text first'); return; } closeSheet(); setTimeout(() => offerImport(v), 330); });
}
$('#fileIn').addEventListener('change', e => {
  const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
  const rd = new FileReader(); rd.onload = () => offerImport(String(rd.result)); rd.onerror = () => toast('Couldn’t read that file'); rd.readAsText(f);
});

/* ============================================================
   SHARED SMALL HELPERS (notes, dates, colors)
   ============================================================ */
const hasNote = k => !!(state.days[k] && state.days[k].note);
const fmtDate = (k, withYear) => { const d = parseKey(k); return MONTHS[d.getMonth()].slice(0, 3) + ' ' + d.getDate() + (withYear ? ', ' + d.getFullYear() : ''); };
function shade(hex, t) { // mix with black by t (0..1)
  const n = parseInt(hex.slice(1), 16), f = 1 - t;
  const x = v => Math.round(v * f).toString(16).padStart(2, '0');
  return '#' + x(n >> 16) + x((n >> 8) & 255) + x(n & 255);
}
const habitBase = q => { const t = q.text.replace(/^did you\s+/i, '').replace(/\?\s*$/, ''); return t.charAt(0).toUpperCase() + t.slice(1); };
const habitName = q => (q.good === 0 ? 'Avoided: ' : '') + habitBase(q);
const reducedMotion = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ============================================================
   DAILY NOTE
   ============================================================ */
let noteT = null;
function noteLabel(k) {
  if (k === todayKey()) return 'today';
  if (k === addDays(todayKey(), -1)) return 'yesterday';
  const d = parseKey(k); return WEEKDAYS[d.getDay()].slice(0, 3) + ', ' + fmtDate(k);
}
function renderNote(k) {
  const n = (state.days[k] && state.days[k].note) || '';
  $('#qnote').innerHTML = '<div class="note-card"><label class="note-h" for="noteTx"><svg viewBox="0 0 24 24"><path d="M4 20h4L19 9a2.1 2.1 0 00-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg><span>Note for ' + esc(noteLabel(k)) + '</span><em id="noteSaved">Saved</em></label>' +
    '<textarea id="noteTx" data-day="' + k + '" maxlength="500" rows="3" placeholder="Optional. Anything worth remembering about this day?">' + esc(n) + '</textarea></div>';
}
function saveNote(k, v) {
  v = v.replace(/\s+$/, '');
  if (v) { ensureDay(k).note = v.slice(0, 500); }
  else if (state.days[k]) delete state.days[k].note;
  save();
  const s = $('#noteSaved'); if (s) { s.classList.add('show'); clearTimeout(s._t); s._t = setTimeout(() => s.classList.remove('show'), 1400); }
}
function flushNote() {
  const t = $('#noteTx'); if (!t) return;
  clearTimeout(noteT);
  const cur = (state.days[t.dataset.day] && state.days[t.dataset.day].note) || '';
  if (t.value.replace(/\s+$/, '') !== cur) saveNote(t.dataset.day, t.value);
}

/* ============================================================
   MILESTONES
   ============================================================ */
const STREAK_MS = [[3, 'Hat Trick'], [7, 'One Full Week'], [14, 'Fortnight Fighter'], [30, 'Monthly Master'], [50, 'Fifty Strong'], [100, 'Century Club'], [200, 'Unstoppable'], [365, 'Full Orbit']];
const TOTAL_MS = [[1, 'Day One'], [10, 'Getting Going'], [25, 'Habit Forming'], [50, 'Fifty Down'], [100, 'Triple Digits'], [250, 'Seasoned Pro'], [365, 'A Year’s Worth'], [500, 'Five Hundred Club'], [1000, 'Legendary']];
const PERFECT_MS = [[1, 'Flawless'], [10, 'Perfect Ten'], [25, 'Quarter Perfect'], [50, 'Fifty Flawless'], [100, 'Perfection Club']];
const HABIT_MS = [[30, 'Locked In'], [100, 'Habit Legend']];
const MS_DEFS = [];
STREAK_MS.forEach(a => MS_DEFS.push({ id: 'streak:' + a[0], kind: 'streak', n: a[0], title: a[1], desc: a[0] + ' days of full check-ins in a row' }));
TOTAL_MS.forEach(a => MS_DEFS.push({ id: 'total:' + a[0], kind: 'total', n: a[0], title: a[1], desc: a[0] === 1 ? 'Your very first completed check-in' : a[0] + ' completed check-ins' }));
PERFECT_MS.forEach(a => MS_DEFS.push({ id: 'perfect:' + a[0], kind: 'perfect', n: a[0], title: a[1], desc: a[0] === 1 ? 'A day where every single habit was a win' : a[0] + ' days with every habit won' }));
const KIND_RANK = { streak: 3, perfect: 2, total: 1, habit: 0 };
function msDef(id) {
  if (id.startsWith('secret:')) { const sd = SECRET_DEFS.find(x => x.id === id.slice(7)); return sd ? { id, kind: 'secret', n: 0, title: sd.title, desc: sd.desc, emoji: sd.emoji } : null; }
  const f = MS_DEFS.find(d => d.id === id); if (f) return f;
  const m = /^habit:(.+):(\d+)$/.exec(id); if (!m) return null;
  const q = state.questions.find(x => x.id === m[1]), n = Number(m[2]), h = HABIT_MS.find(a => a[0] === n); if (!q || !h) return null;
  return { id, kind: 'habit', n, title: h[1], desc: habitBase(q) + ': won ' + n + ' days in a row', color: q.color };
}
function evalMilestones() {
  const out = {}, first = firstDataKey(), today = todayKey(); if (!first) return out;
  let total = 0, perfect = 0; const hr = {}, scn = scanStreak();
  for (let k = first; k <= today; k = addDays(k, 1)) {
    const inf = dayInfo(k), rec = state.days[k];
    if (inf.complete) { total++; if (inf.perfect) perfect++; }
    const rn = scn.runAt[k] || 0; STREAK_MS.forEach(a => { if (rn >= a[0] && !out['streak:' + a[0]]) out['streak:' + a[0]] = k; });
    TOTAL_MS.forEach(a => { if (total >= a[0] && !out['total:' + a[0]]) out['total:' + a[0]] = k; });
    PERFECT_MS.forEach(a => { if (perfect >= a[0] && !out['perfect:' + a[0]]) out['perfect:' + a[0]] = k; });
    state.questions.forEach(q => {
      const v = rec && applies(q, k) ? rec.a[q.id] : undefined;
      if (v !== 2) hr[q.id] = (v === 1 || v === 0) && v === q.good ? (hr[q.id] || 0) + 1 : 0;   // a skipped day neither adds to nor breaks a habit streak
      HABIT_MS.forEach(a => { const id = 'habit:' + q.id + ':' + a[0]; if (hr[q.id] >= a[0] && !out[id]) out[id] = k; });
    });
  }
  return out;
}
function checkMilestones(celebrate) {
  if (!state.milestones) state.milestones = {};
  if (!state.secrets) state.secrets = {};
  const found = evalMilestones(), fresh = [], sfound = evalSecrets(), sfresh = [];
  Object.keys(found).forEach(id => { if (!state.milestones[id]) { state.milestones[id] = found[id]; fresh.push(id); } });
  Object.keys(sfound).forEach(id => { if (!state.secrets[id]) { state.secrets[id] = sfound[id]; sfresh.push('secret:' + id); } });
  if (!fresh.length && !sfresh.length) return;
  save();
  if (!celebrate) return;
  fresh.sort((a, b) => { const A = msDef(a), B = msDef(b); return (KIND_RANK[B.kind] - KIND_RANK[A.kind]) || (B.n - A.n); });
  const queue = fresh.filter(id => msDef(id)).slice(0, 4).concat(sfresh.filter(id => msDef(id)).slice(0, 3));
  setTimeout(() => showCelebration(queue, true), 1150);
}
function allTimeCounts() {
  let total = 0, perfect = 0;
  Object.keys(state.days).forEach(k => { const i = dayInfo(k); if (i.complete) { total++; if (i.perfect) perfect++; } });
  return { total, perfect };
}

/* ---------- badge art ---------- */
let badgeN = 0;
const BADGE_ICON = {
  streak: 'M12 2.5c.8 3.6 5.2 5.2 5.2 10a5.2 5.2 0 11-10.4 0c0-2.2 1-3.5 2.2-4.6.1 1.8.9 2.8 2 3.1-.9-3.2-.8-6 1-8.5z',
  perfect: 'M12 2.8l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 16.8 6.6 19.7l1-6.1L3.2 9.3l6.1-.9z',
  habit: 'M13 2.5L5.5 13.5H11l-1 8 8-11.5h-5.5z',
  total: 'M6.5 12.5l3.6 3.6 7.4-8'
};
function badgeSVG(def, locked) {
  if (def.kind === 'secret') return secretBadge(def, locked);
  const id = 'bd' + (++badgeN), c = def.kind === 'streak' ? ['#ffb04a', '#ff4f6d'] : def.kind === 'perfect' ? ['#ffe27a', '#ff9f1c'] : def.kind === 'total' ? ['#8fa0ff', '#9a5cff'] : [def.color || '#6ee7b7', shade(def.color || '#10b981', .5)];
  const label = String(def.n), fs = label.length >= 4 ? 24 : label.length === 3 ? 29 : 35;
  const txt = locked ? 'var(--muted)' : (def.kind === 'perfect' ? '#4a2a00' : '#fff');
  const ico = def.kind === 'total'
    ? '<path d="' + BADGE_ICON.total + '" fill="none" stroke="' + (locked ? 'var(--muted)' : '#fff') + '" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" transform="translate(36.5 13) scale(1.1)"/>'
    : '<path d="' + BADGE_ICON[def.kind] + '" style="fill:' + (locked ? 'var(--muted)' : def.kind === 'perfect' ? '#4a2a00' : '#fff') + '" transform="translate(36.5 13) scale(1.1)"/>';
  return '<svg viewBox="0 0 100 100" class="badge-svg" aria-hidden="true"><defs><linearGradient id="' + id + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + c[0] + '"/><stop offset="1" stop-color="' + c[1] + '"/></linearGradient></defs>' +
    '<circle cx="50" cy="50" r="47" ' + (locked ? 'style="fill:var(--surface2)"' : 'fill="url(#' + id + ')"') + '/>' +
    '<circle cx="50" cy="50" r="40.5" fill="none" stroke="' + (locked ? 'var(--line)' : 'rgba(255,255,255,.55)') + '" stroke-width="2" stroke-dasharray="1.5 4.5" stroke-linecap="round"/>' +
    (locked ? '' : '<path d="M14 40a38 38 0 0172-8" fill="none" stroke="rgba(255,255,255,.35)" stroke-width="3" stroke-linecap="round"/>') +
    ico + '<text x="50" y="' + (66 + (35 - fs) * .15) + '" text-anchor="middle" font-size="' + fs + '" font-weight="800" style="fill:' + txt + '">' + label + '</text></svg>';
}

/* ---------- celebration overlay ---------- */
const cel = { q: [], i: 0, fresh: true, raf: 0 };
function celDots() {
  const card = $('#celebrate .cel-card'); if (!card) return; const b = $('.btn', card); let d = $('.cel-dots', card);
  if (!d) { d = document.createElement('div'); d.className = 'cel-dots'; card.insertBefore(d, b); }
  d.innerHTML = cel.q.map((_, i) => '<i' + (i === cel.i ? ' class="on"' : '') + '></i>').join(''); if (b) b.textContent = 'Next';
}
function showCelebration(ids, fresh) {
  if (!ids.length) return;
  if (fresh && cel.fresh && $('#celebrate').classList.contains('open')) { ids.forEach(id => { if (!cel.q.includes(id)) cel.q.push(id); }); celDots(); return; }   // something unlocked while a celebration is showing: add it to the queue
  cel.q = ids; cel.i = 0; cel.fresh = !!fresh;
  const el = $('#celebrate'); el.classList.add('open'); renderCel();
}
function renderCel() {
  const id = cel.q[cel.i], def = msDef(id); if (!def) return closeCel();
  const el = $('#celebrate'), last = cel.i === cel.q.length - 1, when = id.startsWith('secret:') ? (state.secrets || {})[id.slice(7)] : state.milestones && state.milestones[id];
  el.innerHTML = '<canvas id="confetti"></canvas><div class="cel-card"><div class="cel-glow"></div><div class="cel-badge">' + badgeSVG(def) + '</div>' +
    '<div class="cel-kicker">' + (def.kind === 'secret' ? (cel.fresh ? 'Secret achievement unlocked' : 'Secret achievement') : cel.fresh ? 'Milestone unlocked' : 'Milestone earned') + '</div><h2>' + esc(def.title) + '</h2><p>' + esc(def.desc) + '</p>' +
    (when ? '<div class="cel-date">' + (cel.fresh && when === todayKey() ? 'Today' : fmtDate(when, true)) + '</div>' : '') +
    (cel.q.length > 1 ? '<div class="cel-dots">' + cel.q.map((_, i) => '<i' + (i === cel.i ? ' class="on"' : '') + '></i>').join('') + '</div>' : '') +
    '<button type="button" class="btn primary" data-act="celNext">' + (last ? (cel.fresh ? 'Keep going' : 'Close') : 'Next') + '</button></div>';
  Sound.play(cel.fresh ? 'milestone' : 'tick');
  if (cel.fresh) startConfetti();
}
function closeCel() {
  stopConfetti(); const el = $('#celebrate'); el.classList.remove('open'); setTimeout(() => { if (!el.classList.contains('open')) el.innerHTML = ''; }, 450);
}
function stopConfetti() { cancelAnimationFrame(cel.raf); cel.raf = 0; }
function startConfetti() {
  stopConfetti(); const c = $('#confetti'); if (!c || reducedMotion()) return;
  const W = c.clientWidth, H = c.clientHeight, dpr = Math.min(2, window.devicePixelRatio || 1); c.width = W * dpr; c.height = H * dpr;
  const g = c.getContext('2d'); g.scale(dpr, dpr);
  const parts = Array.from({ length: 120 }, (_, i) => ({ x: W / 2 + (Math.random() - .5) * 80, y: H * .42, vx: (Math.random() - .5) * 13, vy: -(7 + Math.random() * 11), s: 5 + Math.random() * 6, c: PALETTE[(Math.random() * 28) | 0], r: Math.random() * 6, vr: (Math.random() - .5) * .5, round: i % 3 === 0 }));
  let last = performance.now(), age = 0;
  (function frame(t) {
    const dt = Math.min(2.2, (t - last) / 16.7); last = t; age += dt * 16.7; g.clearRect(0, 0, W, H);
    parts.forEach(p => {
      p.vy += .28 * dt; p.vx *= .992; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt;
      g.globalAlpha = clamp(1 - (age - 2300) / 1300, 0, 1); g.fillStyle = p.c; g.save(); g.translate(p.x, p.y); g.rotate(p.r);
      if (p.round) { g.beginPath(); g.arc(0, 0, p.s / 2, 0, 7); g.fill(); } else g.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
      g.restore();
    });
    if (age < 3600) cel.raf = requestAnimationFrame(frame); else g.clearRect(0, 0, W, H);
  })(last);
}

/* ---------- trophy case (Trends) ---------- */
function trophyCard(sc) {
  const got = state.milestones || {}, cnt = allTimeCounts();
  const group = (title, kind) => {
    const items = MS_DEFS.filter(d => d.kind === kind);
    return '<div class="tg-h">' + title + '</div><div class="trophies">' + items.map(d => '<button type="button" class="trophy' + (got[d.id] ? '' : ' locked') + '" data-act="badge" data-id="' + d.id + '">' + badgeSVG(d, !got[d.id]) + '<span>' + esc(d.title) + '</span></button>').join('') + '</div>';
  };
  const habitIds = Object.keys(got).filter(id => id.startsWith('habit:')).map(msDef).filter(Boolean).sort((a, b) => b.n - a.n);
  const earnedN = MS_DEFS.filter(d => got[d.id]).length + habitIds.length;
  const nextOf = (list, kind) => list.find(a => !got[kind + ':' + a[0]]);
  const nS = nextOf(STREAK_MS, 'streak'), nT = nextOf(TOTAL_MS, 'total'), nP = nextOf(PERFECT_MS, 'perfect');
  const prog = (lbl, cur, n, color) => '<div class="hrow" style="--c:' + color + ';--w:' + Math.min(100, Math.round(cur / n * 100)) + '%"><div class="hn"><i></i><span>' + lbl + '</span></div><div class="hp">' + cur + '/' + n + '</div><div class="tr"><i></i></div></div>';
  let next = '';
  if (nS) next += prog('Next: ' + nS[1], Math.min(sc.cur, nS[0]), nS[0], '#ff8a3d');
  if (nT) next += prog('Next: ' + nT[1], Math.min(cnt.total, nT[0]), nT[0], '#8a8dff');
  if (nP) next += prog('Next: ' + nP[1], Math.min(cnt.perfect, nP[0]), nP[0], '#ffc02e');
  return '<div class="card"><h3>Trophy case</h3><div class="cap">' + earnedN + ' milestone' + (earnedN === 1 ? '' : 's') + ' earned, all-time. Tap a badge to see it.</div>' + next +
    group('Streaks', 'streak') + group('Check-ins', 'total') + group('Perfect days', 'perfect') +
    (habitIds.length ? '<div class="tg-h">Habit streaks</div><div class="trophies">' + habitIds.map(d => '<button type="button" class="trophy" data-act="badge" data-id="' + d.id + '">' + badgeSVG(d) + '<span>' + esc(d.desc.split(':')[0]) + '</span></button>').join('') + '</div>' : '') + secretSection() + '</div>';
}

/* ============================================================
   RECAP ("Wrapped"-style week / month / year in review)
   ============================================================ */
const recapId = (view, r) => view + ':' + r.start;
function isCompletePeriod(r) { const t = todayKey(); return r.end < t || (r.end === t && dayInfo(t).complete); }
const WORD = { week: 'week', month: 'month', year: 'year' };
function periodTitle(view, r) {
  const s = parseKey(r.start), e = parseKey(r.end);
  if (view === 'year') return String(s.getFullYear());
  if (view === 'month') return MONTHS[s.getMonth()];
  return fmtDate(r.start) + ' – ' + (s.getMonth() !== e.getMonth() ? fmtDate(r.end) : e.getDate());
}

function recapCard(view, r) {
  const today = todayKey(), keys = rangeKeys(r.start, r.end).filter(k => k <= today);
  const n = keys.filter(k => dayInfo(k).any).length; if (!n) return '';
  const ok = isCompletePeriod(r), title = { week: 'Week', month: 'Month', year: 'Year' }[view] + ' in review';
  const sub = ok ? 'Play your ' + periodTitle(view, r) + ' recap' : (r.end === today ? 'Finish today’s check-in to unlock' : 'Unlocks after ' + fmtDate(r.end) + '’s check-in');
  return '<button type="button" class="recap-card' + (ok ? '' : ' lock') + '" data-act="openRecap" data-v="' + view + '" data-a="' + r.start + '"' + (ok ? '' : ' aria-disabled="true"') + '>' +
    '<span class="rcc-ico">' + (ok ? '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z"/></svg>' : '<svg viewBox="0 0 24 24" class="lk"><rect x="5" y="11" width="14" height="9" rx="2.5"/><path d="M8 11V8a4 4 0 018 0v3"/></svg>') + '</span>' +
    '<span class="rcc-t"><b>' + title + '</b><small>' + esc(sub) + '</small></span></button>';
}
function pendingRecap() {
  const today = todayKey();
  for (const view of ['year', 'month', 'week']) {
    let r = periodRange(view, today);
    if (!isCompletePeriod(r)) r = periodRange(view, shiftAnchor(view, today, -1));
    if (state.recapSeen[recapId(view, r)]) continue;
    const n = rangeKeys(r.start, r.end).filter(k => k <= today && dayInfo(k).any).length;
    if (n >= (view === 'week' ? 3 : 5)) return { view, r };
  }
  return null;
}
function renderBanner() {
  const el = $('#qbanner'), p = pendingRecap();
  if (!p) { el.innerHTML = ''; return; }
  const title = p.view === 'year' ? 'Your ' + periodTitle('year', p.r) + ' in review' : p.view === 'month' ? 'Your ' + periodTitle('month', p.r) + ' in review' : 'Your week in review';
  const sub = p.view === 'week' ? periodTitle('week', p.r) + ' · tap to watch' : 'Tap to watch your recap';
  el.innerHTML = '<div class="banner"><button type="button" class="banner-main" data-act="openRecap" data-v="' + p.view + '" data-a="' + p.r.start + '"><span class="rcc-ico"><svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z"/></svg></span><span class="rcc-t"><b>' + esc(title) + '</b><small>' + esc(sub) + '</small></span></button>' +
    '<button type="button" class="banner-x" data-act="bannerX" data-id="' + recapId(p.view, p.r) + '" aria-label="Dismiss"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>';
}

function buildRecap(view, anchor) {
  const today = todayKey(), r = periodRange(view, anchor), keys = rangeKeys(r.start, r.end).filter(k => k <= today);
  const infos = {}; keys.forEach(k => infos[k] = dayInfo(k));
  const data = keys.filter(k => infos[k].any), R = { view, r, id: recapId(view, r), keys, infos, data };
  R.done = keys.filter(k => infos[k].complete);
  R.perfect = keys.filter(k => infos[k].perfect).length;
  R.answers = data.reduce((s, k) => s + infos[k].answered, 0);
  R.avg = data.length ? mean(data.map(k => infos[k].score)) : null;
  const pr = periodRange(view, shiftAnchor(view, r.start, -1)), pd = rangeKeys(pr.start, pr.end).filter(k => k <= today && dayInfo(k).any);
  R.prevAvg = pd.length >= 2 ? mean(pd.map(k => dayInfo(k).score)) : null;
  const minA = view === 'week' ? 2 : view === 'month' ? 3 : 7;
  R.minA = minA;
  R.rates = habitRates(keys).filter(o => o.a >= minA).sort((a, b) => b.rate - a.rate || b.a - a.a);
  let run = 0, best = 0, end = null;
  keys.forEach(k => { if (infos[k].complete) { run++; if (run > best) { best = run; end = k; } } else run = 0; });
  R.run = best; R.runEnd = end; R.runStart = best ? addDays(end, -(best - 1)) : null;
  let hb = null;
  state.questions.forEach(q => { let n = 0; keys.forEach(k => { const rec = state.days[k], v = rec && applies(q, k) ? rec.a[q.id] : undefined; if (v === 2) return; if ((v === 1 || v === 0) && v === q.good) { n++; if (!hb || n > hb.n) hb = { q, n }; } else n = 0; }); });
  R.habitRun = hb;
  R.bestDay = data.reduce((b, k) => !b || infos[k].score > infos[b].score ? k : b, null);
  const ws = state.settings.weekStart, byDow = Array.from({ length: 7 }, () => []), byMon = Array.from({ length: 12 }, () => []);
  data.forEach(k => { const d = parseKey(k); byDow[d.getDay()].push(infos[k].score); byMon[d.getMonth()].push(infos[k].score); });
  R.dowOrder = Array.from({ length: 7 }, (_, i) => (i + ws) % 7);
  R.dow = R.dowOrder.map(d => byDow[d].length ? mean(byDow[d]) : null);
  R.mon = byMon.map(a => a.length ? mean(a) : null);
  const wkend = [].concat(byDow[0], byDow[6]), wkday = [].concat(byDow[1], byDow[2], byDow[3], byDow[4], byDow[5]);
  R.wkendDiff = wkend.length >= 2 && wkday.length >= 3 ? mean(wkend) - mean(wkday) : 0;
  R.movers = []; R.halfGain = 0;
  if (view !== 'week' && keys.length >= 14) {
    const mid = Math.floor(keys.length / 2), a = keys.slice(0, mid), b = keys.slice(mid), m1 = {}; habitRates(a).forEach(o => m1[o.q.id] = o);
    R.movers = habitRates(b).filter(o => m1[o.q.id] && o.a >= 3 && m1[o.q.id].a >= 3).map(o => ({ q: o.q, from: m1[o.q.id].rate, to: o.rate, d: o.rate - m1[o.q.id].rate })).sort((x, y) => y.d - x.d);
    const da = a.filter(k => infos[k].any), db = b.filter(k => infos[k].any);
    if (da.length >= 3 && db.length >= 3) R.halfGain = mean(db.map(k => infos[k].score)) - mean(da.map(k => infos[k].score));
  }
  R.trophies = Object.keys(state.milestones || {}).filter(id => state.milestones[id] >= r.start && state.milestones[id] <= r.end && msDef(id)).sort((a, b) => (KIND_RANK[msDef(b).kind] - KIND_RANK[msDef(a).kind]) || (msDef(b).n - msDef(a).n));
  R.notes = data.filter(k => hasNote(k)).sort((a, b) => infos[b].score - infos[a].score || (a < b ? -1 : 1)).slice(0, 3).sort();
  R.noteCount = keys.filter(k => hasNote(k)).length;
  return extendRecap(R);
}
function personaOf(R) {
  const rate = R.done.length / Math.max(1, R.keys.length);
  if (R.avg >= .85) return ['The Machine', 'Nearly every habit, nearly every day. Are you sure you’re not a robot?'];
  if (R.keys.length >= 5 && rate >= .9) return ['The Clockwork', 'You showed up almost every single day. Reliable is a superpower.'];
  if (R.halfGain >= .08) return ['The Climber', 'You got stronger as it went. That trend line points up and to the right.'];
  if (R.wkendDiff >= .08) return ['The Weekend Warrior', 'You save your best for the days off. Rest and win. Respect.'];
  if (R.wkendDiff <= -.08) return ['The Weekday Pro', 'Routine is your fuel. When the structure is there, you thrive.'];
  if (R.avg >= .65) return ['The Steady Hand', 'No drama, just solid progress. Slow and steady keeps winning.'];
  return ['The Fresh Starter', 'Every check-in is a new beginning, and you keep beginning. That’s the whole game.'];
}

const RC_BG = [['#3b1fa3', '#d9338f'], ['#0a5c8a', '#14b39b'], ['#a8301a', '#f0922a'], ['#1b2b97', '#4a86ff'], ['#0f6b3f', '#6fa31c'], ['#661b6e', '#ff6a5e']];
const rcBg = (i, a) => 'linear-gradient(165deg,' + RC_BG[i % RC_BG.length][0] + ',' + RC_BG[i % RC_BG.length][1] + ')';
const cnt = (n, suf) => '<span class="cnt" data-n="' + n + '" data-suf="' + (suf || '') + '">0' + (suf || '') + '</span>';

function rcBars(vals, labels, hi) {
  const have = vals.filter(x => x != null), mn = Math.min(...have), rg = Math.max(...have) - mn;
  return '<div class="rc-bars">' + vals.map((x, i) => '<div class="b' + (i === hi ? ' hi' : '') + '"><i style="--h:' + (x == null ? 4 : rg < .02 ? 50 : 18 + (x - mn) / rg * 82) + 'px;--d:' + i + '"></i><span>' + labels[i] + '</span></div>').join('') + '</div>';
}
/* A line chart for the recap. series = [{ name, color, vals:[number|null] }]; scale 'pct' (0–100) or 'five' (1–5).
   The numbers ride along in data- attributes so the "save as picture" button can redraw the same chart. */
function rcLine(series, labels, scale) {
  const W = 340, H = 170, pl = 30, pr = 8, pt = 10, pb = 24, n = Math.max(1, ...series.map(s => s.vals.length)), lo = scale === 'five' ? 1 : 0, hi = scale === 'five' ? 5 : 1;
  const x = i => pl + (n === 1 ? (W - pl - pr) / 2 : i * (W - pl - pr) / (n - 1)), y = v => pt + (1 - (v - lo) / (hi - lo)) * (H - pt - pb);
  let g = ''; (scale === 'five' ? [1, 3, 5] : [0, .5, 1]).forEach(v => { g += '<line class="g" x1="' + pl + '" x2="' + (W - pr) + '" y1="' + y(v) + '" y2="' + y(v) + '"/><text x="' + (pl - 6) + '" y="' + (y(v) + 3) + '" text-anchor="end">' + (scale === 'five' ? v : pct(v)) + '</text>'; });
  let body = '';
  series.forEach(s => {
    let seg = [];
    const fl = () => {
      if (seg.length > 1) { let d = 'M' + x(seg[0]).toFixed(1) + ' ' + y(s.vals[seg[0]]).toFixed(1); for (let j = 1; j < seg.length; j++) { const a = seg[j - 1], b = seg[j], mx = (x(a) + x(b)) / 2; d += ' C' + mx.toFixed(1) + ' ' + y(s.vals[a]).toFixed(1) + ' ' + mx.toFixed(1) + ' ' + y(s.vals[b]).toFixed(1) + ' ' + x(b).toFixed(1) + ' ' + y(s.vals[b]).toFixed(1); } body += '<path class="ln" pathLength="1" style="stroke:' + s.color + '" d="' + d + '"/>'; }
      seg = [];
    };
    s.vals.forEach((v, i) => { if (v == null) fl(); else seg.push(i); }); fl();
    if (!s.noDots && n <= 31) s.vals.forEach((v, i) => { if (v != null) body += '<circle class="dt" cx="' + x(i).toFixed(1) + '" cy="' + y(v).toFixed(1) + '" r="' + (n > 12 ? 2.3 : 3.6) + '" fill="' + s.color + '"/>'; });
  });
  let lb = ''; labels.forEach((t, i) => { if (t) lb += '<text x="' + x(i).toFixed(1) + '" y="' + (H - 6) + '" text-anchor="middle">' + t + '</text>'; });
  const leg = series.length > 1 ? '<div class="rc-leg">' + series.map(s => '<span><i style="background:' + s.color + '"></i>' + esc(s.name) + '</span>').join('') + '</div>' : '';
  const attr = (k, v) => ' data-' + k + '="' + esc(JSON.stringify(v)) + '"';
  return '<div class="rc-line" data-sc="' + scale + '"' + attr('s', series.map(s => s.vals)) + attr('l', labels) + attr('n', series.map(s => s.name)) + attr('c', series.map(s => s.color)) + '><svg viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true">' + g + body + lb + '</svg>' + leg + '</div>';
}

/* ---------- recap player ---------- */
const rc = { slides: [], i: 0, el: 0, dur: 0, paused: false, raf: 0, last: 0, f: 0, R: null, down: 0, open: false, counters: [] };
function openRecap(view, anchor) {
  const R = buildRecap(view, anchor);
  if (!R.data.length) { toast('No check-ins in that period yet'); return; }
  if (!isCompletePeriod(R.r)) { toast('Not quite ready. It unlocks when the ' + WORD[view] + ' is done.'); return; }
  rc.R = R; rc.slides = buildSlides(R); rc.i = 0; rc.open = true; rc.f = 0;
  state.recapSeen[R.id] = 1; save();
  const root = $('#recap');
  root.innerHTML = '<div class="rc-bg"></div><div class="rc-bg"></div><i class="rc-blob a"></i><i class="rc-blob b"></i><i class="rc-blob c"></i>' +
    '<div class="rc-prog' + (rc.slides.length > 28 ? ' many' : '') + '">' + rc.slides.map(() => '<i><b></b></i>').join('') + '</div>' +
    '<button type="button" class="rc-share" data-act="rcShare" aria-label="Save this slide as a photo"><svg viewBox="0 0 24 24"><path d="M4 8.5A2.5 2.5 0 016.5 6h1.2l1.1-1.6A1.5 1.5 0 0110 3.8h4a1.5 1.5 0 011.2.6L16.3 6h1.2A2.5 2.5 0 0120 8.5v8a2.5 2.5 0 01-2.5 2.5h-11A2.5 2.5 0 014 16.5z"/><circle cx="12" cy="12.5" r="3.4"/></svg></button>' +
    '<button type="button" class="rc-x" data-act="rcClose" aria-label="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>' +
    '<div class="rc-stage"></div><div class="rc-zone l"></div><div class="rc-zone r"></div>';
  root.classList.add('open');
  $$('.rc-bg', root)[0].style.background = rc.slides[0].bg; $$('.rc-bg', root)[0].classList.add('on');
  Sound.play('milestone');
  showSlide(0, true);
  cancelAnimationFrame(rc.raf); rc.last = performance.now(); rc.raf = requestAnimationFrame(rcLoop);
  const zl = $('.rc-zone.l', root), zr = $('.rc-zone.r', root);
  [[zl, -1], [zr, 1]].forEach(([z, dir]) => {
    z.addEventListener('pointerdown', () => { rc.down = performance.now(); rc.paused = true; });
    z.addEventListener('pointerup', () => { rc.paused = false; if (performance.now() - rc.down < 260) { if (dir > 0 && rc.i === rc.slides.length - 1) return; showSlide(rc.i + dir); } });
    z.addEventListener('pointercancel', () => { rc.paused = false; });
    z.addEventListener('pointerleave', () => { rc.paused = false; });
  });
}
function showSlide(i, init) {
  const n = rc.slides.length; i = clamp(i, 0, n - 1); const root = $('#recap'), st = $('.rc-stage', root), s = rc.slides[i];
  rc.i = i; rc.el = 0; rc.dur = s.dur;
  st.innerHTML = '<div class="rc-slide">' + s.html + '</div>';
  $$('.rc-prog i', root).forEach((p, j) => { const b = $('b', p); b.style.transform = 'scaleX(' + (j < i ? 1 : 0) + ')'; });
  // background cross-fade
  const L = $$('.rc-bg', root); rc.f = 1 - rc.f; const nw = L[rc.f], old = L[1 - rc.f];
  if (!init) { nw.style.background = s.bg; nw.style.zIndex = 2; old.style.zIndex = 1; void nw.offsetWidth; nw.classList.add('on'); clearTimeout(nw._t); clearTimeout(old._t); old._t = setTimeout(() => old.classList.remove('on'), 560); } else rc.f = 0;
  rc.counters.forEach(cancelAnimationFrame); rc.counters = [];
  $$('.cnt', st).forEach(el => countUp(el));
  if (!init) Sound.play(s.last ? 'done' : 'tick');
}
function countUp(el) {
  const target = Number(el.dataset.n) || 0, suf = el.dataset.suf || '';
  if (reducedMotion() || !target) { el.textContent = target.toLocaleString() + suf; return; }
  const t0 = performance.now(), dur = 1100;
  (function f(t) { if (!el.isConnected) return; const p = clamp((t - t0 - 250) / dur, 0, 1), e = 1 - Math.pow(1 - p, 3); el.textContent = Math.round(target * e).toLocaleString() + suf; if (p < 1) rc.counters.push(requestAnimationFrame(f)); })(t0);
}
function rcLoop(t) {
  if (!rc.open) return;
  const dt = t - rc.last; rc.last = t;
  const hold = rc.paused || document.hidden || $('#sheets').classList.contains('open');   // pause while a finger is down or the save-photo sheet is open
  if (!hold && rc.dur !== Infinity) {
    rc.el += Math.min(dt, 80);
    const b = $$('.rc-prog i b')[rc.i]; if (b) b.style.transform = 'scaleX(' + clamp(rc.el / rc.dur, 0, 1) + ')';
    if (rc.el >= rc.dur && rc.i < rc.slides.length - 1) showSlide(rc.i + 1);
  } else if (rc.dur === Infinity) { const b = $$('.rc-prog i b')[rc.i]; if (b) b.style.transform = 'scaleX(1)'; }
  rc.raf = requestAnimationFrame(rcLoop);
}
function closeRecap() {
  rc.open = false; cancelAnimationFrame(rc.raf); rc.counters.forEach(cancelAnimationFrame);
  const root = $('#recap'); root.classList.remove('open'); setTimeout(() => { if (!rc.open) root.innerHTML = ''; }, 500);
  renderBanner(); if (tab === 'trends') renderTrends(true);
}

/* ============================================================
   DEEP-DIVE ANALYTICS (shared by Trends and Recaps)
   ============================================================ */
const OTHER_CAT = { id: 'other', name: 'Your own', emoji: '⭐', color: '#9aa1c9' };
const CATS = [
  { id: 'rest',    name: 'Sleep & Rest',   emoji: '😴', color: '#7c8cff', ids: ['sleep', 'dream', 'screens', 'bed10'] },
  { id: 'body',    name: 'Body',           emoji: '💪', color: '#ff7a59', ids: ['workout', 'abs', 'walk', 'steps', 'outside', 'water', 'vitamins', 'creatine'] },
  { id: 'food',    name: 'Food',           emoji: '🥗', color: '#7ed957', ids: ['breakfast', 'lunch', 'dinner', 'scratch', 'veg', 'protein', 'junk', 'processed', 'orderout'] },
  { id: 'mind',    name: 'Mind & Growth',  emoji: '🧠', color: '#b57bff', ids: ['skill', 'read', 'write', 'journal', 'newthing', 'artist', 'record', 'photo'] },
  { id: 'people',  name: 'Connection',     emoji: '🫶', color: '#ff6fa8', ids: ['mom', 'dad', 'sibs', 'friend', 'seefriend', 'compliment', 'kind'] },
  { id: 'joy',     name: 'Joy & Feelings', emoji: '😄', color: '#ffc93c', ids: ['joy', 'laugh', 'cry'] },
  { id: 'routine', name: 'Routines',       emoji: '🛏️', color: '#4fc3f7', ids: ['bed', 'teeth_am', 'teeth_pm', 'shower', 'face', 'shave', 'cologne'] },
  { id: 'will',    name: 'Willpower',      emoji: '🛡️', color: '#26c6a0', ids: ['drink', 'smoke', 'caffeine', 'buy', 'doom', 'social', 'game'] }
];
const catOf = q => CATS.find(c => c.ids.includes(q.id)) || OTHER_CAT;
const fmtHour = h => { let H = Math.floor(h), M = Math.round((h - H) * 60); if (M === 60) { H++; M = 0; } const ap = H >= 12 && H < 24 ? 'PM' : 'AM'; return (H % 12 === 0 ? 12 : H % 12) + ':' + pad(M) + ' ' + ap; };
const STOP = new Set('a about after all also am an and any are as at be because been but by can could day did do for from get got had has have he her him his how i if in into is it its just like me more my not now of on one or our out so some than that the their them then there they this to too up us very was we were what when which who will with would you your today yesterday really still felt feel made make went going took had'.split(' '));

// one row per day that has answers: { k, dow, m: { questionId: 1 (win) | 0 (miss) }, n }   (skipped questions are left out)
function rowsFor(keys) {
  const rows = [];
  keys.forEach(k => {
    const rec = state.days[k]; if (!rec) return;
    const m = {}; let n = 0;
    state.questions.forEach(q => { if (!applies(q, k)) return; const v = rec.a[q.id]; if (v === 1 || v === 0) { m[q.id] = v === q.good ? 1 : 0; n++; } });
    if (n) rows.push({ k, dow: parseKey(k).getDay(), m, n });
  });
  return rows;
}
// habits whose wins go with winning everything else
function keystones(keys, minEach) {
  const rows = rowsFor(keys), out = [];
  if (rows.length < 10) return out;
  state.questions.forEach(q => {
    const w = [], l = [];
    rows.forEach(r => {
      if (r.m[q.id] === undefined) return;
      const others = Object.keys(r.m).filter(id => id !== q.id); if (others.length < 3) return;
      const rate = others.reduce((s, id) => s + r.m[id], 0) / others.length;
      (r.m[q.id] === 1 ? w : l).push(rate);
    });
    if (w.length >= minEach && l.length >= minEach) out.push({ q, with: mean(w), without: mean(l), lift: mean(w) - mean(l), nw: w.length, nl: l.length });
  });
  return out.sort((a, b) => b.lift - a.lift);
}
// days that had exactly one miss, and which habit it was
function soleMisses(keys) {
  const c = {}; let one = 0;
  keys.forEach(k => {
    const inf = dayInfo(k); if (!inf.total || inf.answered < Math.ceil(inf.total * .8)) return;
    const miss = inf.qs.filter(q => { const v = inf.a[q.id]; return (v === 1 || v === 0) && v !== q.good; });
    if (miss.length === 1) { one++; c[miss[0].id] = (c[miss[0].id] || 0) + 1; }
  });
  const list = Object.keys(c).map(id => ({ q: state.questions.find(x => x.id === id), n: c[id] })).filter(o => o.q).sort((a, b) => b.n - a.n);
  return { list, oneAway: one };
}
// after a miss, how often is the same habit a win the very next day?
function bounceBack(keys) {
  const set = new Set(keys), per = {}; let ev = 0, ok = 0;
  keys.forEach(k => {
    const nk = addDays(k, 1); if (!set.has(nk)) return;
    const a = state.days[k], b = state.days[nk]; if (!a || !b) return;
    state.questions.forEach(q => {
      if (!applies(q, k) || !applies(q, nk)) return;
      const v = a.a[q.id], w = b.a[q.id];
      if ((v !== 1 && v !== 0) || (w !== 1 && w !== 0) || v === q.good) return;
      const o = per[q.id] || (per[q.id] = { q, ev: 0, ok: 0 }); o.ev++; ev++;
      if (w === q.good) { o.ok++; ok++; }
    });
  });
  const list = Object.values(per).filter(o => o.ev >= 3).map(o => ({ q: o.q, ev: o.ev, rate: o.ok / o.ev })).sort((a, b) => b.rate - a.rate || b.ev - a.ev);
  return { ev, ok, rate: ev ? ok / ev : null, list };
}
// per habit, per weekday: answers and wins
function weekdayRates(keys) {
  const per = {};
  keys.forEach(k => {
    const rec = state.days[k]; if (!rec) return; const dow = parseKey(k).getDay();
    state.questions.forEach(q => {
      if (!applies(q, k)) return; const v = rec.a[q.id]; if (v !== 1 && v !== 0) return;
      const o = per[q.id] || (per[q.id] = { q, d: Array.from({ length: 7 }, () => ({ a: 0, w: 0 })) });
      o.d[dow].a++; if (v === q.good) o.d[dow].w++;
    });
  });
  return Object.values(per);
}
function weekendLean(wd, minWe, minWk) {
  const lean = [];
  wd.forEach(o => {
    const we = { a: o.d[0].a + o.d[6].a, w: o.d[0].w + o.d[6].w }, wk = { a: 0, w: 0 };
    for (let i = 1; i <= 5; i++) { wk.a += o.d[i].a; wk.w += o.d[i].w; }
    if (we.a < minWe || wk.a < minWk) return;
    lean.push({ q: o.q, d: we.w / we.a - wk.w / wk.a });
  });
  return { we: lean.filter(x => x.d >= .2).sort((a, b) => b.d - a.d).slice(0, 3), wk: lean.filter(x => x.d <= -.2).sort((a, b) => a.d - b.d).slice(0, 3) };
}
// the time of day each full check-in was finished (only same-day check-ins count)
function checkinTimes(keys) {
  const hrs = []; let same = 0, total = 0;
  keys.forEach(k => {
    const rec = state.days[k]; if (!rec || !rec.done) return; total++;
    const d = new Date(rec.done); if (keyOf(d) !== k) return; same++; hrs.push(d.getHours() + d.getMinutes() / 60);
  });
  return { hrs, same, total };
}
// longest win-run per habit inside a range (a skipped day neither extends nor breaks a run)
function habitRuns(keys) {
  const res = [];
  state.questions.forEach(q => {
    let run = 0, best = 0, bEnd = null;
    keys.forEach(k => {
      const rec = state.days[k], v = rec && applies(q, k) ? rec.a[q.id] : undefined;
      if (v === 2) return;
      if ((v === 1 || v === 0) && v === q.good) { run++; if (run > best) { best = run; bEnd = k; } } else run = 0;
    });
    if (best) res.push({ q, n: best, end: bEnd, start: addDays(bEnd, -(best - 1)) });
  });
  return res.sort((a, b) => b.n - a.n);
}
function catRates(keys) {
  const m = {};
  habitRates(keys).forEach(o => { const c = catOf(o.q), x = m[c.id] || (m[c.id] = { c, a: 0, w: 0, hs: 0 }); x.a += o.a; x.w += o.w; x.hs++; });
  return Object.values(m).filter(x => x.a >= 3).map(x => ({ c: x.c, rate: x.w / x.a, a: x.a, hs: x.hs })).sort((a, b) => b.rate - a.rate);
}
// question order runs through the day, so split it into thirds
function dayParts(keys) {
  const N = Math.max(1, state.questions.length), idx = {}; state.questions.forEach((q, i) => idx[q.id] = i);
  const parts = [{ n: 'Morning', e: '🌅', a: 0, w: 0 }, { n: 'Afternoon', e: '☀️', a: 0, w: 0 }, { n: 'Evening', e: '🌙', a: 0, w: 0 }];
  habitRates(keys).forEach(o => { const p = parts[Math.min(2, Math.floor(idx[o.q.id] / N * 3))]; p.a += o.a; p.w += o.w; });
  return parts.map(p => Object.assign(p, { rate: p.a ? p.w / p.a : 0 }));
}
function extremeDays(keys) {
  const all = keys.map(k => ({ k, inf: dayInfo(k) })).filter(d => d.inf.any && d.inf.answered >= Math.max(3, Math.ceil(d.inf.total * .5)));
  const sorted = all.slice().sort((a, b) => b.inf.score - a.inf.score || (a.k < b.k ? 1 : -1));
  return { all, best: sorted[0] || null, worst: sorted[sorted.length - 1] || null, best3: sorted.slice(0, 3), worst3: sorted.slice(-3).reverse() };
}
function noteStats(keys) {
  const withN = keys.filter(k => hasNote(k) && dayInfo(k).any), without = keys.filter(k => !hasNote(k) && dayInfo(k).any), words = {};
  keys.forEach(k => {
    if (!hasNote(k)) return;
    (state.days[k].note.toLowerCase().match(/[a-z’']{3,}/g) || []).forEach(w => { w = w.replace(/[’']s$/, ''); if (w.length < 3 || STOP.has(w)) return; words[w] = (words[w] || 0) + 1; });
  });
  const top = Object.keys(words).map(w => ({ w, n: words[w] })).filter(x => x.n >= 2).sort((a, b) => b.n - a.n || (a.w < b.w ? -1 : 1)).slice(0, 8);
  return { count: keys.filter(k => hasNote(k)).length, nWith: withN.length, nWithout: without.length,
    withAvg: withN.length ? mean(withN.map(k => dayInfo(k).score)) : null, withoutAvg: without.length ? mean(without.map(k => dayInfo(k).score)) : null, top };
}
// longest stretch of days with no answers between two days that have answers
function longestGap(keys) {
  const data = keys.filter(k => dayInfo(k).any); if (data.length < 2) return null;
  const first = data[0], last = data[data.length - 1]; let best = null, run = 0, start = null;
  keys.forEach(k => {
    if (k < first || k > last) return;
    if (!dayInfo(k).any) { if (!run) start = k; run++; if (!best || run > best.n) best = { n: run, start, end: k }; } else run = 0;
  });
  return best;
}
// the habit whose win most predicts another habit's win
function bestPartner(q, keys) {
  const rows = rowsFor(keys); let best = null;
  state.questions.forEach(B => {
    if (B.id === q.id || !isActive(B)) return;
    let n1 = 0, w1 = 0, n0 = 0, w0 = 0;
    rows.forEach(r => { const a = r.m[q.id], b = r.m[B.id]; if (a === undefined || b === undefined) return; if (a === 1) { n1++; w1 += b; } else { n0++; w0 += b; } });
    if (n1 < 6 || n0 < 4) return;
    const p1 = w1 / n1, p0 = w0 / n0, lift = p1 - p0;
    if (lift >= .15 && (!best || lift > best.lift)) best = { q: B, p1, p0, lift };
  });
  return best;
}
function winsList(k, n) {
  const inf = dayInfo(k); return inf.qs.filter(q => inf.a[q.id] === q.good).slice(0, n).map(q => habitBase(q));
}
// Week view has too little data for patterns, so deep dives use everything; Month/Year use that period.
function deepKeys(view, r) {
  const today = todayKey(), first = firstDataKey(); if (!first) return [];
  if (view === 'week') return rangeKeys(first, today);
  return rangeKeys(r.start, r.end).filter(k => k <= today && k >= first);
}

/* ---------- mood & energy analytics ---------- */
function ratingStats(keys) {
  const mk = () => ({ n: 0, sum: 0, dist: [0, 0, 0, 0, 0], best: null, low: null, avg: null }), out = { m: mk(), e: mk() };
  keys.forEach(k => [['m', 'mood'], ['e', 'energy']].forEach(([t, kind]) => {
    const v = rated(k, kind); if (v == null) return; const o = out[t];
    o.n++; o.sum += v; o.dist[v - 1]++;
    if (!o.best || v > o.best.v || (v === o.best.v && k > o.best.k)) o.best = { k, v };
    if (!o.low || v < o.low.v || (v === o.low.v && k > o.low.k)) o.low = { k, v };
  }));
  ['m', 'e'].forEach(t => { out[t].avg = out[t].n ? out[t].sum / out[t].n : null; });
  return out;
}
// how a rating differs on days you won a habit vs. days you didn't
function moodDelta(q, keys, kind, minEach) {
  const w = [], l = [];
  keys.forEach(k => {
    const rv = rated(k, kind); if (rv == null || !applies(q, k)) return;
    const rec = state.days[k]; if (!rec) return; const v = rec.a[q.id]; if (v !== 1 && v !== 0) return;
    (v === q.good ? w : l).push(rv);
  });
  return w.length >= minEach && l.length >= minEach ? { q, win: mean(w), miss: mean(l), d: mean(w) - mean(l), nw: w.length, nl: l.length } : null;
}
function moodDrivers(keys, kind, minEach) {
  return state.questions.map(q => moodDelta(q, keys, kind, minEach)).filter(Boolean).sort((a, b) => b.d - a.d);
}
function corr(a, b) {
  const n = a.length, ma = mean(a), mb = mean(b); let sab = 0, saa = 0, sbb = 0;
  for (let i = 0; i < n; i++) { const x = a[i] - ma, y = b[i] - mb; sab += x * y; saa += x * x; sbb += y * y; }
  return saa && sbb ? sab / Math.sqrt(saa * sbb) : 0;
}
function moodVsScore(keys) {
  const pairs = [];
  keys.forEach(k => { const m = rated(k, 'mood'), inf = dayInfo(k); if (m != null && inf.any && inf.scorable > 0) pairs.push({ s: inf.score, m }); });
  if (pairs.length < 8) return null;
  const sorted = pairs.slice().sort((a, b) => a.s - b.s), half = Math.floor(sorted.length / 2);
  return { n: pairs.length, lo: mean(sorted.slice(0, half).map(p => p.m)), hi: mean(sorted.slice(sorted.length - half).map(p => p.m)), r: corr(pairs.map(p => p.s), pairs.map(p => p.m)) };
}
function weekdayMood(keys) {
  const b = Array.from({ length: 7 }, () => ({ m: [], e: [] }));
  keys.forEach(k => { const d = parseKey(k).getDay(), m = rated(k, 'mood'), e = rated(k, 'energy'); if (m != null) b[d].m.push(m); if (e != null) b[d].e.push(e); });
  return b.map(x => ({ m: x.m.length ? mean(x.m) : null, e: x.e.length ? mean(x.e) : null, n: x.m.length }));
}
// the bars for the recap's "best mood" slide: per day (week), per weekday (month) or per month (year)
function moodBuckets(R) {
  const v = R.view, keys = R.keys; let vals, ev, labels, names;
  if (v === 'week') {
    vals = keys.map(k => rated(k, 'mood')); ev = keys.map(k => rated(k, 'energy'));
    labels = keys.map(k => WEEKDAYS[parseKey(k).getDay()].charAt(0)); names = keys.map(k => WEEKDAYS[parseKey(k).getDay()]);
  } else if (v === 'month') {
    const wm = weekdayMood(keys); vals = R.dowOrder.map(d => wm[d].m); ev = R.dowOrder.map(d => wm[d].e);
    labels = R.dowOrder.map(d => WEEKDAYS[d].charAt(0)); names = R.dowOrder.map(d => WEEKDAYS[d] + 's');
  } else {
    const b = Array.from({ length: 12 }, () => ({ m: [], e: [] }));
    keys.forEach(k => { const mo = parseKey(k).getMonth(), m = rated(k, 'mood'), e = rated(k, 'energy'); if (m != null) b[mo].m.push(m); if (e != null) b[mo].e.push(e); });
    vals = b.map(x => x.m.length ? mean(x.m) : null); ev = b.map(x => x.e.length ? mean(x.e) : null); labels = MONTHS.map(m => m.charAt(0)); names = MONTHS.slice();
  }
  if (vals.filter(x => x != null).length < (v === 'week' ? 2 : 3)) return null;
  let hi = -1; vals.forEach((x, i) => { if (x != null && (hi < 0 || x > vals[hi])) hi = i; });
  return { vals, ev, labels, names, hi };
}

/* ---------- extra recap analytics ---------- */
const arrowOf = d => d > 0 ? '▲' : d < 0 ? '▼' : '•';
const noteWords = s => (String(s).trim().match(/\S+/g) || []).length;
// how many days in a row (counting back from `endK`) you were winning a habit; skipped days don't break it
function endStreak(q, endK) {
  const first = firstDataKey(), today = todayKey(); if (!first) return 0;
  let d = endK > today ? today : endK, n = 0;
  const val = k => { const rec = state.days[k]; return rec && applies(q, k) ? rec.a[q.id] : undefined; };
  if (d === today && !isAns(val(d))) d = addDays(d, -1);
  for (; d >= first; d = addDays(d, -1)) { const v = val(d); if (v === 2) continue; if ((v === 1 || v === 0) && v === q.good) n++; else break; }
  return n;
}
function allTimeAvg() {
  const sc = []; Object.keys(state.days).forEach(k => { const i = dayInfo(k); if (i.any) sc.push(i.score); });
  return sc.length >= 14 ? mean(sc) : null;
}
function rolling7(vals) { return vals.map((v, i) => { const w = vals.slice(Math.max(0, i - 6), i + 1).filter(z => z != null); return v == null || w.length < 3 ? null : mean(w); }); }
const median = a => { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y), m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const fmtBig = n => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e4 ? Math.round(n / 1e3) + 'K' : n.toLocaleString();
// a friendly grading curve (win rate 0–100 -> letter)
const GRADES = [[90, 'A+'], [85, 'A'], [80, 'A−'], [75, 'B+'], [70, 'B'], [65, 'B−'], [60, 'C+'], [55, 'C'], [50, 'C−'], [40, 'D']];
const gradeOf = p => { for (const g of GRADES) if (p >= g[0]) return g[1]; return 'F'; };
const IDENTITY = { rest: ['The Dreamer', 'sleep and rest'], body: ['The Athlete', 'movement'], food: ['The Chef', 'food'], mind: ['The Scholar', 'learning and growth'], people: ['The Social Butterfly', 'connection'], joy: ['The Sunbeam', 'joy and feelings'], routine: ['The Clockmaker', 'routines'], will: ['The Iron Will', 'willpower'], other: ['The Original', 'your own habits'] };
const MOVIES = { 'The Machine': ['Sci-Fi Thriller', 'Humans were never this efficient.'], 'The Clockwork': ['Documentary', 'A quiet, devoted study of routine.'], 'The Climber': ['Sports Drama', 'Slow start. Triumphant third act.'], 'The Weekend Warrior': ['Action Adventure', 'Saves the best scenes for the weekend.'], 'The Weekday Pro': ['Workplace Comedy', 'Thrives wherever there’s a schedule.'], 'The Steady Hand': ['Feel-Good Drama', 'No twists. Just good things, on repeat.'], 'The Fresh Starter': ['Coming-of-Age', 'Every episode begins again, and that’s the charm.'] };
const SEASONS = [['Winter', '❄️', [11, 0, 1]], ['Spring', '🌸', [2, 3, 4]], ['Summer', '☀️', [5, 6, 7]], ['Fall', '🍂', [8, 9, 10]]];
const verdictOf = p => p >= .9 ? ['🏆', 'Legendary'] : p >= .75 ? ['🔥', 'Crushing it'] : p >= .6 ? ['👍', 'Solid'] : p >= .45 ? ['💪', 'Scrappy'] : p >= .3 ? ['🛟', 'Survived'] : ['🌱', 'Fresh start next'];
// how many days in a row you were at / above (hot) or below (cold) your average score
function runsAround(keys, infos, avg) {
  let hot = { n: 0 }, cold = { n: 0 }, ch = 0, cc = 0, hs = null, cs = null;
  keys.forEach(k => {
    const inf = infos[k];
    if (inf.any && inf.score >= avg) { if (!ch) hs = k; ch++; if (ch > hot.n) hot = { n: ch, start: hs, end: k }; } else ch = 0;
    if (inf.any && inf.score < avg) { if (!cc) cs = k; cc++; if (cc > cold.n) cold = { n: cc, start: cs, end: k }; } else cc = 0;
  });
  return { hot, cold };
}
// the biggest one-day jump up and the biggest drop between two days in a row
function biggestSwings(keys, infos) {
  let up = null, dn = null;
  for (let i = 1; i < keys.length; i++) {
    const a = infos[keys[i - 1]], b = infos[keys[i]]; if (!a.any || !b.any) continue;
    const d = b.score - a.score, o = { d, from: keys[i - 1], to: keys[i], a: a.score, b: b.score };
    if (!up || d > up.d) up = o; if (!dn || d < dn.d) dn = o;
  }
  return { up, dn };
}
// two habits you tend to win on the same days, and two that rarely land together
function habitPairs(keys) {
  const rows = rowsFor(keys); if (rows.length < 8) return null;
  const hr = habitRates(keys).filter(o => o.a >= 8).sort((a, b) => b.a - a.a).slice(0, 14); let duo = null, odd = null;
  for (let i = 0; i < hr.length; i++) for (let j = i + 1; j < hr.length; j++) {
    const A = hr[i].q, B = hr[j].q; let n = 0, both = 0, either = 0;
    rows.forEach(r => { const x = r.m[A.id], y = r.m[B.id]; if (x === undefined || y === undefined) return; n++; if (x === 1 && y === 1) both++; if (x === 1 || y === 1) either++; });
    if (n < 8 || either < 5) continue;
    const o = { A, B, n, both, either, j: both / either };
    if (both >= 4 && (!duo || o.j > duo.j)) duo = o;
    if (!odd || o.j < odd.j) odd = o;
  }
  if (!duo || !odd) return null;
  if ((duo.A === odd.A && duo.B === odd.B) || odd.j > duo.j - .15) odd = null;
  return { duo, odd };
}
function energyByWeekday(keys) {
  const b = Array.from({ length: 7 }, () => []);
  keys.forEach(k => { const e = rated(k, 'energy'); if (e != null) b[parseKey(k).getDay()].push(e); });
  return b.map(a => ({ avg: a.length ? mean(a) : null, n: a.length }));
}
// words that show up in notes on your better-scoring days more than on your tougher ones
function bestDayWords(keys, infos) {
  const noted = keys.filter(k => hasNote(k) && infos[k].any); if (noted.length < 6) return null;
  const med = median(noted.map(k => infos[k].score)), hi = {}, lo = {};
  noted.forEach(k => {
    const tgt = infos[k].score >= med ? hi : lo, seen = new Set();
    (state.days[k].note.toLowerCase().match(/[a-z’']{3,}/g) || []).forEach(w => { w = w.replace(/[’']s$/, ''); if (w.length < 3 || STOP.has(w) || seen.has(w)) return; seen.add(w); tgt[w] = (tgt[w] || 0) + 1; });
  });
  const list = Object.keys(hi).map(w => ({ w, n: hi[w], d: hi[w] - (lo[w] || 0) })).filter(o => o.n >= 2 && o.d >= 1).sort((a, b) => b.d - a.d || b.n - a.n).slice(0, 5);
  return list.length >= 3 ? list : null;
}
function seasonStats(R) {
  const b = [[], [], [], []]; R.data.forEach(k => { const m = parseKey(k).getMonth(), si = SEASONS.findIndex(s => s[2].includes(m)); b[si].push(R.infos[k].score); });
  const vals = b.map(a => a.length >= 10 ? mean(a) : null); if (vals.filter(x => x != null).length < 3) return null;
  let hi = -1, lo = -1; vals.forEach((v, i) => { if (v == null) return; if (hi < 0 || v > vals[hi]) hi = i; if (lo < 0 || v < vals[lo]) lo = i; });
  return { vals, hi, lo };
}
// real-world counts from the habits you said Yes to
function tallyItems(w) {
  const g = id => w[id] || 0, out = [], add = (n, label, text) => { if (n > 0) out.push({ n, label, text }); };
  add(g('steps'), 'steps (10K on each win)', fmtBig(g('steps') * 10000));
  add(g('water'), 'liters of water (3 L a win)', String(g('water') * 3));
  add(g('read'), 'chapters read'); add(g('record'), 'records spun'); add(g('scratch'), 'meals from scratch');
  add(g('mom') + g('dad') + g('sibs'), 'calls to family'); add(g('laugh'), 'days you laughed'); add(g('workout'), 'workouts'); add(g('walk'), 'walks taken');
  add(g('kind') + g('compliment'), 'kind acts & compliments'); add(g('seefriend'), 'friend hangouts'); add(g('newthing'), 'new things tried'); add(g('artist'), 'new artists found');
  add(g('photo'), 'photos taken'); add(g('journal'), 'journal entries'); add(g('skill'), 'skill sessions'); add(g('outside'), 'days outside 30+ min');
  add(g('shower'), 'showers taken');
  return out.sort((a, b) => b.n - a.n).slice(0, 6);
}

/* ============================================================
   TRENDS — deep-dive cards
   ============================================================ */
function lineChart(pts, labels, withAvg) {
  const W = 340, H = 128, pl = 30, pr = 8, pt = 10, pb = 22, n = pts.length;
  const x = i => pl + (n === 1 ? (W - pl - pr) / 2 : i * (W - pl - pr) / (n - 1));
  const y = v => pt + (1 - v) * (H - pt - pb);
  const curves = arr => {
    const out = []; let seg = [];
    const fl = () => {
      if (seg.length > 1) {
        let d = 'M' + x(seg[0]) + ' ' + y(arr[seg[0]]);
        for (let j = 1; j < seg.length; j++) { const a = seg[j - 1], b = seg[j], mx = (x(a) + x(b)) / 2; d += ' C' + mx + ' ' + y(arr[a]) + ' ' + mx + ' ' + y(arr[b]) + ' ' + x(b) + ' ' + y(arr[b]); }
        out.push({ d, a: seg[0], b: seg[seg.length - 1] });
      }
      seg = [];
    };
    arr.forEach((v, i) => { if (v == null) fl(); else seg.push(i); }); fl(); return out;
  };
  let g = '';
  [0, .5, 1].forEach(v => { g += '<line class="grid" x1="' + pl + '" x2="' + (W - pr) + '" y1="' + y(v) + '" y2="' + y(v) + '"/><text x="' + (pl - 6) + '" y="' + (y(v) + 3) + '" text-anchor="end">' + pct(v) + '</text>'; });
  let paths = '', areas = '', dots = '', avgP = '';
  curves(pts).forEach(c => {
    paths += '<path class="ln" d="' + c.d + '"/>';
    areas += '<path d="' + c.d + ' L' + x(c.b) + ' ' + (H - pb) + ' L' + x(c.a) + ' ' + (H - pb) + 'Z" fill="url(#ga)"/>';
  });
  if (withAvg) curves(rolling7(pts)).forEach(c => { avgP += '<path class="ln2" d="' + c.d + '"/>'; });
  pts.forEach((v, i) => { if (v != null && n <= 31) dots += '<circle class="dot" cx="' + x(i) + '" cy="' + y(v) + '" r="' + (n > 12 ? 2.4 : 4) + '"/>'; });
  let lb = ''; labels.forEach((t, i) => { if (t) lb += '<text x="' + x(i) + '" y="' + (H - 5) + '" text-anchor="middle">' + t + '</text>'; });
  return '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img" aria-label="Score trend"><defs><linearGradient id="ga" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--accent)" stop-opacity=".32"/><stop offset="1" stop-color="var(--accent)" stop-opacity="0"/></linearGradient></defs>' + g + areas + paths + avgP + dots + lb + '</svg>';
}
// mood (accent) and energy (amber) on a 1–5 scale
function ratingChart(mp, ep, labels) {
  const W = 340, H = 128, pl = 30, pr = 8, pt = 10, pb = 22, n = mp.length, EC = '#ffb648';
  const x = i => pl + (n === 1 ? (W - pl - pr) / 2 : i * (W - pl - pr) / (n - 1)), y = v => pt + (1 - (v - 1) / 4) * (H - pt - pb);
  const series = (arr, cls, color) => {
    let paths = '', dots = '', seg = [];
    const fl = () => {
      if (seg.length > 1) { let d = 'M' + x(seg[0]) + ' ' + y(arr[seg[0]]); for (let j = 1; j < seg.length; j++) { const a = seg[j - 1], b = seg[j], mx = (x(a) + x(b)) / 2; d += ' C' + mx + ' ' + y(arr[a]) + ' ' + mx + ' ' + y(arr[b]) + ' ' + x(b) + ' ' + y(arr[b]); } paths += '<path class="ln" style="stroke:' + color + '" d="' + d + '"/>'; }
      seg = [];
    };
    arr.forEach((v, i) => { if (v == null) fl(); else seg.push(i); }); fl();
    arr.forEach((v, i) => { if (v != null && n <= 31) dots += '<circle class="dot" style="stroke:' + color + '" cx="' + x(i) + '" cy="' + y(v) + '" r="' + (n > 12 ? 2.4 : 3.6) + '"/>'; });
    return paths + dots;
  };
  let g = ''; [1, 3, 5].forEach(v => { g += '<line class="grid" x1="' + pl + '" x2="' + (W - pr) + '" y1="' + y(v) + '" y2="' + y(v) + '"/><text x="' + (pl - 6) + '" y="' + (y(v) + 3) + '" text-anchor="end">' + v + '</text>'; });
  let lb = ''; labels.forEach((t, i) => { if (t) lb += '<text x="' + x(i) + '" y="' + (H - 5) + '" text-anchor="middle">' + t + '</text>'; });
  return '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img" aria-label="Mood and energy trend">' + g + series(ep, 'e', EC) + series(mp, 'm', 'var(--accent)') + lb + '</svg>' +
    '<div class="legend" style="justify-content:flex-start;gap:14px"><span style="display:flex;align-items:center;gap:5px"><i style="background:var(--accent);height:3px;width:16px;border-radius:2px"></i>Mood</span><span style="display:flex;align-items:center;gap:5px"><i style="background:' + EC + ';height:3px;width:16px;border-radius:2px"></i>Energy</span></div>';
}
function moodCard(view, r, elapsed) {
  const S = ratingStats(elapsed), all = ratingStats(Object.keys(state.days)), word = view;
  if (!all.m.n && !all.e.n) return '<div class="card"><h3>Mood & energy</h3><div class="cap" style="margin-bottom:0">Rate how each day felt at the bottom of the Check-In and your mood and energy trends will show up here, along with the habits that go with better days.</div></div>';
  if (!S.m.n && !S.e.n) return '<div class="card"><h3>Mood & energy</h3><div class="cap" style="margin-bottom:0">No mood or energy ratings this ' + word + '. Rate a day on the Check-In to fill this in.</div></div>';
  const rdays = elapsed.filter(k => rated(k, 'mood') != null || rated(k, 'energy') != null).length;
  const tile = (icon, val, label) => '<div class="hx-s"><b>' + icon + val + '</b><span>' + label + '</span></div>';
  let h = '<div class="card"><h3>Mood & energy</h3><div class="cap">How your days felt, rated 1 to 5.</div><div class="hx-stats three">' +
    tile(S.m.n ? faceIcon(Math.round(S.m.avg)) : '', S.m.n ? fmt1(S.m.avg) : '–', 'avg mood') + tile(S.e.n ? barsIcon(Math.round(S.e.avg)) : '', S.e.n ? fmt1(S.e.avg) : '–', 'avg energy') + tile('', rdays + '/' + elapsed.length, 'days rated') + '</div>';
  let mp = [], ep = [], labs = [];
  if (view === 'year') {
    for (let m = 0; m < 12; m++) { const ks = elapsed.filter(k => parseKey(k).getMonth() === m), mv = ks.map(k => rated(k, 'mood')).filter(x => x != null), ev = ks.map(k => rated(k, 'energy')).filter(x => x != null); mp.push(mv.length ? mean(mv) : null); ep.push(ev.length ? mean(ev) : null); labs.push(MONTHS[m].charAt(0)); }
  } else {
    const keys = rangeKeys(r.start, r.end);
    keys.forEach(k => { mp.push(k <= todayKey() ? rated(k, 'mood') : null); ep.push(k <= todayKey() ? rated(k, 'energy') : null); const d = parseKey(k); labs.push(view === 'week' ? WEEKDAYS[d.getDay()].slice(0, 1) : (d.getDate() === 1 || d.getDate() % 7 === 0 ? String(d.getDate()) : '')); });
  }
  h += '<div style="margin-top:14px">' + ratingChart(mp, ep, labs) + '</div>';
  if (S.m.n >= 3) {
    const mx = Math.max(1, ...S.m.dist);
    h += '<div class="hx-t">Mood spread</div><div class="bars">' + S.m.dist.map((c, i) => '<div class="bar"><em>' + (c || '') + '</em><i style="height:' + (c ? 12 + c / mx * 60 : 4) + 'px;background:' + MOOD_COLORS[i] + '"></i><span>' + MOOD_WORDS[i] + '</span></div>').join('') + '</div>';
    if (S.m.best.v > S.m.low.v) h += '<div class="callouts" style="margin:14px 0 0"><div class="callout"><small>🌟 Best mood</small><b>' + faceIcon(S.m.best.v) + esc(fmtDate(S.m.best.k)) + '</b></div><div class="callout"><small>🌧️ Lowest mood</small><b>' + faceIcon(S.m.low.v) + esc(fmtDate(S.m.low.k)) + '</b></div></div>';
  }
  return h + '</div>';
}
function moodDeepCard(dk) {
  const st = ratingStats(dk); if (st.m.n < 8 && st.e.n < 8) return '';
  let h = '<div class="card"><h3>What moves your mood</h3><div class="cap">Average rating on days you won a habit vs. days you didn’t. Patterns, not proof.</div>';
  const mv = moodVsScore(dk);
  if (mv) h += '<div class="callouts"><div class="callout"><small>Better-scoring days</small><b>' + faceIcon(Math.round(mv.hi)) + fmt1(mv.hi) + ' mood</b></div><div class="callout"><small>Tougher days</small><b>' + faceIcon(Math.round(mv.lo)) + fmt1(mv.lo) + ' mood</b></div></div>';
  const row = (o, up) => '<div class="mv-row" style="--c:' + o.q.color + '"><i></i><span>' + esc(labelOf(o.q)) + '<small>' + fmt1(o.win) + ' vs ' + fmt1(o.miss) + ' · ' + o.nw + ' vs ' + o.nl + ' days</small></span><b class="' + (up ? 'up' : 'down') + '">' + (o.d >= 0 ? '+' : '−') + fmt1(Math.abs(o.d)) + '</b></div>';
  const md = moodDrivers(dk, 'mood', 4), up = md.filter(o => o.d >= .25).slice(0, 4), dn = md.filter(o => o.d <= -.25).sort((a, b) => a.d - b.d).slice(0, 2);
  if (up.length) h += '<div class="tg-h" style="margin-top:4px">😊 Goes with a better mood</div>' + up.map(o => row(o, true)).join('');
  if (dn.length) h += '<div class="tg-h">🌧️ Goes with a lower mood</div>' + dn.map(o => row(o, false)).join('');
  const ed = moodDrivers(dk, 'energy', 4).filter(o => o.d >= .25).slice(0, 3);
  if (ed.length) h += '<div class="tg-h">⚡ Goes with more energy</div>' + ed.map(o => row(o, true)).join('');
  if (!up.length && !dn.length && !ed.length) h += '<div class="meta" style="margin-top:0">No habit stands out yet. A few more rated days will sharpen this.</div>';
  const wm = weekdayMood(dk), ws = state.settings.weekStart, order = Array.from({ length: 7 }, (_, i) => (i + ws) % 7);
  if (wm.filter(x => x.n >= 2).length >= 4) {
    const hi = order.reduce((b, d) => wm[d].m != null && (b < 0 || wm[d].m > wm[b].m) ? d : b, -1);
    h += '<div class="hx-t" style="margin-top:18px">Mood by weekday</div><div class="bars">' + order.map(d => { const v = wm[d].m; return '<div class="bar' + (d === hi ? ' best' : '') + '"><em>' + (v == null ? '' : fmt1(v)) + '</em><i style="height:' + (v == null ? 4 : 8 + (v - 1) / 4 * 70) + 'px;background:' + (v == null ? 'var(--surface2)' : MOOD_COLORS[Math.round(v) - 1]) + '"></i><span>' + WEEKDAYS[d].charAt(0) + '</span></div>'; }).join('') + '</div>';
  }
  return h + '</div>';
}

/* ---------- Habit explorer ---------- */
function explorerCard(elapsed) {
  const act = state.questions.filter(isActive); if (!act.length) return '';
  if (!tr.habit || !act.some(q => q.id === tr.habit)) { const rs = habitRates(elapsed).sort((a, b) => b.rate - a.rate || b.a - a.a); tr.habit = rs.length ? rs[0].q.id : act[0].id; }
  const q = act.find(x => x.id === tr.habit);
  return '<div class="card"><h3>Habit explorer</h3><div class="cap">Pick any habit to see its whole story: streaks, best days, and what it goes with.</div>' +
    '<div class="hx-chips">' + act.map(a => '<button type="button" class="hx-chip' + (a.id === q.id ? ' on' : '') + '" style="--c:' + a.color + ';--ci:' + ink(a.color) + '" data-act="hxPick" data-id="' + esc(a.id) + '"><i></i><span>' + esc(labelOf(a)) + '</span></button>').join('') + '</div>' +
    '<div id="hxPanel" style="--c:' + q.color + ';--ci:' + ink(q.color) + '">' + hxPanel(q) + '</div></div>';
}
function hxPanel(q) {
  const today = todayKey(), view = tr.view, r = periodRange(view, tr.anchor), ws = state.settings.weekStart;
  const keys = rangeKeys(r.start, r.end), past = keys.filter(k => k <= today), first = firstDataKey(), allKeys = first ? rangeKeys(first, today) : [];
  const per = habitRates(past).find(o => o.q.id === q.id), all = habitRates(allKeys).find(o => o.q.id === q.id);
  const stk = habitStreaks().find(s => s.q.id === q.id) || { cur: 0, best: 0 };
  const cat = catOf(q);
  const st = k => { const rec = state.days[k], v = rec && applies(q, k) ? rec.a[q.id] : undefined; return v === 2 ? 's' : v === 1 || v === 0 ? (v === q.good ? 'w' : 'l') : 'n'; };
  const stat = (n, l) => '<div class="hx-s"><b>' + n + '</b><span>' + l + '</span></div>';
  let h = '<div class="hx-head"><i></i><div><b>' + esc(habitBase(q)) + '</b><small>' + cat.emoji + ' ' + esc(cat.name) + (q.good === 0 ? ' · a win is a No' : '') + '</small></div></div>';
  h += '<div class="hx-stats">' + stat(per ? pct(per.rate) + '%' : '–', 'this ' + view) + stat(all ? pct(all.rate) + '%' : '–', 'all-time') + stat(stk.cur, 'streak now') + stat(stk.best, 'best streak') + '</div>';
  if (view === 'year') {
    const byM = Array.from({ length: 12 }, () => ({ a: 0, w: 0 }));
    past.forEach(k => { const s = st(k); if (s === 'n' || s === 's') return; const m = parseKey(k).getMonth(); byM[m].a++; if (s === 'w') byM[m].w++; });
    const rt = byM.map(o => o.a ? o.w / o.a : null), mx = Math.max(...rt.map(x => x == null ? -1 : x));
    h += '<div class="hx-t">Month by month</div><div class="bars hx-bars">' + rt.map((v, i) => '<div class="bar' + (v != null && v === mx ? ' best' : '') + '"><em>' + (v == null ? '' : pct(v)) + '</em><i style="height:' + (v == null ? 4 : 10 + v * 62) + 'px;opacity:' + (v === mx ? 1 : .55) + '"></i><span>' + MONTHS[i].charAt(0) + '</span></div>').join('') + '</div>';
  } else {
    const lead = view === 'month' ? (parseKey(r.start).getDay() - ws + 7) % 7 : 0;
    h += '<div class="hx-t">' + (view === 'week' ? 'This week' : 'Day by day') + '</div>';
    if (view === 'month') { h += '<div class="mhead">'; for (let i = 0; i < 7; i++) h += '<span>' + WEEKDAYS[(i + ws) % 7].charAt(0) + '</span>'; h += '</div>'; }
    h += '<div class="hx-grid">' + '<span class="hx-sq e"></span>'.repeat(lead) + keys.map(k => {
      const d = parseKey(k), fut = k > today, s = fut ? 'f' : st(k);
      return '<button type="button" class="hx-sq ' + s + '" data-act="openDay" data-day="' + k + '"' + (fut ? ' disabled' : '') + '>' + (view === 'week' ? '<small>' + WEEKDAYS[d.getDay()].slice(0, 3) + '</small>' : '') + d.getDate() + '</button>';
    }).join('') + '</div>';
  }
  const dk = deepKeys(view, r), wd = weekdayRates(dk).find(o => o.q.id === q.id);
  if (wd && wd.d.reduce((s, x) => s + x.a, 0) >= 7) {
    const order = Array.from({ length: 7 }, (_, i) => (i + ws) % 7), rt = order.map(d => wd.d[d].a ? wd.d[d].w / wd.d[d].a : null), mx = Math.max(...rt.map(x => x == null ? -1 : x)), hi = rt.indexOf(mx);
    h += '<div class="hx-t">Strongest days · ' + esc(view === 'week' ? 'all-time' : periodLabel(view, r)) + '</div><div class="bars hx-bars">' + order.map((d, i) => '<div class="bar' + (i === hi ? ' best' : '') + '"><em>' + (rt[i] == null ? '' : pct(rt[i])) + '</em><i style="height:' + (rt[i] == null ? 4 : 10 + rt[i] * 62) + 'px;opacity:' + (i === hi ? 1 : .55) + '"></i><span>' + WEEKDAYS[d].charAt(0) + '</span></div>').join('') + '</div>';
  }
  let lastMiss = null, lastWin = null;
  for (let i = allKeys.length - 1; i >= 0 && (!lastMiss || !lastWin); i--) { const s = st(allKeys[i]); if (s === 'l' && !lastMiss) lastMiss = allKeys[i]; if (s === 'w' && !lastWin) lastWin = allKeys[i]; }
  const facts = [];
  if (all) facts.push('Answered <b>' + all.a + '</b> time' + (all.a === 1 ? '' : 's') + ' and won <b>' + all.w + '</b>.');
  if (lastWin) facts.push('Last win: <b>' + fmtDate(lastWin, true) + '</b>' + (lastMiss ? ' · last miss: <b>' + fmtDate(lastMiss, true) + '</b>' : ' · never missed.'));
  else if (lastMiss) facts.push('No wins yet. Last miss: <b>' + fmtDate(lastMiss, true) + '</b>.');
  const pt = bestPartner(q, allKeys);
  if (pt) facts.push('Pairs best with <b>' + esc(habitBase(pt.q)) + '</b>: you win it <b>' + pct(pt.p1) + '%</b> of the time when you win this, vs ' + pct(pt.p0) + '% when you don’t.');
  const mdl = moodDelta(q, allKeys, 'mood', 4), edl = moodDelta(q, allKeys, 'energy', 4);
  if (mdl && Math.abs(mdl.d) >= .25) facts.push('On days you win this, your mood averages <b>' + fmt1(mdl.win) + '</b> vs ' + fmt1(mdl.miss) + ' on days you don’t.');
  if (edl && Math.abs(edl.d) >= .25) facts.push('Your energy averages <b>' + fmt1(edl.win) + '</b> on win days vs ' + fmt1(edl.miss) + '.');
  if (facts.length) h += '<div class="hx-facts">' + facts.map(f => '<div class="hx-f">' + f + '</div>').join('') + '</div>';
  return h;
}
function updateExplorer() {
  const q = state.questions.find(x => x.id === tr.habit), p = $('#hxPanel'); if (!q || !p) return;
  p.style.setProperty('--c', q.color); p.style.setProperty('--ci', ink(q.color)); p.innerHTML = hxPanel(q);
  p.classList.remove('swap'); void p.offsetWidth; p.classList.add('swap');
  $$('.hx-chip').forEach(c => c.classList.toggle('on', c.dataset.id === tr.habit));
  const on = $('.hx-chip.on'), box = $('.hx-chips');
  if (on && box && box.scrollTo) box.scrollTo({ left: on.offsetLeft - box.clientWidth / 2 + on.clientWidth / 2, behavior: 'smooth' });
}

/* ---------- other deep-dive cards ---------- */
function catCard(dk) {
  const cs = catRates(dk); if (cs.length < 2) return '';
  const best = cs[0], worst = cs[cs.length - 1];
  return '<div class="card"><h3>By area of life</h3><div class="cap">Win rate across the habits in each group.</div>' +
    '<div class="callouts"><div class="callout"><small>🏆 Strongest area</small><b>' + best.c.emoji + ' ' + esc(best.c.name) + '</b></div><div class="callout"><small>🌱 Room to grow</small><b>' + worst.c.emoji + ' ' + esc(worst.c.name) + '</b></div></div>' +
    cs.map(o => '<div class="hrow" style="--c:' + o.c.color + ';--w:' + pct(o.rate) + '%"><div class="hn"><span class="em">' + o.c.emoji + '</span><span>' + esc(o.c.name) + ' <small>· ' + o.hs + '</small></span></div><div class="hp">' + pct(o.rate) + '%</div><div class="tr"><i></i></div></div>').join('') + '</div>';
}
function partsCard(dk) {
  const ps = dayParts(dk); if (ps.some(p => p.a < 10)) return '';
  const best = ps.reduce((b, p) => p.rate > b.rate ? p : b), mn = Math.min(...ps.map(p => p.rate)), rg = Math.max(...ps.map(p => p.rate)) - mn;
  return '<div class="card"><h3>Morning, afternoon, evening</h3><div class="cap">Your questions run in time-of-day order, so splitting the list into thirds shows when you’re strongest.</div><div class="bars">' +
    ps.map(p => '<div class="bar' + (p === best ? ' best' : '') + '"><em>' + pct(p.rate) + '</em><i style="height:' + (rg < .02 ? 50 : 22 + (p.rate - mn) / rg * 56) + 'px"></i><span>' + p.e + ' ' + p.n + '</span></div>').join('') +
    '</div><div class="meta">You’re strongest in the <b style="color:var(--text)">' + best.n.toLowerCase() + '</b> (' + pct(best.rate) + '%).</div></div>';
}
function keystoneCard(dk) {
  const ks = keystones(dk, 4).filter(k => k.lift >= .05).slice(0, 3); if (!ks.length) return '';
  return '<div class="card"><h3>Keystone habits</h3><div class="cap">Winning these goes with winning everything else. It’s a pattern, not proof of cause.</div>' +
    ks.map(k => '<div class="ks" style="--c:' + k.q.color + '"><div class="ks-h"><i></i><span>' + esc(labelOf(k.q)) + '</span><b>+' + Math.round(k.lift * 100) + ' pts</b></div><div class="ks-s">Win it, and you win <b>' + pct(k.with) + '%</b> of your other habits. Miss it: <b>' + pct(k.without) + '%</b>. (' + k.nw + ' vs ' + k.nl + ' days)</div></div>').join('') + '</div>';
}
function closeCallsCard(dk) {
  const s = soleMisses(dk); if (s.oneAway < 2 || !s.list.length) return '';
  const top = s.list[0];
  return '<div class="card"><h3>So close</h3><div class="cap">Days with just one miss, and the habit that kept them from perfect.</div>' +
    '<div class="stats" style="margin-bottom:12px"><div class="stat hero"><div class="n">' + s.oneAway + '</div><div class="l">one-miss days</div><div class="s">a single habit away</div></div><div class="stat"><div class="n">' + top.n + '×</div><div class="l">top culprit</div><div class="s">' + esc(habitBase(top.q)) + '</div></div></div>' +
    s.list.slice(0, 5).map(o => '<div class="hrow" style="--c:' + o.q.color + ';--w:' + Math.round(o.n / top.n * 100) + '%"><div class="hn"><i></i><span>' + esc(labelOf(o.q)) + '</span></div><div class="hp">' + o.n + '×</div><div class="tr"><i></i></div></div>').join('') + '</div>';
}
function hmBody(dk) {
  const wd = weekdayRates(dk), ws = state.settings.weekStart, order = Array.from({ length: 7 }, (_, i) => (i + ws) % 7), qi = {}; state.questions.forEach((q, i) => qi[q.id] = i);
  const items = wd.filter(o => state.questions.find(x => x.id === o.q.id && isActive(x))).map(o => {
    const cells = o.d.map(x => x.a >= 2 ? x.w / x.a : null), have = cells.filter(c => c != null);
    return { q: o.q, d: o.d, cells, spread: have.length >= 3 ? Math.max(...have) - Math.min(...have) : -1 };
  }).filter(o => o.spread >= 0);
  if (!items.length) return '';
  const shown = tr.hmAll ? items.slice().sort((a, b) => qi[a.q.id] - qi[b.q.id]) : items.slice().sort((a, b) => b.spread - a.spread).slice(0, 10);
  let h = '<div class="hm-h"><span></span>' + order.map(d => '<span>' + WEEKDAYS[d].charAt(0) + '</span>').join('') + '</div>';
  h += shown.map(o => '<div class="hm-r" style="--c:' + o.q.color + '"><div class="hm-n"><i></i><span>' + esc(habitBase(o.q)) + '</span></div>' + order.map(d => {
    const v = o.cells[d]; return v == null ? '<i class="hm-c e"></i>' : '<i class="hm-c" title="' + WEEKDAYS[d] + ' ' + pct(v) + '% (' + o.d[d].a + ' days)" style="opacity:' + (0.16 + 0.84 * v).toFixed(2) + '"></i>';
  }).join('') + '</div>').join('');
  h += '<div class="hm-leg">Brighter = won more often on that weekday</div>';
  if (items.length > 10) h += '<button type="button" class="btn sm" data-act="hmToggle">' + (tr.hmAll ? 'Show the 10 biggest swings' : 'Show all ' + items.length + ' habits') + '</button>';
  return h;
}
function weekdayCard(dk) {
  const wd = weekdayRates(dk); if (!wd.length) return '';
  const body = hmBody(dk); if (!body) return '';
  const lean = weekendLean(wd, 4, 10);
  let h = '<div class="card"><h3>Weekday heatmap</h3><div class="cap">' + (tr.hmAll ? 'Every habit' : 'The 10 habits whose results swing most') + ', day by day.</div>';
  if (lean.we.length || lean.wk.length) {
    h += '<div class="callouts">' +
      (lean.we.length ? '<div class="callout" style="--c:' + lean.we[0].q.color + '"><small>🎉 Weekend habit</small><b>' + esc(habitBase(lean.we[0].q)) + '</b><span class="dim">+' + Math.round(lean.we[0].d * 100) + ' pts on weekends</span></div>' : '') +
      (lean.wk.length ? '<div class="callout" style="--c:' + lean.wk[0].q.color + '"><small>💼 Weekday habit</small><b>' + esc(habitBase(lean.wk[0].q)) + '</b><span class="dim">+' + Math.round(-lean.wk[0].d * 100) + ' pts on weekdays</span></div>' : '') + '</div>';
  }
  return h + '<div id="hmBody">' + body + '</div></div>';
}
function bounceCard(dk) {
  const b = bounceBack(dk); if (b.ev < 8) return '';
  const rs = habitRates(dk), base = rs.reduce((s, o) => s + o.w, 0) / Math.max(1, rs.reduce((s, o) => s + o.a, 0));
  let h = '<div class="card"><h3>Bounce-back</h3><div class="cap">When you miss a habit, how often do you win it the very next day?</div>' +
    '<div class="stats" style="margin-bottom:12px"><div class="stat hero"><div class="n">' + pct(b.rate) + '%</div><div class="l">bounce back</div><div class="s">' + b.ev + ' misses checked</div></div><div class="stat"><div class="n">' + pct(base) + '%</div><div class="l">usual win rate</div><div class="s">' + (b.rate >= base ? 'you recover well' : 'misses can stick') + '</div></div></div>';
  const best = b.list.slice(0, 3), worst = b.list.length >= 5 ? b.list.slice(-3).reverse().filter(o => o.rate < .5) : [];
  const row = o => '<div class="hrow" style="--c:' + o.q.color + ';--w:' + pct(o.rate) + '%"><div class="hn"><i></i><span>' + esc(labelOf(o.q)) + '</span></div><div class="hp">' + pct(o.rate) + '%</div><div class="tr"><i></i></div></div>';
  if (best.length) h += '<div class="tg-h" style="margin-top:6px">🔁 Bounces back fastest</div>' + best.map(row).join('');
  if (worst.length) h += '<div class="tg-h">🧲 Hardest to shake</div>' + worst.map(row).join('');
  return h + '</div>';
}
function extremesCard(keys) {
  const ex = extremeDays(keys), n = Math.min(3, Math.floor(ex.all.length / 2)); if (n < 1) return '';
  const row = d => { const dd = parseKey(d.k); return '<button type="button" class="dl" data-act="openDay" data-day="' + d.k + '"><div class="dd"><b>' + WEEKDAYS[dd.getDay()].slice(0, 3) + '</b><span>' + dd.getDate() + '</span></div><div class="dt"><b>' + pct(d.inf.score) + '%</b><small>' + d.inf.wins + ' of ' + d.inf.scorable + ' won · ' + fmtDate(d.k) + '</small></div>' + (hasNote(d.k) ? '<em class="ndot" style="margin:0 0 0 auto"></em>' : '') + '</button>'; };
  return '<div class="card"><h3>Best & toughest days</h3><div class="cap">Tap a day to open it.</div><div class="tg-h" style="margin-top:0">🌟 Best days</div>' + ex.best3.slice(0, n).map(row).join('') + '<div class="tg-h">🧗 Toughest days</div>' + ex.worst3.slice(0, n).map(row).join('') + '</div>';
}
function ritualCard(dk) {
  const t = checkinTimes(dk); if (t.hrs.length < 3) return '';
  const avg = mean(t.hrs), blocks = Array(8).fill(0); t.hrs.forEach(h => blocks[Math.min(7, Math.floor(h / 3))]++);
  const mx = Math.max(...blocks), bi = blocks.indexOf(mx), labs = ['12a', '3a', '6a', '9a', '12p', '3p', '6p', '9p'];
  return '<div class="card"><h3>Check-in ritual</h3><div class="cap">When you usually finish your daily check-in.</div>' +
    '<div class="callouts"><div class="callout"><small>⏰ Usual time</small><b>' + fmtHour(avg) + '</b></div><div class="callout"><small>📅 Same-day</small><b>' + pct(t.same / Math.max(1, t.total)) + '%</b></div></div>' +
    '<div class="bars">' + blocks.map((c, i) => '<div class="bar' + (i === bi ? ' best' : '') + '"><em>' + (c || '') + '</em><i style="height:' + (c ? 14 + c / mx * 62 : 4) + 'px"></i><span>' + labs[i] + '</span></div>').join('') + '</div>' +
    '<div class="meta">Earliest finish <b style="color:var(--text)">' + fmtHour(Math.min(...t.hrs)) + '</b> · latest <b style="color:var(--text)">' + fmtHour(Math.max(...t.hrs)) + '</b>. Bars count check-ins per 3-hour block.</div></div>';
}
function consistencyCard(dk) {
  const first = firstDataKey(); if (!first) return '';
  const ks = dk.filter(k => k >= first); if (ks.length < 3) return '';
  const dataDays = ks.filter(k => dayInfo(k).any), gap = longestGap(ks), t = checkinTimes(ks);
  const avgAns = dataDays.length ? mean(dataDays.map(k => dayInfo(k).answered)) : 0;
  return '<div class="card"><h3>Consistency</h3><div class="cap">How reliably you show up.</div><div class="stats" style="margin-bottom:0">' +
    '<div class="stat hero"><div class="n">' + pct(dataDays.length / ks.length) + '%</div><div class="l">days checked in</div><div class="s">' + dataDays.length + ' of ' + ks.length + ' days</div></div>' +
    '<div class="stat"><div class="n">' + (gap ? gap.n : 0) + '</div><div class="l">longest break</div><div class="s">' + (gap ? 'days, ' + fmtDate(gap.start) + (gap.n > 1 ? ' – ' + fmtDate(gap.end) : '') : 'no gaps at all') + '</div></div>' +
    '<div class="stat"><div class="n">' + Math.round(avgAns) + '</div><div class="l">answers per day</div><div class="s">on days you check in</div></div>' +
    '<div class="stat"><div class="n">' + (t.total ? pct(t.same / t.total) + '%' : '–') + '</div><div class="l">same-day finishes</div><div class="s">full check-ins done that day</div></div></div></div>';
}
function notesCard(dk) {
  const n = noteStats(dk); if (!n.count) return '';
  let h = '<div class="card"><h3>Your notes</h3><div class="cap">' + n.count + ' note' + (n.count === 1 ? '' : 's') + ' written. Tap the magnifier on the Check-In to search them.</div>';
  if (n.withAvg != null && n.withoutAvg != null && n.nWith >= 2 && n.nWithout >= 2) h += '<div class="callouts"><div class="callout"><small>📝 Days with a note</small><b>' + pct(n.withAvg) + '% avg score</b></div><div class="callout"><small>Days without</small><b>' + pct(n.withoutAvg) + '% avg score</b></div></div>';
  if (n.top.length >= 3) h += '<div class="tg-h" style="margin-top:4px">Words you keep coming back to</div><div class="chips">' + n.top.map(x => '<div class="sk"><b>' + x.n + '×</b>' + esc(x.w) + '</div>').join('') + '</div>';
  return h + '</div>';
}
function deepDives(view, r, elapsed) {
  const dk = deepKeys(view, r); if (rowsFor(dk).length < 3) return '';
  tr.dk = dk;
  let h = '<div class="sect">Deep dives · ' + esc(view === 'week' ? 'all-time' : periodLabel(view, r)) + '</div>';
  if (view === 'week') h += '<p class="note">The week view uses all your check-ins for these, so the patterns hold up.</p>';
  return h + catCard(dk) + partsCard(dk) + keystoneCard(dk) + moodDeepCard(dk) + closeCallsCard(dk) + weekdayCard(dk) + bounceCard(dk) + extremesCard(elapsed) + ritualCard(dk) + consistencyCard(dk) + notesCard(dk);
}

/* ============================================================
   RECAP — extra data, and the full slide list
   ============================================================ */
function extendRecap(R) {
  const k = R.keys, v = R.view, today = todayKey();
  R.tally = { yes: 0, no: 0, wins: 0, miss: 0, blank: 0, skip: 0 };
  R.data.forEach(d => { const inf = R.infos[d]; inf.qs.forEach(q => { const a = inf.a[q.id]; if (a === 1) R.tally.yes++; else if (a === 0) R.tally.no++; else if (a === 2) { R.tally.skip++; return; } else { R.tally.blank++; return; } if (a === q.good) R.tally.wins++; else R.tally.miss++; }); });
  R.cats = catRates(k);
  R.flawless = R.rates.filter(o => o.rate === 1);
  R.zero = R.rates.filter(o => o.w === 0);
  R.topRuns = habitRuns(k).filter(o => o.n >= 3).slice(0, 3);
  R.keystone = keystones(k, 4).filter(o => o.lift >= .08);
  R.sole = soleMisses(k);
  R.bounce = bounceBack(k);
  R.wd = weekdayRates(k);
  R.times = checkinTimes(k);
  R.extreme = extremeDays(k);
  R.gap = longestGap(k);
  R.noteS = noteStats(k);
  R.leap = null;
  if (v === 'year') for (let i = 1; i < 12; i++) if (R.mon[i] != null && R.mon[i - 1] != null) { const d = R.mon[i] - R.mon[i - 1]; if (!R.leap || d > R.leap.d) R.leap = { i, d }; }
  // mood & energy
  R.rs = ratingStats(k);
  const pr = periodRange(v, shiftAnchor(v, R.r.start, -1)), pk = rangeKeys(pr.start, pr.end).filter(x => x <= today);
  R.rsPrev = ratingStats(pk);
  R.ratedDays = k.filter(x => rated(x, 'mood') != null || rated(x, 'energy') != null).length;
  const minD = v === 'month' ? 3 : 5;
  R.mDrv = v === 'week' ? [] : moodDrivers(k, 'mood', minD).filter(o => o.d >= .3).slice(0, 3);
  R.eDrv = v === 'week' ? [] : moodDrivers(k, 'energy', minD).filter(o => o.d >= .3).slice(0, 3);
  R.mb = moodBuckets(R);
  R.mvs = moodVsScore(k);
  let gr = 0, bg = 0; k.forEach(x => { const m = rated(x, 'mood'); if (m != null && m >= 4) { gr++; bg = Math.max(bg, gr); } else gr = 0; }); R.goodRun = bg;
  // ---- trend lines
  const dayLbl = x => { const d = parseKey(x); return v === 'week' ? WEEKDAYS[d.getDay()].charAt(0) : (d.getDate() === 1 || d.getDate() % 7 === 0 ? String(d.getDate()) : ''); };
  if (v === 'year') {
    R.scoreS = { vals: R.mon.slice(), labels: MONTHS.map(m => m.charAt(0)) };
    const byM = Array.from({ length: 12 }, () => ({ m: [], e: [] })); k.forEach(x => { const mo = parseKey(x).getMonth(), m = rated(x, 'mood'), e = rated(x, 'energy'); if (m != null) byM[mo].m.push(m); if (e != null) byM[mo].e.push(e); });
    R.moodS = { m: byM.map(o => o.m.length ? mean(o.m) : null), e: byM.map(o => o.e.length ? mean(o.e) : null), labels: MONTHS.map(m => m.charAt(0)) };
  } else {
    R.scoreS = { vals: k.map(x => R.infos[x].any ? R.infos[x].score : null), labels: k.map(dayLbl) };
    R.moodS = { m: k.map(x => rated(x, 'mood')), e: k.map(x => rated(x, 'energy')), labels: k.map(dayLbl) };
  }
  R.avg7 = v === 'month' && R.scoreS.vals.filter(x => x != null).length >= 10 ? rolling7(R.scoreS.vals) : null;
  // ---- the period before this one, and your all-time average
  const pInf = {}; pk.forEach(x => pInf[x] = dayInfo(x));
  const pData = pk.filter(x => pInf[x].any);
  R.prev = pData.length >= 2 ? { label: periodTitle(v, pr), done: pk.filter(x => pInf[x].complete).length, perfect: pk.filter(x => pInf[x].perfect).length, answers: pData.reduce((s, x) => s + pInf[x].answered, 0), avg: mean(pData.map(x => pInf[x].score)), days: pData.length, rates: habitRates(pk), cats: catRates(pk) } : null;
  R.allAvg = allTimeAvg();
  R.cmp = [];
  if (R.prev) {
    const P = R.prev, mk = (name, cur, prv, fmt, dfmt) => { const d = cur - prv; dfmt = dfmt || fmt; return { name, cur: fmt(cur), was: fmt(prv), d, delta: d === 0 ? 'no change' : (d > 0 ? '+' : '−') + dfmt(Math.abs(d)) }; };
    const num = n => n.toLocaleString(), p1 = n => (n / 10).toFixed(1);
    R.cmp.push(mk('Full check-ins', R.done.length, P.done, String));
    R.cmp.push(mk('Habit win rate', pct(R.avg), pct(P.avg), n => n + '%', n => n + ' pts'));
    R.cmp.push(mk('Perfect days', R.perfect, P.perfect, String));
    R.cmp.push(mk('Days checked in', R.data.length, P.days, String));
    R.cmp.push(mk('Answers logged', R.answers, P.answers, num));
    if (R.rs.m.n >= 2 && R.rsPrev.m.n >= 2) R.cmp.push(mk('Average mood', Math.round(R.rs.m.avg * 10), Math.round(R.rsPrev.m.avg * 10), p1));
    if (R.rs.e.n >= 2 && R.rsPrev.e.n >= 2) R.cmp.push(mk('Average energy', Math.round(R.rs.e.avg * 10), Math.round(R.rsPrev.e.avg * 10), p1));
  }
  R.vsUp = []; R.vsDown = []; R.catDelta = [];
  if (R.prev) {
    const pm = {}; R.prev.rates.forEach(o => pm[o.q.id] = o);
    const mv = R.rates.filter(o => pm[o.q.id] && pm[o.q.id].a >= R.minA).map(o => ({ q: o.q, from: pm[o.q.id].rate, to: o.rate, d: o.rate - pm[o.q.id].rate }));
    R.vsUp = mv.filter(m => m.d >= .1).sort((a, b) => b.d - a.d).slice(0, 3); R.vsDown = mv.filter(m => m.d <= -.1).sort((a, b) => a.d - b.d).slice(0, 3);
    const pc = {}; R.prev.cats.forEach(o => pc[o.c.id] = o);
    R.catDelta = R.cats.filter(o => pc[o.c.id]).map(o => ({ c: o.c, to: o.rate, from: pc[o.c.id].rate, d: o.rate - pc[o.c.id].rate })).sort((a, b) => b.d - a.d);
  }
  // ---- counts, slip-ups and skips
  const hr = habitRates(k);
  R.winCounts = hr.filter(o => o.w >= 3).sort((a, b) => b.w - a.w || b.rate - a.rate).slice(0, 5);
  R.missCounts = hr.map(o => ({ q: o.q, m: o.a - o.w, a: o.a })).filter(o => o.m >= 2).sort((a, b) => b.m - a.m || b.a - a.a).slice(0, 4);
  const sk = {}; k.forEach(x => { const inf = R.infos[x]; inf.qs.forEach(q => { if (inf.a[q.id] === 2) sk[q.id] = (sk[q.id] || 0) + 1; }); });
  R.skipTop = Object.keys(sk).map(id => ({ q: state.questions.find(y => y.id === id), n: sk[id] })).filter(o => o.q).sort((a, b) => b.n - a.n);
  // ---- when you win: weekdays, show-up, time of day
  const perf = Array(7).fill(0), av = Array(7).fill(0), dd = Array(7).fill(0);
  k.forEach(x => { const d = parseKey(x).getDay(); av[d]++; if (R.infos[x].any) dd[d]++; if (R.infos[x].perfect) perf[d]++; });
  R.perfDow = R.dowOrder.map(d => perf[d]);
  R.showUp = R.dowOrder.map(d => av[d] >= 2 ? dd[d] / av[d] : null);
  const pts = dayParts(k); R.parts = pts.every(p => p.a >= 10) ? pts : null;
  // ---- week-by-week (month) or quarter-by-quarter (year)
  R.chunks = null;
  if (v === 'month') {
    const m = new Map(); k.forEach(x => { if (!R.infos[x].any) return; const w0 = periodRange('week', x).start; if (!m.has(w0)) m.set(w0, []); m.get(w0).push(R.infos[x].score); });
    const arr = Array.from(m.entries()).filter(e => e[1].length >= 3).sort((a, b) => a[0] < b[0] ? -1 : 1);
    if (arr.length >= 3) R.chunks = { kind: 'week', vals: arr.map(e => mean(e[1])), labels: arr.map(e => fmtDate(e[0])), names: arr.map(e => 'Week of ' + fmtDate(e[0])) };
  } else if (v === 'year') {
    const qs = [[], [], [], []]; R.data.forEach(x => qs[Math.floor(parseKey(x).getMonth() / 3)].push(R.infos[x].score));
    const idx = [0, 1, 2, 3].filter(i => qs[i].length >= 10), QN = ['Q1 · Jan–Mar', 'Q2 · Apr–Jun', 'Q3 · Jul–Sep', 'Q4 · Oct–Dec'];
    if (idx.length >= 3) R.chunks = { kind: 'quarter', vals: idx.map(i => mean(qs[i])), labels: idx.map(i => 'Q' + (i + 1)), names: idx.map(i => QN[i]) };
  }
  if (R.chunks) { let hi = 0, lo = 0; R.chunks.vals.forEach((x, i) => { if (x > R.chunks.vals[hi]) hi = i; if (x < R.chunks.vals[lo]) lo = i; }); R.chunks.hi = hi; R.chunks.lo = lo; }
  // ---- records, streaks you carried out, and writing
  R.maxWinDay = R.data.reduce((b, x) => !b || R.infos[x].wins > R.infos[b].wins ? x : b, null);
  R.endStreaks = state.questions.filter(isActive).map(q => ({ q, n: endStreak(q, R.r.end) })).filter(o => o.n >= 3).sort((a, b) => b.n - a.n).slice(0, 4);
  const wn = k.filter(x => hasNote(x)).map(x => ({ k: x, w: noteWords(state.days[x].note) }));
  R.writing = wn.length >= 3 ? { notes: wn.length, words: wn.reduce((s, o) => s + o.w, 0), longest: wn.reduce((b, o) => !b || o.w > b.w ? o : b, null) } : null;

  // ---- fun: a typical day, hot hand, swings, duos, ghosts, tallies, report card, weather ...
  const full = R.data.filter(x => { const i = R.infos[x]; return i.total && i.answered >= Math.ceil(i.total * .8); });
  R.typ = null;
  if (full.length >= 5) { const wv = full.map(x => R.infos[x].wins); R.typ = { n: full.length, med: Math.round(median(wv)), min: Math.min(...wv), max: Math.max(...wv), medScore: median(full.map(x => R.infos[x].score)) }; }
  const ra = R.data.length >= 7 && R.avg != null ? runsAround(k, R.infos, R.avg) : null;
  R.hotCold = ra && ra.hot.n >= 3 ? ra : null;
  const sw = R.data.length >= 5 ? biggestSwings(k, R.infos) : { up: null, dn: null };
  R.swing = sw.up && sw.dn && sw.up.d >= .1 && sw.dn.d <= -.1 ? sw : null;
  R.pairs = habitPairs(k);
  R.ghost = state.questions.map(q => { let bl = 0, dys = 0; R.data.forEach(x => { if (!applies(q, x)) return; const cbx = state.days[x] && state.days[x].cb; if (cbx && cbx.length && !cbx.includes(q.id)) return; dys++; if (!isAns(R.infos[x].a[q.id])) bl++; }); return { q, bl, dys }; }).filter(o => o.bl >= 3 && o.dys >= 5).sort((a, b) => b.bl / b.dys - a.bl / a.dys || b.bl - a.bl).slice(0, 3);
  const wmap = {}; hr.forEach(o => wmap[o.q.id] = o.w); R.tallyItems = tallyItems(wmap); R.stepWins = wmap.steps || 0;
  R.clean = hr.filter(o => o.q.good === 0 && o.a >= 2).sort((a, b) => b.rate - a.rate || b.a - a.a);
  R.ident = R.cats.length >= 3 ? R.cats.slice(0, 2).map(o => ({ c: o.c, rate: o.rate, idn: IDENTITY[o.c.id] || IDENTITY.other })) : null;
  R.report = R.cats.length >= 3 ? { overall: gradeOf(pct(R.avg)), rows: R.cats.slice(0, 6).map(o => ({ c: o.c, rate: o.rate, g: gradeOf(pct(o.rate)) })) } : null;
  const rm = R.rs.m.dist; R.weather = R.rs.m.n >= 4 ? { sun: rm[3] + rm[4], part: rm[2], rain: rm[0] + rm[1], n: R.rs.m.n } : null;
  R.moodGap = null;
  { const pairs = k.filter(x => rated(x, 'mood') != null && R.infos[x].any && R.infos[x].scorable > 0); if (pairs.length >= 6) { const med = median(pairs.map(x => R.infos[x].score)); const happy = pairs.filter(x => rated(x, 'mood') >= 4 && R.infos[x].score < med).length, grind = pairs.filter(x => rated(x, 'mood') <= 2 && R.infos[x].score >= med).length; if (happy + grind >= 2) R.moodGap = { happy, grind, n: pairs.length }; } }
  R.eWk = null;
  if (v !== 'week') { const e = energyByWeekday(k); if (e.filter(o => o.n >= 2).length >= 4) R.eWk = e; }
  R.bestWords = bestDayWords(k, R.infos);
  const wd = k.filter(x => state.days[x] && state.days[x].wx); R.wxs = null; R.wxVs = null;
  if (wd.length >= 3) { const cnt = {}; wd.forEach(x => { const g = wxGroup(state.days[x].wx.c); cnt[g] = (cnt[g] || 0) + 1; }); const hot = wd.reduce((b, x) => state.days[x].wx.t > state.days[b].wx.t ? x : b), cold = wd.reduce((b, x) => state.days[x].wx.t < state.days[b].wx.t ? x : b); R.wxs = { n: wd.length, avg: mean(wd.map(x => state.days[x].wx.t)), hot: { k: hot, t: state.days[hot].wx.t }, cold: { k: cold, t: state.days[cold].wx.t }, cnt, wet: (cnt.rain || 0) + (cnt.snow || 0) + (cnt.storm || 0), storm: cnt.storm || 0 }; }
  if (wd.length >= 8) { const g = wxStats(wd), rows = Object.keys(g).filter(x => g[x].n >= 2).map(x => ({ id: x, n: g[x].n, sc: mean(g[x].sc), mo: g[x].mo.length >= 2 ? mean(g[x].mo) : null })).sort((a, b) => b.sc - a.sc); if (rows.length >= 2) R.wxVs = rows; }
  R.seasons = v === 'year' ? seasonStats(R) : null;
  R.monthSwing = null;
  if (v === 'year') { const mv = R.mon.map((x, i) => ({ x, i })).filter(o => o.x != null); if (mv.length >= 3) { const hi = mv.reduce((b, o) => o.x > b.x ? o : b), lo = mv.reduce((b, o) => o.x < b.x ? o : b); if (hi.i !== lo.i && hi.x - lo.x >= .04) R.monthSwing = { hi, lo }; } }
  R.mf = null; R.wkVs = null;
  if (v !== 'week') { const mo = [], fr = []; R.data.forEach(x => { const d = parseKey(x).getDay(); if (d === 1) mo.push(R.infos[x].score); if (d === 5) fr.push(R.infos[x].score); }); if (mo.length >= 3 && fr.length >= 3) R.mf = { a: mean(mo), b: mean(fr) }; }
  else { const wk = [], we = []; R.data.forEach(x => { const d = parseKey(x).getDay(); (d === 0 || d === 6 ? we : wk).push(R.infos[x].score); }); if (wk.length >= 2 && we.length >= 1) R.wkVs = { a: mean(wk), b: mean(we) }; }
  const stk = overallStreaks(), nxt = STREAK_MS.find(a => !(state.milestones && state.milestones[('streak:' + a[0])]));
  R.nextTrophy = nxt && nxt[0] > stk.cur ? { n: nxt[0], title: nxt[1], cur: stk.cur } : null;
  return R;
}

function buildSlides(R) {
  const S = [], v = R.view, word = WORD[v], title = periodTitle(v, R.r);
  const prevWord = v === 'week' ? 'last week' : v === 'month' ? 'last month' : 'last year';
  let bgi = 0;
  const add = (html, o) => S.push(Object.assign({ html, dur: 6000, bg: rcBg(bgi++) }, o || {}));
  const avgP = pct(R.avg), C = 326.7, T = R.tally, RS = R.rs, PS = R.rsPrev;
  const up = R.movers[0] && R.movers[0].d >= .1 ? R.movers[0] : null;
  const lastM = R.movers[R.movers.length - 1], dn = lastM && lastM.d <= -.1 && lastM !== up ? lastM : null;
  const lrow = (rk, name, small, val, cls) => '<div class="rc-row"><span class="rk' + (cls ? ' ' + cls : '') + '">' + rk + '</span><span class="nm">' + esc(name) + (small ? '<small>' + esc(small) + '</small>' : '') + '</span><b>' + esc(val) + '</b></div>';
  const tile = (n, l) => '<div><b>' + cnt(n) + '</b><small>' + l + '</small></div>';
  const tileT = (t, l) => '<div><b>' + esc(t) + '</b><small>' + l + '</small></div>';
  const goodMood = RS.m.n ? (RS.m.dist[3] + RS.m.dist[4]) / RS.m.n : 0;
  const ptsW = n => n + (n === 1 ? ' point' : ' points');
  const rowDate = k => WEEKDAYS[parseKey(k).getDay()].slice(0, 3) + ', ' + fmtDate(k);

  // intro
  S.push({ dur: 4800, bg: 'linear-gradient(165deg,var(--h1),var(--h2))', html:
    '<div class="rc-kicker">Done · Recap</div><div class="rc-hero">' + esc(title) + '</div><div class="rc-title">in review</div><div class="rc-sub">Let’s see how your ' + word + ' went.</div><div class="rc-hint">Tap to continue</div>' });

  // showing up
  let viz = '';
  if (v === 'year') viz = '<div class="rc-bar"><i style="--w:' + pct(R.done.length / Math.max(1, R.keys.length)) + '%"></i></div>';
  else {
    const lead = v === 'month' ? (parseKey(R.r.start).getDay() - state.settings.weekStart + 7) % 7 : 0;
    viz = '<div class="rc-dots">' + '<i class="e"></i>'.repeat(lead) + R.keys.map((d, i) => '<i class="' + (R.infos[d].complete ? 'on' : R.infos[d].any ? 'part' : '') + '" style="--d:' + i + '"></i>').join('') + '</div>';
  }
  add('<div class="rc-kicker">Showing up</div><div class="rc-big">' + cnt(R.done.length) + '</div><div class="rc-title">full check-in' + (R.done.length === 1 ? '' : 's') + '</div>' + viz +
    '<div class="rc-sub">out of ' + R.keys.length + ' days · ' + R.answers.toLocaleString() + ' answers logged</div>');

  // consistency
  if (R.data.length >= 3) {
    const avgAns = Math.round(R.answers / Math.max(1, R.data.length));
    add('<div class="rc-kicker">Consistency</div><div class="rc-title">How reliably you showed up</div><div class="rc-tiles">' +
      tileT(pct(R.data.length / Math.max(1, R.keys.length)) + '%', 'of days you checked in') + tileT(String(avgAns), 'answers per day') +
      (R.times.total ? tileT(pct(R.times.same / R.times.total) + '%', 'finished the same day') : tileT(String(R.perfect), 'perfect days')) + tileT(String(R.gap ? R.gap.n : 0), R.gap && R.gap.n === 1 ? 'day: longest break' : 'days: longest break') + '</div>' +
      '<div class="rc-sub">' + R.data.length + ' of ' + R.keys.length + ' days had a check-in.</div>');
  }

  // a typical day
  if (R.typ) {
    add('<div class="rc-kicker">A typical day</div><div class="rc-big">' + cnt(R.typ.med) + '</div><div class="rc-title">habits won on a typical day</div><div class="rc-chip">Range: ' + R.typ.min + ' to ' + R.typ.max + ' wins</div>' +
      '<div class="rc-sub">Your middle day, across ' + R.typ.n + ' full check-ins, landed at ' + pct(R.typ.medScore) + '%.</div>');
  }

  // win rate (vs last period, and vs your all-time average)
  let chips = '';
  if (R.prevAvg != null) { const d = avgP - pct(R.prevAvg); chips += '<div class="rc-chip">' + (d > 0 ? '▲ +' + d + ' pts vs ' + prevWord : d < 0 ? '▼ ' + d + ' pts vs ' + prevWord : 'Same as ' + prevWord) + '</div>'; }
  if (R.allAvg != null) { const d = avgP - pct(R.allAvg); chips += '<div class="rc-chip">' + (d > 0 ? '▲ +' + d + ' pts' : d < 0 ? '▼ ' + d + ' pts' : 'Right on') + ' vs your all-time ' + pct(R.allAvg) + '%</div>'; }
  add('<div class="rc-kicker">Habit win rate</div><div class="rc-ringwrap"><svg class="rc-ring" viewBox="0 0 120 120"><circle class="t" cx="60" cy="60" r="52"/><circle class="p" cx="60" cy="60" r="52" style="--off:' + (C * (1 - R.avg)).toFixed(1) + '"/></svg><div class="rc-ringtxt">' + cnt(avgP, '%') + '</div></div>' +
    '<div class="rc-title">of your habits won</div>' + chips + '<div class="rc-sub">' + (R.perfect ? R.perfect + ' perfect day' + (R.perfect === 1 ? '' : 's') + ' with every habit won' : 'Every day is a fresh shot at a perfect one') + '</div>');

  // compared with the last period
  if (R.cmp.length >= 4) {
    add('<div class="rc-kicker">The trend</div><div class="rc-title">vs ' + esc(R.prev.label) + '</div><div class="rc-list">' +
      R.cmp.map(o => lrow(arrowOf(o.d), o.name, 'was ' + o.was + ' · ' + o.delta, o.cur, o.d > 0 ? 'up2' : o.d < 0 ? 'dn2' : '')).join('') + '</div>', { dur: 7000 });
  }

  // score line
  if (R.scoreS.vals.filter(x => x != null).length >= 3) {
    const series = [{ name: 'Score', color: '#ffffff', vals: R.scoreS.vals }];
    if (R.avg7) series.push({ name: '7-day average', color: '#ffd36b', vals: R.avg7, noDots: true });
    const hg = Math.round(R.halfGain * 100);
    add('<div class="rc-kicker">Trend line</div><div class="rc-title">Your score, ' + (v === 'year' ? 'month by month' : 'day by day') + '</div>' + rcLine(series, R.scoreS.labels, 'pct') +
      (v !== 'week' && Math.abs(hg) >= 3 ? '<div class="rc-chip">' + (hg > 0 ? '▲ +' + hg : '▼ ' + hg) + ' pts, second half vs first half</div>' : '') +
      '<div class="rc-sub">Share of your habits won each ' + (v === 'year' ? 'month' : 'day') + '.</div>', { dur: 7000 });
  }

  // mood & energy: averages, then the line, the spread, mood vs score, the weather, and the gap between score and mood
  if (RS.m.n >= 2 || RS.e.n >= 2) {
    const useM = RS.m.n >= 2, main = useM ? RS.m : RS.e, kind = useM ? 'mood' : 'energy', pm = useM ? PS.m : PS.e;
    let mchips = '';
    if (useM && RS.e.n >= 2) mchips += '<div class="rc-chip">Energy averaged ' + fmt1(RS.e.avg) + '</div>';
    if (pm.n >= 2) { const d = Math.round((main.avg - pm.avg) * 10) / 10; mchips += '<div class="rc-chip">' + (Math.abs(d) < .05 ? 'Same as ' + prevWord : d > 0 ? '▲ +' + d.toFixed(1) + ' vs ' + prevWord : '▼ ' + d.toFixed(1) + ' vs ' + prevWord) + '</div>'; }
    add('<div class="rc-kicker">' + (useM ? (RS.e.n >= 2 ? 'Mood & energy' : 'Mood') : 'Energy') + '</div><div class="rc-big">' + fmt1(main.avg) + '</div><div class="rc-title">average ' + kind + ' · ' + wordFor(kind, main.avg).toLowerCase() + '</div>' + mchips +
      '<div class="rc-sub">You rated ' + R.ratedDays + ' of ' + R.keys.length + ' days.</div>');
  }
  if (R.moodS.m.filter(x => x != null).length >= 4) {
    const series = [{ name: 'Mood', color: '#ffffff', vals: R.moodS.m }];
    if (R.moodS.e.filter(x => x != null).length >= 3) series.push({ name: 'Energy', color: '#ffd36b', vals: R.moodS.e });
    add('<div class="rc-kicker">Trend line</div><div class="rc-title">' + (series.length > 1 ? 'Mood & energy over time' : 'Your mood over time') + '</div>' + rcLine(series, R.moodS.labels, 'five') +
      '<div class="rc-sub">Rated 1 to 5. Gaps are days you didn’t rate.</div>', { dur: 7000 });
  }
  if (RS.m.n >= 4) {
    const dist = RS.m.dist, mxI = dist.indexOf(Math.max(...dist));
    add('<div class="rc-kicker">How your days felt</div><div class="rc-hero sm">' + pct(goodMood) + '%</div><div class="rc-title">were Good or Great</div>' + rcBars(dist, MOOD_WORDS, mxI) +
      (R.goodRun >= 3 ? '<div class="rc-chip">Longest run of good days: ' + R.goodRun + '</div>' : '') + '<div class="rc-sub">Most common mood: ' + MOOD_WORDS[mxI] + ' (' + dist[mxI] + ' day' + (dist[mxI] === 1 ? '' : 's') + ').</div>');
  }
  if (R.weather) {
    const W = R.weather, sp = W.sun / W.n, fc = sp >= .75 ? 'Forecast: clear skies and plenty of sunshine.' : sp >= .5 ? 'Forecast: mostly sunny, with a few clouds.' : sp >= .3 ? 'Forecast: a mix of sun and clouds.' : 'Forecast: cloudy, with a good chance of brighter days ahead.';
    add('<div class="rc-kicker">Mood weather report</div><div class="rc-title">How the skies looked</div><div class="rc-tiles">' + tile(W.sun, '☀️ sunny days (Good or Great)') + tile(W.part, '⛅ partly cloudy (Okay)') + tile(W.rain, '🌧️ rainy days (Low or Rough)') + tileT(pct(sp) + '%', 'of rated days were sunny') + '</div><div class="rc-sub">' + fc + '</div>');
  }
  if (R.mvs && Math.abs(R.mvs.hi - R.mvs.lo) >= .2) {
    add('<div class="rc-kicker">Score vs mood</div><div class="rc-title">' + (R.mvs.hi > R.mvs.lo ? 'Better days feel better' : 'Mood and score don’t line up') + '</div><div class="rc-fromto"><span>' + fmt1(R.mvs.lo) + '</span><svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg><b>' + fmt1(R.mvs.hi) + '</b></div>' +
      '<div class="rc-sub">Average mood on your tougher-scoring days vs. your better-scoring ones (' + R.mvs.n + ' rated days).</div>');
  }
  if (R.moodGap) {
    add('<div class="rc-kicker">Score vs feeling</div><div class="rc-title">When the numbers and the vibes disagree</div><div class="rc-tiles">' + tile(R.moodGap.happy, '“Happy anyway” days') + tile(R.moodGap.grind, '“Winning but weary” days') + '</div>' +
      '<div class="rc-sub">Happy anyway: mood 4+ on a below-median score. Winning but weary: mood 2 or lower on an above-median score.</div>');
  }
  if (R.eWk) {
    const ord = R.dowOrder, vals = ord.map(d => R.eWk[d].n >= 2 ? R.eWk[d].avg : null); let hi = -1, lo = -1; vals.forEach((x, i) => { if (x == null) return; if (hi < 0 || x > vals[hi]) hi = i; if (lo < 0 || x < vals[lo]) lo = i; });
    if (hi >= 0 && hi !== lo) add('<div class="rc-kicker">Energy by weekday</div><div class="rc-hero sm">' + WEEKDAYS[ord[hi]] + 's</div><div class="rc-sub">charge you up the most (energy ' + fmt1(vals[hi]) + '). Lowest: ' + WEEKDAYS[ord[lo]] + 's at ' + fmt1(vals[lo]) + '.</div>' + rcBars(vals, ord.map(d => WEEKDAYS[d].charAt(0)), hi));
  }

  // the weather you checked in through
  if (R.wxs) {
    const X = R.wxs, topG = Object.keys(X.cnt).sort((a, b) => X.cnt[b] - X.cnt[a])[0];
    add('<div class="rc-kicker">Weather report</div><div class="rc-title">What you checked in through</div><div class="rc-tiles">' + tileT(fmtTempU(X.avg), 'average temperature') + tile(X.wet, '🌧️ rainy or snowy days') + tileT(fmtTempU(X.hot.t), '🔥 warmest · ' + fmtDate(X.hot.k)) + tileT(fmtTempU(X.cold.t), '🥶 coldest · ' + fmtDate(X.cold.k)) + '</div>' +
      '<div class="rc-sub">Noted at the end of ' + X.n + ' check-ins. Most common: ' + WXG[topG][1] + ' ' + WXG[topG][0].toLowerCase() + ' (' + X.cnt[topG] + ' days).' + (X.storm ? ' You finished ' + X.storm + ' in a thunderstorm.' : '') + '</div>', { dur: 6500 });
  }
  if (R.wxVs) {
    add('<div class="rc-kicker">Weather vs you</div><div class="rc-title">How the weather went with your days</div><div class="rc-list">' + R.wxVs.slice(0, 4).map(o => lrow(WXG[o.id][1], WXG[o.id][0], o.n + ' days' + (o.mo != null ? ' · mood ' + fmt1(o.mo) : ''), pct(o.sc) + '%')).join('') + '</div>' +
      '<div class="rc-sub">You scored best on ' + WXG[R.wxVs[0].id][0].toLowerCase() + ' days. A pattern, not proof.</div>', { dur: 6500 });
  }

  // by the numbers, then the real-world tally and clean days
  add('<div class="rc-kicker">By the numbers</div><div class="rc-title">Every answer, tallied</div><div class="rc-tiles">' + tile(T.wins, 'wins') + tile(T.miss, 'misses') + tile(T.yes, 'Yes answers') + tile(T.no, 'No answers') + '</div>' +
    '<div class="rc-sub">A win is the answer you were going for: Yes for habits to build, No for ones to avoid.' + (T.skip ? ' ' + T.skip.toLocaleString() + ' skipped.' : '') + (T.blank ? ' ' + T.blank.toLocaleString() + ' left blank.' : '') + '</div>');
  if (R.tallyItems.length >= 3) {
    const miles = R.tallyItems.some(o => o.label.startsWith('steps')) ? R.stepWins * 5 : 0;
    add('<div class="rc-kicker">The tally</div><div class="rc-title">What you actually did</div><div class="rc-tiles">' + R.tallyItems.map(o => o.text ? tileT(o.text, o.label) : tile(o.n, o.label)).join('') + '</div>' +
      '<div class="rc-sub">Counting every day you said Yes.' + (miles >= 5 ? ' Those steps add up to roughly ' + miles.toLocaleString() + ' miles on foot (at about 2,000 steps a mile).' : '') + '</div>', { dur: 7000 });
  }
  if (R.clean.length >= 2) {
    const tot = R.clean.reduce((s, o) => s + o.w, 0), den = R.clean.reduce((s, o) => s + o.a, 0);
    add('<div class="rc-kicker">Clean slate</div><div class="rc-title">Habits you avoided</div><div class="rc-list">' +
      R.clean.slice(0, 4).map((o, i) => lrow('✓', habitBase(o.q), 'clean on ' + o.w + ' of ' + o.a + ' answered days', pct(o.rate) + '%')).join('') + '</div>' +
      '<div class="rc-sub">Overall, you stayed clean on ' + tot + ' of ' + den + ' answers (' + pct(tot / Math.max(1, den)) + '%).</div>', { dur: 6500 });
  }

  // the period in color
  if (R.data.length >= 2) {
    let body;
    if (v === 'year') {
      const y = parseKey(R.r.start).getFullYear(); let cells = '';
      // grid flows by column, so emit month-major order
      for (let m = 0; m < 12; m++) for (let d = 1; d <= 31; d++) {
        if (d > new Date(y, m + 1, 0).getDate()) { cells += '<i class="e"></i>'; continue; }
        const key = y + '-' + pad(m + 1) + '-' + pad(d), inf = R.infos[key];
        cells += '<i style="--o:' + (inf && inf.any ? (0.22 + 0.78 * inf.score).toFixed(2) : 0.1) + ';--d:' + m + '"></i>';
      }
      body = '<div class="rc-heat">' + cells + '</div><div class="rc-hl">' + MONTHS.map(m => '<span>' + m.charAt(0) + '</span>').join('') + '</div><div class="rc-sub">Brighter days were better days.</div>';
    } else {
      const lead = v === 'month' ? (parseKey(R.r.start).getDay() - state.settings.weekStart + 7) % 7 : 0, cols = v === 'month' ? 7 : 5;
      body = '<div class="rc-cal">' + '<div class="t e0"></div>'.repeat(lead) + R.keys.map((d, i) => {
        const inf = R.infos[d], dd = parseKey(d);
        return '<div class="t' + (inf.any ? '' : ' e') + '" style="--d:' + i + '"><small>' + (v === 'week' ? WEEKDAYS[dd.getDay()].slice(0, 3) + ' ' : '') + dd.getDate() + '</small>' + (inf.any ? mosaic(d, cols) : '') + '</div>';
      }).join('') + '</div><div class="rc-sub">Each square is a habit. Colored means you won it.</div>';
    }
    S.push({ dur: 6500, bg: rcBg(bgi++), html: '<div class="rc-kicker">At a glance</div><div class="rc-title">Your ' + word + ' in color</div>' + body });
  }

  // week: a verdict for every day
  if (v === 'week' && R.data.length >= 3) {
    add('<div class="rc-kicker">Day by day</div><div class="rc-title">The daily verdicts</div><div class="rc-list">' +
      R.data.map(d => { const vd = verdictOf(R.infos[d].score); return lrow(vd[0], WEEKDAYS[parseKey(d).getDay()], vd[1] + ' · ' + fmtDate(d), pct(R.infos[d].score) + '%'); }).join('') + '</div>', { dur: 7000 });
  }

  // top habit
  if (R.rates.length) {
    const t = R.rates[0], rest = R.rates.slice(1, 3);
    S.push({ dur: 6500, bg: 'linear-gradient(165deg,' + shade(t.q.color, .38) + ',' + shade(t.q.color, .72) + ')', html:
      '<div class="rc-kicker">Your top habit</div><div class="rc-habit" style="--c:' + t.q.color + '">' + esc(habitName(t.q)) + '</div><div class="rc-big sm">' + cnt(pct(t.rate), '%') + '</div><div class="rc-sub">of the days you answered</div>' +
      (rest.length ? '<div class="rc-list">' + rest.map((o, i) => '<div class="rc-row"><span class="rk">' + (i + 2) + '</span><span class="nm">' + esc(habitName(o.q)) + '</span><b>' + pct(o.rate) + '%</b></div>').join('') + '</div>' : '') });
  }

  // most-won habits by count
  if (R.winCounts.length >= 3) {
    add('<div class="rc-kicker">By the counts</div><div class="rc-title">Your most-won habits</div><div class="rc-list">' +
      R.winCounts.map((o, i) => lrow(String(i + 1), habitName(o.q), 'won on ' + o.w + ' of ' + o.a + ' days answered', o.w + '×')).join('') + '</div><div class="rc-sub">The habits you won on the most days.</div>', { dur: 6500 });
  }

  // dynamic duo & odd couple
  if (R.pairs) {
    const P = R.pairs, card = (small, o, line) => '<div class="rc-card"><small>' + small + '</small><b>' + esc(habitBase(o.A)) + ' + ' + esc(habitBase(o.B)) + '</b><span>' + line + '</span></div>';
    add('<div class="rc-kicker">Habit chemistry</div><div class="rc-title">Who goes with who</div>' + card('👯 Dynamic duo', P.duo, 'both won on ' + P.duo.both + ' of ' + P.duo.n + ' days they were both answered') +
      (P.odd ? card('🥊 Odd couple', P.odd, 'both won on only ' + P.odd.both + ' of ' + P.odd.n + ' days') : '') + '<div class="rc-sub">Wins that tend to land on the same days, and wins that rarely do.</div>', { dur: 7000 });
  }

  // categories, how they moved, who you are, and the report card
  if (R.cats.length >= 2) {
    const best = R.cats[0], worst = R.cats[R.cats.length - 1];
    add('<div class="rc-kicker">By area of life</div><div class="rc-title">Where you shine</div><div class="rc-cats">' + R.cats.map(o => '<div class="rc-cat"><span class="em">' + o.c.emoji + '</span><span class="nm">' + esc(o.c.name) + '</span><b>' + pct(o.rate) + '%</b><span class="trk"><i style="--w:' + pct(o.rate) + '%"></i></span></div>').join('') + '</div>' +
      '<div class="rc-sub">Strongest: <b>' + esc(best.c.name) + '</b> · Room to grow: <b>' + esc(worst.c.name) + '</b></div>', { dur: 7000 });
  }
  if (R.catDelta.length >= 3) {
    add('<div class="rc-kicker">Areas, vs ' + esc(R.prev.label) + '</div><div class="rc-title">Which areas moved</div><div class="rc-list">' +
      R.catDelta.map(o => lrow(arrowOf(o.d), o.c.emoji + ' ' + o.c.name, 'was ' + pct(o.from) + '% · ' + (o.d >= 0 ? '+' : '−') + Math.abs(Math.round(o.d * 100)) + ' pts', pct(o.to) + '%', o.d > 0.005 ? 'up2' : o.d < -0.005 ? 'dn2' : '')).join('') + '</div>', { dur: 7000 });
  }
  if (R.ident) {
    const A = R.ident[0], B = R.ident[1];
    add('<div class="rc-kicker">Your habit identity</div><div class="rc-hero sm">' + esc(A.idn[0]) + '</div><div class="rc-sub">' + A.c.emoji + ' ' + esc(A.c.name) + ' led the way, with ' + pct(A.rate) + '% of those habits won.</div><div class="rc-chip">Runner-up: ' + esc(B.idn[0]) + ' · ' + pct(B.rate) + '%</div>');
  }
  if (R.report) {
    add('<div class="rc-kicker">Report card</div><div class="rc-big sm">' + esc(R.report.overall) + '</div><div class="rc-title">Your overall grade</div><div class="rc-list">' +
      R.report.rows.slice(0, 5).map((o, i) => lrow(String(i + 1), o.c.emoji + ' ' + o.c.name, pct(o.rate) + '% won', o.g)).join('') + '</div><div class="rc-sub">Graded on a friendly curve: 85% and up is an A.</div>', { dur: 7000 });
  }

  // flawless
  if (R.flawless.length) {
    add('<div class="rc-kicker">Flawless</div><div class="rc-title">' + R.flawless.length + ' habit' + (R.flawless.length === 1 ? '' : 's') + ' you never missed</div><div class="rc-pills">' +
      R.flawless.slice(0, 8).map(o => '<div class="rc-pill" style="--c:' + o.q.color + '"><i></i>' + esc(habitBase(o.q)) + '</div>').join('') + '</div>' +
      (R.flawless.length > 8 ? '<div class="rc-sub">+' + (R.flawless.length - 8) + ' more</div>' : '') + '<div class="rc-sub">Won every single time you answered it.</div>');
  }

  // overall streak, then the habit streak leaderboard, streaks you carried out, hot hand
  if (R.run >= 2) {
    add('<div class="rc-kicker">On a roll</div><div class="rc-big">' + cnt(R.run) + '</div><div class="rc-title">days in a row</div><div class="rc-sub">' + fmtDate(R.runStart) + ' → ' + fmtDate(R.runEnd) + ', every question answered</div>' +
      (R.topRuns.length === 1 ? '<div class="rc-card"><small>Longest habit streak</small><b style="--c:' + R.topRuns[0].q.color + '"><i></i>' + esc(habitName(R.topRuns[0].q)) + '</b><span>' + R.topRuns[0].n + ' days in a row</span></div>' : ''));
  } else if (R.topRuns.length === 1) {
    add('<div class="rc-kicker">On a roll</div><div class="rc-title">Streak machine</div><div class="rc-card"><small>Longest habit streak</small><b style="--c:' + R.topRuns[0].q.color + '"><i></i>' + esc(habitName(R.topRuns[0].q)) + '</b><span>' + R.topRuns[0].n + ' days in a row</span></div>');
  }
  if (R.topRuns.length >= 2) {
    add('<div class="rc-kicker">Streak leaderboard</div><div class="rc-title">Your longest habit runs</div><div class="rc-list">' + R.topRuns.map((o, i) => '<div class="rc-row"><span class="rk">' + (i + 1) + '</span><span class="nm">' + esc(habitName(o.q)) + '<small>' + fmtDate(o.start) + ' → ' + fmtDate(o.end) + '</small></span><b>' + o.n + 'd</b></div>').join('') + '</div>');
  }
  if (R.endStreaks.length >= 1) {
    add('<div class="rc-kicker">Still alive</div><div class="rc-title">Streaks you carried out of ' + (v === 'year' ? 'the year' : 'the ' + word) + '</div><div class="rc-list">' +
      R.endStreaks.map((o, i) => lrow(String(i + 1), habitName(o.q), 'still going on ' + fmtDate(R.r.end > todayKey() ? todayKey() : R.r.end), o.n + 'd')).join('') + '</div><div class="rc-sub">Keep them going into the next ' + word + '.</div>', { dur: 6500 });
  }
  if (R.hotCold) {
    const H = R.hotCold.hot, Cd = R.hotCold.cold, rows = [lrow('🔥', 'Hot hand', fmtDate(H.start) + (H.n > 1 ? ' → ' + fmtDate(H.end) : '') + ' · at or above your average', H.n + 'd')];
    if (Cd.n >= 2) rows.push(lrow('🧊', 'Cold spell', fmtDate(Cd.start) + (Cd.n > 1 ? ' → ' + fmtDate(Cd.end) : '') + ' · below your average', Cd.n + 'd'));
    add('<div class="rc-kicker">Hot hand</div><div class="rc-title">Your longest hot and cold runs</div><div class="rc-list">' + rows.join('') + '</div><div class="rc-sub">Days in a row at or above (or below) your ' + avgP + '% average.</div>');
  }

  // timing
  const dowHave = R.dow.filter(x => x != null).length, monHave = R.mon.filter(x => x != null).length;
  if (v === 'week' && R.data.length >= 2) {
    const bd = R.bestDay, d = parseKey(bd);
    add('<div class="rc-kicker">Your best day</div><div class="rc-hero sm">' + WEEKDAYS[d.getDay()] + '</div><div class="rc-sub">' + pct(R.infos[bd].score) + '% of your habits won, ' + fmtDate(bd) + '</div>' + rcBars(R.keys.map(d2 => R.infos[d2].any ? R.infos[d2].score : null), R.keys.map(d2 => WEEKDAYS[parseKey(d2).getDay()].charAt(0)), R.keys.indexOf(bd)));
  } else if (v === 'month' && dowHave >= 3) {
    const mx = Math.max(...R.dow.map(x => x == null ? -1 : x)), bi = R.dow.indexOf(mx), bd = R.bestDay;
    add('<div class="rc-kicker">Your power day</div><div class="rc-hero sm">' + WEEKDAYS[R.dowOrder[bi]] + 's</div><div class="rc-sub">averaged ' + pct(mx) + '% · best single day: ' + fmtDate(bd) + ' (' + pct(R.infos[bd].score) + '%)</div>' + rcBars(R.dow, R.dowOrder.map(d => WEEKDAYS[d].charAt(0)), bi));
  } else if (v === 'year' && monHave >= 3) {
    const mx = Math.max(...R.mon.map(x => x == null ? -1 : x)), bi = R.mon.indexOf(mx);
    add('<div class="rc-kicker">Your best month</div><div class="rc-hero sm">' + MONTHS[bi] + '</div><div class="rc-sub">You averaged ' + pct(mx) + '% that month</div>' + rcBars(R.mon, MONTHS.map(m => m.charAt(0)), bi) +
      (R.leap && R.leap.d >= .05 ? '<div class="rc-chip">Biggest leap: ' + MONTHS[R.leap.i - 1].slice(0, 3) + ' → ' + MONTHS[R.leap.i].slice(0, 3) + ' (+' + pct(R.leap.d) + ' pts)</div>' : ''));
  }
  if (R.monthSwing) {
    const M = R.monthSwing;
    add('<div class="rc-kicker">Month swing</div><div class="rc-title">Your highs and lows</div><div class="rc-fromto"><span>' + pct(M.lo.x) + '%</span><svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg><b>' + pct(M.hi.x) + '%</b></div><div class="rc-sub">A ' + Math.round((M.hi.x - M.lo.x) * 100) + '-point swing, from ' + MONTHS[M.lo.i] + ' (lowest) to ' + MONTHS[M.hi.i] + ' (highest).</div>');
  }
  if (R.seasons) {
    const SS = R.seasons, names = ['Win', 'Spr', 'Sum', 'Fall'];
    add('<div class="rc-kicker">Your best season</div><div class="rc-hero sm">' + SEASONS[SS.hi][1] + ' ' + SEASONS[SS.hi][0] + '</div><div class="rc-sub">averaged ' + pct(SS.vals[SS.hi]) + '% · lowest: ' + SEASONS[SS.lo][0] + ' (' + pct(SS.vals[SS.lo]) + '%)</div>' + rcBars(SS.vals, names, SS.hi));
  }
  // best week of the month / best quarter of the year
  if (R.chunks) {
    const C2 = R.chunks, kindW = C2.kind === 'week' ? 'week' : 'quarter';
    add('<div class="rc-kicker">Your best ' + kindW + '</div><div class="rc-hero sm">' + esc(C2.names[C2.hi]) + '</div><div class="rc-sub">averaged ' + pct(C2.vals[C2.hi]) + '% · lowest: ' + esc(C2.names[C2.lo]) + ' (' + pct(C2.vals[C2.lo]) + '%)</div>' + rcBars(C2.vals, C2.labels, C2.hi), { dur: 6500 });
  }
  // Monday vs Friday (month, year) or weekdays vs the weekend (week)
  if (R.mf) {
    const d = Math.round((R.mf.b - R.mf.a) * 100);
    add('<div class="rc-kicker">Monday vs Friday</div><div class="rc-title">The week’s two ends</div><div class="rc-fromto"><span>' + pct(R.mf.a) + '%</span><svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg><b>' + pct(R.mf.b) + '%</b></div><div class="rc-sub">' + (d > 0 ? 'Fridays beat Mondays by ' + ptsW(d) + '.' : d < 0 ? 'Mondays beat Fridays by ' + ptsW(Math.abs(d)) + '. Strong starter.' : 'Dead even.') + '</div>');
  } else if (R.wkVs) {
    const d = Math.round((R.wkVs.b - R.wkVs.a) * 100);
    add('<div class="rc-kicker">Weekdays vs weekend</div><div class="rc-title">Work week or days off?</div><div class="rc-fromto"><span>' + pct(R.wkVs.a) + '%</span><svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg><b>' + pct(R.wkVs.b) + '%</b></div><div class="rc-sub">' + (d > 0 ? 'The weekend ran ' + ptsW(d) + ' higher.' : d < 0 ? 'Weekdays ran ' + ptsW(Math.abs(d)) + ' higher.' : 'No difference at all.') + '</div>');
  }
  // when your perfect days land, and which weekdays you show up
  if (R.perfect >= 3) {
    const mxP = Math.max(...R.perfDow), bp = R.perfDow.indexOf(mxP);
    add('<div class="rc-kicker">Perfect days</div><div class="rc-hero sm">' + WEEKDAYS[R.dowOrder[bp]] + 's</div><div class="rc-sub">' + mxP + ' of your ' + R.perfect + ' perfect days landed on a ' + WEEKDAYS[R.dowOrder[bp]] + '.</div>' + rcBars(R.perfDow, R.dowOrder.map(d => WEEKDAYS[d].charAt(0)), bp));
  }
  if (v !== 'week') {
    const hv = R.showUp.filter(x => x != null);
    if (hv.length >= 5 && Math.max(...hv) - Math.min(...hv) >= .1) {
      const mxS = Math.max(...hv), mnS = Math.min(...hv), hiI = R.showUp.indexOf(mxS), loI = R.showUp.indexOf(mnS);
      add('<div class="rc-kicker">Check-in days</div><div class="rc-hero sm">' + WEEKDAYS[R.dowOrder[hiI]] + 's</div><div class="rc-sub">You checked in on ' + pct(mxS) + '% of ' + WEEKDAYS[R.dowOrder[hiI]] + 's, but only ' + pct(mnS) + '% of ' + WEEKDAYS[R.dowOrder[loI]] + 's.</div>' + rcBars(R.showUp, R.dowOrder.map(d => WEEKDAYS[d].charAt(0)), hiI));
    }
  }
  // morning, afternoon, evening
  if (R.parts) {
    const bpI = R.parts.reduce((b, p, i) => p.rate > R.parts[b].rate ? i : b, 0), wpI = R.parts.reduce((b, p, i) => p.rate < R.parts[b].rate ? i : b, 0);
    add('<div class="rc-kicker">Through the day</div><div class="rc-hero sm">' + R.parts[bpI].n + 's</div><div class="rc-sub">You won ' + pct(R.parts[bpI].rate) + '% of your ' + R.parts[bpI].n.toLowerCase() + ' habits, vs ' + pct(R.parts[wpI].rate) + '% in the ' + R.parts[wpI].n.toLowerCase() + '.</div>' + rcBars(R.parts.map(p => p.rate), R.parts.map(p => p.n), bpI) +
      '<div class="rc-sub">Your questions run in time-of-day order.</div>');
  }

  // best mood day / weekday / month
  const MB = R.mb;
  if (MB) {
    const nm = MB.names[MB.hi], ev = MB.ev[MB.hi];
    add('<div class="rc-kicker">Your best mood ' + (v === 'week' ? 'day' : v === 'month' ? 'weekday' : 'month') + '</div><div class="rc-hero sm">' + esc(nm) + '</div><div class="rc-sub">mood averaged ' + fmt1(MB.vals[MB.hi]) + (ev != null ? ' · energy ' + fmt1(ev) : '') + '</div>' + rcBars(MB.vals, MB.labels, MB.hi));
  }

  // best day vs toughest day, and the biggest one-day swings
  const ex = R.extreme;
  if (ex.all.length >= 3 && ex.best && ex.worst && ex.best.k !== ex.worst.k) {
    const card = (cls, label, d) => {
      const dd = parseKey(d.k), still = cls === 'lo' ? winsList(d.k, 3) : [], note = hasNote(d.k) ? state.days[d.k].note : '';
      return '<div class="rc-day ' + cls + '"><small>' + label + '</small><b>' + WEEKDAYS[dd.getDay()] + ', ' + fmtDate(d.k) + '</b><span>' + pct(d.inf.score) + '% · ' + d.inf.wins + ' of ' + d.inf.scorable + ' won</span>' +
        (still.length ? '<em>Still won: ' + still.map(esc).join(', ') + '</em>' : '') + (note ? '<em>“' + esc(note.length > 70 ? note.slice(0, 67) + '…' : note) + '”</em>' : '') + '</div>';
    };
    add('<div class="rc-kicker">Highs & lows</div>' + card('hi', '🌟 Best day', ex.best) + card('lo', '🧗 Toughest day', ex.worst) + '<div class="rc-sub">Every ' + word + ' has both. You showed up for each.</div>', { dur: 7000 });
  }
  if (R.swing) {
    const U = R.swing.up, D = R.swing.dn, line = o => pct(o.a) + '% → ' + pct(o.b) + '%';
    add('<div class="rc-kicker">Biggest swings</div><div class="rc-title">Day-to-day drama</div>' +
      '<div class="rc-card"><small>📈 Biggest jump</small><b>' + esc(rowDate(U.from)) + ' → ' + esc(rowDate(U.to)) + '</b><span>+' + Math.round(U.d * 100) + ' pts (' + line(U) + ')</span></div>' +
      '<div class="rc-card"><small>📉 Biggest drop</small><b>' + esc(rowDate(D.from)) + ' → ' + esc(rowDate(D.to)) + '</b><span>−' + Math.abs(Math.round(D.d * 100)) + ' pts (' + line(D) + ')</span></div>', { dur: 6500 });
  }

  // personal records
  {
    const recs = [];
    if (R.maxWinDay) { const d = parseKey(R.maxWinDay); recs.push(['🏅', 'Most habits won in a day', WEEKDAYS[d.getDay()].slice(0, 3) + ', ' + fmtDate(R.maxWinDay), String(R.infos[R.maxWinDay].wins)]); }
    if (R.bestDay && R.infos[R.bestDay].scorable >= 3) { const d = parseKey(R.bestDay); recs.push(['📈', 'Best day score', WEEKDAYS[d.getDay()].slice(0, 3) + ', ' + fmtDate(R.bestDay), pct(R.infos[R.bestDay].score) + '%']); }
    if (R.run >= 2) recs.push(['🔥', 'Longest check-in streak', fmtDate(R.runStart) + ' → ' + fmtDate(R.runEnd), R.run + 'd']);
    if (R.topRuns[0]) recs.push(['🧱', 'Longest habit streak', habitBase(R.topRuns[0].q), R.topRuns[0].n + 'd']);
    if (R.winCounts[0]) recs.push(['🏆', 'Most-won habit', habitBase(R.winCounts[0].q), R.winCounts[0].w + '×']);
    if (R.chunks) recs.push(['⭐', 'Best ' + (R.chunks.kind === 'week' ? 'week' : 'quarter'), R.chunks.names[R.chunks.hi], pct(R.chunks.vals[R.chunks.hi]) + '%']);
    if (recs.length >= 3) add('<div class="rc-kicker">Personal bests</div><div class="rc-title">Your records this ' + word + '</div><div class="rc-list">' + recs.slice(0, 5).map(r => lrow(r[0], r[1], r[2], r[3])).join('') + '</div>', { dur: 7000 });
  }

  if (v !== 'week') {
    // weekday personalities
    const nmin = v === 'month' ? 3 : 6;
    const wp = R.wd.map(o => {
      const ds = o.d.map((x, i) => ({ i, rate: x.a ? x.w / x.a : 0, a: x.a })).filter(x => x.a >= nmin); if (ds.length < 3) return null;
      const hi = ds.reduce((b, x) => x.rate > b.rate ? x : b), lo = ds.reduce((b, x) => x.rate < b.rate ? x : b);
      return { q: o.q, hi, lo, spread: hi.rate - lo.rate };
    }).filter(x => x && x.spread >= .3).sort((a, b) => b.spread - a.spread).slice(0, 3);
    if (wp.length) add('<div class="rc-kicker">Weekday personalities</div><div class="rc-title">Some habits have a favorite day</div>' + wp.map(o => '<div class="rc-wp"><b>' + esc(habitName(o.q)) + '</b><div><span class="u">▲ ' + WEEKDAYS[o.hi.i] + 's ' + pct(o.hi.rate) + '%</span><span class="d">▼ ' + WEEKDAYS[o.lo.i] + 's ' + pct(o.lo.rate) + '%</span></div></div>').join(''), { dur: 7000 });
    // weekend vs weekday habits
    const lean = weekendLean(R.wd, v === 'month' ? 3 : 8, v === 'month' ? 8 : 20);
    if (lean.we.length || lean.wk.length) {
      const col = (h4, list, sign) => '<div><h4>' + h4 + '</h4>' + (list.length ? list.map(o => '<p><span>' + esc(habitBase(o.q)) + '</span><b>+' + Math.round(Math.abs(o.d) * 100) + '</b></p>').join('') : '<p><span>None stand out</span></p>') + '</div>';
      add('<div class="rc-kicker">Weekend vs weekday</div><div class="rc-title">Two different schedules</div><div class="rc-two">' + col('🎉 Weekend habits', lean.we) + col('💼 Weekday habits', lean.wk) + '</div><div class="rc-sub">Points higher on those days than on the other days.</div>', { dur: 7000 });
    }
  }

  // keystone
  if (R.keystone.length) {
    const k0 = R.keystone[0], rest = R.keystone.slice(1, 3);
    add('<div class="rc-kicker">Keystone habit</div><div class="rc-habit" style="--c:' + k0.q.color + '">' + esc(habitName(k0.q)) + '</div><div class="rc-fromto"><span>' + pct(k0.without) + '%</span><svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg><b>' + pct(k0.with) + '%</b></div>' +
      '<div class="rc-sub">Your other habits win ' + pct(k0.with) + '% of the time on days you win this one, vs ' + pct(k0.without) + '% on days you miss it.</div>' +
      (rest.length ? '<div class="rc-list">' + rest.map(o => '<div class="rc-row"><span class="rk">+</span><span class="nm">' + esc(habitName(o.q)) + '</span><b>+' + pct(o.lift) + '</b></div>').join('') + '</div>' : ''), { dur: 7000 });
  }

  // what lifts your mood and energy
  if (R.mDrv.length || R.eDrv.length) {
    const col = (h4, list) => '<div><h4>' + h4 + '</h4>' + (list.length ? list.map(o => '<p><span>' + esc(habitName(o.q)) + '</span><b>+' + fmt1(o.d) + '</b></p>').join('') : '<p><span>None stand out</span></p>') + '</div>';
    add('<div class="rc-kicker">What lifts you</div><div class="rc-title">Habits that go with better days</div><div class="rc-two">' + col('😊 Lifts mood', R.mDrv) + col('⚡ Lifts energy', R.eDrv) + '</div><div class="rc-sub">Average rating on days you won the habit vs. days you didn’t. Patterns, not proof.</div>', { dur: 7500 });
  }

  // so close
  if (R.sole.oneAway >= 2 && R.sole.list.length) {
    const top = R.sole.list[0], more = R.sole.list.slice(1, 3);
    add('<div class="rc-kicker">So close</div><div class="rc-big">' + cnt(R.sole.oneAway) + '</div><div class="rc-title">days with just one miss</div><div class="rc-card"><small>Usual suspect</small><b style="--c:' + top.q.color + '"><i></i>' + esc(habitName(top.q)) + '</b><span>the only miss on ' + top.n + ' of them</span></div>' +
      (more.length ? '<div class="rc-sub">Also: ' + more.map(o => esc(habitBase(o.q)) + ' (' + o.n + ')').join(', ') + '</div>' : ''));
  }

  // bounce back
  if (R.bounce.ev >= 8) {
    const base = T.wins / Math.max(1, T.wins + T.miss), bp = pct(R.bounce.rate), top = R.bounce.list[0];
    add('<div class="rc-kicker">Bounce-back</div><div class="rc-big">' + cnt(bp, '%') + '</div><div class="rc-title">of misses were followed by a win the next day</div>' +
      '<div class="rc-sub">' + (R.bounce.rate >= base ? 'That’s above your usual ' + pct(base) + '% win rate. You recover fast.' : 'Your usual win rate is ' + pct(base) + '%, so misses can stick. Catch them early.') + '</div>' +
      (top && top.rate >= .5 ? '<div class="rc-card"><small>Best at bouncing back</small><b style="--c:' + top.q.color + '"><i></i>' + esc(habitName(top.q)) + '</b><span>' + pct(top.rate) + '% of the time</span></div>' : ''));
  }

  // longest break
  if (v !== 'week' && R.gap && R.gap.n >= 2) {
    add('<div class="rc-kicker">Comeback</div><div class="rc-big">' + cnt(R.gap.n) + '</div><div class="rc-title">days was your longest break</div><div class="rc-sub">' + fmtDate(R.gap.start) + (R.gap.n > 1 ? ' – ' + fmtDate(R.gap.end) : '') + '. And then you came right back. That’s the whole game.</div>');
  }

  // check-in ritual
  if (R.times.hrs.length >= 3) {
    const blocks = Array(8).fill(0); R.times.hrs.forEach(h => blocks[Math.min(7, Math.floor(h / 3))]++);
    const mx = Math.max(...blocks), bi = blocks.indexOf(mx);
    add('<div class="rc-kicker">Check-in ritual</div><div class="rc-hero sm">' + fmtHour(mean(R.times.hrs)) + '</div><div class="rc-title">is your usual finish time</div>' + rcBars(blocks.map(c => c / mx), ['12a', '3a', '6a', '9a', '12p', '3p', '6p', '9p'], bi) +
      '<div class="rc-sub">' + R.times.same + ' of ' + R.times.total + ' check-ins were finished the same day</div>');
  }

  // habit movers vs the last period, then first half vs second half
  if (R.vsUp.length || R.vsDown.length) {
    const col = (h4, list, sign) => '<div><h4>' + h4 + '</h4>' + (list.length ? list.map(o => '<p><span>' + esc(habitName(o.q)) + '</span><b>' + sign + Math.abs(Math.round(o.d * 100)) + '</b></p>').join('') : '<p><span>None stand out</span></p>') + '</div>';
    add('<div class="rc-kicker">Habits, vs ' + esc(R.prev.label) + '</div><div class="rc-title">Who rose, who dipped</div><div class="rc-two">' + col('▲ Rose', R.vsUp, '+') + col('▼ Dipped', R.vsDown, '−') + '</div><div class="rc-sub">Change in win rate, in percentage points.</div>', { dur: 7000 });
  }
  if (up || dn) {
    add('<div class="rc-kicker">' + (up ? 'Glow-up' : 'Cooling off') + '</div>' +
      (up ? '<div class="rc-title">Most improved</div><div class="rc-habit" style="--c:' + up.q.color + '">' + esc(habitName(up.q)) + '</div><div class="rc-fromto"><span>' + pct(up.from) + '%</span><svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg><b>' + pct(up.to) + '%</b></div><div class="rc-sub">first half → second half of the ' + word + '</div>' : '') +
      (dn ? '<div class="rc-card"><small>' + (up ? 'Cooling off' : 'Worth a look') + '</small><b style="--c:' + dn.q.color + '"><i></i>' + esc(habitName(dn.q)) + '</b><span>' + pct(dn.from) + '% → ' + pct(dn.to) + '% over the ' + word + '</span></div>' : ''), { dur: 6500 });
  }

  // room to grow
  if (R.rates.length >= 4) {
    const low = R.rates.slice(-3).reverse().filter(o => o.rate < R.rates[0].rate);
    if (low.length) {
      const w = low[0], rest = low.slice(1);
      add('<div class="rc-kicker">Room to grow</div><div class="rc-habit" style="--c:' + w.q.color + '">' + esc(habitName(w.q)) + '</div><div class="rc-big sm">' + cnt(pct(w.rate), '%') + '</div>' +
        '<div class="rc-sub">That’s your best shot at leveling up next ' + word + '.' + (R.zero.length ? ' ' + R.zero.length + ' habit' + (R.zero.length === 1 ? ' is' : 's are') + ' still waiting for a first win.' : '') + '</div>' +
        (rest.length ? '<div class="rc-list">' + rest.map(o => '<div class="rc-row"><span class="rk">•</span><span class="nm">' + esc(habitName(o.q)) + '</span><b>' + pct(o.rate) + '%</b></div>').join('') + '</div>' : ''));
    }
  }

  // slip-ups, what you skipped, and the habits you ghosted
  if (R.missCounts.length >= 2) {
    add('<div class="rc-kicker">Slip-ups</div><div class="rc-title">Where you slipped most</div><div class="rc-list">' +
      R.missCounts.map((o, i) => lrow(String(i + 1), habitName(o.q), 'out of ' + o.a + ' answers', o.m + '×')).join('') + '</div><div class="rc-sub">A miss is the answer you weren’t going for. For “avoid” habits, that means you did it.</div>', { dur: 6500 });
  }
  if (T.skip >= 3 && R.skipTop.length) {
    const t0 = R.skipTop[0];
    add('<div class="rc-kicker">Skipped</div><div class="rc-big">' + cnt(T.skip) + '</div><div class="rc-title">questions marked Skip</div><div class="rc-card"><small>Skipped most</small><b style="--c:' + t0.q.color + '"><i></i>' + esc(habitName(t0.q)) + '</b><span>' + t0.n + ' time' + (t0.n === 1 ? '' : 's') + '</span></div>' +
      '<div class="rc-sub">Skips don’t count for or against your score or streaks.</div>');
  }
  if (R.ghost.length >= 2) {
    add('<div class="rc-kicker">Ghosted</div><div class="rc-title">Questions you left on read</div><div class="rc-list">' +
      R.ghost.map((o, i) => lrow('👻', habitBase(o.q), 'blank on ' + o.bl + ' of ' + o.dys + ' check-in days', o.bl + '×')).join('') + '</div><div class="rc-sub">Left unanswered on days you did check in.</div>', { dur: 6500 });
  }

  // trophies
  if (R.trophies.length) add('<div class="rc-kicker">Trophies</div><div class="rc-title">' + R.trophies.length + ' milestone' + (R.trophies.length === 1 ? '' : 's') + ' earned</div><div class="rc-badges">' + R.trophies.slice(0, 6).map(id => { const d = msDef(id); return '<div><div class="rb">' + badgeSVG(d) + '</div><span>' + esc(d.title) + '</span></div>'; }).join('') + '</div>' + (R.trophies.length > 6 ? '<div class="rc-sub">+' + (R.trophies.length - 6) + ' more in your trophy case</div>' : ''));

  // notes
  if (R.notes.length) S.push({ dur: 9000, bg: rcBg(bgi++), html: '<div class="rc-kicker">Notes to self</div><div class="rc-title">Moments you wrote down</div><div class="rc-notes">' + R.notes.map(d => '<div class="rc-note"><small>' + WEEKDAYS[parseKey(d).getDay()].slice(0, 3) + ', ' + fmtDate(d) + ' · ' + pct(R.infos[d].score) + '%</small>' + esc(state.days[d].note.length > 160 ? state.days[d].note.slice(0, 157) + '…' : state.days[d].note) + '</div>').join('') + '</div>' + (R.noteCount > 3 ? '<div class="rc-sub">You wrote ' + R.noteCount + ' notes this ' + word + '</div>' : '') });
  if (R.writing) {
    const W = R.writing, ld = parseKey(W.longest.k);
    add('<div class="rc-kicker">Writing</div><div class="rc-title">Your notes, by the numbers</div><div class="rc-tiles">' + tile(W.notes, 'notes written') + tile(W.words, 'words written') +
      tileT(pct(W.notes / Math.max(1, R.keys.length)) + '%', 'of days had a note') + tileT(String(Math.round(W.words / W.notes)), 'words per note') + '</div>' +
      '<div class="rc-sub">Longest: ' + W.longest.w + ' words on ' + WEEKDAYS[ld.getDay()].slice(0, 3) + ', ' + fmtDate(W.longest.k) + '.</div>');
  }
  const ns = R.noteS, haveSplit = ns.withAvg != null && ns.withoutAvg != null && ns.nWith >= 2 && ns.nWithout >= 2;
  if (ns.count >= 3 && (haveSplit || ns.top.length >= 3)) {
    add('<div class="rc-kicker">Your words</div><div class="rc-title">What your notes say</div>' +
      (haveSplit ? '<div class="rc-tiles"><div><b>' + cnt(pct(ns.withAvg), '%') + '</b><small>avg score on days with a note</small></div><div><b>' + cnt(pct(ns.withoutAvg), '%') + '</b><small>on days without</small></div></div>' : '') +
      (ns.top.length >= 3 ? '<div class="rc-pills">' + ns.top.slice(0, 6).map(x => '<div class="rc-pill">' + esc(x.w) + ' <b>' + x.n + '×</b></div>').join('') + '</div><div class="rc-sub">Words you keep coming back to</div>' : ''));
  }
  if (R.bestWords) {
    add('<div class="rc-kicker">Best-day words</div><div class="rc-title">Words that show up on your best days</div><div class="rc-pills">' + R.bestWords.map(x => '<div class="rc-pill">' + esc(x.w) + ' <b>' + x.n + '×</b></div>').join('') + '</div>' +
      '<div class="rc-sub">Words that appear in your notes more on better-scoring days than on tougher ones.</div>', { dur: 6500 });
  }

  // looking ahead: the next trophy, and a mission for next time
  if (R.nextTrophy) {
    const NT = R.nextTrophy, left = NT.n - NT.cur;
    add('<div class="rc-kicker">Next up</div><div class="rc-big">' + cnt(left) + '</div><div class="rc-title">more day' + (left === 1 ? '' : 's') + ' to earn “' + esc(NT.title) + '”</div><div class="rc-bar"><i style="--w:' + Math.min(100, Math.round(NT.cur / NT.n * 100)) + '%"></i></div>' +
      '<div class="rc-sub">' + (NT.cur ? 'Your check-in streak is at ' + NT.cur + ' day' + (NT.cur === 1 ? '' : 's') + ' right now.' : 'Finish a full check-in to start a new streak.') + '</div>');
  }
  {
    const tgt = Math.min(95, avgP + 5), rows = [lrow('1', 'Win-rate goal', 'this ' + word + ': ' + avgP + '%', tgt + '%')], sp = R.rates.length >= 4 ? R.rates[R.rates.length - 1] : null;
    if (sp && sp.rate < R.rates[0].rate) rows.push(lrow(String(rows.length + 1), 'Spotlight: ' + habitBase(sp.q), 'now ' + pct(sp.rate) + '%', Math.min(100, pct(sp.rate) + 15) + '%'));
    rows.push(lrow(String(rows.length + 1), 'Full check-ins', 'this ' + word + ': ' + R.done.length, (R.done.length + 1) + '+'));
    if (R.endStreaks[0]) rows.push(lrow(String(rows.length + 1), 'Keep alive: ' + habitBase(R.endStreaks[0].q), 'streak so far', R.endStreaks[0].n + 'd+'));
    add('<div class="rc-kicker">Looking ahead</div><div class="rc-title">Your next mission</div><div class="rc-list">' + rows.join('') + '</div><div class="rc-sub">Small steps beat big promises.</div>', { dur: 7000 });
  }

  // awards
  const aw = [];
  if (R.rates[0]) aw.push(['🏆', 'MVP habit', habitName(R.rates[0].q)]);
  if (up) aw.push(['🚀', 'Rising star', habitName(up.q)]);
  else if (R.vsUp[0]) aw.push(['🚀', 'Rising star', habitName(R.vsUp[0].q)]);
  if (R.topRuns[0]) aw.push(['🧱', 'Iron habit', habitName(R.topRuns[0].q) + ' · ' + R.topRuns[0].n + ' days']);
  if (R.keystone[0]) aw.push(['🔑', 'Keystone', habitName(R.keystone[0].q)]);
  if (R.pairs) aw.push(['👯', 'Dynamic duo', habitBase(R.pairs.duo.A) + ' + ' + habitBase(R.pairs.duo.B)]);
  if (R.mDrv[0]) aw.push(['😊', 'Mood booster', habitName(R.mDrv[0].q)]);
  if (RS.m.n >= 3 && RS.m.avg >= 4) aw.push(['🌤️', 'Sunny side', 'Mood averaged ' + fmt1(RS.m.avg)]);
  if (R.bounce.list[0] && R.bounce.list[0].rate >= .6) aw.push(['🔁', 'Comeback kid', habitName(R.bounce.list[0].q)]);
  if (R.times.hrs.length >= 3) { const a = mean(R.times.hrs); aw.push(a < 12 ? ['🐦', 'Early bird', 'Usually done by ' + fmtHour(a)] : a >= 21 ? ['🦉', 'Night owl', 'Usually done by ' + fmtHour(a)] : ['⏰', 'Steady timer', 'Usually done by ' + fmtHour(a)]); }
  if (aw.length >= 3) add('<div class="rc-kicker">And the awards go to…</div><div class="rc-awards">' + aw.slice(0, 5).map(a => '<div class="rc-aw"><span class="em">' + a[0] + '</span><div><small>' + a[1] + '</small><b>' + esc(a[2]) + '</b></div></div>').join('') + '</div>', { dur: 7500 });

  // persona, the movie version, and one sentence
  const P = personaOf(R);
  add('<div class="rc-kicker">Your ' + word + ' vibe</div><div class="rc-hero sm">' + esc(P[0]) + '</div><div class="rc-sub wide">' + esc(P[1]) + '</div>');
  const MV = MOVIES[P[0]];
  if (MV) add('<div class="rc-kicker">Your ' + word + ', the movie</div><div class="rc-hero sm">' + esc(MV[0]) + '</div><div class="rc-sub wide">' + esc(MV[1]) + '</div><div class="rc-chip">★ ' + (R.avg * 5).toFixed(1) + ' / 5 from the critics</div><div class="rc-sub">Critic score = your habit win rate, out of five stars.</div>');
  {
    const top1 = R.rates[0], intro = v === 'week' ? 'the week of ' + fmtDate(R.r.start) : title;
    let sentence = 'In ' + intro + ', you checked in on ' + R.data.length + ' of ' + R.keys.length + ' days and won ' + avgP + '% of your habits';
    if (top1) sentence += ', led by “' + habitBase(top1.q) + '”'; sentence += '.';
    if (RS.m.n >= 3) sentence += ' Your mood averaged ' + fmt1(RS.m.avg) + '.';
    if (R.run >= 2) sentence += ' Your longest check-in streak ran ' + R.run + ' days.';
    add('<div class="rc-kicker">The short version</div><div class="rc-title">In one sentence</div><div class="rc-sub wide">' + esc(sentence) + '</div>');
  }

  // summary
  const top = R.rates[0];
  S.push({ dur: Infinity, last: true, bg: 'linear-gradient(165deg,var(--h1),var(--h2))', html:
    '<div class="rc-kicker">That’s a wrap</div><div class="rc-title">' + esc(title) + '</div><div class="rc-sum"><div><b>' + R.done.length + '</b><span>check-ins</span></div><div><b>' + avgP + '%</b><span>win rate</span></div><div><b>' + R.run + '</b><span>best streak</span></div><div><b>' + R.perfect + '</b><span>perfect days</span></div></div>' +
    (top ? '<div class="rc-card"><small>Top habit</small><b style="--c:' + top.q.color + '"><i></i>' + esc(habitName(top.q)) + '</b></div>' : '') +
    '<div class="rc-btns"><button type="button" class="rc-btn p" data-act="rcClose">Done</button><button type="button" class="rc-btn" data-act="rcReplay">Replay</button></div>' });
  return S;
}

/* ============================================================
   SAVE PICTURES TO PHOTOS
   Draws the picture on a canvas, then hands it to the iPhone share
   sheet ("Save Image" puts it in Photos). Falls back to a download.
   Used for the week / month / year mosaic AND for single recap slides.
   ============================================================ */
const xp = { url: null, file: null, name: '', title: 'Done' };
const XP_FONT = 'ui-rounded, "SF Pro Rounded", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, system-ui, sans-serif';

function showPhotoSheet(blob, name, heading, sub, tall) {
  if (xp.url) URL.revokeObjectURL(xp.url);
  xp.url = URL.createObjectURL(blob); xp.name = name; xp.title = heading;
  try { xp.file = new File([blob], name, { type: blob.type || 'image/png' }); } catch (e) { xp.file = null; }
  openSheet('<h2>' + esc(heading) + '</h2><p class="sub">' + sub + '</p>' +
    '<div class="xp-prev' + (tall ? ' tall' : '') + '"><img id="xpImg" alt="' + esc(heading) + '" src="' + xp.url + '"></div>' +
    '<div class="btns"><button type="button" class="btn primary" data-act="xpSave">' + icoDown + 'Save to Photos</button><button type="button" class="btn" data-act="closeSheet">Done</button></div>' +
    '<div class="meta">Tip: you can also press and hold the picture, then tap Add to Photos.</div>');
  Sound.play('add');
}
async function savePhoto() {
  try {
    if (xp.file && navigator.canShare && navigator.canShare({ files: [xp.file] })) { await navigator.share({ files: [xp.file], title: xp.title }); return; }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  try {
    const a = document.createElement('a'); a.href = xp.url; a.download = xp.name; document.body.appendChild(a); a.click(); setTimeout(() => a.remove(), 1500); toast('Picture downloaded');
  } catch (e) { toast('Press and hold the picture to save it'); }
}

function themeColors() {
  const cs = getComputedStyle(document.documentElement), g = n => cs.getPropertyValue(n).trim();
  return { bg: g('--bg'), surface: g('--surface'), surface2: g('--surface2'), text: g('--text'), muted: g('--muted'), accent: g('--accent'), accentInk: g('--accent-ink'), h1: g('--h1'), h2: g('--h2'), loss: g('--loss'), track: g('--track') };
}
function xpRound(g, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
function xpText(g, s, x, y, size, weight, color, align) {
  g.font = weight + ' ' + size + 'px ' + XP_FONT; g.fillStyle = color; g.textAlign = align || 'left'; g.textBaseline = 'alphabetic'; g.fillText(s, x, y);
}
function xpCell(g, th, inf, q, x, y, s) {
  const v = inf && inf.a ? inf.a[q.id] : undefined;
  if (v === 2) { g.strokeStyle = th.loss; g.lineWidth = 3; xpRound(g, x + 1.5, y + 1.5, s - 3, s - 3, s * .24); g.stroke(); return; }   // skipped: hollow
  let c = th.track, a = 1;
  if (v === 1 || v === 0) { if (v === q.good) c = q.color; else { c = th.loss; a = .85; } }
  g.globalAlpha = a; g.fillStyle = c; xpRound(g, x, y, s, s, s * .24); g.fill(); g.globalAlpha = 1;
}

function planWeek(iw, th, r, today, keys) {
  const act = state.questions.filter(isActive), ns = keys.map(k => (k > today ? act : dayQs(k)).length), nMax = Math.max(1, ...ns);
  const rowsN = 3, cols = Math.ceil(nMax / rowsN), labW = 150, pctW = 130, gap = 5, aw = iw - labW - pctW - 20;
  const cell = Math.min(46, Math.floor((aw - (cols - 1) * gap) / cols)), mh = rowsN * cell + (rowsN - 1) * gap, rowH = mh + 40;
  return { h: keys.length * rowH - 20, draw(g, ox, oy) {
    keys.forEach((k, i) => {
      const y0 = oy + i * rowH, d = parseKey(k), fut = k > today, inf = fut ? null : dayInfo(k), qs = fut ? act : dayQs(k);
      if (k === today) { g.fillStyle = th.surface2; xpRound(g, ox - 22, y0 - 14, iw + 44, mh + 28, 26); g.fill(); }
      xpText(g, WEEKDAYS[d.getDay()].slice(0, 3).toUpperCase(), ox + labW / 2 - 6, y0 + 32, 25, 800, th.muted, 'center');
      xpText(g, String(d.getDate()), ox + labW / 2 - 6, y0 + 82, 48, 800, th.text, 'center');
      const x0 = ox + labW + 10;
      qs.forEach((q, j) => {
        const rr = Math.floor(j / cols), cc = j % cols;
        if (fut) { g.globalAlpha = .55; g.fillStyle = th.track; xpRound(g, x0 + cc * (cell + gap), y0 + rr * (cell + gap), cell, cell, cell * .24); g.fill(); g.globalAlpha = 1; }
        else xpCell(g, th, inf, q, x0 + cc * (cell + gap), y0 + rr * (cell + gap), cell);
      });
      const label = inf && inf.any ? pct(inf.score) + '%' : '—';
      xpText(g, label, ox + iw, y0 + mh / 2 + 12, 36, 800, inf && inf.complete ? th.accent : th.muted, 'right');
    });
  } };
}
function planMonth(iw, th, r, today, keys) {
  const ws = state.settings.weekStart, act = state.questions.filter(isActive), first = parseKey(r.start), lead = (first.getDay() - ws + 7) % 7, rowsN = Math.ceil((lead + keys.length) / 7);
  const gap = 10, tw = Math.floor((iw - 6 * gap) / 7), n = Math.max(1, act.length), cols = Math.ceil(Math.sqrt(n)), mrows = Math.ceil(n / cols), pad = 8, cg = 2;
  const cell = Math.floor((tw - 2 * pad - (cols - 1) * cg) / cols), tileH = 40 + mrows * cell + (mrows - 1) * cg + pad, headH = 50, sx = Math.floor((iw - (7 * tw + 6 * gap)) / 2);
  return { h: headH + rowsN * (tileH + gap) - gap, draw(g, ox, oy) {
    for (let i = 0; i < 7; i++) xpText(g, WEEKDAYS[(i + ws) % 7].charAt(0), ox + sx + i * (tw + gap) + tw / 2, oy + 30, 26, 800, th.muted, 'center');
    keys.forEach((k, i) => {
      const idx = lead + i, col = idx % 7, row = Math.floor(idx / 7), tx = ox + sx + col * (tw + gap), ty = oy + headH + row * (tileH + gap), fut = k > today, inf = fut ? null : dayInfo(k);
      g.globalAlpha = fut ? .4 : 1; g.fillStyle = th.surface2; xpRound(g, tx, ty, tw, tileH, 18); g.fill(); g.globalAlpha = 1;
      if (inf && inf.complete) { g.strokeStyle = th.accent; g.globalAlpha = .75; g.lineWidth = 3; xpRound(g, tx + 1.5, ty + 1.5, tw - 3, tileH - 3, 17); g.stroke(); g.globalAlpha = 1; }
      xpText(g, String(parseKey(k).getDate()), tx + pad + 4, ty + 29, 24, 800, k === today ? th.accent : th.muted, 'left');
      if (inf && inf.any) dayQs(k).forEach((q, j) => xpCell(g, th, inf, q, tx + pad + (j % cols) * (cell + cg), ty + 40 + Math.floor(j / cols) * (cell + cg), cell));
    });
  } };
}
function planYear(iw, th, r, today, keys) {
  const ws = state.settings.weekStart, y = parseKey(r.start).getFullYear(), gx = 30, gy = 34, mw = Math.floor((iw - 2 * gx) / 3), cg = 5, cs = Math.floor((mw - 6 * cg) / 7), monthH = 52 + 6 * (cs + cg), sx = Math.floor((iw - (3 * mw + 2 * gx)) / 2);
  return { h: 4 * monthH + 3 * gy, draw(g, ox, oy) {
    for (let m = 0; m < 12; m++) {
      const bx = ox + sx + (m % 3) * (mw + gx), by = oy + Math.floor(m / 3) * (monthH + gy), days = new Date(y, m + 1, 0).getDate(), lead = (new Date(y, m, 1, 12).getDay() - ws + 7) % 7;
      xpText(g, MONTHS[m].slice(0, 3).toUpperCase(), bx + 2, by + 28, 26, 800, th.muted, 'left');
      for (let d = 1; d <= days; d++) {
        const k = y + '-' + pad(m + 1) + '-' + pad(d); if (k > today) continue;
        const idx = lead + d - 1, cx = bx + (idx % 7) * (cs + cg), cy = by + 52 + Math.floor(idx / 7) * (cs + cg), inf = dayInfo(k);
        if (inf.any) { g.globalAlpha = .22 + .78 * inf.score; g.fillStyle = th.accent; } else { g.globalAlpha = 1; g.fillStyle = th.track; }
        xpRound(g, cx, cy, cs, cs, cs * .26); g.fill(); g.globalAlpha = 1;
      }
    }
  } };
}

function renderMosaicCanvas(view, r) {
  const th = themeColors(), W = 1080, HD = 330, P = 40, today = todayKey();
  const keys = rangeKeys(r.start, r.end), elapsed = keys.filter(k => k <= today), infos = {}; elapsed.forEach(k => infos[k] = dayInfo(k));
  const data = elapsed.filter(k => infos[k].any), done = elapsed.filter(k => infos[k].complete).length, perfect = elapsed.filter(k => infos[k].perfect).length;
  const avg = data.length ? mean(data.map(k => infos[k].score)) : 0, iw = W - 2 * P - 72;
  const plan = (view === 'week' ? planWeek : view === 'month' ? planMonth : planYear)(iw, th, r, today, keys);
  const panelY = HD + 44, panelH = plan.h + 72, legendY = panelY + panelH + 62, H = legendY + 150;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
  g.fillStyle = th.bg; g.fillRect(0, 0, W, H);
  // header band
  const grd = g.createLinearGradient(0, 0, W, HD * 1.4); grd.addColorStop(0, th.h1); grd.addColorStop(1, th.h2);
  g.fillStyle = grd; g.beginPath(); g.moveTo(0, 0); g.lineTo(W, 0); g.lineTo(W, HD - 64); g.arcTo(W, HD, W - 64, HD, 64); g.lineTo(64, HD); g.arcTo(0, HD, 0, HD - 64, 64); g.closePath(); g.fill();
  g.fillStyle = 'rgba(255,255,255,.18)'; xpRound(g, 56, 66, 64, 64, 18); g.fill();
  g.strokeStyle = '#fff'; g.lineWidth = 8; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(72, 99); g.lineTo(84, 111); g.lineTo(104, 87); g.stroke();
  xpText(g, 'Done', 138, 114, 46, 800, '#fff', 'left');
  const tag = { week: 'WEEK IN BLOCKS', month: 'MONTH IN BLOCKS', year: 'YEAR IN BLOCKS' }[view];
  g.font = '800 25px ' + XP_FONT; const tw = g.measureText(tag).width + 44;
  g.fillStyle = 'rgba(255,255,255,.2)'; xpRound(g, W - 56 - tw, 70, tw, 56, 28); g.fill(); xpText(g, tag, W - 56 - tw / 2, 107, 25, 800, '#fff', 'center');
  const title = periodLabel(view, r); let fs = 112; g.font = '900 ' + fs + 'px ' + XP_FONT; while (g.measureText(title).width > W - 112 && fs > 50) { fs -= 4; g.font = '900 ' + fs + 'px ' + XP_FONT; }
  xpText(g, title, 56, 238, fs, 900, '#fff', 'left');
  xpText(g, done + ' check-in' + (done === 1 ? '' : 's') + '  ·  ' + pct(avg) + '% avg score  ·  ' + perfect + ' perfect day' + (perfect === 1 ? '' : 's'), 56, 292, 33, 700, 'rgba(255,255,255,.86)', 'left');
  // panel
  g.save(); g.shadowColor = 'rgba(0,0,0,.25)'; g.shadowBlur = 36; g.shadowOffsetY = 12; g.fillStyle = th.surface; xpRound(g, P, panelY, W - 2 * P, panelH, 48); g.fill(); g.restore();
  plan.draw(g, P + 36, panelY + 36);
  // legend + footer
  const ly = legendY;
  if (view === 'year') {
    xpText(g, 'Rough day', P + 6, ly + 22, 26, 700, th.muted, 'left');
    [.25, .5, .75, 1].forEach((a, i) => { g.globalAlpha = a; g.fillStyle = th.accent; xpRound(g, P + 190 + i * 40, ly, 30, 30, 8); g.fill(); g.globalAlpha = 1; });
    xpText(g, 'Great day', P + 190 + 4 * 40 + 8, ly + 22, 26, 700, th.muted, 'left');
  } else {
    let x = P + 6;
    [PALETTE[0], PALETTE[9], PALETTE[18]].forEach((c, i) => { g.fillStyle = c; xpRound(g, x + i * 22, ly, 20, 30, 6); g.fill(); });
    xpText(g, 'Won', x + 74, ly + 23, 26, 700, th.muted, 'left'); x += 74 + 70;
    g.globalAlpha = .85; g.fillStyle = th.loss; xpRound(g, x, ly, 30, 30, 8); g.fill(); g.globalAlpha = 1; xpText(g, 'Missed', x + 42, ly + 23, 26, 700, th.muted, 'left'); x += 42 + 110;
    g.strokeStyle = th.loss; g.lineWidth = 3; xpRound(g, x + 1.5, ly + 1.5, 27, 27, 7); g.stroke(); xpText(g, 'Skipped', x + 42, ly + 23, 26, 700, th.muted, 'left'); x += 42 + 128;
    g.fillStyle = th.track; xpRound(g, x, ly, 30, 30, 8); g.fill(); xpText(g, 'Unanswered', x + 42, ly + 23, 26, 700, th.muted, 'left');
  }
  xpText(g, 'Made with Done', P + 6, ly + 100, 28, 800, th.text, 'left');
  xpText(g, fmtDate(today, true), W - P - 6, ly + 100, 26, 700, th.muted, 'right');
  return cv;
}

function exportMosaic(view, anchor) {
  const r = periodRange(view, anchor), today = todayKey();
  if (!rangeKeys(r.start, r.end).some(k => k <= today && dayInfo(k).any)) { toast('Nothing to save for that ' + view + ' yet'); return; }
  let cv; try { cv = renderMosaicCanvas(view, r); } catch (e) { toast('Couldn’t make the picture'); return; }
  const name = 'Done-' + view + '-' + (view === 'week' ? r.start : view === 'month' ? r.start.slice(0, 7) : r.start.slice(0, 4)) + '.png';
  cv.toBlob(blob => {
    if (!blob) { toast('Couldn’t make the picture'); return; }
    showPhotoSheet(blob, name, 'Your ' + view + ' mosaic', 'Tap <b>Save to Photos</b>, then choose <b>Save Image</b> in the menu that appears.', false);
  }, 'image/png');
}

/* ============================================================
   SAVE A RECAP SLIDE AS A PICTURE (1080 x 1920, story-sized)
   Each slide's content is read back out of its own HTML and redrawn on a canvas,
   so what you save always matches what you see in the recap.
   ============================================================ */
const SW = 1080, SH = 1920, CW = 920;
const mg = document.createElement('canvas').getContext('2d');   // measuring context
let SHARE_IMGS = new Map();
const setFont = (g, size, weight) => { g.font = weight + ' ' + size + 'px ' + XP_FONT; };
const styleVar = (el, name) => { const m = (el.getAttribute('style') || '').match(new RegExp(name + '\\s*:\\s*([^;]+)')); return m ? m[1].trim() : ''; };
const txt = el => (el ? el.textContent : '').replace(/\s+/g, ' ').trim();
const ownText = el => Array.from(el.childNodes).filter(n => n.nodeType === 3).map(n => n.textContent).join('').replace(/\s+/g, ' ').trim();
const fillRR = (g, x, y, w, h, r, color) => { g.save(); g.fillStyle = color; xpRound(g, x, y, w, h, r); g.fill(); g.restore(); };

function wrapLines(g, text, maxW) {
  const words = String(text).split(/\s+/).filter(Boolean), lines = []; let cur = '';
  words.forEach(w => {
    if (!cur) {
      if (g.measureText(w).width <= maxW) { cur = w; return; }
      let piece = ''; for (const ch of w) { if (g.measureText(piece + ch).width > maxW && piece) { lines.push(piece); piece = ch; } else piece += ch; } cur = piece; return;
    }
    const t = cur + ' ' + w;
    if (g.measureText(t).width <= maxW) cur = t; else { lines.push(cur); cur = w; }
  });
  if (cur) lines.push(cur); return lines;
}
// text block. draw(g, y, x, align) — x/align are optional (defaults: centered on the page)
function tb(text, size, weight, o) {
  o = o || {}; const maxW = o.maxW || CW, lh = (o.lh || 1.2) * size;
  setFont(mg, size, weight); const lines = wrapLines(mg, text, maxW), widest = Math.max(0, ...lines.map(l => mg.measureText(l).width));
  return { h: lines.length * lh, lines, widest, size, lh, draw(g, y, ax, al) {
    g.save(); setFont(g, size, weight); g.fillStyle = o.color || '#fff'; g.globalAlpha = o.alpha == null ? 1 : o.alpha; g.textAlign = al || 'center'; g.textBaseline = 'alphabetic';
    if (!o.noShadow) { g.shadowColor = 'rgba(0,0,0,.2)'; g.shadowBlur = 24; g.shadowOffsetY = 4; }
    const x = ax == null ? SW / 2 : ax;
    lines.forEach((ln, i) => g.fillText(ln, x, y + i * lh + (lh - size) / 2 + size * .82));
    g.restore(); } };
}
function kickerB(text) {
  const size = 36, sp = size * .16;
  return { h: 60, draw(g, y) {
    g.save(); setFont(g, size, 800); g.fillStyle = '#fff'; g.globalAlpha = .82; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    const chars = Array.from(text.toUpperCase()), ws = chars.map(c => g.measureText(c).width), w = ws.reduce((a, b) => a + b + sp, -sp); let x = SW / 2 - w / 2;
    chars.forEach((c, i) => { g.fillText(c, x, y + 42); x += ws[i] + sp; }); g.restore(); } };
}
function heroB(text, base) { let size = base; setFont(mg, size, 900); while (size > 64 && mg.measureText(text).width > CW) { size -= 4; setFont(mg, size, 900); } return tb(text, size, 900, { lh: 1.05, maxW: CW }); }
function chipB(text) {
  setFont(mg, 40, 800); const w = Math.min(mg.measureText(text).width + 80, 1000);
  return { h: 88, draw(g, y) { fillRR(g, SW / 2 - w / 2, y, w, 88, 44, 'rgba(255,255,255,.2)'); g.save(); setFont(g, 40, 800); g.fillStyle = '#fff'; g.textAlign = 'center'; g.fillText(text, SW / 2, y + 58, w - 40); g.restore(); } };
}
function habitB(el) {
  const c = styleVar(el, '--c') || '#ffffff', t = tb(txt(el), 80, 900, { lh: 1.14, maxW: 880 });
  return { h: t.h + 64, draw(g, y) { t.draw(g, y); fillRR(g, SW / 2 - 108, y + t.h + 14, 216, 26, 13, 'rgba(255,255,255,.35)'); fillRR(g, SW / 2 - 100, y + t.h + 20, 200, 14, 7, c); } };
}
function fromtoB(el) {
  const a = txt(el.querySelector('span')), z = txt(el.querySelector('b'));
  setFont(mg, 100, 800); const wa = mg.measureText(a).width; setFont(mg, 160, 900); const wz = mg.measureText(z).width;
  const aw = 90, gap = 40, total = wa + gap + aw + gap + wz;
  return { h: 190, draw(g, y) {
    let x = SW / 2 - total / 2; g.save(); g.textAlign = 'left'; g.fillStyle = '#fff'; g.shadowColor = 'rgba(0,0,0,.2)'; g.shadowBlur = 24;
    setFont(g, 100, 800); g.globalAlpha = .7; g.fillText(a, x, y + 140); g.globalAlpha = 1; x += wa + gap;
    g.strokeStyle = '#fff'; g.lineWidth = 9; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(x, y + 100); g.lineTo(x + aw, y + 100); g.moveTo(x + aw - 30, y + 70); g.lineTo(x + aw, y + 100); g.lineTo(x + aw - 30, y + 130); g.stroke();
    x += aw + gap; setFont(g, 160, 900); g.fillText(z, x, y + 160); g.restore(); } };
}
function cardB(el) {
  const small = txt(el.querySelector('small')), b = el.querySelector('b'), c = b ? styleVar(b, '--c') : '', name = txt(b), sub = txt(el.querySelector('span')), W2 = 820;
  const nt = tb(name, 54, 800, { maxW: W2 - 160, lh: 1.15, noShadow: true }), st = sub ? tb(sub, 38, 700, { maxW: W2 - 80, alpha: .85, noShadow: true, lh: 1.25 }) : null;
  const h = 40 + 36 + 16 + nt.h + (st ? 12 + st.h : 0) + 38;
  return { h, draw(g, y) {
    fillRR(g, SW / 2 - W2 / 2, y, W2, h, 52, 'rgba(255,255,255,.16)');
    g.save(); setFont(g, 30, 800); g.fillStyle = '#fff'; g.globalAlpha = .8; g.textAlign = 'center'; g.fillText(small.toUpperCase(), SW / 2, y + 68); g.restore();
    const ny = y + 40 + 36 + 16; nt.draw(g, ny);
    if (c) { g.save(); g.fillStyle = c; g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 6; g.beginPath(); g.arc(SW / 2 - nt.widest / 2 - 34, ny + nt.lh / 2 + 2, 15, 0, Math.PI * 2); g.fill(); g.stroke(); g.restore(); }
    if (st) st.draw(g, ny + nt.h + 12); } };
}
function listB(el) {
  const RW = 900, pd = 34, gap = 18;
  const items = Array.from(el.querySelectorAll('.rc-row')).map(r => {
    const nm = r.querySelector('.nm'), small = nm ? nm.querySelector('small') : null, rk = txt(r.querySelector('.rk')), name = nm ? ownText(nm) : '', sm = small ? txt(small) : '', val = txt(r.querySelector('b'));
    const nt = tb(name, 42, 700, { maxW: RW - 250, lh: 1.2, noShadow: true }), inner = nt.h + (sm ? 40 : 0);
    return { rk, sm, val, nt, inner, h: Math.max(104, inner + 46) };
  });
  const total = items.reduce((s, i) => s + i.h, 0) + gap * Math.max(0, items.length - 1);
  return { h: total, draw(g, y0) {
    let y = y0;
    items.forEach(it => {
      fillRR(g, SW / 2 - RW / 2, y, RW, it.h, 38, 'rgba(255,255,255,.15)');
      g.save(); setFont(g, 40, 900); g.fillStyle = '#fff'; g.globalAlpha = .85; g.textAlign = 'left'; g.fillText(it.rk, SW / 2 - RW / 2 + pd, y + it.h / 2 + 14); g.restore();
      const top = y + (it.h - it.inner) / 2, nx = SW / 2 - RW / 2 + pd + 62; it.nt.draw(g, top, nx, 'left');
      if (it.sm) { g.save(); setFont(g, 30, 600); g.fillStyle = '#fff'; g.globalAlpha = .75; g.textAlign = 'left'; g.fillText(it.sm, nx, top + it.nt.h + 30, RW - 62 - pd * 2 - 120); g.restore(); }
      g.save(); setFont(g, 46, 900); g.fillStyle = '#fff'; g.textAlign = 'right'; g.fillText(it.val, SW / 2 + RW / 2 - pd, y + it.h / 2 + 16); g.restore();
      y += it.h + gap;
    }); } };
}
function tilesB(el) {
  const tw = 440, gap = 24;
  const items = Array.from(el.children).map(d => ({ b: txt(d.querySelector('b')), sb: tb(txt(d.querySelector('small')), 34, 700, { maxW: tw - 60, alpha: .85, lh: 1.25, noShadow: true }) }));
  const rows = []; for (let i = 0; i < items.length; i += 2) rows.push(items.slice(i, i + 2));
  const rh = rows.map(r => 170 + Math.max(...r.map(i => i.sb.h)) + 34), total = rh.reduce((a, b) => a + b, 0) + gap * Math.max(0, rows.length - 1);
  return { h: total, draw(g, y0) {
    let y = y0;
    rows.forEach((r, ri) => {
      const rw = r.length * tw + (r.length - 1) * gap; let x = SW / 2 - rw / 2;
      r.forEach(it => { fillRR(g, x, y, tw, rh[ri], 44, 'rgba(255,255,255,.15)'); g.save(); setFont(g, 110, 900); g.fillStyle = '#fff'; g.textAlign = 'center'; g.fillText(it.b, x + tw / 2, y + 138, tw - 30); g.restore(); it.sb.draw(g, y + 156, x + tw / 2, 'center'); x += tw + gap; });
      y += rh[ri] + gap; }); } };
}
function pillsB(el) {
  const maxW = 940, gap = 20, rowH = 84, items = Array.from(el.children).map(p => { const dot = p.querySelector('i'), t = txt(p); setFont(mg, 40, 800); return { t, c: dot ? styleVar(dot, '--c') : '', w: mg.measureText(t).width + 68 + (dot ? 36 : 0) }; });
  const rows = []; let cur = [], cw = 0;
  items.forEach(p => { if (cur.length && cw + gap + p.w > maxW) { rows.push(cur); cur = []; cw = 0; } cur.push(p); cw += (cur.length > 1 ? gap : 0) + p.w; }); if (cur.length) rows.push(cur);
  return { h: rows.length * rowH + (rows.length - 1) * 18, draw(g, y0) {
    rows.forEach((r, ri) => {
      const rw = r.reduce((s, p) => s + p.w, 0) + gap * (r.length - 1); let x = SW / 2 - rw / 2; const y = y0 + ri * (rowH + 18);
      r.forEach(p => {
        fillRR(g, x, y, p.w, rowH, 42, 'rgba(255,255,255,.2)'); let tx = x + 34;
        if (p.c) { g.save(); g.fillStyle = p.c; g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 5; g.beginPath(); g.arc(x + 44, y + rowH / 2, 12, 0, Math.PI * 2); g.fill(); g.stroke(); g.restore(); tx = x + 70; }
        g.save(); setFont(g, 40, 800); g.fillStyle = '#fff'; g.textAlign = 'left'; g.fillText(p.t, tx, y + 56); g.restore(); x += p.w + gap; }); }); } };
}
function barsB(el) {
  const bars = Array.from(el.querySelectorAll('.b')).map(b => ({ h: parseFloat(styleVar(b.querySelector('i'), '--h')) || 4, hi: b.classList.contains('hi'), l: txt(b.querySelector('span')) }));
  const n = Math.max(1, bars.length), gap = 14, W2 = 900, bw = (W2 - (n - 1) * gap) / n, AH = 380;
  return { h: AH + 70, draw(g, y) {
    bars.forEach((b, i) => { const x = SW / 2 - W2 / 2 + i * (bw + gap), bh = Math.max(8, b.h / 100 * AH); g.save(); g.fillStyle = b.hi ? '#fff' : 'rgba(255,255,255,.34)'; xpRound(g, x, y + AH - bh, bw, bh, Math.min(16, bw / 2)); g.fill(); g.restore();
      g.save(); setFont(g, 32, 800); g.fillStyle = '#fff'; g.globalAlpha = .85; g.textAlign = 'center'; g.fillText(b.l, x + bw / 2, y + AH + 46, bw + gap - 2); g.restore(); }); } };
}
function ringB(el) {
  const p = el.querySelector('.p'), off = parseFloat(styleVar(p, '--off')) || 326.7, frac = clamp(1 - off / 326.7, 0, 1), label = txt(el.querySelector('.rc-ringtxt')), D = 520, sw = 28;
  return { h: D + 20, draw(g, y) {
    const cx = SW / 2, cy = y + D / 2 + 10, r = (D - sw) / 2; g.save(); g.lineWidth = sw; g.lineCap = 'round';
    g.strokeStyle = 'rgba(255,255,255,.22)'; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
    if (frac > 0) { g.strokeStyle = '#fff'; g.beginPath(); g.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac); g.stroke(); }
    setFont(g, 160, 900); g.fillStyle = '#fff'; g.textAlign = 'center'; g.fillText(label, cx, cy + 56); g.restore(); } };
}
function dotsB(el) {
  const dots = Array.from(el.children).map(i => i.classList.contains('e') ? 'e' : i.classList.contains('on') ? 'on' : i.classList.contains('part') ? 'part' : 'off'), gap = 18, W2 = 780, cs = (W2 - 6 * gap) / 7, rows = Math.ceil(dots.length / 7);
  return { h: rows * cs + (rows - 1) * gap, draw(g, y) {
    dots.forEach((d, i) => { if (d === 'e') return; const x = SW / 2 - W2 / 2 + (i % 7) * (cs + gap), yy = y + Math.floor(i / 7) * (cs + gap); fillRR(g, x, yy, cs, cs, 24, d === 'on' ? '#fff' : d === 'part' ? 'rgba(255,255,255,.55)' : 'rgba(255,255,255,.2)'); }); } };
}
function barB(el) {
  const w = parseFloat(styleVar(el.querySelector('i'), '--w')) || 0;
  return { h: 60, draw(g, y) { fillRR(g, SW / 2 - 380, y + 10, 760, 38, 19, 'rgba(255,255,255,.22)'); if (w > 0) fillRR(g, SW / 2 - 380, y + 10, Math.max(38, 760 * w / 100), 38, 19, '#fff'); } };
}
function drawMiniCell(g, kind, x, y, s) {
  if (kind === 'l') fillRR(g, x, y, s, s, s * .22, 'rgba(0,0,0,.3)');
  else if (kind === 'n') fillRR(g, x, y, s, s, s * .22, 'rgba(255,255,255,.1)');
  else if (kind === 's') { g.save(); g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = 2; xpRound(g, x + 1, y + 1, s - 2, s - 2, s * .22); g.stroke(); g.restore(); }
  else { fillRR(g, x, y, s, s, s * .22, kind); g.save(); g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1.5; xpRound(g, x, y, s, s, s * .22); g.stroke(); g.restore(); }
}
function calB(el) {
  const tiles = Array.from(el.children).map(t => {
    const mo = t.querySelector('.mosaic'), cols = mo ? parseInt(styleVar(mo, '--cols'), 10) || 6 : 0;
    const cells = mo ? Array.from(mo.children).map(i => { const bg = (i.getAttribute('style') || '').match(/background:\s*(#[0-9a-fA-F]{6})/); return bg ? bg[1] : i.classList.contains('l') ? 'l' : i.classList.contains('s') ? 's' : 'n'; }) : [];
    return { e0: t.classList.contains('e0'), empty: t.classList.contains('e'), label: txt(t.querySelector('small')), cols, cells };
  });
  const TW = 940, gap = 14, tw = Math.floor((TW - 6 * gap) / 7), pad2 = 10, cg = 3; let cols = 6, maxCells = 0;
  tiles.forEach(t => { if (t.cols) cols = t.cols; maxCells = Math.max(maxCells, t.cells.length); });
  const cell = Math.floor((tw - 2 * pad2 - (cols - 1) * cg) / cols), mrows = Math.max(1, Math.ceil(maxCells / cols)), th = 46 + mrows * (cell + cg) + pad2, rowsN = Math.ceil(tiles.length / 7);
  return { h: rowsN * th + (rowsN - 1) * gap, draw(g, y0) {
    tiles.forEach((t, i) => {
      if (t.e0) return; const x = SW / 2 - TW / 2 + (i % 7) * (tw + gap), y = y0 + Math.floor(i / 7) * (th + gap);
      fillRR(g, x, y, tw, th, 18, t.empty ? 'rgba(255,255,255,.06)' : 'rgba(255,255,255,.14)');
      g.save(); setFont(g, 22, 800); g.fillStyle = '#fff'; g.globalAlpha = .85; g.textAlign = 'left'; g.fillText(t.label, x + pad2, y + 30); g.restore();
      t.cells.forEach((c, j) => drawMiniCell(g, c, x + pad2 + (j % cols) * (cell + cg), y + 46 + Math.floor(j / cols) * (cell + cg), cell)); }); } };
}
const HEAT = { W: 900, gap: 6, cellH: 20, gapY: 5 };
function heatB(el) {
  const cells = Array.from(el.children).map(i => i.classList.contains('e') ? null : parseFloat(styleVar(i, '--o')) || .1), cw = (HEAT.W - 11 * HEAT.gap) / 12;
  return { h: 31 * (HEAT.cellH + HEAT.gapY), draw(g, y) {
    cells.forEach((o, i) => { if (o == null) return; const m = Math.floor(i / 31), d = i % 31; fillRR(g, SW / 2 - HEAT.W / 2 + m * (cw + HEAT.gap), y + d * (HEAT.cellH + HEAT.gapY), cw, HEAT.cellH, 5, 'rgba(255,255,255,' + o + ')'); }); } };
}
function heatLabelsB(el) {
  const labels = Array.from(el.children).map(s => txt(s)), cw = (HEAT.W - 11 * HEAT.gap) / 12;
  return { h: 56, draw(g, y) { labels.forEach((l, i) => { g.save(); setFont(g, 32, 800); g.fillStyle = '#fff'; g.globalAlpha = .85; g.textAlign = 'center'; g.fillText(l, SW / 2 - HEAT.W / 2 + i * (cw + HEAT.gap) + cw / 2, y + 40); g.restore(); }); } };
}
function catsB(el) {
  const rows = Array.from(el.querySelectorAll('.rc-cat')).map(r => ({ em: txt(r.querySelector('.em')), nm: txt(r.querySelector('.nm')), v: txt(r.querySelector('b')), w: parseFloat(styleVar(r.querySelector('.trk i'), '--w')) || 0 })), RH = 104, x0 = SW / 2 - 460;
  return { h: rows.length * RH, draw(g, y0) {
    rows.forEach((r, i) => { const y = y0 + i * RH; g.save(); g.textAlign = 'center'; setFont(g, 54, 600); g.fillStyle = '#fff'; g.fillText(r.em, x0 + 34, y + 58); g.textAlign = 'left'; setFont(g, 42, 800); g.fillText(r.nm, x0 + 100, y + 44);
      g.textAlign = 'right'; setFont(g, 44, 900); g.fillText(r.v, x0 + 920, y + 52); g.restore();
      fillRR(g, x0 + 100, y + 62, 670, 16, 8, 'rgba(255,255,255,.2)'); if (r.w > 0) fillRR(g, x0 + 100, y + 62, Math.max(16, 670 * r.w / 100), 16, 8, '#fff'); }); } };
}
function dayB(el) {
  const hi = el.classList.contains('hi'), col = hi ? '#1a1d3a' : '#fff', BW = 900, mw = BW - 80;
  const small = txt(el.querySelector('small')), bt = tb(txt(el.querySelector('b')), 60, 900, { maxW: mw, lh: 1.12, color: col, noShadow: true }), spt = tb(txt(el.querySelector('span')), 40, 700, { maxW: mw, color: col, noShadow: true }),
    emt = Array.from(el.querySelectorAll('em')).map(e => tb(txt(e), 36, 600, { maxW: mw, color: col, alpha: .9, lh: 1.3, noShadow: true }));
  const h = 44 + 34 + 12 + bt.h + 8 + spt.h + emt.reduce((s, e) => s + 16 + e.h, 0) + 40;
  return { h, draw(g, y) {
    fillRR(g, SW / 2 - BW / 2, y, BW, h, 56, hi ? 'rgba(255,255,255,.93)' : 'rgba(255,255,255,.16)'); const x = SW / 2 - BW / 2 + 40; let yy = y + 44;
    g.save(); setFont(g, 28, 800); g.fillStyle = col; g.globalAlpha = .75; g.textAlign = 'left'; g.fillText(small.toUpperCase(), x, yy + 28); g.restore(); yy += 34 + 12;
    bt.draw(g, yy, x, 'left'); yy += bt.h + 8; spt.draw(g, yy, x, 'left'); yy += spt.h; emt.forEach(e => { yy += 16; e.draw(g, yy, x, 'left'); yy += e.h; }); } };
}
function wpB(el) {
  const BW = 900, name = txt(el.querySelector('b')), nt = tb(name, 46, 800, { maxW: BW - 70, lh: 1.15, noShadow: true });
  setFont(mg, 36, 800); const pills = Array.from(el.querySelectorAll('span')).map(s => ({ t: txt(s), up: s.classList.contains('u'), w: mg.measureText(txt(s)).width + 52 }));
  const rows = []; let cur = [], cw = 0; pills.forEach(p => { if (cur.length && cw + 14 + p.w > BW - 70) { rows.push(cur); cur = []; cw = 0; } cur.push(p); cw += (cur.length > 1 ? 14 : 0) + p.w; }); if (cur.length) rows.push(cur);
  const h = 30 + nt.h + 18 + rows.length * 66 + (rows.length - 1) * 12 + 30;
  return { h, draw(g, y) {
    fillRR(g, SW / 2 - BW / 2, y, BW, h, 44, 'rgba(255,255,255,.15)'); const x0 = SW / 2 - BW / 2 + 35; nt.draw(g, y + 30, x0, 'left');
    rows.forEach((r, ri) => { let x = x0; const py = y + 30 + nt.h + 18 + ri * 78; r.forEach(p => { fillRR(g, x, py, p.w, 66, 33, p.up ? 'rgba(255,255,255,.93)' : 'rgba(0,0,0,.28)'); g.save(); setFont(g, 36, 800); g.fillStyle = p.up ? '#10131f' : '#fff'; g.textAlign = 'left'; g.fillText(p.t, x + 26, py + 46); g.restore(); x += p.w + 14; }); }); } };
}
function twoB(el) {
  const cw2 = 440, gap = 20;
  const cols = Array.from(el.children).map(c => {
    const h4 = tb(txt(c.querySelector('h4')).toUpperCase(), 30, 800, { maxW: cw2 - 50, lh: 1.15, noShadow: true, alpha: .9 });
    const rows = Array.from(c.querySelectorAll('p')).map(p => ({ nt: tb(txt(p.querySelector('span')), 36, 700, { maxW: cw2 - 160, lh: 1.2, noShadow: true }), v: txt(p.querySelector('b')) }));
    return { h4, rows, h: 34 + h4.h + 20 + rows.reduce((s, r) => s + r.nt.h + 18, 0) + 14 };
  });
  const H2 = Math.max(...cols.map(c => c.h));
  return { h: H2, draw(g, y) {
    cols.forEach((c, i) => { const x = SW / 2 - (cols.length * cw2 + (cols.length - 1) * gap) / 2 + i * (cw2 + gap); fillRR(g, x, y, cw2, H2, 44, 'rgba(255,255,255,.15)'); c.h4.draw(g, y + 34, x + 26, 'left'); let yy = y + 34 + c.h4.h + 20;
      c.rows.forEach(r => { r.nt.draw(g, yy, x + 26, 'left'); if (r.v) { g.save(); setFont(g, 36, 900); g.fillStyle = '#fff'; g.textAlign = 'right'; g.fillText(r.v, x + cw2 - 26, yy + 38); g.restore(); } yy += r.nt.h + 18; }); }); } };
}
function awardsB(el) {
  const RW = 900, gap = 16, items = Array.from(el.querySelectorAll('.rc-aw')).map(a => { const bt = tb(txt(a.querySelector('b')), 42, 800, { maxW: RW - 220, lh: 1.15, noShadow: true }); return { em: txt(a.querySelector('.em')), s: txt(a.querySelector('small')), bt, h: Math.max(128, 36 + 34 + bt.h + 30) }; });
  return { h: items.reduce((s, i) => s + i.h, 0) + gap * Math.max(0, items.length - 1), draw(g, y0) {
    let y = y0; items.forEach(it => { fillRR(g, SW / 2 - RW / 2, y, RW, it.h, 40, 'rgba(255,255,255,.15)'); g.save(); setFont(g, 70, 600); g.textAlign = 'center'; g.fillStyle = '#fff'; g.fillText(it.em, SW / 2 - RW / 2 + 80, y + it.h / 2 + 24); g.restore();
      const x = SW / 2 - RW / 2 + 150, top = y + (it.h - (34 + it.bt.h)) / 2; g.save(); setFont(g, 26, 800); g.fillStyle = '#fff'; g.globalAlpha = .78; g.textAlign = 'left'; g.fillText(it.s.toUpperCase(), x, top + 26); g.restore(); it.bt.draw(g, top + 34, x, 'left'); y += it.h + gap; }); } };
}
function badgesB(el) {
  const cols = 3, cw = 300, size = 230, items = Array.from(el.children).map(d => ({ svg: d.querySelector('svg'), lt: tb(txt(d.querySelector('span')), 34, 800, { maxW: cw - 20, lh: 1.15 }) }));
  const rows = []; for (let i = 0; i < items.length; i += cols) rows.push(items.slice(i, i + cols));
  const rh = rows.map(r => size + 20 + Math.max(...r.map(i => i.lt.h))), total = rh.reduce((a, b) => a + b, 0) + 30 * Math.max(0, rows.length - 1);
  return { h: total, draw(g, y0) {
    let y = y0; rows.forEach((r, ri) => { const rw = r.length * cw; let x = SW / 2 - rw / 2;
      r.forEach(it => { const im = SHARE_IMGS.get(it.svg); if (im) { g.save(); g.shadowColor = 'rgba(0,0,0,.3)'; g.shadowBlur = 24; g.shadowOffsetY = 8; g.drawImage(im, x + (cw - size) / 2, y, size, size); g.restore(); } it.lt.draw(g, y + size + 14, x + cw / 2, 'center'); x += cw; });
      y += rh[ri] + 30; }); } };
}
function notesB(el) {
  const BW = 900, items = Array.from(el.querySelectorAll('.rc-note')).map(n => { const st = txt(n.querySelector('small')), body = ownText(n); return { st, bt: tb(body, 42, 600, { maxW: BW - 80, lh: 1.32, noShadow: true }) }; });
  const hs = items.map(i => 34 + 34 + 12 + i.bt.h + 34), gap = 20;
  return { h: hs.reduce((a, b) => a + b, 0) + gap * Math.max(0, items.length - 1), draw(g, y0) {
    let y = y0; items.forEach((it, i) => { fillRR(g, SW / 2 - BW / 2, y, BW, hs[i], 44, 'rgba(255,255,255,.16)'); const x = SW / 2 - BW / 2 + 40; g.save(); setFont(g, 28, 800); g.fillStyle = '#fff'; g.globalAlpha = .75; g.textAlign = 'left'; g.fillText(it.st, x, y + 62); g.restore(); it.bt.draw(g, y + 34 + 34 + 12, x, 'left'); y += hs[i] + gap; }); } };
}
function sumB(el) {
  const items = Array.from(el.children).map(d => ({ b: txt(d.querySelector('b')), s: txt(d.querySelector('span')) })), tw = 430, gap = 24, th = 190, rows = Math.ceil(items.length / 2);
  return { h: rows * th + (rows - 1) * gap, draw(g, y0) {
    items.forEach((it, i) => { const x = SW / 2 - tw - gap / 2 + (i % 2) * (tw + gap), y = y0 + Math.floor(i / 2) * (th + gap); fillRR(g, x, y, tw, th, 48, 'rgba(255,255,255,.15)'); g.save(); g.textAlign = 'center'; g.fillStyle = '#fff'; setFont(g, 96, 900); g.fillText(it.b, x + tw / 2, y + 110); setFont(g, 34, 700); g.globalAlpha = .82; g.fillText(it.s, x + tw / 2, y + 160); g.restore(); }); } };
}
// the trend-line charts: redrawn from the numbers stored on the chart's data- attributes
function lineB(el) {
  const jp = k => { try { return JSON.parse(el.getAttribute('data-' + k) || '[]'); } catch (e) { return []; } };
  const S = jp('s'), L = jp('l'), N = jp('n'), Cc = jp('c'), sc = el.getAttribute('data-sc') || 'pct';
  const W2 = 900, H2 = 400, pl = 76, pr = 16, pt = 18, pb = 64, n = Math.max(1, ...S.map(a => a.length)), lo = sc === 'five' ? 1 : 0, hi = sc === 'five' ? 5 : 1, grid = sc === 'five' ? [1, 3, 5] : [0, .5, 1];
  return { h: H2 + (N.length > 1 ? 96 : 20), draw(g, y0) {
    const ox = SW / 2 - W2 / 2, x = i => ox + pl + (n === 1 ? (W2 - pl - pr) / 2 : i * (W2 - pl - pr) / (n - 1)), y = v => y0 + pt + (1 - (v - lo) / (hi - lo)) * (H2 - pt - pb);
    g.save(); g.lineWidth = 2; g.strokeStyle = 'rgba(255,255,255,.25)';
    grid.forEach(v => { g.beginPath(); g.moveTo(ox + pl, y(v)); g.lineTo(ox + W2 - pr, y(v)); g.stroke(); g.fillStyle = 'rgba(255,255,255,.85)'; setFont(g, 28, 800); g.textAlign = 'right'; g.fillText(sc === 'five' ? String(v) : String(Math.round(v * 100)), ox + pl - 16, y(v) + 10); });
    L.forEach((t, i) => { if (!t) return; g.fillStyle = 'rgba(255,255,255,.85)'; setFont(g, 28, 800); g.textAlign = 'center'; g.fillText(t, x(i), y0 + H2 - 16); });
    S.forEach((vals, si) => {
      const col = Cc[si] || '#fff'; g.strokeStyle = col; g.lineWidth = si === 0 ? 7 : 6; g.lineCap = 'round'; g.lineJoin = 'round';
      let seg = []; const flush = () => { if (seg.length > 1) { g.beginPath(); g.moveTo(x(seg[0]), y(vals[seg[0]])); for (let j = 1; j < seg.length; j++) { const a = seg[j - 1], b = seg[j], mx = (x(a) + x(b)) / 2; g.bezierCurveTo(mx, y(vals[a]), mx, y(vals[b]), x(b), y(vals[b])); } g.stroke(); } seg = []; };
      vals.forEach((v, i) => { if (v == null) flush(); else seg.push(i); }); flush();
      if (n <= 31 && !(N[si] || '').startsWith('7-day')) { g.fillStyle = col; vals.forEach((v, i) => { if (v != null) { g.beginPath(); g.arc(x(i), y(v), n > 12 ? 7 : 10, 0, Math.PI * 2); g.fill(); } }); }
    });
    g.restore();
    if (N.length > 1) { const names = N.map((nm, i) => ({ nm, c: Cc[i] || '#fff' })); setFont(mg, 32, 800); const tot = names.reduce((s, o) => s + mg.measureText(o.nm).width + 70, 0); let lx = SW / 2 - tot / 2 + 10; g.save(); setFont(g, 32, 800); g.textAlign = 'left'; names.forEach(o => { fillRR(g, lx, y0 + H2 + 36, 40, 10, 5, o.c); g.fillStyle = '#fff'; g.globalAlpha = .9; g.fillText(o.nm, lx + 52, y0 + H2 + 50); lx += mg.measureText(o.nm).width + 80; }); g.restore(); }
  } };
}
const SHB = {
  'rc-kicker': el => kickerB(txt(el)),
  'rc-hero': el => heroB(txt(el), el.classList.contains('sm') ? 128 : 156),
  'rc-big': el => tb(txt(el), el.classList.contains('sm') ? 230 : 310, 900, { lh: .95 }),
  'rc-title': el => tb(txt(el), 72, 800, { maxW: 900, lh: 1.15 }),
  'rc-sub': el => { const wide = el.classList.contains('wide'); return tb(txt(el), wide ? 48 : 42, 600, { alpha: .88, maxW: wide ? 900 : 860, lh: 1.38 }); },
  'rc-chip': el => chipB(txt(el)), 'rc-habit': habitB, 'rc-fromto': fromtoB, 'rc-card': cardB, 'rc-list': listB, 'rc-tiles': tilesB, 'rc-pills': pillsB,
  'rc-bars': barsB, 'rc-ringwrap': ringB, 'rc-dots': dotsB, 'rc-bar': barB, 'rc-cal': calB, 'rc-heat': heatB, 'rc-hl': heatLabelsB, 'rc-cats': catsB,
  'rc-day': dayB, 'rc-wp': wpB, 'rc-two': twoB, 'rc-awards': awardsB, 'rc-badges': badgesB, 'rc-notes': notesB, 'rc-sum': sumB, 'rc-line': lineB
};
function svgToImage(svg) {
  return new Promise(res => {
    let xml = svg.outerHTML;
    if (!/xmlns=/.test(xml.slice(0, 220))) xml = xml.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300" font-family="ui-rounded, -apple-system, Helvetica, Arial, sans-serif"');
    const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml);
  });
}
function cssGradient(g, W, H, deg, c1, c2) {
  const a = deg * Math.PI / 180, sx = Math.sin(a), sy = -Math.cos(a), len = Math.abs(W * sx) + Math.abs(H * sy), cx = W / 2, cy = H / 2;
  const gr = g.createLinearGradient(cx - sx * len / 2, cy - sy * len / 2, cx + sx * len / 2, cy + sy * len / 2); gr.addColorStop(0, c1); gr.addColorStop(1, c2); return gr;
}
async function renderSlideCanvas(slide, R) {
  const th = themeColors(), view = R.view;
  const doc = new DOMParser().parseFromString('<div id="r">' + slide.html + '</div>', 'text/html'), root = doc.getElementById('r');
  $$('.cnt', root).forEach(el => { el.textContent = (Number(el.dataset.n) || 0).toLocaleString() + (el.dataset.suf || ''); });
  $$('.rc-hint,.rc-btns', root).forEach(e => e.remove());
  SHARE_IMGS = new Map();
  await Promise.all($$('.rb svg', root).map(svg => svgToImage(svg).then(im => SHARE_IMGS.set(svg, im))));
  const blocks = [];
  Array.from(root.children).forEach(el => {
    const k = Object.keys(SHB).find(c => el.classList.contains(c));
    const b = k ? SHB[k](el) : (txt(el) ? tb(txt(el), 42, 600, { alpha: .88, maxW: 860, lh: 1.38 }) : null);
    if (b) blocks.push(b);
  });
  const GAP = 30, total = blocks.reduce((s, b) => s + b.h, 0) + GAP * Math.max(0, blocks.length - 1);
  const cv = document.createElement('canvas'); cv.width = SW; cv.height = SH; const g = cv.getContext('2d');
  // background (same gradient as the slide)
  const m = String(slide.bg).replace(/^linear-gradient\(/, '').replace(/\)\s*$/, '').match(/^(\d+)deg,\s*(.+?),\s*(.+)$/), col = c => { c = c.trim(); const v = /var\(--(h1|h2)\)/.exec(c); return v ? th[v[1]] : c; };
  g.fillStyle = m ? cssGradient(g, SW, SH, Number(m[1]), col(m[2]), col(m[3])) : th.h1; g.fillRect(0, 0, SW, SH);
  [[160, 300, 400], [SW - 100, SH * .52, 360], [SW * .3, SH - 120, 300]].forEach(b => { const rg = g.createRadialGradient(b[0], b[1], 0, b[0], b[1], b[2]); rg.addColorStop(0, 'rgba(255,255,255,.14)'); rg.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = rg; g.fillRect(0, 0, SW, SH); });
  // header: logo + word mark + tag
  fillRR(g, 56, 70, 64, 64, 18, 'rgba(255,255,255,.2)');
  g.save(); g.strokeStyle = '#fff'; g.lineWidth = 8; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(72, 103); g.lineTo(84, 115); g.lineTo(104, 91); g.stroke(); g.restore();
  xpText(g, 'Done', 138, 118, 46, 800, '#fff', 'left');
  const tag = view.toUpperCase() + ' RECAP'; setFont(g, 25, 800); const tw = g.measureText(tag).width + 44;
  fillRR(g, SW - 56 - tw, 72, tw, 56, 28, 'rgba(255,255,255,.2)'); xpText(g, tag, SW - 56 - tw / 2, 109, 25, 800, '#fff', 'center');
  // content, centered and scaled down if it's too tall
  const top = 230, avail = SH - 150 - top, s = Math.min(1, avail / Math.max(1, total)), y0 = top + (avail - total * s) / 2;
  g.save(); g.translate(SW / 2, y0); g.scale(s, s); g.translate(-SW / 2, 0);
  let y = 0; blocks.forEach(b => { b.draw(g, y); y += b.h + GAP; });
  g.restore();
  // footer
  xpText(g, 'Made with Done', 56, SH - 70, 30, 800, 'rgba(255,255,255,.85)', 'left');
  xpText(g, periodTitle(view, R.r), SW - 56, SH - 70, 30, 700, 'rgba(255,255,255,.7)', 'right');
  return cv;
}
async function shareSlide() {
  if (!rc.open || !rc.slides[rc.i]) return;
  let cv; try { cv = await renderSlideCanvas(rc.slides[rc.i], rc.R); } catch (e) { toast('Couldn’t make the picture'); return; }
  const R = rc.R, slug = R.view === 'year' ? R.r.start.slice(0, 4) : R.view === 'month' ? R.r.start.slice(0, 7) : R.r.start, idx = rc.i + 1;
  cv.toBlob(blob => {
    if (!blob) { toast('Couldn’t make the picture'); return; }
    showPhotoSheet(blob, 'Done-recap-' + R.view + '-' + slug + '-' + idx + '.png', 'Save this slide', 'Tap <b>Save to Photos</b>, then choose <b>Save Image</b> in the menu that appears.', true);
  }, 'image/png');
}

/* ============================================================
   MOOD & ENERGY (the card under the daily note)
   Required to finish a check-in (from settings.moodFrom on); optional on older days.
   ============================================================ */
const MOOD_WORDS = ['Rough', 'Low', 'Okay', 'Good', 'Great'];
const ENERGY_WORDS = ['Drained', 'Low', 'Steady', 'Good', 'Charged'];
const MOOD_COLORS = ['#ef5b6b', '#f08a4b', '#f2c14e', '#8fd16a', '#3ec78a'];
const ENERGY_COLORS = ['#8b8fd6', '#6aa0dc', '#4fbcd6', '#ffb648', '#ff8a3d'];
const rated = (k, kind) => { const r = state.days[k], v = r ? r[kind] : 0; return v >= 1 && v <= 5 ? v : null; };
const fmt1 = n => (Math.round(n * 10) / 10).toFixed(1);
const wordFor = (kind, v) => (kind === 'mood' ? MOOD_WORDS : ENERGY_WORDS)[clamp(Math.round(v), 1, 5) - 1];
const FACE_MOUTH = ['M8 16.2Q12 11.8 16 16.2', 'M8.6 15.4Q12 13.4 15.4 15.4', 'M8.6 14.6H15.4', 'M8.4 13.6Q12 16.6 15.6 13.6', 'M7.6 12.8Q12 19 16.4 12.8Z'];
function faceSVG(n) {
  return '<svg viewBox="0 0 24 24" aria-hidden="true"><circle class="bg" cx="12" cy="12" r="10.2"/><circle class="fd" cx="8.9" cy="9.6" r="1.25"/><circle class="fd" cx="15.1" cy="9.6" r="1.25"/><path class="ft' + (n === 5 ? ' fill' : '') + '" d="' + FACE_MOUTH[n - 1] + '"/></svg>';
}
function barsSVG(n) {
  let r = ''; for (let i = 0; i < 5; i++) { const h = 4 + i * 3.3; r += '<rect class="' + (i < n ? 'on' : '') + '" x="' + (3.4 + i * 3.8) + '" y="' + (20 - h) + '" width="2.8" height="' + h + '" rx="1.2"/>'; }
  return '<svg viewBox="0 0 24 24" aria-hidden="true">' + r + '</svg>';
}
const faceIcon = n => '<span class="fi" style="--rc:' + MOOD_COLORS[n - 1] + '" title="Mood: ' + MOOD_WORDS[n - 1] + '">' + faceSVG(n) + '</span>';
const barsIcon = n => '<span class="bi" style="--rc:' + ENERGY_COLORS[n - 1] + '" title="Energy: ' + ENERGY_WORDS[n - 1] + '">' + barsSVG(n) + '</span>';
function ratingBtn(kind, n, cur) {
  const sel = cur === n, words = kind === 'mood' ? MOOD_WORDS : ENERGY_WORDS, col = (kind === 'mood' ? MOOD_COLORS : ENERGY_COLORS)[n - 1];
  return '<button type="button" class="rate-b' + (sel ? ' sel' : '') + '" style="--rc:' + col + '" data-act="rate" data-kind="' + kind + '" data-v="' + n + '" aria-pressed="' + sel + '" aria-label="' + (kind === 'mood' ? 'Mood' : 'Energy') + ' ' + n + ' of 5, ' + words[n - 1] + '">' + (kind === 'mood' ? faceSVG(n) : barsSVG(n)) + '</button>';
}
function renderMood(k) {
  const rec = state.days[k] || {}, m = rec.mood || 0, e = rec.energy || 0, whose = k === todayKey() ? 'today' : 'that day', info = dayInfo(k);
  const required = info.need > 0, glow = required && info.answered === info.total && info.ratedN < info.need;   // lights up once the questions are done
  const row = (kind, label, cur, words) => '<div class="rate-row"><div class="rate-l"><span>' + label + '</span><em>' + (cur ? words[cur - 1] : '') + '</em></div><div class="rate-bs">' + [1, 2, 3, 4, 5].map(n => ratingBtn(kind, n, cur)).join('') + '</div></div>';
  $('#qmood').innerHTML = '<div class="mood-card' + (glow ? ' need' : '') + '"><div class="mc-h"><b>How did ' + whose + ' feel?</b><span class="' + (required ? 'req' : '') + '">' + (required ? 'Required' : 'Optional') + '</span></div>' + row('mood', 'Mood', m, MOOD_WORDS) + row('energy', 'Energy', e, ENERGY_WORDS) + '</div>';
}
function setRating(kind, v) {
  const before = dayInfo(viewKey), day = ensureDay(viewKey), cleared = day[kind] === v;
  if (cleared) delete day[kind]; else day[kind] = v;
  const after = dayInfo(viewKey);
  if (after.complete && !before.complete) { day.done = Date.now(); after.done = day.done; }
  if (!after.complete) day.done = null;
  save(); renderMood(viewKey); updateProgress(after, true);
  const sel = $('#qmood .rate-b.sel[data-kind="' + kind + '"]'); if (sel) sel.classList.add('pop');
  if (after.complete && !before.complete) {   // the last thing left was the rating: that finishes the check-in
    Sound.play('done'); burst(); toast('Check-in logged ✓'); onCompleted(viewKey); setTimeout(() => { const l = $('#qfoot .logged'); if (l) scrollInto(l, 'nearest'); }, 250);
  } else Sound.play(cleared ? 'clear' : 'tick');
}

/* ============================================================
   SPEED TOOLS (filter, jump, skip the rest)
   ============================================================ */
const icoFilter = '<svg viewBox="0 0 24 24"><path d="M4 6h16M7 12h10M10 18h4"/></svg>';
const icoSkipAll = '<svg viewBox="0 0 24 24"><path d="M5 5l7 7-7 7M13 5l7 7-7 7"/></svg>';
const icoDownArrow = '<svg viewBox="0 0 24 24"><path d="M12 5v14M6 13l6 6 6-6"/></svg>';
function renderTools(info) {
  const el = $('#qtools'), left = info.total - info.answered, needRate = info.need - info.ratedN;
  if (!info.total || (left === 0 && !ui.only)) el.innerHTML = '';
  else el.innerHTML = '<div class="tools"><button type="button" class="tool' + (ui.only ? ' on' : '') + '" data-act="toggleOnly" aria-pressed="' + ui.only + '">' + icoFilter + (ui.only ? 'Show all' : 'Unanswered') + (left && !ui.only ? ' <b>' + left + '</b>' : '') + '</button>' +
    (left ? '<button type="button" class="tool" data-act="skipRest">' + icoSkipAll + 'Skip the rest</button>' : '') + '</div>';
  const j = $('#jump');
  if (j) {
    const show = info.total > 0 && (left > 0 || needRate > 0);
    j.classList.toggle('show', show); j.disabled = !show;
    j.innerHTML = icoDownArrow + (left > 0 ? 'Next <em>' + left + '</em>' : 'Rate ' + (viewKey === todayKey() ? 'today' : 'this day'));
  }
}
function toggleOnly() { ui.only = !ui.only; Sound.play('tick'); renderCheckin('enter'); }
function jumpNext() {
  const sc = $('#checkinScroll'), rows = $$('#qlist .q').filter(r => !r.classList.contains('w') && !r.classList.contains('l') && !r.classList.contains('s'));
  if (!rows.length) {   // every question is answered: the rating card is what's left
    const c = $('#qmood .mood-card'); if (c) { scrollInto(c, 'center'); Sound.play('tick'); }
    return;
  }
  const top = sc.getBoundingClientRect().top, target = rows.find(r => r.getBoundingClientRect().top > top + 28) || rows[0];   // next one below the top of the screen, wrapping to the first
  sc.scrollTo({ top: Math.max(0, sc.scrollTop + (target.getBoundingClientRect().top - top) - 12), behavior: 'smooth' });
  target.classList.remove('flash'); void target.offsetWidth; target.classList.add('flash'); setTimeout(() => target.classList.remove('flash'), 1200);
  Sound.play('tick');
}
function skipRestAsk() {
  const info = dayInfo(viewKey), left = info.total - info.answered; if (left <= 0) return;
  confirmSheet('Skip the rest?', left + ' unanswered question' + (left === 1 ? '' : 's') + ' will be marked Skip (“doesn’t apply today”). Your score and streaks aren’t affected. You can still change any answer afterwards.' + (info.need ? ' You’ll still rate mood and energy to finish the check-in.' : ''), 'Skip ' + left, () => applySkipRest());
}
function applySkipRest() {
  const k = viewKey, before = dayInfo(k), day = ensureDay(k); let n = 0;
  before.qs.forEach(q => { if (!isAns(day.a[q.id])) { day.a[q.id] = 2; n++; } });
  if (!n) return;
  const after = dayInfo(k); if (after.complete && !before.complete) { day.done = Date.now(); after.done = day.done; }
  save();
  $$('#qlist .q').forEach(row => {
    const q = state.questions.find(x => x.id === row.dataset.id); if (!q) return; const v = day.a[q.id];
    row.className = 'q ' + rowCls(q, v); $$('.yb', row).forEach(b => { const bv = Number(b.dataset.a); b.className = ybCls(q, bv, v); b.setAttribute('aria-pressed', bv === v); });
  });
  updateProgress(after, true); renderMood(k);
  if (after.complete && !before.complete) { Sound.play('done'); burst(); toast(n + ' skipped · check-in logged ✓'); onCompleted(k); }
  else { Sound.play('skip'); if (!nudgeRating(after)) toast(n + ' skipped'); }
}

/* ============================================================
   BACKUP NUDGE
   ============================================================ */
const BACKUP_DAYS = 14;
function backupDue() {
  const s = state.settings; if (!s.backupNudge) return null;
  if (s.backupSnooze && Date.now() < s.backupSnooze) return null;
  const days = Object.keys(state.days).filter(k => Object.keys(state.days[k].a).length).length;
  if (days < 5) return null;   // brand-new installs don't get nagged
  if (!s.lastBackup) return { never: true, days };
  const age = Math.floor((Date.now() - s.lastBackup) / 864e5);
  return age >= BACKUP_DAYS ? { age, days } : null;
}
function renderBackupBanner() {
  const el = $('#qbackup'); if (!el) return; const d = backupDue();
  if (!d) { el.innerHTML = ''; return; }
  const sub = d.never ? 'No backup yet. Your data only lives on this phone.' : 'Last backup: ' + d.age + ' days ago. Your data only lives on this phone.';
  el.innerHTML = '<div class="banner bk"><div class="banner-main"><span class="rcc-ico"><svg viewBox="0 0 24 24" style="fill:none;stroke:#fff;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round"><path d="M12 15V4M7.5 8.5L12 4l4.5 4.5M5 14v5h14v-5"/></svg></span><span class="rcc-t"><b>Time for a backup</b><small>' + esc(sub) + '</small></span></div>' +
    '<button type="button" class="btn-pill" data-act="backupNow">Back up</button>' +
    '<button type="button" class="banner-x" data-act="backupX" aria-label="Remind me in a week"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>';
}

/* ============================================================
   MEMORIES ("a year ago today")
   ============================================================ */
function addMonths(k, n) {
  const d = parseKey(k), day = d.getDate(), t = new Date(d.getFullYear(), d.getMonth() + n, 1, 12), last = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate();
  t.setDate(Math.min(day, last)); return keyOf(t);
}
const MEM_OFFSETS = [['1 week', k => addDays(k, -7)], ['1 month', k => addMonths(k, -1)], ['3 months', k => addMonths(k, -3)], ['6 months', k => addMonths(k, -6)], ['1 year', k => addMonths(k, -12)], ['2 years', k => addMonths(k, -24)], ['3 years', k => addMonths(k, -36)]];
// nearest first; only days that actually have something to remember
function memoriesFor(k) {
  const out = [];
  MEM_OFFSETS.forEach(o => {
    const mk = o[1](k); if (mk >= k) return; const rec = state.days[mk]; if (!rec) return;
    const inf = dayInfo(mk), m = rated(mk, 'mood'), e = rated(mk, 'energy');
    if (!(inf.any || rec.note || m || e || rec.photo)) return;
    out.push({ k: mk, label: o[0], inf, note: rec.note || '', mood: m, energy: e, photo: !!rec.photo });
  });
  return out;
}
function renderMemory() { renderMemory0(); hydratePhotos($('#qmem')); }
const memIco = p => p.photo ? '<span class="rcc-ico thumb"><img data-ph="' + p.k + '" alt=""></span>' : '<span class="rcc-ico"><svg viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="15" rx="3"/><path d="M8 3v4M16 3v4M4 10h16"/></svg></span>';
function renderMemory0() {
  const el = $('#qmem'); if (!el) return;
  if (!state.settings.memories || state.settings.memHidden === viewKey) { el.innerHTML = ''; return; }
  const mems = memoriesFor(viewKey); if (!mems.length) { el.innerHTML = ''; return; }
  const pick = mems.slice().reverse().find(m => m.note) || mems[mems.length - 1], isToday = viewKey === todayKey();
  const clip = s => s.length > 90 ? s.slice(0, 87) + '…' : s;
  const sub = pick.note ? '“' + clip(pick.note) + '”' : (pick.inf.any ? pct(pick.inf.score) + '% of habits won' : 'You rated that day') + (pick.mood ? ' · mood ' + MOOD_WORDS[pick.mood - 1].toLowerCase() : '');
  el.innerHTML = '<div class="mem"><button type="button" class="mem-main" data-act="memOpen">' + memIco(pick) + '<span class="rcc-t"><b>' + pick.label + (isToday ? ' ago today' : ' earlier') + '</b><small>' + esc(sub) + '</small></span>' +
    (mems.length > 1 ? '<span class="mem-more">+' + (mems.length - 1) + ' more</span>' : '') + '</button>' +
    '<button type="button" class="banner-x" data-act="memX" aria-label="Hide memories for this day"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>';
}
function memoryRow(m, isToday) {
  const d = parseKey(m.k);
  return '<button type="button" class="mem-row" data-act="memGo" data-day="' + m.k + '"><div class="mem-h"><b>' + m.label + (isToday ? ' ago' : ' earlier') + '</b><span>' + WEEKDAYS[d.getDay()].slice(0, 3) + ', ' + fmtDate(m.k, true) + '</span></div>' +
    (m.photo ? '<img class="mem-img" data-ph="' + m.k + '" alt="">' : '') + '<div class="mem-pills">' + (m.inf.any ? '<span class="pill">' + pct(m.inf.score) + '% won</span>' : '') + (m.mood ? faceIcon(m.mood) : '') + (m.energy ? barsIcon(m.energy) : '') + '</div>' +
    (m.note ? '<p>' + esc(m.note) + '</p>' : '') + '</button>';
}
function memoryOpen() { memoryOpen0(); hydratePhotos($('#sheets')); }
function memoryOpen0() {
  const mems = memoriesFor(viewKey); if (!mems.length) return; const isToday = viewKey === todayKey();
  openSheet('<h2>On this day</h2><p class="sub">' + (isToday ? 'Looking back from today. Tap a day to open it.' : 'Looking back from ' + esc(fmtDate(viewKey, true)) + '. Tap a day to open it.') + '</p><div class="mem-list">' + mems.slice().reverse().map(m => memoryRow(m, isToday)).join('') + '</div><div class="btns"><button type="button" class="btn" data-act="closeSheet">Close</button></div>');
}

/* ============================================================
   SEARCH (your notes, with a mood filter)
   ============================================================ */
const fs = { open: false, q: '', mood: 'all', limit: 40 };
const icoSearch = '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>';
const FD_CHIPS = [['all', 'All'], ['good', 'Good', 5], ['okay', 'Okay', 3], ['rough', 'Rough', 1]];
function openFind() {
  fs.open = true; fs.q = ''; fs.mood = 'all'; fs.limit = 40;
  const el = $('#find');
  el.innerHTML = '<div class="fd-top"><div class="fd-field">' + icoSearch + '<input id="fdIn" type="search" enterkeyhint="search" placeholder="Search your notes" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="Search your notes"><button type="button" class="fd-clear" data-act="fdClear" aria-label="Clear search"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div><button type="button" class="fd-cancel" data-act="fdClose">Cancel</button></div>' +
    '<div class="fd-chips" id="fdChips"></div><div class="fd-scroll" id="fdRes"></div>';
  renderFindChips(); renderFindResults();
  el.classList.add('open');
  const inp = $('#fdIn'); if (inp) inp.focus();
  setTimeout(() => { const i2 = $('#fdIn'); if (fs.open && i2 && document.activeElement !== i2) i2.focus(); }, 90);
  Sound.play('tick');
}
function closeFind() {
  fs.open = false; $('#find').classList.remove('open');
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
}
function renderFindChips() {
  const c = $('#fdChips'); if (!c) return;
  c.innerHTML = FD_CHIPS.map(ch => '<button type="button" class="fd-chip' + (fs.mood === ch[0] ? ' on' : '') + '" data-act="fdChip" data-v="' + ch[0] + '" aria-pressed="' + (fs.mood === ch[0]) + '">' + (ch[2] ? faceIcon(ch[2]) : '') + ch[1] + '</button>').join('');
}
const findWords = () => fs.q.toLowerCase().split(/\s+/).filter(Boolean);
function findResults() {
  const words = findWords(), out = [];
  Object.keys(state.days).sort().reverse().forEach(k => {
    const rec = state.days[k], note = rec.note || '', m = rated(k, 'mood');
    if (fs.mood !== 'all') { if (m == null) return; if (fs.mood === 'good' && m < 4) return; if (fs.mood === 'okay' && m !== 3) return; if (fs.mood === 'rough' && m > 2) return; }
    if (words.length) { const low = note.toLowerCase(); if (!note || !words.every(w => low.includes(w))) return; }
    else if (!note && fs.mood === 'all') return;   // no search and no filter: just list the days you wrote something
    out.push(k);
  });
  return out;
}
function highlight(text, words) {
  if (!words.length) return esc(text);
  const re = new RegExp('(' + words.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')', 'gi');
  return text.split(re).map((p, i) => i % 2 ? '<mark>' + esc(p) + '</mark>' : esc(p)).join('');
}
function findItem(k, words) {
  const rec = state.days[k], inf = dayInfo(k), d = parseKey(k), m = rated(k, 'mood'), e = rated(k, 'energy'), note = rec.note || '';
  return '<button type="button" class="fd-item" data-act="fdGo" data-day="' + k + '"><div class="fd-h"><b>' + WEEKDAYS[d.getDay()].slice(0, 3) + ', ' + fmtDate(k, true) + '</b>' + (inf.any ? '<span class="pill">' + pct(inf.score) + '%</span>' : '') + (m ? faceIcon(m) : '') + (e ? barsIcon(e) : '') + (rec.wx ? '<span class="pill">' + wxInfo(rec.wx).emoji + ' ' + fmtTemp(rec.wx.t) + '</span>' : '') + '</div>' +
    (rec.photo ? '<img class="fd-img" data-ph="' + k + '" alt="">' : '') + (note ? '<p>' + highlight(note, words) + '</p>' : '<p class="none">No note</p>') + '</button>';
}
function renderFindResults() { renderFindResults0(); hydratePhotos($('#fdRes')); }
function renderFindResults0() {
  const box = $('#fdRes'); if (!box) return;
  const keys = findResults(), words = findWords(), filtered = !!fs.q.trim() || fs.mood !== 'all';
  if (!keys.length) {
    box.innerHTML = '<div class="empty"><b>' + (filtered ? 'Nothing matches' : 'No notes yet') + '</b>' + (filtered ? 'Try a different word or filter.' : 'Write a note at the bottom of the Check-In and it’ll show up here.') + '</div>'; return;
  }
  const shown = keys.slice(0, fs.limit);
  box.innerHTML = '<div class="fd-count">' + keys.length + ' result' + (keys.length === 1 ? '' : 's') + '</div>' + shown.map(k => findItem(k, words)).join('') +
    (keys.length > shown.length ? '<button type="button" class="btn sm" data-act="fdMore">Show more</button>' : '');
}

/* ============================================================
   SELFIE OF THE DAY (optional, at the end of the check-in)
   Photos are too big for localStorage, so they live in IndexedDB on the phone.
   They're shrunk to about 1000 px JPEGs (roughly 100 KB each) and travel inside
   "Export backup file". Each day only records a tiny "has a selfie" flag.
   ============================================================ */
const Photos = {
  mem: new Map(), db: null, _p: null, full: false,
  open() {
    if (this.db) return Promise.resolve(this.db);
    if (!persist || !window.indexedDB) return Promise.resolve(null);
    if (this._p) return this._p;
    this._p = new Promise(res => {
      try {
        const up = rq => { rq.onupgradeneeded = () => { if (!rq.result.objectStoreNames.contains('p')) rq.result.createObjectStore('p'); }; rq.onerror = rq.onblocked = () => res(null); };
        const rq = indexedDB.open('done-photos'); up(rq);   // no version number: works whatever version the phone already has
        rq.onsuccess = () => {
          const db = rq.result;
          if (db.objectStoreNames.contains('p')) { this.db = db; res(db); return; }
          const v = db.version + 1; db.close();   // an empty database with no photo shelf: add the shelf
          const r2 = indexedDB.open('done-photos', v); up(r2); r2.onsuccess = () => { this.db = r2.result; res(this.db); };
        };
      } catch (e) { res(null); }
    });
    return this._p;
  },
  run(mode, fn) {
    return this.open().then(db => !db ? undefined : new Promise(res => {
      let out;
      try { const t = db.transaction('p', mode); out = fn(t.objectStore('p')); t.oncomplete = () => res(out && 'result' in out ? out.result : true); t.onerror = t.onabort = () => res(undefined); }
      catch (e) { res(undefined); }
    }));
  },
  async get(k) {
    if (this.mem.has(k)) return this.mem.get(k);
    const r = await this.run('readonly', s => s.get(k));
    if (typeof r === 'string') { this.mem.set(k, r); return r; }
    return null;
  },
  async put(k, url) { this.mem.set(k, url); const ok = await this.run('readwrite', s => { s.put(url, k); }); return ok === true || !persist; },
  async putMany(map) { Object.keys(map).forEach(k => this.mem.set(k, map[k])); const ok = await this.run('readwrite', s => { Object.keys(map).forEach(k => s.put(map[k], k)); }); return ok === true || !persist; },
  async del(k) { this.mem.delete(k); await this.run('readwrite', s => { s.delete(k); }); },
  async clear() { this.mem.clear(); this.full = false; await this.run('readwrite', s => { s.clear(); }); },
  async keys() { const set = new Set(this.mem.keys()); const r = await this.run('readonly', s => s.getAllKeys()); if (Array.isArray(r)) r.forEach(k => set.add(k)); return set; },
  async all() {
    if (!this.full) {
      const vals = await this.run('readonly', s => s.getAll()), ks = await this.run('readonly', s => s.getAllKeys());
      if (Array.isArray(vals) && Array.isArray(ks)) ks.forEach((k, i) => { if (typeof vals[i] === 'string' && !this.mem.has(k)) this.mem.set(k, vals[i]); });
      this.full = true;
    }
    const out = {}; this.mem.forEach((u, k) => { out[k] = u; }); return out;
  },
  warm() { return this.all().catch(() => {}); },
  clean(o) {
    const out = {}; if (!o || typeof o !== 'object') return out;
    Object.keys(o).forEach(k => { const u = o[k]; if (/^\d{4}-\d{2}-\d{2}$/.test(k) && typeof u === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(u)) out[k] = u; });
    return out;
  },
  // make every day's "has a selfie" flag match the photos actually stored
  async syncFlags() {
    const ks = await this.keys();
    Object.keys(state.days).forEach(k => { if (state.days[k].photo && !ks.has(k)) delete state.days[k].photo; });
    ks.forEach(k => { if (/^\d{4}-\d{2}-\d{2}$/.test(k)) ensureDay(k).photo = true; });
    save();
  }
};
const countSelfies = () => Object.keys(state.days).filter(k => state.days[k].photo).length;
function selfieMeta() {
  const n = countSelfies();
  return n ? 'You have <b style="color:var(--text)">' + n + ' selfie' + (n === 1 ? '' : 's') + '</b> saved on this phone. “Export backup file” includes them; Copy and Paste backups don’t. ' : 'Selfies are included when you export a backup file. ';
}
// bring photos in from a backup. replace = wipe what's here first (only when the backup actually has selfies)
async function importPhotos(map, replace) {
  const n = Object.keys(map || {}).length;
  if (replace && n) await Photos.clear();
  if (n) await Photos.putMany(map);
  await Photos.syncFlags();
  return n;
}
function dataUrlToBlob(u) {
  const i = u.indexOf(','), head = u.slice(5, i), bin = atob(u.slice(i + 1)), arr = new Uint8Array(bin.length);
  for (let j = 0; j < bin.length; j++) arr[j] = bin.charCodeAt(j);
  return new Blob([arr], { type: head.split(';')[0] || 'image/jpeg' });
}
function shrinkImage(file, max, q) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file), im = new Image();
    im.onload = () => {
      try {
        const nw = im.naturalWidth || im.width, nh = im.naturalHeight || im.height, sc = Math.min(1, max / Math.max(nw, nh)), w = Math.max(1, Math.round(nw * sc)), h = Math.max(1, Math.round(nh * sc));
        const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d');
        g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(im, 0, 0, w, h);
        res(cv.toDataURL('image/jpeg', q));
      } catch (e) { rej(e); } finally { URL.revokeObjectURL(url); }
    };
    im.onerror = () => { URL.revokeObjectURL(url); rej(new Error('bad image')); };
    im.src = url;
  });
}
const ph = { target: null };
const icoCamera = '<svg viewBox="0 0 24 24"><path d="M4 8.5A2.5 2.5 0 016.5 6h1.2l1.1-1.6A1.5 1.5 0 0110 3.8h4a1.5 1.5 0 011.2.6L16.3 6h1.2A2.5 2.5 0 0120 8.5v8a2.5 2.5 0 01-2.5 2.5h-11A2.5 2.5 0 014 16.5z"/><circle cx="12" cy="12.5" r="3.4"/></svg>';
function hydratePhotos(root) {
  $$('[data-ph]', root || document).forEach(im => { const k = im.dataset.ph; Photos.get(k).then(u => { if (u && im.isConnected) im.src = u; }); });
}
function renderPhoto(k) {
  const el = $('#qphoto'); if (!el) return;
  const has = !!(state.days[k] && state.days[k].photo), whose = k === todayKey() ? 'today' : 'that day';
  el.innerHTML = '<div class="photo-card"><div class="ph-h"><b>Selfie of the day</b><span>Optional</span></div>' + (has
    ? '<button type="button" class="ph-img" data-act="phView" aria-label="View selfie"><img data-ph="' + k + '" alt="Your selfie"></button><div class="btns two"><button type="button" class="btn" data-act="phCam">' + icoCamera + 'Retake</button><button type="button" class="btn danger" data-act="phRemove">Remove</button></div>'
    : '<div class="ph-empty">' + icoCamera + '<span>A photo to remember ' + whose + ' by. Totally optional.</span></div><div class="btns two"><button type="button" class="btn primary" data-act="phCam">' + icoCamera + 'Take selfie</button><button type="button" class="btn" data-act="phPick">Choose photo</button></div>') + '</div>';
  if (has) hydratePhotos(el);
}
async function phHandle(file, k) {
  if (!file || !k) return;
  try {
    const url = await shrinkImage(file, 1000, 0.78), ok = await Photos.put(k, url);
    ensureDay(k).photo = true; save();
    toast(ok ? 'Selfie saved' : 'Saved for now, but this browser won’t keep it'); Sound.play('add');
  } catch (e) { toast('Couldn’t read that photo'); return; }
  if (tab === 'checkin' && viewKey === k) { renderPhoto(k); setTimeout(() => { const c = $('#qphoto .photo-card'); if (c) scrollInto(c, 'nearest'); }, 120); }
}
async function phView(k) {
  const u = await Photos.get(k); if (!u) { toast('That selfie isn’t on this phone'); return; }
  const d = parseKey(k); showPhotoSheet(dataUrlToBlob(u), 'Done-selfie-' + k + '.jpg', 'Selfie · ' + WEEKDAYS[d.getDay()].slice(0, 3) + ', ' + fmtDate(k, true), 'Tap <b>Save to Photos</b> to keep a copy in your library.', true);
}
function phRemoveAsk(k) {
  confirmSheet('Remove this selfie?', 'It’s deleted from this phone. If it’s in a backup file you exported earlier, it stays there.', 'Remove selfie', async () => {
    await Photos.del(k); if (state.days[k]) delete state.days[k].photo; save(); Sound.play('remove'); toast('Selfie removed');
    if (tab === 'checkin' && viewKey === k) renderPhoto(k);
  }, true);
}
[['#phCamIn'], ['#phPickIn']].forEach(a => $(a[0]).addEventListener('change', e => { const f = e.target.files && e.target.files[0]; e.target.value = ''; phHandle(f, ph.target || viewKey); ph.target = null; }));

/* ============================================================
   STREAK FREEZES
   Earn one freeze for every 7 full check-ins in a row (hold up to 2, start with 1).
   If you miss day(s), freezes cover the gap automatically, but only when you have
   enough to cover the WHOLE gap, so a freeze is never wasted on a streak that breaks anyway.
   Everything is re-computed from your check-in history, so nothing extra is stored and
   finishing a missed day later simply gives the freeze back.
   ============================================================ */
const FREEZE_CAP = 2, FREEZE_EVERY = 7;
function scanStreak() {
  const st = state.settings, on = st.freezes !== false, from = st.freezeFrom || '2000-01-01', first = firstDataKey(), today = todayKey();
  const out = { cur: 0, best: 0, bank: on ? 1 : 0, credit: 0, earned: 0, used: 0, frozen: {}, frozenList: [], runAt: {} };
  if (!first) return out;
  const keys = rangeKeys(first, today), comp = {}; keys.forEach(k => { comp[k] = dayInfo(k).complete; });
  let run = 0, credit = 0, bank = out.bank;
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (comp[k]) {
      run++; credit++; out.best = Math.max(out.best, run); out.runAt[k] = run;
      if (on && k >= from && credit >= FREEZE_EVERY) { credit = 0; if (bank < FREEZE_CAP) { bank++; out.earned++; } }
      continue;
    }
    if (k === today) { out.runAt[k] = run; continue; }   // today isn't over yet
    let j = i; while (j < keys.length && keys[j] !== today && !comp[keys[j]]) j++;   // the whole run of missed days
    const gap = j - i;
    if (on && k >= from && run > 0 && gap <= bank) {
      for (let m = i; m < j; m++) { out.frozen[keys[m]] = 1; out.frozenList.push(keys[m]); out.runAt[keys[m]] = run; }
      bank -= gap; out.used += gap;
    } else { for (let m = i; m < j; m++) out.runAt[keys[m]] = 0; run = 0; credit = 0; }
    i = j - 1;
  }
  out.cur = run; out.bank = bank; out.credit = credit;
  return out;
}
function frzSheet() {
  const sc = scanStreak(), on = state.settings.freezes !== false;
  const recent = sc.frozenList.slice(-5).reverse().map(k => '<div class="mv-row"><i style="--c:#7fd4ff"></i><span>' + esc(WEEKDAYS[parseKey(k).getDay()] + ', ' + fmtDate(k, true)) + '<small>A freeze covered this day</small></span><b>❄️</b></div>').join('');
  openSheet('<h2>Streak freezes</h2><p class="sub">' + (on ? 'A freeze protects your streak when you miss a day. They kick in on their own.' : 'Streak freezes are off. Turn them on in Settings.') + '</p>' +
    '<div class="frz-big"><span>❄️</span><b>' + sc.bank + '</b><small>of ' + FREEZE_CAP + ' in your bank</small></div>' +
    (on ? '<div class="hrow" style="--c:#7fd4ff;--w:' + Math.round(sc.credit / FREEZE_EVERY * 100) + '%"><div class="hn"><i></i><span>Next freeze</span></div><div class="hp">' + sc.credit + '/' + FREEZE_EVERY + ' check-ins</div><div class="tr"><i></i></div></div>' : '') +
    '<div class="tg-h">How it works</div><div class="meta" style="margin-top:0">• Earn 1 freeze for every ' + FREEZE_EVERY + ' full check-ins in a row.<br>• Hold up to ' + FREEZE_CAP + '. You start with 1.<br>• Miss a day and a freeze covers it automatically, but only if you have enough to cover every missed day in a row. Otherwise the streak resets and your freezes are kept.<br>• Finish a covered day later and you get the freeze back.</div>' +
    (recent ? '<div class="tg-h">Recently used</div>' + recent : '') +
    '<div class="btns"><button type="button" class="btn" data-act="closeSheet">Got it</button></div>');
}

/* ============================================================
   COMEBACK MODE
   Been away 2+ days? Offer a lighter check-in: your 5 easiest habits + how you feel.
   It counts as a full check-in (and restarts your streak), with no guilt.
   ============================================================ */
function lastCompleteBefore(k) {
  const ks = Object.keys(state.days).filter(x => x < k).sort().reverse();
  for (const x of ks) if (dayInfo(x).complete) return x;
  return null;
}
function easiestHabits(n) {
  const today = todayKey(), keys = rangeKeys(addDays(today, -90), addDays(today, -1)), act = state.questions.filter(q => isActive(q) && applies(q, today));
  const rates = {}; habitRates(keys).forEach(o => { rates[o.q.id] = o; });
  const ranked = act.map((q, i) => ({ q, i, o: rates[q.id] })).filter(x => x.o && x.o.a >= 5).sort((a, b) => b.o.rate - a.o.rate || b.o.a - a.o.a).map(x => x.q);
  const pick = ranked.slice(0, n); act.forEach(q => { if (pick.length < n && !pick.includes(q)) pick.push(q); });
  return act.filter(q => pick.includes(q)).map(q => q.id);   // keep the usual time-of-day order
}
function comebackOffer() {
  const t = todayKey(); if (viewKey !== t || state.settings.cbDismiss === t) return null;
  const d = state.days[t]; if (d && d.cb) return null;
  if (dayInfo(t).answered > 0) return null;
  if (state.questions.filter(isActive).length < 8) return null;
  if (Object.keys(state.days).filter(x => x < t && dayInfo(x).complete).length < 7) return null;
  const last = lastCompleteBefore(t); if (!last) return null;
  const missed = diffDays(t, last) - 1; return missed >= 2 ? { missed, last } : null;
}
function cbStart() {
  const t = todayKey(), ids = easiestHabits(5); if (!ids.length) return;
  ensureDay(t).cb = ids; save(); Sound.play('add'); toast('Comeback check-in: just ' + ids.length + ' questions today'); renderCheckin('enter');
}
function cbEnd() {
  const d = state.days[viewKey]; if (!d || !d.cb) return;
  delete d.cb; if (!dayInfo(viewKey).complete) d.done = null;
  save(); Sound.play('tick'); renderCheckin('enter');
}

/* ============================================================
   STATUS STRIP (streak + freezes + comeback + weather prompts)
   ============================================================ */
function renderStatus() {
  const el = $('#qstatus'); if (!el) return;
  const k = viewKey, today = todayKey(), sc = scanStreak(), on = state.settings.freezes !== false, d = state.days[k];
  ui.earned = sc.earned;
  if (state.settings.weather && k === today && !ui.wxWarm) { ui.wxWarm = true; getPosition().catch(() => {}); }   // lets the iPhone ask for location now, not in the middle of the finish celebration
  let h = '<div class="schips"><button type="button" class="schip" data-act="frzInfo"><span>🔥</span><b>' + sc.cur + '</b> day streak</button>' +
    (on ? '<button type="button" class="schip" data-act="frzInfo"><span>❄️</span><b>' + sc.bank + '</b> freeze' + (sc.bank === 1 ? '' : 's') + '</button>' : '') + '</div>';
  if (sc.frozen[k]) h += '<div class="cb-card frz-note"><div class="cb-t"><span>❄️</span><div><b>A freeze covered this day</b><small>Your streak is safe. Finish this check-in now and the freeze goes back in your bank.</small></div></div></div>';
  if (d && d.cb) h += '<div class="cb-card cb-on"><div class="cb-t"><span>🌱</span><div><b>Comeback check-in</b><small>Just ' + d.cb.length + ' questions ' + (k === today ? 'today' : 'on this day') + '. It still counts as a full check-in.</small></div></div><button type="button" class="btn sm" data-act="cbEnd">Do the full list instead</button></div>';
  const off = comebackOffer();
  if (off) h += '<div class="cb-card"><div class="cb-t"><span>🌱</span><div><b>Welcome back</b><small>It’s been ' + off.missed + ' days since your last check-in. No guilt, no lecture.</small></div></div><p>Start light: your 5 easiest habits plus how you feel. It counts as a full check-in today and restarts your streak.</p><div class="btns two"><button type="button" class="btn primary" data-act="cbStart">Lighter check-in</button><button type="button" class="btn" data-act="cbSkip">Full check-in</button></div></div>';
  if (!off && !(d && d.cb) && !state.settings.weather && !state.settings.wxAsked && k === today && Object.keys(state.days).filter(x => Object.keys(state.days[x].a).length).length >= 3)
    h += '<div class="cb-card"><div class="cb-t"><span>🌤️</span><div><b>Log the weather?</b><small>When you finish a check-in, Done can note the temperature and conditions where you are. It needs your location.</small></div></div><div class="btns two"><button type="button" class="btn primary" data-act="wxOn">Turn on</button><button type="button" class="btn" data-act="wxLater">Not now</button></div></div>';
  el.innerHTML = h;
}
// everything that happens the moment a check-in becomes complete
function onCompleted(k) {
  const before = ui.earned == null ? 0 : ui.earned;
  checkMilestones(true);
  const sc = scanStreak();
  if (sc.earned > before) setTimeout(() => toast('❄️ You earned a streak freeze'), 2600);
  ui.earned = sc.earned; renderStatus();
  captureWeather(k);
}

/* ============================================================
   WEATHER — noted at the moment you finish a check-in, where you are
   Primary: Open-Meteo (free, no key, no account). Backup (U.S. only): the National Weather
   Service API (weather.gov), the U.S. government's free public weather service.
   Stored in °C / km/h and shown in your chosen units.
   ============================================================ */
const WMO = {
  0: ['Clear', '☀️', '🌙', 'clear'], 1: ['Mostly clear', '🌤️', '🌙', 'clear'], 2: ['Partly cloudy', '⛅', '☁️', 'cloud'], 3: ['Overcast', '☁️', '☁️', 'cloud'],
  45: ['Fog', '🌫️', '🌫️', 'fog'], 48: ['Freezing fog', '🌫️', '🌫️', 'fog'],
  51: ['Light drizzle', '🌦️', '🌧️', 'rain'], 53: ['Drizzle', '🌦️', '🌧️', 'rain'], 55: ['Heavy drizzle', '🌧️', '🌧️', 'rain'], 56: ['Freezing drizzle', '🌧️', '🌧️', 'rain'], 57: ['Freezing drizzle', '🌧️', '🌧️', 'rain'],
  61: ['Light rain', '🌦️', '🌧️', 'rain'], 63: ['Rain', '🌧️', '🌧️', 'rain'], 65: ['Heavy rain', '🌧️', '🌧️', 'rain'], 66: ['Freezing rain', '🌧️', '🌧️', 'rain'], 67: ['Freezing rain', '🌧️', '🌧️', 'rain'],
  71: ['Light snow', '🌨️', '🌨️', 'snow'], 73: ['Snow', '❄️', '❄️', 'snow'], 75: ['Heavy snow', '❄️', '❄️', 'snow'], 77: ['Snow grains', '🌨️', '🌨️', 'snow'],
  80: ['Light showers', '🌦️', '🌧️', 'rain'], 81: ['Showers', '🌧️', '🌧️', 'rain'], 82: ['Heavy showers', '🌧️', '🌧️', 'rain'], 85: ['Snow showers', '🌨️', '🌨️', 'snow'], 86: ['Heavy snow showers', '❄️', '❄️', 'snow'],
  95: ['Thunderstorm', '⛈️', '⛈️', 'storm'], 96: ['Thunderstorm with hail', '⛈️', '⛈️', 'storm'], 99: ['Severe thunderstorm', '⛈️', '⛈️', 'storm']
};
const WXG = { clear: ['Clear', '☀️', '#ffc93c'], cloud: ['Cloudy', '☁️', '#9aa1c9'], fog: ['Fog', '🌫️', '#8fa3b0'], rain: ['Rain', '🌧️', '#4fa8ff'], snow: ['Snow', '❄️', '#9fe3ff'], storm: ['Storms', '⛈️', '#a78bfa'] };
function wxRow(c) { if (WMO[c]) return WMO[c]; const keys = Object.keys(WMO).map(Number).sort((a, b) => a - b); let best = 0; keys.forEach(x => { if (x <= c) best = x; }); return WMO[best]; }
const wxGroup = c => wxRow(Number(c) || 0)[3];
function wxInfo(w) { const r = wxRow(Number(w.c) || 0); return { label: r[0], emoji: w.d === 0 ? r[2] : r[1], group: r[3] }; }
const wxMetric = () => state.settings.units === 'C';
const r1 = v => v == null || !Number.isFinite(Number(v)) ? null : Math.round(Number(v) * 10) / 10;
const fmtTemp = c => c == null ? '–' : Math.round(wxMetric() ? c : c * 9 / 5 + 32) + '°';
const fmtTempU = c => c == null ? '–' : Math.round(wxMetric() ? c : c * 9 / 5 + 32) + '°' + (wxMetric() ? 'C' : 'F');
const fmtWind = k => k == null ? '–' : wxMetric() ? Math.round(k) + ' km/h' : Math.round(k * 0.621371) + ' mph';
const wxUi = {};
const wxMini = (k, abs) => { const w = state.days[k] && state.days[k].wx; return w ? '<i class="wxm' + (abs ? ' abs' : '') + '">' + wxInfo(w).emoji + '</i>' : ''; };

// plain GET requests with no custom headers, so the browser never needs a CORS pre-flight
async function fetchJson(url, ms) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms || 9000);
  try { const res = await fetch(url, { signal: ac.signal }); if (!res.ok) throw new Error('HTTP ' + res.status); return await res.json(); }
  finally { clearTimeout(t); }
}
function getPosition() {
  return new Promise((res, rej) => {
    if (!navigator.geolocation) return rej({ code: 0 });
    navigator.geolocation.getCurrentPosition(p => res(p.coords), e => rej(e), { enableHighAccuracy: false, timeout: 12000, maximumAge: 60000 });
  });
}
const OM_VARS = 'temperature_2m,apparent_temperature,relative_humidity_2m,is_day,precipitation,weather_code,wind_speed_10m';
async function wxOpenMeteo(lat, lon, at) {
  const base = 'https://api.open-meteo.com/v1/forecast?latitude=' + lat.toFixed(4) + '&longitude=' + lon.toFixed(4) + '&timezone=auto';
  const pack = c => ({ t: c.temperature_2m, f: c.apparent_temperature, h: c.relative_humidity_2m, d: c.is_day, p: c.precipitation, c: c.weather_code, w: c.wind_speed_10m, s: 'om' });
  if (!at) {
    const j = await fetchJson(base + '&current=' + OM_VARS), c = j && j.current;
    if (!c || c.temperature_2m == null) throw new Error('no data'); return pack(c);
  }
  // a reading for a moment that has already passed: the closest hour
  const days = Math.min(92, Math.max(1, Math.ceil((Date.now() - at) / 864e5) + 1));
  const j = await fetchJson(base + '&hourly=' + OM_VARS + '&past_days=' + days + '&forecast_days=1'), hr = j && j.hourly;
  if (!hr || !hr.time) throw new Error('no data');
  const key = new Date(at + (j.utc_offset_seconds || 0) * 1000).toISOString().slice(0, 13) + ':00', i = hr.time.indexOf(key);
  if (i < 0 || hr.temperature_2m[i] == null) throw new Error('no hour');
  const c = {}; Object.keys(hr).forEach(n => { if (n !== 'time') c[n] = hr[n][i]; }); return pack(c);
}
function nwsCode(t) {
  t = String(t || '').toLowerCase();
  if (/thunder/.test(t)) return 95; if (/snow|flurr|sleet|blizzard/.test(t)) return 73; if (/freezing rain|ice/.test(t)) return 66;
  if (/drizzle/.test(t)) return 53; if (/rain|shower/.test(t)) return 63; if (/fog|mist|haze|smoke/.test(t)) return 45;
  if (/overcast|mostly cloudy/.test(t)) return 3; if (/partly|cloud/.test(t)) return 2; if (/mostly clear|mostly sunny|fair/.test(t)) return 1; return 0;
}
async function wxNWS(lat, lon) {
  const p = await fetchJson('https://api.weather.gov/points/' + lat.toFixed(4) + ',' + lon.toFixed(4), 9000);
  const su = p && p.properties && p.properties.observationStations; if (!su) throw new Error('no stations');
  const sl = await fetchJson(su, 9000), feats = ((sl && sl.features) || []).slice(0, 3);
  for (const f of feats) {
    try {
      const o = await fetchJson('https://api.weather.gov/stations/' + f.properties.stationIdentifier + '/observations/latest', 9000), q = o && o.properties;
      if (!q || !q.temperature || q.temperature.value == null) continue;
      const feels = q.heatIndex && q.heatIndex.value != null ? q.heatIndex.value : q.windChill && q.windChill.value != null ? q.windChill.value : q.temperature.value, hr = new Date().getHours();
      return { t: q.temperature.value, f: feels, h: q.relativeHumidity && q.relativeHumidity.value != null ? Math.round(q.relativeHumidity.value) : null, d: hr >= 6 && hr < 19 ? 1 : 0, p: 0, c: nwsCode(q.textDescription), w: q.windSpeed && q.windSpeed.value != null ? q.windSpeed.value : null, s: 'nws' };
    } catch (e) { /* try the next station */ }
  }
  throw new Error('no observation');
}
async function fetchWeather(lat, lon, at) {
  try { return await wxOpenMeteo(lat, lon, at); }
  catch (e) {
    const us = lat >= 17 && lat <= 72 && lon <= -64 && lon >= -180;   // the National Weather Service covers the U.S. and its territories
    if (us && !at) return await wxNWS(lat, lon);
    throw e;
  }
}
function packWx(w, lat, lon, at, approx) {
  return { t: r1(w.t), f: r1(w.f != null ? w.f : w.t), c: Number(w.c) || 0, d: w.d === 0 ? 0 : 1, h: w.h == null ? null : Math.round(w.h), w: r1(w.w), p: r1(w.p), at, loc: [Math.round(lat * 1000) / 1000, Math.round(lon * 1000) / 1000], a: approx ? 1 : 0, s: w.s === 'nws' ? 'nws' : 'om' };
}
function wxWindowOk(k) {   // only for a check-in finished on its own day (or before 5 AM the next morning)
  const [y, m, d] = k.split('-').map(Number), s = new Date(y, m - 1, d).getTime(), n = Date.now(); return n >= s && n < s + 29 * 36e5;
}
function wxPaint(k) { if (tab === 'checkin' && k === viewKey) renderWx(k); }
async function captureWeather(k) {
  if (!state.settings.weather || !wxWindowOk(k)) return;
  const d = ensureDay(k), at = d.done || Date.now();
  wxUi[k] = { s: 'loading' }; wxPaint(k);
  let pos; try { pos = await getPosition(); } catch (e) { wxUi[k] = { s: e && e.code === 1 ? 'denied' : 'nopos' }; wxPaint(k); return; }
  await wxFinish(k, pos.latitude, pos.longitude, at, null);
}
async function wxFinish(k, lat, lon, at, retryAt) {
  try {
    const w = await fetchWeather(lat, lon, retryAt), approx = !!retryAt;
    ensureDay(k).wx = packWx(w, lat, lon, at, approx);
    state.wxQueue = (state.wxQueue || []).filter(q => q.k !== k); delete wxUi[k]; save(); wxPaint(k);
    checkMilestones(true); return true;
  } catch (e) {
    if (!(state.wxQueue || []).some(q => q.k === k)) (state.wxQueue = state.wxQueue || []).push({ k, at, lat: Math.round(lat * 1000) / 1000, lon: Math.round(lon * 1000) / 1000 });
    wxUi[k] = { s: 'error' }; save(); wxPaint(k); return false;
  }
}
let wxBusy = false;
async function wxRetry() {   // readings that couldn't be fetched earlier (offline, etc.) get filled in from the closest hour
  if (wxBusy || !state.settings.weather || !(state.wxQueue || []).length || navigator.onLine === false) return;
  wxBusy = true;
  try {
    const q = (state.wxQueue || []).slice(); state.wxQueue = q.filter(x => Date.now() - x.at < 80 * 864e5);
    for (const x of q) { if (Date.now() - x.at >= 80 * 864e5) continue; await wxFinish(x.k, x.lat, x.lon, x.at, Date.now() - x.at < 30 * 6e4 ? null : x.at); }
  } finally { wxBusy = false; }
}
async function enableWeather() {
  if (!navigator.geolocation) { toast('This browser has no location support'); return false; }
  toast('Checking your location…');
  try {
    const pos = await getPosition(), w = await fetchWeather(pos.latitude, pos.longitude, null);
    state.settings.weather = true; state.settings.wxAsked = true; save();
    toast('Weather is on · ' + fmtTempU(w.t) + ', ' + wxInfo(w).label.toLowerCase() + ' where you are'); return true;
  } catch (e) {
    state.settings.weather = false; save();
    toast(e && e.code === 1 ? 'Location is blocked. Allow it for Done in iPhone Settings, then try again' : e && e.code ? 'Couldn’t get your location' : 'Couldn’t reach the weather service'); return false;
  }
}
async function wxTest() {
  toast('Checking…');
  try { const pos = await getPosition(), w = await fetchWeather(pos.latitude, pos.longitude, null); toast(wxInfo(w).emoji + ' ' + fmtTempU(w.t) + ' · ' + wxInfo(w).label + ' (' + (w.s === 'nws' ? 'weather.gov' : 'Open-Meteo') + ')'); }
  catch (e) { toast(e && e.code === 1 ? 'Location is blocked for Done' : 'Couldn’t get the weather right now'); }
}
function wxCardHTML(w) {
  const i = wxInfo(w), when = w.at ? new Date(w.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';
  const fact = (l, v) => '<div><small>' + l + '</small><b>' + v + '</b></div>';
  return '<div class="wx-card"><div class="ph-h"><b>Weather when you finished</b><span>' + (w.s === 'nws' ? 'weather.gov' : 'Open-Meteo') + '</span></div><div class="wx-main"><span class="wx-emo">' + i.emoji + '</span><div class="wx-t"><b>' + fmtTempU(w.t) + '</b><span>' + esc(i.label) + '</span></div></div>' +
    '<div class="wx-facts">' + fact('Feels like', fmtTempU(w.f)) + fact('Wind', fmtWind(w.w)) + fact('Humidity', w.h == null ? '–' : w.h + '%') + '</div>' +
    '<div class="wx-foot">Noted at ' + esc(when) + ' where you were' + (w.a ? ' · closest hourly reading' : '') + '</div></div>';
}
function renderWx(k) {
  const el = $('#qwx'); if (!el) return;
  const d = state.days[k], w = d && d.wx, u = wxUi[k] || {};
  if (w) { el.innerHTML = wxCardHTML(w); return; }
  if (!state.settings.weather) { el.innerHTML = ''; return; }
  const note = (emo, msg, btn) => '<div class="wx-card wx-note"><span class="wx-emo sm">' + emo + '</span><span>' + msg + '</span>' + (btn || '') + '</div>';
  if (u.s === 'loading') el.innerHTML = note('🌤️', 'Checking the weather where you are…');
  else if (u.s === 'denied') el.innerHTML = note('📍', 'Location is blocked for Done, so the weather wasn’t noted. You can allow it in iPhone Settings.');
  else if (u.s === 'nopos') el.innerHTML = note('📍', 'Couldn’t get your location this time.', '<button type="button" class="mini" data-act="wxAgain">Try again</button>');
  else if (u.s === 'error' || (state.wxQueue || []).some(q => q.k === k)) el.innerHTML = note('🌐', 'Couldn’t reach the weather service. Done will fill it in when you’re back online.', '<button type="button" class="mini" data-act="wxAgain">Try now</button>');
  else if (k === todayKey() && !dayInfo(k).complete) el.innerHTML = note('🌤️', 'The weather will be noted when you finish.');
  else el.innerHTML = '';
}

/* ---- weather in Trends ---- */
const wxDays = keys => keys.filter(k => state.days[k] && state.days[k].wx);
function wxStats(keys) {   // score and mood by weather group
  const g = {};
  keys.forEach(k => { const w = state.days[k].wx, inf = dayInfo(k); if (!inf.any) return; const grp = wxGroup(w.c), o = g[grp] || (g[grp] = { n: 0, sc: [], mo: [] }); o.n++; o.sc.push(inf.score); const m = rated(k, 'mood'); if (m != null) o.mo.push(m); });
  return g;
}
const TEMP_BANDS = [['Freezing', '≤ 32°F', c => c <= 0], ['Chilly', '32–50°F', c => c > 0 && c <= 10], ['Mild', '50–70°F', c => c > 10 && c <= 21], ['Warm', '70–85°F', c => c > 21 && c <= 29.4], ['Hot', '85°F+', c => c > 29.4]];
function weatherCard(view, r, elapsed) {
  const ks = wxDays(elapsed), all = wxDays(Object.keys(state.days));
  if (!all.length && !state.settings.weather) return '';
  if (!ks.length) return '<div class="card"><h3>Weather</h3><div class="cap" style="margin-bottom:0">' + (all.length ? 'No weather was logged this ' + view + '.' : 'Finish a check-in and Done will note the weather where you are. Your days will show up here.') + '</div></div>';
  const ts = ks.map(k => state.days[k].wx.t), hiK = ks.reduce((b, k) => state.days[k].wx.t > state.days[b].wx.t ? k : b), loK = ks.reduce((b, k) => state.days[k].wx.t < state.days[b].wx.t ? k : b);
  const tile = (v, l) => '<div class="hx-s"><b>' + v + '</b><span>' + l + '</span></div>', cnt = {};
  ks.forEach(k => { const grp = wxGroup(state.days[k].wx.c); cnt[grp] = (cnt[grp] || 0) + 1; });
  let h = '<div class="card"><h3>Weather</h3><div class="cap">Noted where you were when you finished each check-in.</div><div class="hx-stats three">' + tile(fmtTempU(mean(ts)), 'average') + tile(fmtTempU(state.days[hiK].wx.t), 'warmest · ' + fmtDate(hiK)) + tile(fmtTempU(state.days[loK].wx.t), 'coldest · ' + fmtDate(loK)) + '</div>' +
    '<div class="chips" style="margin-top:14px">' + Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a]).map(g => '<div class="sk"><span>' + WXG[g][1] + '</span>' + WXG[g][0] + ' <b>' + cnt[g] + '</b></div>').join('') + '</div>';
  if (all.length >= 10) {
    const g = wxStats(all), rows = Object.keys(g).filter(x => g[x].n >= 3).map(x => ({ id: x, n: g[x].n, sc: mean(g[x].sc), mo: g[x].mo.length >= 3 ? mean(g[x].mo) : null })).sort((a, b) => b.sc - a.sc);
    if (rows.length >= 2) {
      h += '<div class="hx-t">How weather moves you</div>' + rows.map(o => '<div class="hrow" style="--c:' + WXG[o.id][2] + ';--w:' + pct(o.sc) + '%"><div class="hn"><span class="em">' + WXG[o.id][1] + '</span><span>' + WXG[o.id][0] + ' <small>· ' + o.n + ' days' + (o.mo != null ? ' · mood ' + fmt1(o.mo) : '') + '</small></span></div><div class="hp">' + pct(o.sc) + '%</div><div class="tr"><i></i></div></div>').join('') +
        '<div class="meta" style="margin-top:2px">Your best days tend to be <b style="color:var(--text)">' + WXG[rows[0].id][0].toLowerCase() + '</b> days (average score of days with each kind of weather). A pattern, not proof.</div>';
    }
    const bands = TEMP_BANDS.map(b => { const sel = all.filter(k => b[2](state.days[k].wx.t) && dayInfo(k).any); return { b, n: sel.length, sc: sel.length ? mean(sel.map(k => dayInfo(k).score)) : 0 }; }).filter(o => o.n >= 3);
    if (bands.length >= 2) h += '<div class="hx-t" style="margin-top:16px">By temperature</div>' + bands.map(o => '<div class="hrow" style="--c:#ff9566;--w:' + pct(o.sc) + '%"><div class="hn"><i></i><span>' + o.b[0] + ' <small>· ' + (wxMetric() ? { 'Freezing': '≤ 0°C', 'Chilly': '0–10°C', 'Mild': '10–21°C', 'Warm': '21–29°C', 'Hot': '29°C+' }[o.b[0]] : o.b[1]) + ' · ' + o.n + ' days</small></span></div><div class="hp">' + pct(o.sc) + '%</div><div class="tr"><i></i></div></div>').join('');
  }
  return h + '</div>';
}

/* ============================================================
   SECRET ACHIEVEMENTS (hidden until you earn them)
   ============================================================ */
const SECRET_DEFS = [
  { id: 'decaf', emoji: '☕', title: 'Decaf Monk', desc: '7 days in a row without caffeine' },
  { id: 'clear', emoji: '🧠', title: 'Clear-Headed', desc: '14 alcohol-free days in a row' },
  { id: 'ritual', emoji: '🌅', title: 'Morning Ritual', desc: '14 mornings in a row of bed, teeth, shower and face' },
  { id: 'sunday', emoji: '🤳', title: 'Sunday Best', desc: 'A selfie on 4 Sundays in a row' },
  { id: 'weekend', emoji: '🏖️', title: 'Perfect Weekend', desc: 'A perfect Saturday and a perfect Sunday' },
  { id: 'comeback', emoji: '🦅', title: 'Comeback Kid', desc: 'Finished a comeback check-in' },
  { id: 'silver', emoji: '🌈', title: 'Silver Lining', desc: 'A Great mood the day after a Rough or Low one' },
  { id: 'clicked', emoji: '✨', title: 'Everything Clicked', desc: 'A perfect day with Great mood and full energy' },
  { id: 'diary', emoji: '📓', title: 'Dear Diary', desc: '30 notes written' },
  { id: 'photo30', emoji: '📸', title: 'Photogenic', desc: '30 selfies' },
  { id: 'frozen', emoji: '🧊', title: 'Frozen in Time', desc: 'Used 3 streak freezes' },
  { id: 'fresh', emoji: '🎆', title: 'Fresh Start', desc: 'Finished a check-in on January 1' },
  { id: 'leap', emoji: '🐸', title: 'Leap of Faith', desc: 'Finished a check-in on February 29' },
  { id: 'storm', emoji: '⛈️', title: 'Storm Chaser', desc: 'Finished a check-in during a thunderstorm' },
  { id: 'snow', emoji: '⛄', title: 'Snow Day', desc: 'Finished a check-in while it was snowing' },
  { id: 'heat', emoji: '🥵', title: 'Heat Wave', desc: 'Finished a check-in when it was 95°F (35°C) or hotter' },
  { id: 'cold', emoji: '🥶', title: 'Deep Freeze', desc: 'Finished a check-in when it was 16°F (−9°C) or colder' },
  { id: 'social', emoji: '🫂', title: 'Social Season', desc: 'Saw a friend on 4 days in one week' },
  { id: 'thousand', emoji: '💯', title: 'Thousand Answers', desc: '1,000 answers logged' },
  { id: 'owl', emoji: '🦉', title: 'Midnight Oil', desc: 'Finished a check-in after midnight' }
];
const hasMs = id => id.startsWith('secret:') ? !!(state.secrets && state.secrets[id.slice(7)]) : !!(state.milestones && state.milestones[id]);
function evalSecrets() {
  const out = {}, first = firstDataKey(), today = todayKey(); if (!first) return out;
  const keys = rangeKeys(first, today), info = {}; keys.forEach(k => { info[k] = dayInfo(k); });
  const Q = {}; state.questions.forEach(q => { Q[q.id] = q; });
  const win = (id, k) => { const q = Q[id], rec = state.days[k]; if (!q || !rec || !applies(q, k)) return false; const v = rec.a[id]; return (v === 1 || v === 0) && v === q.good; };
  const set = (id, k) => { if (!out[id]) out[id] = k; };
  const chain = (id, n, f) => { let run = 0; keys.forEach(k => { run = f(k) ? run + 1 : 0; if (run >= n) set(id, k); }); };
  chain('decaf', 7, k => win('caffeine', k)); chain('clear', 14, k => win('drink', k)); chain('ritual', 14, k => ['bed', 'teeth_am', 'shower', 'face'].every(id => win(id, k)));
  let notes = 0, shots = 0, answers = 0;
  keys.forEach((k, i) => {
    const d = state.days[k], inf = info[k], prev = i ? keys[i - 1] : null, dow = parseKey(k).getDay();
    if (d && d.note) { notes++; if (notes >= 30) set('diary', k); }
    if (d && d.photo) { shots++; if (shots >= 30) set('photo30', k); }
    answers += inf.answered; if (answers >= 1000) set('thousand', k);
    if (d && d.cb && inf.complete) set('comeback', k);
    if (inf.perfect && d && d.mood === 5 && d.energy === 5) set('clicked', k);
    if (dow === 0 && inf.perfect && prev && info[prev].perfect) set('weekend', k);
    if (d && d.mood >= 5 && prev && state.days[prev] && state.days[prev].mood && state.days[prev].mood <= 2) set('silver', k);
    if (inf.complete && d) {
      const md = k.slice(5); if (md === '01-01') set('fresh', k); if (md === '02-29') set('leap', k);
      if (d.done) { const dn = new Date(d.done); if (keyOf(dn) > k && dn.getHours() < 5) set('owl', k); }
      const w = d.wx; if (w) { const g = wxGroup(w.c); if (g === 'storm') set('storm', k); if (g === 'snow') set('snow', k); if (w.t >= 35) set('heat', k); if (w.t <= -9) set('cold', k); }
    }
    if (dow === 0 && d && d.photo) { let ok = true; for (let m = 1; m <= 3; m++) { const kk = addDays(k, -7 * m); if (!(state.days[kk] && state.days[kk].photo)) ok = false; } if (ok) set('sunday', k); }
  });
  const fr = keys.map(k => win('seefriend', k) ? 1 : 0); let sum = 0;
  fr.forEach((v, i) => { sum += v; if (i >= 7) sum -= fr[i - 7]; if (sum >= 4) set('social', keys[i]); });
  const fz = scanStreak().frozenList; if (fz.length >= 3) set('frozen', fz[2]);
  return out;
}
function secretBadge(def, locked) {
  const id = 'bd' + (++badgeN);
  return '<svg viewBox="0 0 100 100" class="badge-svg" aria-hidden="true"><defs><linearGradient id="' + id + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7c5cff"/><stop offset="1" stop-color="#ff6fb1"/></linearGradient></defs>' +
    '<circle cx="50" cy="50" r="47" ' + (locked ? 'style="fill:var(--surface2)"' : 'fill="url(#' + id + ')"') + '/>' +
    '<circle cx="50" cy="50" r="40.5" fill="none" stroke="' + (locked ? 'var(--line)' : 'rgba(255,255,255,.55)') + '" stroke-width="2" stroke-dasharray="1.5 4.5" stroke-linecap="round"/>' +
    (locked ? '<text x="50" y="65" text-anchor="middle" font-size="40" font-weight="800" style="fill:var(--muted)">?</text>' : '<path d="M14 40a38 38 0 0172-8" fill="none" stroke="rgba(255,255,255,.35)" stroke-width="3" stroke-linecap="round"/><text x="50" y="64" text-anchor="middle" font-size="38">' + def.emoji + '</text>') + '</svg>';
}
function secretSection() {
  const got = state.secrets || {}, found = SECRET_DEFS.filter(s => got[s.id]), left = SECRET_DEFS.length - found.length;
  return '<div class="tg-h">Secret achievements · ' + found.length + ' of ' + SECRET_DEFS.length + ' found</div><div class="trophies">' +
    found.map(s => '<button type="button" class="trophy" data-act="badge" data-id="secret:' + s.id + '">' + secretBadge(s, false) + '<span>' + esc(s.title) + '</span></button>').join('') +
    Array.from({ length: Math.min(left, found.length ? 4 : 8) }, () => '<button type="button" class="trophy locked" data-act="secretHint">' + secretBadge({}, true) + '<span>???</span></button>').join('') +
    '</div>' + (left ? '<div class="meta" style="margin-top:10px">' + left + ' more hidden. They unlock from the way you actually live: your habits, moods, selfies, even the weather. No hints.</div>' : '<div class="meta" style="margin-top:10px">You found every secret. Respect.</div>');
}

/* ============================================================
   YEAR IN SELFIES
   ============================================================ */
const sf = { open: false, year: null, mode: 'grid', list: [], i: 0, playing: false, speed: 2, timer: 0 };
Photos.th = new Map();
Photos.thumb = async function (k) {
  if (this.th.has(k)) return this.th.get(k);
  const u = await this.get(k); if (!u) return null;
  return new Promise(res => {
    const im = new Image();
    im.onload = () => { const s = 240, w = im.naturalWidth, h = im.naturalHeight, m = Math.min(w, h), cv = document.createElement('canvas'); cv.width = cv.height = s; cv.getContext('2d').drawImage(im, (w - m) / 2, (h - m) / 2, m, m, 0, 0, s, s); const t = cv.toDataURL('image/jpeg', 0.72); this.th.set(k, t); res(t); };
    im.onerror = () => res(null); im.src = u;
  });
};
const selfieKeys = y => Object.keys(state.days).filter(k => state.days[k].photo && (!y || k.startsWith(String(y)))).sort();
const selfieYears = () => Array.from(new Set(selfieKeys().map(k => k.slice(0, 4)))).sort().reverse();
async function hydrateThumbs(root) {
  const imgs = $$('[data-th]', root || document);
  for (let i = 0; i < imgs.length; i++) { const im = imgs[i], u = await Photos.thumb(im.dataset.th); if (u && im.isConnected) im.src = u; if (i % 8 === 7) await new Promise(r => setTimeout(r, 0)); }
}
function selfieCard() {
  const total = selfieKeys().length;
  if (!total) return '<div class="card"><h3>Year in selfies</h3><div class="cap" style="margin-bottom:0">Take a selfie at the end of a check-in and it collects here: a grid, a flipbook you can play like a time-lapse, and a collage you can save.</div></div>';
  const yrs = selfieYears(), yr = String(parseKey(tr.anchor).getFullYear()), use = yrs.includes(yr) ? yr : yrs[0], ks = selfieKeys(use);
  setTimeout(() => hydrateThumbs($('#trendsScroll')), 0);
  return '<div class="card"><div class="card-hd"><h3>Year in selfies · ' + use + '</h3><span class="dim">' + ks.length + ' selfie' + (ks.length === 1 ? '' : 's') + '</span></div><div class="cap">Your face through the year, one day at a time.</div>' +
    '<div class="sf-strips">' + ks.slice(-6).map(k => '<button type="button" class="sf-strip" data-act="sfOpen" data-year="' + use + '" data-day="' + k + '"><img data-th="' + k + '" alt=""></button>').join('') + '</div>' +
    '<div class="btns two"><button type="button" class="btn primary" data-act="sfOpen" data-year="' + use + '">Open</button><button type="button" class="btn" data-act="sfCollage" data-year="' + use + '">Save collage</button></div></div>';
}
function openSelfies(year, day) {
  const yrs = selfieYears(); if (!yrs.length) { toast('No selfies yet'); return; }
  sf.year = yrs.includes(String(year)) ? String(year) : yrs[0]; sf.mode = 'grid'; sf.playing = false; sf.open = true;
  $('#selfies').classList.add('open'); renderSelfies();
  if (day) { sf.i = Math.max(0, sf.list.indexOf(day)); sfMode('flip'); }
  Sound.play('tick');
}
function closeSelfies() { sfStop(); sf.open = false; $('#selfies').classList.remove('open'); }
function sfMode(m) { sfStop(); sf.mode = m; renderSelfies(); if (m === 'flip') sfShow(sf.i); }
function renderSelfies() {
  const el = $('#selfies'), yrs = selfieYears(), ks = selfieKeys(sf.year), yi = yrs.indexOf(sf.year); sf.list = ks;
  if (!ks.length) { if (yrs.length) { sf.year = yrs[0]; return renderSelfies(); } closeSelfies(); return; }
  sf.i = clamp(sf.i, 0, ks.length - 1);
  let body = '';
  if (sf.mode === 'grid') {
    let cur = -1;
    ks.forEach(k => { const m = parseKey(k).getMonth(); if (m !== cur) { if (cur >= 0) body += '</div>'; cur = m; body += '<div class="sf-mh">' + MONTHS[m] + '</div><div class="sf-grid">'; } body += '<button type="button" class="sf-th" data-act="sfGo" data-day="' + k + '"><img data-th="' + k + '" alt=""><span>' + parseKey(k).getDate() + '</span></button>'; });
    body += '</div>';
  } else {
    body = '<div class="sf-stage"><img id="sfImg" alt="Selfie"><div class="sf-cap"><b id="sfDate"></b><span id="sfMeta"></span></div></div>' +
      '<div class="sf-ctrl"><button type="button" class="nav-btn" data-act="sfPrev" aria-label="Previous"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button><button type="button" class="sf-play" id="sfPlayBtn" data-act="sfPlay" aria-label="Play"></button><button type="button" class="nav-btn" data-act="sfNext" aria-label="Next"><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button></div>' +
      '<input type="range" id="sfScrub" min="0" max="' + (ks.length - 1) + '" value="' + sf.i + '" aria-label="Scrub through selfies"><div class="chips sf-speed">' + [1, 2, 4].map(s => '<button type="button" class="sk' + (sf.speed === s ? ' on' : '') + '" data-act="sfSpeed" data-v="' + s + '">' + s + '×</button>').join('') + '</div>' +
      '<div class="btns two"><button type="button" class="btn" data-act="sfSavePhoto">Save this photo</button><button type="button" class="btn" data-act="sfOpenDay">Open this day</button></div>';
  }
  el.innerHTML = '<div class="sf-top"><button type="button" class="fd-cancel" data-act="sfClose">Done</button><div class="sf-title"><b>Year in selfies</b><small>' + ks.length + ' selfie' + (ks.length === 1 ? '' : 's') + '</small></div><span style="width:50px"></span></div>' +
    '<div class="sf-year"><button type="button" class="nav-btn" data-act="sfYear" data-d="1" aria-label="Earlier year"' + (yi >= yrs.length - 1 ? ' disabled' : '') + '><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button><b>' + sf.year + '</b><button type="button" class="nav-btn" data-act="sfYear" data-d="-1" aria-label="Later year"' + (yi <= 0 ? ' disabled' : '') + '><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button></div>' +
    '<div class="seg sf-seg" style="--n:2;--i:' + (sf.mode === 'grid' ? 0 : 1) + '"><button type="button" class="' + (sf.mode === 'grid' ? 'on' : '') + '" data-act="sfMode" data-v="grid">Grid</button><button type="button" class="' + (sf.mode === 'flip' ? 'on' : '') + '" data-act="sfMode" data-v="flip">Flipbook</button><i class="seg-ind"></i></div>' +
    '<div class="sf-body">' + body + '</div><div class="sf-bottom"><button type="button" class="btn primary" data-act="sfCollage" data-year="' + sf.year + '">Save collage of ' + sf.year + '</button></div>';
  if (sf.mode === 'grid') hydrateThumbs(el); else sfPlayIcon();
}
function sfPlayIcon() { const b = $('#sfPlayBtn'); if (b) b.innerHTML = sf.playing ? '<svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z"/></svg>'; }
async function sfShow(i) {
  if (!sf.open || sf.mode !== 'flip') return;
  sf.i = clamp(i, 0, sf.list.length - 1); const k = sf.list[sf.i], u = await Photos.get(k), img = $('#sfImg'); if (!img || k !== sf.list[sf.i]) return;
  if (u) img.src = u;
  const d = parseKey(k), rec = state.days[k] || {}, w = rec.wx;
  $('#sfDate').textContent = WEEKDAYS[d.getDay()].slice(0, 3) + ', ' + fmtDate(k, true);
  $('#sfMeta').innerHTML = (rec.mood ? faceIcon(rec.mood) : '') + (w ? '<span class="pill">' + wxInfo(w).emoji + ' ' + fmtTemp(w.t) + '</span>' : '');
  const sc = $('#sfScrub'); if (sc) sc.value = sf.i;
  if (sf.i + 1 < sf.list.length) Photos.get(sf.list[sf.i + 1]);   // warm the next frame
}
function sfStop() { sf.playing = false; clearTimeout(sf.timer); sfPlayIcon(); }
function sfPlay() {
  if (sf.playing) { sfStop(); return; }
  if (sf.i >= sf.list.length - 1) sf.i = 0;
  sf.playing = true; sfPlayIcon();
  const step = async () => {
    if (!sf.playing || !sf.open) return; await sfShow(sf.i);
    if (sf.i >= sf.list.length - 1) { sfStop(); return; }
    sf.i++; sf.timer = setTimeout(step, 1000 / (2 * sf.speed));
  };
  step();
}
async function selfieCollage(year) {
  const ks = selfieKeys(year); if (!ks.length) { toast('No selfies in ' + year); return; }
  toast('Building your collage…');
  const th = themeColors(), W = 1080, P = 40, HD = 330, n = ks.length, gap = 10, cols = clamp(Math.round(Math.sqrt(n * 0.9)), 3, 12), rows = Math.ceil(n / cols), inner = W - 2 * P - 60, cell = Math.floor((inner - (cols - 1) * gap) / cols);
  const panelH = rows * (cell + gap) - gap + 60, panelY = HD + 44, H = panelY + panelH + 190;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
  g.fillStyle = th.bg; g.fillRect(0, 0, W, H);
  const grd = g.createLinearGradient(0, 0, W, HD * 1.4); grd.addColorStop(0, th.h1); grd.addColorStop(1, th.h2);
  g.fillStyle = grd; g.beginPath(); g.moveTo(0, 0); g.lineTo(W, 0); g.lineTo(W, HD - 64); g.arcTo(W, HD, W - 64, HD, 64); g.lineTo(64, HD); g.arcTo(0, HD, 0, HD - 64, 64); g.closePath(); g.fill();
  g.fillStyle = 'rgba(255,255,255,.18)'; xpRound(g, 56, 66, 64, 64, 18); g.fill();
  g.strokeStyle = '#fff'; g.lineWidth = 8; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(72, 99); g.lineTo(84, 111); g.lineTo(104, 87); g.stroke();
  xpText(g, 'Done', 138, 114, 46, 800, '#fff', 'left');
  xpText(g, 'YEAR IN SELFIES', W - 56, 107, 25, 800, 'rgba(255,255,255,.85)', 'right');
  xpText(g, String(year), 56, 238, 112, 900, '#fff', 'left');
  xpText(g, n + ' selfie' + (n === 1 ? '' : 's') + '  ·  ' + (ks.length ? fmtDate(ks[0]) + ' – ' + fmtDate(ks[ks.length - 1]) : ''), 56, 292, 33, 700, 'rgba(255,255,255,.86)', 'left');
  g.save(); g.shadowColor = 'rgba(0,0,0,.25)'; g.shadowBlur = 36; g.shadowOffsetY = 12; g.fillStyle = th.surface; xpRound(g, P, panelY, W - 2 * P, panelH, 48); g.fill(); g.restore();
  for (let i = 0; i < n; i++) {
    const k = ks[i], u = await Photos.get(k); if (!u) continue;
    const im = await new Promise(r => { const x = new Image(); x.onload = () => r(x); x.onerror = () => r(null); x.src = u; }); if (!im) continue;
    const x = P + 30 + (i % cols) * (cell + gap), y = panelY + 30 + Math.floor(i / cols) * (cell + gap), m = Math.min(im.naturalWidth, im.naturalHeight);
    g.save(); xpRound(g, x, y, cell, cell, Math.max(6, cell * .12)); g.clip(); g.drawImage(im, (im.naturalWidth - m) / 2, (im.naturalHeight - m) / 2, m, m, x, y, cell, cell);
    if (cell >= 150) { const lbl = fmtDate(k); setFont(g, 26, 800); const lw = g.measureText(lbl).width + 26; g.fillStyle = 'rgba(0,0,0,.45)'; xpRound(g, x + 10, y + cell - 46, lw, 36, 18); g.fill(); g.fillStyle = '#fff'; g.textAlign = 'left'; g.fillText(lbl, x + 23, y + cell - 20); }
    g.restore();
  }
  xpText(g, 'Made with Done', P + 6, H - 70, 28, 800, th.text, 'left'); xpText(g, fmtDate(todayKey(), true), W - P - 6, H - 70, 26, 700, th.muted, 'right');
  cv.toBlob(blob => { if (!blob) { toast('Couldn’t make the collage'); return; } showPhotoSheet(blob, 'Done-selfies-' + year + '.png', 'Your ' + year + ' in selfies', 'Tap <b>Save to Photos</b>, then choose <b>Save Image</b> in the menu that appears.', false); }, 'image/png');
}

/* ---- demo weather (only used by ?demo) ---- */
function demoWx(k, rnd) {
  const d = parseKey(k), doy = Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 864e5), t = 14 + 15 * Math.cos((doy - 200) / 365 * 2 * Math.PI) + (rnd() - .5) * 9, x = rnd();
  const c = x < .3 ? 0 : x < .42 ? 1 : x < .55 ? 2 : x < .7 ? 3 : x < .74 ? 45 : x < .86 ? (t < 1 ? 73 : 63) : x < .93 ? 61 : x < .97 ? (t < 1 ? 75 : 81) : 95;
  return { t: r1(t), f: r1(t - 2 + rnd() * 3), c, d: 1, h: Math.round(40 + rnd() * 50), w: r1(4 + rnd() * 24), p: c >= 51 ? r1(rnd() * 4) : 0, at: d.getTime() + 19 * 36e5, loc: [38.627, -90.199], a: 0, s: 'om' };
}

/* ============================================================
   EVENTS
   ============================================================ */
const actions = {
  tab: el => go(el.dataset.tab),
  prevDay: () => changeDay(-1),
  nextDay: () => changeDay(1),
  today: () => { viewKey = todayKey(); followToday = true; renderCheckin('slide-r'); Sound.play('tick'); },
  answer: el => setAnswer(el.closest('.q'), Number(el.dataset.a)),
  rate: el => setRating(el.dataset.kind, Number(el.dataset.v)),
  frzInfo: () => frzSheet(),
  cbStart: () => cbStart(), cbEnd: () => cbEnd(),
  cbSkip: () => { state.settings.cbDismiss = todayKey(); save(); Sound.play('tick'); renderStatus(); },
  wxOn: async () => { await enableWeather(); renderStatus(); if (tab === 'settings') renderSettings(); },
  wxLater: () => { state.settings.wxAsked = true; save(); Sound.play('tick'); renderStatus(); },
  wxAgain: () => { const k = viewKey; if (!wxWindowOk(k)) { toast('That day has passed, so the weather can’t be noted now'); return; } if ((state.wxQueue || []).some(q => q.k === k)) wxRetry(); else captureWeather(k); },
  wxTest: () => wxTest(),
  units: el => { state.settings.units = el.dataset.v; save(); $$('#unitSeg button').forEach(b => b.classList.toggle('on', b === el)); $('#unitSeg').style.setProperty('--i', el.dataset.v === 'C' ? 1 : 0); if (tab === 'checkin') renderWx(viewKey); Sound.play('tick'); },
  secretHint: () => { Sound.play('tick'); toast('A secret. It reveals itself when you earn it'); },
  sfOpen: el => openSelfies(el.dataset.year, el.dataset.day),
  sfClose: () => closeSelfies(),
  sfMode: el => sfMode(el.dataset.v),
  sfYear: el => { const yrs = selfieYears(), i = yrs.indexOf(sf.year) + Number(el.dataset.d); if (yrs[i]) { sfStop(); sf.year = yrs[i]; sf.i = 0; renderSelfies(); if (sf.mode === 'flip') sfShow(0); } },
  sfGo: el => { sf.i = Math.max(0, sf.list.indexOf(el.dataset.day)); sfMode('flip'); },
  sfPrev: () => { sfStop(); sfShow(sf.i - 1); }, sfNext: () => { sfStop(); sfShow(sf.i + 1); }, sfPlay: () => sfPlay(),
  sfSpeed: el => { sf.speed = Number(el.dataset.v); $$('.sf-speed .sk').forEach(b => b.classList.toggle('on', b === el)); },
  sfSavePhoto: async () => { const k = sf.list[sf.i], u = k && await Photos.get(k); if (u) { const d = parseKey(k); showPhotoSheet(dataUrlToBlob(u), 'Done-selfie-' + k + '.jpg', 'Selfie · ' + WEEKDAYS[d.getDay()].slice(0, 3) + ', ' + fmtDate(k, true), 'Tap <b>Save to Photos</b> to keep a copy in your library.', true); } },
  sfOpenDay: () => { const k = sf.list[sf.i]; closeSelfies(); if (k) openDay(k); },
  sfCollage: el => selfieCollage(el.dataset.year),
  phCam: () => { ph.target = viewKey; $('#phCamIn').click(); },
  phPick: () => { ph.target = viewKey; $('#phPickIn').click(); },
  phView: () => phView(viewKey),
  phRemove: () => phRemoveAsk(viewKey),
  toggleOnly: () => toggleOnly(),
  skipRest: () => skipRestAsk(),
  jumpNext: () => jumpNext(),
  trView: el => { tr.view = el.dataset.v; tr.anchor = todayKey(); renderTrends(); Sound.play('tick'); },
  trToday: () => { tr.anchor = todayKey(); renderTrends(); Sound.play('tick'); },
  trPrev: () => { tr.anchor = shiftAnchor(tr.view, tr.anchor, -1); renderTrends(); Sound.play('tick'); },
  trNext: () => { const n = shiftAnchor(tr.view, tr.anchor, 1); if (periodRange(tr.view, tr.anchor).end >= todayKey()) return; tr.anchor = n > todayKey() ? todayKey() : n; renderTrends(); Sound.play('tick'); },
  openDay: el => { Sound.play('tick'); openDay(el.dataset.day); },
  qAdd: () => questionSheet(null),
  qEdit: el => questionSheet(el.dataset.id),
  qUp: el => moveQ(el.dataset.id, -1),
  qDown: el => moveQ(el.dataset.id, 1),
  qRestore: el => { const q = state.questions.find(x => x.id === el.dataset.id); if (q && q.off.length) { q.off[q.off.length - 1].to = todayKey(); save(); Sound.play('add'); renderQuestions(); toast('Question restored'); } },
  qPurge: el => { const q = state.questions.find(x => x.id === el.dataset.id); if (!q) return;
    confirmSheet('Delete forever?', '“' + q.text + '” and every answer you ever gave to it will be erased. This can’t be undone.', 'Delete forever', () => {
      state.questions = state.questions.filter(x => x.id !== q.id); Object.keys(state.days).forEach(k => delete state.days[k].a[q.id]); save(); Sound.play('remove'); renderQuestions(); toast('Deleted');
    }, true); },
  theme: el => { state.settings.theme = el.dataset.t; save(); applyTheme(el.dataset.t, true); $$('.theme').forEach(t => t.classList.toggle('on', t === el)); Sound.play('tick'); },
  weekStart: el => { state.settings.weekStart = Number(el.dataset.v); save(); $('#wkSeg').style.setProperty('--i', state.settings.weekStart); $$('#wkSeg button').forEach(b => b.classList.toggle('on', b === el)); Sound.play('tick'); },
  export: () => exportBackup(),
  copyBackup: () => copyBackup(),
  importFile: () => $('#fileIn').click(),
  importPaste: () => pasteSheet(),
  erase: () => confirmSheet('Erase everything?', 'This deletes all your check-ins and selfies, and resets your questions to the starter list. Export a backup first if you might want it back.', 'Erase all data', () => {
    state = freshState(); Photos.clear(); save(); flush(); applyTheme(state.settings.theme, true); viewKey = todayKey(); followToday = true; renderSettings(); renderCheckin(); toast('All clear — fresh start');
  }, true),
  closeSheet: () => closeSheet(),
  hxPick: el => { tr.habit = el.dataset.id; Sound.play('tick'); updateExplorer(); },
  hmToggle: () => { tr.hmAll = !tr.hmAll; Sound.play('tick'); const b = $('#hmBody'); if (b) b.innerHTML = hmBody(tr.dk || deepKeys(tr.view, periodRange(tr.view, tr.anchor))); const c = $('#hmBody') && $('#hmBody').parentElement.querySelector('.cap'); if (c) c.textContent = (tr.hmAll ? 'Every habit' : 'The 10 habits whose results swing most') + ', day by day.'; },
  xpOpen: () => exportMosaic(tr.view, tr.anchor),
  xpSave: () => savePhoto(),
  rcShare: () => shareSlide(),
  openRecap: el => openRecap(el.dataset.v, el.dataset.a),
  bannerX: el => { state.recapSeen[el.dataset.id] = 1; save(); Sound.play('tick'); renderBanner(); },
  rcClose: () => closeRecap(),
  rcReplay: () => showSlide(0),
  celNext: () => { if (cel.i < cel.q.length - 1) { cel.i++; renderCel(); } else closeCel(); },
  badge: el => { const id = el.dataset.id, def = msDef(id); if (!def) return; if (hasMs(id)) showCelebration([id], false); else { Sound.play('tick'); toast(def.title + ': ' + def.desc); } },
  backupNow: () => exportBackup(),
  backupX: () => { state.settings.backupSnooze = Date.now() + 7 * 864e5; save(); Sound.play('tick'); renderBackupBanner(); toast('Okay, I’ll remind you in a week'); },
  memOpen: () => memoryOpen(),
  memX: () => { state.settings.memHidden = viewKey; save(); Sound.play('tick'); renderMemory(); },
  memGo: el => { closeSheet(); openDay(el.dataset.day); },
  searchOpen: () => openFind(),
  fdClose: () => closeFind(),
  fdClear: () => { const i = $('#fdIn'); fs.q = ''; fs.limit = 40; if (i) { i.value = ''; i.focus(); } renderFindResults(); },
  fdChip: el => { fs.mood = el.dataset.v; fs.limit = 40; Sound.play('tick'); renderFindChips(); renderFindResults(); },
  fdMore: () => { fs.limit += 40; renderFindResults(); },
  fdGo: el => { closeFind(); openDay(el.dataset.day); }
};
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el || el.disabled) return;
  const fn = actions[el.dataset.act]; if (fn) fn(el, e);
  const a = document.activeElement; if (a && a !== el && /^(TEXTAREA|INPUT)$/.test(a.tagName) && !el.contains(a) && a.id !== 'fdIn') a.blur();
});
document.addEventListener('change', e => {
  if (e.target.id === 'sndSw') { state.settings.sound = e.target.checked; save(); if (e.target.checked) Sound.play('yes'); }
  if (e.target.id === 'bkSw') { state.settings.backupNudge = e.target.checked; if (e.target.checked) state.settings.backupSnooze = 0; save(); Sound.play(e.target.checked ? 'yes' : 'clear'); toast(e.target.checked ? 'Backup reminders are on' : 'Backup reminders are off'); renderBackupBanner(); }
  if (e.target.id === 'frzSw') { state.settings.freezes = e.target.checked; save(); Sound.play(e.target.checked ? 'yes' : 'clear'); toast(e.target.checked ? 'Streak freezes are on' : 'Streak freezes are off'); renderStatus(); }
  if (e.target.id === 'wxSw') { if (e.target.checked) enableWeather().then(() => { if (tab === 'settings') renderSettings(); renderStatus(); }); else { state.settings.weather = false; save(); Sound.play('clear'); toast('Weather logging is off'); renderWx(viewKey); } }
  if (e.target.id === 'memSw') { state.settings.memories = e.target.checked; save(); Sound.play(e.target.checked ? 'yes' : 'clear'); toast(e.target.checked ? 'Memories are on' : 'Memories are off'); renderMemory(); }
  if (e.target.id === 'datePick') {
    const v = e.target.value, t = todayKey(); if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return;
    viewKey = v > t ? t : v; followToday = viewKey === t; renderCheckin('enter'); Sound.play('tick');
  }
});
document.addEventListener('input', e => {
  if (e.target.id === 'noteTx') { clearTimeout(noteT); const k = e.target.dataset.day, v = e.target.value; noteT = setTimeout(() => saveNote(k, v), 400); }
  if (e.target.id === 'volSl') { state.settings.volume = e.target.value / 100; save(); }
  if (e.target.id === 'sfScrub') { sfStop(); sfShow(Number(e.target.value)); }
  if (e.target.id === 'fdIn') { fs.q = e.target.value; fs.limit = 40; renderFindResults(); }
});
document.addEventListener('keydown', e => { if (e.target.id === 'fdIn' && e.key === 'Enter') { e.preventDefault(); e.target.blur(); } });   // Enter tucks the keyboard away so you can see every result
document.addEventListener('change', e => { if (e.target.id === 'volSl') Sound.play('yes'); });
// scroll an element into view inside its own scroll area only (scrollIntoView can also shift the outer app frame)
function scrollInto(el, where) {
  const sc = el.closest('.scroll, .sheet'); if (!sc) return;
  const a = el.getBoundingClientRect(), b = sc.getBoundingClientRect();
  const target = where === 'center' ? sc.scrollTop + (a.top - b.top) - (b.height / 2 - a.height / 2) : sc.scrollTop + (a.bottom > b.bottom - 16 ? a.bottom - b.bottom + 24 : 0);
  sc.scrollTo({ top: Math.max(0, target), behavior: 'smooth' });
}
document.addEventListener('focusin', e => { if (e.target.id === 'noteTx') setTimeout(() => scrollInto(e.target, 'center'), 380); });
document.addEventListener('focusout', e => { if (e.target.id === 'noteTx') flushNote(); });
// tapping empty space closes the keyboard
document.addEventListener('touchstart', e => { const a = document.activeElement; if (a && /^(TEXTAREA|INPUT)$/.test(a.tagName) && !e.target.closest('textarea,input,button,[data-act],label')) a.blur(); }, { passive: true });
// keep scroll inside the scroll areas only (stops the whole page rubber-banding)
document.addEventListener('touchmove', e => { if (!e.target.closest('.scroll, .sheet, textarea, .cel-card, .fd-scroll, .fd-chips')) e.preventDefault(); }, { passive: false });
['gesturestart', 'gesturechange', 'gestureend'].forEach(ev => document.addEventListener(ev, e => e.preventDefault()));

/* ============================================================
   DEMO DATA (only with ?demo in the URL — never saved)
   ============================================================ */
function loadDemo() {
  persist = false; state = freshState(); let seed = 11;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const base = {}; state.questions.forEach(q => base[q.id] = 0.3 + rnd() * 0.65);
  const t = todayKey();
  state.settings.moodFrom = t;   // the demo's history has gaps in its mood ratings, so only "today" requires them
  for (let i = 1; i <= 364; i++) {
    const k = addDays(t, -i); if (rnd() < 0.1) continue;
    const dow = parseKey(k).getDay(), wk = dow === 0 || dow === 6, mood = 0.8 + rnd() * 0.35 + (i < 40 ? 0.1 : 0), a = {};
    state.questions.forEach(q => {
      let p = base[q.id] * (wk ? 0.9 : 1.05) * mood; if (q.id === 'veg' && a.bed === q.good) p += 0.3; if (q.id === 'protein' && a.veg === 1) p += 0.2;
      a[q.id] = rnd() < clamp(p, 0.05, 0.97) ? q.good : 1 - q.good;
      if (rnd() < 0.03) a[q.id] = 2;   // a few skipped answers
    });
    const skip = rnd() < 0.2 ? Math.floor(rnd() * 3) + 1 : 0, ids = state.questions.map(q => q.id);
    for (let s = 0; s < skip; s++) delete a[ids[Math.floor(rnd() * ids.length)]];
    const hh = 19 + Math.floor(rnd() * 5), mm = Math.floor(rnd() * 60), dd = { a, done: Object.keys(a).length === ids.length ? new Date(k + 'T' + pad(hh) + ':' + pad(mm) + ':00').getTime() : null };
    if (rnd() < 0.18) dd.note = ['Great walk, felt amazing.', 'Rough sleep but showed up anyway.', 'Called Mom, laughed a lot.', 'Cooked dinner at home, felt great.', 'Busy day, still made time to walk.'][Math.floor(rnd() * 5)];
    // mood & energy loosely follow how the day went (plus a walk and a friend help, plus noise)
    if (rnd() < 0.75) {
      let w = 0, n = 0; state.questions.forEach(q => { const v = a[q.id]; if (v === 1 || v === 0) { n++; if (v === q.good) w++; } });
      const sc = n ? w / n : .5, boost = (a.walk === 1 ? .5 : 0) + (a.seefriend === 1 ? .6 : 0) + (a.junk === 1 ? -.3 : 0) + (a.sleep === 1 ? .4 : 0);
      dd.mood = clamp(Math.round(1.6 + sc * 2.4 + boost + (rnd() - .5) * 1.6), 1, 5);
      if (rnd() < 0.85) dd.energy = clamp(Math.round(1.4 + sc * 1.8 + (a.sleep === 1 ? .9 : 0) + (a.workout === 1 ? .4 : 0) + (wk ? .2 : 0) + (rnd() - .5) * 1.5), 1, 5);
    }
    dd.wx = demoWx(k, rnd);
    state.days[k] = dd;
  }
  const a = {}; state.questions.slice(0, 11).forEach(q => a[q.id] = rnd() < .75 ? q.good : 1 - q.good); state.days[t] = { a, done: null };
  state.milestones = null;
}

/* ============================================================
   BOOT
   ============================================================ */
if (/[?&]demo/.test(location.search)) loadDemo();
if (/[?&]theme=/.test(location.search)) state.settings.theme = (location.search.match(/theme=(\w+)/) || [])[1] || state.settings.theme;
try { localStorage.removeItem('done.lock.v1'); } catch (e) {}   // the app lock was removed; clear any leftover PIN data
const newQs = migrateSeed(state); save();
if (!state.milestones) { state.milestones = evalMilestones(); save(); }
if (!state.secrets) { state.secrets = evalSecrets(); save(); }   // secrets you'd already earned are filled in quietly
applyTheme(state.settings.theme, false);
applyOrientation();
$('#page-checkin').classList.add('active');
setTabIndicator();
renderCheckin('enter');
setTimeout(wxRetry, 1500);
if (newQs) setTimeout(() => toast(newQs + (newQs === 1 ? ' new question' : ' new questions') + ' added to today'), 700);
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
window.__done = { wxWindowOk, scanStreak, evalSecrets, comebackOffer, easiestHabits, captureWeather, wxRetry, fetchWeather, wxInfo, selfieKeys, openSelfies, selfieCollage, Photos, go, openDay, state: () => state, tr, rc, ui, fs, openRecap, checkMilestones, evalMilestones, showCelebration, buildRecap, buildSlides, pendingRecap, migrateSeed, exportMosaic, renderMosaicCanvas, renderSlideCanvas, shareSlide, dayInfo, habitStreaks,
  backupDue, memoriesFor, findResults, ratingStats, moodDrivers, moodVsScore, weekdayMood, moodBuckets, an: { keystones, soleMisses, bounceBack, weekdayRates, catRates, checkinTimes, habitRuns, noteStats, longestGap, extremeDays, dayParts, rowsFor, deepKeys, endStreak, habitPairs, runsAround, biggestSwings } };
})();
