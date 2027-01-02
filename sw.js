/* لِسان — service worker: بيخلي التطبيق يفتح من غير نت بعد أول زيارة */
const CACHE = 'lisan-v3';
const SHELL = [
  './', 'index.html', 'styles.css', 'emoji.css', 'brand.js', 'ver.js', 'app.js',
  'account.js', 'account-firebase.js', 'account-provider.js', 'progress-merge.js',
  'sync.js', 'notify.js', 'voice.js', 'ai.js', 'convo.js', 'audio-pack.js',
  'content-inline.js', 'videos-inline.js', 'stories-inline.js', 'scenarios-inline.js',
  'pack-inline.js', 'manifest.json', 'icon.svg'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  e.respondWith(
    caches.match(req).then(hit => hit || fetch(req).then(res => {
      const copy = res.clone();
      caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
      return res;
    }).catch(() => caches.match('index.html')))
  );
});
