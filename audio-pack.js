/* لِسان — حزم الصوت (audio packs)
   ------------------------------------------------------------------
   الفكرة: الدروس الأساسية صوتها بشري (Chirp 3 HD) وبيتحمّل مرة واحدة
   على الجهاز. بعد كده التطبيق بيشتغل من غير نت، والصوت بيطلع فوري.

   إحنا مش بنحط الصوت جوّه الـAPK: الحزمة الكاملة تقريبًا ٣٠ ميجا،
   والـAPK بيتحمّل من لينك على واتساب. فالحزمة بتتحمّل بعدين، وقت ما
   المستخدم يقول "نزّل الصوت"، وبتتخزن في الكاش بتاع المتصفح.

   لو الحزمة مش موجودة، أو الملف مش موجود، كل حاجة بترجع للتوليد
   الآلي (TTS) اللي في voice.js — يعني التطبيق ما بيقفش أبدًا.
   ------------------------------------------------------------------ */
const PACK = {
  name: 'lisan-audio-v1',
  version: null,
  ready: false,
  count: 0
};

async function packSupported() {
  return typeof caches !== 'undefined' && !!navigator.onLine;
}

async function packOpen() {
  if (typeof caches === 'undefined') return null;
  return caches.open(PACK.name);
}

/* بيسأل السيرفر عن الحزمة المتاحة: {version, base, clips:[{id, file, bytes}]} */
async function packManifest(baseUrl) {
  const r = await fetch(baseUrl.replace(/\/$/, '') + '/manifest.json', { cache: 'no-store' });
  if (!r.ok) throw new Error('manifest ' + r.status);
  const m = await r.json();
  if (!m || !Array.isArray(m.clips)) throw new Error('manifest شكلها غلط');
  return m;
}

/* بينزّل الحزمة كلها في الكاش. onProgress(done, total) للعرض في الواجهة. */
async function packDownload(baseUrl, onProgress) {
  const m = await packManifest(baseUrl);
  const cache = await packOpen();
  if (!cache) throw new Error('الكاش مش متاح على الجهاز ده');
  const base = baseUrl.replace(/\/$/, '');
  let done = 0;
  for (const c of m.clips) {
    const url = base + '/' + c.file;
    const hit = await cache.match(url);
    if (!hit) {
      const res = await fetch(url);
      if (!res.ok) throw new Error('فشل تحميل ' + c.file);
      await cache.put(url, res.clone());
    }
    done++;
    if (typeof onProgress === 'function') onProgress(done, m.clips.length);
  }
  PACK.version = m.version;
  PACK.count = m.clips.length;
  PACK.ready = true;
  try { localStorage.setItem('lisan_pack_meta_v1', JSON.stringify({ version: m.version, count: m.clips.length, base })); } catch (e) {}
  return { version: m.version, count: m.clips.length };
}

/* بيرجّع رابط الملف من الكاش لو موجود، وإلا null (واللي بينده يقرر) */
async function packClipUrl(id) {
  const cache = await packOpen();
  if (!cache) return null;
  let base = '';
  try { base = (JSON.parse(localStorage.getItem('lisan_pack_meta_v1') || '{}').base) || ''; } catch (e) {}
  if (!base) return null;
  const hit = await cache.match(base + '/' + id + '.mp3');
  if (!hit) return null;
  const blob = await hit.blob();
  return URL.createObjectURL(blob);
}

/* بيلعب من الحزمة لو موجودة، وإلا بيرجع false عشان الكود يكمل بالتوليد الآلي */
async function packPlay(id) {
  if (!id) return false;
  try {
    // الصوت المدمج: الملف جوه التطبيق نفسه، مفيش شبكة ومفيش تنزيل
    let url = null;
    if (window.__PACKBUNDLED__) url = 'audio/' + encodeURIComponent(id) + '.mp3';
    else url = await packClipUrl(id);
    if (!url) return false;
    return await new Promise(resolve => {
      const a = new Audio(url);
      let settled = false;
      const fin = ok => { if (!settled) { settled = true; resolve(ok); } };
      a.addEventListener('playing', () => fin(true));
      a.addEventListener('error', () => fin(false));
      setTimeout(() => fin(true), 1500); // مفيش خطأ يعني بيتشغل، ما نكررش الصوت الآلي
      a.play().catch(() => fin(false));
    });
  } catch (e) {
    return false;
  }
}

async function packStatus() {
  try {
    const meta = JSON.parse(localStorage.getItem('lisan_pack_meta_v1') || '{}');
    const cache = await packOpen();
    let have = 0;
    if (cache) {
      const keys = await cache.keys();
      have = keys.length;
    }
    return { installed: have > 0, version: meta.version || null, count: meta.count || 0, cached: have };
  } catch (e) {
    return { installed: false, version: null, count: 0, cached: 0 };
  }
}

async function packRemove() {
  if (typeof caches !== 'undefined') { try { await caches.delete(PACK.name); } catch (e) {} }
  try { localStorage.removeItem('lisan_pack_meta_v1'); } catch (e) {}
  PACK.ready = false; PACK.version = null; PACK.count = 0;
}

window.Pack = { download: packDownload, play: packPlay, status: packStatus, remove: packRemove, supported: packSupported };
