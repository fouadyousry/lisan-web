/* convo.js */
/* لِسان — محادثة (Conversation practice, layer 1)
   ------------------------------------------------------------------
   سيناريوهات جاهزة على الجهاز: التطبيق بيقول جملته، والمستخدم بيرد بصوته،
   والتطبيق بيفهم لو الرد فيه الكلام المطلوب، ولو لأ بيشجعه ويديله تلميح
   بالمصري. كل حاجة أوفلاين: مفيش نت، مفيش مفتاح، مفيش فلوس.

   ليه الطبقة دي الأول؟ لأن اللي بيتكسف يتكلم محتاج مكان آمن يغلط فيه،
   ومحتاج يشتغل على موبايل رخيص من غير باقة نت كبيرة.

   الطبقة اللي بعدها (كلام حر مع الموديل) بتتبني فوق دي، والاتنين ليهم
   نفس الشكل: نفس الشاشة، نفس زرار المايك.
   ------------------------------------------------------------------ */
const SC_ICO = {'☕':'food','✈':'plane','🏨':'home','🩺':'health','💼':'work','🚕':'bus'};
function scIco(e, sz) { const k = String(e || '').replace(/[\uFE0F\u200D]/g, ''); return ico(SC_ICO[k] || 'chat', sz || 24); }
const CONVO = { sc: null, i: 0, log: [], tries: 0, done: false, xp: 0, pron: null };

