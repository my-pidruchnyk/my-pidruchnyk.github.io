/* ◁ «Назад» на телефоні (жест чи кнопка) закриває відкрите вікно — тест, СР, КР, екзамен, банк помилок,
   закладки, вхід учителя, клас, — а не виходить зі сторінки чи із застосунку.
   Як: кожне відкрите вікно (.auth-modal-overlay / .quiz-overlay з aria-hidden="false") додає запис в історію
   браузера (pushState з тією самою адресою). «Назад» прибирає цей запис — ми закриваємо верхнє вікно
   його ж кнопкою ✕. Закрили вікно ✕ чи Esc — прибираємо його запис з історії самі (history.go(-n)).
   Перегляд сторінки на весь екран (pageview.js) має власний запис і сюди не входить. */
(() => {
  'use strict';
  const SEL = '.auth-modal-overlay, .quiz-overlay';
  // браузер при «Назад» повертає збережену прокрутку, але поки вікно ще відкрите, сторінку прокручувати
  // заборонено (overflow: hidden) — і вона стрибала на самий верх. Прокрутку ведемо самі: лишається, де була.
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  let stack = [];        // відкриті вікна в порядку відкриття
  let ownPops = 0;       // скільки popstate спричинили ми самі (history.go) — їх пропускаємо
  let byBack = 0;        // скільки вікон закриваємо через «Назад» (їхні записи історія вже прибрала)

  const openNow = () => [...document.querySelectorAll(SEL)]
    .filter(o => !o.classList.contains('m-ghost') && o.getAttribute('aria-hidden') === 'false' && o.childElementCount > 0);

  function sync() {
    const open = openNow();
    const added = open.filter(o => !stack.includes(o));
    const gone = stack.filter(o => !open.includes(o));
    stack = stack.filter(o => open.includes(o)).concat(added);
    const fromBack = Math.min(byBack, gone.length);
    byBack -= fromBack;
    // вікно замінило вікно (напр. «Банк помилок» → тест) — запис історії той самий, нічого не робимо
    const delta = added.length - (gone.length - fromBack);
    if (delta > 0) for (let i = 0; i < delta; i++) history.pushState({ ...(history.state || {}), p8modal: 1 }, '');
    else if (delta < 0) { ownPops++; history.go(delta); }
  }
  let queued = false;
  new MutationObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; sync(); });
  }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-hidden'] });

  addEventListener('popstate', () => {
    if (ownPops) { ownPops--; return; }
    const top = stack[stack.length - 1];
    if (!top || window.PageView?.isOpen?.()) return;
    byBack++;
    const btn = top.querySelector('.auth-modal-close, #quiz-btn-close, [data-close]');
    if (btn) btn.click();
    else document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    // вікно не закрилось (наприклад, спитало підтвердження) — повертаємо його запис в історію
    setTimeout(() => {
      if (top.isConnected && top.getAttribute('aria-hidden') === 'false' && top.childElementCount > 0 && byBack > 0) {
        byBack--;
        history.pushState({ ...(history.state || {}), p8modal: 1 }, '');
      }
    }, 400);
  });
})();
