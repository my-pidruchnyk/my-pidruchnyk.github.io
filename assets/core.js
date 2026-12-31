/* 🧰 Спільні дрібниці для всіх модулів сайту (раніше кожен файл мав власну копію):
   P8.esc(s)            — текст → безпечний для вставки в HTML;
   P8.store.get/set(k)  — localStorage з префіксом 'p8:' і JSON (приватний режим / немає місця — тихо ігнорує);
   P8.pl(n, a, b, c)    — українська множина: pl(5, 'варіант', 'варіанти', 'варіантів') → 'варіантів';
   P8.plural(n, a, b, c) — те саме разом із числом: '5 варіантів'.
   P8.ask(текст, {ok, cancel, danger}) → Promise<true|false> — підтвердження у вікні в стилі сайту
                         (замість системного confirm(), що на Android пише «Подтвердите действие на https://…»);
   P8.say(текст)        → Promise — повідомлення з однією кнопкою (замість alert()).
   P8.allBooks(data)    — усі книжки з books.json (8 клас + інші класи); P8.gradeOf(книжка) → '9 клас'.
   P8.inApp             — true у застосунку, який показує сайт через WebView (не друкує й не завантажує файли).
   P8.dir(slug)         — тека книжки: 'books/fizyka' або 'books-9/fizyka-9'.
   Підключається першим (index.html), до решти скриптів. */
