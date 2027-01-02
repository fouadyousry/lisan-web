/* app.js */
/* لِسان — MVP: إنجليزي A1 بالمصري.
   محتوى أوفلاين · صوت بجهاز المستخدم · تقدم محفوظ محلياً · وضع فاتح وداكن · امتحان بعد كل وحدة. */
const app = document.getElementById('app');
const KEY = 'lisan_v1';
/* كل حساب ليه تقدمه لوحده؛ الزائر ليه تقدمه. المفتاح بيتحدد من طبقة الحساب. */
function stateKey() { const u = Account.current(); return (u && !u.guest) ? KEY + ':' + u.uid : KEY; }
const LEVELS = [
  { code: 'A1', title: 'A1 مبتدئ', sub: 'الأساسيات: تعارف، أرقام، أكل، أماكن' },
  { code: 'A2', title: 'A2 ما قبل المتوسط', sub: 'حياة يومية، ماضي ومستقبل بسيط' },
  { code: 'B1', title: 'B1 متوسط', sub: 'مواقف حقيقية ومحادثات أطول' },
  { code: 'B2', title: 'B2 فوق المتوسط', sub: 'شغل ودراسة وسفر' },
  { code: 'C1', title: 'C1 متقدم', sub: 'طلاقة ودقة في التعبير' }
];

let DATA = null, UNIT = null, LESSON = null;
/* الكورسات: إنجليزي وإسباني. الكورس النشط في DATA، والتاني محفوظ على جنب. */
let DATA_EN = null, DATA_ES = null, DATA_ZH = null, DATA_DE = null;
const BRAND = window.BRAND || { name: 'لسان', name_en: 'Lisan', tag_ar: 'لسانك هيتفك',
  tagline_ar: 'لسان واحد… كل اللغات — دروس قصيرة، صوت واضح، وتمارين كل يوم.', ver: '2.2.0' };
const APP_NAME = BRAND.name;
const APP_NAME_EN = BRAND.name_en || '';
const APP_VER = BRAND.ver;

let LANG = (function () { try { return localStorage.getItem('lisan_lang_v1') || 'en'; } catch (e) { return 'en'; } })();
function courseData(l) {
  if (l === 'tr') return DATA_TR;
  if (l === 'fr') return DATA_FR;
  if (l === 'zh') return DATA_ZH;
  if (l === 'de') return DATA_DE;
  if (l === 'es') return DATA_ES;
  return DATA_EN;
}
function courseName() { return (DATA && DATA.course && DATA.course.name_ar) || 'إنجليزي'; }
function courseFlag() { return LANG || 'en'; }
function courseAdj() { return (DATA && DATA.course && DATA.course.adj_ar) || 'الإنجليزي'; }
function uKey(code) { return (LANG && LANG !== 'en') ? LANG + ':' + code : code; }
/* مدى المستويات المتاح فعلًا للغة: الإنجليزية والإسبانية A1→C1، والباقي A1 لحد ما يكمل */
function langRange(code) {
  const d = courseData(code);
  const codes = (d && d.levels && d.levels.length) ? d.levels.map(function (l) { return l.code; }) : ['A1'];
  return codes.length > 1 ? codes[0] + ' → ' + codes[codes.length - 1] : codes[0];
}
function applyTtsLang() {
  const l = (DATA && DATA.course && DATA.course.tts_lang) || 'en-US';
  try { if (window.AndroidTTS && window.AndroidTTS.setLang) window.AndroidTTS.setLang(l); } catch (e) {}
  try { if (window.AndroidVoice && window.AndroidVoice.setLang) window.AndroidVoice.setLang(l); } catch (e) {}
}
function setLang(l) {
  LANG = l;
  try { localStorage.setItem('lisan_lang_v1', l); } catch (e) {}
  DATA = courseData(l) || DATA_EN;
  LEVEL = (function () {
    try {
      const saved = localStorage.getItem('lisan_level_v1') || 'A1';
      const lv = (DATA.levels || []).find(x => x.code === saved && x.units && x.units.length);
      return lv ? saved : 'A1';
    } catch (e) { return 'A1'; }
  })();
  applyTtsLang();
}
let ST = load();
let Q = null;
let RERENDER = null;
let LEVEL = (function () { try { return localStorage.getItem('lisan_level_v1') || 'A1'; } catch (e) { return 'A1'; } })();

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(stateKey()) || '{}');
    const st = Object.assign({ xp: 0, streak: 0, best: 0, lastDay: null, progress: {}, theme: null, srs: {}, errors: {} }, raw);
    if ((st.streak || 0) > (st.best || 0)) st.best = st.streak;
    // ترقية تلقائية من نظام التكرار القديم (سلم ثابت) لـ SM-2
    Object.keys(st.srs || {}).forEach(k => {
      const s = st.srs[k];
      if (s && s.r !== undefined && s.ef === undefined) {
        st.srs[k] = { ef: s.e || EF_START, i: s.i || 1, reps: s.r || 0, lapses: 0, due: s.due || today(), q: null };
      }
    });
    return st;
  } catch (e) { return { xp: 0, streak: 0, best: 0, lastDay: null, progress: {}, theme: null, srs: {}, errors: {} }; }
}
function saveLocal() { try { localStorage.setItem(stateKey(), JSON.stringify(ST)); } catch (e) {} }
/* الحفظ المحلي الأول (أوفلاين)، وبعده مزامنة في الخلفية لو فيه حساب */
function save() { saveLocal(); if (window.Sync) Sync.touch(ST); }
/* اليوم بالتوقيت المحلي بتاع الجهاز، مش UTC.
   قبل كده كان UTC فاليوم كان بيتقلب الساعة ٢ بالليل في مصر، والستريك كان بيغلط. */
function today() {
  const d = new Date();
  const p = n => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}
function done(id) { return !!(ST.progress[id] && ST.progress[id].done); }
function scoreOf(id) { return (ST.progress[id] && ST.progress[id].score) || 0; }
function testId(unitId) { return 'test-' + unitId; }
function pct(a, b) { return b ? Math.round((a / b) * 100) : 0; }
function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[a[i], a[j]] = [a[j], a[i]]; } return a; }
function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }


