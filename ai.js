/* ai.js */
/* لِسان — المساعد الذكي (feature flag).
   بيشتغل بمفتاح Gemini اللي المستخدم بيحطه بنفسه من الإعدادات (BYOK) وبيتخزن على جهازه.
   في النسخة الحقيقية المفتاح لازم يعدّي على Cloud Function (بروكسي) عشان ميتسرّبش. */
const AI = {
  flag: true,                      // اقفلها بـ false تقفل الشات خالص
  model: 'gemini-3.5-flash-lite',  // فري تير: ~15 طلب/دقيقة و500/يوم للمشروع
  models: ['gemini-3.5-flash-lite', 'gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-1.5-flash'],
  perUserDailyLocal: 3,            // من غير مفتاح: ردود محفوظة جوه التطبيق
  perUserDailyKey: 60,             // بمفتاح المستخدم نفسه: سقف أمان بس مش حد مزعج
  get perUserDaily() { return this.key() ? this.perUserDailyKey : this.perUserDailyLocal; },
  endpoint: 'https://generativelanguage.googleapis.com/v1beta/models/',
  key() {
    // المفتاح بييجي من المستخدم نفسه (الإعدادات) وبيتخزن على جهازه بس — مفيش أي مفتاح في الكود
    try { return localStorage.getItem('lisan_ai_key') || ''; } catch (e) { return ''; }
  },
  setKey(k) { localStorage.setItem('lisan_ai_key', k.trim()); },
  usage() {
    let u = {};
    try { u = JSON.parse(localStorage.getItem('lisan_ai_usage') || '{}'); } catch (e) {}
    if (u.day !== today()) u = { day: today(), count: 0 };
    return u;
  },
  bumpUsage() {
    const u = this.usage(); u.count += 1;
    localStorage.setItem('lisan_ai_usage', JSON.stringify(u));
    return u;
  },
  left() { return Math.max(0, this.perUserDaily - this.usage().count); }
};

function aiCourse() {
  try { return (DATA && DATA.course) || {}; } catch (e) { return {}; }
}
/* «بالألماني» مش «بالالألماني» */
function aiBi(adj) {
  const a = String(adj || '');
  return a.charAt(0) === 'ا' && a.charAt(1) === 'ل' ? 'ب' + a : 'بال' + a;
}
function aiLangName() {
  const c = aiCourse();
  return c.name_ar || 'إنجليزي';
}
function aiLangAdj() {
  const c = aiCourse();
  return c.adj_ar || c.name_ar || 'إنجليزي';
}
function aiSystem() {
  const nm = aiLangName(), adj = aiLangAdj();
  return [
    'أنت مدرّس ' + nm + ' مصري بيشرح للمصريين.',
    'اتكلم بالمصري البسيط، جمل قصيرة، من غير كلام فلسفي.',
    'لما تشرح قاعدة: اشرح في سطرين، وبعدها مثالين ' + aiBi(adj) + ' + معناها بالمصري.',
    'لما تصحّح جملة: اكتب الصح الأول، وبعدها غلطة واحدة بس وليه.',
    'ماتكتبش أكتر من 120 كلمة.'
  ].join(' ');
}
const AI_SYSTEM = aiSystem();

const GRAMMAR_NOTES = {
  'a/an': 'a قبل الكلمات اللي بتبدأ بصوت ساكن (a book)، وan قبل الصوت المتحرك (an apple). وبنستخدم the لما الحاجة معروفة للطرفين.',
  'am/is/are': 'I am / he, she, it is / you, we, they are. مثال: I am tired — he is tired — they are tired.',
  'present simple': 'الحاضر البسيط للروتين: I work every day. مع he/she/it بنزوّد s: he works.',
  'past simple': 'الماضي البسيط: بنزوّد ed للأفعال المنتظمة (worked)، والشاذة بتتغير (go → went). مثال: I went to work yesterday.',
  'plural': 'الجمع غالباً +s (book → books)، وبعض الكلمات شاذة (man → men، child → children).'
};

/* مصحح محلي بسيط: بيشتغل من غير مفتاح ولا إنترنت.
   بيغطي أشهر غلطات المتعلم المصري: الماضي، الـs بتاعة he/she/it، a/an، الجمع، and حرف الجر. */