(() => {
  'use strict';
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ESC[c]);
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem('p8:' + k)); } catch { return null; } },
    set(k, v) { try { localStorage.setItem('p8:' + k, JSON.stringify(v)); } catch { /* приватний режим / немає місця */ } },
  };
  // сайт відкрито всередині нашого застосунку через WebView (на телефоні немає Chrome): друку й завантажень там немає
  const inApp = /; wv\)/.test(navigator.userAgent);
  const pl = (n, one, few, many) => {
    const a = Math.abs(n) % 10, b = Math.abs(n) % 100;
    return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many;
  };
  const plural = (n, one, few, many) => `${n} ${pl(n, one, few, many)}`;
  // вікно поверх усього (і поверх інших вікон сайту); «Назад» на телефоні = «Скасувати» (backnav.js тисне [data-close])
  function dialog(text, { ok = 'Так', cancel = 'Скасувати', danger = false, title = '' } = {}) {
    return new Promise(done => {
      const ov = document.createElement('div');
      ov.className = 'auth-modal-overlay p8-dlg';
      ov.setAttribute('aria-hidden', 'true');
      ov.innerHTML = `<div class="auth-modal-backdrop" data-close></div>
        <div class="auth-modal-box p8-dlg-box" role="${cancel ? 'alertdialog' : 'dialog'}" aria-modal="true" aria-describedby="p8-dlg-t">
          ${title ? `<header class="auth-modal-head"><h3 class="auth-modal-title">${esc(title)}</h3></header>` : ''}
          <div class="auth-modal-body"><p class="p8-dlg-t" id="p8-dlg-t"></p>
            <div class="p8-dlg-btns">
              ${cancel ? `<button type="button" class="auth-cancel-btn" data-close>${esc(cancel)}</button>` : ''}
              <button type="button" class="auth-submit-btn${danger ? ' p8-danger' : ''}" data-ok>${esc(ok)}</button>
            </div></div></div>`;
      ov.querySelector('.p8-dlg-t').textContent = text;
      const lock = !document.body.classList.contains('auth-modal-open');
      if (lock) document.body.classList.add('auth-modal-open');
      const back = document.activeElement;
      const end = v => {
        document.removeEventListener('keydown', key, true);
        ov.setAttribute('aria-hidden', 'true');
        ov.innerHTML = '';   // для backnav.js вікно вже закрите
        ov.remove();
        if (lock) document.body.classList.remove('auth-modal-open');
        back?.focus?.({ preventScroll: true });
        done(v);
      };
      const key = e => {
        if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); end(!cancel); }
      };
      document.addEventListener('keydown', key, true);   // раніше за Esc інших вікон — закриваємо лише це
      ov.addEventListener('click', e => {
        if (e.target.closest('[data-ok]')) end(true);
        else if (e.target.closest('[data-close]')) end(false);
      });
      document.body.appendChild(ov);
      requestAnimationFrame(() => ov.setAttribute('aria-hidden', 'false'));
      // видалення — фокус на «Скасувати», щоб випадковий Enter нічого не стер
      ov.querySelector(danger && cancel ? '.auth-cancel-btn' : '[data-ok]').focus({ preventScroll: true });
    });
  }
  const ask = (text, o) => dialog(text, o);
  const say = (text, o) => dialog(text, { ok: 'Зрозуміло', ...o, cancel: '' });

  // адреса списку книжок з версією сайту: інакше після оновлення sw.js ще кілька годин віддавав би старий список
  const BOOKS = 'books.json?v=26.7';
  // books.json: subjects — повний набір 8 класу, more — книжки інших класів (у них є поле grade)
  // nopages: true — «лише конспект»: сканів і тексту книжки на сайті немає (права видавництва), є наш конспект, терміни й тести
  // hidden: true — книжку сховано з сайту (права видавництва): її не показуємо ніде, файли лишаються. Дозвіл є → прибрати позначку тут і в HIDDEN (tools/build_catalog.py)
  const allBooks = (d, hidden = false) => [...(d?.subjects || []), ...(d?.more || [])].filter(b => hidden || !b.hidden);
  const gradeOf = b => `${b?.grade || 8} клас`;

  // де лежить книжка: 8 клас — books/<slug>/, інші класи — окремі сховища books-<клас>/<slug>/ (на GitHub ліміт ~1 ГБ на сховище)
  const HERE = ['biolohiia-9'];   // перша книжка 9 класу лишилась у головному сховищі
  const dir = slug => { const g = HERE.includes(slug) ? null : String(slug).match(/-(\d+)$/); return `${g ? 'books-' + g[1] : 'books'}/${slug}`; };

  // Параграфи книжки: номер стоїть у заголовку першої сторінки («§ 5. …») і діє до наступного параграфа.
  // Номер буває складений: «§ 2.3. …» (Біологія Соболя) — тоді це число 2.3, порядок і діапазони лишаються правильними.
  // para: 'Проєкт' / 'Квест' — книжки Морзе без параграфів («Проєкт 3. …», «Квест 5. …»).
  // Книжка з para: 'п.' (математика) ділиться на пункти: «7. Основна властивість дробу».
  // → { sign: '§'|'п.', of: {сторінка: [номери]}, nums: [усі номери за зростанням] }; без параграфів nums порожній.
  const SKIP = /^(?:cover|toc|index|answers|empty|image|intro)$/;
  const range = (a, b) => b > a && b - a < 9 ? Array.from({ length: b - a + 1 }, (_, i) => a + i) : [a];
  function paras(theses, book) {
    const sign = book?.para || '§', of = {}, all = new Set();
    let cur = [];
    for (const p of Object.keys(theses || {}).map(Number).filter(Boolean).sort((a, b) => a - b)) {
      const t = theses[p], s = String(t?.title || '');
      const own = /^(Проєкт|Квест)$/.test(sign) ? [...s.matchAll(/^(?:Проєкт|Квест) (\d+)\./g)].map(m => +m[1]) : sign === '§' ? [...s.matchAll(/§\s*(\d+(?:\.\d)?)(?:\s*[–-]\s*(\d+))?/g)].flatMap(m => range(+m[1], +(m[2] || m[1])))
        : [...s.matchAll(/(?:^|\.\s)(\d+)(?:[–-](\d+))?\.\s+[А-ЯІЇЄҐ]/g)].flatMap(m => range(+m[1], +(m[2] || m[1])));
      // спільний заголовок («§ 4–5.», «3–4. …»): усі його сторінки належать кожному з номерів
      if (own.length) { cur = own.length < 4 && /^(?:§\s*)?\d+\s*[–-]\s*\d+\./.test(s) ? own : [own[own.length - 1]]; own.forEach(n => all.add(n)); }
      of[p] = own.length ? own : SKIP.test(t?.kind || '') ? [] : cur;
    }
    return { sign, of, nums: [...all].sort((a, b) => a - b) };
  }
  // довгі слова в назвах предметів: показуємо, де їх можна перенести, щоб назва не вилазила з картки
  const soft = s => String(s ?? '').replace(/Підприємництво/g, 'Підприєм\u00adництво').replace(/Громадянська/g, 'Громадян\u00adська');
  window.P8 = Object.freeze({ inApp, paras, soft, esc, store, pl, plural, ask, say, allBooks, gradeOf, dir, BOOKS });
})();
