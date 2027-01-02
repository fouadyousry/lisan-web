/* لِسان — الصوت (Voice): كلام → نص (STT) + تشغيل الرد بصوت (TTS).
   ------------------------------------------------------------------
   جوه تطبيق الأندرويد: بنستخدم SpeechRecognizer و TextToSpeech اللي في النظام
   (مجاني 100%، بيشتغل أوفلاين على موبايلات كتير، مفيش أي API مدفوع).
   في المتصفح: Web Speech API لو موجودة (للاختبار).

   مهم: WebView على أندرويد مفيهاش Web Speech API، فالجسر الأصلي (AndroidVoice)
   هو الطريق الوحيد جوه الأبك. وكل مسار هنا ليه وقت أقصى:
   · المتعرّف الجوهري: لو ما ردّش في ٨ ثواني، بنعتبره معلّق وبنرجع خطأ.
   · لو فشل أو علّق: بنفتح شاشة الإدخال الصوتي بتاعة النظام (خطة تانية).
   · لو دي كمان مش متاحة: الواجهة بتحوّل المستخدم للكتابة.
   يعني الزرار مستحيل يفضل معلّق من غير رد.
   ------------------------------------------------------------------ */
const Voice = (function () {
  const bridge = () => (typeof window !== 'undefined' && window.AndroidVoice) ? window.AndroidVoice : null;
  let cb = null, listening = false, wd = null, viaSystem = false, pendingHandler = null;
  const WD_EMBEDDED = 8000;   // التعرف الجوهري
  const WD_SYSTEM = 90000;    // شاشة النظام: المستخدم ممكن ياخد وقته

  function clearWd() { if (wd) { clearTimeout(wd); wd = null; } }
  function armWd(ms, code) {
    clearWd();
    wd = setTimeout(function () { wd = null; if (listening) deliver('', code); }, ms);
  }
  function langCode() {
    try { return (window.DATA && window.DATA.course && window.DATA.course.tts_lang) || 'en-US'; } catch (e) { return 'en-US'; }
  }

  function available() {
    const b = bridge();
    if (b) { try { return !!b.available(); } catch (e) { return false; } }
    return typeof window !== 'undefined' && !!(window.SpeechRecognition || window.webkitSpeechRecognition);
  }
  function systemAvailable() {
    const b = bridge();
    if (!b || typeof b.system !== 'function') return false;
    try { return !!b.systemAvailable(); } catch (e) { return false; }
  }
  function requestPermission() {
    const b = bridge();
    if (b) { try { b.requestMic(); } catch (e) {} }
  }
  function hasMic() {
    const b = bridge();
    if (!b || typeof b.hasMic !== 'function') return true;
    try { return !!b.hasMic(); } catch (e) { return true; }
  }

  /* المتعرّف الجوهري (في المكان، من غير شاشة زيادة) */
  function start(handler) {
    cb = handler; listening = true; viaSystem = false;
    armWd(WD_EMBEDDED, 'no-answer');
    const b = bridge();
    if (b) {
      try { b.listen(); return true; }
      catch (e) { listening = false; clearWd(); return false; }
    }
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { listening = false; clearWd(); return false; }
    try {
      const r = new SR();
      r.lang = langCode();
      r.interimResults = false;
      r.maxAlternatives = 1;
      r.onresult = e => {
        const t = (e.results && e.results[0] && e.results[0][0] && e.results[0][0].transcript) || '';
        deliver(t, null);
      };
      r.onerror = e => deliver('', e.error || 'error');
      r.onend = () => { if (listening) deliver('', 'no-answer'); };
      r.start();
      return true;
    } catch (e) { listening = false; clearWd(); return false; }
  }

  /* شاشة الإدخال الصوتي بتاعة النظام */
  function startSystem(handler) {
    const b = bridge();
    if (!b || typeof b.system !== 'function') return false;
    cb = handler; listening = true; viaSystem = true;
    armWd(WD_SYSTEM, 'no-answer');
    try { b.system(langCode()); return true; }
    catch (e) { listening = false; viaSystem = false; clearWd(); return false; }
  }

  /* الطريق الكامل: جوه التطبيق، ولو فشل → شاشة النظام، ولو فشلت → رد خطأ للواجهة */
  function startSmart(handler) {
    /* الإذن لسه ما اتاخدش: نطلبه، ونستنى الجافا ترد permission-ok بعد ما يوافق */
    if (!hasMic()) {
      pendingHandler = handler;
      requestPermission();
      handler('', 'permission-needed');
      return true;
    }
    let usedSystem = false;
    const soft = e => e === 'no-match' || e === 'nomatch' || e === 'no-speech' || e === 'timeout';
    const hop = (text, err) => {
      if (!text && err && !soft(err) && !usedSystem && systemAvailable()) {
        usedSystem = true;
        if (startSystem(hop)) return;
      }
      handler(text || '', err || null);
    };
    if (start(hop)) return true;
    usedSystem = true;
    if (startSystem(handler)) return true;
    handler('', 'unavailable');
    return false;
  }

  function stop() {
    clearWd();
    listening = false;
    cb = null;              /* مفيش نتيجة متأخرة تتسجل بعد ما المستخدم يلغي */
    const b = bridge();
    if (b) { try { b.stop(); } catch (e) {} }
  }
  /* الجافا بينده الدالة دي بعد ما يخلص يسمع (أو يفشل) */
  function deliver(text, err) {
    if (err === 'permission-ok') {           /* المستخدم وافق → نكمّل من غير ما يدوس تاني */
      const h = pendingHandler;
      pendingHandler = null;
      if (h) startSmart(h);
      return;
    }
    if (err === 'permission' && pendingHandler) {   /* رفض الإذن والواجهة مستنية */
      const h = pendingHandler;
      pendingHandler = null;
      h('', 'permission');
      return;
    }
    clearWd();
    listening = false;
    viaSystem = false;
    const f = cb;
    cb = null;
    if (f) f(text || '', err || null);
  }
  function reply(text) { try { speak(text); } catch (e) {} }

  return {
    available, systemAvailable, start, startSystem, startSmart, stop, deliver, reply,
    requestPermission, hasMic, isListening: () => listening
  };
})();

window.onVoiceResult = function (text, err) { Voice.deliver(text, err); };
