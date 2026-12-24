/* 📥 «Зберегти підручник у телефоні» — усі сторінки книжки + тези + текст, щоб читати без інтернету.
   Картинки лягають в окремий кеш 'p8-book-<slug>' (його sw.js не підрізає, на відміну від p8-pages),
   тези й текст — звичайним fetch, sw.js кладе їх у p8-data.
   Качаємо з ?offline=1 — sw.js такі запити пропускає повз себе, щоб не дублювати в p8-pages.
   По 4 сторінки одночасно; можна зупинити й продовжити (вже збережене не качається вдруге).
   Видалити — кнопкою «Прибрати з телефону». */
(() => {
  'use strict';
  const ok = 'caches' in window && 'serviceWorker' in navigator;
  const pageUrl = (slug, n) => `${window.P8.dir(slug)}/pages/${String(n).padStart(4, '0')}.webp`;
  const cname = slug => 'p8-book-' + slug;
  const abs = u => new URL(u, location.href).href;
  let job = null;   // { slug, stop }

  async function savedCount(slug) {
    if (!(await caches.has(cname(slug)))) return 0;
    return (await (await caches.open(cname(slug))).keys()).length;
  }
  const mb = bytes => (bytes / 1048576).toFixed(0);

  function html() { return ok ? `<div class="nb-off" id="nb-off" aria-live="polite" hidden></div>` : ''; }
  // 📥 на лівих полях — під кнопкою «ТЕСТ»; відкриває/ховає блок збереження
  function marginBtn() {
    return ok ? `<button type="button" class="nb-margin-quiz nb-mb" id="btn-off" aria-expanded="false"
        title="Зберегти підручник у телефоні (читати без інтернету)" aria-label="Зберегти підручник у телефоні"><span class="nb-mq-ico" aria-hidden="true">${window.Emblem ? window.Emblem('offline', 26) : '📥'}</span><span class="nb-mq-txt">ОФЛАЙН</span></button>` : '';
  }

  async function paint(book) {
    const el = document.getElementById('nb-off');
    if (!el) return;
    if (job && job.slug === book.slug) return;   // іде збереження — малює сам цикл
    const have = await savedCount(book.slug);
    if (!document.body.contains(el)) return;
    const est = Math.round(book.pages * 0.15);
    if (have >= book.pages) {
      el.innerHTML = `<span class="nb-off-t">✅ Підручник збережено в телефоні — читається без інтернету</span>
        <button type="button" class="nb-off-b ghost" data-off="del">Прибрати з телефону</button>`;
    } else if (have > 0) {
      el.innerHTML = `<span class="nb-off-t">📥 Збережено ${have} з ${book.pages} сторінок</span>
        <button type="button" class="nb-off-b" data-off="save">Докачати</button>
        <button type="button" class="nb-off-b ghost" data-off="del">Прибрати</button>`;
    } else {
      el.innerHTML = `<span class="nb-off-t">📥 Читати без інтернету? Збережи весь підручник (≈ ${est} МБ, ${book.pages} с.)</span>
        <button type="button" class="nb-off-b" data-off="save">Зберегти в телефоні</button>`;
    }
    el.onclick = async e => {
      const a = e.target.closest('[data-off]')?.dataset.off;
      if (a === 'save') start(book);
      else if (a === 'stop') { if (job) job.stop = true; }
      else if (a === 'del' && await P8.ask('Прибрати збережений підручник з телефону? Онлайн він і далі працюватиме.', { ok: 'Прибрати' })) {
        caches.delete(cname(book.slug)).then(() => paint(book));
      }
    };
  }

  async function start(book) {
    if (job) return;
    if (!navigator.onLine) { P8.say('Немає інтернету — збережи підручник, коли з\'явиться мережа.'); return; }
    if (navigator.connection?.saveData && !await P8.ask('Увімкнено «Економію трафіку». Все одно завантажити підручник (≈ ' + Math.round(book.pages * 0.15) + ' МБ)?', { ok: 'Завантажити' })) return;
    if (job) return;   // поки думали — вже почали (друга кнопка)
    try { await navigator.storage?.persist?.(); } catch { /* не критично */ }
    const me = job = { slug: book.slug, stop: false };
    const cache = await caches.open(cname(book.slug));
    const have = new Set((await cache.keys()).map(r => r.url));
    const todo = [];
    for (let n = 1; n <= book.pages; n++) if (!have.has(abs(pageUrl(book.slug, n)))) todo.push(n);
    let done = book.pages - todo.length, fails = 0, bytes = 0;
    const draw = () => {
      const el = document.getElementById('nb-off');
      if (!el) return;
      const pct = Math.round(done / book.pages * 100);
      el.innerHTML = `<span class="nb-off-t">📥 Зберігаю… ${done} з ${book.pages} (${pct}%)${bytes ? ` · ${mb(bytes)} МБ` : ''}</span>
        <span class="nb-off-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><i style="width:${pct}%"></i></span>
        <button type="button" class="nb-off-b ghost" data-off="stop">Зупинити</button>`;
      el.onclick = e => { if (e.target.closest('[data-off="stop"]')) me.stop = true; };
    };
    draw();
    // тези й текст сторінок — sw.js збереже їх у p8-data
    await Promise.allSettled([fetch(`${window.P8.dir(book.slug)}/theses.json`), fetch(`${window.P8.dir(book.slug)}/text.json`)]);
    let i = 0;
    const worker = async () => {
      while (!me.stop && i < todo.length) {
        const n = todo[i++];
        try {
          const res = await fetch(pageUrl(book.slug, n) + '?offline=1');
          if (!res.ok) throw new Error(res.status);
          const blob = await res.blob();
          bytes += blob.size;
          await cache.put(abs(pageUrl(book.slug, n)), new Response(blob, { headers: { 'Content-Type': res.headers.get('Content-Type') || 'image/webp' } }));
          done++;
        } catch (e) {
          fails++;
          if (e?.name === 'QuotaExceededError') { if (!me.stop) P8.say('У телефоні закінчилось місце для збереження.'); me.stop = true; }
          if (fails > 20) me.stop = true;   // зник інтернет — не мучимо телефон
        }
        draw();
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
    job = null;
    if (fails && !me.stop) P8.say(`Не вдалося зберегти сторінок: ${fails} — натисни «Докачати», коли буде стабільний інтернет.`);
    paint(book);
  }

  window.Offline = { html, marginBtn, paint, saved: savedCount };
})();