const IRREG = {
  go: 'went', eat: 'ate', see: 'saw', do: 'did', have: 'had', make: 'made', take: 'took',
  come: 'came', get: 'got', give: 'gave', say: 'said', tell: 'told', buy: 'bought', drink: 'drank',
  speak: 'spoke', know: 'knew', think: 'thought', find: 'found', leave: 'left', meet: 'met',
  run: 'ran', sit: 'sat', sleep: 'slept', write: 'wrote', read: 'read', study: 'studied',
  work: 'worked', play: 'played', want: 'wanted', need: 'needed', like: 'liked', live: 'lived'
};
const PAST_MARK = /\b(yesterday|last night|last week|last month|last year|ago)\b/i;

function localCorrect(input) {
  let s = String(input || '').trim();
  if (!s) return null;
  if (/[\u0600-\u06FF]/.test(s)) {
    return { fixed: null, note: 'اللي قلته عربي. جرّب تقوله بالإنجليزي — حتى لو غلط، وأنا أصححلك.' };
  }
  const notes = [];
  let fixed = s.replace(/\s+/g, ' ').replace(/^./, c => c.toUpperCase());

  // 1) الماضي: علامة زمن ماضي + فعل في المصدر
  if (PAST_MARK.test(fixed)) {
    fixed = fixed.replace(/\b(i|you|he|she|we|they)\s+([a-z]+)\b/gi, (m, subj, verb) => {
      const v = verb.toLowerCase();
      if (IRREG[v]) { notes.push('بعد "yesterday/last week" بنستخدم الماضي: ' + v + ' → ' + IRREG[v]); return subj + ' ' + IRREG[v]; }
      return m;
    });
  }
  // 2) he/she/it + فعل من غير s في الحاضر
  if (!PAST_MARK.test(fixed)) {
    fixed = fixed.replace(/\b(he|she|it)\s+([a-z]+)\b/gi, (m, subj, verb) => {
      const v = verb.toLowerCase();
      if (['is', 'was', 'has', 'does', 'goes', 'wants', 'likes', 'needs', 'works', 'eats', 'speaks'].includes(v)) return m;
      if (IRREG[v] || /^[a-z]+$/.test(v)) {
        const third = /(s|sh|ch|x|o)$/.test(v) ? v + 'es' : (/[^aeiou]y$/.test(v) ? v.slice(0, -1) + 'ies' : v + 's');
        notes.push('مع he/she/it بنزوّد s: ' + v + ' → ' + third);
        return subj + ' ' + third;
      }
      return m;
    });
  }
  // 3) a/an قبل الأسماء المفردة بعد am/is/are
  fixed = fixed.replace(/\b(am|is|are)\s+(student|teacher|doctor|engineer|driver|nurse|book|car)\b/gi, (m, be, noun) => {
    const art = /^[aeiou]/i.test(noun) ? 'an' : 'a';
    notes.push('قبل الاسم المفرد بنحط ' + art + ': ' + be + ' ' + art + ' ' + noun);
    return be + ' ' + art + ' ' + noun;
  });
  // 4) I am agree
  if (/\bi am agree\b/i.test(fixed)) { fixed = fixed.replace(/\bi am agree\b/i, 'I agree'); notes.push('"agree" فعل لوحده: I agree (من غير am).'); }

  if (!notes.length) {
    return { fixed: fixed === s ? null : fixed, note: fixed === s ? 'الجملة شكلها مظبوط 👌 كمّلها أو اسألني على قاعدة معينة.' : 'الصح كده.' };
  }
  return { fixed, note: notes.slice(0, 2).join('\n') };
}

