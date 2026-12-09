/* 📲 Застосунок: реєструє service worker (/sw.js) і показує картку «Встановити застосунок».
   • Android / Chrome / Edge — кнопка «Встановити» відкриває системне вікно встановлення (подія beforeinstallprompt);
   • iPhone / iPad (Safari) — підказка «Поділитися → На початковий екран» (кнопки там немає, Apple не дозволяє).
   Картка — лише на головній, не показується, якщо сайт уже відкрито як застосунок або її закрили «Не зараз»
   (тоді знову — через 14 днів). */
(() => {
  'use strict';

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
  }

  const KEY = 'p8:install-later';
  const DAYS = 14;
  let deferred = null;

  const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const ios = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const later = () => { try { return Date.now() - (+localStorage.getItem(KEY) || 0) < DAYS * 864e5; } catch { return false; } };
  const onHome = () => !!document.querySelector('.cy-search, #srch-input') && !document.getElementById('img');

  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; update(); });
  window.addEventListener('appinstalled', () => { deferred = null; hide(); });

  function mode() {
    if (standalone()) return null;
    if (deferred) return 'android';
    if (ios()) return 'ios';
    return null;
  }

  function hide() { document.getElementById('pwa-card')?.remove(); }

  function card(m) {
    let el = document.getElementById('pwa-card');
    if (el) return el;
    el = document.createElement('aside');
    el.id = 'pwa-card';
    el.className = 'pwa-card';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', 'Встановити застосунок «Мій підручник»');
    el.innerHTML = `
      <img src="assets/icons/icon-192.png" alt="" width="48" height="48">
      <div class="pwa-txt">
        <b>Встанови застосунок</b>
        <span>${m === 'ios'
          ? 'Натисни «Поділитися» <span class="pwa-share" aria-label="Поділитися">⬆︎</span> унизу Safari, потім — «На початковий екран».'
          : 'Значок на екрані телефона — підручники відкриваються в один дотик, на весь екран, а прочитані сторінки — навіть без інтернету.'}</span>
      </div>
      <div class="pwa-btns">
        ${m === 'android' ? '<button type="button" class="pwa-go">Встановити</button>' : ''}
        <button type="button" class="pwa-later">Не зараз</button>
      </div>`;
    el.querySelector('.pwa-later').addEventListener('click', () => { try { localStorage.setItem(KEY, String(Date.now())); } catch {} hide(); });
    el.querySelector('.pwa-go')?.addEventListener('click', async () => {
      if (!deferred) return;
      deferred.prompt();
      const { outcome } = await deferred.userChoice.catch(() => ({}));
      deferred = null;
      if (outcome === 'accepted') hide(); else { try { localStorage.setItem(KEY, String(Date.now())); } catch {} hide(); }
    });
    document.body.appendChild(el);
    return el;
  }

  function update() {
    const m = mode();
    if (!m || later() || !onHome()) return hide();
    card(m);
  }

  // головна й читалка перемальовуються через innerHTML — перевіряємо після кожного переходу
  window.addEventListener('hashchange', () => setTimeout(update, 50));
  window.addEventListener('load', () => setTimeout(update, 1500));

  window.Pwa = { update, standalone };
})();
