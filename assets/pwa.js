/* 📲 Застосунок: реєструє service worker (/sw.js) і показує картку «Встанови застосунок» — по-різному для кожного пристрою:
   • ПК / ноутбук (Chrome, Edge) — кнопка «Встановити»: системне вікно встановлення (подія beforeinstallprompt);
   • Android з Chrome — дві кнопки: «Встановити» (Chrome сам робить застосунок, без файлів) і «APK» (файл застосунку);
   • Android без Chrome (Mi-браузер, Firefox, телефон без браузера…) — лише «Завантажити APK» (/download/moi-pidruchnyk.apk);
   • iPhone / iPad — підказка «Поділитися → На початковий екран» (APK там не працює, кнопку Apple не дозволяє);
   • уже встановлено (окреме вікно застосунку або наш APK, що показує сайт через WebView) — картки немає.
   Картка — лише на головній. «Не зараз» ховає її на 14 днів. APK збирається окремо: D:\claude\pidruchnyky-apk. */
(() => {
  'use strict';

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
  }

  const KEY = 'p8:install-later';
  const DAYS = 14;
  const APK = 'download/moi-pidruchnyk.apk';
  let deferred = null;

  const UA = navigator.userAgent;
  const android = /android/i.test(UA);
  const inApp = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true
    || (android && /; wv\)/.test(UA));   // «; wv)» — сайт відкрито всередині застосунку (WebView), тобто в нашому APK
  const ios = () => /iphone|ipad|ipod/i.test(UA) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const later = () => { try { return Date.now() - (+localStorage.getItem(KEY) || 0) < DAYS * 864e5; } catch { return false; } };
  const onHome = () => !!document.querySelector('.cy-search, #srch-input') && !document.getElementById('img');
  const snooze = () => { try { localStorage.setItem(KEY, String(Date.now())); } catch {} };

  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; update(); });
  window.addEventListener('appinstalled', () => { deferred = null; hide(); });

  // 'pc' | 'both' | 'apk' | 'ios' | null
  function mode() {
    if (inApp()) return null;
    if (android) return deferred ? 'both' : 'apk';
    if (deferred) return 'pc';
    if (ios()) return 'ios';
    return null;
  }

  const TEXT = {
    pc: 'Окреме вікно «Мій підручник» і значок на робочому столі — відкривається в один клік, прочитані сторінки — навіть без інтернету.',
    both: 'Значок на екрані телефона, підручник на весь екран, прочитані сторінки — навіть без інтернету. «Встановити» — найпростіше; «APK» — файлом, щоб поставити чи переслати.',
    apk: 'Значок на екрані телефона, підручник на весь екран, прочитані сторінки — навіть без інтернету. Завантаж файл застосунку (2 МБ) і відкрий його.',
    ios: 'Натисни «Поділитися» <span class="pwa-share" aria-label="Поділитися">⬆︎</span> унизу Safari, потім — «На початковий екран».',
  };
  const AFTER_APK = 'Файл завантажується. Відкрий його (шторка сповіщень або «Завантаження») і натисни «Встановити». '
    + 'Телефон попросить дозволити встановлення з цього джерела — це нормально для застосунків не з Google Play.';

  function hide() { document.getElementById('pwa-card')?.remove(); }

  function card(m) {
    let el = document.getElementById('pwa-card');
    if (el?.dataset.mode === m) return el;
    el?.remove();
    el = document.createElement('aside');
    el.id = 'pwa-card';
    el.className = 'pwa-card';
    el.dataset.mode = m;
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', 'Встановити застосунок «Мій підручник»');
    const install = m === 'pc' || m === 'both' ? '<button type="button" class="pwa-go">Встановити</button>' : '';
    const apk = m === 'both' || m === 'apk'
      ? `<a class="pwa-apk${m === 'apk' ? ' pwa-go' : ''}" href="${APK}" download="Moi-pidruchnyk.apk">${m === 'apk' ? 'Завантажити APK' : 'APK'}</a>` : '';
    el.innerHTML = `
      <img src="assets/icons/icon-192.png" alt="" width="48" height="48">
      <div class="pwa-txt">
        <b>Встанови застосунок</b>
        <span class="pwa-msg">${TEXT[m]}</span>
      </div>
      <div class="pwa-btns">${install}${apk}<button type="button" class="pwa-later">Не зараз</button></div>`;
    el.querySelector('.pwa-later').addEventListener('click', () => { snooze(); hide(); });
    el.querySelector('button.pwa-go')?.addEventListener('click', async () => {
      if (!deferred) return;
      deferred.prompt();
      const { outcome } = await deferred.userChoice.catch(() => ({}));
      deferred = null;
      if (outcome !== 'accepted') snooze();
      hide();
    });
    el.querySelector('.pwa-apk')?.addEventListener('click', () => {
      el.querySelector('.pwa-msg').textContent = AFTER_APK;
      snooze();   // завантажив — більше не нагадуємо 14 днів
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

  window.Pwa = { update, inApp };
})();
