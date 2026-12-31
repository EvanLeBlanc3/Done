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
  ['joy',      'Did you do something purely for the joy of it?', 1],
  ['compliment','Did you compliment someone?', 1],
  ['kind',     'Did you do something kind for someone besides a compliment?', 1],
  ['dinner',   'Did you eat dinner?', 1],
  ['junk',     'Did you eat junk food?', 0],
  ['processed','Did you eat processed food?', 0],
  ['drink',    'Did you drink alcohol?', 0],
  ['smoke',    'Did you smoke anything?', 0],
  ['water',    'Did you drink 3 liters of water?', 1],
  ['buy',      'Did you buy something you didn’t need?', 0],
  ['doom',     'Did you doomscroll?', 0],
  ['game',     'Did you play a video game?', 0],
  ['mom',      'Did you call Mom?', 1],
  ['dad',      'Did you call Dad?', 1],
  ['sibs',     'Did you call your siblings?', 1],
  ['friend',   'Did you talk to a friend?', 1],
  ['journal',  'Did you journal?', 1],
  ['screens',  'Did you put screens away an hour before bed?', 1],
  ['teeth_pm', 'Did you brush your teeth tonight?', 1],
  ['bed10',    'Did you go to bed before 10 PM?', 1]
];
// the original 26 ids, in their v1.0 order (their colors are fixed by this order)
const ORIG = ['sleep','bed','teeth_am','vitamins','creatine','breakfast','walk','lunch','veg','protein','outside','skill','read','photo','write','joy','dinner','junk','processed','water','mom','dad','sibs','journal','teeth_pm','bed10'];
const SEED_VERSION = 2;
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
// existing installs: slip the newer starter questions into the right spots, starting today
function migrateSeed(st) {
  if ((st.seedV || 1) >= SEED_VERSION) return 0;
  const have = new Set(st.questions.map(q => q.id)), used = st.questions.map(q => q.color), today = todayKey(); let added = 0;
  SEED.forEach((row, i) => {
    if (ORIG.includes(row[0]) || have.has(row[0])) return;
    let idx = st.questions.length;
    for (let j = i - 1; j >= 0; j--) { const k = st.questions.findIndex(q => q.id === SEED[j][0]); if (k >= 0) { idx = k + 1; break; } }
    const color = pickColor(used); used.push(color);
    st.questions.splice(idx, 0, { id: row[0], text: row[1], good: row[2], color, addedOn: today, off: [] });
    have.add(row[0]); added++;
  });
  st.seedV = SEED_VERSION; return added;
}

/* ---------- state & storage ---------- */
const STORE = 'done.app.v1';
let persist = true;
const freshState = () => ({ v: 1, questions: seedQuestions(), days: {}, milestones: {}, recapSeen: {}, seedV: SEED_VERSION, settings: { theme: 'midnight', sound: true, volume: 0.6, weekStart: 0, lastBackup: null } });

