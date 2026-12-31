/* ============================================================
   Done — daily check-in tracker
   Plain JavaScript, no dependencies. Data lives in localStorage.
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
  ['bed',      'Did you make your bed?', 1],
  ['teeth_am', 'Did you brush your teeth this morning?', 1],
  ['vitamins', 'Did you take your vitamins?', 1],
  ['creatine', 'Did you take creatine?', 1],
  ['breakfast','Did you eat breakfast?', 1],
  ['walk',     'Did you take a walk?', 1],
  ['lunch',    'Did you eat lunch?', 1],
  ['veg',      'Did you eat a vegetable?', 1],
  ['protein',  'Did you get protein?', 1],
  ['outside',  'Did you spend 30+ minutes outside?', 1],
  ['skill',    'Did you practice a new skill?', 1],
  ['read',     'Did you read a chapter of a book?', 1],
  ['photo',    'Did you take a photo with your camera?', 1],
  ['write',    'Did you write something besides a journal entry?', 1],
  ['joy',      'Did you do something purely for the joy of it?', 1],
  ['dinner',   'Did you eat dinner?', 1],
  ['junk',     'Did you eat junk food?', 0],
  ['processed','Did you eat processed food?', 0],
  ['water',    'Did you drink 3 liters of water?', 1],
  ['mom',      'Did you call Mom?', 1],
  ['dad',      'Did you call Dad?', 1],
  ['sibs',     'Did you call your siblings?', 1],
  ['journal',  'Did you journal?', 1],
  ['teeth_pm', 'Did you brush your teeth tonight?', 1],
  ['bed10',    'Did you go to bed before 10 PM?', 1]
];
const seedQuestions = () => SEED.map((s, i) => ({ id: s[0], text: s[1], good: s[2], color: PALETTE[(i * 9) % 28], addedOn: '2000-01-01', off: [] }));

/* ---------- state & storage ---------- */
const STORE = 'done.app.v1';
let persist = true;
const freshState = () => ({ v: 1, questions: seedQuestions(), days: {}, settings: { theme: 'midnight', sound: true, volume: 0.6, weekStart: 0, lastBackup: null } });

