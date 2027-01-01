const VERSION = 'byeoldal-v1.27';
const FONT_CACHE = 'byeoldal-fonts';
// 그림은 따로 담아요: 판이 바뀌어도 바뀐 그림만 새로 받아요 (tools/build-play.js 가 { 파일: 내용 표시 } 로 채워요)
const ART_CACHE = 'byeoldal-art';
const ART = {};
const SHELL = ["./","./index.html","./manifest.webmanifest","./icons/apple-touch-icon.png","./icons/icon-192.png","./icons/icon-512.png","./icons/icon-maskable-512.png","./icons/share.jpg"];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

const artKey = (f) => new URL(f, self.registration.scope).href + '?h=' + ART[f];
const artOf = (url) => './' + decodeURI(url.href.split('?')[0].slice(self.registration.scope.length));
// 그림 한 장: 담아 둔 것이 있으면 그것을, 없으면 받아서 담아요
async function art(f) {
  const c = await caches.open(ART_CACHE), key = artKey(f), hit = await c.match(key);
  if (hit) return hit;
  const res = await fetch(key);
  if (res.ok) await c.put(key, res.clone());
  return res;
}
// 게임이 켜진 뒤 남은 그림을 조용히 받아 둬요 (인터넷 없이도 그림이 나오게). 이제 안 쓰는 그림은 지워요
let filling = null;
async function fill() {
  const c = await caches.open(ART_CACHE), keep = new Set(Object.keys(ART).map(artKey));
  await Promise.all((await c.keys()).filter((r) => !keep.has(r.url)).map((r) => c.delete(r)));
  const todo = Object.keys(ART);
  await Promise.all([0, 1, 2, 3].map(async () => { while (todo.length) await art(todo.shift()).catch(() => null); }));
}
self.addEventListener('message', (e) => {
  if (e.data !== 'art') return;
  filling = filling || fill().finally(() => { filling = null; });
  e.waitUntil(filling);
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    // 같은 주소(도메인)에 있는 다른 페이지의 캐시는 건드리지 않게 'byeoldal-'로 시작하는 것만 지워요
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('byeoldal-') && ![VERSION, FONT_CACHE, ART_CACHE].includes(k)).map((k) => caches.delete(k))))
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
  if (ART[artOf(url)]) { e.respondWith(art(artOf(url)).catch(() => Response.error())); return; }
  // 게임 파일: 기기에 담아 둔 것으로 바로 켜고, 인터넷이 되면 뒤에서 새것으로 바꿔 둬요
  e.respondWith(caches.open(VERSION).then((c) => c.match(req, { ignoreSearch: true }).then((hit) => {
    const net = fetch(req).then((res) => {
      if (res.ok) c.put(req, res.clone());
      return res;
    }).catch(() => hit || (req.mode === 'navigate' ? c.match('./index.html') : undefined));
    return hit || net;
  })));
});
