/* ◁ «Назад» на телефоні (жест чи кнопка) закриває відкрите вікно — тест, СР, КР, екзамен, банк помилок,
   закладки, вхід учителя, клас, — а не виходить зі сторінки чи із застосунку.
   Як: кожне відкрите вікно (.auth-modal-overlay / .quiz-overlay з aria-hidden="false") додає запис в історію
   браузера (pushState з тією самою адресою). «Назад» прибирає цей запис — ми закриваємо верхнє вікно
   його ж кнопкою ✕. Закрили вікно ✕ чи Esc — прибираємо його запис з історії самі (history.go(-n)).
   Перегляд сторінки на весь екран (pageview.js) має власний запис і сюди не входить.
   Вікно може попросити кілька записів (data-hist="2"): гра під час етапу — перше «Назад» ставить паузу, друге закриває.
   Записи треба додавати одразу після дотику: Chrome пропускає при «Назад» записи, додані без дії користувача. */
(() => {
  'use strict';
  const SEL = '.auth-modal-overlay, .quiz-overlay, .gm, .theme-menu, .soc-menu, .report-pop';   // + меню шестерні й Telegram (закриває Esc)
  // браузер при «Назад» повертає збережену прокрутку, але поки вікно ще відкрите, сторінку прокручувати
  // заборонено (overflow: hidden) — і вона стрибала на самий верх. Прокрутку ведемо самі: лишається, де була.
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  let stack = [];        // відкриті вікна в порядку відкриття
  let onHist = 0;        // скільки записів вікон зараз лежить в історії браузера
  let ownPops = 0;       // скільки popstate спричинили ми самі (history.go) — їх пропускаємо

  const openNow = () => [...document.querySelectorAll(SEL)]
    .filter(o => !o.classList.contains('m-ghost') && o.getAttribute('aria-hidden') === 'false' && o.childElementCount > 0);

  // Вікно закрилось і одразу відкрило сторінку (закладка, банк помилок, «відкрити сторінку» з тесту):
  // новий запис сторінки ставимо НА МІСЦЕ запису закритого вікна, а не поверх — інакше наш history.go(-1)
  // повертав назад на головну, і сторінка одразу зникала.
  const rawPush = history.pushState.bind(history);
  history.pushState = function (st, title, url) {
    const stale = onHist - openNow().length;
    if (!(st && st.p8modal) && stale > 0) {
      onHist -= stale;   // зайві записи (якщо їх кілька) лишаються безпечними копіями попередньої сторінки
      stack = stack.filter(o => openNow().includes(o));
      return history.replaceState(st, title, url);
    }
    return rawPush(st, title, url);
  };

  function sync() {
    const open = openNow();
    stack = stack.filter(o => open.includes(o)).concat(open.filter(o => !stack.includes(o)));
    const want = open.reduce((n, o) => n + (+o.dataset.hist || 1), 0);
    if (want > onHist) { for (let i = onHist; i < want; i++) rawPush({ ...(history.state || {}), p8modal: 1 }, ''); onHist = want; }
    else if (want < onHist) { ownPops++; history.go(want - onHist); onHist = want; }
  }
  let queued = false;
  new MutationObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; sync(); });
  }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-hidden', 'data-hist'] });

  addEventListener('popstate', () => {
    if (ownPops) { ownPops--; return; }
    if (onHist > 0) onHist--;   // «Назад» уже прибрав запис верхнього вікна
    const top = stack[stack.length - 1];
    if (!top || window.PageView?.isOpen?.()) return;
    // у тесті відкрито «Підтвердження перевірки» — «Назад» прибирає лише його, а не весь тест
    const conf = top.querySelector('.quiz-confirm-dialog:not([hidden]) .qcd-cancel-btn');
    const btn = conf || top.querySelector('.auth-modal-close, #quiz-btn-close, [data-close], .rp-close');
    if (!conf && top.querySelector('.mb') && window.MyBooks?.back()) { setTimeout(sync, 400); return; }   // вибір книжок — на крок назад
    if (btn) btn.click();
    else document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    // вікно не закрилось (наприклад, спитало підтвердження) — sync поверне його запис в історію
    setTimeout(sync, 400);
  });
})();
