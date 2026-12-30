const VERSION = 'byeoldal-v1.24';
const FONT_CACHE = 'byeoldal-fonts';
const SHELL = ["./","./index.html","./manifest.webmanifest","./icons/apple-touch-icon.png","./icons/icon-192.png","./icons/icon-512.png","./icons/icon-maskable-512.png","./icons/share.jpg"];

self.addEventListener('install', (e) => {
  // 그림 한 장이 빠져 있어도 게임은 켜지게, 그림은 하나씩 담아요
  const art = SHELL.filter((f) => f.startsWith('./assets/')), core = SHELL.filter((f) => !f.startsWith('./assets/'));
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(core).then(() => Promise.all(art.map((f) => c.add(f).catch(() => null))))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    // 같은 주소(도메인)에 있는 다른 페이지의 캐시는 건드리지 않게 'byeoldal-'로 시작하는 것만 지워요
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('byeoldal-') && k !== VERSION && k !== FONT_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // 글꼴: 한 번 받으면 기기에 두고 써요
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.open(FONT_CACHE).then((c) => c.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok || res.type === 'opaque') c.put(req, res.clone());
      return res;
    }))));
    return;
  }
  if (url.origin !== self.location.origin) return;
  // 게임 파일: 기기에 담아 둔 것으로 바로 켜고, 인터넷이 되면 뒤에서 새것으로 바꿔 둬요
  e.respondWith(caches.open(VERSION).then((c) => c.match(req, { ignoreSearch: true }).then((hit) => {
    const net = fetch(req).then((res) => {
      if (res.ok) c.put(req, res.clone());
      return res;
    }).catch(() => hit || (req.mode === 'navigate' ? c.match('./index.html') : undefined));
    return hit || net;
  })));
});
