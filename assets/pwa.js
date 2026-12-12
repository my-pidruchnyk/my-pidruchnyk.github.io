/* 📲 Застосунок: реєструє service worker (/sw.js) і показує картку «Встанови застосунок» — по-різному для кожного пристрою:
   • ПК / ноутбук (Chrome, Edge) — кнопка «Встановити»: системне вікно встановлення (подія beforeinstallprompt);
   • Android з Chrome — дві кнопки: «Встановити» (Chrome сам робить застосунок, без файлів) і «APK» (файл застосунку);
   • Android без Chrome (Mi-браузер, Firefox, телефон без браузера…) — лише «Завантажити APK» (/download/moi-pidruchnyk.apk);
   • iPhone / iPad — підказка «Поділитися → На початковий екран» (APK там не працює, кнопку Apple не дозволяє);
   • уже встановлено (окреме вікно застосунку або наш APK, що показує сайт через WebView) — картки немає.
   Android і ПК — кнопка «Застосунок» у шапці головної (headBtn); плаваюча картка лишилась тільки для iPhone.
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

  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; update(); syncHead(); });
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
    if (m !== 'ios' || later() || !onHome()) return hide();   // Android і ПК — кнопка «Застосунок» у шапці
    syncHead();
    card(m);
  }

  // головна й читалка перемальовуються через innerHTML — перевіряємо після кожного переходу
  window.addEventListener('hashchange', () => setTimeout(update, 50));
  window.addEventListener('load', () => setTimeout(update, 1500));

  /* ---------- кнопка «Застосунок» у шапці головної (поруч із «Ми в соцмережах») ----------
     Клік — віконце: «Завантажити APK»; на комп'ютері — ще QR-код (одразу на телефон) і «Встановити на цей ПК».
     У самому застосунку та на iPhone кнопки немає. */
  const ANDROID = `
    <svg class="app-logo" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="12" fill="#3ddc84"/>
      <path fill="#0b3d23" d="M6.2 15.6a5.8 5.8 0 0 1 11.6 0z"/>
      <path stroke="#0b3d23" stroke-width="1.1" stroke-linecap="round" d="M8.2 10.4 7 8.3M15.8 10.4 17 8.3"/>
      <circle cx="9.6" cy="13.2" r=".75" fill="#3ddc84"/><circle cx="14.4" cy="13.2" r=".75" fill="#3ddc84"/>
    </svg>`;
  function headBtn() {
    if (inApp() || ios()) return '';
    return `
      <div class="app-wrap">
        <button type="button" class="cy-app-btn" id="btn-app" aria-haspopup="dialog" aria-expanded="false" aria-controls="app-menu"
                title="Застосунок для Android">${ANDROID}<span class="t-txt">Застосунок</span></button>
        <div class="app-menu" id="app-menu" role="dialog" aria-label="Застосунок для Android" hidden>
          <div class="app-head">${ANDROID}<span>Застосунок для Android</span></div>
          <p class="app-msg">Значок на екрані телефона, підручник на весь екран, прочитані сторінки — навіть без інтернету.</p>
          <a class="app-dl" href="${APK}" download="Moi-pidruchnyk.apk">⬇ Завантажити APK <small>2 МБ</small></a>
          ${android ? '' : `<div class="app-qr"><img src="assets/icons/apk-qr.svg" alt="QR-код: завантажити застосунок на телефон" width="104" height="104">
            <span>Наведи камеру телефона — файл завантажиться одразу на телефон</span></div>`}
          <button type="button" class="app-pc" hidden>💻 Встановити на цей комп'ютер</button>
          <small class="app-note">Після завантаження відкрий файл і натисни «Встановити». Телефон попросить дозволу на встановлення не з Google Play — це нормально.</small>
        </div>
      </div>`;
  }
  const aBtn = () => document.getElementById('btn-app');
  const aMenu = () => document.getElementById('app-menu');
  const aOpen = () => aBtn()?.getAttribute('aria-expanded') === 'true';
  function syncHead() { const b = aMenu()?.querySelector('.app-pc'); if (b) b.hidden = !deferred; }
  function openApp() {
    const b = aBtn(), m = aMenu(); if (!b || !m) return;
    syncHead(); b.setAttribute('aria-expanded', 'true'); m.hidden = false;
    requestAnimationFrame(() => m.classList.add('open'));
    m.querySelector('.app-dl')?.focus({ preventScroll: true });
  }
  function closeApp(focusBtn = false) {
    const b = aBtn(), m = aMenu(); if (!b || !m || !aOpen()) return;
    b.setAttribute('aria-expanded', 'false'); m.classList.remove('open');
    setTimeout(() => { if (!m.classList.contains('open')) m.hidden = true; }, 220);
    if (focusBtn) b.focus();
  }
  // клік повз відкрите віконце лише закриває його (як у меню соцмереж)
  document.addEventListener('click', e => {
    const t = e.target instanceof Element ? e.target : null;
    if (!aOpen() || t?.closest('#app-menu, #btn-app')) return;
    e.preventDefault(); e.stopPropagation(); closeApp();
  }, true);
  document.addEventListener('click', async e => {
    const t = e.target instanceof Element ? e.target : null;
    if (t?.closest('#btn-app')) { aOpen() ? closeApp() : openApp(); return; }
    if (t?.closest('.app-dl')) { aMenu().querySelector('.app-msg').textContent = AFTER_APK; return; }
    if (t?.closest('.app-pc') && deferred) {
      deferred.prompt();
      await deferred.userChoice.catch(() => ({}));
      deferred = null; syncHead(); closeApp();
    }
  });
  document.addEventListener('keydown', e => { if (aOpen() && e.key === 'Escape') { e.preventDefault(); closeApp(true); } });

  window.Pwa = { update, inApp, headBtn };
})();
