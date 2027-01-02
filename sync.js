/* لِسان — مزامنة التقدم مع السحابة (Firestore REST)
   ------------------------------------------------------------------
   الفكرة:
     · التقدم بيتحفظ محلياً زي الأول (التطبيق يشتغل أوفلاين بالكامل).
     · كل حفظ بيتبعت للسحابة بعد ثانية ونص (تجميع)، ولو النت قطع بيتحفظ
       في طابور على الجهاز ويتصرف أول ما النت يرجع أو التطبيق يفتح تاني.
     · أول ما الحساب يفتح على جهاز جديد، بنقرا نسخة السحابة وبنعمل دمج
       (progress-merge.js): مفيش درس بيضيع، والدرجة الأعلى هي اللي تفضل.
   مستند واحد لكل مستخدم: users/{uid}
     { data: "<التقدم كـ JSON>", updatedAt: <ms>, app: "lisan", schema: 1 }
   البيانات كـ JSON string عن قصد: ترميز Firestore العميق بيغلط بسهولة
   على أي شكل جديد في التقدم، والنص ده بيفضل شغال مع أي إضافة جاية.
   ------------------------------------------------------------------ */
const Sync = (function () {
  const PID = 'fouad-dev-tools';
  const DOC = 'https://firestore.googleapis.com/v1/projects/' + PID +
    '/databases/(default)/documents/users/';
  const QKEY = 'lisan_sync_q_v1';
  const META = 'lisan_sync_meta_v1';
  const DEBOUNCE = 1500;
  const MAX_BYTES = 900 * 1024;

  let timer = null, pending = null, busy = false, retryTimer = null, lastError = null;

  function fail(code, msg) { const e = new Error(msg); e.code = code; return e; }

  function readJSON(k, dflt) {
    try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? dflt : v; }
    catch (e) { return dflt; }
  }
  function writeJSON(k, v) {
    try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch (e) {}
  }

  function meta() { return readJSON(META, {}); }
  function setMeta(patch) { writeJSON(META, Object.assign(meta(), patch)); }

  function queue() { return readJSON(QKEY, null); }
  function setQueue(v) { writeJSON(QKEY, v); }

  function me() {
    const u = (typeof Account !== 'undefined') ? Account.current() : null;
    return (u && !u.guest && u.uid) ? u : null;
  }

  async function token() {
    if (typeof Account === 'undefined' || !Account.idToken) return null;
    return Account.idToken();
  }

  async function request(url, opts, retry) {
    let t = await token();
    if (!t) throw fail('no-session', 'مفيش جلسة');
    const o = Object.assign({}, opts, { headers: Object.assign({ Authorization: 'Bearer ' + t }, (opts && opts.headers) || {}) });
    let res;
    try { res = await fetch(url, o); }
    catch (e) { throw fail('network', 'النت مش راضي يوصل'); }
    if (res.status === 401 && retry !== false) return request(url, opts, false);
    return res;
  }

  /* قراءة مستند المستخدم: {exists, state, updatedAt} */
  async function pull() {
    const u = me();
    if (!u) throw fail('no-session', 'مفيش حساب');
    const res = await request(DOC + encodeURIComponent(u.uid), { method: 'GET' });
    if (res.status === 404) return { exists: false, state: null, updatedAt: 0 };
    if (!res.ok) throw fail('server', 'السيرفر رد ' + res.status);
    const j = await res.json().catch(() => ({}));
    const f = (j && j.fields) || {};
    let state = null;
    try { if (f.data && f.data.stringValue) state = JSON.parse(f.data.stringValue); } catch (e) {}
    const at = (f.updatedAt && parseInt(f.updatedAt.integerValue, 10)) || 0;
    return { exists: true, state, updatedAt: at };
  }

  async function push(state) {
    const u = me();
    if (!u) throw fail('no-session', 'مفيش حساب');
    const body = JSON.stringify(state);
    if (body.length > MAX_BYTES) throw fail('too-big', 'التقدم أكبر من حد المستند');
    const payload = {
      fields: {
        data: { stringValue: body },
        updatedAt: { integerValue: String(Date.now()) },
        app: { stringValue: 'lisan' },
        schema: { integerValue: '1' }
      }
    };
    const mask = '?updateMask.fieldPaths=data&updateMask.fieldPaths=updatedAt' +
      '&updateMask.fieldPaths=app&updateMask.fieldPaths=schema';
    const res = await request(DOC + encodeURIComponent(u.uid) + mask, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (!res.ok) throw fail('server', 'السيرفر رد ' + res.status);
    return true;
  }

  /* flush: بيبعت آخر حالة، ولو فشل بيسيبها في الطابور */
  async function flush() {
    if (busy) return false;
    const u = me();
    if (!u) return false;
    const st = pending;
    if (!st) return false;
    busy = true;
    setQueue({ uid: u.uid, state: st, at: Date.now() });
    try {
      await push(st);
      setQueue(null);
      setMeta({ state: 'ok', at: Date.now() });
      pending = null; lastError = null;
      return true;
    } catch (e) {
      lastError = (e && e.code ? e.code : 'error') + ': ' + (e && e.message ? e.message : '');
      setMeta({ state: e.code === 'network' ? 'offline' : 'pending', at: Date.now() });
      /* محاولة تانية لوحدها بعد شوية — عشان ما نستناش المستخدم يعمل حاجة */
      if (!retryTimer) retryTimer = setTimeout(() => { retryTimer = null; flush(); }, 30000);
      return false;
    } finally {
      busy = false;
    }
  }

  /* كل حفظ في التطبيق بينادي هنا (بعد الحفظ المحلي) */
  function touch(state) {
    if (!me()) return;
    pending = state;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => { timer = null; flush(); }, DEBOUNCE);
  }

  /* عند فتح التطبيق أو بعد تسجيل الدخول: قراءة + دمج + رفع لو فيه جديد */
  async function boot(localState) {
    const u = me();
    if (!u) { setMeta({ state: 'guest', at: Date.now() }); return localState; }
    if (typeof ProgressMerge === 'undefined') return localState;
    let state = localState;
    const q = queue();
    if (q && q.uid === u.uid && q.state) {
      /* فيه تعديلات محلية لسه ما اترفعتش — بتدخل الدمج عشان ما تضيعش */
      state = ProgressMerge.mergeState(state, q.state).state;
    }
    try {
      const remote = await pull();
      if (!remote.exists || !remote.state) {
        await push(state);
        setQueue(null);
        setMeta({ state: 'ok', at: Date.now(), first: true });
        return state;
      }
      const merged = ProgressMerge.mergeState(state, remote.state);
      const out = merged.state;
      if (JSON.stringify(out) !== JSON.stringify(remote.state)) {
        try { await push(out); } catch (e) { setQueue({ uid: u.uid, state: out, at: Date.now() }); }
      }
      setQueue(null);
      setMeta({ state: 'ok', at: Date.now(), gained: merged.report.lessonsGained, report: merged.report });
      return out;
    } catch (e) {
      setMeta({ state: e.code === 'network' ? 'offline' : 'pending', at: Date.now() });
      if (pending) setQueue({ uid: u.uid, state: pending, at: Date.now() });
      return state;
    }
  }

  function status() { return Object.assign({ lastError }, meta()); }

  /* لو المستخدم دخل بإيميل تاني، الطابور القديم مش بتاعه */
  function forget() { setQueue(null); setMeta({ state: 'guest', at: Date.now() }); }

  window.addEventListener('online', () => { flush(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) flush(); });

  const API = { boot, touch, flush, status, pull, push, forget, _queue: queue };
  window.Sync = API;   /* app.js بيتأكد من window.Sync قبل ما ينادي */
  return API;
})();