function aiLocalAnswer(text) {
  const t = (text || '').toLowerCase();
  /* الترتيب مهم: سؤال بالقواعد أو عن نقاط الضعف بيتجاوب من الشرح المحفوظ
     قبل ما نحاول نصححه كجملة إنجليزي. قبل كده أي سؤال عربي كان بيرجع
     رسالة «قولها بالإنجليزي»، حتى أسئلة الشاشة نفسها. */
  for (const k of Object.keys(GRAMMAR_NOTES)) {
    if (t.includes(k)) return GRAMMAR_NOTES[k];
  }
  if (t.includes('ضعف') || t.includes('ضعفي')) {
    const weak = weakItems(5);
    if (!weak.length) return 'لسه مفيش كلمات ضعيفة عندك — خلّص درس أو اتنين وأنا أرجع أدرّبك عليهم.';
    return 'أضعف 5 كلمات عندك:\n' + weak.map(w => '• ' + w.en + ' = ' + w.ar).join('\n') + '\nقولّي تحب نبدأ بأنهي واحدة؟';
  }
  if (/[a-z]/i.test(text || '')) {
    const c = localCorrect(text);
    if (c) {
      return (c.fixed ? 'الصح: ' + c.fixed + '\n' : '') + c.note
        + '\n(ده تصحيح محلي — لو حطيت مفتاح Gemini الرد بيبقى أذكى وأطول.)';
    }
  }
  return 'مفيش شرح محفوظ للسؤال ده على الجهاز. لحد ما يتحط مفتاح Gemini من الإعدادات، أقدر أساعدك في: a/an، am/is/are، present simple، past simple، الجمع، أو تصحيح جملة إنجليزي تكتبها.';
}

function weakItems(n) {
  const rows = [];
  Object.keys(ST.srs || {}).forEach(id => {
    const s = ST.srs[id];
    if ((s.lapses || 0) > 0 || s.reps === 0) {
      const it = findItem(id);
      if (it) rows.push({ it, due: s.due });
    }
  });
  return rows.slice(0, n || 5).map(r => r.it);
}

function findItem(id) {
  for (const u of DATA.units) for (const l of u.lessons) for (const it of l.items) if (it.id === id) return it;
  return null;
}


/* نداء واحد بيجرّب الموديل الأساسي وبعده البدائل لو الاسم مش موجود (404) */
async function aiCall(body) {
  const list = [AI.model].concat(AI.models.filter(m => m !== AI.model));
  let lastErr = null;
  for (const m of list) {
    let res;
    try {
      res = await fetch(AI.endpoint + m + ':generateContent?key=' + encodeURIComponent(AI.key()), {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
      });
    } catch (e) { throw new Error('مشكلة شبكة: ' + e.message); }
    if (res.ok) {
      const data = await res.json();
      const parts = (data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts) || [];
      AI.model = m;
      return parts.map(p => p.text || '').join('\n').trim();
    }
    const err = await res.text();
    lastErr = 'فشل الاتصال (' + res.status + '). ' + err.slice(0, 120);
    if (res.status !== 404) break;   // 404 = اسم موديل مش موجود → جرّب اللي بعده
  }
  throw new Error(lastErr || 'فشل الاتصال');
}

async function aiAsk(text) {
  if (!AI.flag) throw new Error('الميزة مقفولة');
  if (!AI.key()) return { local: true, text: aiLocalAnswer(text) };
  if (AI.left() <= 0) throw new Error('خلّصت حدك اليومي (' + AI.perUserDaily + ' رسايل). نرجع بكرة.');
  const body = {
    systemInstruction: { parts: [{ text: aiSystem() }] },
    contents: [{ role: 'user', parts: [{ text: text }] }],
    generationConfig: { temperature: 0.6, maxOutputTokens: 300 }
  };
  const out = await aiCall(body);
  AI.bumpUsage();
  return { local: false, text: out || 'مفيش رد من الموديل.' };
}

/* اختبار المفتاح بنداء حقيقي صغير — بيستخدمه زرار "اختبر الاتصال" في الإعدادات.
   المفتاح مش بيتبعت لأي حد غير Google، ومش بيتسجل في أي لوج. */
async function aiTest() {
  const k = AI.key();
  if (!k) return { ok: false, msg: 'مفيش مفتاح محفوظ على الجهاز.' };
  const body = {
    contents: [{ role: 'user', parts: [{ text: 'قول كلمة واحدة: تمام' }] }],
    generationConfig: { temperature: 0, maxOutputTokens: 8 }
  };
  try {
    const out = await aiCall(body);
    return { ok: true, msg: 'المفتاح شغال ✓ — ' + AI.model + (out ? ' · ' + out.slice(0, 20) : '') };
  } catch (e) {
    let hint = '';
    if (/400|403/.test(e.message)) hint = ' — المفتاح مش صح أو مش مفعّل أو الـAPI مش مسموح.';
    else if (/429/.test(e.message)) hint = ' — خلّصت الحد المجاني دلوقتي، جرّب بعد شوية.';
    return { ok: false, msg: e.message + hint };
  }
}
