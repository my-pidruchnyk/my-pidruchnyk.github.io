/* 📲 Service worker «Мого підручника» — завдяки йому сайт встановлюється як застосунок і працює без інтернету.
   Що він робить (лише з файлами нашого сайту; сторонні — шрифти, лічильник — не чіпає):
   • сторінка сайту (index.html): спершу з мережі, без мережі — збережена копія; якщо й її немає — сторінка «Немає з'єднання»;
   • скрипти/стилі/іконки з ?v=…: беремо з кешу (нова версія = нова адреса, тож старе не «залипає»);
   • books.json, тези, тексти, переклади: одразу зі збереженого, а свіжу копію з GitHub беремо у фоні
     не частіше ніж раз на DATA_TTL (6 год) — так 30–100 учнів не смикають GitHub щоразу, а оновлення все одно доходять;
   • картинки сторінок підручників: з кешу, а нові — з мережі й зберігаємо (до PAGES_MAX останніх),
     тож уже відкриті сторінки читаються й без інтернету; цілий підручник, збережений кнопкою
     «Зберегти в телефоні» (assets/offline.js), лежить окремо в p8-book-<slug> і не підрізається.
   Голос (assets/voice) і розпізнавання (assets/vendor/tesseract) мають свої кеші — тут не дублюємо.
   Нова версія сайту → змінити VERSION, щоб прибрати старий кеш файлів. */
const VERSION = '25.5.1';
const APP = 'p8-app-' + VERSION;      // оболонка: index.html, скрипти, стилі, іконки
const DATA = 'p8-data';               // books.json, theses/text/translation.json
const PAGES = 'p8-pages';             // картинки сторінок
const PAGES_MAX = 400;                // ≈ 60 МБ (сторінка ~145 КБ)
const DATA_TTL = 6 * 3600e3;          // як часто перевіряти тези/тексти на GitHub

const OFFLINE = `<!doctype html><html lang="uk"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#050816">
<title>Немає з'єднання · Мій підручник</title><style>
body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;box-sizing:border-box;
background:radial-gradient(circle at 50% 30%,#14205a,#050816 70%);color:#eaf6ff;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;text-align:center}
.c{max-width:340px}img{width:88px;height:88px;border-radius:22px;margin:0 auto 20px;display:block;box-shadow:0 0 40px #7cf5c355}
h1{font-size:22px;margin:0 0 8px}p{color:#a9b4d6;margin:0 0 24px;line-height:1.5}
button{border:0;border-radius:14px;padding:14px 22px;font-size:16px;font-weight:700;color:#050816;background:#7cf5c3;cursor:pointer}
</style></head><body><div class="c"><img src="/assets/icons/icon-192.png" alt=""><h1>Немає з'єднання</h1>
<p>Схоже, зник інтернет. Перевір мережу — і спробуй ще раз. Сторінки, які ти вже відкривав, читаються й без інтернету.</p>
<button onclick="location.reload()">Спробувати знову</button></div></body></html>`;

self.addEventListener('install', e => {
  // разом зі сторінкою зберігаємо й усі її скрипти та стилі: інакше після оновлення (старий кеш прибрано)
  // сайт без інтернету не відкривався, доки його ще раз не відкриють із мережею
  e.waitUntil((async () => {
    try {
      const c = await caches.open(APP);
      const res = await fetch('/', { cache: 'no-cache' });
      if (!res.ok) throw new Error(res.status);
      const html = await res.clone().text();
      const files = [...new Set([...html.matchAll(/(?:src|href)="(assets\/[^"]+\?v=[^"]+)"/g)].map(m => '/' + m[1]))];
      await Promise.allSettled([c.put('/', res), ...['/assets/icons/icon-192.png', ...files].map(f => c.add(f))]);
    } catch { /* немає мережі чи місця — збережеться під час звичайного відкриття */ }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('p8-app-') && k !== APP) await caches.delete(k);
    // дані з ?v=… (переклад англійської) — кожна версія має свою адресу; старі копії інакше копичились би в телефоні
    try {
      const data = await caches.open(DATA);
      for (const r of await data.keys()) { const v = new URL(r.url).searchParams.get('v'); if (v && v !== VERSION) await data.delete(r); }
    } catch { /* кеш недоступний — не страшно */ }
    await self.clients.claim();
  })());
});

async function networkFirst(req, cacheName, key = req) {
  const cache = await caches.open(cacheName);
  try {
    const res = await fetch(req);
    if (res.ok) cache.put(key, res.clone());
    return res;
  } catch (err) {
    const hit = await cache.match(key, { ignoreSearch: cacheName === DATA });
    if (hit) return hit;
    throw err;
  }
}

