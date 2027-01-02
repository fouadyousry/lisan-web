/* لِسان — طبقة الحساب (Account layer)
   ------------------------------------------------------------------
   كل حاجة ليها علاقة بالمستخدم والجلسة محصورة هنا وخلاص.
   التطبيق كله بيتكلم مع 5 دوال بس:
     Account.current()  ·  Account.signUp()  ·  Account.signIn()
     Account.signOut()  ·  Account.updateProfile()  ·  Account.startGuest()
   وكلها async (بترجّع Promise) عشان لما نربط Firebase نغيّر الملف ده لوحده
   ونفس الاستخدام يفضل زي ما هو من غير أي تعديل في باقي التطبيق.
   (النسخة الحالية: تخزين محلي على الجهاز — مفيش سيرفر، مفيش فلوس.)
   ملاحظة أمنية: الباسورد بيتخزن كـ hash مملّح ومكرر (PBKDF2 يدوي) على الجهاز،
   ومش بيتبعت لأي مكان. ده حماية من نظرة سريعة، مش حماية من جهاز مسروق —
   الحماية الحقيقية بتيجي مع Firebase Auth.
   ------------------------------------------------------------------ */
const LocalAccount = (function () {
  const STORE = 'lisan_auth_v1';
  const PROVIDER = 'local'; // 'local' دلوقتي · 'firebase' لما نربط
  const ITER = 4000;

  /* ---------- sha256 (JS خالص: بيشتغل أوفلاين وجوه WebView من غير secure context) ---------- */
  const sha256 = (function () {
    const K = [], H0 = [];
    (function () {
      const comp = {}; let n = 0, c = 2;
      while (n < 64) {
        if (!comp[c]) {
          for (let i = c * c; i < 4000; i += c) comp[i] = 1;
          if (n < 8) H0[n] = (Math.pow(c, 0.5) * 4294967296) | 0;
          K[n++] = (Math.pow(c, 1 / 3) * 4294967296) | 0;
        }
        c++;
      }
    })();
    const rr = (v, a) => (v >>> a) | (v << (32 - a));
    return function (bytes) {
      const H = H0.slice();
      const len = bytes.length;
      const withPad = ((len + 9 + 63) >> 6) << 6;
      const buf = new Uint8Array(withPad);
      buf.set(bytes);
      buf[len] = 0x80;
      const bits = len * 8;
      const dv = new DataView(buf.buffer);
      dv.setUint32(withPad - 4, bits >>> 0, false);
      dv.setUint32(withPad - 8, Math.floor(bits / 4294967296), false);
      const w = new Int32Array(64);
      for (let off = 0; off < withPad; off += 64) {
        for (let i = 0; i < 16; i++) w[i] = dv.getInt32(off + i * 4, false);
        for (let i = 16; i < 64; i++) {
          const a = w[i - 15], b = w[i - 2];
          const s0 = rr(a, 7) ^ rr(a, 18) ^ (a >>> 3);
          const s1 = rr(b, 17) ^ rr(b, 19) ^ (b >>> 10);
          w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
        }
        let a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
        for (let i = 0; i < 64; i++) {
          const S1 = rr(e, 6) ^ rr(e, 11) ^ rr(e, 25);
          const ch = (e & f) ^ (~e & g);
          const t1 = (h + S1 + ch + K[i] + w[i]) | 0;
          const S0 = rr(a, 2) ^ rr(a, 13) ^ rr(a, 22);
          const mj = (a & b) ^ (a & c) ^ (b & c);
          const t2 = (S0 + mj) | 0;
          h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
        }
        H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
        H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
      }
      let out = '';
      for (let i = 0; i < 8; i++) out += ('00000000' + (H[i] >>> 0).toString(16)).slice(-8);
      return out;
    };
  })();

  const enc = new TextEncoder();
  function randHex(n) {
    const b = new Uint8Array(n);
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(b);
    else for (let i = 0; i < n; i++) b[i] = Math.floor(Math.random() * 256);
    let s = '';
    for (let i = 0; i < b.length; i++) s += ('0' + b[i].toString(16)).slice(-2);
    return s;
  }
  function hashPw(pw, salt) {
    let h = sha256(enc.encode(salt + '|' + pw));
    for (let i = 0; i < ITER; i++) h = sha256(enc.encode(h + pw + salt));
    return h;
  }

  /* ---------- storage ---------- */
  function read() {
    try {
      const d = JSON.parse(localStorage.getItem(STORE) || '{}');
      if (!d.users) d.users = {};
      return d;
    } catch (e) { return { users: {} }; }
  }
  function write(d) { try { localStorage.setItem(STORE, JSON.stringify(d)); } catch (e) {} }

  let D = read();
  let SESSION = D.session || null;

  function pub(u) {
    return { uid: u.uid, name: u.name, email: u.email, lang: u.lang || 'en', level: u.level || 'A1', createdAt: u.createdAt, guest: false, plan: u.plan || 'free', entitlements: u.entitlements || { paid: false } };
  }
  function normEmail(e) { return String(e || '').trim().toLowerCase(); }
  function fail(code, msg) { const e = new Error(msg); e.code = code; return e; }

  function current() {
    if (!SESSION) return null;
    if (SESSION === 'guest') return { uid: 'guest', name: 'ضيف', email: '', lang: 'en', level: 'A1', createdAt: D.guestSince || null, guest: true, plan: 'free', entitlements: { paid: false } };
    const u = D.users[SESSION];
    return u ? pub(u) : null;
  }

  async function ready() { return true; }

  async function signUp(o) {
    o = o || {};
    const name = String(o.name || '').trim();
    const email = normEmail(o.email);
    const pw = String(o.password || '');
    if (name.length < 2) throw fail('bad-name', 'اكتب اسمك (حرفين على الأقل)');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw fail('bad-email', 'الإيميل مش مظبوط — اكتبه كده: name@example.com');
    if (pw.length < 6) throw fail('weak-pw', 'الباسورد لازم 6 حروف أو أرقام على الأقل');
    for (const k in D.users) if (D.users[k].email === email) throw fail('email-exists', 'الإيميل ده متسجل قبل كده — سجّل دخول بدل ما تعمل حساب جديد.');
    const salt = randHex(16);
    const uid = 'u_' + Date.now().toString(36) + randHex(3);
    const u = { uid, name, email, salt, hash: hashPw(pw, salt), lang: o.lang || 'en', level: o.level || 'A1', plan: 'free', entitlements: { paid: false }, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
    D.users[uid] = u; SESSION = uid; D.session = uid; write(D);
    return pub(u);
  }

  async function signIn(o) {
    o = o || {};
    const email = normEmail(o.email);
    const pw = String(o.password || '');
    let found = null;
    for (const k in D.users) if (D.users[k].email === email) found = D.users[k];
    if (!found) throw fail('no-user', 'مفيش حساب بالإيميل ده على الجهاز — اعمل حساب جديد.');
    if (hashPw(pw, found.salt) !== found.hash) throw fail('bad-pw', 'الباسورد غلط — جرّب تاني.');
    found.lastLoginAt = new Date().toISOString();
    SESSION = found.uid; D.session = found.uid; write(D);
    return pub(found);
  }

  async function startGuest() {
    SESSION = 'guest'; D.session = 'guest'; D.guestSince = D.guestSince || new Date().toISOString(); write(D);
    return current();
  }

  async function signOut() { SESSION = null; D.session = null; write(D); return true; }

  async function updateProfile(patch) {
    const me = current();
    if (!me || me.guest) throw fail('no-account', 'محتاج حساب الأول');
    const u = D.users[me.uid];
    if (!u) throw fail('no-account', 'الحساب مش موجود');
    if (patch.name != null) {
      const n = String(patch.name).trim();
      if (n.length < 2) throw fail('bad-name', 'اكتب اسمك (حرفين على الأقل)');
      u.name = n;
    }
    if (patch.lang != null) u.lang = patch.lang;
    if (patch.level != null) u.level = patch.level;
    u.updatedAt = new Date().toISOString();
    write(D);
    return pub(u);
  }

  async function changePassword(oldPw, newPw) {
    const me = current();
    if (!me || me.guest) throw fail('no-account', 'محتاج حساب الأول');
    const u = D.users[me.uid];
    if (hashPw(String(oldPw || ''), u.salt) !== u.hash) throw fail('bad-pw', 'الباسورد الحالي غلط');
    if (String(newPw || '').length < 6) throw fail('weak-pw', 'الباسورد الجديد لازم 6 حروف على الأقل');
    u.salt = randHex(16); u.hash = hashPw(String(newPw), u.salt); write(D);
    return true;
  }

  async function deleteAccount() {
    const me = current();
    if (!me || me.guest) throw fail('no-account', 'مفيش حساب تحذفه');
    delete D.users[me.uid];
    SESSION = null; D.session = null; write(D);
    /* أي حد بيمسك بيانات المستخدم لازم يعرف إنه اتحذف — من جوه الطبقة دي
       عشان الحذف يتمسح حتى لو النداء جه من مكان تاني. */
    try { if (API.onDeleted) API.onDeleted(me.uid); } catch (e) {}
    return true;
  }

  function hasAccount() { return Object.keys(D.users).length > 0; }
  function accountsCount() { return Object.keys(D.users).length; }

  const API = {
    provider: PROVIDER,
    ready, current, signUp, signIn, signOut, startGuest,
    updateProfile, changePassword, deleteAccount, hasAccount, accountsCount,
    onDeleted: null,
    _sha256: sha256
  };
  return API;
})();

/* الطبقة المحلية بتتاح للمزوّد (account-provider.js) عشان يقدر يستخدمها */
window.LocalAccount = LocalAccount;
