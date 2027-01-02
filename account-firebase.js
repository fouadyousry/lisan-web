/* لِسان — طبقة الحساب على Firebase Auth (خلف نفس الواجهة بالظبط)
   ------------------------------------------------------------------
   نفس الدوال الخمسة اللي التطبيق بيعرفها:
     Account.current() · signUp() · signIn() · signOut() · updateProfile()
   وكمان: resetPassword() · changePassword() · deleteAccount()

   ليه REST مش SDK؟
     التطبيق ملفات JS خالص جوه WebView، من غير npm ولا build step.
     Firebase Auth REST بيدينا نفس النتيجة من غير ما نشحن SDK.

   اللي محتاج يتحدد قبل التشغيل الحقيقي:
     · config.projectId لازم يطابق المشروع (fouad-dev-tools).
     · Firebase Auth لازم يسمح بالـorigin اللي التطبيق شغال منه
       (file:// في الـAPK بيحتاج Authorized domains في الكونسول).
   ------------------------------------------------------------------ */
(function (root) {
  const CFG = {
    apiKey: 'AIzaSyAoeh8kW52oohyMS-QUvnPTEAaFkfzG0VY',
    authDomain: 'fouad-dev-tools.firebaseapp.com',
    projectId: 'fouad-dev-tools',
    storageBucket: 'fouad-dev-tools.firebasestorage.app',
    messagingSenderId: '582336905385',
    appId: '1:582336905385:web:86caae1431a5df35e1a9b8'
  };
  const ID_BASE = 'https://identitytoolkit.googleapis.com/v1/';
  const TOKEN_BASE = 'https://securetoken.googleapis.com/v1/';
  const SESSION = 'lisan_fb_session_v1';
  const PROFILE = 'lisan_fb_profile_v1';

  const enc = s => encodeURIComponent(s);
  const store = (root.localStorage || { getItem: () => null, setItem: () => {}, removeItem: () => {} });

  function readSession() {
    try { return JSON.parse(store.getItem(SESSION) || 'null'); } catch (e) { return null; }
  }
  function writeSession(s) {
    try { s ? store.setItem(SESSION, JSON.stringify(s)) : store.removeItem(SESSION); } catch (e) {}
  }
  function readProfile() {
    try { return JSON.parse(store.getItem(PROFILE) || '{}'); } catch (e) { return {}; }
  }
  function writeProfile(p) { try { store.setItem(PROFILE, JSON.stringify(p || {})); } catch (e) {} }

  /* رسايل الأخطاء: كود Firebase → مصري واضح */
  const ERRORS = {
    EMAIL_EXISTS: ['email-exists', 'الإيميل ده متسجل قبل كده — سجّل دخول بدل ما تعمل حساب جديد.'],
    EMAIL_NOT_FOUND: ['no-user', 'مفيش حساب بالإيميل ده. اتأكد منه أو اعمل حساب جديد.'],
    INVALID_PASSWORD: ['bad-pw', 'الباسورد غلط — جرّب تاني.'],
    INVALID_LOGIN_CREDENTIALS: ['bad-pw', 'الإيميل أو الباسورد مش مظبوط — جرّب تاني.'],
    INVALID_EMAIL: ['bad-email', 'الإيميل مش مظبوط — اكتبه كده: name@example.com'],
    MISSING_PASSWORD: ['weak-pw', 'اكتب الباسورد.'],
    WEAK_PASSWORD: ['weak-pw', 'الباسورد ضعيف — خليه 6 حروف أو أرقام على الأقل.'],
    TOO_MANY_ATTEMPTS_TRY_LATER: ['rate-limited', 'محاولات كتير في وقت قصير — استنى شوية وجرّب تاني.'],
    USER_DISABLED: ['disabled', 'الحساب ده متوقف.'],
    OPERATION_NOT_ALLOWED: ['disabled', 'تسجيل الدخول بالإيميل مقفول دلوقتي.'],
    NETWORK_REQUEST_FAILED: ['network', 'النت مش راضي يوصل — جرّب تاني.']
  };
  function fail(code, msg) { const e = new Error(msg); e.code = code; return e; }
  function mapError(json) {
    const raw = (json && json.error && json.error.message) || 'UNKNOWN';
    const code = String(raw).split(' ')[0].split(':')[0];
    const hit = ERRORS[code] || ERRORS[raw];
    if (hit) return fail(hit[0], hit[1]);
    if (code === 'WEAK_PASSWORD : Password should be at least 6 characters') return fail('weak-pw', ERRORS.WEAK_PASSWORD[1]);
    return fail('unknown', 'حصلت مشكلة من السيرفر (' + raw + ') — جرّب تاني.');
  }

  async function call(url, body) {
    let res;
    try {
      res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    } catch (e) { throw fail('network', ERRORS.NETWORK_REQUEST_FAILED[1]); }
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw mapError(json);
    return json;
  }

  function sessionFrom(json, fallbackEmail) {
    return {
      idToken: json.idToken,
      refreshToken: json.refreshToken,
      uid: json.localId || json.user_id,
      email: json.email || fallbackEmail || '',
      name: (json.displayName || ''),
      expiresAt: Date.now() + (parseInt(json.expiresIn || '3600', 10) * 1000)
    };
  }

  /* تجديد التوكن: بيتنادى لوحده قبل أي عملية محتاجة توكن */
  async function refresh(s) {
    const json = await call(TOKEN_BASE + 'token?key=' + enc(CFG.apiKey), { grant_type: 'refresh_token', refresh_token: s.refreshToken });
    const next = {
      idToken: json.id_token,
      refreshToken: json.refresh_token,
      uid: json.user_id,
      email: s.email,
      name: s.name,
      expiresAt: Date.now() + (parseInt(json.expires_in || '3600', 10) * 1000)
    };
    writeSession(next);
    return next;
  }
  async function freshToken() {
    let s = readSession();
    if (!s || !s.refreshToken) throw fail('no-session', 'محتاج تسجيل دخول الأول.');
    if (Date.now() > s.expiresAt - 60000) s = await refresh(s);
    return s;
  }

  function pub(s) {
    const p = readProfile();
    return { uid: s.uid, name: p.name || s.name || '', email: s.email || '', lang: p.lang || 'en', level: p.level || 'A1', createdAt: p.createdAt || null, guest: false, plan: p.plan || 'free', entitlements: p.entitlements || { paid: false } };
  }

  const Account = {
    provider: 'firebase',
    config: CFG,

    async ready() {
      const s = readSession();
      if (!s || !s.refreshToken) return false;
      try { await freshToken(); return true; } catch (e) { if (e.code === 'bad-pw' || e.code === 'no-session') writeSession(null); return false; }
    },

    current() {
      const s = readSession();
      if (!s || !s.refreshToken) return null;
      return pub(s);
    },

    async signUp(o) {
      o = o || {};
      const name = String(o.name || '').trim();
      const email = String(o.email || '').trim().toLowerCase();
      const pw = String(o.password || '');
      if (name.length < 2) throw fail('bad-name', 'اكتب اسمك (حرفين على الأقل)');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw fail('bad-email', ERRORS.INVALID_EMAIL[1]);
      if (pw.length < 6) throw fail('weak-pw', ERRORS.WEAK_PASSWORD[1]);
      const json = await call(ID_BASE + 'accounts:signUp?key=' + enc(CFG.apiKey), { email, password: pw, returnSecureToken: true });
      const s = sessionFrom(json, email);
      s.name = name;
      writeSession(s);
      writeProfile({ name, lang: o.lang || 'en', level: o.level || 'A1', plan: 'free', entitlements: { paid: false }, createdAt: new Date().toISOString() });
      try {
        await call(ID_BASE + 'accounts:update?key=' + enc(CFG.apiKey), { idToken: s.idToken, displayName: name, returnSecureToken: false });
      } catch (e) { /* الاسم محفوظ محلياً برضه */ }
      return pub(s);
    },

    async signIn(o) {
      o = o || {};
      const email = String(o.email || '').trim().toLowerCase();
      const pw = String(o.password || '');
      if (!email || !pw) throw fail('bad-email', 'اكتب الإيميل والباسورد.');
      const json = await call(ID_BASE + 'accounts:signInWithPassword?key=' + enc(CFG.apiKey), { email, password: pw, returnSecureToken: true });
      const s = sessionFrom(json, email);
      writeSession(s);
      const p = readProfile();
      if (!p.name && s.name) writeProfile(Object.assign({}, p, { name: s.name }));
      return pub(s);
    },

    async signOut() {
      /* الخروج محلي بالكامل: بنرمي التوكن. مفيش endpoint للخروج في REST،
         وأي نداء هيرجع 404 ويسيب أثر فاشل في الشبكة من غير فايدة. */
      writeSession(null);
      return true;
    },

    async updateProfile(patch) {
      const s = await freshToken();
      const p = readProfile();
      const next = Object.assign({}, p, patch || {});
      if (patch && patch.name != null) {
        const n = String(patch.name).trim();
        if (n.length < 2) throw fail('bad-name', 'اكتب اسمك (حرفين على الأقل)');
        next.name = n;
        await call(ID_BASE + 'accounts:update?key=' + enc(CFG.apiKey), { idToken: s.idToken, displayName: n, returnSecureToken: false });
      }
      writeProfile(next);
      return pub(s);
    },

    async changePassword(oldPw, newPw) {
      const s = await freshToken();
      if (String(newPw || '').length < 6) throw fail('weak-pw', ERRORS.WEAK_PASSWORD[1]);
      /* Firebase محتاج التوكن الحالي؛ التحقق من الباسورد القديم بيتم بتسجيل دخول صريح */
      await this.signIn({ email: s.email, password: String(oldPw || '') });
      const cur = await freshToken();
      await call(ID_BASE + 'accounts:update?key=' + enc(CFG.apiKey), { idToken: cur.idToken, password: String(newPw), returnSecureToken: true });
      return true;
    },

    async resetPassword(email) {
      const e = String(email || '').trim().toLowerCase();
      if (!e) throw fail('bad-email', 'اكتب الإيميل الأول.');
      await call(ID_BASE + 'accounts:sendOobCode?key=' + enc(CFG.apiKey), { requestType: 'PASSWORD_RESET', email: e });
      return true;
    },

    async deleteAccount() {
      const s = await freshToken();
      await call(ID_BASE + 'accounts:delete?key=' + enc(CFG.apiKey), { idToken: s.idToken });
      writeSession(null);
      writeProfile({});
      if (Account.onDeleted) { try { Account.onDeleted(s.uid); } catch (e) {} }
      return true;
    },

    /* التوكن الطازج للطلبات المحتاجة تصريح (Firestore في sync.js) */
    async idToken() {
      const s = await freshToken();
      return s.idToken;
    },

    hasAccount() { return !!readSession(); },
    accountsCount() { return readSession() ? 1 : 0; },
    onDeleted: null
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = Account;
  else root.AccountFirebase = Account;
})(typeof window !== 'undefined' ? window : globalThis);