const SCENARIOS = [
  {
    id: 'cafe', emoji: '☕', title_ar: 'في القهوة', level: 'A1',
    sub_ar: 'تطلب مشروب، تسأل عن السعر، وتشكر',
    turns: [
      { ai: 'Good morning! What can I get you?', want: ['a coffee please', 'a coffee', 'i want a coffee', 'can i have a coffee'], say: 'A coffee, please.', tip_ar: 'في القهوة بنقول A coffee أو A cup of coffee. كلمة please بتخلي الطلب مؤدب، ومش بنقول one coffee لوحدها.' },
      { ai: 'Sure. Small or large?', want: ['large', 'small', 'large please', 'small please'], say: 'Large, please.', tip_ar: 'الاختيار بسيط: Small أو Large، وبعدها please عشان تبقى مؤدب.' },
      { ai: 'Anything else?', want: ['no thanks', 'no thank you', 'that is all', "that's all", 'nothing else'], say: 'No, thanks.', tip_ar: 'No, thanks كفاية جداً — مش لازم جملة كاملة.' },
      { ai: 'That is three pounds. How would you like to pay?', want: ['cash please', 'cash', 'by card', 'card'], say: 'Cash, please.', tip_ar: 'السؤال الطبيعي في المحل: How would you like to pay? والرد: Cash, please. أو By card, please.' },
      { ai: 'Here you are. Enjoy!', want: ['thank you', 'thanks', 'thank you very much'], say: 'Thank you!', tip_ar: 'آخر خطوة في أي تعامل: thank you. جملة قصيرة بس بتفرق كتير في الإنجليزي.' }
    ]
  },
  {
    id: 'airport', emoji: '️', title_ar: 'في المطار', level: 'A1',
    sub_ar: 'تسليم الشنطة واختيار الكرسي',
    turns: [
      { ai: 'Good morning. Passport, please.', want: ['here you are', 'here it is', 'here is my passport'], say: 'Here you are.', tip_ar: 'Here you are = اتفضل. هي الجملة اللي بتتقال وإنت بتسلّم حاجة.' },
      { ai: 'Where are you flying to today?', want: ['to cairo', 'cairo', 'i am flying to cairo', "i'm going to cairo"], say: 'To Cairo.', tip_ar: 'بعد to بنقول المكان: To Cairo. مش "for Cairo".' },
      { ai: 'How many bags are you checking in?', want: ['one bag', 'one', 'just one', 'one bag please'], say: 'Just one bag.', tip_ar: 'Just one = واحدة بس. كلمة just بتخلي الكلام طبيعي.' },
      { ai: 'Window or aisle?', want: ['window', 'aisle', 'window please', 'aisle please'], say: 'Window, please.', tip_ar: 'window = شباك، aisle = ممر. كلمة aisle تنطق "آيل".' },
      { ai: 'Your gate is 12. Boarding at ten.', want: ['thank you', 'thanks', 'okay thank you'], say: 'Thank you.', tip_ar: 'خلاص كده، شنطتك اتسلمت وتذكرتك معاك.' }
    ]
  },
  {
    id: 'hotel', emoji: '🏨', title_ar: 'في الفندق', level: 'A2',
    sub_ar: 'حجز، إقامة، ومشكلة في الأوضة',
    turns: [
      { ai: 'Good evening. Do you have a reservation?', want: ['yes i have', 'yes i do', 'i have a reservation', 'yes i have a reservation'], say: 'Yes, I have a reservation.', tip_ar: 'مش لازم تقول الاسم كله — "Yes, I have a reservation" كفاية.' },
      { ai: 'Under which name?', want: ['my name is', 'under the name', 'the name is'], say: 'Under the name Fouad.', tip_ar: 'Under which name = باسم مين. الرد: Under the name …' },
      { ai: 'How many nights?', want: ['two nights', 'three nights', 'one night', 'for two nights'], say: 'Two nights.', tip_ar: 'nights جمع — ليلتين = two nights.' },
      { ai: 'The room is not ready yet. Is that a problem?', want: ['no problem', 'that is fine', "that's fine", 'no it is fine'], say: 'No problem.', tip_ar: 'No problem أو That is fine — الاتنين بيريحوا اللي قدامك.' },
      { ai: 'Here is your key. Room 304.', want: ['thank you', 'thanks', 'thank you very much'], say: 'Thank you.', tip_ar: 'لو عايز تسأل زيادة: What time is breakfast? = الفطار إمتى؟' }
    ]
  },
  {
    id: 'doctor', emoji: '🩺', title_ar: 'عند الدكتور', level: 'A2',
    sub_ar: 'توصف اللي حاسس بيه وتسأل عن الدوا',
    turns: [
      { ai: 'Hello. What seems to be the problem?', want: ['i have a headache', 'i have a stomach ache', 'i feel sick', 'my head hurts'], say: 'I have a headache.', tip_ar: 'I have a … هي أسرع طريقة توصف بيها. headache = صداع.' },
      { ai: 'How long have you had it?', want: ['two days', 'since yesterday', 'for two days', 'one day'], say: 'For two days.', tip_ar: 'for + مدة: for two days. since + نقطة: since yesterday.' },
      { ai: 'Do you have a fever?', want: ['no', 'no i do not', 'no i dont', 'yes'], say: 'No, I do not.', tip_ar: 'الرد القصير مقبول: No, I don\u2019t.' },
      { ai: 'Take this medicine twice a day after food.', want: ['thank you', 'okay', 'okay thank you', 'thanks doctor'], say: 'Okay, thank you.', tip_ar: 'twice a day = مرتين في اليوم، after food = بعد الأكل.' }
    ]
  },
  {
    id: 'interview', emoji: '💼', title_ar: 'مقابلة شغل', level: 'A2',
    sub_ar: 'تعرف بنفسك وتتكلم عن شغلك',
    turns: [
      { ai: 'Tell me a little about yourself.', want: ['my name is', 'i am', 'i work as', 'i work in'], say: 'My name is … and I work as a ….', tip_ar: 'ابدأ بالاسم وبعدين شغلك. جملتين كفاية للبداية.' },
      { ai: 'What do you do at work?', want: ['i work', 'i manage', 'i help', 'i am responsible'], say: 'I work with customers.', tip_ar: 'I work with … أو I am responsible for … — الاتنين طبيعيين.' },
      { ai: 'Why do you want this job?', want: ['i want to learn', 'i like', 'i want to grow', 'because i'], say: 'I want to learn and grow.', tip_ar: 'الإجابة الصادقة البسيطة أحسن من الكلام الكبير.' },
      { ai: 'Do you have any questions for me?', want: ['what are the hours', 'when can i start', 'what is the salary', 'no thank you'], say: 'What are the working hours?', tip_ar: 'سؤال واحد كويس في الآخر بيسيب انطباع محترم.' }
    ]
  },
  {
    id: 'taxi', emoji: '🚕', title_ar: 'تاكسي', level: 'A1',
    sub_ar: 'تقول المكان وتسأل عن السعر',
    turns: [
      { ai: 'Where to?', want: ['to the airport', 'airport', 'to the hotel', 'to downtown'], say: 'To the airport, please.', tip_ar: 'Where to? = رايح فين. الرد: To the …' },
      { ai: 'How many people?', want: ['one', 'two', 'just me', 'one person'], say: 'Just me.', tip_ar: 'Just me = أنا لوحدي. بسيطة وطبيعية.' },
      { ai: 'It will take about twenty minutes.', want: ['okay', 'that is fine', 'fine', 'no problem'], say: 'That is fine.', tip_ar: 'about = حوالي. about twenty minutes = حوالي عشرين دقيقة.' },
      { ai: 'Here we are. That is forty pounds.', want: ['here you are', 'keep the change', 'thank you', 'can i pay by card'], say: 'Here you are. Keep the change.', tip_ar: 'keep the change = خلّي الباقي. بتفرح السواق في أي بلد.' }
    ]
  }
];

