// 오프라인 실행: 첫 접속 때 파일을 저장해 두고, 인터넷이 없으면 저장본을 쓴다.
// 게임 파일을 바꿔 다시 올릴 때는 VERSION을 올린다.
const VERSION = 'lastzone-3d-v4';
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'src/style.css', 'vendor/three.min.js', 'src/config.js', 'src/util.js', 'src/audio.js', 'src/input.js', 'src/models.js', 'src/world.js', 'src/fx.js', 'src/combat.js', 'src/vehicles.js', 'src/events.js', 'src/bots.js', 'src/hud.js', 'src/game.js', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // 게임 화면은 새 버전을 먼저 받아 보고, 안 되면 저장본
  if (e.request.mode === 'navigate') { e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(VERSION).then(x => x.put('index.html', c)); return r; }).catch(() => caches.match('index.html'))); return; }
  e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request)));
});
