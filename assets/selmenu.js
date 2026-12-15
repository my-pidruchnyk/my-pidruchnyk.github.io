/* ✂️ Меню для виділеного тексту в конспекті (тези праворуч від сторінки).
   Виділив слово чи речення → під ним дві кнопки:
     «📝 У нотатку» — дописує виділене в нотатку до цієї сторінки (Marks.quote, assets/marks.js);
     «🔍 Шукати»    — шукає виділене в цьому підручнику (Search.ask, assets/search.js).
   Меню — ПІД виділенням, бо над ним на телефоні системна панель «Копіювати / Поділитися».
   Сторінка підручника зліва — картинка, тож працює лише в тезах (#nbbody). */
(() => {
  'use strict';
  let bar = null, text = '', timer = 0;

  function make() {
    bar = document.createElement('div');
    bar.className = 'selm';
    bar.setAttribute('role', 'toolbar');
    bar.setAttribute('aria-label', 'Дії з виділеним текстом');
    bar.hidden = true;
    bar.innerHTML = `<button type="button" data-sel="note">📝 У нотатку</button><button type="button" data-sel="find">🔍 Шукати</button>`;
    // не губити виділення при натисканні на кнопку
    bar.addEventListener('pointerdown', e => e.preventDefault());
    bar.addEventListener('mousedown', e => e.preventDefault());
    bar.addEventListener('click', e => {
      const b = e.target.closest('[data-sel]');
      if (!b) return;
      e.stopPropagation();   // інакше search.js сприйме це як «клік повз пошук» і одразу закриє панель
      const t = text;
      hide();
      getSelection()?.removeAllRanges();
      if (b.dataset.sel === 'note') window.Marks?.quote(t);
      else window.Search?.ask(t);
    });
    document.body.appendChild(bar);
  }
  function hide() { if (bar) bar.hidden = true; text = ''; }

  // виділення лише всередині тез, не в полі нотатки й не в самому меню
  function current() {
    const s = getSelection();
    if (!s || s.isCollapsed || !s.rangeCount) return null;
    const box = document.getElementById('nbbody');
    const r = s.getRangeAt(0);
    const node = r.commonAncestorContainer.nodeType === 1 ? r.commonAncestorContainer : r.commonAncestorContainer.parentElement;
    if (!box || !node || !box.contains(node) || node.closest('textarea, input, button, .nb-note')) return null;
    const t = s.toString().replace(/\s+/g, ' ').trim();
    if (t.length < 2 || t.length > 400) return null;
    return { t, rect: r.getBoundingClientRect() };
  }

  function place() {
    const c = current();
    if (!c || (!c.rect.width && !c.rect.height)) { hide(); return; }
    if (!bar) make();
    text = c.t;
    bar.querySelector('[data-sel="find"]').hidden = !document.getElementById('rs-input') || c.t.length > 80;
    bar.hidden = false;
    const w = bar.offsetWidth, h = bar.offsetHeight, m = 8;
    let x = c.rect.left + c.rect.width / 2 - w / 2;
    x = Math.max(m, Math.min(x, innerWidth - w - m));
    // під виділенням (над ним — системна панель телефона); якщо внизу немає місця — над ним
    // на сенсорному екрані під виділенням висять «ручки» (~30px) — меню трохи нижче, щоб не налазили
    const gap = matchMedia('(pointer: coarse)').matches ? 40 : 12;
    let y = c.rect.bottom + gap;
    if (y + h > innerHeight - m) y = Math.max(m, c.rect.top - h - 12);
    bar.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  }
  const later = () => { clearTimeout(timer); timer = setTimeout(place, 220); };

  document.addEventListener('selectionchange', later);
  // конспект прокручується всередині себе — меню ховаємо, після прокрутки покажемо знову
  document.addEventListener('scroll', () => { if (bar && !bar.hidden) { bar.hidden = true; later(); } }, true);
  addEventListener('resize', later);
  addEventListener('hashchange', hide);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && bar && !bar.hidden) hide(); });
})();