/* الكلمات اللاتينية جوه جملة عربية بتلبّك ترتيب العلامات، فبنعزلها كوحدة لوحدها */
function decodeEnt(t) { return String(t == null ? '' : t).replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'); }
function rtlSafe(text) {
  return esc(decodeEnt(text)).replace(/([A-Za-z\u00C0-\u024F][A-Za-z\u00C0-\u024F'’\-]*(?:\s+[A-Za-z\u00C0-\u024F][A-Za-z\u00C0-\u024F'’\-]*)*)/g, '<bdi>$1</bdi>');
}
/* بتحوّل **النص** لخط عريض بعد الـescape، عشان ردود الموديل فيها markdown */
function fmt(s) { return esc(s).replace(/\*\*([^*\n]{1,90})\*\*/g, '<b>$1</b>'); }
function norm(s) { return String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9' \u4e00-\u9fff]/g, '').replace(/\s+/g, ' ').trim(); }

/* ---------------- تقييم النطق (Pron) ----------------
   بنقارن اللي اتعرّف عليه بالأصل كلمة بكلمة. مش مقارنة حرفية: بنسمح بفرق
   بسيط في الحروف (a/an، حرف ناقص، جمع) عشان أخطاء التعرّف الآلي ما تتحسبش
   غلطة نطق. اللي بيتقاس فعلاً: الكلمات اللي اتقالت صح، واللي اتبهدلت،
   واللي ناقصة، واللي زادت — وبنطلع أقصى 3 كلمات يركّز عليهم. */
const Pron = (function () {
  function lev(a, b) {
    a = String(a); b = String(b);
    const n = a.length, m = b.length;
    if (!n) return m;
    if (!m) return n;
    let prev = new Array(m + 1), cur = new Array(m + 1);
    for (let j = 0; j <= m; j++) prev[j] = j;
    for (let i = 1; i <= n; i++) {
      cur[0] = i;
      for (let j = 1; j <= m; j++) {
        const cost = a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1;
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      }
      const t = prev; prev = cur; cur = t;
    }
    return prev[m];
  }
  function sim(a, b) {
    const m = Math.max(String(a).length, String(b).length);
    return m ? 1 - lev(a, b) / m : 1;
  }
  function toks(s) {
    const t = norm(s);
    if (/[\u4e00-\u9fff]/.test(t)) return t.replace(/[^\u4e00-\u9fff]/g, '').split('');
    return t.split(' ').filter(Boolean);
  }
  /* محاذاة كلمة بكلمة (DP): استبدال بتكلفة الاختلاف، وحذف/إضافة بتكلفة 1 */
  function align(t, s) {
    const n = t.length, m = s.length;
    const D = [];
    for (let i = 0; i <= n; i++) D.push(new Array(m + 1).fill(0));
    for (let i = 1; i <= n; i++) D[i][0] = i;
    for (let j = 1; j <= m; j++) D[0][j] = j;
    for (let i = 1; i <= n; i++) {
      for (let j = 1; j <= m; j++) {
        const sub = D[i - 1][j - 1] + (1 - sim(t[i - 1], s[j - 1]));
        D[i][j] = Math.min(sub, D[i - 1][j] + 1, D[i][j - 1] + 1);
      }
    }
    const out = [];
    let i = n, j = m;
    while (i > 0 || j > 0) {
      if (i > 0 && j > 0) {
        const sub = D[i - 1][j - 1] + (1 - sim(t[i - 1], s[j - 1]));
        if (Math.abs(D[i][j] - sub) < 1e-9) { out.push({ t: t[i - 1], s: s[j - 1], r: sim(t[i - 1], s[j - 1]) }); i--; j--; continue; }
      }
      if (i > 0 && Math.abs(D[i][j] - (D[i - 1][j] + 1)) < 1e-9) { out.push({ t: t[i - 1], s: null, r: 0 }); i--; continue; }
      out.push({ t: null, s: s[j - 1], r: 0 }); j--;
    }
    return out.reverse();
  }
  function score(target, said) {
    const t = toks(target), s = toks(said);
    const words = [];
    let good = 0;
    const extra = [];
    for (const p of align(t, s)) {
      if (p.t === null) { extra.push(p.s); continue; }
      const need = p.t.length <= 3 ? 0.99 : (p.t.length <= 5 ? 0.82 : 0.88);
      const ok = p.s !== null && (p.t === p.s || p.r >= need);
      if (ok) good++;
      words.push({ w: p.t, got: p.s, ok, r: p.r });
    }
    const pctOk = t.length ? Math.round((good / t.length) * 100) : 0;
    const focus = words.filter(w => !w.ok).sort((a, b) => a.r - b.r).slice(0, 3).map(w => w.w);
    return { pct: pctOk, words, focus, extra, said: s.join(' '), target: t.join(' ') };
  }
  return { score, sim, lev };
})();

/* ---------------- تسجيل صوت المتعلم (Rec) ----------------
   التمارين بتسجل بالمايك بنفس إذن الصوت اللي التعرّف بيستخدمه، والتسجيل
   بيتحفظ لكل عنصر عشان تقدر تسمعه وتقارنه بالأصل. لو التسجيل مش متاح على
   الجهاز (WebView قديم مثلاً) التمرين بيكمل عادي من غير الزرارين. */
const Rec = (function () {
  let stream = null, mr = null, chunks = [], player = null;
  const store = new Map();

  function supported() {
    return typeof navigator !== 'undefined' && navigator.mediaDevices &&
      typeof navigator.mediaDevices.getUserMedia === 'function' &&
      typeof window.MediaRecorder === 'function';
  }
  function pickMime() {
    const cands = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
    for (let i = 0; i < cands.length; i++) {
      try { if (MediaRecorder.isTypeSupported(cands[i])) return cands[i]; } catch (e) {}
    }
    return '';
  }
  async function start() {
    if (!supported() || mr) return false;
    try {
      if (!stream) stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = pickMime();
      mr = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      chunks = [];
      mr.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
      mr.start();
      return true;
    } catch (e) { mr = null; return false; }
  }
  function stop() {
    return new Promise(resolve => {
      if (!mr || mr.state === 'inactive') { mr = null; return resolve(null); }
      const m = mr; mr = null;
      m.onstop = () => {
        try {
          if (!chunks.length) return resolve(null);
          resolve(new Blob(chunks, { type: chunks[0].type || 'audio/webm' }));
        } catch (e) { resolve(null); }
      };
      try { m.stop(); } catch (e) { resolve(null); }
    });
  }
  /* بيحفظ التسجيل على العنصر نفسه، فلو رجع لنفس السؤال يلاقيه موجود */
  function keep(itemId, blob) {
    if (!itemId || !blob) return null;
    const old = store.get(itemId);
    if (old) { try { URL.revokeObjectURL(old.url); } catch (e) {} }
    const rec = { url: URL.createObjectURL(blob), at: Date.now(), bytes: blob.size };
    store.set(itemId, rec);
    return rec;
  }
  function get(itemId) { return store.get(itemId) || null; }
  function play(itemId) {
    const r = get(itemId);
    if (!r) return false;
    try {
      if (player) { try { player.pause(); } catch (e) {} }
      player = new Audio(r.url);
      const p = player.play();
      if (p && p.catch) p.catch(() => {});
      return true;
    } catch (e) { return false; }
  }
  function has(itemId) { return !!get(itemId); }
  return { supported, start, stop, keep, get, has, play };
})();

/* ---------------- spaced repetition (تباعد زمني) ----------------
   كل عنصر ليه موعد مراجعة. الإجابة الصح بتزوّد الفترة: 1 → 3 → 7 → 16 → 35 → 70 يوم.
   الغلط بيرجّع العنصر لبكرة. */
/* التكرار المتباعد — SM-2 (نفس خوارزمية SuperMemo 2 اللي Anki مبني عليها)
   كل عنصر ليه معامل سهولة EF (بيبدأ 2.5) وفترة (بالأيام) وعدد نجاحات وعدد تعثّرات.
   بنقيّم الإجابة بـ4 درجات: غلط=0 · صح بصعوبة=3 · صح=4 · صح بسرعة=5.
   النجاح: EF += 0.1 - (5-q)*(0.08 + (5-q)*0.02)  [بحد أدنى 1.3]
   الفترة: 1 يوم → 6 أيام → الفترة السابقة × EF (بعد كده بتكبر لوحدها).
   الغلط: إعادة تعلّم — العنصر يترجع نفس الجلسة، والفترة تبدأ من 1 يوم تاني، والـEF ينقص 0.2.
   العنصر اللي بيتعثّر 4 مرات بيبقى leech وبيدخل "أخطائي" للتدريب المركّز. */
const EF_START = 2.5, EF_MIN = 1.3, EF_MAX = 2.8, LEECH_AT = 4;
function addDays(dateStr, n) {
  // UTC صريح: بالتوقيت المحلي (مصر +2) اليوم كان بيرجع نفسه
  const d = new Date(dateStr + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
function newSrs() { return { ef: EF_START, i: 0, reps: 0, lapses: 0, due: today(), q: null }; }
function srsOf(id) {
  if (!ST.srs) ST.srs = {};
  if (!ST.srs[id]) ST.srs[id] = newSrs();
  return ST.srs[id];
}
function gradeSrs(id, q) {
  const s = srsOf(id);
  if (q < 3) {
    s.lapses = (s.lapses || 0) + 1;
    s.reps = 0;
    s.ef = Math.max(EF_MIN, s.ef - 0.2);
    s.i = 0;
    s.due = today();
    if (s.lapses >= LEECH_AT) s.leech = true;
  } else {
    s.reps = (s.reps || 0) + 1;
    s.ef = Math.min(EF_MAX, Math.max(EF_MIN, s.ef + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))));
    if (s.reps === 1) s.i = 1;
    else if (s.reps === 2) s.i = 6;
    else s.i = Math.max(1, Math.round((s.i || 1) * s.ef));
    s.due = addDays(today(), s.i);
  }
  s.q = q;
  s.last = today();
  return s;
}
function allUnits() {
  if (DATA && DATA.levels && DATA.levels.length) return DATA.levels.reduce((a, l) => a.concat(l.units || []), []);
  return (DATA && DATA.units) ? DATA.units : [];
}
function levelOf(code) { return (((DATA && DATA.levels) || []).find(l => l.code === code)) || null; }
function levelUnits(code) {
  const lv = levelOf(code || LEVEL);
  return (lv && lv.units) ? lv.units : [];
}
function curUnits() {
  const u = levelUnits(LEVEL);
  return u.length ? u : ((DATA && DATA.units) || []);
}
function levelLessons(code) { return levelUnits(code).reduce((a, u) => a.concat(u.lessons), []); }
function levelDoneAll(code) { const ls = levelLessons(code); return ls.length > 0 && ls.every(l => done(l.id)); }
function levelUnlocked(code) {
  if (code === 'A1') return true;
  if (!levelLessons(code).length) return false;
  if (levelDoneAll('A1')) return true;
  return !!(ST.unlock && Object.prototype.hasOwnProperty.call(ST.unlock, uKey(code)));
}
function allItems() {
  const out = [];
  allUnits().forEach(u => u.lessons.forEach(l => l.items.forEach(it => out.push(it))));
  return out;
}
function findItem(id) {
  let hit = null;
  allUnits().forEach(u => u.lessons.forEach(l => l.items.forEach(it => { if (it.id === id) hit = it; })));
  return hit;
}
function dueItems(limit) {
  const t = today();
  const all = allItems().filter(it => {
    const s = ST.srs && ST.srs[it.id];
    return s && s.due && s.due <= t;
  });
  return shuffle(all).slice(0, limit || 15);
}
/* أخطائي: العناصر اللي غلطت فيها أكتر من مرة صح — للتدريب المركّز */
function errorItems(limit) {
  const ids = Object.keys(ST.errors || {});
  const out = [];
  ids.forEach(id => { const it = findItem(id); if (it) out.push(it); });
  return shuffle(out).slice(0, limit || 12);
}
/* تسجيل الإجابة: الدرجة من الصحة + السرعة، وتحديث أخطائي، وإعادة السؤال آخر الجلسة */
function recordAnswer(id, ok) {
  const ms = Q && Q.t0 ? Date.now() - Q.t0 : 6000;
  const q = ok ? (ms < 4000 ? 5 : ms < 9000 ? 4 : 3) : 0;
  gradeSrs(id, q);
  if (!ST.errors) ST.errors = {};
  const cur = Q && Q.list ? Q.list[Q.i] : null;
  const isRetry = !!(cur && cur.retry);
  if (!ok) ST.errors[id] = (ST.errors[id] || 0) + 1;
  else if (ST.errors[id] && !isRetry) { ST.errors[id] -= 1; if (ST.errors[id] <= 0) delete ST.errors[id]; }
  if (Q) {
    if (cur && !cur.retry) { if (ok) Q.correctFirst = (Q.correctFirst || 0) + 1; else Q.wrongFirst = (Q.wrongFirst || 0) + 1; }
    if (!ok && cur) {
      Q.requeued = Q.requeued || {};
      if (!Q.requeued[id]) {
        Q.requeued[id] = 1;
        const it = findItem(id);
        if (it) Q.list.push({ type: it.en.trim().split(/\s+/).length > 1 ? 'order' : 'type', item: it, retry: true });
      }
    }
  }
  save();
}

/* ---------------- theme ---------------- */
function applyTheme() {
  const sys = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  document.documentElement.dataset.theme = ST.theme || sys;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', (ST.theme || sys) === 'dark' ? '#0a1220' : '#0f766e');
}
function isDark() { return document.documentElement.dataset.theme === 'dark'; }
function toggleTheme() {
  ST.theme = isDark() ? 'light' : 'dark';
  save(); applyTheme(); toast(isDark() ? 'الوضع الداكن' : 'الوضع الفاتح');
}
const SUN = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4"/></svg>';
const MOON = '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';

// ==== SVG icon set (no emoji anywhere in the UI) ====
const ICO = {"book": "<svg width=\"__S__\" height=\"__S__\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M4 5.5A2.5 2.5 0 0 1 6.5 3H19v16H6.5A2.5 2.5 0 0 0 4 21.5z\"/><path d=\"M19 19v2H6.5\"/></svg>", "chat": "<svg width=\"__S__\" height=\"__S__\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M20 4H4a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h4v4l5-4h7a1 1 0 0 0 1-1V5a1 1 0 0 0-1-1z\"/></svg>", "work": "<svg width=\"__S__\" height=\"__S__\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><rect x=\"3\" y=\"7\" width=\"18\" height=\"13\" rx=\"2\"/><path d=\"M9 7V5h6v2M3 12h18M10 12v2h4v-2\"/></svg>", "health": "<svg width=\"__S__\" height=\"__S__\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M12 20s-7-4.3-7-9a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 4.7-7 9-7 9z\"/></svg>", "food": "<svg width=\"__S__\" height=\"__S__\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><circle cx=\"13\" cy=\"13\" r=\"7\"/><circle cx=\"13\" cy=\"13\" r=\"2.5\"/><path d=\"M4 3v6a2 2 0 0 0 4 0V3M6 9v12\"/></svg>", "leaf": "<svg width=\"__S__\" height=\"__S__\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M20 4C9 4 4 9 4 15a5 5 0 0 0 5 5c6 0 11-5 11-16z\"/><path d=\"M4 20l9-9\"/></svg>", "hands": "<svg width=\"__S__\" height=\"__S__\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M2 11l4-3 4 3 4-3 4 3\"/><path d=\"M7 11v5a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2v-5\"/><path d=\"M12 18v3\"/></svg>", "home": "<svg width=\"__S__\" height=\"__S__\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z\"/></svg>", "numbers": "<svg width=\"__S__\" height=\"__S__\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M6 3L4.5 21M14 3l-1.5 18M3 8.5h17M2.5 15.5h17\"/></svg>", "map": "<svg width=\"__S__\" height=\"__S__\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M9 3L3 6v15l6-3 6 3 6-3V3l-6 3z\"/><path d=\"M9 3v15M15 6v15\"/></svg>", "plane": "<svg width=\"__S__\" height=\"__S__\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M2 14l20-8-8 20-2-8z\"/></svg>", "bus": "<svg width=\"__S__\" height=\"__S__\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><rect x=\"4\" y=\"4\" width=\"16\" height=\"13\" rx=\"2\"/><path d=\"M4 11h16M8 17v2M16 17v2\"/><circle cx=\"8\" cy=\"14\" r=\"1\"/><circle cx=\"16\" cy=\"14\" r=\"1\"/></svg>", "bag": "<svg width=\"__S__\" height=\"__S__\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M5 8h14l-1 12H6z\"/><path d=\"M9 8V6a3 3 0 0 1 6 0v2\"/></svg>", "clock": "<svg width=\"__S__\" height=\"__S__\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M12 7v5l3 2\"/></svg>", "shirt": "<svg width=\"__S__\" height=\"__S__\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M8 3l4 2 4-2 4 4-3 3v11H7V10L4 7z\"/></svg>", "weather": "<svg width=\"__S__\" height=\"__S__\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><circle cx=\"8\" cy=\"8\" r=\"3\"/><path d=\"M8 2.5v1M8 12.5v1M2.5 8h1M12.5 8h1M4.1 4.1l.7.7M11.2 11.2l.7.7\"/><path d=\"M10 19h8.5a3.5 3.5 0 0 0 .4-7 5 5 0 0 0-9.5 1.6A3 3 0 0 0 10 19z\"/></svg>", "music": "<svg width=\"__S__\" height=\"__S__\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M9 18V6l10-2v12\"/><circle cx=\"6.5\" cy=\"18\" r=\"2.5\"/><circle cx=\"16.5\" cy=\"16\" r=\"2.5\"/></svg>", "repeat": "<svg width=\"__S__\" height=\"__S__\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M3 9h13a4 4 0 0 1 0 8H9\"/><path d=\"M6 6L3 9l3 3\"/><path d=\"M12 14l3 3-3 3\"/></svg>", "letters": "<svg width=\"__S__\" height=\"__S__\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M3 18L7 6l4 12M4.5 14h5\"/><path d=\"M13 18V9h3a2.6 2.6 0 0 1 0 5.2h-3M13 14.2h3.4a2.6 2.6 0 0 1 0 3.8H13\"/></svg>", "wave": "<svg width=\"__S__\" height=\"__S__\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M8 12V5.5a1.6 1.6 0 0 1 3.2 0V11M11.2 11V4.5a1.6 1.6 0 0 1 3.2 0V11M14.4 11V6.5a1.6 1.6 0 0 1 3.2 0V14a7 7 0 0 1-7 7h-.8a6.2 6.2 0 0 1-6.2-6.2v-2.6a1.6 1.6 0 0 1 3.2 0\"/></svg>", "ball": "<svg width=\"__S__\" height=\"__S__\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M12 7l3.6 2.6-1.4 4.3h-4.4L8.4 9.6z\"/></svg>", "target": "<svg width=\"__S__\" height=\"__S__\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><circle cx=\"12\" cy=\"12\" r=\"9\"/><circle cx=\"12\" cy=\"12\" r=\"5\"/><circle cx=\"12\" cy=\"12\" r=\"1.4\"/></svg>", "note": "<svg width=\"__S__\" height=\"__S__\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M6 3h9l4 4v14H6z\"/><path d=\"M15 3v4h4M9 12h7M9 16h5\"/></svg>", "bell": "<svg width=\"__S__\" height=\"__S__\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M18 9a6 6 0 0 0-12 0c0 5-2 6-2 6h16s-2-1-2-6\"/><path d=\"M10.5 19a2 2 0 0 0 3 0\"/></svg>", "lock": "<svg width=\"__S__\" height=\"__S__\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><rect x=\"5\" y=\"10\" width=\"14\" height=\"11\" rx=\"2\"/><path d=\"M8 10V7a4 4 0 0 1 8 0v3\"/></svg>", "spk": "<svg width=\"__S__\" height=\"__S__\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M4 9.5h3l5-4v13l-5-4H4z\"/><path d=\"M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11\"/></svg>", "play": "<svg width=\"__S__\" height=\"__S__\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M7 4l13 8-13 8z\" fill=\"currentColor\" stroke=\"none\"/></svg>", "mic": "<svg width=\"__S__\" height=\"__S__\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><rect x=\"9\" y=\"2\" width=\"6\" height=\"11\" rx=\"3\"/><path d=\"M5 11a7 7 0 0 0 14 0\"/><path d=\"M12 18v4M8 22h8\"/></svg>", "sad": "<svg width=\"__S__\" height=\"__S__\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M8.5 15.5a4.5 4.5 0 0 1 7 0\"/><circle cx=\"9\" cy=\"9.5\" r=\".9\" fill=\"currentColor\"/><circle cx=\"15\" cy=\"9.5\" r=\".9\" fill=\"currentColor\"/></svg>", "flame": "<svg width=\"__S__\" height=\"__S__\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M12 3c4 5 6 7 6 10a6 6 0 0 1-12 0c0-2 1-3.5 2.5-5C9.5 9.5 12 7 12 3z\"/></svg>"};
const FLAGS = {"en": "<svg width=\"__S__\" height=\"__S__\" viewBox=\"0 0 24 24\" style=\"border-radius:5px;overflow:hidden\"><rect width=\"24\" height=\"24\" fill=\"#012169\"/><path d=\"M0 0l24 24M24 0L0 24\" stroke=\"#fff\" stroke-width=\"4.6\"/><path d=\"M0 0l24 24M24 0L0 24\" stroke=\"#C8102E\" stroke-width=\"2\"/><path d=\"M12 0v24M0 12h24\" stroke=\"#fff\" stroke-width=\"7\"/><path d=\"M12 0v24M0 12h24\" stroke=\"#C8102E\" stroke-width=\"4\"/></svg>", "es": "<svg width=\"__S__\" height=\"__S__\" viewBox=\"0 0 24 24\" style=\"border-radius:5px;overflow:hidden\"><rect width=\"24\" height=\"24\" fill=\"#AA151B\"/><rect y=\"6\" width=\"24\" height=\"12\" fill=\"#F1BF00\"/></svg>", "de": "<svg width=\"__S__\" height=\"__S__\" viewBox=\"0 0 24 24\" style=\"border-radius:5px;overflow:hidden\"><rect width=\"24\" height=\"8\" fill=\"#111\"/><rect y=\"8\" width=\"24\" height=\"8\" fill=\"#DD0000\"/><rect y=\"16\" width=\"24\" height=\"8\" fill=\"#FFCE00\"/></svg>", "fr": "<svg width=\"__S__\" height=\"__S__\" viewBox=\"0 0 24 24\" style=\"border-radius:5px;overflow:hidden\"><rect width=\"8\" height=\"24\" fill=\"#0055A4\"/><rect x=\"8\" width=\"8\" height=\"24\" fill=\"#fff\"/><rect x=\"16\" width=\"8\" height=\"24\" fill=\"#EF4135\"/></svg>", "zh": "<svg width=\"__S__\" height=\"__S__\" viewBox=\"0 0 24 24\" style=\"border-radius:5px;overflow:hidden\"><rect width=\"24\" height=\"24\" fill=\"#DE2910\"/><path d=\"M6 4l1.3 2.9 3.1.3-2.3 2.1.7 3.1L6 11l-2.8 1.4.7-3.1L1.6 7.2l3.1-.3z\" fill=\"#FFDE00\"/></svg>", "tr": "<svg width=\"__S__\" height=\"__S__\" viewBox=\"0 0 24 24\" style=\"border-radius:5px;overflow:hidden\"><rect width=\"24\" height=\"24\" fill=\"#E30A17\"/><circle cx=\"9.5\" cy=\"12\" r=\"6\" fill=\"#fff\"/><circle cx=\"11\" cy=\"12\" r=\"4.8\" fill=\"#E30A17\"/><path d=\"M17 9l.9 2 2.1.2-1.6 1.4.5 2.1-1.9-1.1-1.9 1.1.5-2.1-1.6-1.4 2.1-.2z\" fill=\"#fff\"/></svg>"};
Object.assign(ICO, {"moon": "<svg width=\"__S__\" height=\"__S__\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M20.5 14.2A8.5 8.5 0 1 1 9.8 3.5a6.8 6.8 0 0 0 10.7 10.7z\"/></svg>", "sun": "<svg width=\"__S__\" height=\"__S__\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><circle cx=\"12\" cy=\"12\" r=\"4.2\"/><path d=\"M12 2.2v2.2M12 19.6v2.2M2.2 12h2.2M19.6 12h2.2M5 5l1.6 1.6M17.4 17.4L19 19M19 5l-1.6 1.6M6.6 17.4L5 19\"/></svg>"});
Object.assign(ICO, {"x": "<svg width=\"__S__\" height=\"__S__\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M6 6l12 12M18 6L6 18\"/></svg>", "check": "<svg width=\"__S__\" height=\"__S__\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M4 12.5l5 5L20 6.5\"/></svg>", "pencil": "<svg width=\"__S__\" height=\"__S__\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M4 20l4-1 11-11-3-3L5 16z\"/><path d=\"M14 5l3 3\"/></svg>", "headphones": "<svg width=\"__S__\" height=\"__S__\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M4 15v-3a8 8 0 0 1 16 0v3\"/><rect x=\"2.5\" y=\"14\" width=\"4\" height=\"6\" rx=\"2\"/><rect x=\"17.5\" y=\"14\" width=\"4\" height=\"6\" rx=\"2\"/></svg>", "eye": "<svg width=\"__S__\" height=\"__S__\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12z\"/><circle cx=\"12\" cy=\"12\" r=\"2.6\"/></svg>", "key": "<svg width=\"__S__\" height=\"__S__\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><circle cx=\"7.5\" cy=\"12\" r=\"3.8\"/><path d=\"M11.3 12H21M17.5 12v3M20 12v2.4\"/></svg>", "cap": "<svg width=\"__S__\" height=\"__S__\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M2 9l10-4 10 4-10 4z\"/><path d=\"M6 11v5c0 1.7 2.7 3 6 3s6-1.3 6-3v-5\"/></svg>", "download": "<svg width=\"__S__\" height=\"__S__\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M12 3v12\"/><path d=\"M7 11l5 5 5-5\"/><path d=\"M4 20h16\"/></svg>", "share": "<svg width=\"__S__\" height=\"__S__\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M12 15V3\"/><path d=\"M8 7l4-4 4 4\"/><path d=\"M5 12v7a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-7\"/></svg>", "brain": "<svg width=\"__S__\" height=\"__S__\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M9.5 4a3 3 0 0 0-3 3 3 3 0 0 0-1.5 5.5A3 3 0 0 0 7 18a3 3 0 0 0 4.5 1.5V4.5A2 2 0 0 0 9.5 4z\"/><path d=\"M14.5 4a3 3 0 0 1 3 3 3 3 0 0 1 1.5 5.5A3 3 0 0 1 17 18a3 3 0 0 1-4.5 1.5\"/></svg>", "compass": "<svg width=\"__S__\" height=\"__S__\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M15.5 8.5l-2 5-5 2 2-5z\"/></svg>", "video": "<svg width=\"__S__\" height=\"__S__\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><rect x=\"2.5\" y=\"6\" width=\"13\" height=\"12\" rx=\"2\"/><path d=\"M15.5 11l6-3.5v9l-6-3.5z\"/></svg>", "party": "<svg width=\"__S__\" height=\"__S__\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M4 20l4-12 8 8z\"/><path d=\"M14 4.5l.8 2.2M18.5 6l-1.6 1.6M20 11l-2.2.8\"/></svg>"});
function ico(n, s) { const p = ICO[n] || ICO.book; return p.split('__S__').join(String(s || 18)); }
function flagIco(c, s) { const p = FLAGS[c] || FLAGS.en; return p.split('__S__').join(String(s || 20)); }
const EMO_RE = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{200D}\u{20E3}]/gu;
function stripE(s) { return typeof s === 'string' ? s.replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/"/g, '\u201D').replace(EMO_RE, '').replace(/[ \t]{2,}/g, ' ').trim() : s; }
function sanitizeE(o) { if (Array.isArray(o)) { o.forEach(sanitizeE); return; } if (o && typeof o === 'object') { for (const k in o) { if (k === 'emoji') continue; const v = o[k]; if (typeof v === 'string') o[k] = stripE(v); else sanitizeE(v); } } }
const UNIT_ICO = {'👨‍👩‍👧':'hands','💬':'chat','💼':'work','🩺':'health','🍽':'food','🍜':'food','🌱':'leaf','🤝':'hands','🏠':'home','🔢':'numbers','🗺':'map','✈':'plane','🚌':'bus','🛍':'bag','⏰':'clock','👕':'shirt','☀':'weather','🌤':'weather','🎸':'music','🎧':'music','🎨':'music','🔁':'repeat','🔤':'letters','👋':'wave','⚽':'ball','🎯':'target','📝':'note'};
function unitIco(e) { const k = String(e || '').replace(/[\uFE0F\u200D]/g, ''); return ico(UNIT_ICO[k] || 'book', 22); }
function themeBtn(cls) {
  return `<button class="${cls}" onclick="toggleTheme()" aria-label="تبديل الوضع">${isDark() ? SUN : MOON}</button>`;
}

/* ---------------- حسابي: زر الصورة الشخصية + التنقل ---------------- */
const GUEST_ICON = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6 8-6s8 2 8 6"/></svg>';
function initials(u) {
  const s = ((u && (u.name || u.email)) || '؟').trim();
  return esc((s.slice(0, 1) || '؟').toUpperCase());
}
function avatarBtn(cls, style) {
  const u = Account.current();
  const g = u && u.guest;
  return `<button class="${cls} av${g ? ' av-guest' : ''}"${style ? ` style="${style}"` : ''} onclick="go('profile')" aria-label="ملفي الشخصي">${g ? GUEST_ICON : initials(u)}</button>`;
}
function go(h) {
  if (((location.hash || '').replace('#', '')) === h) return route();
  location.hash = h;
}

/* ---------------- الإشعارات (طبقة Notify) ---------------- */
function notifBlock() {
  const c = Notify.cfg();
  const hh = String(c.hour).padStart(2, '0'), mm = String(c.minute).padStart(2, '0');
  return `<div class="card" style="margin-bottom:12px">
    <div style="display:flex;align-items:center;gap:12px">
      <div style="width:44px;height:44px;border-radius:14px;background:var(--teal-soft);display:grid;place-items:center;color:var(--teal)">${ico('repeat', 22)}</div>
      <div style="flex:1">
        <div style="font-weight:800;font-size:15px">تذكير يومي</div>
        <div style="font-size:12px;color:var(--muted);font-weight:700">${Notify.label()}</div>
      </div>
      <button class="btn small" style="width:auto;${c.on ? 'background:var(--track);color:var(--muted)' : ''}" onclick="notifToggle()">${c.on ? 'إيقاف' : 'تفعيل'}</button>
    </div>
    <div class="row" style="margin-top:12px;align-items:center">
      <input type="time" class="type-input ltr" id="notifTime" value="${hh}:${mm}" style="margin-top:0;flex:1" onchange="notifTimeChange(this.value)">
      <button class="btn ghost small" style="width:auto;padding:0 14px" onclick="notifTest()">جرّب</button>
    </div>
    <div style="font-size:11px;color:var(--muted);margin-top:8px;line-height:1.7">
      بيتبعت من الجهاز نفسه، من غير إنترنت ولا سيرفر. وكمان تنبيه الساعة ٩ مساءً لو لسه مخلصتش درس النهاردة عشان الستريك ما يقعش.
    </div>
  </div>`;
}
function notifToggle() {
  const c = Notify.cfg();
  if (!c.on) {
    Notify.request();
    Notify.set(true, c.hour, c.minute);
    toast('التذكير اتفعّل ');
  } else {
    Notify.set(false);
    toast('التذكير اتوقف');
  }
  if (RERENDER) RERENDER();
}
function notifTimeChange(v) {
  const parts = String(v || '19:00').split(':');
  const h = parseInt(parts[0], 10) || 0, m = parseInt(parts[1], 10) || 0;
  Notify.set(true, h, m);
  toast('التذكير بقى ' + String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + ' كل يوم');
  if (RERENDER) RERENDER();
}
function notifTest() {
  if (!Notify.supported()) return toast('الإشعارات مش مدعومة هنا');
  Notify.request();
  toast(Notify.test() ? 'بعتنا إشعار تجريبي ' : 'فعّل إذن الإشعارات الأول');
}

/* الصوت: لو الحزمة فيها كليب للعنصر ده بنستخدمه، وإلا التوليد الآلي.
   الكليب البشري ما بيتسرّعش، فلو slow مطلوب بنروح للتوليد الآلي على طول. */
function speak(text, slow, clipId) {
  if (!slow && clipId && window.Pack && Pack.play) {
    try {
      Promise.resolve(Pack.play(clipId)).then(ok => { if (!ok) speakTTS(text, slow); }).catch(() => speakTTS(text, slow));
      return;
    } catch (e) {}
  }
  speakTTS(text, slow);
}

function speakTTS(text, slow) {
  // جوه تطبيق الأندرويد: بنستخدم محرك الصوت بتاع الجهاز عن طريق جسر جافا
  if (window.AndroidTTS && window.AndroidTTS.speak) {
    try { window.AndroidTTS.speak(String(text), slow ? 0.6 : 0.92); return; } catch (e) {}
  }
  if (!('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = (DATA && DATA.course && DATA.course.tts_lang) || 'en-US';
    u.rate = slow ? 0.6 : 0.92;
    const base = ((DATA && DATA.course && DATA.course.tts_lang) || 'en-US').slice(0, 2).toLowerCase();
    const v = (speechSynthesis.getVoices() || []).find(x => (x.lang || '').toLowerCase().startsWith(base));
    if (v) u.voice = v;
    window.speechSynthesis.speak(u);
  } catch (e) {}
}

function toast(msg) {
  const t = document.createElement('div');
  t.className = 'toast'; t.textContent = msg;
  document.body.appendChild(t);
  requestAnimationFrame(() => t.classList.add('show'));
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, 1500);
}

/* ---------------- boot + routing ---------------- */
/* دمج تقدم الجهاز مع السحابة عند الفتح — مفيش درس بيضيع */
async function syncOnBoot() {
  if (!window.Sync) return;
  try {
    const merged = await Sync.boot(ST);
    if (merged && JSON.stringify(merged) !== JSON.stringify(ST)) { ST = merged; saveLocal(); }
  } catch (e) {}
}

async function loadCourse(varName, file) {
  if (window[varName]) return window[varName];
  try {
    const res = await fetch(file);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return await res.json();
  } catch (e) { return null; }
}

async function boot() {
  await Account.ready();
  /* أي حساب بيتحذف، بياناته بتتمسح معاه مهما كان اللي نادى الحذف. */
  Account.onDeleted = uid => { try { localStorage.removeItem(KEY + ':' + uid); } catch (e) {} };
  ST = load();
  applyTheme();
  rearmNotifications();
  await syncOnBoot();
  DATA_EN = await loadCourse('__CONTENT__', 'content/content.json');
  DATA_ES = await loadCourse('__CONTENT_ES__', 'content/content-es.json');
  DATA_ZH = await loadCourse('__CONTENT_ZH__', 'content/content-zh.json');
  DATA_DE = await loadCourse('__CONTENT_DE__', 'content/content-de.json');
  DATA_FR = await loadCourse('__CONTENT_FR__', 'content/content-fr.json');
  DATA_TR = await loadCourse('__CONTENT_TR__', 'content/content-tr.json');
  DATA = courseData(LANG);
  if (!DATA || !DATA.units || !DATA.units.length) { DATA = DATA_EN; LANG = 'en'; }
  sanitizeE(DATA);
  try { if (typeof STORIES !== 'undefined') sanitizeE(STORIES); if (typeof SCENARIOS !== 'undefined') sanitizeE(SCENARIOS); if (typeof VIDEOS !== 'undefined') sanitizeE(VIDEOS); } catch (e) {}
  if (!DATA) return showLoadError(new Error('no content'));
  applyTtsLang();
  route();
  window.addEventListener('hashchange', route);
  if (document.readyState === "complete") audioSelfCheck(); else window.addEventListener("load", audioSelfCheck);
}

/* لو المحتوى مش بيتحمّل، بنقول للمستخدم بدل شاشة فاضية */
function showLoadError(e) {
  hideSplash();
  app.innerHTML = `<div class="screen"><div class="body" style="text-align:center;padding-top:60px">
    <div style="font-size:44px"></div>
    <h1 style="font-size:20px;margin:12px 0 6px">المحتوى مش بيتحمّل</h1>
    <p style="color:var(--muted);font-size:13px;line-height:1.9">اتأكد إن فيه إنترنت، وبعدين جرّب تاني.</p>
    <button class="btn" style="margin-top:16px" onclick="location.reload()">جرّب تاني</button>
  </div></div>`;
  try { console.warn('content load failed', e && e.message); } catch (_) {}
}

/* فحص الإشعارات عند فتح التطبيق: إعادة تسليح التذكير لو النظام لغاه،
   وتحديث حالة اليوم عشان تنبيه الستريك يعرف إحنا خلّصنا ولا لأ. */
function rearmNotifications() {
  try {
    const c = Notify.cfg();
    if (!c.on) return;
    Notify.set(true, c.hour, c.minute);
    Notify.state({ today: today(), streak: ST.streak || 0, practiced: ST.lastDay === today() });
  } catch (e) {}
}

function route() {
  const h = (location.hash || '').replace('#', '');
  const me = Account.current();
  if (!me) {
    if (h === 'signin') return renderSignIn();
    return renderWelcome();
  }
  if (h === 'profile') return renderProfile();
  if (h === 'welcome' || h === 'signin') { location.hash = ''; return renderLang(); }
  if (h === 'levels') return renderLevels();
  if (h === 'units') return renderUnits();
  if (h === 'ai') return renderAI();
  if (h === 'voice') return renderVoice();
  if (h.indexOf('video-') === 0) return renderVideo(h.slice(6));
  if (h === 'convo') return renderConvo();
  if (h === 'daily') return renderDaily();
  if (h === 'stories') return renderStories();
  if (h === 'videos') return renderVideos();
  if (h === 'settings') return renderSettings();
  if (h === 'method') return renderMethod();
  if (h.startsWith('lesson')) {
    const parts = h.split('-');
    startLesson(parts[1] || 'u1', parts[2] || 'u1l1');
    const qi = parseInt(parts[3] || '0', 10);
    if (qi > 0 && Q && Q.list && Q.list.length) { Q.i = Math.min(qi, Q.list.length - 1); renderQuestion(); }
    return;
  }
  renderLang();
}

/* ---------------- screens ---------------- */
function nextUp() {
  for (const lv of LEVELS) {
    if (!levelUnlocked(lv.code)) continue;
    for (const u of levelUnits(lv.code)) {
      for (const l of u.lessons) {
        if (l.items && l.items.length && !done(l.id)) return { lv, unit: u, lesson: l };
      }
    }
  }
  return null;
}

const ARROW_BACK = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>';
const ARROW_FWD = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 6l-6 6 6 6"/></svg>';


/* عدّاد الأرقام: XP والنسب بتلف وتوصل بانسيابية بدل ما تقفز */
function countUp(el) {
  const to = Number(el.getAttribute('data-count'));
  if (!isFinite(to)) return;
  const dur = 520, t0 = (window.performance && performance.now) ? performance.now() : Date.now();
  const from = el.__c0 === undefined ? 0 : el.__c0;
  el.__c0 = to;
  function now() { return (window.performance && performance.now) ? performance.now() : Date.now(); }
  function tick() {
    const p = Math.min(1, (now() - t0) / dur);
    const e = 1 - Math.pow(1 - p, 3);
    el.textContent = String(Math.round(from + (to - from) * e));
    if (p < 1) requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}
function animCounts(root) {
  const scope = root || app;
  if (!scope || !scope.querySelectorAll) return;
  scope.querySelectorAll('[data-count]').forEach(countUp);
}

/* شريط علوي واحد لكل الشاشات: رجوع + عنوان + وصف + إجراءات على الشمال */
function hdrBar(title, sub, backJs, right) {
  return `<div class="hdr">
    <div class="hdr-row">
      <div class="hdr-lead">
        ${backJs ? `<button class="hdr-back" onclick="${backJs}" aria-label="رجوع">${ARROW_BACK}</button>` : ''}
        <div class="hdr-tx"><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}</div>
      </div>
      <div class="hdr-acts">${right || ''}</div>
    </div>
  </div>`;
}

function renderLang() {
  RERENDER = renderLang;
  const units = allUnits();
  const totalLessons = units.reduce((n, u) => n + u.lessons.length, 0);
  const doneLessons = units.reduce((n, u) => n + u.lessons.filter(l => done(l.id)).length, 0);
  const nu = nextUp();
  const langs = [
    { code: 'en', flag: 'en', nm: 'إنجليزي' },
    { code: 'es', flag: 'es', nm: 'إسباني' },
    { code: 'de', flag: 'de', nm: 'ألماني' },
    { code: 'zh', flag: 'zh', nm: 'صيني' },
    { code: 'fr', flag: 'fr', nm: 'فرنسي' },
    { code: 'tr', flag: 'tr', nm: 'تركي' }
  ];
  const seg = langs.map(l => `
      <div class="lang-card ${LANG === l.code ? 'active' : ''} ${l.soon ? 'locked' : ''}" data-lang="${l.code}">
        <span class="f">${flagIco(l.flag)}</span><span class="n">${l.nm}</span>
        ${l.soon ? '<span class="soon-dot">قريباً</span>' : ''}
      </div>`).join('');
  app.innerHTML = `
  <div class="screen home">
    <div class="home-top">
      <div class="home-brand">
        <img src="data:image/svg+xml;base64,PHN2ZyB2aWV3Qm94PSIwIDAgNTEyIDUxMiIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48ZGVmcz4KICA8bGluZWFyR3JhZGllbnQgaWQ9ImJnIiB4MT0iMCIgeTE9IjAiIHgyPSIxIiB5Mj0iMSI+CiAgICA8c3RvcCBvZmZzZXQ9IjAiIHN0b3AtY29sb3I9IiMyMmJmYWUiLz48c3RvcCBvZmZzZXQ9Ii41IiBzdG9wLWNvbG9yPSIjMGU4MjdhIi8+PHN0b3Agb2Zmc2V0PSIxIiBzdG9wLWNvbG9yPSIjMDQzMjJlIi8+CiAgPC9saW5lYXJHcmFkaWVudD4KICA8cmFkaWFsR3JhZGllbnQgaWQ9Imdsb3ciIGN4PSIuMjQiIGN5PSIuMTIiIHI9Ii45NSI+CiAgICA8c3RvcCBvZmZzZXQ9IjAiIHN0b3AtY29sb3I9IiNmZmZmZmYiIHN0b3Atb3BhY2l0eT0iLjM2Ii8+PHN0b3Agb2Zmc2V0PSIxIiBzdG9wLWNvbG9yPSIjZmZmZmZmIiBzdG9wLW9wYWNpdHk9IjAiLz4KICA8L3JhZGlhbEdyYWRpZW50PgogIDxsaW5lYXJHcmFkaWVudCBpZD0idmlnIiB4MT0iMCIgeTE9IjAiIHgyPSIwIiB5Mj0iMSI+CiAgICA8c3RvcCBvZmZzZXQ9Ii40NSIgc3RvcC1jb2xvcj0iIzAwMDAwMCIgc3RvcC1vcGFjaXR5PSIwIi8+PHN0b3Agb2Zmc2V0PSIxIiBzdG9wLWNvbG9yPSIjMDAwMDAwIiBzdG9wLW9wYWNpdHk9Ii4zOCIvPgogIDwvbGluZWFyR3JhZGllbnQ+CiAgPGxpbmVhckdyYWRpZW50IGlkPSJjb3JhbCIgeDE9IjAiIHkxPSIwIiB4Mj0iLjI1IiB5Mj0iMSI+CiAgICA8c3RvcCBvZmZzZXQ9IjAiIHN0b3AtY29sb3I9IiNmZmM5YTYiLz48c3RvcCBvZmZzZXQ9Ii40IiBzdG9wLWNvbG9yPSIjZmI4MjY0Ii8+PHN0b3Agb2Zmc2V0PSIxIiBzdG9wLWNvbG9yPSIjZDE0NjJmIi8+CiAgPC9saW5lYXJHcmFkaWVudD4KICA8bGluZWFyR3JhZGllbnQgaWQ9IndoaXRlIiB4MT0iMCIgeTE9IjAiIHgyPSIwIiB5Mj0iMSI+CiAgICA8c3RvcCBvZmZzZXQ9IjAiIHN0b3AtY29sb3I9IiNmZmZmZmYiLz48c3RvcCBvZmZzZXQ9IjEiIHN0b3AtY29sb3I9IiNlOWY5ZjYiLz4KICA8L2xpbmVhckdyYWRpZW50PgogIDxyYWRpYWxHcmFkaWVudCBpZD0ib2NlYW4iIGN4PSIuMzMiIGN5PSIuMiIgcj0iMSI+CiAgICA8c3RvcCBvZmZzZXQ9IjAiIHN0b3AtY29sb3I9IiM1NGRjY2IiLz48c3RvcCBvZmZzZXQ9Ii4zOCIgc3RvcC1jb2xvcj0iIzFiYTc5YyIvPjxzdG9wIG9mZnNldD0iLjc4IiBzdG9wLWNvbG9yPSIjMGE2YTYzIi8+PHN0b3Agb2Zmc2V0PSIxIiBzdG9wLWNvbG9yPSIjMDQzYTM2Ii8+CiAgPC9yYWRpYWxHcmFkaWVudD4KICA8cmFkaWFsR3JhZGllbnQgaWQ9ImxhbmQiIGN4PSIuMzIiIGN5PSIuMjIiIHI9Ii45NSI+CiAgICA8c3RvcCBvZmZzZXQ9IjAiIHN0b3AtY29sb3I9IiNmZmZmZmYiLz48c3RvcCBvZmZzZXQ9Ii41NSIgc3RvcC1jb2xvcj0iI2Q4ZmFmMyIvPjxzdG9wIG9mZnNldD0iMSIgc3RvcC1jb2xvcj0iI2EzZWNkZCIvPgogIDwvcmFkaWFsR3JhZGllbnQ+CiAgPHJhZGlhbEdyYWRpZW50IGlkPSJ0ZXJtIiBjeD0iLjMiIGN5PSIuMjQiIHI9Ii44NiI+CiAgICA8c3RvcCBvZmZzZXQ9Ii4zOCIgc3RvcC1jb2xvcj0iIzAzMzAyYyIgc3RvcC1vcGFjaXR5PSIwIi8+PHN0b3Agb2Zmc2V0PSIxIiBzdG9wLWNvbG9yPSIjMDIyMDFlIiBzdG9wLW9wYWNpdHk9Ii42OCIvPgogIDwvcmFkaWFsR3JhZGllbnQ+CiAgPGZpbHRlciBpZD0ic29mdCIgeD0iLTQwJSIgeT0iLTQwJSIgd2lkdGg9IjE4MCUiIGhlaWdodD0iMTgwJSI+CiAgICA8ZmVEcm9wU2hhZG93IGR4PSIwIiBkeT0iMTYiIHN0ZERldmlhdGlvbj0iMjAiIGZsb29kLWNvbG9yPSIjMDIyMTFmIiBmbG9vZC1vcGFjaXR5PSIuNiIvPgogIDwvZmlsdGVyPgogIDxmaWx0ZXIgaWQ9ImJzIiB4PSItNjAlIiB5PSItNjAlIiB3aWR0aD0iMjIwJSIgaGVpZ2h0PSIyMjAlIj48ZmVHYXVzc2lhbkJsdXIgc3RkRGV2aWF0aW9uPSIyMiIvPjwvZmlsdGVyPgogIDxmaWx0ZXIgaWQ9ImJzMiIgeD0iLTUwJSIgeT0iLTUwJSIgd2lkdGg9IjIwMCUiIGhlaWdodD0iMjAwJSI+PGZlR2F1c3NpYW5CbHVyIHN0ZERldmlhdGlvbj0iOSIvPjwvZmlsdGVyPgogIDxmaWx0ZXIgaWQ9ImJzMyIgeD0iLTUwJSIgeT0iLTUwJSIgd2lkdGg9IjIwMCUiIGhlaWdodD0iMjAwJSI+PGZlR2F1c3NpYW5CbHVyIHN0ZERldmlhdGlvbj0iNCIvPjwvZmlsdGVyPgo8L2RlZnM+PHJlY3Qgd2lkdGg9IjUxMiIgaGVpZ2h0PSI1MTIiIHJ4PSIxMTIiIGZpbGw9InVybCgjYmcpIi8+CjxyZWN0IHdpZHRoPSI1MTIiIGhlaWdodD0iNTEyIiByeD0iMTEyIiBmaWxsPSJ1cmwoI2dsb3cpIi8+CjxyZWN0IHdpZHRoPSI1MTIiIGhlaWdodD0iNTEyIiByeD0iMTEyIiBmaWxsPSJ1cmwoI3ZpZykiLz4KPHJlY3QgeD0iMiIgeT0iMiIgd2lkdGg9IjUwOCIgaGVpZ2h0PSI1MDgiIHJ4PSIxMTAiIGZpbGw9Im5vbmUiIHN0cm9rZT0iI2ZmZmZmZiIgc3Ryb2tlLW9wYWNpdHk9Ii4xNiIgc3Ryb2tlLXdpZHRoPSIzIi8+CjxnIHRyYW5zZm9ybT0idHJhbnNsYXRlKDI1NiwyNjIpIHJvdGF0ZSgtMTgpIj48cGF0aCBkPSJNLTIwOCAwQTIwOCA2MiAwIDAgMSAyMDggMCIgZmlsbD0ibm9uZSIgc3Ryb2tlPSJ1cmwoI2NvcmFsKSIgc3Ryb2tlLXdpZHRoPSIxNyIgb3BhY2l0eT0iLjk1Ii8+PC9nPgo8Y2lyY2xlIGN4PSIyNTYiIGN5PSIyNzYiIHI9IjEyNiIgZmlsbD0iIzAyMjExZiIgb3BhY2l0eT0iLjU1IiBmaWx0ZXI9InVybCgjYnMpIi8+CjxjaXJjbGUgY3g9IjI1NiIgY3k9IjI1OCIgcj0iMTI2IiBmaWxsPSJ1cmwoI29jZWFuKSIvPgo8Zz4KICA8cGF0aCBkPSJNMTcwIDE2MmMzMC0yMCA3NC0xMiA4OCAxMiAxMiAyMi02IDQ0LTM0IDUwLTMwIDctNjItMy03Mi0yNC04LTE3IDAtMzUgMTgtMzh6IiBmaWxsPSJ1cmwoI2xhbmQpIi8+CiAgPHBhdGggZD0iTTMwMiAyMDBjMjgtMTAgNTYgOCA1NSAzMi0xIDI2LTI4IDQyLTU1IDMyLTI0LTktMjgtMzYtMTItNTIgNC00IDgtOCAxMi0xMnoiIGZpbGw9InVybCgjbGFuZCkiIG9wYWNpdHk9Ii45OCIvPgogIDxwYXRoIGQ9Ik0yMDQgMjkyYzMyLTEyIDY2IDIgNzAgMjcgNSAyNi0xOCA0NS00OSA0NS0zMCAwLTUxLTIwLTQ1LTQzIDMtMTMgMTEtMjQgMjQtMjl6IiBmaWxsPSJ1cmwoI2xhbmQpIi8+CiAgPHBhdGggZD0iTTMwNCAzMTZjMjItNCA0MCA5IDM4IDI0LTIgMTYtMTkgMjUtMzcgMjEtMTYtNC0yMS0yMi0xMi0zMyAzLTQgNy04IDExLTEyeiIgZmlsbD0idXJsKCNsYW5kKSIgb3BhY2l0eT0iLjk1Ii8+CjwvZz4KPHBhdGggZD0iTTE2MCAyMDBhMTI2IDEyNiAwIDAgMSAxMTMuNCAtNzUuNiIgc3Ryb2tlPSIjZmZmZmZmIiBzdHJva2Utb3BhY2l0eT0iLjUiIHN0cm9rZS13aWR0aD0iMTAiIGZpbGw9Im5vbmUiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIgZmlsdGVyPSJ1cmwoI2JzMykiLz4KPGVsbGlwc2UgY3g9IjIwMiIgY3k9IjE4OCIgcng9IjUyIiByeT0iMjYiIGZpbGw9IiNmZmZmZmYiIG9wYWNpdHk9Ii42NSIgdHJhbnNmb3JtPSJyb3RhdGUoLTI4IDIwMiAxODgpIiBmaWx0ZXI9InVybCgjYnMyKSIvPgo8Y2lyY2xlIGN4PSIyNTYiIGN5PSIyNTgiIHI9IjEyNiIgZmlsbD0idXJsKCN0ZXJtKSIvPgo8ZyB0cmFuc2Zvcm09InRyYW5zbGF0ZSgyNTYsMjYyKSByb3RhdGUoLTE4KSI+PHBhdGggZD0iTS0yMDggMEEyMDggNjIgMCAwIDAgMjA4IDAiIGZpbGw9Im5vbmUiIHN0cm9rZT0idXJsKCNjb3JhbCkiIHN0cm9rZS13aWR0aD0iMTciLz48L2c+CjxnIHRyYW5zZm9ybT0idHJhbnNsYXRlKDk2LDMwMCkgc2NhbGUoMS4wNSkiPgo8cGF0aCBkPSJNLTMwIC0yNmg2MGExNSAxNSAwIDAgMSAxNSAxNXYyMGExNSAxNSAwIDAgMS0xNSAxNWgtMjRsLTEzIDExYTUgNSAwIDAgMS04LTR2LTdoLTE1YTE1IDE1IDAgMCAxLTE1LTE1di0yMGExNSAxNSAwIDAgMSAxNS0xNXoiIGZpbGw9InVybCgjY29yYWwpIi8+CjxjaXJjbGUgY3g9Ii05IiBjeT0iMCIgcj0iNC41IiBmaWxsPSIjZmZmZmZmIi8+PGNpcmNsZSBjeD0iMyIgY3k9IjAiIHI9IjQuNSIgZmlsbD0iI2ZmZmZmZiIvPjxjaXJjbGUgY3g9IjE1IiBjeT0iMCIgcj0iNC41IiBmaWxsPSIjZmZmZmZmIiBvcGFjaXR5PSIuODUiLz4KPC9nPgo8ZyB0cmFuc2Zvcm09InRyYW5zbGF0ZSg0MTgsMTk2KSBzY2FsZSgxLjApIj4KPHBhdGggZD0iTS0zMCAtMjZoNjBhMTUgMTUgMCAwIDEgMTUgMTV2MjBhMTUgMTUgMCAwIDEtMTUgMTVoLTI0bC0xMyAxMWE1IDUgMCAwIDEtOC00di03aC0xNWExNSAxNSAwIDAgMS0xNS0xNXYtMjBhMTUgMTUgMCAwIDEgMTUtMTV6IiBmaWxsPSJ1cmwoI3doaXRlKSIvPgo8Y2lyY2xlIGN4PSItOSIgY3k9IjAiIHI9IjQuNSIgZmlsbD0iIzBkN2E3MyIvPjxjaXJjbGUgY3g9IjMiIGN5PSIwIiByPSI0LjUiIGZpbGw9IiMwZDdhNzMiLz48Y2lyY2xlIGN4PSIxNSIgY3k9IjAiIHI9IjQuNSIgZmlsbD0iIzBkN2E3MyIgb3BhY2l0eT0iLjg1Ii8+CjwvZz4KPGcgZmlsbD0iI2ZmZmZmZiI+PGNpcmNsZSBjeD0iMTA4IiBjeT0iMTMyIiByPSI2IiBvcGFjaXR5PSIuNjUiLz48Y2lyY2xlIGN4PSI0MTYiIGN5PSIzMjIiIHI9IjUiIG9wYWNpdHk9Ii41Ii8+PGNpcmNsZSBjeD0iMTUwIiBjeT0iNDA0IiByPSI0IiBvcGFjaXR5PSIuNCIvPjwvZz4KPC9zdmc+" alt="">
        <div>
          <div class="nm">${esc(APP_NAME)}</div>
          <div class="en">${esc(APP_NAME_EN)}</div>
        </div>
      </div>
      <div class="home-acts">
        <span class="streak-chip" title="أيام ورا بعض">${ST.streak} </span>
        ${avatarBtn('icon-btn solid')}
        ${themeBtn('icon-btn solid')}
      </div>
    </div>
    <div class="body">
      ${nu ? `
      <div class="cta-card">
        <div class="cta-k">كمّل من حيث وقفت</div>
        <div class="cta-t">${esc(nu.unit.title_ar)}</div>
        <div class="cta-s">${esc(nu.lesson.title_ar)} · ${esc(nu.lv.code)}</div>
        <div class="cta-bar"><i style="width:${pct(doneLessons, totalLessons)}%"></i></div>
        <button class="cta-btn" onclick="startLesson('${nu.unit.id}','${nu.lesson.id}')">كمّل الدرس ${ARROW_FWD}</button>
      </div>` : `
      <div class="cta-card done">
        <div class="cta-k">خلصت كل دروس ${esc(courseName())}</div>
        <div class="cta-t">مراجعة النهاردة</div>
        <div class="cta-s">راجع اللي فاتك عشان ما ينسى</div>
        <button class="cta-btn" onclick="renderLevels()">اختار مستوى تاني</button>
      </div>`}

      <div class="seg seg-langs">${seg}</div>

      <div class="stats-row">
        <div class="stat"><b class="ltr">${doneLessons}/${totalLessons}</b><span>درس خلصته</span></div>
        <div class="stat"><b class="ltr" data-count="${ST.xp}">${ST.xp}</b><span>XP</span></div>
        <div class="stat"><b class="ltr" data-count="${ST.streak}">${ST.streak}</b><span>أيام ورا بعض</span></div>
      </div>

      <div class="tiles">
        <div class="tile" onclick="go('voice')"><div class="e"></div><div class="t">محادثة صوتية</div><div class="s">مدرّس ذكي بيسمعك ويصحّح نطقك</div></div>
        ${LANG === 'en' ? `<div class="tile" onclick="go('convo')"><div class="e"></div><div class="t">اتكلم معايا</div><div class="s">سيناريو قصير بصوتك</div></div>` : ''}
        <div class="tile" onclick="renderLevels()"><div class="e"></div><div class="t">الدروس</div><div class="s">${units.length} وحدة · ${totalLessons} درس</div></div>
        <div class="tile" onclick="renderDaily()"><div class="e"></div><div class="t">تمارين النهاردة</div><div class="s">${DAILY_KEYS.filter(dailyDone).length}/${DAILY_KEYS.length} خلصوا</div></div>
        <div class="tile" onclick="renderStories()"><div class="e"></div><div class="t">قصص قصيرة</div><div class="s">${storiesAll().length} قصة بصوت وترجمة</div></div>
        <div class="tile" onclick="renderVideos()"><div class="e"></div><div class="t">فيديو</div><div class="s">${videosAll().length} قناة حسب مستواك</div></div>
        <div class="tile" onclick="renderPlacement()"><div class="e"></div><div class="t">اختبر مستواك</div><div class="s">خمستاشر سؤال</div></div>
      </div>

      ${!Notify.cfg().on ? `<button class="btn ghost small" style="margin-top:14px" onclick="notifToggle()"> فعّل تذكير يومي</button>` : ''}
      <p class="home-foot">${allItems().length} كلمة وجملة · ${(DATA.levels || []).map(l => l.code).join(' · ')}</p>
    </div>
  </div>`;
  app.querySelectorAll('.lang-card').forEach(el => {
    const code = el.dataset.lang;
    if (!['en', 'es', 'de', 'zh', 'fr', 'tr'].includes(code)) return;
    el.addEventListener('click', () => {
      if (LANG !== code) setLang(code);
      renderLang();
    });
  });
}

/* إحصائيات كورس — بتتحسب من المحتوى المحمّل نفسه، مش أرقام مكتوبة بإيدينا،
   عشان لو المحتوى كبر الأرقام في الشاشة تكبر معاه لوحدها. */
function courseStats(d) {
  /* زي allUnits بالظبط: بنجمع وحدات كل المستويات، مش أول مستوى بس */
  const units = (d && d.levels && d.levels.length)
    ? d.levels.reduce((a, l) => a.concat(l.units || []), [])
    : ((d && d.units) || []);
  const lessons = units.reduce((a, u) => a.concat(u.lessons || []), []);
  const lens = lessons.map(l => (l.items || []).length);
  return {
    units: units.length,
    lessons: lessons.length,
    items: lens.reduce((a, b) => a + b, 0),
    min: lens.length ? Math.min.apply(null, lens) : 0,
    max: lens.length ? Math.max.apply(null, lens) : 0,
    levels: ((d && d.levels) || []).length
  };
}

/* شاشة طريقة التعلّم — بتشرح نفس الخطوات اللي التمارين مبنية عليها،
   وأرقامها من المحتوى الحقيقي اللي في التطبيق. */
function renderMethod() {
  RERENDER = renderMethod;
  const en = courseStats(DATA_EN);
  const es = courseStats(DATA_ES);
  const sc = (typeof convoAll === 'function') ? convoAll().length : 0;
  const step = (n, t, s) => `
      <div class="card" style="margin-bottom:10px;display:flex;align-items:flex-start;gap:12px">
        <div style="width:34px;height:34px;border-radius:12px;background:var(--teal-soft);color:var(--teal);display:grid;place-items:center;font-weight:800;font-size:15px;flex:none">${n}</div>
        <div style="flex:1">
          <div style="font-weight:800;font-size:14px;margin-bottom:3px">${t}</div>
          <div style="font-size:12.5px;color:var(--muted);line-height:1.95;font-weight:600">${s}</div>
        </div>
      </div>`;
  app.innerHTML = `
  <div class="screen">
    <div class="hdr">
      <div class="hdr-row">
        <div><h1>طريقة التعلّم</h1><p>أربع خطوات على كل سطر: اسمع، ركّب، قول، اسمع وقارن</p></div>
        <div style="display:flex;gap:8px;align-items:center">
          <span class="pill" onclick="go('')">الرئيسية</span>
          ${themeBtn('icon-btn')}
        </div>
      </div>
    </div>
    <div class="body">
      <div class="card" style="margin-bottom:14px;background:var(--teal-soft);border-color:var(--teal-line)">
        <div style="font-weight:800;font-size:15px;margin-bottom:5px">الفكرة بسيطة</div>
        <div style="font-size:13px;line-height:1.95">
          تسمع السطر من المتحدث الأصلي، تعيد تركيبه من الكلمات بنفسك، تقوله بصوتك، وبعدها تسمع الأصل تاني وتقارن.
        </div>
      </div>

      <div class="section-title">الخطوات</div>
      ${step(1, 'اسمع', 'السطر بيطلع بصوت ناطق أصلي، مرة عادي ومرة ببطء، وتقدر تسمعه تاني زي ما تحب.')}
      ${step(2, 'ركّب', 'الكلمات بتتفرّق قدامك وترتّبها بنفسك، كلمة كلمة، لحد ما الجملة تبقى كاملة من إيدك.')}
      ${step(3, 'قول', 'تدوس على المايك وتقولها بصوتك. التطبيق يقولك كام كلمة من كلامك طلعت صح، ولو فيه كلمة فاتتك بيوريهالك.')}
      ${step(4, 'اسمع وقارن', 'تسمع تسجيلك، وبعده تسمع الأصل، وتقارن. وتسجيلك بيتحفظ في الدرس عشان ترجع تسمعه وقت ما تحب.')}

      <div class="section-title">الدرس الواحد</div>
      <div class="card" style="margin-bottom:14px">
        <div style="font-size:13px;line-height:1.95">
          الدرس من ${en.min} لـ ${en.max} سطر. التمارين جواه مبنية على الأربع خطوات دي: تسمع، ترتّب كلمات، تقول بالمايك، وتكتب.
          والمراجعة بتباعد زمني بترجّعلك اللي غلطت فيه لحد ما يثبت.
        </div>
      </div>

      <div class="section-title">${esc(APP_NAME)} مش حاجات متفرقة. ده طريق واحد</div>
      <div class="card">
        <div class="kv"><span>اللغات</span><b>إنجليزي · إسباني · ألماني · صيني · فرنسي · تركي</b></div>
        <div class="kv"><span>المستويات</span><b class="ltr">A1 → C1 في الإنجليزي والإسباني · A1 في الباقي</b></div>
        ${['en','es','de','zh','fr','tr'].map(function (c) {
          try {
            const d = courseData(c); if (!d || !d.levels) return '';
            let items = 0, lessons = 0, units = 0;
            d.levels.forEach(function (l) { l.units.forEach(function (u) { units++; u.lessons.forEach(function (x) { lessons++; items += x.items.length; }); }); });
            return `<div class="kv"><span>${d.course.name_ar}</span><b>${items} سطر · ${lessons} درس · ${units} وحدة</b></div>`;
          } catch (e) { return ''; }
        }).join('')}
        ${sc ? `<div class="kv"><span>قسم الكلام</span><b>مايك في كل درس · ${sc} سيناريو محادثة</b></div>` : ''}
      </div>
      <div class="card" style="margin-top:12px">
        <div style="font-size:13px;line-height:1.95">
          كل اللي محتاجه في مكان واحد: الدروس، الكلمات، التمارين، المراجعة، والكلام، بترتيب من أول مستوى لحد آخره.
        </div>
      </div>
      <button class="btn" style="margin-top:14px" onclick="go('levels')">يلا نبدأ</button>
    </div>
  </div>`;
}

function renderLevels() {
  RERENDER = renderLevels;
  const rows = LEVELS.map((lv) => {
    const units = levelUnits(lv.code);
    const lessons = levelLessons(lv.code);
    const avail = lessons.length > 0;
    const unlocked = avail && levelUnlocked(lv.code);
    const dn = lessons.filter(l => done(l.id)).length;
    const p = pct(dn, lessons.length);
    const nItems = units.reduce((n, u) => n + u.lessons.reduce((m, l) => m + l.items.length, 0), 0);
    return `
      <div class="level-card ${unlocked ? '' : 'locked'}" data-level="${lv.code}">
        <div class="level-badge ${unlocked ? '' : 'lock'}">${unlocked ? lv.code : ico('lock', 18)}</div>
        <div class="level-meta">
          <div class="t">${lv.title}</div>
          <div class="s">${avail ? lv.sub : 'هيتفتح في تحديث جاي'}</div>
          ${avail ? `<div class="lm" style="font-size:11px;color:var(--muted);font-weight:700;margin-top:2px">${units.length} وحدة · ${lessons.length} درس · ${nItems} كلمة</div>` : ''}
          ${unlocked && dn > 0 ? `<div class="bar"><i style="width:${p}%"></i></div>` : ''}
          ${unlocked ? `<button class="btn ghost small" style="width:auto;margin-top:8px;padding:0 12px;font-size:12px" onclick="event.stopPropagation();renderExamStart('${lv.code}')">${examPassed(lv.code) ? ' شهادتك · ' + ST.certs[lv.code].score + '%' : 'امتحان ' + lv.code}</button>` : ''}
        </div>
        <div class="chev">${unlocked ? ARROW_FWD : ''}</div>
      </div>`;
  }).join('');

  app.innerHTML = `
  <div class="screen">
    ${hdrBar(courseName() + ' ' + flagIco(courseFlag(), 18), 'كل مستوى بيفتح اللي بعده', 'renderLang()',
      `<span class="pill ltr"><b data-count="${ST.xp}" style="font-weight:800">${ST.xp}</b> XP</span>${avatarBtn('icon-btn')}`)}
    <div class="body">
      <div class="promo">
        <div class="promo-ic"></div>
        <div class="promo-tx"><b>مش عارف تبدأ منين؟</b><span>١٥ سؤال · دقيقتين</span></div>
        <button class="btn small" onclick="renderPlacement()">اختبرني</button>
      </div>
      <div class="promo">
        <div class="promo-ic"></div>
        <div class="promo-tx"><b>إزاي ${esc(APP_NAME)} بيعلّمك؟</b><span>اسمع · ركّب · قول · قارن</span></div>
        <button class="btn ghost small" onclick="go('method')">الطريقة</button>
      </div>
      <div class="section-title">المستويات</div>
      ${rows}
      <div class="card" style="margin-top:6px;background:var(--warn-bg);border-color:var(--warn-line)">
        <div style="font-weight:800;font-size:14px;margin-bottom:4px">إزاي تفتح مستوى جديد؟</div>
        <div style="font-size:12px;color:var(--muted);line-height:1.8">
          خلّص دروس المستوى + امتحان كل وحدة (70% أو أكتر)، أو جيب درجة عالية في اختبار تحديد المستوى.
        </div>
      </div>
    </div>
  </div>`;
  app.querySelectorAll('.level-card').forEach(el => {
    el.addEventListener('click', () => {
      const code = el.dataset.level;
      if (el.classList.contains('locked')) {
        const lvls = (window.__CONTENT__ && window.__CONTENT__.levels) || [];
        const i = lvls.findIndex(l => l.code === code);
        const prev = i > 0 ? lvls[i - 1].code : null;
        return toast(prev ? ('خلّص ' + prev + ' الأول، أو اعمل اختبار تحديد المستوى') : 'المستوى ده لسه مقفول');
      }
      LEVEL = code;
      try { localStorage.setItem('lisan_level_v1', code); } catch (e) {}
      renderUnits();
    });
  });
}

function renderUnits() {
  RERENDER = renderUnits;
  const units = curUnits();
  const cards = units.map((u, i) => {
    const prev = units[i - 1];
    const skipTo = (ST.unlock && ST.unlock[uKey(LEVEL)]) || 0;
    const unlocked = i === 0 || i < skipTo || (prev && prev.lessons.every(l => done(l.id)) && done(testId(prev.id)));
    const d = u.lessons.filter(l => done(l.id)).length;
    const allDone = d === u.lessons.length;
    const tDone = done(testId(u.id));
    return `
      <div class="card" style="margin-bottom:12px;${unlocked ? '' : 'opacity:.62'}">
        <div class="unit-head">
          <div class="e">${unitIco(u.emoji)}</div>
          <div class="t">${esc(u.title_ar)}</div>
          <div style="margin-inline-start:auto;font-size:11px;font-weight:800;color:var(--muted)">${d}/${u.lessons.length}</div>
        </div>
        ${u.lessons.map((l, j) => {
          const isDone = done(l.id);
          const lUnlocked = unlocked && (j === 0 || done(u.lessons[j - 1].id));
          return `<div class="lesson-row ${lUnlocked ? '' : 'locked'}" data-unit="${u.id}" data-lesson="${l.id}">
            <div class="lesson-num ${isDone ? 'done' : (lUnlocked ? '' : 'lock')}">${isDone ? ico('check', 16) : (lUnlocked ? j + 1 : ico('lock', 16))}</div>
            <div>
              <div class="lt">${esc(l.title_ar)}</div>
              <div class="lm">${l.items.length} كلمة${isDone ? ' · ' + scoreOf(l.id) + '%' : ''}</div>
            </div>
            <div class="chev" style="margin-inline-start:auto">${lUnlocked ? ARROW_FWD : ''}</div>
          </div>`;
        }).join('')}
        <div class="lesson-row test ${allDone ? '' : 'locked'}" data-test="${u.id}">
          <div class="lesson-num ${tDone ? 'done' : (allDone ? '' : 'lock')}" style="background:${tDone ? 'var(--ok)' : (allDone ? 'var(--teal-soft)' : 'var(--track)')};color:${tDone ? '#fff' : 'var(--teal)'}">${tDone ? ico('check', 16) : (allDone ? ico('note', 16) : ico('lock', 16))}</div>
          <div>
            <div class="lt">امتحان الوحدة</div>
            <div class="lm">${allDone ? (tDone ? 'عدّيت · ' + scoreOf(testId(u.id)) + '%' : '10 أسئلة · لازم 70%') : 'خلّص دروس الوحدة الأول'}</div>
          </div>
          <div class="chev" style="margin-inline-start:auto">${allDone ? ARROW_FWD : ''}</div>
        </div>
      </div>`;
  }).join('');
  app.innerHTML = `
  <div class="screen">
    ${hdrBar((levelOf(LEVEL) || { title_ar: 'A1' }).title_ar,
      `${curUnits().length} وحدة · دروس قصيرة${LEVEL !== 'A1' ? ' · ' + LEVEL : ''}`, 'renderLevels()',
      `<span class="pill ltr"><b data-count="${ST.xp}" style="font-weight:800">${ST.xp}</b> XP</span>`)}
    <div class="body">
      <div class="card" style="margin-bottom:12px;display:flex;align-items:center;gap:12px">
        <div style="width:44px;height:44px;border-radius:14px;background:var(--teal-soft);display:grid;place-items:center;color:var(--teal)">${ico('repeat', 22)}</div>
        <div style="flex:1">
          <div style="font-weight:800;font-size:15px">مراجعة النهاردة</div>
          <div style="font-size:12px;color:var(--muted);font-weight:700">${dueItems(999).length} كلمة مستحقة · تكرار متباعد SM-2</div>
        </div>
        <button class="btn small" style="width:auto" onclick="startReview()">ابدأ</button>
      </div>
      ${errorItems(99).length ? `<div class="card" style="margin-bottom:14px;display:flex;align-items:center;gap:12px;background:var(--warn-bg);border-color:var(--warn-line)">
        <div style="width:44px;height:44px;border-radius:14px;background:var(--bad-soft);display:grid;place-items:center;color:var(--bad)">${ico('target', 22)}</div>
        <div style="flex:1">
          <div style="font-weight:800;font-size:15px">أخطائي</div>
          <div style="font-size:12px;color:var(--muted);font-weight:700">${errorItems(99).length} عنصر محتاج تدريب مركّز</div>
        </div>
        <button class="btn small amber" style="width:auto" onclick="startErrors()">درّبني</button>
      </div>` : ''}
      ${cards}
    </div>
  </div>`;
  app.querySelectorAll('.lesson-row').forEach(el => {
    el.addEventListener('click', () => {
      if (el.dataset.test) {
        if (el.classList.contains('locked')) return toast('خلّص دروس الوحدة الأول');
        return startTest(el.dataset.test);
      }
      if (el.classList.contains('locked')) return toast('خلّص الدرس اللي قبله الأول');
      startLesson(el.dataset.unit, el.dataset.lesson);
    });
  });
}

/* ---------------- question building ----------------
   الإنتاج قبل الاستقبال: نص التمارين على الأقل لازم تكون إنتاج (تكتب أو ترتّب أو تترجم من العربي).
   والتمارين بتتبادل (interleaving): كل 3 عناصر جديدة بينهم عنصر مراجعة قديم. */
function pickType(it, i) {
  const n = it.en.trim().split(/\s+/).length;
  /* الصيني: مفيش كتابة بالحروف الصينية من الكيبورد، فالسؤال الكتابي بيبقى بينيين */
  const prod = LANG === 'zh' ? (n > 1 ? ['order', 'ar2en'] : ['type', 'ar2en'])
    : (n > 1 ? ['order', 'ar2en', 'say'] : ['type', 'ar2en']);
  const rec = ['listen', 'en2ar'];
  return i % 2 === 0 ? prod[(i >> 1) % prod.length] : rec[(i >> 1) % rec.length];
}

/* الإجابة الصحيحة للسؤال الكتابي: بينيين للصيني، الحروف لغيره */
function typeAnswer(item) {
  return LANG === 'zh' ? (item.tr || item.en) : item.en;
}

function buildQuestions(lesson) {
  const base = lesson.items.map((it, i) => ({ type: pickType(it, i), item: it }));
  const ids = new Set(lesson.items.map(x => x.id));
  const due = dueItems(999).filter(it => !ids.has(it.id));
  const mix = Math.min(Math.round(lesson.items.length * 0.3), due.length);
  const rev = shuffle(due).slice(0, mix).map((it, i) => ({ type: pickType(it, i + 1), item: it, review: true }));
  const out = [];
  base.forEach((q, i) => {
    out.push(q);
    if (rev.length && (i + 1) % 3 === 0) out.push(rev.pop());
  });
  while (rev.length) out.push(rev.pop());
  return out;
}

function buildTest(unit) {
  const items = unit.lessons.reduce((a, l) => a.concat(l.items), []);
  const picks = shuffle(items).slice(0, 12);
  return picks.map((it, i) => ({ type: pickType(it, i), item: it }));
}

function newSession(list, extra) {
  return Object.assign({ list, i: 0, correct: 0, correctFirst: 0, wrongFirst: 0, locked: false, test: null, t0: Date.now() }, extra || {});
}

function startLesson(unitId, lessonId, skipIntro) {
  UNIT = curUnits().find(u => u.id === unitId) || allUnits().find(u => u.id === unitId);
  if (!UNIT) return toast('الدرس مش موجود');
  LESSON = UNIT.lessons.find(l => l.id === lessonId);
  if (!LESSON) return toast('الدرس مش موجود');
  if (!skipIntro && LESSON.note_ar) return renderLessonIntro();
  Q = newSession(buildQuestions(LESSON));
  renderQuestion();
}

/* شاشة الشرح قبل الدرس — القاعدة بالمصري + الكلمات اللي هتتعلمها */
function renderLessonIntro() {
  RERENDER = renderLessonIntro;
  const items = LESSON.items || [];
  const unitName = UNIT ? UNIT.title_ar : '';
  const goal = (UNIT && UNIT.goal_ar) ? UNIT.goal_ar : '';
  app.innerHTML = `
  <div class="screen lesson intro">
    <div class="topbar">
      <div class="close" onclick="renderUnits()">${ico('x', 18)}</div>
      <div class="qbar"><i style="width:0%"></i></div>
      <div class="qcount ltr">${items.length} عنصر</div>
    </div>
    <div class="lesson-title">${esc(LESSON.title_ar)}${unitName ? ' · ' + esc(unitName) : ''}</div>
    <div class="q-wrap">
      <div class="card intro-card">
        <div class="intro-badge">الشرح بالمصري</div>
        <div class="intro-note">${rtlSafe(LESSON.note_ar)}</div>
      </div>
      <div class="card intro-words">
        <div class="intro-badge">هتتعلم</div>
        <div class="word-chips">${items.slice(0, 8).map(it => `<span class="word-chip">${esc(it.en)}</span>`).join('')}${items.length > 8 ? `<span class="word-chip more">+${items.length - 8}</span>` : ''}</div>
      </div>
      ${goal ? `<div class="intro-goal"> ${rtlSafe(goal)}</div>` : ''}
    </div>
    <div class="foot"><button class="btn" onclick="startLesson('${UNIT ? UNIT.id : ''}','${LESSON.id}', true)">يلا نبدأ</button></div>
  </div>`;
}

function startReview() {
  const items = dueItems(15);
  if (!items.length) return toast('مفيش كلمات مستحقة للمراجعة النهاردة ');
  UNIT = null;
  LESSON = { id: 'review', title_ar: 'مراجعة النهاردة', items: items };
  Q = newSession(items.map((it, i) => ({ type: pickType(it, i), item: it })), { review: true });
  renderQuestion();
}

function startErrors() {
  const items = errorItems(12);
  if (!items.length) return toast('مفيش أخطاء متراكمة — تمام ');
  UNIT = null;
  LESSON = { id: 'errors', title_ar: 'تدريب على أخطائي', items: items };
  Q = newSession(items.map((it, i) => ({ type: pickType(it, i), item: it })), { review: true, errors: true });
  renderQuestion();
}

function startTest(unitId) {
  UNIT = curUnits().find(u => u.id === unitId) || allUnits().find(u => u.id === unitId);
  LESSON = { id: testId(unitId), title_ar: 'امتحان ' + UNIT.title_ar, items: [] };
  Q = newSession(buildTest(UNIT), { test: unitId });
  renderQuestion();
}

function uniqOther(item, field, arr) {
  const out = [];
  arr.forEach(it => { if (it.en !== item.en && !out.find(p => p[field] === it[field])) out.push(it); });
  return out;
}
function optionsFor(item, field, lesson) {
  let pool = uniqOther(item, field, lesson.items);
  if (pool.length < 3) {
    const unit = allUnits().find(u => u.lessons.some(l => l.id === lesson.id)) || { lessons: [] };
    pool = pool.concat(uniqOther(item, field, unit.lessons.reduce((a, l) => a.concat(l.items), [])));
  }
  if (pool.length < 3) {
    pool = pool.concat(uniqOther(item, field, allUnits().reduce((a, u) => a.concat(u.lessons.reduce((b, l) => b.concat(l.items), [])), [])));
  }
  const picks = shuffle(pool).slice(0, 3);
  return shuffle([item, ...picks]);
}

/* ---------------- lesson player ---------------- */

/* ---------------- تمارين النهاردة ----------------
   خطة يومية بسيطة بتتغيّر لوحدها: مراجعة اللي مستحق، الدرس الجاي، إملاء،
   استماع، والأخطاء اللي اتكررت. الحالة بتتحفظ لكل يوم لوحده. */
const DAILY_KEYS = ['review', 'lesson', 'dictate', 'listen', 'mistakes'];
const DAILY_TITLE = {
  review: 'مراجعة المستحق', lesson: 'الدرس الجاي', dictate: 'إملاء',
  listen: 'استماع', mistakes: 'أخطاء بتتكرر'
};

function dailyState() {
  const t = today();
  if (!ST.daily || ST.daily.date !== t) ST.daily = { date: t, done: {} };
  return ST.daily;
}
function dailyDone(k) { return !!dailyState().done[k]; }
function dailyMark(k) { dailyState().done[k] = true; save(); }
function dailyAllDone() { const d = dailyState().done; return DAILY_KEYS.every(k => d[k]); }

/* عناصر للتدريب: اللي اتقدم الأول، ولو لسه بدري نكمّل من أول الدروس */
function drillPool() {
  const doneItems = [], anyItems = [];
  allUnits().forEach(u => u.lessons.forEach(l => {
    if (!l.items || !l.items.length) return;
    if (done(l.id)) doneItems.push.apply(doneItems, l.items);
    anyItems.push.apply(anyItems, l.items);
  }));
  return doneItems.length >= 8 ? doneItems : anyItems;
}
function mistakesItems(n) {
  const errs = ST.errors || {};
  const ids = Object.keys(errs).filter(id => errs[id] > 0 && findItem(id));
  ids.sort((a, b) => errs[b] - errs[a]);
  return ids.slice(0, n || 8).map(id => findItem(id));
}
function startDrill(kind) {
  let pool;
  if (kind === 'mistakes') pool = mistakesItems(8);
  else pool = shuffle(drillPool()).slice(0, kind === 'dictate' ? 8 : 6);
  if (!pool.length) return toast('لسه محتاج تخلّص درس الأول عشان التمارين تشتغل');
  let picks;
  if (kind === 'dictate') picks = pool.map(it => ({ type: 'type', item: it }));
  else if (kind === 'listen') picks = pool.map(it => ({ type: 'listen', item: it }));
  else picks = pool.map((it, i) => ({ type: pickType(it, i), item: it }));
  UNIT = null;
  LESSON = { id: 'daily-' + kind, title_ar: DAILY_TITLE[kind], items: pool };
  Q = newSession(picks, { daily: kind });
  renderQuestion();
}

function renderDaily() {
  RERENDER = renderDaily;
  const due = dueItems(200).length;
  const mis = mistakesItems(200).length;
  const nu = nextUp();
  const doneCount = DAILY_KEYS.filter(dailyDone).length;
  const row = (k, ic, title, sub, action, cta) => {
    const ok = dailyDone(k);
    return `<div class="promo">
      <div class="promo-ic">${ok ? '' : ic}</div>
      <div class="promo-tx"><b>${title}</b><span>${sub}</span></div>
      ${ok ? '<span class="done-pill">خلص</span>' : `<button class="btn small" onclick="${action}">${cta}</button>`}
    </div>`;
  };
  app.innerHTML = `
  <div class="screen">
    ${hdrBar('تمارين النهاردة', `${doneCount} من ${DAILY_KEYS.length} خلصوا`, "go('home')",
      `<span class="pill ltr">${ST.streak} </span>`)}
    <div class="body">
      <div class="cta-card" style="margin-bottom:14px">
        <div class="cta-k">خطة النهاردة</div>
        <div class="cta-t">${doneCount}/${DAILY_KEYS.length} مخلصين</div>
        <div class="cta-s">${doneCount === DAILY_KEYS.length ? 'خلصت خطة النهاردة — شغل عالي ' : 'خمس دقايق وتبقى خلصتها'}</div>
        <div class="cta-bar"><i style="width:${pct(doneCount, DAILY_KEYS.length)}%"></i></div>
      </div>
      ${row('review', ico('repeat', 20), 'مراجعة المستحق', due ? `${due} كلمة مستحقة للمراجعة` : 'مفيش حاجة مستحقة — تمام', 'startReview()', 'ابدأ')}
      ${row('lesson', ico('book', 20), 'الدرس الجاي', nu ? `${esc(nu.lesson.title_ar)} · ${esc(nu.lv.code)}` : 'خلصت كل الدروس المتاحة', nu ? `startLesson('${nu.unit.id}','${nu.lesson.id}')` : 'renderLevels()', 'ابدأ')}
      ${row('dictate', ico('pencil', 20), 'إملاء', '٨ جمل تسمعها وتكتبها', "startDrill('dictate')", 'ابدأ')}
      ${row('listen', ico('headphones', 20), 'استماع', '٦ كلمات تسمعها وتختار معناها', "startDrill('listen')", 'ابدأ')}
      ${row('mistakes', ico('target', 20), 'أخطاء بتتكرر', mis ? `${mis} كلمة غلطت فيها قبل كده` : 'مفيش أخطاء متكررة — ممتاز', "startDrill('mistakes')", 'اتمرن')}
      <p class="home-foot">الخطة بتتغير كل يوم لوحدها · خلّص الخمسة وخد ٢٠ XP زيادة</p>
    </div>
  </div>`;
}


/* ---------------- القصص ----------------
   قصة قصيرة بمستوى، سطر سطر بالإنجليزي وتحته العربي، تسمع أي سطر بلمسة،
   وكلمات مهمة تتسمع وتتشاف، وآخرها سؤالين فهم. */
function storiesAll() {
  const d = window.__STORIES__;
  const all = (d && Array.isArray(d.stories)) ? d.stories : [];
  return all.filter(s => (s.lang || 'en') === LANG);
}

function renderStories() {
  RERENDER = renderStories;
  const list = storiesAll();
  const doneIds = (ST.stories && ST.stories.done) || {};
  const card = s => `
    <div class="story-row" onclick="renderStory('${s.id}')">
      <div class="story-ic">${ico('book', 22)}</div>
      <div class="story-tx">
        <b>${esc(s.title_ar)}</b>
        <span>${esc(s.title_en)} · ${s.lines.length} سطر</span>
      </div>
      <div class="story-lv">${doneIds[s.id] ? '' : s.level}</div>
    </div>`;
  const byLv = {};
  list.forEach(s => { (byLv[s.level] = byLv[s.level] || []).push(s); });
  const groups = Object.keys(byLv).sort().map(lv => `
      <div class="section-title">مستوى ${lv}</div>
      ${byLv[lv].map(card).join('')}`).join('');
  app.innerHTML = `
  <div class="screen">
    ${hdrBar('قصص قصيرة', `${list.length} قصة · اسمع واقرا وافهم`, "go('home')")}
    <div class="body">
      ${list.length ? groups : `<div class="card">القصص هتظهر هنا أول ما المحتوى يتحمّل.</div>`}
      <p class="home-foot">كل قصة: اسمع السطر، اقرا ترجمته، وبعدها جاوب سؤالين.</p>
    </div>
  </div>`;
}

function renderStory(id) {
  RERENDER = function () { renderStory(id); };
  const s = storiesAll().filter(x => x.id === id)[0];
  if (!s) return renderStories();
  const lines = s.lines.map((l, i) => `
      <div class="story-line" data-i="${i}">
        <div class="sl-en ltr" onclick="storyPlay(${i})"><span class="sl-spk"></span>${esc(l.en)}</div>
        <div class="sl-ar">${esc(l.ar)}</div>
      </div>`).join('');
  const words = s.words.map((w, i) => `
      <button class="word-chip" onclick="storyWord('${s.id}', ${i})">
        <span class="wc-en ltr">${esc(w.en)}</span>
        <span class="wc-ar">${esc(w.ar)}</span>
      </button>`).join('');
  app.innerHTML = `
  <div class="screen">
    ${hdrBar(ico('book', 16) + ' ' + esc(s.title_ar), `${esc(s.title_en)} · ${s.level}`, 'renderStories()')}
    <div class="body">
      <div class="card story-card">
        <button class="btn ghost small" style="width:auto;margin:0 auto 10px" onclick="storyPlayAll()">▶ اسمع القصة كلها</button>
        ${lines}
      </div>
      <div class="section-title">كلمات مهمة</div>
      <div class="word-grid">${words}</div>
      <div class="section-title">اختبر فهمك</div>
      <div id="storyQuiz">${storyQuizHtml(s)}</div>
    </div>
  </div>`;
  window.__STORY = s;
}

function storyPlay(i) {
  const s = window.__STORY;
  if (!s || !s.lines[i]) return;
  speak(s.lines[i].en, 0.92);
}

function storyPlayAll() {
  const s = window.__STORY;
  if (!s) return;
  let i = 0;
  const step = () => {
    if (i >= s.lines.length) return;
    speak(s.lines[i].en, 0.92);
    i++;
    setTimeout(step, 2600);
  };
  step();
}

function storyWord(id, i) {
  const s = window.__STORY;
  if (!s || !s.words[i]) return;
  const w = s.words[i];
  speak(w.en, 0.9);
  toast(w.en + ' = ' + w.ar);
}

function storyQuizHtml(s) {
  if (!s.quiz || !s.quiz.length) return '';
  return s.quiz.map((q, qi) => `
      <div class="card" style="margin-bottom:10px">
        <div style="font-weight:800;font-size:14.5px;margin-bottom:8px">${esc(q.q_ar)}</div>
        <div class="opts" style="margin-top:0">
          ${q.opts.map(o => `<button class="opt" onclick="storyAnswer(this, ${qi}, ${!!o.ok})">${esc(o.t)}</button>`).join('')}
        </div>
      </div>`).join('') + `<div id="storyDone"></div>`;
}

function storyAnswer(btn, qi, ok) {
  const s = window.__STORY;
  if (!s) return;
  const wrap = btn.parentElement;
  if (wrap.dataset.done === '1') return;
  wrap.dataset.done = '1';
  wrap.querySelectorAll('.opt').forEach(o => { o.disabled = true; });
  btn.classList.add(ok ? 'ok' : 'no');
  if (!ok) {
    const right = [...wrap.querySelectorAll('.opt')].find(o => /storyAnswer\(this, \d+, true\)/.test(o.getAttribute('onclick') || ''));
    if (right) right.classList.add('ok');
  }
  s.__score = (s.__score || 0) + (ok ? 1 : 0);
  const answered = document.querySelectorAll('#storyQuiz .opts[data-done="1"]').length;
  const box = document.getElementById('storyDone');
  if (box && answered >= (s.quiz || []).length) {
    const sc = pct(s.__score || 0, s.quiz.length);
    if (sc >= 50) {
      if (!ST.stories) ST.stories = { done: {} };
      if (!ST.stories.done[s.id]) { ST.stories.done[s.id] = true; ST.xp += 10; }
      save();
    }
    box.innerHTML = `<div class="card" style="text-align:center;background:var(--ok-soft);border-color:var(--ok)">
      <b style="font-size:16px">${sc}% — ${sc >= 50 ? 'فهمت القصة ' : 'اقراها تاني وجاوب'}</b>
      <div style="font-size:12px;color:var(--muted);margin-top:4px">${sc >= 50 ? '+10 XP' : ''}</div>
    </div>`;
  }
}


/* ---------------- فيديو ----------------
   قنوات تعليم إنجليزي معروفة، مقسّمة بالمستوى، وكل واحدة مكتوب جنبها ليه
   اخترناها. التشغيل بيفتح في يوتيوب نفسه (تطبيق أو متصفح)، مش جوه التطبيق. */
function videosAll() {
  const d = window.__VIDEOS__;
  const all = (d && Array.isArray(d.videos)) ? d.videos : [];
  return all.filter(v => (v.lang || 'en') === LANG);
}

function openExt(url) {
  if (!url) return;
  try { if (window.AndroidApp && window.AndroidApp.openExternal) { window.AndroidApp.openExternal(url); return; } } catch (e) {}
  try { const w = window.open(url, '_blank'); if (!w) location.href = url; } catch (e) { location.href = url; }
}


/* ---------------- مشغّل الفيديو جوه التطبيق ----------------
   الفيديو بيتشغّل في iframe جوه التطبيق نفسه (مش بره)، ولو الإطار مشتحمّلش
   أو الجهاز مش مسموح له، بيظهر زرار «افتح في يوتيوب» كخطة تانية.
   القنوات اللي معهاش embed جاهز بتفضل تفتح يوتيوب عادي. */
const VPLAY = { id: null, idx: 0 };

function renderVideo(id, idx) {
  RERENDER = function () { renderVideo(id, idx); };
  const v = videosAll().filter(x => x.id === id)[0];
  if (!v) return renderVideos();
  const list = (v.embeds && v.embeds.length) ? v.embeds : (v.embed ? [{ url: v.embed, label: v.embed_label || '' }] : []);
  if (!list.length) { openExt(v.url); return renderVideos(); }
  const i = Math.max(0, Math.min(idx || 0, list.length - 1));
  const cur = list[i];
  app.innerHTML = `
  <div class="screen">
    ${hdrBar(v.name, (cur.label || '') + ' · ' + v.level, 'renderVideos()')}
    <div class="body">
      <div class="vplayer">
        <iframe id="vframe" src="${esc(cur.url)}?rel=0&modestbranding=1&playsinline=1"
          title="${esc(v.name)}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowfullscreen referrerpolicy="strict-origin-when-cross-origin" loading="lazy"></iframe>
      </div>
      <div id="vfall" style="display:none;margin-top:10px">
        <div class="card" style="text-align:center">
          <div style="font-size:13px;line-height:1.9;color:var(--muted)">المشغّل مش قادر يشتغل جوه التطبيق على الجهاز ده (غالباً محتاج نت أو نسخة أندرويد أحدث).</div>
        </div>
      </div>
      <div class="card" style="margin-top:12px">
        <div style="font-size:13px;line-height:1.9;color:var(--muted)">${esc(v.why_ar || '')}</div>
      </div>
      ${list.length > 1 ? `<div class="section-title">فيديوهات تانية من القناة</div>
      <div class="chips">${list.map((x, k) => `<button class="chip ${k === i ? 'on' : ''}" onclick="renderVideo('${v.id}', ${k})">${esc(x.label || ('فيديو ' + (k + 1)))}</button>`).join('')}</div>` : ''}
      <button class="btn ghost" style="margin-top:12px" onclick="openExt('${esc(v.url)}')">افتح القناة في يوتيوب</button>
    </div>
  </div>`;
  const fr = document.getElementById('vframe');
  const fall = document.getElementById('vfall');
  let loaded = false;
  if (fr) {
    fr.addEventListener('load', () => { loaded = true; });
    setTimeout(() => {
      if (!loaded && fall) { fall.style.display = 'block'; }
    }, 4000);
  }
  try { if (window.AndroidApp && window.AndroidApp.keepAwake) window.AndroidApp.keepAwake(true); } catch (e) {}
}

function videoOpen(id) {
  const v = videosAll().filter(x => x.id === id)[0];
  if (!v) return;
  /* جوه تطبيق الأندرويد الصفحة أصلها file:// وده بيخلّي يوتيوب يرفض التضمين (خطأ 153)،
     فلحد ما البيلد الجاي يفتح الويب فيو على أصل https، بنفتح يوتيوب بره هناك بس. */
  const inApk = !!(window.AndroidApp && window.AndroidApp.openExternal);
  if (v.embed) {
    /* جوه الأبك: مشغّل مخصوص بيفتح رابط التضمين كصفحة كاملة (يوتيوب بيرفض الإطار من file://) */
    if (inApk) {
      try { if (window.AndroidApp.playVideo) { window.AndroidApp.playVideo(v.embed); return; } } catch (e) {}
      return openExt(v.url);
    }
    return go('video-' + id);
  }
  return openExt(v.url);
}

function renderVideos() {
  RERENDER = renderVideos;
  const list = videosAll();
  const lvOrder = ['A1', 'A2', 'B1', 'B2', 'C1'];
  const byLv = {};
  list.forEach(v => { (byLv[v.level] = byLv[v.level] || []).push(v); });
  const groups = lvOrder.filter(lv => byLv[lv]).map(lv => `
      <div class="section-title">مستوى ${lv}</div>
      ${byLv[lv].map(v => `
        <div class="video-row" onclick="videoOpen('${v.id}')"${v.embed ? ' title="يتشغّل جوه التطبيق"' : ''}>
          <div class="vid-ic">▶</div>
          <div class="vid-tx">
            <b class="ltr">${esc(v.name)}</b>
            <span>${esc(v.why_ar)}</span>
            ${v.embed ? '<span class="vid-in">يتشغّل هنا جوه التطبيق</span>' : ''}
          </div>
        </div>`).join('')}`).join('');
  app.innerHTML = `
  <div class="screen">
    ${hdrBar('فيديو', `${list.length} قناة · حسب مستواك`, "go('home')")}
    <div class="body">
      ${list.length ? groups : `<div class="card">القنوات هتظهر هنا أول ما المحتوى يتحمّل.</div>`}
      <p class="home-foot">الفيديو بيفتح في يوتيوب. اتفرّج ٥ دقايق وسكّر — مش لازم تخلص الفيديو.</p>
    </div>
  </div>`;
}

function renderQuestion() {
  const q = Q.list[Q.i];
  Q.t0 = Date.now();
  try { Rec.stop(); } catch (e) {}
  const total = Q.list.length;
  const progress = pct(Q.i + 1, total);
  const src = Q.test ? (UNIT.lessons.reduce((a, l) => a.concat(l.items), [])) : LESSON.items;
  const lessonLike = { items: src };
  let body = '';

  if (q.type === 'listen') {
    const opts = optionsFor(q.item, 'ar', lessonLike);
    body = `
      <div class="q-card">
        <button class="speak" id="spk"></button>
        <div class="q-hint">اسمع الكلمة واختار معناها</div>
        <button class="speak small" id="spk2">ببطء</button>
      </div>
      <div class="opts">${opts.map(o => `<button class="opt" data-ok="${o.en === q.item.en}">${esc(o.ar)}</button>`).join('')}</div>`;
  } else if (q.type === 'type') {
    body = `
      <div class="q-card">
        <button class="speak" id="spk"></button>
        <div class="q-hint">${LANG === 'zh' ? 'اسمع واكتب الكلمة بالبينيين (الحروف اللاتينية)' : 'اسمع واكتب الكلمة ب' + courseAdj()}</div>
        <button class="speak small" id="spk2">ببطء</button>
        <input class="type-input" id="typed" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="type here…">
      </div>
      <div class="feedback" id="fb2"></div>`;
  } else if (q.type === 'ar2en') {
    const opts = optionsFor(q.item, 'en', lessonLike);
    body = `
      <div class="q-card">
        <div class="q-ar">${esc(q.item.ar)}</div>
        <div class="q-hint">إيه الترجمة الصح؟</div>
      </div>
      <div class="opts">${opts.map(o => `<button class="opt en" data-ok="${o.en === q.item.en}">${esc(o.en)}</button>`).join('')}</div>`;
  } else if (q.type === 'en2ar') {
    const opts = optionsFor(q.item, 'ar', lessonLike);
    body = `
      <div class="q-card">
        <div class="q-word">${esc(q.item.en)}</div>
        <button class="speak small" id="spk"></button>
      </div>
      <div class="opts">${opts.map(o => `<button class="opt" data-ok="${o.en === q.item.en}">${esc(o.ar)}</button>`).join('')}</div>`;
  } else if (q.type === 'say') {
    body = `
      <div class="q-card">
        <div class="q-word en">${esc(q.item.en)}</div>
        <div class="q-hint">اسمع الجملة وبعدين قولها بالمايك</div>
        <div class="say-row">
          <button class="speak small" id="spk"></button>
          <button class="mic-btn" id="mic"> قولها</button>
        </div>
        <div class="say-heard" id="heard"></div>
        <div class="rec-row" id="recRow" style="display:none;gap:8px;margin-top:10px">
          <button class="btn ghost small" id="playRec" style="width:auto;padding:0 14px">▶ اسمّع تسجيلك</button>
          <button class="btn ghost small" id="playOrig" style="width:auto;padding:0 14px"> اسمّع الأصل</button>
        </div>
        <button class="btn ghost small" id="sayRetry" style="display:none;margin-top:10px;width:auto;padding:0 14px"> جرّب تاني</button>
        <button class="btn ghost small" id="skipSay" style="display:none;margin-top:10px;width:auto;padding:0 14px">مش هقدر أتكلم دلوقتي — تخطّى</button>
      </div>`;
  } else {
    const words = q.item.en.replace(/[?.!]/g, '').split(/\s+/);
    body = `
      <div class="q-card">
        <div class="q-ar">${esc(q.item.ar)}</div>
        <div class="q-hint">رتّب الكلمات ب${courseAdj()}</div>
      </div>
      <div class="answer-slot" id="slot"></div>
      <div class="chips" id="chips">${shuffle(words).map((w, i) => `<button class="chip" data-w="${esc(w)}">${esc(w)}</button>`).join('')}</div>`;
  }

  app.innerHTML = `
  <div class="screen lesson">
    <div class="topbar">
      <div class="close" onclick="renderUnits()">${ico('x', 18)}</div>
      <div class="qbar"><i style="width:${progress}%"></i></div>
      <div class="qcount ltr">${Q.i + 1}/${total}</div>
    </div>
    <div class="lesson-title">${esc(LESSON.title_ar)}${UNIT && !Q.test ? ' · ' + esc(UNIT.title_ar) : ''}</div>
    <div class="q-wrap">${body}
      <div class="feedback" id="fb"></div>
    </div>
    <div class="foot"><button class="btn" id="next" style="visibility:hidden">${Q.i + 1 === total ? 'شوف النتيجة' : 'التالي'}</button></div>
  </div>`;

  const spk = document.getElementById('spk');
  if (spk) { spk.onclick = () => speak(q.item.en, false, q.item.id); setTimeout(() => speak(q.item.en, false, q.item.id), 260); }
  const spk2 = document.getElementById('spk2');
  if (spk2) spk2.onclick = () => speak(q.item.en, true, q.item.id);

  const next = document.getElementById('next');
  next.onclick = () => { Q.i++; Q.locked = false; if (Q.i >= Q.list.length) finish(); else renderQuestion(); };

  if (q.type === 'order') {
    const slot = document.getElementById('slot');
    const chosen = [];
    const verify = () => {
      const attempt = chosen.map(c => c.dataset.w).join(' ');
      const right = q.item.en.replace(/[?.!]/g, '');
      const ok = norm(attempt) === norm(right);
      const fb = document.getElementById('fb');
      fb.className = 'feedback ' + (ok ? 'ok' : 'no');
      fb.textContent = ok ? 'صح ' : 'الصح: ' + q.item.en;
      if (ok) Q.correct++;
      recordAnswer(q.item.id, ok);
      Q.locked = true;
      next.style.visibility = 'visible';
      speak(q.item.en, false, q.item.id);
    };
    document.querySelectorAll('#chips .chip').forEach(chip => {
      chip.onclick = () => {
        if (Q.locked) return;
        chip.classList.add('used');
        const c = chip.cloneNode(true);
        c.onclick = () => { if (Q.locked) return; chip.classList.remove('used'); c.remove(); chosen.splice(chosen.indexOf(c), 1); next.style.visibility = 'hidden'; };
        slot.appendChild(c); chosen.push(c);
        if (slot.querySelectorAll('.chip').length === document.querySelectorAll('#chips .chip').length) verify();
      };
    });
  } else if (q.type === 'type') {
    const input = document.getElementById('typed');
    input.focus();
    const check = () => {
      if (Q.locked) return;
      const answer = typeAnswer(q.item);
      const ok = norm(input.value) === norm(answer);
      const fb = document.getElementById('fb');
      fb.className = 'feedback ' + (ok ? 'ok' : 'no');
      fb.textContent = ok ? 'صح ' : 'الصح: ' + answer + ' — ' + q.item.en + ' (' + q.item.ar + ')';
      if (ok) Q.correct++;
      recordAnswer(q.item.id, ok);
      Q.locked = true;
      next.style.visibility = 'visible';
      speak(q.item.en, false, q.item.id);
    };
    input.addEventListener('keydown', e => { if (e.key === 'Enter') check(); });
    input.addEventListener('input', () => { if (!Q.locked) next.style.visibility = 'visible'; });
    next.style.visibility = 'visible';
    next.textContent = 'تحقّق';
    next.onclick = () => { if (!Q.locked) return check(); Q.i++; Q.locked = false; if (Q.i >= Q.list.length) finish(); else renderQuestion(); };
  } else if (q.type === 'say') {
    const mic = document.getElementById('mic');
    const heard = document.getElementById('heard');
    const skipSay = document.getElementById('skipSay');
    const recRow = document.getElementById('recRow');
    const playRec = document.getElementById('playRec');
    const playOrig = document.getElementById('playOrig');
    const showRec = () => { if (recRow && Rec.has(q.item.id)) recRow.style.display = 'flex'; };
    const showSkip = () => { if (skipSay) skipSay.style.display = 'inline-block'; };
    if (skipSay) skipSay.onclick = () => {
      if (Q.locked) return;
      Q.locked = true;
      Rec.stop();
      heard.className = 'say-heard';
      heard.textContent = 'اتخطّت — اسمعها وكمّل';
      next.style.visibility = 'visible';
    };
    setTimeout(showSkip, 12000);
    const target = q.item.en;
    const words = norm(target).split(' ').filter(Boolean);
    /* زرارين المقارنة: تسجيلك الأول، وبعده الأصل */
    if (playRec) playRec.onclick = () => Rec.play(q.item.id);
    if (playOrig) playOrig.onclick = () => speak(target, false, q.item.id);
    showRec();
    const onHeard = (text, err) => {
      if (Q.locked) return;
      if (err === 'permission-needed') { heard.textContent = 'وافق على إذن المايك عشان أقدر أسمعك'; mic.disabled = true; return; }
      mic.disabled = false;
      /* التسجيل بيتوقف ويتحفظ على السؤال، عشان تقدر تسمعه وتقارنه بالأصل */
      Rec.stop().then(blob => { Rec.keep(q.item.id, blob); showRec(); });
      if (err === 'nomatch') {
        heard.className = 'say-heard';
        heard.textContent = 'مسعتش حاجة — جرّب تاني وقولها أوضح';
        showSkip();
        return;
      }
      if (err) {
        heard.className = 'say-heard';
        heard.textContent = err === 'permission'
          ? 'محتاج إذن المايك — وافق عليه وجرّب تاني، أو تخطّى'
          : 'المايك مش راضي يشتغل — جرّب تاني أو تخطّى';
        showSkip();
        next.style.visibility = 'visible';
        return;
      }
      /* تقييم كلمة بكلمة بدل مجرد وجود الكلمة في النص */
      const sc = Pron.score(target, text || '');
      const ok = sc.pct >= 70;
      const chips = sc.words.map(w => `<span class="w ${w.ok ? 'ok' : 'no'}" title="${esc(w.got || '')}">${esc(w.w)}</span>`).join(' ');
      heard.className = 'say-heard ' + (ok ? 'ok' : 'no');
      heard.innerHTML =
        `<div class="say-words">${chips}</div>` +
        `<div class="say-score">${sc.pct}% نطق صح${sc.extra.length ? ' · زيادة: ' + esc(sc.extra.slice(0, 3).join(' ')) : ''}</div>` +
        (!ok && sc.focus.length ? `<div class="say-miss">ركّز على: ${esc(sc.focus.join(' '))}</div>` : '');
      const fb = document.getElementById('fb');
      fb.className = 'feedback ' + (ok ? 'ok' : 'no');
      fb.textContent = ok ? 'نطقك واضح ' : 'قربت — اسمع الأصل تاني وقولها ورا الصوت';
      if (ok) Q.correct++;
      recordAnswer(q.item.id, ok);
      Q.locked = true;
      next.style.visibility = 'visible';
      if (!ok && retry) retry.style.display = 'inline-block';
      speak(target);
    };
    const retry = document.getElementById('sayRetry');
    const startSay = () => {
      if (Q.locked) return;
      heard.className = 'say-heard';
      heard.textContent = 'بسمعك… اتكلم دلوقتي';
      mic.disabled = true;
      if (retry) retry.style.display = 'none';
      /* بنسجل الصوت، وبعدين بنشغّل التعرّف. لو التسجيل مش متاح بنكمل عادي. */
      Rec.start().then(() => Voice.startSmart(onHeard));
      setTimeout(() => { mic.disabled = false; }, 12000);
    };
    if (retry) retry.onclick = () => {
      Q.locked = false;
      const fb2 = document.getElementById('fb');
      if (fb2) { fb2.className = 'feedback'; fb2.textContent = ''; }
      heard.className = 'say-heard';
      heard.innerHTML = '';
      startSay();
    };
    if (!Voice.available() && !Voice.systemAvailable()) {
      heard.textContent = 'النطق مش متاح على الجهاز ده — اسمع الجملة وكمّل.';
      mic.disabled = true;
      next.style.visibility = 'visible';
    } else {
      mic.onclick = startSay;
    }
  } else {
    app.querySelectorAll('.opt').forEach(btn => {
      btn.onclick = () => {
        if (Q.locked) return;
        Q.locked = true;
        const ok = btn.dataset.ok === 'true';
        app.querySelectorAll('.opt').forEach(b => { b.disabled = true; if (b.dataset.ok === 'true') b.classList.add('ok'); });
        if (!ok) btn.classList.add('no');
        const fb = document.getElementById('fb');
        fb.className = 'feedback ' + (ok ? 'ok' : 'no');
        fb.textContent = ok ? 'صح ' : 'الصح: ' + q.item.en + ' — ' + q.item.ar;
        if (ok) Q.correct++;
        recordAnswer(q.item.id, ok);
        next.style.visibility = 'visible';
        speak(q.item.en, false, q.item.id);
      };
    });
  }
}

/* ---------------- اختبار تحديد المستوى ---------------- */
function renderPlacement() {
  RERENDER = renderPlacement;
  const p = ST.placement;
  app.innerHTML = `
  <div class="screen">
    ${hdrBar('اختبار تحديد المستوى', `${PLACEMENT_WORDS} · دقيقتين`, 'renderLevels()')}
    <div class="body">
      <div class="card">
        <div style="font-weight:800;font-size:15px;margin-bottom:6px">بنعمله ليه؟</div>
        <div style="font-size:13px;line-height:1.9;color:var(--muted)">عشان تبدأ من المكان الصح بدل ما تعيد الأساسيات. الأسئلة بتصعب واحدة واحدة، ولو جبت درجة عالية بنفتحلك وحدات على طول.</div>
      </div>
      ${p ? `<div class="card" style="margin-top:12px">
        <div class="kv"><span>آخر نتيجة</span><b class="ltr">${p.score}%</b></div>
        <div class="kv" style="border:0"><span>بدأت من</span><b>${esc(p.label || 'A1')}</b></div>
      </div>` : ''}
      <button class="btn" style="margin-top:14px" onclick="startPlacement()">${p ? 'أعد الاختبار' : 'ابدأ الاختبار'}</button>
      <p style="text-align:center;font-size:12px;color:var(--muted);margin-top:10px;line-height:1.9">
        ${PLACEMENT_WORDS}، كل واحد فيهم اختيار من متعدد.<br>
        غلطت سؤال واحد أو مفيش = B1، غلطت سؤالين أو تلاتة = A2، وأكتر من كده بنبدأك من المكان المناسب في A1.
      </p>
      <p style="text-align:center;font-size:11px;color:var(--muted);margin-top:6px;line-height:1.8">مش إجباري — تقدر تتخطاه وتكمل من الأول عادي.</p>
    </div>
  </div>`;
}

const PLACEMENT_N = 15;
/* بنكتب العدد بالحروف: ١٥ و١٠ بيتلخبطوا في الخط الصغير، والحروف ما بتتلخبطش */
const PLACEMENT_WORDS = 'خمستاشر سؤال';
function arNum(n) {
  return String(n).replace(/[0-9]/g, d => '٠١٢٣٤٥٦٧٨٩'[+d]);
}

function startPlacement() {
  const a1 = levelUnits('A1');
  const groups = [a1.slice(0, 2), a1.slice(2, 4), a1.slice(4, 7), a1.slice(7, 10), a1.slice(10)];
  const picks = [];
  groups.forEach(g => {
    const pool = g.reduce((a, u) => a.concat(u.lessons.reduce((b, l) => b.concat(l.items), [])), []);
    shuffle(pool).slice(0, 3).forEach(it => picks.push({ type: 'en2ar', item: it }));
  });
  if (picks.length < PLACEMENT_N) {
    const allPool = a1.reduce((a, u) => a.concat(u.lessons.reduce((b, l) => b.concat(l.items), [])), []);
    const used = new Set(picks.map(p => p.item && p.item.id));
    shuffle(allPool).forEach(it => {
      if (picks.length >= PLACEMENT_N) return;
      if (used.has(it.id)) return;
      used.add(it.id);
      picks.push({ type: 'en2ar', item: it });
    });
  }
  if (!picks.length) return toast('المحتوى لسه بيتحمّل — جرّب تاني');
  UNIT = null;
  LESSON = { id: 'placement', title_ar: 'اختبار تحديد المستوى', items: [] };
  Q = newSession(picks, { placement: true });
  renderQuestion();
}

/* قاعدة نتيجة اختبار تحديد المستوى — دالة صافية عشان تتختبر لوحدها.
   B1 بيفتح لو غلط سؤال واحد أو أقل. */
function placementOutcome(correct, total, a1Units, hasB1) {
  const t = total || 1;
  const score = pct(correct, t);
  const wrong = t - correct;
  /* القاعدة بعدد الغلط مش بالنسبة المئوية، عشان تبقى واضحة على ١٥ سؤال:
     غلط ٠-١ = B1، ٢-٣ = A2، ٤-٦ = A1 من الوحدة ٨، ٧-٩ = وحدة ٥، ١٠-١١ = وحدة ٣ */
  let unlockA1 = 1, label = 'A1 من الأول', openA2 = false, openB1 = false;
  if (wrong <= 11) { unlockA1 = 3; label = 'A1 من الوحدة التالتة'; }
  if (wrong <= 9) { unlockA1 = 5; label = 'A1 من الوحدة الخامسة'; }
  if (wrong <= 6) { unlockA1 = 8; label = 'A1 من الوحدة التامنة'; }
  if (wrong <= 3) { unlockA1 = a1Units; label = 'A2 — إنت جاهز تبدأ من فوق'; openA2 = true; }
  if (hasB1 && wrong <= 1) { openB1 = true; label = 'B1 — جرّب من فوق'; }
  return { score, wrong, unlockA1, openA2, openB1, label };
}

function finishPlacement() {
  const total = Q.list.length || 1;
  const a1 = levelUnits('A1');
  const out = placementOutcome(Q.correct, total, a1.length, levelLessons('B1').length > 0);
  const score = out.score;
  const unlockA1 = out.unlockA1, label = out.label, openA2 = out.openA2, openB1 = out.openB1;
  ST.unlock = ST.unlock || {};
  ST.unlock[uKey('A1')] = Math.max(ST.unlock[uKey('A1')] || 0, unlockA1);
  if (openA2 && levelLessons('A2').length) ST.unlock[uKey('A2')] = 1;
  if (openB1) ST.unlock.B1 = 1;
  ST.placement = { score, level: openB1 ? 'B1' : (openA2 ? 'A2' : 'A1'), label, at: today() };
  save();
  app.innerHTML = `
  <div class="screen">
    <div class="result">
      <div class="ring" style="--p:${score}%"><span>${score}%</span></div>
      <h1 style="font-size:22px;margin:0">${score >= 80 ? 'مستواك حلو ' : (score >= 40 ? 'يلا نبدأ من مكانك الصح' : 'يلا نبدأ من الأساس ')}</h1>
      <p style="color:var(--muted);font-size:13px;margin-top:8px;line-height:1.8">${esc(label)}</p>
      <div class="stat-grid">
        <div class="stat"><b class="ltr">${Q.correct}/${total}</b><span>صح</span></div>
        <div class="stat"><b class="ltr">${score}%</b><span>النتيجة</span></div>
        <div class="stat"><b class="ltr">${(ST.placement && ST.placement.level) || LEVEL}</b><span>المستوى</span></div>
      </div>
      <button class="btn" onclick="renderLevels()">شوف مستوياتك</button>
      <button class="btn ghost" style="margin-top:10px" onclick="renderPlacement()">رجوع للاختبار</button>
    </div>
  </div>`;
}

/* ---------------- results ---------------- */
function finish() {
  if (Q.placement) return finishPlacement();
  const firstPass = (Q.correctFirst || 0) + (Q.wrongFirst || 0);
  const total = firstPass || Q.list.length;
  const score = pct(Q.correctFirst != null ? Q.correctFirst : Q.correct, total);
  const isTest = !!Q.test;
  const need = isTest ? 70 : 60;
  const passed = score >= need;
  const gained = isTest ? (passed ? 50 : 15) : 10 + Q.correct * 2;
  ST.xp += gained;
  const t = today();
  if (ST.lastDay !== t) {
    const y = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
    ST.streak = ST.lastDay === y ? (ST.streak || 0) + 1 : 1;
    if ((ST.streak || 0) > (ST.best || 0)) ST.best = ST.streak;   /* أطول ستريك — ما بيصغرش أبداً */
    ST.lastDay = t;
  }
  if (!Q.review) {
    const id = isTest ? testId(Q.test) : LESSON.id;
    const prev = ST.progress[id] || {};
    ST.progress[id] = { done: passed || !!prev.done, score: Math.max(score, prev.score || 0), at: t };
  }
  /* تمارين النهاردة: علّم المهمة، ولو خلّص الخمسة خد بونص */
  if (Q.daily) {
    dailyMark(Q.daily);
    if (dailyAllDone() && !ST.dailyBonus) { ST.dailyBonus = t; ST.xp += 20; }
  }
  save();
  try { Notify.state({ today: t, streak: ST.streak, practiced: true }); } catch (e) {}

  let nextBtn = '';
  if (isTest && passed) {
    const idx = curUnits().findIndex(u => u.id === Q.test);
    const nu = curUnits()[idx + 1];
    if (nu) nextBtn = `<button class="btn" onclick="startLesson('${nu.id}', '${nu.lessons[0].id}')">ابدأ الوحدة اللي بعدها</button>`;
  } else if (!isTest) {
    const nl = nextOf(LESSON.id);
    if (nl) nextBtn = `<button class="btn" onclick="startLesson('${nl.unit}', '${nl.id}')">الدرس اللي بعده</button>`;
  }

  app.innerHTML = `
  <div class="screen">
    <div class="result">
      <div class="ring" style="--p:${score}%"><span>${score}%</span></div>
      <h1 style="font-size:22px;margin:0">${passed ? 'برافو! ' : 'كمّل، قربت '}</h1>
      <p style="color:var(--muted);font-size:13px;margin-top:8px">
        ${Q.review ? 'المراجعة خلصت — الكلمات اللي جبتها صح اتباعدت.' : (passed ? (isTest ? 'امتحان الوحدة عدّى.' : 'الدرس اتحفظ وخلص.') : 'محتاج ' + need + '% عشان يتحسب.')}
        ${esc(LESSON.title_ar)}
      </p>
      <div class="stat-grid">
        <div class="stat"><b class="ltr">${Q.correct}/${total}</b><span>صح</span></div>
        <div class="stat"><b class="ltr">+${gained}</b><span>XP</span></div>
        <div class="stat"><b class="ltr">${ST.streak} </b><span>ستريك</span></div>
      </div>
      ${nextBtn}
      <button class="btn ghost" style="margin-top:10px" onclick="renderUnits()">رجوع للدروس</button>
    </div>
  </div>`;
}

function nextOf(lessonId) {
  const units = curUnits();
  for (let i = 0; i < units.length; i++) {
    const u = units[i];
    const j = u.lessons.findIndex(l => l.id === lessonId);
    if (j > -1) {
      if (j + 1 < u.lessons.length) return { unit: u.id, id: u.lessons[j + 1].id };
      if (i + 1 < units.length) return { unit: units[i + 1].id, id: units[i + 1].lessons[0].id };
      return null;
    }
  }
  return null;
}

/* ---------------- AI assistant ---------------- */
let AI_CHAT = [];

function renderAI() {
  RERENDER = renderAI;
  const key = AI.key ? AI.key() : '';
  const msgs = AI_CHAT.map(m => `
    <div style="display:flex;justify-content:${m.role === 'user' ? 'flex-start' : 'flex-end'};margin-bottom:10px">
      <div style="max-width:86%;padding:12px 14px;border-radius:16px;font-size:14px;line-height:1.9;
        ${m.role === 'user'
          ? 'background:var(--card);border:1px solid var(--line);white-space:pre-wrap'
          : 'background:var(--teal-soft);color:var(--ink);white-space:pre-wrap'}">${fmt(m.text)}</div>
    </div>`).join('');

  app.innerHTML = `
  <div class="screen lesson intro">
    <div class="topbar">
      <div class="close" onclick="renderUnits()">${ico('x', 18)}</div>
      <div style="flex:1;font-weight:800">المساعد الذكي </div>
      ${avatarBtn('icon-btn', 'border-color:var(--line);background:var(--card);color:var(--ink)')}
      <span class="pill" style="background:var(--track);color:var(--muted);border-color:var(--line)">
        ${AI.flag ? (key ? 'متبقي ' + AI.left() + '/' + AI.perUserDaily : 'ردود محفوظة') : 'مقفول'}
      </span>
    </div>
    <div class="body" style="padding-top:8px">
      ${!AI.flag ? `<div class="card">الميزة مقفولة دلوقتي.</div>` : ''}
      ${AI.flag && !key ? `
      <div class="card" style="margin-bottom:12px;background:var(--warn-bg);border-color:var(--warn-line)">
        <div style="font-weight:800;font-size:14px;margin-bottom:6px">عايز المساعد يشتغل بذكاء كامل؟</div>
        <div style="font-size:12px;color:var(--muted);line-height:1.8;margin-bottom:10px">
          حط مفتاح Gemini من الإعدادات. المفتاح بيتخزن على جهازك بس ومش بيتبعت لأي حد غير جوجل.
          من غير مفتاح، المساعد بيرد من شرح محفوظ جوه التطبيق.
        </div>
        <button class="btn small" onclick="go('settings')">افتح الإعدادات</button>
      </div>` : ''}
      <div id="chat">${msgs || `<div class="card" style="text-align:center;color:var(--muted);font-size:13px;line-height:1.9">
        اسألني عن أي قاعدة، ابعتلي جملة أصححها، أو قولّي «درّبني على ضعفي».
      </div>`}</div>
      <div class="chips" style="margin-top:14px">${aiChips()}</div>
    </div>
    <div class="foot">
      <div style="display:flex;gap:8px">
        <input class="type-input" id="aiin" placeholder="اكتب سؤالك…" style="margin-top:0;text-align:right;direction:rtl;font-size:15px">
        <button class="btn" style="width:auto;padding:0 20px" onclick="askAI()"></button>
      </div>
    </div>
  </div>`;
  const inp = document.getElementById('aiin');
  if (inp) inp.addEventListener('keydown', e => { if (e.key === 'Enter') askAI(); });
}


/* اقتراحات المساعد بتتغيّر حسب اللغة اللي بتتعلمها */
function aiChips() {
  const nm = courseName();
  let adj = nm;
  try { adj = (DATA.course && DATA.course.adj_ar) || nm; } catch (e) {}
  const it = (function () { try { return allItems().find(x => (x.ar || '').length > 2) || null; } catch (e) { return null; } })();
  const chips = LANG === 'en'
    ? [['a / an', 'اشرحلي الفرق بين a و an'], ['المضارع البسيط', 'اشرحلي present simple'],
       ['صحّح جملة', 'صحّح الجملة: I go to work yesterday'], ['درّبني على ضعفي', 'درّبني على نقاط ضعفي']]
    : [['اشرحلي قاعدة', 'اشرحلي قاعدة أساسية ' + aiBi(adj) + ' بمثالين'],
       ['صحّح جملة', it ? ('صحّح الجملة: ' + it.en) : ('صحّح جملة ' + aiBi(adj))],
       ['٥ كلمات جديدة', 'علّمني ٥ كلمات جديدة ' + aiBi(adj) + ' بمثال قصير لكل واحدة'],
       ['درّبني على ضعفي', 'درّبني على نقاط ضعفي ' + aiBi(adj)]];
  return chips.map(function (c) {
    return '<button class="chip" onclick="askAI(' + JSON.stringify(c[1]).replace(/"/g, '&quot;') + ')">' + c[0] + '</button>';
  }).join('');
}

async function askAI(text) {
  const inp = document.getElementById('aiin');
  const q = (text || (inp && inp.value) || '').trim();
  if (!q) return;
  if (inp) inp.value = '';
  AI_CHAT.push({ role: 'user', text: q });
  renderAI();
  AI_CHAT.push({ role: 'ai', text: '…' });
  renderAI();
  try {
    const res = await aiAsk(q);
    AI_CHAT[AI_CHAT.length - 1] = { role: 'ai', text: res.text };
  } catch (e) {
    AI_CHAT[AI_CHAT.length - 1] = { role: 'ai', text: 'معلش: ' + e.message };
  }
  renderAI();
  const chat = document.getElementById('chat');
  if (chat) window.scrollTo(0, document.body.scrollHeight);
}

/* ---------------- welcome / onboarding / account ---------------- */
const SLIDES = [
  { e: '', t: 'أهلاً بيك في ' + (window.BRAND ? window.BRAND.name : 'لسان'), s: 'لسان واحد… كل اللغات — ١٠ دقايق في اليوم، من غير حفظ ممل ومن غير كتب.' },
  { e: '', t: 'اسمع وكرّر', s: 'كل كلمة وجملة ليها نطق واضح. اسمع، وكرّر بصوت عالي — زي ما بتتعلم من حد بيكلمك.' },
  { e: '', t: 'جرّب بإيدك', s: 'تمارين مش اختيارات وبس: اسمع واختار، اكتب الكلمة، رتّب الجملة.' },
  { e: '', t: 'ثبّت اللي اتعلمته', s: 'التكرار المتباعد بيرجّعلك الكلمة قبل ما تنساها، وامتحان قصير بعد كل وحدة.' }
];
let ONB = { step: 0, lang: 'en', level: 'A1' };
let DEL_ARMED = false;

function onbNext() { ONB.step = Math.min(6, ONB.step + 1); renderWelcome(); }
function onbBack() { ONB.step = Math.max(0, ONB.step - 1); renderWelcome(); }
function togglePw(id, btn) {
  const el = document.getElementById(id);
  if (!el) return;
  el.type = el.type === 'password' ? 'text' : 'password';
  if (btn) btn.textContent = el.type === 'password' ? '' : '';
}
/* تقدم الضيف بيتنقل للحساب الجديد (نقل، مش نسخة).
   النسخة القديمة كانت بتسيب بيانات الضيف مكانها، فلما المستخدم يعمل خروج
   اللي بعده بيلاقي تقدم اللي قبله ظاهر كضيف. */
function migrateGuestProgress(uid) {
  try {
    const g = localStorage.getItem(KEY), t = KEY + ':' + uid;
    if (g && !localStorage.getItem(t)) {
      localStorage.setItem(t, g);
      localStorage.removeItem(KEY);
    } else if (g) {
      localStorage.removeItem(KEY);
    }
  } catch (e) {}
}

function renderWelcome() {
  RERENDER = renderWelcome;
  const s = ONB.step;
  let inner = '', foot = '';

  if (s <= 3) {
    const sl = SLIDES[s];
    inner = `<div class="onb-art">${sl.e}</div><h1>${sl.t}</h1><p>${sl.s}</p>`;
    foot = `<button class="btn" onclick="onbNext()">${s === 3 ? 'يلا نبدأ' : 'التالي'}</button>` +
      (Account.hasAccount() ? `<p class="mini">عندك حساب على الجهاز ده؟ <a onclick="go('signin')">سجّل دخول</a></p>` : '');
  } else if (s === 4) {
    const onbLangs = [['en','en','إنجليزي'],['es','es','إسباني'],['de','de','ألماني'],['zh','zh','صيني'],['fr','fr','فرنسي'],['tr','tr','تركي']];
    inner = `<h1>هتتعلم أنهي لغة؟</h1><p>ست لغات شغالين دلوقتي: إنجليزي وإسباني وألماني وصيني وفرنسي وتركي — نفس النظام ونفس التمارين.</p>
      <div class="lang-grid" style="padding:18px 0 0">
        ${onbLangs.map(([c,f,n]) => `<div class="lang-card ${ONB.lang === c ? 'active' : ''}" data-onb-lang="${c}"><div class="flag">${flagIco(f)}</div><div class="nm">${n}</div><div class="sub">${langRange(c)}</div><div class="badge">${ONB.lang === c ? 'مختار' : 'اختاره'}</div></div>`).join('')}
      </div>`;
    foot = `<button class="btn" onclick="onbNext()">كمّل</button>`;
  } else if (s === 5) {
    const cd = courseData(ONB.lang) || DATA_EN;
    const lvls = (cd && cd.levels && cd.levels.length) ? cd.levels : LEVELS;
    const nameAr = (cd && cd.course && cd.course.name_ar) || 'إنجليزي';
    const rows = lvls.map((lv, i) => `
      <div class="level-card ${i === 0 ? 'sel' : 'locked'}" data-lv="${lv.code}">
        <div class="level-badge ${i === 0 ? '' : 'lock'}">${i === 0 ? lv.code : ico('lock', 18)}</div>
        <div class="level-meta"><div class="t">${lv.title_ar || lv.title}</div><div class="s">${lv.sub || ''}</div></div>
        <div class="chev">${i === 0 ? '' : ''}</div>
      </div>`).join('');
    const note = lvls.length === 1
      ? `<p class="mini">${nameAr} فيه دلوقتي ${lvls[0].code} كامل، وباقي المستويات بتنزل تباعًا.</p>`
      : `<p class="mini">المستويات اللي بعدها بتفتح لما تخلص اللي قبلها.</p>`;
    inner = `<h1>تبدأ منين؟</h1><p>لو أول مرة تتعلّم ${nameAr}، ابدأ من ${lvls[0].code}.</p>
      <div style="margin-top:18px">${rows}</div>${note}`;
    foot = `<button class="btn" onclick="onbNext()">كمّل</button>`;
  } else {
    inner = `<h1>اعمل حسابك</h1><p>حسابك محفوظ على الجهاز ده. تقدمك و XP ومراجعاتك كلها بتتحفظ عليه.</p>
      <div style="margin-top:18px;text-align:right">
        <div class="field"><label for="onbName">الاسم</label>
          <input class="type-input" id="onbName" autocomplete="name" placeholder="اسمك" style="text-align:right;direction:rtl"></div>
        <div class="field"><label for="onbEmail">الإيميل</label>
          <input class="type-input" id="onbEmail" type="email" inputmode="email" autocomplete="email" placeholder="name@example.com"></div>
        <div class="field"><label for="onbPw">الباسورد</label>
          <div class="pw-wrap"><input class="type-input" id="onbPw" type="password" autocomplete="new-password" placeholder="6 حروف أو أرقام على الأقل">
          <button class="pw-eye" type="button" onclick="togglePw('onbPw', this)" aria-label="إظهار الباسورد"></button></div></div>
        <div class="err" id="onbErr"></div>
      </div>`;
    foot = `<button class="btn" id="onbGo">اعمل الحساب وابدأ</button>
      <button class="btn ghost small" style="margin-top:10px" onclick="go('signin')">عندي حساب — سجّل دخول</button>
      <p class="mini">أو <a onclick="guestMode()">جرّب كضيف</a> من غير حساب</p>`;
  }

  const dots = s <= 3 ? `<div class="dots">${SLIDES.map((_, i) => `<i class="${i === s ? 'on' : ''}"></i>`).join('')}</div>` : '';
  const top = `<div class="onb-top">
      ${s > 0 ? `<button class="close" onclick="onbBack()" aria-label="رجوع">›</button>` : '<span></span>'}
      ${s <= 3 ? `<span class="skip" onclick="ONB.step=4;renderWelcome()">تخطّي</span>` : '<span></span>'}
    </div>`;

  app.innerHTML = `
  <div class="screen onb-screen">
    ${top}
    <div class="onb-body${s <= 3 ? ' center' : ''}">${inner}</div>
    <div class="onb-foot">${dots}${foot}</div>
  </div>`;

  const goBtn = document.getElementById('onbGo');
  if (goBtn) goBtn.addEventListener('click', onbSignUp);
  app.querySelectorAll('[data-onb-lang]').forEach(el => el.addEventListener('click', () => { ONB.lang = el.dataset.onbLang; renderWelcome(); }));
  app.querySelectorAll('.lang-card.locked').forEach(el => el.addEventListener('click', () => toast('هيتفتح في التحديث اللي جاي')));
  app.querySelectorAll('.level-card.locked').forEach(el => el.addEventListener('click', () => toast('ابدأ من A1 — الباقي بيفتح بالتدريج')));
}

async function onbSignUp() {
  const g = id => (document.getElementById(id) || {}).value || '';
  const err = document.getElementById('onbErr');
  const btn = document.getElementById('onbGo');
  if (err) err.textContent = '';
  if (btn) { btn.disabled = true; btn.textContent = 'بنجهز حسابك…'; }
  try {
    const u = await Account.signUp({ name: g('onbName'), email: g('onbEmail'), password: g('onbPw'), lang: ONB.lang, level: ONB.level });
    migrateGuestProgress(u.uid);
    ST = load(); applyTheme(); ONB.step = 0;
    setLang(ONB.lang || 'en');
    await syncOnBoot();
    toast('أهلاً يا ' + (u.name.split(' ')[0] || u.name) + ' ');
    go('');
  } catch (e) {
    if (err) err.textContent = e.message || 'حصلت مشكلة — جرّب تاني';
    if (btn) { btn.disabled = false; btn.textContent = 'اعمل الحساب وابدأ'; }
  }
}

async function guestMode() {
  await Account.startGuest();
  ST = load(); applyTheme(); ONB.step = 0;
  /* اللغة والمستوى اللي اختارهم في الأونبوردنج لازم يتطبّقوا على الضيف كمان */
  setLang(ONB.lang || 'en');
  if (ONB.level) { LEVEL = ONB.level; try { localStorage.setItem('lisan_level_v1', ONB.level); } catch (e) {} }
  toast('داخل كضيف — تقدر تعمل حساب في أي وقت');
  go('');
}

function renderSignIn() {
  RERENDER = renderSignIn;
  const me = Account.current();
  if (me) return renderLang();
  app.innerHTML = `
  <div class="screen onb-screen">
    <div class="onb-top"><button class="close" onclick="ONB.step=6;renderWelcome()" aria-label="رجوع">›</button><span></span></div>
    <div class="onb-body">
      <div class="onb-art" style="font-size:44px"></div>
      <h1>تسجيل الدخول</h1><p>ادخل بالإيميل والباسورد بتوع حسابك — من أي جهاز، وتقدمك بيجيلك معاك.</p>
      <div style="margin-top:18px;text-align:right">
        <div class="field"><label for="siEmail">الإيميل</label>
          <input class="type-input" id="siEmail" type="email" inputmode="email" autocomplete="email" placeholder="name@example.com"></div>
        <div class="field"><label for="siPw">الباسورد</label>
          <div class="pw-wrap"><input class="type-input" id="siPw" type="password" autocomplete="current-password" placeholder="الباسورد">
          <button class="pw-eye" type="button" onclick="togglePw('siPw', this)" aria-label="إظهار الباسورد"></button></div></div>
        <div class="err" id="siErr"></div>
      </div>
    </div>
    <div class="onb-foot">
      <button class="btn" id="siGo">دخول</button>
      <p class="mini">معندكش حساب؟ <a onclick="ONB.step=6;renderWelcome()">اعمل واحد جديد</a></p>
      <p class="mini"><a onclick="forgotPw()">نسيت الباسورد؟</a></p>
    </div>
  </div>`;
  const b = document.getElementById('siGo');
  if (b) b.addEventListener('click', signInNow);
  const pw = document.getElementById('siPw');
  if (pw) pw.addEventListener('keydown', e => { if (e.key === 'Enter') signInNow(); });
}

async function signInNow() {
  const g = id => (document.getElementById(id) || {}).value || '';
  const err = document.getElementById('siErr');
  const btn = document.getElementById('siGo');
  if (err) err.textContent = '';
  if (btn) { btn.disabled = true; btn.textContent = 'بندخل…'; }
  try {
    const u = await Account.signIn({ email: g('siEmail'), password: g('siPw') });
    /* تقدم الضيف بيتنقل للحساب قبل أي حاجة، وبعدها الدمج مع السحابة */
    migrateGuestProgress(u.uid);
    ST = load(); applyTheme(); ONB.step = 0;
    setLang(ONB.lang || 'en');
    await syncOnBoot();
    toast('نورت يا ' + (u.name.split(' ')[0] || u.name) + ' ');
    go('');
  } catch (e) {
    if (err) err.textContent = e.message || 'مش عارفين ندخلك — جرّب تاني';
    if (btn) { btn.disabled = false; btn.textContent = 'دخول'; }
  }
}

/* نسيت الباسورد: بنبعت لينك على الإيميل.
   ملاحظة مهمة: السيرفر بيرد بنجاح حتى لو الإيميل مش مسجل، فالكلام هنا
   ما بيوعدش إن اللينك اتبعت — بيقول "لو الإيميل ده متسجل". */
async function forgotPw() {
  const g = id => (document.getElementById(id) || {}).value || '';
  const err = document.getElementById('siErr');
  const email = String(g('siEmail')).trim();
  if (!email) { if (err) err.textContent = 'اكتب الإيميل فوق الأول، وبعدين اضغط "نسيت الباسورد".'; return; }
  try {
    await Account.resetPassword(email);
    if (err) err.textContent = '';
    toast('لو الإيميل ده متسجل عندنا، هيوصلك لينك تغيير الباسورد على الإيميل.');
  } catch (e) { if (err) err.textContent = e.message || 'مش عارف أبعت اللينك — جرّب تاني'; }
}
window.forgotPw = forgotPw;

function syncLabel() {
  const s = (window.Sync && Sync.status) ? Sync.status() : { state: 'off' };
  if (s.state === 'ok') return 'متزامن ';
  if (s.state === 'offline') return 'بيتزامن أول ما النت يرجع ⏳';
  if (s.state === 'pending') return 'مستني يرفع ⏳';
  if (s.state === 'guest') return 'من غير مزامنة';
  return 'لسه ما اتزامنش';
}

function renderProfile() {
  RERENDER = renderProfile;
  const u = Account.current();
  if (!u) return renderWelcome();
  const totalLessons = allUnits().reduce((n, x) => n + x.lessons.length, 0);
  const doneLessons = allUnits().reduce((n, x) => n + x.lessons.filter(l => done(l.id)).length, 0);
  const due = dueItems(999).length;
  const since = u.createdAt ? new Date(u.createdAt).toLocaleDateString('ar-EG', { year: 'numeric', month: 'long', day: 'numeric' }) : '—';
  const tests = allUnits().filter(x => done(testId(x.id))).length;
  app.innerHTML = `
  <div class="screen">
    ${hdrBar('ملفي', u.guest ? 'داخل كضيف' : esc(u.email), "go('home')",
      `<span class="pill" onclick="go('settings')">الإعدادات</span>`)}
    <div class="body">
      <div class="card prof-card">
        <div class="prof-av">${u.guest ? GUEST_ICON.replace('width="16" height="16"', 'width="26" height="26"') : initials(u)}</div>
        <div style="flex:1;min-width:0">
          <div style="font-weight:800;font-size:18px">${esc(u.name)}</div>
          <div style="font-size:12px;color:var(--muted);font-weight:700;margin-top:2px">${u.guest ? 'حساب ضيف — على الجهاز ده' : esc(u.email)}</div>
          <div style="font-size:11px;color:var(--muted);margin-top:4px">${u.guest ? 'اعمل حساب عشان تقدمك يبقى باسمك' : 'عضو من ' + since}</div>
        </div>
      </div>

      <div class="stat-grid" style="margin:14px 0">
        <div class="stat"><b class="ltr" data-count="${ST.xp}">${ST.xp}</b><span>XP</span></div>
        <div class="stat"><b class="ltr" data-count="${ST.streak}">${ST.streak}</b><span>أيام ورا بعض</span></div>
        <div class="stat"><b class="ltr">${doneLessons}/${totalLessons}</b><span>دروس</span></div>
      </div>

      <div class="card" style="margin-bottom:12px">
        <div class="kv"><span>اللغة</span><b>${courseName()} ${flagIco(courseFlag(), 18)}</b></div>
        <div class="kv"><span>المستوى</span><b>${esc(u.level || 'A1')} — مبتدئ</b></div>
        <div class="kv"><span>أطول ستريك</span><b class="ltr">${ST.best || ST.streak || 0} </b></div>
        <div class="kv"><span>امتحانات عدّيتها</span><b class="ltr">${tests}</b></div>
        <div class="kv"><span>كلمات مستحقة للمراجعة</span><b class="ltr">${due}</b></div>
        <div class="kv" style="border:0;padding-bottom:0"><span>الوضع</span>
          <b><button class="btn ghost small" style="width:auto;padding:8px 14px" onclick="toggleTheme()">${isDark() ? 'داكن' : 'فاتح'}</button></b></div>
      </div>

      ${u.guest ? `<div class="card" style="margin-bottom:12px;background:var(--warn-bg);border-color:var(--warn-line)">
        <div style="font-weight:800;font-size:14px;margin-bottom:6px">اعمل حسابك</div>
        <div style="font-size:12px;color:var(--muted);line-height:1.8;margin-bottom:10px">تقدمك الحالي هيتنقل معاك على الحساب الجديد.</div>
        <button class="btn small" onclick="ONB.step=6;go('welcome')">إنشاء حساب</button>
      </div>` : `
      <div class="card" style="margin-bottom:12px">
        <div style="font-weight:800;font-size:14px;margin-bottom:8px">تعديل الاسم</div>
        <div class="row">
          <input class="type-input" id="pfName" value="${esc(u.name)}" style="margin-top:0;text-align:right;direction:rtl">
          <button class="btn" style="width:auto;padding:0 18px" onclick="saveName()">حفظ</button>
        </div>
      </div>`}

      ${notifBlock()}

      ${u.guest ? '' : `<div class="card" style="margin-bottom:12px">
        <div class="kv" style="border:0;padding:0"><span>المزامنة</span><b>${syncLabel()}</b></div>
        <div style="font-size:11px;color:var(--muted);margin-top:6px;line-height:1.7">تقدمك محفوظ على حسابك، وبيوصل على أي جهاز تدخل منه بنفس الإيميل.</div>
      </div>`}

      <button class="btn ghost" onclick="signOutNow()">${u.guest ? 'خروج من وضع الضيف' : 'تسجيل خروج'}</button>
      ${u.guest ? '' : (DEL_ARMED
        ? `<div class="card" style="margin-top:12px;border-color:var(--bad);background:var(--bad-soft)">
             <div style="font-weight:800;font-size:14px;margin-bottom:6px;color:var(--bad)">متأكد تحذف الحساب؟</div>
             <div style="font-size:12px;color:var(--muted);line-height:1.8;margin-bottom:10px">ده بيمسح الحساب وتقدمك من الجهاز ده، ومش هينفع نرجّعه.</div>
             <div class="row"><button class="btn" style="background:var(--bad);color:#fff" onclick="doDelete()">أيوه امسح</button>
             <button class="btn ghost" onclick="DEL_ARMED=false;renderProfile()">لا، بلاش</button></div>
           </div>`
        : `<button class="btn ghost" style="margin-top:10px;color:var(--bad);border-color:var(--bad)" onclick="DEL_ARMED=true;renderProfile()">حذف الحساب</button>`)}
      <p class="mini" style="margin-top:16px">${esc(APP_NAME)} نسخة ${esc(APP_VER)} · تقدمك محفوظ على جهازك</p>
    </div>
  </div>`;
}

async function saveName() {
  const el = document.getElementById('pfName');
  if (!el) return;
  try {
    await Account.updateProfile({ name: el.value });
    toast('الاسم اتحدّث');
    renderProfile();
  } catch (e) { toast(e.message || 'مش عارف أحفظ'); }
}

async function signOutNow() {
  await Account.signOut();
  if (window.Sync) Sync.forget();
  ST = load(); DEL_ARMED = false; ONB.step = 0;
  applyTheme();
  go('welcome');
  renderWelcome();
}

async function doDelete() {
  const u = Account.current();
  try {
    await Account.deleteAccount();
    try { if (u && u.uid) localStorage.removeItem(KEY + ':' + u.uid); } catch (e) {}
    ST = load(); DEL_ARMED = false; ONB.step = 0;
    toast('الحساب اتمسح');
    renderWelcome();
  } catch (e) { toast(e.message || 'مش عارف أحذف'); }
}


/* ---------------- امتحان آخر المستوى + الشهادة ----------------
   امتحان مستقل عن الدروس: ٢٠ سؤال من كل وحدات المستوى، اختيار من متعدد،
   تصحيح فوري، والنجاح ٨٠٪. لو نجحت بتتسجل شهادة باسم صاحب الحساب. */
const EXAM = { level: null, list: [], i: 0, correct: 0, answered: false, score: 0 };

function examPool(levelCode) {
  const pool = [];
  levelUnits(levelCode).forEach(u => u.lessons.forEach(l => l.items.forEach(it => pool.push(it))));
  return pool;
}

function examPassed(levelCode) {
  return !!(ST.certs && ST.certs[levelCode]);
}

function startExam(levelCode) {
  const pool = examPool(levelCode);
  if (pool.length < 8) return toast('المستوى ده لسه مش جاهز للامتحان');
  const picks = shuffle(pool.slice()).slice(0, Math.min(20, pool.length));
  EXAM.level = levelCode;
  EXAM.list = picks.map(it => {
    const others = shuffle(pool.filter(x => x.id !== it.id && x.ar !== it.ar)).slice(0, 2);
    const opts = shuffle([it].concat(others));
    return { item: it, opts: opts };
  });
  EXAM.i = 0; EXAM.correct = 0; EXAM.answered = false;
  renderExamQuestion();
}

function renderExamQuestion() {
  RERENDER = renderExamQuestion;
  const q = EXAM.list[EXAM.i];
  const total = EXAM.list.length;
  const pct = Math.round((EXAM.i / total) * 100);
  app.innerHTML = `
  <div class="screen lesson">
    <div class="topbar">
      <div class="close" onclick="renderExamStart('${EXAM.level}')">${ico('x', 18)}</div>
      <div class="qbar"><i style="width:${pct}%"></i></div>
      <div class="qcount ltr">${EXAM.i + 1}/${total}</div>
    </div>
    <div class="lesson-title">امتحان ${EXAM.level} · ${courseName()}</div>
    <div class="q-wrap">
      <div class="q-card">
        <div class="q-word ltr">${esc(q.item.en)}</div>
        <button class="speak small" id="spk"></button>
      </div>
      <div class="opts">${q.opts.map(o => `<button class="opt" data-ok="${o.id === q.item.id}">${esc(o.ar)}</button>`).join('')}</div>
      <div class="feedback" id="fb"></div>
    </div>
    <div class="foot"><button class="btn" id="next" style="visibility:hidden">${EXAM.i + 1 === total ? 'شوف النتيجة' : 'التالي'}</button></div>
  </div>`;
  const spk = document.getElementById('spk');
  if (spk) spk.onclick = () => speak(q.item.en, false, q.item.id);
  const fb = document.getElementById('fb');
  document.querySelectorAll('.opt').forEach(btn => {
    btn.onclick = () => {
      if (EXAM.answered) return;
      EXAM.answered = true;
      const ok = btn.dataset.ok === 'true';
      if (ok) EXAM.correct++;
      btn.classList.add(ok ? 'ok' : 'no');
      document.querySelectorAll('.opt').forEach(b => { if (b.dataset.ok === 'true') b.classList.add('ok'); });
      fb.className = 'feedback ' + (ok ? 'ok' : 'no');
      fb.textContent = ok ? 'صح ' : ('الصح: ' + q.item.ar);
      document.getElementById('next').style.visibility = 'visible';
    };
  });
  document.getElementById('next').onclick = () => {
    EXAM.i++; EXAM.answered = false;
    if (EXAM.i >= EXAM.list.length) finishExam(); else renderExamQuestion();
  };
}

function finishExam() {
  const total = EXAM.list.length;
  const score = Math.round((EXAM.correct / total) * 100);
  EXAM.score = score;
  const pass = score >= 80;
  if (pass) {
    if (!ST.certs) ST.certs = {};
    ST.certs[EXAM.level] = { score: score, date: today() };
    ST.xp = (ST.xp || 0) + 50;
    save();
  }
  RERENDER = () => renderExamResult(EXAM.level, score);
  renderExamResult(EXAM.level, score);
}

function renderExamResult(level, score) {
  const pass = score >= 80;
  const total = EXAM.list.length || 20;
  const right = Math.round((score / 100) * total);
  app.innerHTML = `
  <div class="screen">
    ${hdrBar(pass ? 'مبروك! ' : 'قريب أوي', 'امتحان ' + level + ' · ' + courseName(), "renderLevels()")}
    <div class="body">
      <div class="card" style="text-align:center">
        <div style="font-size:44px;font-weight:900;color:${pass ? 'var(--teal)' : 'var(--bad)'}" class="ltr">${score}%</div>
        <div style="font-size:13px;color:var(--muted);font-weight:800;margin-top:4px">${right} من ${total} صح</div>
        <div style="font-size:13px;line-height:1.9;margin-top:10px">
          ${pass ? 'عدّيت امتحان ' + level + ' في ' + courseName() + ' — شهادتك جاهزة '
                : 'محتاج ٨٠٪ عشان تعدّي. راجع الوحدات وجرّب تاني — كل محاولة بتعلّمك حاجة.'}
        </div>
      </div>
      ${pass ? `<button class="btn" style="margin-top:14px" onclick="renderCertificate('${level}', ${score})"> شوف الشهادة</button>` : ''}
      <button class="btn ghost" style="margin-top:10px" onclick="startExam('${level}')">${pass ? 'أعد الامتحان' : 'جرّب تاني'}</button>
      <button class="btn ghost" style="margin-top:10px" onclick="renderLevels()">رجوع للمستويات</button>
    </div>
  </div>`;
}

function renderExamStart(levelCode) {
  RERENDER = () => renderExamStart(levelCode);
  const pool = examPool(levelCode);
  const c = examPassed(levelCode);
  app.innerHTML = `
  <div class="screen">
    ${hdrBar('امتحان ' + levelCode, courseName() + ' · ' + Math.min(20, pool.length) + ' سؤال', 'renderLevels()')}
    <div class="body">
      <div class="card">
        <div style="font-weight:800;font-size:15px;margin-bottom:6px">امتحان آخر المستوى</div>
        <div style="font-size:13px;line-height:1.9;color:var(--muted)">
          أسئلة من كل وحدات ${levelCode} — كلمات وجُمل من الدروس نفسها. النجاح ٨٠٪، ومفيش وقت محدد: خد راحتك.
          لو نجحت بتاخد شهادة باسمك تقدر تحمّلها صورة.
        </div>
        ${c ? `<div class="kv" style="margin-top:10px"><span>شهادتك</span><b>${c.score}% · ${c.date}</b></div>` : ''}
      </div>
      <button class="btn" style="margin-top:14px" onclick="startExam('${levelCode}')">${c ? 'أعد الامتحان' : 'ابدأ الامتحان'}</button>
      ${c ? `<button class="btn ghost" style="margin-top:10px" onclick="renderCertificate('${levelCode}', ${c.score})"> شوف الشهادة</button>` : ''}
    </div>
  </div>`;
}

function certName() {
  try {
    const u = Account.current();
    if (u && !u.guest) {
      const nm = u.name || u.displayName || (u.email ? u.email.split('@')[0] : '');
      if (nm && !/^ضيف$|^guest$/i.test(nm)) return nm;
    }
  } catch (e) {}
  try { if (ST.name && !/^ضيف$/.test(ST.name)) return ST.name; } catch (e) {}
  return 'متعلّم ' + APP_NAME;
}

function renderCertificate(levelCode, score) {
  RERENDER = () => renderCertificate(levelCode, score);
  const c = (ST.certs && ST.certs[levelCode]) || { score: score, date: today() };
  app.innerHTML = `
  <div class="screen">
    ${hdrBar('الشهادة ', courseName() + ' · ' + levelCode, "renderLevels()")}
    <div class="body">
      <div class="cert">
        <div class="cert-top">${esc(APP_NAME)} · ${esc(APP_NAME_EN || 'Lisan')}</div>
        <div class="cert-title">شهادة إتمام</div>
        <div class="cert-name">${esc(certName())}</div>
        <div class="cert-line">أتمّ بنجاح مستوى <b class="ltr">${levelCode}</b> في اللغة ${esc(courseName())}</div>
        <div class="cert-score ltr">${c.score}%</div>
        <div class="cert-date ltr">${c.date}</div>
      </div>
      <button class="btn" style="margin-top:14px" onclick="downloadCert('${levelCode}')"> حمّل الشهادة صورة</button>
      <button class="btn ghost" style="margin-top:10px" onclick="shareCert('${levelCode}')"> شارك النتيجة</button>
    </div>
  </div>`;
}

/* رسم الشهادة على canvas وتحميلها PNG — بيشتغل في المتصفح وجوه الويب فيو */
function downloadCert(levelCode) {
  const c = (ST.certs && ST.certs[levelCode]) || { score: EXAM.score, date: today() };
  const W = 1200, H = 800;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  const grad = g.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, '#0f766e'); grad.addColorStop(1, '#053b37');
  g.fillStyle = grad; g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = 6; g.strokeRect(28, 28, W - 56, H - 56);
  g.fillStyle = 'rgba(255,255,255,.92)';
  g.textAlign = 'center';
  g.font = '900 46px Cairo, system-ui, sans-serif';
  g.fillText(APP_NAME + ' — Lisan', W / 2, 140);
  g.font = '800 34px Cairo, system-ui, sans-serif';
  g.fillText('شهادة إتمام', W / 2, 220);
  g.font = '900 62px Cairo, system-ui, sans-serif';
  g.fillText(certName(), W / 2, 340);
  g.font = '700 30px Cairo, system-ui, sans-serif';
  g.fillText('أتمّ بنجاح مستوى ' + levelCode + ' في اللغة ' + courseName(), W / 2, 420);
  g.fillStyle = '#ffb08a';
  g.font = '900 76px Cairo, system-ui, sans-serif';
  g.fillText(c.score + '%', W / 2, 540);
  g.fillStyle = 'rgba(255,255,255,.85)';
  g.font = '700 26px Cairo, system-ui, sans-serif';
  g.fillText(c.date, W / 2, 620);
  g.font = '700 22px Cairo, system-ui, sans-serif';
  g.fillText('لسان — تطبيق تعلم اللغات', W / 2, 700);
  try {
    const a = document.createElement('a');
    a.download = 'lisan-cert-' + courseCode() + '-' + levelCode + '.png';
    a.href = cv.toDataURL('image/png');
    document.body.appendChild(a); a.click(); a.remove();
    toast('الشهادة اتحمّلت');
  } catch (e) { toast('مش عارف أحمّل الصورة — جرّب من المتصفح'); }
}

function shareCert(levelCode) {
  const c = (ST.certs && ST.certs[levelCode]) || { score: EXAM.score, date: today() };
  const txt = 'خلصت مستوى ' + levelCode + ' في ' + courseName() + ' على لسان بنسبة ' + c.score + '٪ ';
  try {
    if (navigator.share) { navigator.share({ text: txt }).catch(() => {}); return; }
  } catch (e) {}
  try { navigator.clipboard.writeText(txt); toast('اتكتب في الكليبورد'); }
  catch (e) { toast(txt); }
}

function courseCode() {
  try { return (DATA && DATA.course && DATA.course.code) || 'en'; } catch (e) { return 'en'; }
}

/* ---------------- المحادثة الصوتية (STT → Gemini → TTS) ---------------- */
const VOICE = { flag: true, msgs: [], busy: false, listening: false, target: null };

function voiceHint() {
  if (!AI.key()) return 'مفيش مفتاح Gemini على الجهاز، فبنرد بإجابات جاهزة. حط المفتاح من الإعدادات عشان المحادثة تبقى كاملة.';
  return 'باقي لك ' + AI.left() + ' رسالة النهاردة من ' + AI.perUserDaily + ' · بيتكلم ' + courseName() + '.';
}

function courseName() {
  try { return (DATA && DATA.course && DATA.course.name_ar) || 'إنجليزي'; } catch (e) { return 'إنجليزي'; }
}

/* سطر نطق بيتحسب لما تعيد الجملة اللي المدرّس طلبها */
function pronLine(sc) {
  if (!sc || !sc.target) return '';
  if (!sc.pct) return '';
  let t = 'نطقك ' + sc.pct + '٪';
  if (sc.focus && sc.focus.length) t += ' — ركّز على: ' + sc.focus.join('، ');
  else t += ' — كل الكلمات واضحة ';
  return t;
}

function renderVoice() {
  RERENDER = renderVoice;
  const bubbles = VOICE.msgs.length ? VOICE.msgs.map(m =>
    `<div class="vbubble ${m.role}">${fmt(m.text)}</div>`).join('')
    : `<div class="vbubble ai">أهلاً  دوس على المايك وقول حاجة بال${courseName()} — أنا هسمعك، أرد عليك بالصوت، وأصحح الغلط وأقيّم نطقك.</div>`;
  app.innerHTML = `
  <div class="screen lesson intro">
    <div class="topbar">
      <div class="close" onclick="renderUnits()">${ico('x', 18)}</div>
      <div style="flex:1;font-weight:800">محادثة صوتية  <span style="font-size:12px;color:var(--muted)">${courseName()}</span></div>
      <span class="pill" style="background:var(--track);color:var(--muted);border-color:var(--line)">
        ${Voice.available() ? 'المايك جاهز' : 'المايك مش متاح'}
      </span>
    </div>
    <div class="body" style="flex:1;padding-top:8px">
      <div class="vchat">${bubbles}${VOICE.busy ? '<div class="vbubble ai">…</div>' : ''}</div>
      ${VOICE.target ? `<button class="btn ghost small" style="width:auto;margin:6px auto 0" onclick="Voice.reply(VOICE.target)"> اسمع الجملة تاني</button>` : ''}
      <div class="chips" style="margin-top:10px">${voiceScenarios().map(x =>
        `<button class="chip" onclick="voiceStart('${esc(x)}')">${esc(x)}</button>`).join('')}</div>
      <div class="vhint">${voiceHint()}</div>
    </div>
    <div class="foot">
      <button class="mic ${VOICE.listening ? 'on' : ''}" id="mic" onclick="voiceTap()" aria-label="اتكلم">
        <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="9" y="2" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0"/><path d="M12 18v4M8 22h8"/></svg>
      </button>
      <div class="miclabel">${VOICE.listening ? 'بسمعك… اتكلم' : (VOICE.busy ? 'بفكر…' : 'دوس واتكلم')}</div>
    </div>
  </div>`;
}

function voiceTap() {
  if (VOICE.busy) return toast('استنى الرد الأول');
  if (VOICE.listening) { Voice.stop(); VOICE.listening = false; renderVoice(); return; }
  if (!Voice.available()) {
    Voice.requestPermission();
    return toast('محتاج إذن المايك — وافق عليه وجرّب تاني');
  }
  Voice.requestPermission();
  VOICE.listening = true;
  renderVoice();
  const ok = Voice.start((text, err) => {
    VOICE.listening = false;
    if (!text) {
      renderVoice();
      return toast(err === 'no-speech' ? 'مسموعتش حاجة — جرّب تاني' : 'مشكلة في المايك (' + (err || 'خطأ') + ')');
    }
    VOICE.msgs.push({ role: 'user', text: text });
    renderVoice();
    voiceRespond(text);
  });
  if (!ok) { VOICE.listening = false; renderVoice(); toast('مش عارف أفتح المايك'); }
}


/* مواقف جاهزة للتمرين — بتفتح محادثة على طول من غير ما تحتار تقول إيه */
function voiceScenarios() {
  const byLang = {
    en: ['عرّفني بنفسك', 'اطلب قهوة', 'اسأل عن الطريق'],
    es: ['عرّفني بنفسك', 'اطلب في مطعم', 'احجز أوضة'],
    de: ['عرّفني بنفسك', 'اطلب في فرن', 'اسأل عن القطر'],
    zh: ['عرّفني بنفسك', 'اطلب أكل', 'اسأل عن المترو']
  };
  return byLang[LANG] || byLang.en;
}

async function voiceStart(label) {
  if (VOICE.busy) return toast('استنى الرد الأول');
  VOICE.busy = true;
  VOICE.msgs.push({ role: 'user', text: 'عايز نتمرن على: ' + label });
  renderVoice();
  const nm = courseName();
  let adj = nm; try { adj = (DATA.course && DATA.course.adj_ar) || nm; } catch (e) {}
  if (!AI.key()) {
    const it = allItems().find(x => (x.ar || '').length > 3) || null;
    VOICE.msgs.push({ role: 'ai', text: 'من غير مفتاح Gemini مش هقدر أفتح محادثة كاملة. حط المفتاح من الإعدادات، وفي الوقت ده تعال نتمرن: قول «' + (it ? it.en : '') + '»' + (it ? ' — يعني ' + it.ar : '') });
    if (it) VOICE.target = it.en;
    VOICE.busy = false; renderVoice();
    if (it) Voice.reply(it.en);
    return;
  }
  const prompt = 'المستخدم مصري بيتعلم ' + nm + ' وعايز يتمرن على الموقف ده: "' + label + '".\n'
    + 'ابدأ إنت المحادثة بسطر واحد قصير ' + aiBi(adj) + ' (سؤال أو جملة افتتاحية طبيعية).\n'
    + 'وتحته سطر بالمصري معناه إيه.\n'
    + 'وفي آخر سطر اكتب بالظبط: قول: <جملة واحدة قصيرة ' + aiBi(adj) + '> يردّ بيها.\n'
    + 'ماتكتبش أكتر من ٣ سطور.';
  try {
    const res = await aiAsk(prompt);
    voiceTakeReply(res.text || '');
  } catch (e) {
    VOICE.msgs.push({ role: 'ai', text: 'معلش: ' + e.message });
    VOICE.busy = false; renderVoice();
  }
}

/* بيقرا رد المدرّس، بيطلّع منه الجملة المطلوب إعادتها، وبينطقها */
function voiceTakeReply(text) {
  let spoken = '';
  const m = String(text).match(/قول:\s*(.+)$/m);
  if (m) {
    spoken = m[1].trim().replace(/^["«]|["»]$/g, '');
    if (spoken.length > 2 && spoken.length < 140) VOICE.target = spoken;
  }
  VOICE.msgs.push({ role: 'ai', text: text });
  VOICE.busy = false;
  renderVoice();
  Voice.reply(spoken || text);
}

async function voiceRespond(text) {
  VOICE.busy = true;
  // لو كان في جملة مطلوب إعادتها، قيّم نطقها قبل أي حاجة
  const target = VOICE.target;
  VOICE.target = null;
  if (target) {
    const sc = Pron.score(target, text);
    const line = pronLine(sc);
    if (line) VOICE.msgs.push({ role: 'ai', text: line });
  }
  renderVoice();
  const nm = courseName();
  const adj = (function () { try { return (DATA.course && DATA.course.adj_ar) || nm; } catch (e) { return nm; } })();

  // من غير مفتاح Gemini
  if (!AI.key()) {
    const lines = [];
    if (LANG === 'en') {
      const c = localCorrect(text) || { fixed: null, note: '' };
      if (c.fixed) lines.push('الصح: ' + c.fixed);
      if (c.note) lines.push(c.note);
    }
    const it = allItems().find(x => (x.ar || '').length > 3) || null;
    if (it) {
      lines.push('من غير مفتاح مش هقدر أرد بذكاء، بس تعال نتمرن: قول «' + it.en + '» — يعني ' + it.ar);
      VOICE.target = it.en;
    }
    lines.push('حط مفتاح Gemini من الإعدادات عشان المحادثة تبقى كاملة.');
    VOICE.msgs.push({ role: 'ai', text: lines.join('\n') });
    VOICE.busy = false;
    renderVoice();
    Voice.reply(it ? it.en : text);
    return;
  }

  const prompt = 'المستخدم مصري بيتعلم ' + nm + ' وقال بصوته: "' + text + '"'
    + (target ? '\n(كان مطلوب منه يعيد: "' + target + '")' : '') + '\n'
    + 'لو الكلام ' + aiBi(adj) + ': صحّحه لو فيه غلط (اكتب الصح الأول في سطر)، وردّ بسؤال بسيط يخليه يتكلم تاني.\n'
    + 'لو الكلام عربي: قوله ' + aiBi(adj) + ' إزاي، واطلب منه يعيدها بصوته.\n'
    + 'وفي آخر سطر اكتب بالظبط: قول: <جملة واحدة قصيرة ' + aiBi(adj) + '> عشان أعيدها بصوتي.\n'
    + 'الرد ٤ سطور كتير، بالمصري، ومن غير مقدمات.';
  try {
    const res = await aiAsk(prompt);
    voiceTakeReply(res.text || '');
  } catch (e) {
    VOICE.msgs.push({ role: 'ai', text: 'معلش: ' + e.message });
    VOICE.busy = false;
    renderVoice();
  }
}

function voiceReset() {
  VOICE.msgs = [];
  renderVoice();
}

/* ---------------- الإعدادات ---------------- */
function renderSettings() {
  RERENDER = renderSettings;
  const u = Account.current();
  const hasKey = !!AI.key();
  app.innerHTML = `
  <div class="screen">
    ${hdrBar('الإعدادات', 'المفتاح والإشعارات والمظهر والحساب', "go('home')", themeBtn('icon-btn'))}
    <div class="body">

      <div class="card" style="margin-bottom:12px">
        <div style="display:flex;align-items:center;gap:12px;margin-bottom:10px">
          <div class="ico">${ico('key', 22)}</div>
          <div style="flex:1">
            <div style="font-weight:800;font-size:15px">مفتاح Gemini</div>
            <div style="font-size:12px;color:var(--muted);font-weight:700">
              ${hasKey ? 'محفوظ على الجهاز ' : 'مش موجود — المساعد بيشتغل بالمصحح المحلي'}
            </div>
          </div>
        </div>
        <div class="pw-wrap">
          <input class="type-input ltr" id="setKey" type="password" autocomplete="off" spellcheck="false"
            placeholder="${hasKey ? 'اكتب مفتاح جديد لو عايز تغيّره' : 'AIza… أو AQ.…'}">
          <button class="pw-eye" type="button" onclick="togglePw('setKey', this)" aria-label="إظهار"></button>
        </div>
        <div class="row" style="margin-top:10px">
          <button class="btn small" onclick="saveKeyNow()">حفظ</button>
          <button class="btn ghost small" onclick="testKeyNow()">اختبر الاتصال</button>
        </div>
        ${hasKey ? `<button class="btn ghost small" style="margin-top:8px;color:var(--bad);border-color:var(--bad)" onclick="clearKeyNow()">امسح المفتاح</button>` : ''}
        <div id="setKeyMsg" class="keymsg"></div>
        <div class="note">
          المفتاح بيتخزن على جهازك بس، ومش بيتبعت لأي حد غير Google.
          مفيش أي مفتاح جوه التطبيق نفسه — إنت اللي بتحطه، وتقدر تمسحه في أي وقت.
        </div>
      </div>

      ${notifBlock()}

      <div id="packRow"></div>

      <div class="card" style="margin-bottom:12px;display:flex;align-items:center;gap:12px">
        <div class="ico">${isDark() ? ico('moon', 22) : ico('sun', 22)}</div>
        <div style="flex:1">
          <div style="font-weight:800;font-size:15px">المظهر</div>
          <div style="font-size:12px;color:var(--muted);font-weight:700">${isDark() ? 'داكن' : 'فاتح'}</div>
        </div>
        <button class="btn ghost small" style="width:auto" onclick="toggleTheme();renderSettings()">غيّر</button>
      </div>

      <div class="card" style="margin-bottom:12px">
        <div style="display:flex;align-items:center;gap:12px">
          <div class="ico">${u && u.guest ? GUEST_ICON : (u ? initials(u) : '?')}</div>
          <div style="flex:1">
            <div style="font-weight:800;font-size:15px">${u ? esc(u.name) : 'ضيف'}</div>
            <div style="font-size:12px;color:var(--muted);font-weight:700">${u && !u.guest ? esc(u.email) : 'من غير حساب — التقدم على الجهاز ده'}</div>
          </div>
          <button class="btn ghost small" style="width:auto" onclick="go('profile')">افتح</button>
        </div>
      </div>

      <div class="card">
        <div style="font-weight:800;font-size:15px;margin-bottom:8px">عن التطبيق</div>
        <div class="kv"><span>النسخة</span><b class="ltr">${esc(APP_VER)}</b></div>
        <div class="kv"><span>المنهج</span><b>SM-2 + تردد + i+1</b></div>
        <div class="kv"><span>الوحدات / الدروس</span><b class="ltr">${allUnits().length} / ${allUnits().reduce((n, x) => n + x.lessons.length, 0)}</b></div>
        <div class="kv" style="border:0"><span>عناصر المحتوى</span><b class="ltr">${allItems().length}</b></div>
        <div class="note" style="margin-top:8px">كل حاجة شغالة على الجهاز: الصوت من النظام، التقدم محلي، مفيش إعلانات ولا اشتراك في النسخة دي.</div>
      </div>
    </div>
  </div>`;

  renderPackRow();
}

/* ---------- حزمة الصوت البشري ---------- */
function packBase() {
  return String((window.__PACKBASE__ && window.__PACKBASE__.base) || '').trim();
}

// فحص الصوت المدمج أول ما التطبيق يفتح: لو مش قادر يقرا ملف الصوت من جوه
// التطبيق، بنقولها على الشاشة بدل ما نرجع للصوت الآلي في صمت
function audioSelfCheck() {
  if (!window.__PACKBUNDLED__) return;
  let id = 'u0l1-01';
  try {
    const lv = (DATA && DATA.levels && DATA.levels[0]) || null;
    const u = lv && lv.units && lv.units[0];
    const l = u && u.lessons && u.lessons[0];
    const it = l && l.items && l.items[0];
    if (it && it.id) id = it.id;
  } catch (e) {}
  const a = new Audio('audio/' + encodeURIComponent(id) + '.mp3');
  let settled = false;
  const bad = () => { if (settled) return; settled = true; audioFailBanner(); };
  a.addEventListener('loadedmetadata', () => { if (!settled) settled = true; });
  a.addEventListener('error', bad);
  setTimeout(() => { if (!settled) bad(); }, 2500);
  try { a.load(); } catch (e) { bad(); }
}

function audioFailBanner() {
  if (document.getElementById('audioFail')) return;
  const d = document.createElement('div');
  d.id = 'audioFail';
  d.style.cssText = 'position:sticky;top:0;z-index:9999;margin:8px 12px;padding:12px 14px;border-radius:14px;background:#fdecea;color:#7a1c12;font-weight:800;font-size:13px;line-height:1.7;box-shadow:0 2px 10px rgba(0,0,0,.08);display:flex;gap:10px;align-items:flex-start';
  const txt = document.createElement('div');
  txt.style.cssText = 'flex:1';
  txt.textContent = 'الصوت البشري مش راضي يتحمّل من التطبيق. الدروس شغالة بالصوت الآلي لحد ما نصلحها — لو شوفت الرسالة دي، ابعتلنا سكرين شوت.';
  const x = document.createElement('button');
  x.textContent = '';
  x.setAttribute('aria-label', 'إغلاق');
  x.style.cssText = 'flex:0 0 auto;background:none;border:0;font-size:16px;color:#7a1c12;font-weight:900;line-height:1;padding:0 2px';
  x.onclick = () => d.remove();
  d.appendChild(txt);
  d.appendChild(x);
  document.body.insertBefore(d, document.body.firstChild);
}

async function renderPackRow() {
  const el = document.getElementById('packRow');
  if (!el || typeof Pack === 'undefined') return;
  if (window.__PACKBUNDLED__) {
    const n = window.__PACKBUNDLED__.count || 0;
    el.innerHTML = `<div class="card" style="margin-bottom:12px">
      <div style="display:flex;align-items:center;gap:12px">
        <div class="ico">${ico('headphones', 22)}</div>
        <div style="flex:1">
          <div style="font-weight:800;font-size:15px">الصوت البشري</div>
          <div style="font-size:12px;color:var(--muted);font-weight:700">
            مدمج في التطبيق${n ? ' · ' + n + ' ملف' : ''} — بيشتغل من غير نت</div>
        </div>
      </div>
    </div>`;
    return;
  }
  let st = { installed: false, cached: 0 };
  try { st = await Pack.status(); } catch (e) {}
  const base = packBase();
  if (!st.installed && !base) { el.innerHTML = ''; return; }
  el.innerHTML = `
    <div class="card" style="margin-bottom:12px">
      <div style="display:flex;align-items:center;gap:12px">
        <div class="ico">${ico('headphones', 22)}</div>
        <div style="flex:1">
          <div style="font-weight:800;font-size:15px">الصوت البشري</div>
          <div style="font-size:12px;color:var(--muted);font-weight:700">
            ${st.installed ? 'منزّل على الجهاز · ' + st.cached + ' ملف' : 'لسه ما اتنزّلش — الحزمة بتخلّي النطق بشري بدل الآلي'}
          </div>
        </div>
        ${st.installed
          ? `<button class="btn ghost small" style="width:auto" onclick="packRemoveNow()">امسح</button>`
          : `<button class="btn small" style="width:auto" onclick="packDownloadNow()">نزّل</button>`}
      </div>
      <div id="packMsg" class="keymsg"></div>
    </div>`;
}

async function packDownloadNow() {
  const msg = document.getElementById('packMsg');
  const base = packBase();
  if (!base) { if (msg) msg.textContent = 'الحزمة لسه مش متاحة'; return; }
  try {
    if (msg) msg.textContent = 'بننزّل… 0%';
    await Pack.download(base, (d, t) => {
      if (msg) msg.textContent = 'بننزّل… ' + Math.round((d / t) * 100) + '%';
    });
    renderSettings();
    toast('الحزمة نزلت — الصوت بقى بشري');
  } catch (e) {
    try { console.warn('pack download failed', e); } catch (_) {}
    if (msg) msg.textContent = 'التحميل وقف — اتأكد من النت وجرّب تاني';
  }
}

async function packRemoveNow() {
  try { await Pack.remove(); } catch (e) {}
  renderSettings();
  toast('الحزمة اتمسحت');
}

function keyMsg(text, ok) {
  const el = document.getElementById('setKeyMsg');
  if (!el) return;
  el.className = 'keymsg ' + (ok ? 'ok' : 'bad');
  el.textContent = text;
}

function saveKeyNow() {
  const el = document.getElementById('setKey');
  const v = (el && el.value || '').trim();
  if (!v) return keyMsg('الصق المفتاح الأول', false);
  if (v.length < 20) return keyMsg('المفتاح قصير — مفتاح Gemini بيبدأ بـAIza أو AQ. وطوله 30 حرف على الأقل', false);
  AI.setKey(v);
  if (el) el.value = '';
  keyMsg('المفتاح اتحفظ على الجهاز ', true);
  setTimeout(renderSettings, 600);
}

async function testKeyNow() {
  keyMsg('بجرّب المفتاح…', true);
  const r = await aiTest();
  keyMsg(r.msg, r.ok);
}

function clearKeyNow() {
  try { localStorage.removeItem('lisan_ai_key'); } catch (e) {}
  toast('المفتاح اتمسح من الجهاز');
  renderSettings();
}

window.renderLevels = renderLevels;
window.renderPlacement = renderPlacement;
window.startPlacement = startPlacement;
window.renderLessonIntro = renderLessonIntro;
window.renderUnits = renderUnits;
window.startLesson = startLesson;
window.startTest = startTest;
window.startReview = startReview;
window.startErrors = startErrors;
window.renderVoice = renderVoice;
window.voiceTap = voiceTap;
window.voiceReset = voiceReset;
window.renderSettings = renderSettings;
window.saveKeyNow = saveKeyNow;
window.testKeyNow = testKeyNow;
window.clearKeyNow = clearKeyNow;
window.toggleTheme = toggleTheme;
window.renderAI = renderAI;
window.askAI = askAI;
window.renderWelcome = renderWelcome;
window.renderSignIn = renderSignIn;
window.renderProfile = renderProfile;
window.onbNext = onbNext;
window.onbBack = onbBack;
window.togglePw = togglePw;
window.guestMode = guestMode;
window.saveName = saveName;
window.signOutNow = signOutNow;
window.doDelete = doDelete;
window.go = go;

/* بعد أي رسم للشاشة: شغّل عدّادات الأرقام */
(function () {
  if (!window.MutationObserver || !app) return;
  let queued = false;
  const mo = new MutationObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; try { animCounts(app); } catch (e) {} });
  });
  try { mo.observe(app, { childList: true }); } catch (e) {}
})();
window.renderDaily = renderDaily;
window.renderStories = renderStories;
window.renderVideos = renderVideos;
window.renderVideo = renderVideo;
window.videoOpen = videoOpen;
window.renderExamStart = renderExamStart;
window.startExam = startExam;
window.renderExamResult = renderExamResult;
window.renderCertificate = renderCertificate;
window.downloadCert = downloadCert;
window.shareCert = shareCert;
window.voiceStart = voiceStart;
window.aiChips = aiChips;
window.openExt = openExt;
window.renderStory = renderStory;
window.storyPlay = storyPlay;
window.storyPlayAll = storyPlayAll;
window.storyWord = storyWord;
window.storyAnswer = storyAnswer;
window.startDrill = startDrill;
window.notifToggle = notifToggle;
window.notifTimeChange = notifTimeChange;
window.notifTest = notifTest;

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}

boot();

/* v1.4.2: hide the launch splash once the first screen is painted */
function hideSplash(){
  var s=document.getElementById('splash');
  if(!s||s.classList.contains('hide'))return;
  s.classList.add('hide');
  setTimeout(function(){if(s.parentNode)s.parentNode.removeChild(s);},450);
}
(function(){
  var min=760, t0=Date.now();
  function go(){ var left=Math.max(0,min-(Date.now()-t0)); setTimeout(hideSplash,left); }
  if(document.readyState==='complete')go(); else window.addEventListener('load',go);
  setTimeout(hideSplash,4000);
})();