function normalize(s) {
  const out = { v: 1, questions: [], days: {}, settings: Object.assign(freshState().settings, (s && s.settings) || {}) };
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
      const a = {}; Object.keys(d.a).forEach(id => { const v = d.a[id]; if (v === 1 || v === 0) a[id] = v; });
      out.days[k] = { a, done: d.done || null };
    });
  }
  const t = out.settings; if (!THEMES.some(x => x.id === t.theme)) t.theme = 'midnight';
  t.volume = clamp(Number(t.volume) || 0.6, 0, 1); t.weekStart = t.weekStart === 1 ? 1 : 0; t.sound = t.sound !== false;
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
const dayQs = k => state.questions.filter(q => applies(q, k));
function dayInfo(k) {
  const qs = dayQs(k), d = state.days[k], a = d ? d.a : {};
  let answered = 0, wins = 0;
  qs.forEach(q => { const v = a[q.id]; if (v === 1 || v === 0) { answered++; if (v === q.good) wins++; } });
  const total = qs.length;
  return { qs, a, total, answered, wins, any: answered > 0, complete: total > 0 && answered === total, score: total ? wins / total : 0, done: d && d.done };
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
      case 'clear': this.note(520, 0, .07, .08); break;
      case 'tab': this.note(760, 0, .06, .06, 1.12); break;
      case 'tick': this.note(620, 0, .05, .07); break;
      case 'add': this.note(523, 0, .14, .13); this.note(784, .08, .22, .12); break;
      case 'remove': this.note(440, 0, .2, .12, .6); break;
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
  const app = $('#app'), w = window.innerWidth, h = window.innerHeight;
  if (w <= h) { app.style.cssText = ''; return; }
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

function renderCheckin(anim) {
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
  if (!info.total) {
    list.innerHTML = '<div class="empty"><b>Nothing to ask yet</b>Add some questions on the Questions tab.</div>';
  } else {
    list.innerHTML = info.qs.map((q, i) => rowHTML(q, info.a[q.id], i)).join('');
  }
  void list.offsetWidth;
  if (anim) list.classList.add(anim === 'enter' ? 'enter' : anim);
  updateProgress(info, false);
  $('#checkinScroll').scrollTop = 0;
}
function rowHTML(q, v, i) {
  const has = v === 1 || v === 0, win = has && v === q.good;
  const cls = b => (b === v ? 'sel ' + (b === q.good ? 'win' : 'loss') : '');
  return '<div class="q ' + (has ? (win ? 'w' : 'l') : '') + '" data-id="' + esc(q.id) + '" style="--qc:' + q.color + ';--qi:' + ink(q.color) + ';--i:' + Math.min(i, 14) + '">' +
    '<i class="q-bar"></i><div class="q-text">' + esc(q.text) + '</div>' +
    '<div class="yn" role="group" aria-label="' + esc(q.text) + '">' +
    '<button type="button" class="yb yes ' + cls(1) + '" data-act="answer" data-a="1" aria-pressed="' + (v === 1) + '">Yes</button>' +
    '<button type="button" class="yb no ' + cls(0) + '" data-act="answer" data-a="0" aria-pressed="' + (v === 0) + '">No</button>' +
    '</div></div>';
}
function updateProgress(info, animate) {
  const ring = $('#ring'), C = 125.66;
  $('#ringTxt').textContent = info.total ? info.answered + '/' + info.total : '–';
  $('#ringArc').style.strokeDashoffset = C * (1 - (info.total ? info.answered / info.total : 0));
  ring.classList.toggle('full', info.complete);
  const foot = $('#qfoot');
  if (info.complete) {
    const t = info.done ? new Date(info.done) : null;
    const when = t ? t.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';
    if (!foot.querySelector('.logged')) {
      foot.innerHTML = '<div class="logged"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M7.5 12.5l3.2 3.2L16.5 9"/></svg><div><b>Check-in logged</b><span>' +
        info.wins + ' of ' + info.total + ' habits won' + (when ? ' · ' + when : '') + '</span></div></div>';
    } else foot.querySelector('span').textContent = info.wins + ' of ' + info.total + ' habits won' + (when ? ' · ' + when : '');
  } else foot.innerHTML = info.total ? '<div class="hint">Tap an answer again to clear it</div>' : '';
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
  const v = cleared ? undefined : val, has = v === 1 || v === 0;
  row.classList.toggle('w', has && v === q.good); row.classList.toggle('l', has && v !== q.good);
  $$('.yb', row).forEach(b => {
    const bv = Number(b.dataset.a), sel = bv === v;
    b.className = 'yb ' + (bv ? 'yes' : 'no') + (sel ? ' sel ' + (bv === q.good ? 'win' : 'loss') : '');
    b.setAttribute('aria-pressed', sel);
    if (sel) { void b.offsetWidth; b.classList.add('pop'); }
  });
  updateProgress(after, true);
  if (cleared) Sound.play('clear'); else if (after.complete && !before.complete) { Sound.play('done'); burst(); toast('Check-in logged ✓'); setTimeout(() => { const l = $('#qfoot .logged'); if (l) l.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, 250); }
  else Sound.play(val === 1 ? 'yes' : 'no');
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
  const t = todayKey();
  if (followToday && viewKey !== t) { viewKey = t; if (tab === 'checkin') renderCheckin('enter'); }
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
  const cells = qs.map(q => { const v = info.a[q.id]; return v === 1 || v === 0 ? (v === q.good ? '<i style="background:' + q.color + '"></i>' : '<i class="l"></i>') : '<i class="n"></i>'; }).join('');
  return '<div class="mosaic" style="--cols:' + cols + '">' + cells + '</div>';
}

function overallStreaks() {
  const today = todayKey(), first = firstDataKey(); if (!first) return { cur: 0, best: 0 };
  let cur = 0, k = today;
  if (!dayInfo(k).complete) k = addDays(k, -1);
  while (k >= first && dayInfo(k).complete) { cur++; k = addDays(k, -1); }
  let best = 0, run = 0;
  for (let d = first; d <= today; d = addDays(d, 1)) { if (dayInfo(d).complete) { run++; best = Math.max(best, run); } else run = 0; }
  return { cur, best };
}
function habitStreaks() {
  const today = todayKey(), first = firstDataKey(); const res = [];
  if (!first) return res;
  state.questions.filter(isActive).forEach(q => {
    let cur = 0, k = today;
    const st = d => { const rec = state.days[d]; if (!rec || !applies(q, d)) return null; const v = rec.a[q.id]; return v === 1 || v === 0 ? (v === q.good ? 1 : 0) : null; };
    if (st(k) === null) k = addDays(k, -1);
    while (k >= first && st(k) === 1) { cur++; k = addDays(k, -1); }
    let best = 0, run = 0;
    for (let d = first; d <= today; d = addDays(d, 1)) { if (st(d) === 1) { run++; best = Math.max(best, run); } else run = 0; }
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

function lineChart(pts, labels) {
  const W = 340, H = 128, pl = 30, pr = 8, pt = 10, pb = 22, n = pts.length;
  const x = i => pl + (n === 1 ? (W - pl - pr) / 2 : i * (W - pl - pr) / (n - 1));
  const y = v => pt + (1 - v) * (H - pt - pb);
  let g = '';
  [0, .5, 1].forEach(v => { g += '<line class="grid" x1="' + pl + '" x2="' + (W - pr) + '" y1="' + y(v) + '" y2="' + y(v) + '"/><text x="' + (pl - 6) + '" y="' + (y(v) + 3) + '" text-anchor="end">' + pct(v) + '</text>'; });
  let paths = '', areas = '', dots = '', seg = [];
  const flush = () => {
    if (!seg.length) return;
    let dd = 'M' + x(seg[0]) + ' ' + y(pts[seg[0]]);
    for (let j = 1; j < seg.length; j++) { const a = seg[j - 1], b = seg[j], mx = (x(a) + x(b)) / 2; dd += ' C' + mx + ' ' + y(pts[a]) + ' ' + mx + ' ' + y(pts[b]) + ' ' + x(b) + ' ' + y(pts[b]); }
    if (seg.length > 1) {
      paths += '<path class="ln" d="' + dd + '"/>';
      areas += '<path d="' + dd + ' L' + x(seg[seg.length - 1]) + ' ' + (H - pb) + ' L' + x(seg[0]) + ' ' + (H - pb) + 'Z" fill="url(#ga)"/>';
    }
    seg = [];
  };
  pts.forEach((v, i) => { if (v == null) flush(); else seg.push(i); }); flush();
  pts.forEach((v, i) => { if (v != null && n <= 31) dots += '<circle class="dot" cx="' + x(i) + '" cy="' + y(v) + '" r="' + (n > 12 ? 2.4 : 4) + '"/>'; });
  let lb = ''; labels.forEach((t, i) => { if (t) lb += '<text x="' + x(i) + '" y="' + (H - 5) + '" text-anchor="middle">' + t + '</text>'; });
  return '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img" aria-label="Score trend"><defs><linearGradient id="ga" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--accent)" stop-opacity=".32"/><stop offset="1" stop-color="var(--accent)" stop-opacity="0"/></linearGradient></defs>' + g + areas + paths + dots + lb + '</svg>';
}

function renderTrends(keepScroll) {
  const el = $('#trendsScroll'), today = todayKey(), view = tr.view, r = periodRange(view, tr.anchor);
  const keys = rangeKeys(r.start, r.end), elapsed = keys.filter(k => k <= today);
  // header
  $('#trLabel').textContent = periodLabel(view, r);
  $('#trNext').disabled = r.end >= today;
  $('#trSub').textContent = '';
  const seg = $('#trSeg'); seg.style.setProperty('--n', 3); seg.style.setProperty('--i', ['week', 'month', 'year'].indexOf(view));
  $$('button', seg).forEach(b => b.classList.toggle('on', b.dataset.v === view));

  const infos = {}; elapsed.forEach(k => infos[k] = dayInfo(k));
  const withData = elapsed.filter(k => infos[k].any);
  const totalDataDays = Object.keys(state.days).filter(k => Object.keys(state.days[k].a).length).length;
  const sc = overallStreaks();
  const done = elapsed.filter(k => infos[k].complete).length;
  const perfect = elapsed.filter(k => infos[k].complete && infos[k].wins === infos[k].total).length;
  const avg = withData.length ? mean(withData.map(k => infos[k].score)) : null;
  const periodWord = view === 'week' ? 'week' : view === 'month' ? 'month' : 'year';

  let h = '';
  h += '<div class="stats">' +
    '<div class="stat hero"><div class="n">' + done + '</div><div class="l">Check-ins done</div><div class="s">of ' + elapsed.length + ' days this ' + periodWord + '</div></div>' +
    '<div class="stat"><div class="n">' + (avg == null ? '–' : pct(avg) + '%') + '</div><div class="l">Average score</div><div class="s">habits won per day</div></div>' +
    '<div class="stat"><div class="n">' + perfect + '</div><div class="l">Perfect days</div><div class="s">every habit won</div></div>' +
    '<div class="stat"><div class="n">' + sc.cur + (sc.cur >= 3 ? ' 🔥' : '') + '</div><div class="l">Day streak</div><div class="s">best ever: ' + sc.best + '</div></div></div>';

  // --- Day blocks ---
  h += '<div class="card"><h3>' + (view === 'year' ? 'Your year in blocks' : 'Day blocks') + '</h3><div class="cap">' +
    (view === 'year' ? 'Brighter = a better day. Tap any day to open it.' : 'Each square is a habit, filled with its color when you won it. Tap a day to open it.') + '</div>';
  if (view === 'week') {
    const cols = Math.ceil(Math.max(1, state.questions.filter(isActive).length) / 2);
    h += keys.map(k => {
      const d = parseKey(k), inf = infos[k], fut = k > today, qs = fut ? state.questions.filter(isActive) : dayQs(k);
      return '<button type="button" class="wrow' + (k === today ? ' today' : '') + '" data-act="openDay" data-day="' + k + '"' + (fut ? ' disabled' : '') + '>' +
        '<div class="wl"><b>' + WEEKDAYS[d.getDay()].slice(0, 3) + '</b><span>' + d.getDate() + '</span></div>' +
        (fut ? '<div class="mosaic" style="--cols:' + cols + '">' + qs.map(() => '<i class="n"></i>').join('') + '</div>' : mosaic(k, Math.ceil(Math.max(1, qs.length) / 2))) +
        '<div class="wr' + (inf && inf.complete ? ' cmp' : '') + '">' + (inf && inf.any ? pct(inf.score) + '%' : '—') + '</div></button>';
    }).join('');
  } else if (view === 'month') {
    const first = parseKey(r.start), lead = (first.getDay() - state.settings.weekStart + 7) % 7, cols = Math.ceil(Math.sqrt(Math.max(1, state.questions.filter(isActive).length)));
    const heads = []; for (let i = 0; i < 7; i++) heads.push(WEEKDAYS[(i + state.settings.weekStart) % 7].charAt(0));
    h += '<div class="mhead">' + heads.map(x => '<span>' + x + '</span>').join('') + '</div><div class="mgrid">';
    for (let i = 0; i < lead; i++) h += '<div class="mtile blank"></div>';
    keys.forEach(k => {
      const inf = infos[k], d = parseKey(k), fut = k > today;
      h += '<button type="button" class="mtile' + (fut ? ' fut' : '') + (k === today ? ' today' : '') + (inf && inf.complete ? ' cmp' : '') + '" data-act="openDay" data-day="' + k + '"><span class="dn">' + d.getDate() + '</span>' +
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
    h += '<div class="card"><h3>Score trend</h3><div class="cap">How many habits you won each ' + (view === 'year' ? 'month (average)' : 'day') + '.</div>' + lineChart(pts, labs) + '</div>';
  }

  // --- Habit board ---
  const rates = habitRates(elapsed).sort((a, b) => b.rate - a.rate || b.a - a.a);
  if (rates.length) {
    h += '<div class="card"><h3>Habit scoreboard</h3><div class="cap">Share of answered days you won each habit this ' + periodWord + '.</div>';
    if (rates.length > 3) {
      const best = rates[0], worst = rates[rates.length - 1];
      h += '<div class="callouts"><div class="callout" style="--c:' + best.q.color + '"><small>🏆 Strongest</small><b><i></i>' + esc(labelOf(best.q)) + '</b></div>' +
        '<div class="callout" style="--c:' + worst.q.color + '"><small>🌱 Needs love</small><b><i></i>' + esc(labelOf(worst.q)) + '</b></div></div>';
    }
    h += rates.map(o => '<div class="hrow" style="--c:' + o.q.color + ';--w:' + pct(o.rate) + '%"><div class="hn"><i></i><span>' + esc(labelOf(o.q)) + '</span></div><div class="hp">' + pct(o.rate) + '%</div><div class="tr"><i></i></div></div>').join('');
    h += '</div>';
  }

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

  el.innerHTML = h;
  el.classList.remove('fade-in'); void el.offsetWidth; el.classList.add('fade-in');
  $$('#trendsScroll > *').forEach((c, i) => c.style.setProperty('--i', Math.min(i, 8)));
  if (keepScroll !== true) el.scrollTop = 0;
}

function dominoes() {
  const qs = state.questions.filter(isActive), rows = [];
  Object.keys(state.days).forEach(k => {
    const rec = state.days[k]; if (!Object.keys(rec.a).length) return;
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
  root.innerHTML = '<div class="backdrop" data-act="closeSheet"></div><div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>' + html + '</div>';
  void root.offsetWidth; root.classList.add('open');
  return $('.sheet', root);
}
function closeSheet() {
  const root = $('#sheets'); root.classList.remove('open');
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  setTimeout(() => { if (!root.classList.contains('open')) root.innerHTML = ''; }, 450);
}
function questionSheet(id) {
  const q = id ? state.questions.find(x => x.id === id) : null;
  const used = new Set(state.questions.filter(isActive).map(x => x.color));
  let color = q ? q.color : (PALETTE.find(c => !used.has(c)) || PALETTE[Math.floor(Math.random() * 28)]);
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
  const s = state.settings, dayCount = Object.keys(state.days).filter(k => Object.keys(state.days[k].a).length).length;
  const bk = s.lastBackup ? 'Last backup: ' + new Date(s.lastBackup).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }) : 'You haven’t made a backup yet.';
  let h = '<div class="sect">Color theme</div><div class="themes">' + THEMES.map(t =>
    '<button type="button" class="theme' + (s.theme === t.id ? ' on' : '') + '" data-act="theme" data-t="' + t.id + '"><div class="pv" style="background:linear-gradient(150deg,' + t.h1 + ',' + t.h2 + ')"><i style="background:' + t.a + '"></i><i style="background:' + t.bg + '"></i></div>' +
    '<div class="nm">' + t.name + '<span class="ck"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span></div></button>').join('') + '</div>';
  h += '<div class="sect">Preferences</div><div class="card">' +
    '<div class="set-row"><div>Sound effects<small>Soft sounds on answers and page changes</small></div><label class="sw"><input type="checkbox" id="sndSw"' + (s.sound ? ' checked' : '') + '><i></i></label></div>' +
    '<div class="set-row" style="display:block"><div>Volume</div><input type="range" id="volSl" min="0" max="100" value="' + pct(s.volume) + '" aria-label="Volume"></div>' +
    '<div class="set-row"><div>Week starts on</div><div class="seg" id="wkSeg" style="--n:2;--i:' + s.weekStart + ';width:150px"><button type="button" data-act="weekStart" data-v="0" class="' + (s.weekStart === 0 ? 'on' : '') + '">Sun</button><button type="button" data-act="weekStart" data-v="1" class="' + (s.weekStart === 1 ? 'on' : '') + '">Mon</button><i class="seg-ind"></i></div></div></div>';
  h += '<div class="sect">Backup & restore</div><div class="card"><div class="btns">' +
    '<button type="button" class="btn primary" data-act="export">' + icoUp + 'Export backup file</button>' +
    '<button type="button" class="btn" data-act="importFile">' + icoDown + 'Import from file</button>' +
    '<div class="btns two"><button type="button" class="btn" data-act="copyBackup">' + icoCopy + 'Copy</button><button type="button" class="btn" data-act="importPaste">' + icoPaste + 'Paste</button></div></div>' +
    '<div class="meta">' + bk + ' Your data lives only on this phone — <b style="color:var(--text)">' + dayCount + ' day' + (dayCount === 1 ? '' : 's') + '</b> and <b style="color:var(--text)">' + state.questions.filter(isActive).length + ' questions</b> right now. On iPhone, choose “Save to Files” in the share sheet.</div></div>';
  h += '<div class="sect">Danger zone</div><div class="card"><button type="button" class="btn danger" data-act="erase">Erase all data</button></div><div class="about">Done · v1.0</div>';
  $('#settingsScroll').innerHTML = h;
}
function backupPayload() { return { app: 'Done', version: 1, exportedAt: new Date().toISOString(), questions: state.questions, days: state.days, settings: state.settings }; }
function markBackup() { state.settings.lastBackup = Date.now(); save(); if (tab === 'settings') renderSettings(); }
async function exportBackup() {
  const json = JSON.stringify(backupPayload(), null, 2), name = 'Done-backup-' + todayKey() + '.json';
  try {
    const file = new File([json], name, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: 'Done backup' }); markBackup(); toast('Backup exported'); return; }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  try {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' })); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500); markBackup(); toast('Backup saved');
  } catch (e) { toast('Couldn’t save — try Copy instead'); }
}
async function copyBackup() {
  const json = JSON.stringify(backupPayload());
  try { await navigator.clipboard.writeText(json); markBackup(); toast('Backup copied to clipboard'); }
  catch (e) {
    const sheet = openSheet('<h2>Copy backup</h2><p class="sub">Select all the text below, copy it, and save it somewhere safe (Notes works well).</p><textarea class="field" id="cpTxt" readonly></textarea><div class="btns"><button type="button" class="btn" data-act="closeSheet">Done</button></div>');
    const t = $('#cpTxt', sheet); t.value = json; t.focus(); t.select(); markBackup();
  }
}
function parseBackup(text) {
  let o; try { o = JSON.parse(text); } catch (e) { throw new Error('That doesn’t look like a Done backup.'); }
  if (!o || !Array.isArray(o.questions) || typeof o.days !== 'object') throw new Error('That file isn’t a Done backup.');
  const s = normalize(o); if (!s.questions.length) throw new Error('The backup has no questions in it.'); return s;
}
function offerImport(text) {
  let inc; try { inc = parseBackup(text); } catch (e) { toast(e.message); return; }
  const n = Object.keys(inc.days).length;
  const sheet = openSheet('<h2>Import this backup?</h2><p class="sub">It contains <b>' + inc.questions.length + ' questions</b> and <b>' + n + ' day' + (n === 1 ? '' : 's') + '</b> of check-ins.</p>' +
    '<div class="btns"><button type="button" class="btn primary" id="imRep">Replace everything on this phone</button><button type="button" class="btn" id="imMerge">Merge with what’s here</button><button type="button" class="btn" data-act="closeSheet">Cancel</button></div>' +
    '<div class="meta">Merge keeps both sets of days; if the same answer exists in both, the backup wins.</div>');
  $('#imRep', sheet).addEventListener('click', () => { state = inc; afterImport('Backup restored'); });
  $('#imMerge', sheet).addEventListener('click', () => {
    inc.questions.forEach(q => { const i = state.questions.findIndex(x => x.id === q.id); if (i >= 0) state.questions[i] = q; else state.questions.push(q); });
    Object.keys(inc.days).forEach(k => { const l = state.days[k] || (state.days[k] = { a: {}, done: null }); Object.assign(l.a, inc.days[k].a); l.done = inc.days[k].done || l.done; });
    afterImport('Backup merged');
  });
}
function afterImport(msg) {
  save(); flush(); closeSheet(); applyTheme(state.settings.theme, true);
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
   EVENTS
   ============================================================ */
const actions = {
  tab: el => go(el.dataset.tab),
  prevDay: () => changeDay(-1),
  nextDay: () => changeDay(1),
  today: () => { viewKey = todayKey(); followToday = true; renderCheckin('slide-r'); Sound.play('tick'); },
  answer: el => setAnswer(el.closest('.q'), Number(el.dataset.a)),
  trView: el => { tr.view = el.dataset.v; tr.anchor = todayKey(); renderTrends(); Sound.play('tick'); },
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
  erase: () => confirmSheet('Erase everything?', 'This deletes all your check-ins and resets your questions to the starter list. Export a backup first if you might want it back.', 'Erase all data', () => {
    state = freshState(); save(); flush(); applyTheme(state.settings.theme, true); viewKey = todayKey(); followToday = true; renderSettings(); renderCheckin(); toast('All clear — fresh start');
  }, true),
  closeSheet: () => closeSheet()
};
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el || el.disabled) return;
  const fn = actions[el.dataset.act]; if (fn) fn(el, e);
});
document.addEventListener('change', e => {
  if (e.target.id === 'sndSw') { state.settings.sound = e.target.checked; save(); if (e.target.checked) Sound.play('yes'); }
  if (e.target.id === 'datePick') {
    const v = e.target.value, t = todayKey(); if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return;
    viewKey = v > t ? t : v; followToday = viewKey === t; renderCheckin('enter'); Sound.play('tick');
  }
});
document.addEventListener('input', e => {
  if (e.target.id === 'volSl') { state.settings.volume = e.target.value / 100; save(); }
});
document.addEventListener('change', e => { if (e.target.id === 'volSl') Sound.play('yes'); });
// keep scroll inside the scroll areas only (stops the whole page rubber-banding)
document.addEventListener('touchmove', e => { if (!e.target.closest('.scroll, .sheet, textarea')) e.preventDefault(); }, { passive: false });
['gesturestart', 'gesturechange', 'gestureend'].forEach(ev => document.addEventListener(ev, e => e.preventDefault()));

/* ============================================================
   DEMO DATA (only with ?demo in the URL — never saved)
   ============================================================ */
function loadDemo() {
  persist = false; state = freshState(); let seed = 11;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const base = {}; state.questions.forEach(q => base[q.id] = 0.3 + rnd() * 0.65);
  const t = todayKey();
  for (let i = 1; i <= 364; i++) {
    const k = addDays(t, -i); if (rnd() < 0.1) continue;
    const dow = parseKey(k).getDay(), wk = dow === 0 || dow === 6, mood = 0.8 + rnd() * 0.35 + (i < 40 ? 0.1 : 0), a = {};
    state.questions.forEach(q => {
      let p = base[q.id] * (wk ? 0.9 : 1.05) * mood; if (q.id === 'veg' && a.bed === q.good) p += 0.3; if (q.id === 'protein' && a.veg === 1) p += 0.2;
      a[q.id] = rnd() < clamp(p, 0.05, 0.97) ? q.good : 1 - q.good;
    });
    const skip = rnd() < 0.2 ? Math.floor(rnd() * 3) + 1 : 0, ids = state.questions.map(q => q.id);
    for (let s = 0; s < skip; s++) delete a[ids[Math.floor(rnd() * ids.length)]];
    state.days[k] = { a, done: Object.keys(a).length === ids.length ? new Date(k + 'T21:30:00').getTime() : null };
  }
  const a = {}; state.questions.slice(0, 11).forEach(q => a[q.id] = rnd() < .75 ? q.good : 1 - q.good); state.days[t] = { a, done: null };
}

/* ============================================================
   BOOT
   ============================================================ */
if (/[?&]demo/.test(location.search)) loadDemo();
if (/[?&]theme=/.test(location.search)) state.settings.theme = (location.search.match(/theme=(\w+)/) || [])[1] || state.settings.theme;
applyTheme(state.settings.theme, false);
applyOrientation();
$('#page-checkin').classList.add('active');
setTabIndicator();
renderCheckin('enter');
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
window.__done = { go, openDay, state: () => state, tr };
})();
