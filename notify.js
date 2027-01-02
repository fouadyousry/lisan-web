/* لِسان — طبقة الإشعارات (Notifications)
   ------------------------------------------------------------------
   محلية دلوقتي (من غير سيرفر ولا فلوس):
     · تذكير يومي في الوقت اللي المستخدم يختاره
     · تنبيه قبل ما الستريك يقع (٩ مساءً، وبيتبعت بس لو مخلصش النهاردة)
   جوه تطبيق الأندرويد بيتكلم مع جسر Java اسمه AndroidNotify.
   في المتصفح بيستخدم Web Notifications (أو مفيش، وبيقفل بهدوء).

   لما نربط Firebase Cloud Messaging (إشعارات من السيرفر: رسائل، عروض، تحديثات):
     1) Notify.provider = 'fcm'
     2) registerToken(cb) يبعت توكن الجهاز للسيرفر
     3) onMessage(cb) يوصّل الرسايل الواردة
   باقي التطبيق بيستخدم set/state/test زي ما هو — مفيش إعادة بناء.
   ------------------------------------------------------------------ */
const Notify = (function () {
  const LS = 'lisan_notify_v1';
  const DEF = { on: false, hour: 19, minute: 0 };

  function bridge() {
    return (typeof window !== 'undefined' && window.AndroidNotify) ? window.AndroidNotify : null;
  }
  function cfg() {
    try { return Object.assign({}, DEF, JSON.parse(localStorage.getItem(LS) || '{}')); }
    catch (e) { return Object.assign({}, DEF); }
  }
  function save(c) { try { localStorage.setItem(LS, JSON.stringify(c)); } catch (e) {} }

  function supported() { return !!bridge() || (typeof window !== 'undefined' && 'Notification' in window); }
  function inApp() { return !!bridge(); }

  function granted() {
    const b = bridge();
    if (b) { try { return !!b.granted(); } catch (e) { return false; } }
    if (typeof window !== 'undefined' && 'Notification' in window) return Notification.permission === 'granted';
    return false;
  }

  function request() {
    const b = bridge();
    if (b) { try { b.request(); } catch (e) {} return; }
    if (typeof window !== 'undefined' && 'Notification' in window) {
      try { Notification.requestPermission(); } catch (e) {}
    }
  }

  /* تشغيل/إطفاء التذكير اليومي + تحديد الوقت */
  function set(on, hour, minute) {
    const c = cfg();
    c.on = !!on;
    if (hour != null) c.hour = Math.max(0, Math.min(23, hour | 0));
    if (minute != null) c.minute = Math.max(0, Math.min(59, minute | 0));
    save(c);
    const b = bridge();
    if (b) {
      try { c.on ? b.schedule(c.hour, c.minute) : b.cancel(); } catch (e) {}
    }
    return c;
  }

  /* حالة التقدم للجافا: عشان تنبيه الستريك يعرف إذا خلّص النهاردة */
  function state(s) {
    const b = bridge();
    if (!b || !s) return;
    try { b.state(s.today || '', s.streak || 0, !!s.practiced); } catch (e) {}
  }

  function test() {
    const b = bridge();
    if (b) { try { b.test(); return true; } catch (e) {} }
    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      try { new Notification('إشعار تجريبي 🔔', { body: 'كده التذكير شغال — هنبعتلك كل يوم في الوقت اللي تختاره.' }); return true; } catch (e) {}
    }
    return false;
  }

  /* ------- مكان FCM (لسه مش مربوط) ------- */
  function registerToken(cb) { /* TODO(firebase): const t = await getToken(messaging); POST /device {token} */ }
  function onMessage(cb) { /* TODO(firebase): onMessage(messaging, cb) */ }

  function label() {
    const c = cfg();
    if (!c.on) return 'مقفول';
    const h = String(c.hour).padStart(2, '0'), m = String(c.minute).padStart(2, '0');
    return 'كل يوم ' + h + ':' + m;
  }

  return { provider: 'local', supported, inApp, granted, request, set, state, test, cfg, label, registerToken, onMessage };
})();