function normalize(s) {
  const out = { v: 1, seedV: Number(s && s.seedV) || 1, questions: [], days: {}, milestones: null, recapSeen: {}, settings: Object.assign(freshState().settings, (s && s.settings) || {}) };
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
      const dd = { a, done: d.done || null }; if (typeof d.note === 'string' && d.note.trim()) dd.note = d.note.slice(0, 500); out.days[k] = dd;
    });
  }
  if (s && s.milestones && typeof s.milestones === 'object') { out.milestones = {}; Object.keys(s.milestones).forEach(id => { if (/^\d{4}-\d{2}-\d{2}$/.test(s.milestones[id])) out.milestones[id] = s.milestones[id]; }); }
  if (s && s.recapSeen && typeof s.recapSeen === 'object') Object.keys(s.recapSeen).forEach(id => { out.recapSeen[id] = 1; });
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
  if (!info.total) {
    list.innerHTML = '<div class="empty"><b>Nothing to ask yet</b>Add some questions on the Questions tab.</div>';
  } else {
    list.innerHTML = info.qs.map((q, i) => rowHTML(q, info.a[q.id], i)).join('');
  }
  void list.offsetWidth;
  if (anim) list.classList.add(anim === 'enter' ? 'enter' : anim);
  updateProgress(info, false);
  renderNote(k); renderBanner();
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
  $('#ringTxt').innerHTML = info.complete ? '<svg viewBox="0 0 24 24" aria-label="Complete"><path d="M6 12.5l4 4 8-9"/></svg>' : (info.total ? info.answered + '/' + info.total : '–');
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
  if (cleared) Sound.play('clear'); else if (after.complete && !before.complete) { Sound.play('done'); burst(); toast('Check-in logged ✓'); checkMilestones(true); setTimeout(() => { const l = $('#qfoot .logged'); if (l) scrollInto(l, 'nearest'); }, 250); }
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

  let h = recapCard(view, r);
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
        '<div class="wl"><b>' + WEEKDAYS[d.getDay()].slice(0, 3) + '</b><span>' + d.getDate() + '</span>' + (hasNote(k) ? '<em class="ndot"></em>' : '') + '</div>' +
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
      h += '<button type="button" class="mtile' + (fut ? ' fut' : '') + (k === today ? ' today' : '') + (inf && inf.complete ? ' cmp' : '') + '" data-act="openDay" data-day="' + k + '"><span class="dn">' + d.getDate() + '</span>' + (hasNote(k) ? '<em class="ndot abs"></em>' : '') +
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

  h += trophyCard(sc);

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
  h += '<div class="sect">Danger zone</div><div class="card"><button type="button" class="btn danger" data-act="erase">Erase all data</button></div><div class="about">Done · v1.2</div>';
  $('#settingsScroll').innerHTML = h;
}
function backupPayload() { return { app: 'Done', version: 1, exportedAt: new Date().toISOString(), questions: state.questions, days: state.days, milestones: state.milestones, recapSeen: state.recapSeen, seedV: state.seedV, settings: state.settings }; }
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
    Object.keys(inc.days).forEach(k => { const l = state.days[k] || (state.days[k] = { a: {}, done: null }); Object.assign(l.a, inc.days[k].a); l.done = inc.days[k].done || l.done; if (inc.days[k].note) l.note = inc.days[k].note; });
    state.milestones = Object.assign({}, state.milestones || {}, inc.milestones || {}); Object.assign(state.recapSeen, inc.recapSeen || {});
    afterImport('Backup merged');
  });
}
function afterImport(msg) {
  if (!state.milestones) state.milestones = {};
  migrateSeed(state);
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
  closeSheet: () => closeSheet(),
  openRecap: el => openRecap(el.dataset.v, el.dataset.a),
  bannerX: el => { state.recapSeen[el.dataset.id] = 1; save(); Sound.play('tick'); renderBanner(); },
  rcClose: () => closeRecap(),
  rcReplay: () => showSlide(0),
  celNext: () => { if (cel.i < cel.q.length - 1) { cel.i++; renderCel(); } else closeCel(); },
  badge: el => { const id = el.dataset.id, def = msDef(id); if (!def) return; if (state.milestones && state.milestones[id]) showCelebration([id], false); else { Sound.play('tick'); toast(def.title + ': ' + def.desc); } }
};
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el || el.disabled) return;
  const fn = actions[el.dataset.act]; if (fn) fn(el, e);
  const a = document.activeElement; if (a && a !== el && /^(TEXTAREA|INPUT)$/.test(a.tagName) && !el.contains(a)) a.blur();
});
document.addEventListener('change', e => {
  if (e.target.id === 'sndSw') { state.settings.sound = e.target.checked; save(); if (e.target.checked) Sound.play('yes'); }
  if (e.target.id === 'datePick') {
    const v = e.target.value, t = todayKey(); if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return;
    viewKey = v > t ? t : v; followToday = viewKey === t; renderCheckin('enter'); Sound.play('tick');
  }
});
document.addEventListener('input', e => {
  if (e.target.id === 'noteTx') { clearTimeout(noteT); const k = e.target.dataset.day, v = e.target.value; noteT = setTimeout(() => saveNote(k, v), 400); }
  if (e.target.id === 'volSl') { state.settings.volume = e.target.value / 100; save(); }
});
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
document.addEventListener('touchmove', e => { if (!e.target.closest('.scroll, .sheet, textarea, .cel-card')) e.preventDefault(); }, { passive: false });
['gesturestart', 'gesturechange', 'gestureend'].forEach(ev => document.addEventListener(ev, e => e.preventDefault()));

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
  const f = MS_DEFS.find(d => d.id === id); if (f) return f;
  const m = /^habit:(.+):(\d+)$/.exec(id); if (!m) return null;
  const q = state.questions.find(x => x.id === m[1]), n = Number(m[2]), h = HABIT_MS.find(a => a[0] === n); if (!q || !h) return null;
  return { id, kind: 'habit', n, title: h[1], desc: habitBase(q) + ': won ' + n + ' days in a row', color: q.color };
}
function evalMilestones() {
  const out = {}, first = firstDataKey(), today = todayKey(); if (!first) return out;
  let run = 0, total = 0, perfect = 0; const hr = {};
  for (let k = first; k <= today; k = addDays(k, 1)) {
    const inf = dayInfo(k), rec = state.days[k];
    if (inf.complete) { run++; total++; if (inf.wins === inf.total) perfect++; } else run = 0;
    STREAK_MS.forEach(a => { if (run >= a[0] && !out['streak:' + a[0]]) out['streak:' + a[0]] = k; });
    TOTAL_MS.forEach(a => { if (total >= a[0] && !out['total:' + a[0]]) out['total:' + a[0]] = k; });
    PERFECT_MS.forEach(a => { if (perfect >= a[0] && !out['perfect:' + a[0]]) out['perfect:' + a[0]] = k; });
    state.questions.forEach(q => {
      const v = rec && applies(q, k) ? rec.a[q.id] : undefined;
      hr[q.id] = (v === 1 || v === 0) && v === q.good ? (hr[q.id] || 0) + 1 : 0;
      HABIT_MS.forEach(a => { const id = 'habit:' + q.id + ':' + a[0]; if (hr[q.id] >= a[0] && !out[id]) out[id] = k; });
    });
  }
  return out;
}
function checkMilestones(celebrate) {
  if (!state.milestones) state.milestones = {};
  const found = evalMilestones(), fresh = [];
  Object.keys(found).forEach(id => { if (!state.milestones[id]) { state.milestones[id] = found[id]; fresh.push(id); } });
  if (!fresh.length) return;
  save();
  if (!celebrate) return;
  fresh.sort((a, b) => { const A = msDef(a), B = msDef(b); return (KIND_RANK[B.kind] - KIND_RANK[A.kind]) || (B.n - A.n); });
  const queue = fresh.filter(id => msDef(id)).slice(0, 4);
  setTimeout(() => showCelebration(queue, true), 1150);
}
function allTimeCounts() {
  let total = 0, perfect = 0;
  Object.keys(state.days).forEach(k => { const i = dayInfo(k); if (i.complete) { total++; if (i.wins === i.total) perfect++; } });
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
function showCelebration(ids, fresh) {
  if (!ids.length) return;
  cel.q = ids; cel.i = 0; cel.fresh = !!fresh;
  const el = $('#celebrate'); el.classList.add('open'); renderCel();
}
function renderCel() {
  const id = cel.q[cel.i], def = msDef(id); if (!def) return closeCel();
  const el = $('#celebrate'), last = cel.i === cel.q.length - 1, when = state.milestones && state.milestones[id];
  el.innerHTML = '<canvas id="confetti"></canvas><div class="cel-card"><div class="cel-glow"></div><div class="cel-badge">' + badgeSVG(def) + '</div>' +
    '<div class="cel-kicker">' + (cel.fresh ? 'Milestone unlocked' : 'Milestone earned') + '</div><h2>' + esc(def.title) + '</h2><p>' + esc(def.desc) + '</p>' +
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
    (habitIds.length ? '<div class="tg-h">Habit streaks</div><div class="trophies">' + habitIds.map(d => '<button type="button" class="trophy" data-act="badge" data-id="' + d.id + '">' + badgeSVG(d) + '<span>' + esc(d.desc.split(':')[0]) + '</span></button>').join('') + '</div>' : '') + '</div>';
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
  R.perfect = keys.filter(k => infos[k].complete && infos[k].wins === infos[k].total).length;
  R.answers = data.reduce((s, k) => s + infos[k].answered, 0);
  R.avg = data.length ? mean(data.map(k => infos[k].score)) : null;
  const pr = periodRange(view, shiftAnchor(view, r.start, -1)), pd = rangeKeys(pr.start, pr.end).filter(k => k <= today && dayInfo(k).any);
  R.prevAvg = pd.length >= 2 ? mean(pd.map(k => dayInfo(k).score)) : null;
  const minA = view === 'week' ? 2 : view === 'month' ? 3 : 7;
  R.rates = habitRates(keys).filter(o => o.a >= minA).sort((a, b) => b.rate - a.rate || b.a - a.a);
  let run = 0, best = 0, end = null;
  keys.forEach(k => { if (infos[k].complete) { run++; if (run > best) { best = run; end = k; } } else run = 0; });
  R.run = best; R.runEnd = end; R.runStart = best ? addDays(end, -(best - 1)) : null;
  let hb = null;
  state.questions.forEach(q => { let n = 0; keys.forEach(k => { const rec = state.days[k], v = rec && applies(q, k) ? rec.a[q.id] : undefined; if ((v === 1 || v === 0) && v === q.good) { n++; if (!hb || n > hb.n) hb = { q, n }; } else n = 0; }); });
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
  return R;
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

function buildSlides(R) {
  const S = [], v = R.view, word = WORD[v], title = periodTitle(v, R.r);
  const prevWord = v === 'week' ? 'last week' : v === 'month' ? 'last month' : 'last year';
  let bgi = 0;
  const add = (html, o) => S.push(Object.assign({ html, dur: 6500, bg: rcBg(bgi++) }, o || {}));
  // 1 intro
  S.push({ dur: 4800, bg: 'linear-gradient(165deg,var(--h1),var(--h2))', html:
    '<div class="rc-kicker">Done · Recap</div><div class="rc-hero">' + esc(title) + '</div><div class="rc-title">in review</div><div class="rc-sub">Let’s see how your ' + word + ' went.</div><div class="rc-hint">Tap to continue</div>' });
  // 2 showing up
  let viz = '';
  if (v === 'year') viz = '<div class="rc-bar"><i style="--w:' + pct(R.done.length / Math.max(1, R.keys.length)) + '%"></i></div>';
  else {
    const lead = v === 'month' ? (parseKey(R.r.start).getDay() - state.settings.weekStart + 7) % 7 : 0;
    viz = '<div class="rc-dots">' + '<i class="e"></i>'.repeat(lead) + R.keys.map((k, i) => '<i class="' + (R.infos[k].complete ? 'on' : R.infos[k].any ? 'part' : '') + '" style="--d:' + i + '"></i>').join('') + '</div>';
  }
  add('<div class="rc-kicker">Showing up</div><div class="rc-big">' + cnt(R.done.length) + '</div><div class="rc-title">full check-in' + (R.done.length === 1 ? '' : 's') + '</div>' + viz +
    '<div class="rc-sub">out of ' + R.keys.length + ' days · ' + R.answers.toLocaleString() + ' answers logged</div>');
  // 3 score
  const avgP = pct(R.avg), C = 326.7;
  let chip = '';
  if (R.prevAvg != null) { const d = avgP - pct(R.prevAvg); chip = '<div class="rc-chip">' + (d > 0 ? '▲ +' + d + ' pts' : d < 0 ? '▼ ' + d + ' pts' : 'Same as') + ' vs ' + prevWord + '</div>'; }
  add('<div class="rc-kicker">Habit win rate</div><div class="rc-ringwrap"><svg class="rc-ring" viewBox="0 0 120 120"><circle class="t" cx="60" cy="60" r="52"/><circle class="p" cx="60" cy="60" r="52" style="--off:' + (C * (1 - R.avg)).toFixed(1) + '"/></svg><div class="rc-ringtxt">' + cnt(avgP, '%') + '</div></div>' +
    '<div class="rc-title">of your habits won</div>' + chip + '<div class="rc-sub">' + (R.perfect ? R.perfect + ' perfect day' + (R.perfect === 1 ? '' : 's') + ' with every habit won' : 'Every day is a fresh shot at a perfect one') + '</div>');
  // 4 top habit
  if (R.rates.length) {
    const t = R.rates[0], rest = R.rates.slice(1, 3);
    S.push({ dur: 6800, bg: 'linear-gradient(165deg,' + shade(t.q.color, .38) + ',' + shade(t.q.color, .72) + ')', html:
      '<div class="rc-kicker">Your top habit</div><div class="rc-habit" style="--c:' + t.q.color + '">' + esc(habitName(t.q)) + '</div><div class="rc-big sm">' + cnt(pct(t.rate), '%') + '</div><div class="rc-sub">of the days you answered</div>' +
      (rest.length ? '<div class="rc-list">' + rest.map((o, i) => '<div class="rc-row"><span class="rk">' + (i + 2) + '</span><span class="nm">' + esc(habitName(o.q)) + '</span><b>' + pct(o.rate) + '%</b></div>').join('') + '</div>' : '') });
  }
  // 5 streak
  if (R.run >= 2 || (R.habitRun && R.habitRun.n >= 3)) {
    add('<div class="rc-kicker">On a roll</div>' + (R.run >= 2 ? '<div class="rc-big">' + cnt(R.run) + '</div><div class="rc-title">days in a row</div><div class="rc-sub">' + fmtDate(R.runStart) + ' → ' + fmtDate(R.runEnd) + ', every question answered</div>' : '<div class="rc-title">Streak machine</div>') +
      (R.habitRun && R.habitRun.n >= 3 ? '<div class="rc-card"><small>Longest habit streak</small><b style="--c:' + R.habitRun.q.color + '"><i></i>' + esc(habitName(R.habitRun.q)) + '</b><span>' + R.habitRun.n + ' days in a row</span></div>' : ''));
  }
  // 6 timing
  const dowHave = R.dow.filter(x => x != null).length, monHave = R.mon.filter(x => x != null).length;
  if (v === 'week' && R.data.length >= 2) {
    const bd = R.bestDay, d = parseKey(bd);
    add('<div class="rc-kicker">Your best day</div><div class="rc-hero sm">' + WEEKDAYS[d.getDay()] + '</div><div class="rc-sub">' + pct(R.infos[bd].score) + '% of your habits won, ' + fmtDate(bd) + '</div>' + rcBars(R.keys.map(k => R.infos[k].any ? R.infos[k].score : null), R.keys.map(k => WEEKDAYS[parseKey(k).getDay()].charAt(0)), R.keys.indexOf(bd)));
  } else if (v === 'month' && dowHave >= 3) {
    const mx = Math.max(...R.dow.map(x => x == null ? -1 : x)), bi = R.dow.indexOf(mx), bd = R.bestDay;
    add('<div class="rc-kicker">Your power day</div><div class="rc-hero sm">' + WEEKDAYS[R.dowOrder[bi]] + 's</div><div class="rc-sub">averaged ' + pct(mx) + '% · best single day: ' + fmtDate(bd) + ' (' + pct(R.infos[bd].score) + '%)</div>' + rcBars(R.dow, R.dowOrder.map(d => WEEKDAYS[d].charAt(0)), bi));
  } else if (v === 'year' && monHave >= 3) {
    const mx = Math.max(...R.mon.map(x => x == null ? -1 : x)), bi = R.mon.indexOf(mx);
    add('<div class="rc-kicker">Your best month</div><div class="rc-hero sm">' + MONTHS[bi] + '</div><div class="rc-sub">You averaged ' + pct(mx) + '% that month</div>' + rcBars(R.mon, MONTHS.map(m => m.charAt(0)), bi));
  }
  // 7 most improved
  const up = R.movers[0];
  if (up && up.d >= .1) add('<div class="rc-kicker">Glow-up</div><div class="rc-title">Most improved</div><div class="rc-habit" style="--c:' + up.q.color + '">' + esc(habitName(up.q)) + '</div><div class="rc-fromto"><span>' + pct(up.from) + '%</span><svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg><b>' + pct(up.to) + '%</b></div><div class="rc-sub">first half → second half of the ' + word + '</div>');
  // 8 room to grow
  if (R.rates.length >= 4) {
    const w = R.rates[R.rates.length - 1];
    if (w.rate < R.rates[0].rate) add('<div class="rc-kicker">Room to grow</div><div class="rc-habit" style="--c:' + w.q.color + '">' + esc(habitName(w.q)) + '</div><div class="rc-big sm">' + cnt(pct(w.rate), '%') + '</div><div class="rc-sub">That’s your best shot at leveling up next ' + word + '. One more win a week adds up fast.</div>');
  }
  // 9 trophies
  if (R.trophies.length) add('<div class="rc-kicker">Trophies</div><div class="rc-title">' + R.trophies.length + ' milestone' + (R.trophies.length === 1 ? '' : 's') + ' earned</div><div class="rc-badges">' + R.trophies.slice(0, 6).map(id => { const d = msDef(id); return '<div><div class="rb">' + badgeSVG(d) + '</div><span>' + esc(d.title) + '</span></div>'; }).join('') + '</div>' + (R.trophies.length > 6 ? '<div class="rc-sub">+' + (R.trophies.length - 6) + ' more in your trophy case</div>' : ''));
  // 10 notes
  if (R.notes.length) S.push({ dur: 9000, bg: rcBg(bgi++), html: '<div class="rc-kicker">Notes to self</div><div class="rc-title">Moments you wrote down</div><div class="rc-notes">' + R.notes.map(k => '<div class="rc-note"><small>' + WEEKDAYS[parseKey(k).getDay()].slice(0, 3) + ', ' + fmtDate(k) + ' · ' + pct(R.infos[k].score) + '%</small>' + esc(state.days[k].note.length > 160 ? state.days[k].note.slice(0, 157) + '…' : state.days[k].note) + '</div>').join('') + '</div>' + (R.noteCount > 3 ? '<div class="rc-sub">You wrote ' + R.noteCount + ' notes this ' + word + '</div>' : '') });
  // 11 persona
  const P = personaOf(R);
  add('<div class="rc-kicker">Your ' + word + ' vibe</div><div class="rc-hero sm">' + esc(P[0]) + '</div><div class="rc-sub wide">' + esc(P[1]) + '</div>');
  // 12 summary
  const top = R.rates[0];
  S.push({ dur: Infinity, last: true, bg: 'linear-gradient(165deg,var(--h1),var(--h2))', html:
    '<div class="rc-kicker">That’s a wrap</div><div class="rc-title">' + esc(title) + '</div><div class="rc-sum"><div><b>' + R.done.length + '</b><span>check-ins</span></div><div><b>' + avgP + '%</b><span>win rate</span></div><div><b>' + R.run + '</b><span>best streak</span></div><div><b>' + R.perfect + '</b><span>perfect days</span></div></div>' +
    (top ? '<div class="rc-card"><small>Top habit</small><b style="--c:' + top.q.color + '"><i></i>' + esc(habitName(top.q)) + '</b></div>' : '') +
    '<div class="rc-btns"><button type="button" class="rc-btn p" data-act="rcClose">Done</button><button type="button" class="rc-btn" data-act="rcReplay">Replay</button></div>' });
  return S;
}
function rcBars(vals, labels, hi) {
  const have = vals.filter(x => x != null), mn = Math.min(...have), rg = Math.max(...have) - mn;
  return '<div class="rc-bars">' + vals.map((x, i) => '<div class="b' + (i === hi ? ' hi' : '') + '"><i style="--h:' + (x == null ? 4 : rg < .02 ? 50 : 18 + (x - mn) / rg * 82) + 'px;--d:' + i + '"></i><span>' + labels[i] + '</span></div>').join('') + '</div>';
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
    '<div class="rc-prog">' + rc.slides.map(() => '<i><b></b></i>').join('') + '</div>' +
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
  if (!init) { nw.style.background = s.bg; nw.style.zIndex = 2; old.style.zIndex = 1; void nw.offsetWidth; nw.classList.add('on'); clearTimeout(old._t); old._t = setTimeout(() => old.classList.remove('on'), 560); } else rc.f = 0;
  rc.counters.forEach(cancelAnimationFrame); rc.counters = [];
  $$('.cnt', st).forEach(el => countUp(el));
  if (!init) Sound.play(s.last ? 'done' : 'tick');
}
function countUp(el) {
  const target = Number(el.dataset.n) || 0, suf = el.dataset.suf || '';
  if (reducedMotion() || !target) { el.textContent = target + suf; return; }
  const t0 = performance.now(), dur = 1100;
  (function f(t) { if (!el.isConnected) return; const p = clamp((t - t0 - 250) / dur, 0, 1), e = 1 - Math.pow(1 - p, 3); el.textContent = Math.round(target * e) + suf; if (p < 1) rc.counters.push(requestAnimationFrame(f)); })(t0);
}
function rcLoop(t) {
  if (!rc.open) return;
  const dt = t - rc.last; rc.last = t;
  if (!rc.paused && !document.hidden && rc.dur !== Infinity) {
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
  state.milestones = null;
}

/* ============================================================
   BOOT
   ============================================================ */
if (/[?&]demo/.test(location.search)) loadDemo();
if (/[?&]theme=/.test(location.search)) state.settings.theme = (location.search.match(/theme=(\w+)/) || [])[1] || state.settings.theme;
const newQs = migrateSeed(state); if (newQs) save();
if (!state.milestones) { state.milestones = evalMilestones(); save(); }
applyTheme(state.settings.theme, false);
applyOrientation();
$('#page-checkin').classList.add('active');
setTabIndicator();
renderCheckin('enter');
if (newQs) setTimeout(() => toast(newQs + ' new questions added to today'), 700);
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
window.__done = { go, openDay, state: () => state, tr, openRecap, checkMilestones, evalMilestones, showCelebration, buildRecap, buildSlides, pendingRecap };
})();