// дані (json): відповідь — одразу з кешу; якщо копія старша за DATA_TTL — тихо оновлюємо її з мережі.
// Немає в кеші — з мережі (і зберігаємо). Час збереження — у заголовку x-sw-time.
async function staleWhileRevalidate(e, req) {
  const cache = await caches.open(DATA);
  const hit = await cache.match(req);   // з ?v=… — нова версія сайту = нова адреса = свіжі дані одразу
  const refresh = async () => {
    const res = await fetch(req);
    if (res.ok) {
      const h = new Headers(res.headers); h.set('x-sw-time', String(Date.now()));
      await cache.put(req, new Response(await res.clone().blob(), { status: res.status, statusText: res.statusText, headers: h }));
    }
    return res;
  };
  if (!hit) return refresh();
  if (Date.now() - (+hit.headers.get('x-sw-time') || 0) > DATA_TTL) e.waitUntil(refresh().catch(() => {}));
  return hit;
}

// без інтернету сторінки, якої ще не відкривали, немає — замість «зламаної» картинки показуємо пояснення (не зберігаємо)
const NO_PAGE = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1600" viewBox="0 0 1200 1600"><rect width="1200" height="1600" fill="#0d1230"/>
<rect x="40" y="40" width="1120" height="1520" rx="36" fill="none" stroke="#2a3a7a" stroke-width="6" stroke-dasharray="24 18"/>
<text x="600" y="640" font-size="200" text-anchor="middle">📡</text>
<g font-family="system-ui,-apple-system,Segoe UI,Roboto,sans-serif" text-anchor="middle" fill="#eaf6ff">
<text x="600" y="840" font-size="64" font-weight="700">Немає інтернету</text>
<text x="600" y="940" font-size="44" fill="#9fb3d9">Цю сторінку ще не відкривали з інтернетом,</text>
<text x="600" y="1000" font-size="44" fill="#9fb3d9">тож вона не збережена в телефоні.</text>
<text x="600" y="1110" font-size="44" fill="#7cf5c3">Конспект працює, якщо цей підручник</text>
<text x="600" y="1170" font-size="44" fill="#7cf5c3">уже відкривали з інтернетом</text></g></svg>`;

async function cacheFirst(req, cacheName, trim) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) {
    await cache.put(req, res.clone());
    if (trim) trimPages(cache);
  }
  return res;
}

let trimming = false;
async function trimPages(cache) {   // лишаємо PAGES_MAX найсвіжіших (ключі йдуть у порядку додавання)
  if (trimming) return;
  trimming = true;
  try {
    const keys = await cache.keys();
    for (let i = 0; i < keys.length - PAGES_MAX; i++) await cache.delete(keys[i]);
  } finally { trimming = false; }
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || req.headers.has('range')) return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (url.searchParams.has('offline')) return;   // «Зберегти підручник» (offline.js) качає сам у свій кеш
  const p = url.pathname;

  if (req.mode === 'navigate') {
    // no-cache: браузер усе одно звіряється з GitHub (коротка відповідь «не змінилось», якщо нового немає),
    // інакше після оновлення сайту до 10 хв показувалась стара сторінка зі старими стилями
    e.respondWith(networkFirst(new Request(url.href, { cache: 'no-cache', credentials: 'same-origin' }), APP, '/').catch(async () =>
      (await caches.match('/')) || new Response(OFFLINE, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } })));
    return;
  }
  if (p.startsWith('/assets/voice/') || p.startsWith('/assets/vendor/tesseract/') || p.startsWith('/bot/') || p.startsWith('/api/')) return;
  if (/^\/books(-\d+)?\/[^/]+\/pages\/[^/]+\.(webp|jpe?g|png)$/.test(p)) {
    // спершу — збережений цілий підручник (p8-book-<slug>, offline.js), далі — звичайний кеш сторінок
    e.respondWith((async () => {
      // caches.match з cacheName не створює порожнього кешу для підручника, якого не зберігали
      return (await caches.match(req, { cacheName: 'p8-book-' + p.split('/')[2], ignoreSearch: true })) || cacheFirst(req, PAGES, true);
    })().catch(() => new Response(NO_PAGE, { headers: { 'Content-Type': 'image/svg+xml; charset=utf-8', 'Cache-Control': 'no-store' } })));
    return;
  }
  // обкладинки каталогу не змінюються (id залежить від книжки); окремий кеш, щоб не витісняли сторінки підручників
  if (p.startsWith('/catalog/covers/')) { e.respondWith(cacheFirst(req, 'p8-covers')); return; }
  if (p.endsWith('.json') && !p.startsWith('/.well-known/')) { e.respondWith(staleWhileRevalidate(e, req)); return; }
  if (url.search.includes('v=') || p.startsWith('/assets/icons/')) { e.respondWith(cacheFirst(req, APP)); return; }
});