function convoNorm(s) {
  return String(s || '').toLowerCase()
    .replace(/[\u2018\u2019\u02bc]/g, "'")
    .replace(/\bi'm\b/g, 'i am')
    .replace(/\bdon't\b/g, 'do not')
    .replace(/\bdoesn't\b/g, 'does not')
    .replace(/\bdidn't\b/g, 'did not')
    .replace(/\bcan't\b/g, 'cannot')
    .replace(/\bwon't\b/g, 'will not')
    .replace(/\bi'd\b/g, 'i would')
    .replace(/\bi'll\b/g, 'i will')
    .replace(/\bthat's\b/g, 'that is')
    .replace(/\bit's\b/g, 'it is')
    .replace(/[.,!?;:'"\u201c\u201d]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/* كلمات مالة، مش بتفرق في المعنى. أي كلمة مش موجودة هنا بتعتبر محتوى
   ولازم تتطابق بالظبط: الأسماء والأرقام والأماكن والأكل كلها محتوى. */
const CONVO_NEG = new Set(['no','not','never','cannot','nothing','nobody']);

const CONVO_FILLER = new Set(('a an the please thanks thank you i me my am is are was were be been ' +
  'do does did can could would will shall should may might must to for of in on at with and or but ' +
  'it this that these those there here just some any very much really so too also have has had ' +
  'get got want need like yes yeah no not ok okay alright well now then if sorry excuse hi hello ' +
  'he she they we us him her them your yours mine our ours').split(' '));

function convoWords(s) {
  const n = convoNorm(s);
  return n ? n.split(' ').filter(Boolean) : [];
}

/* الرد صح لو العبارة موجودة زي ما هي، أو كل كلمات المحتوى بتاعتها موجودة
   والرد فيه نص كلامها على الأقل.
   يعني my name is ahmed ما تتقبلش لـ my name is omar،
   و with water ما تتقبلش لـ with food. */
function convoMatch(text, want) {
  const tw = convoWords(text);
  if (!tw.length) return false;
  const tset = new Set(tw);
  const tstr = ' ' + tw.join(' ') + ' ';
  for (const w of want || []) {
    const pw = convoWords(w);
    if (!pw.length) continue;
    if (tstr.indexOf(' ' + pw.join(' ') + ' ') !== -1) return true;
    // النفي مش كلمة حشو: لو المطلوب فيه "no/not" والإجابة من غيرها، المعنى اتقلب
    if (pw.some(x => CONVO_NEG.has(x)) && !tw.some(x => CONVO_NEG.has(x))) continue;
    const content = pw.filter(x => !CONVO_FILLER.has(x));
    const hits = pw.filter(x => tset.has(x)).length;
    if (!content.length) {
      if (hits === pw.length) return true;
      continue;
    }
    if (content.every(x => tset.has(x)) && hits / pw.length >= 0.5) return true;
  }
  return false;
}

/* السيناريوهات = اللي في الملف ده + اللي جاي من المحتوى (content/scenarios.json
   بيتحول لـ scenarios-inline.js وقت البيلد). */
function convoAll() {
  if (convoAll._c) return convoAll._c;
  const list = SCENARIOS.slice();
  const ids = new Set(list.map(s => s.id));
  const ext = (window.__SCEN__ && window.__SCEN__.scenarios) || [];
  for (const s of ext) {
    if (!s || !s.id || ids.has(s.id) || !Array.isArray(s.turns) || !s.turns.length) continue;
    ids.add(s.id);
    list.push(s);
  }
  convoAll._c = list;
  return list;
}

function renderConvo() {
  RERENDER = renderConvo;
  if (CONVO.sc && !CONVO.done) return convoRenderRun();
  if (CONVO.done) return convoRenderDone();
  const cards = convoAll().map(s => `
    <div class="card" style="margin-bottom:12px;cursor:pointer" onclick="convoStart('${s.id}')">
      <div style="display:flex;align-items:center;gap:12px">
        <div style="width:46px;height:46px;border-radius:14px;background:var(--teal-soft);display:grid;place-items:center;font-size:22px">${scIco(s.emoji)}</div>
        <div style="flex:1;min-width:0">
          <div style="font-weight:800;font-size:15px">${s.title_ar}</div>
          <div style="font-size:12.5px;color:var(--muted);font-weight:600;margin-top:2px">${s.sub_ar}</div>
        </div>
        <div class="badge" style="margin:0">${s.level}</div>
      </div>
    </div>`).join('');
  app.innerHTML = `
  <div class="screen">
    <div class="hdr">
      <div class="hdr-row">
        <div><h1>اتكلم</h1><p>سيناريو قصير، إنت بترد بصوتك، والتطبيق بيسمعك</p></div>
        <div style="display:flex;gap:8px;align-items:center"><span class="pill" onclick="go('')">الرئيسية</span>${themeBtn('icon-btn')}</div>
      </div>
    </div>
    <div class="body">
      <p style="font-size:13px;color:var(--muted);line-height:1.9;margin:0 0 14px">
        مفيش نتيجة ولا درجات هنا. جرّب، ولو غلطت التطبيق هيقولك تقول إيه — من غير ما حد يسمعك.
      </p>
      ${cards}
      <p class="note" style="text-align:center">بيشتغل من غير نت. المايك بيستخدم اللي في الموبايل.</p>
    </div>
  </div>`;
}

function convoStart(id) {
  const sc = convoAll().filter(s => s.id === id)[0];
  if (!sc) return;
  try { Voice.stop(); } catch (e) {}
  CONVO.listening = false;
  CONVO.sc = sc; CONVO.i = 0; CONVO.log = []; CONVO.tries = 0; CONVO.done = false; CONVO.xp = 0; CONVO.pron = null;
  convoEnterTurn();
  convoRenderRun();
  convoSpeakCurrent();
}

function convoEnterTurn() {
  const t = CONVO.sc && CONVO.sc.turns[CONVO.i];
  if (!t) return;
  const last = CONVO.log[CONVO.log.length - 1];
  if (last && last.who === 'ai' && last.text === t.ai) return;
  CONVO.log.push({ who: 'ai', text: t.ai });
  CONVO.pron = null;
}

function convoSpeakCurrent() {
  if (!CONVO.sc) return;
  const turn = CONVO.sc.turns[CONVO.i];
  if (turn) { try { speak(turn.ai, false); } catch (e) {} }
}

function convoRenderRun() {
  RERENDER = convoRenderRun;
  const sc = CONVO.sc;
  const turn = sc.turns[CONVO.i];
  const bubbles = CONVO.log.map(m =>
    `<div class="vbubble ${m.who === 'ai' ? 'ai' : 'user'}">${m.text}</div>`).join('');
  const hint = CONVO.tries > 0 && turn ? `<div class="card hint-card">
      <div class="hint-lbl">قول كده</div>
      <div class="hint-say ltr">${turn.say || ''}</div>
      ${turn.tip_ar ? `<div class="hint-tip">${turn.tip_ar}</div>` : ''}
    </div>` : '';
  /* لو المحاولة ما طابقتش، بنوريه نطقه كلمة بكلمة — نفس تقييم الدرس */
  const pr = CONVO.pron;
  const pronBox = pr && pr.words && pr.words.length && pr.pct >= 30 ? `<div class="pron-box">
      <div class="say-words">${pr.words.map(w => `<span class="w ${w.ok ? 'ok' : 'no'}" title="${esc(w.got || '')}">${esc(w.w)}</span>`).join(' ')}</div>
      <div class="say-score">${pr.pct}% نطق صح${pr.extra.length ? ' · زيادة: ' + esc(pr.extra.slice(0, 3).join(' ')) : ''}</div>
      ${pr.focus.length ? `<div class="say-miss">ركّز على: ${esc(pr.focus.join(' '))}</div>` : ''}
    </div>` : '';
  app.innerHTML = `
  <div class="screen">
    <div class="hdr">
      <div class="hdr-row">
        <div><h1>${scIco(sc.emoji,18)} ${sc.title_ar}</h1><p>خطوة ${CONVO.i + 1} من ${sc.turns.length}</p></div>
        <div style="display:flex;gap:8px;align-items:center"><span class="pill" onclick="convoQuit()">خروج</span></div>
      </div>
    </div>
    <div class="body">
      <div class="vchat">${bubbles}</div>
      ${pronBox}
      ${hint}
      <div style="margin-top:16px">
        <button class="mic${CONVO.listening ? ' on' : ''}" onclick="convoMic()" aria-label="اتكلم">
          <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0"/><path d="M12 18v4"/></svg>
        </button>
        <div class="miclabel">${CONVO.listening ? 'بسمعك…' : 'دوس واتكلم'}</div>
      </div>
      <div class="row" style="margin-top:14px">
        <button class="btn ghost small" style="flex:1" onclick="convoSpeakCurrent()">اسمع تاني</button>
        <button class="btn ghost small" style="flex:1" onclick="convoSkip()">عدّي</button>
      </div>
      <div class="card" style="margin-top:14px">
        <label for="convoText" style="font-size:12px;color:var(--muted);font-weight:700">مش عارف تتكلم؟ اكتب ردك هنا</label>
        <div class="row" style="margin-top:8px">
          <input class="type-input" id="convoText" style="margin-top:0;text-align:left;direction:ltr" placeholder="Type your answer">
          <button class="btn" style="width:auto;padding:0 18px" onclick="convoSubmit(document.getElementById('convoText').value)">قول</button>
        </div>
      </div>
    </div>
  </div>`;
  const inp = document.getElementById('convoText');
  if (inp) inp.addEventListener('keydown', e => { if (e.key === 'Enter') convoSubmit(inp.value); });
}

function convoMic() {
  const turn = CONVO.sc && CONVO.sc.turns[CONVO.i];
  if (!turn) return;
  if (CONVO.listening) { try { Voice.stop(); } catch (e) {} CONVO.listening = false; convoRenderRun(); return; }
  const canSpeak = Voice.available() || Voice.systemAvailable();
  if (!canSpeak) {
    Voice.requestPermission();
    toast('الصوت مش متاح على الجهاز ده — اكتب ردك في الخانة اللي تحت');
    const box = document.getElementById('convoText');
    if (box) box.focus();
    return;
  }
  CONVO.listening = true;
  convoRenderRun();
  /* startSmart بيضمن رد في كل الحالات: نتيجة، أو خطأ، أو مهلة — مفيش تعليق */
  Voice.startSmart((text, err) => {
    if (err === 'permission-needed') {          /* هنسمع بعد الموافقة، فالحالة تفضل "بسمعك" */
      CONVO.listening = true;
      convoRenderRun();
      toast('وافق على إذن المايك عشان أقدر أسمعك');
      return;
    }
    CONVO.listening = false;
    if (err || !text) {
      convoRenderRun();
      if (err === 'permission') toast('محتاج إذن المايك — وافق عليه من إعدادات التطبيق');
      else if (err === 'cancelled') toast('اتلغى — جرّب المايك تاني أو اكتب ردك');
      else toast('مسمعتش كلام — جرّب تاني أو اكتب ردك تحت');
      const box = document.getElementById('convoText');
      if (box) box.focus();
      return;
    }
    convoSubmit(text);
  });
}

function convoSubmit(text) {
  const turn = CONVO.sc && CONVO.sc.turns[CONVO.i];
  if (!turn) return;
  const said = String(text || '').trim();
  if (!said) return;
  CONVO.log.push({ who: 'user', text: said });
  if (convoMatch(said, turn.want)) {
    CONVO.pron = null;
    CONVO.xp += 5;
    CONVO.i++;
    CONVO.tries = 0;
    if (CONVO.i >= CONVO.sc.turns.length) { CONVO.done = true; convoFinish(); return; }
    convoEnterTurn();
    convoRenderRun();
    convoSpeakCurrent();
  } else {
    CONVO.tries++;
    try {
      const target = turn.say || (turn.want && turn.want[0]) || '';
      CONVO.pron = (target && typeof Pron !== 'undefined') ? Pron.score(target, said) : null;
    } catch (e) { CONVO.pron = null; }
    convoRenderRun();
    if (CONVO.tries >= 3) toast('ولا يهمك — شوف التلميح، وبعدين عدّي لو حابب');
    else toast('قريب — جرّب تاني أو شوف التلميح');
  }
}

function convoSkip() {
  if (!CONVO.sc) return;
  CONVO.log.push({ who: 'user', text: '…' });
  CONVO.i++;
  CONVO.tries = 0;
  if (CONVO.i >= CONVO.sc.turns.length) { CONVO.done = true; convoFinish(); return; }
  convoEnterTurn();
  convoRenderRun();
  convoSpeakCurrent();
}

/* المكافأة: XP زي الدروس + تحديث الستريك بنفس القواعد */
function convoFinish() {
  const gained = CONVO.xp > 0 ? CONVO.xp : 5;
  ST.xp = (ST.xp || 0) + gained;
  const t = today();
  if (ST.lastDay !== t) {
    const y = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
    ST.streak = ST.lastDay === y ? (ST.streak || 0) + 1 : 1;
    if ((ST.streak || 0) > (ST.best || 0)) ST.best = ST.streak;
    ST.lastDay = t;
  }
  save();
  convoRenderDone();
}

function convoRenderDone() {
  RERENDER = convoRenderDone;
  const sc = CONVO.sc || { turns: [] };
  app.innerHTML = `
  <div class="screen">
    <div class="body" style="text-align:center;padding-top:34px">
      <div style="font-size:52px"></div>
      <h1 style="font-size:22px;margin:10px 0 6px">خلصت السيناريو</h1>
      <p style="color:var(--muted);font-size:14px;line-height:1.9">${sc.title_ar} — ${sc.turns.length} خطوات، وخدت ${CONVO.xp || 5} XP.</p>
      <div class="card" style="margin-top:18px;text-align:right">
        <div class="kv"><span>النقاط</span><b class="ltr">+${CONVO.xp || 5}</b></div>
        <div class="kv" style="border:0"><span>الستريك</span><b class="ltr">${ST.streak || 0} </b></div>
      </div>
      <button class="btn" style="margin-top:18px" onclick="CONVO.sc=null;CONVO.done=false;go('convo')">سيناريو تاني</button>
      <button class="btn ghost" style="margin-top:10px" onclick="go('')">الرئيسية</button>
    </div>
  </div>`;
}

function convoQuit() {
  CONVO.sc = null; CONVO.done = false; CONVO.i = 0; CONVO.log = []; CONVO.tries = 0;
  go('convo');
}

window.convoStart = convoStart;
window.convoMic = convoMic;
window.convoSubmit = convoSubmit;
window.convoSkip = convoSkip;
window.convoQuit = convoQuit;
window.convoSpeakCurrent = convoSpeakCurrent;
