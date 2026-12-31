/* 📚 «Мої підручники» — пункт шестерні: клас → предмети → книжки з обкладинками → «Продовжити».
   На головній лишаються тільки вибрані книжки. Поки не вибрано — кілька випадкових і підказка про шестерню.
   Список книжок: catalog/<клас>.json (tools/build_catalog.py), обкладинки: catalog/covers/<id>.webp.
   Вибір: localStorage p8:mybooks = {g: клас, s: [предмети], b: [{id, s, t, a, y, slug?}]}.
   slug є в книжок, які вже можна читати на сайті; інших меню не показує (fresh() замінює вибрані раніше). */
(() => {
  'use strict';
  const { esc, store, pl } = window.P8;
  const COVER = id => `catalog/covers/${id}.webp`;
  // класи, які вже є на сайті; інших не показуємо ніде. Новий клас готовий → додати його сюди
  const DONE = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  const FEW = 6, MORE = 12;     // скільки книжок показати одразу; скільки додає «Показати ще»
  const bare = s => String(s).replace(/ \(.+\)$/, '');   // «Фізика (Засєкіна)» → «Фізика»: емблема й колір від предмета
  const EMB = {
    'Українська мова': 'ukr-mova', 'Українська література': 'ukr-lit', 'Зарубіжна література': 'zar-lit', 'Світова література': 'zar-lit',
    'Література': 'ukr-lit', 'Літературне читання': 'ukr-lit', 'Рідна мова': 'ukr-mova', 'Мови національних меншин': 'letters',
    'Англійська мова': 'english', 'Німецька мова': 'english', 'Французька мова': 'english', 'Іспанська мова': 'english',
    'Алгебра': 'algebra', 'Математика': 'algebra', 'Геометрія': 'geometria', 'Фізика': 'fizyka', 'Астрономія': 'astronomiia', 'Хімія': 'khimiia',
    'Біологія': 'biolohiia', 'Біологія і екологія': 'biolohiia', 'Пізнаємо природу': 'biolohiia', 'Природознавство': 'biolohiia',
    'Географія': 'heohrafiia', 'Історія України': 'istoriia-ukr', 'Історія': 'istoriia-ukr', 'Всесвітня історія': 'vsesvitnia',
    'Громадянська освіта': 'hromadianska', 'Правознавство': 'pravoznavstvo', 'Людина і світ': 'hromadianska', 'Етика': 'heart',
    'Підприємництво і фінансова грамотність': 'pidpryiemnytstvo', 'Економіка': 'pidpryiemnytstvo', 'Інформатика': 'informatyka',
    'Технології': 'tekhnolohii', 'Дизайн і технології': 'tekhnolohii', 'Мистецтво': 'mystetstvo', 'Художня культура': 'mystetstvo', 'Музичне мистецтво': 'mystetstvo',
    'Здоров’я': 'zdorovia', 'Захист Вітчизни': 'shield', 'Я досліджую світ': 'eye', 'Я у світі': 'eye', 'Я і Україна': 'eye',
  };
  const em = (s, n) => window.Emblem?.(EMB[bare(s)] || 'book', n) || '';
  // яскравий колір кожного предмета (плитки, обкладинки, картки на головній)
  const COL = {
    'Українська мова': '#4da3ff', 'Українська література': '#ffc93d', 'Зарубіжна література': '#b48cff', 'Світова література': '#b48cff',
    'Література': '#ffc93d', 'Літературне читання': '#ffc93d', 'Рідна мова': '#4da3ff', 'Мови національних меншин': '#ff9ecb',
    'Англійська мова': '#ff6b7a', 'Німецька мова': '#ffb03a', 'Французька мова': '#6f9bff', 'Іспанська мова': '#ff8552',
    'Алгебра': '#ff5fc4', 'Математика': '#ff5fc4', 'Геометрія': '#2fd9e8', 'Фізика': '#ffd23f', 'Астрономія': '#9d8cff', 'Хімія': '#3ee0a1',
    'Біологія': '#7be04a', 'Біологія і екологія': '#7be04a', 'Пізнаємо природу': '#7be04a', 'Природознавство': '#7be04a',
    'Географія': '#38cfa6', 'Історія України': '#ff9350', 'Історія': '#ff9350', 'Всесвітня історія': '#e8a65a',
    'Громадянська освіта': '#59b8ff', 'Правознавство': '#8fa8ff', 'Людина і світ': '#59b8ff', 'Етика': '#ff8fa3',
    'Підприємництво і фінансова грамотність': '#f5c542', 'Економіка': '#f5c542', 'Інформатика': '#4fd8ff', 'Технології': '#ff8a5c',
    'Мистецтво': '#e07bff', 'Художня культура': '#e07bff', 'Музичне мистецтво': '#ff7bd5', 'Здоров’я': '#ff7b8f',
    'Захист Вітчизни': '#9ccc52', 'Я досліджую світ': '#4be0c0', 'Я у світі': '#4be0c0', 'Я і Україна': '#ffd23f',
  };
  const GCOL = ['#ff6b7a', '#ff9350', '#ffc93d', '#b6e04a', '#5fe07a', '#38dcb4', '#2fd9e8', '#4da3ff', '#8f8cff', '#c77bff', '#ff6fc8'];
  const sc = s => `--sc:${COL[bare(s)] || '#4fd8ff'}`;
  const nBooks = n => `${n} ${pl(n, 'книжка', 'книжки', 'книжок')}`;

  let saved = store.get('mybooks');
  // раніше вибраний клас, якого ще немає: вибір у пам’яті лишається й повернеться, коли клас з’явиться
  if (!saved?.b?.length || !DONE.includes(saved.g)) saved = null;
  // клас, який просто дивляться (книжки ще не вибрано): кнопки класів на головній. Нічого не натиснули — null, у шапці «1–11»
  let look = DONE.find(g => g === store.get('mybooks-look')) || (store.get('mybooks-all') ? 8 : null);
  const setLook = (g, scroll) => { look = g; store.set('mybooks-look', g); dispatchEvent(new CustomEvent('p8:books', { detail: { scroll } })); };
  const gOf = b => b.grade || 8;
  const chips = () => `<div class="mb-cls" role="group" aria-label="Клас">${DONE.map(g => `<button type="button" style="--sc:${GCOL[g - 1]}" data-look="${g}" aria-pressed="${look === g}" aria-label="${g} клас">${g}</button>`).join('')}</div>`;
  let step = 1, draft = null, data = null, more = {}, seq = 0;
  const cat = {};
  const load = async g => cat[g] ??= await fetch(`catalog/${g}.json?v=26.7`).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
    // показуємо лише книжки, які вже можна відкрити
    .then(d => ({ ...d, subjects: d.subjects.map(x => ({ ...x, b: x.b.filter(b => b.slug) })).filter(x => x.b.length) }));
  // Книжки, вибрані до того, як вони з’явились на сайті, не мають slug: беремо його з каталогу.
  // Якщо саме цієї книжки на сайті немає — ставимо підручник з того самого предмета й класу.
  async function fresh() {
    if (!saved?.b.some(b => !b.slug)) return;
    const was = saved, d = await load(was.g).catch(() => null);
    if (!d || saved !== was) return;
    const out = [], add = b => { if (!out.some(x => x.id === b.id)) out.push(b); };
    let swapped = 0;
    for (const b of was.b) {
      if (b.slug) { add(b); continue; }
      const list = d.subjects.find(x => x.s === b.s)?.b || [], same = list.find(x => x.id === b.id);
      if (!same) swapped++;
      const n = same || list[0];
      if (n) add({ id: n.id, s: b.s, t: n.t, a: n.a, y: n.y, slug: n.slug });
    }
    saved = out.length ? { g: was.g, s: was.s.filter(s => out.some(b => b.s === s)), b: out } : null;
    store.set('mybooks', saved);
    dispatchEvent(new CustomEvent('p8:books', { detail: { scroll: false } }));
    if (swapped) window.P8.say('Деяких вибраних книжок немає на сайті. Ми показали підручники, які вже можна читати. Змінити вибір можна в «Мої підручники».');
  }
  const start = () => {
    draft = saved ? { g: saved.g, s: [...saved.s], b: saved.b.map(b => ({ ...b })) } : { g: null, s: [], b: [] };
    step = 1; more = {};
  };

  /* ---------- вікно ---------- */
  const box = () => document.querySelector('.set-ov:not(.m-ghost) .mb');
  const html = () => { start(); return `<div class="mb">${view()}</div>`; };
  const head = (n, t) => `<div class="mb-step"><span aria-hidden="true">${[1, 2, 3].map(i => `<i class="${i < n ? 'on done' : i === n ? 'on' : ''}">${i < n ? '✓' : i}</i>`).join('')}</span><small>Крок ${n} з 3</small></div><h4 class="mb-q" tabindex="-1">${t}</h4>`;

  function view() {
    if (step === 1) return `${head(1, 'У якому ти класі?')}
      <div class="mb-grades">${DONE.map(g => `
        <button type="button" class="mb-grade" style="--sc:${GCOL[g - 1]}" data-g="${g}" aria-pressed="${draft.g === g}">${g}</button>`).join('')}</div>`;
    if (step === 2) return `${head(2, 'Які предмети показувати на сайті?')}
      <button type="button" class="mb-link" data-all>${draft.s.length === data.subjects.length ? 'Зняти всі' : 'Вибрати всі'}</button>
      <div class="mb-subs">${data.subjects.map(({ s }) => `
        <button type="button" class="mb-sub" style="${sc(s)}" data-s="${esc(s)}" aria-pressed="${draft.s.includes(s)}">
          <span class="em-in" aria-hidden="true">${em(s, 28)}</span><b>${esc(window.P8.soft(s))}</b><i class="mb-ok" aria-hidden="true">✓</i></button>`).join('')}</div>
      ${foot()}`;
    return `${head(3, 'За якими книжками ти вчишся?')}
      <p class="set-hint">Тут книжки, які вже є на сайті. Якщо в тебе підручник іншого автора, бери цей: клас і предмет ті самі, але порядок тем може відрізнятися.</p>
      ${data.subjects.filter(x => draft.s.includes(x.s)).map(x => `<section class="mb-sec" style="${sc(x.s)}" data-sec="${esc(x.s)}">${sec(x)}</section>`).join('')}
      ${foot()}`;
  }
  const picked = id => draft.b.some(b => b.id === id);
  function sec({ s, b }) {
    // вибрана раніше стара книжка теж має бути видна
    const last = b.reduce((m, x, i) => (picked(x.id) ? i + 1 : m), 0);
    const n = Math.min(b.length, Math.max(FEW, last) + (more[s] || 0)), rest = b.length - n;
    return `<h5><span class="em-in" aria-hidden="true">${em(s, 26)}</span>${esc(window.P8.soft(s))}</h5>
      <div class="mb-books">${b.slice(0, n).map(x => `
        <button type="button" class="mb-book" data-b="${x.id}" aria-pressed="${picked(x.id)}">
          <span class="mb-cov"><img src="${COVER(x.id)}" alt="" loading="lazy" decoding="async"><i class="mb-ok" aria-hidden="true">✓</i></span>
          <b>${esc(x.a || x.t)}</b><small>${esc([x.a && x.t !== s ? x.t : '', x.y || '', x.parts ? `${x.parts} ${pl(x.parts, 'частина', 'частини', 'частин')}` : '', x.n || '', x.cut ? 'неповна' : '', x.np ? 'конспект і тести' : ''].filter(Boolean).join(' · '))}</small>
        </button>`).join('')}</div>
      ${rest ? `<button type="button" class="mb-more" data-more="${esc(s)}">Показати ще (${rest})</button>` : ''}`;
  }
  const footText = () => step === 2
    ? (draft.s.length ? `Далі · ${draft.s.length} ${pl(draft.s.length, 'предмет', 'предмети', 'предметів')}` : 'Вибери хоча б один предмет')
    : (draft.b.length ? `Продовжити · ${nBooks(draft.b.length)}` : 'Вибери хоча б одну книжку');
  const footOff = () => !(step === 2 ? draft.s : draft.b).length;
  const foot = () => `<div class="mb-foot"><button type="button" class="auth-submit-btn" data-next ${footOff() ? 'disabled' : ''}>${footText()}</button></div>`;
  const syncFoot = () => { const f = box()?.querySelector('[data-next]'); if (f) { f.textContent = footText(); f.disabled = footOff(); } };
  function draw() {
    const el = box(); if (!el) return;
    el.innerHTML = view();
    el.closest('.set-ov').dataset.hist = step;   // «Назад» на телефоні: крок назад, а не закрити весь вибір (backnav.js)
    el.closest('.auth-modal-body').scrollTop = 0;
    el.querySelector('.mb-q')?.focus({ preventScroll: true });
  }
  async function pickGrade(g) {
    const my = ++seq;
    if (draft.g !== g) draft = { g, s: [], b: [] };
    more = {};
    const el = box();
    el.querySelectorAll('.mb-grade').forEach(x => x.setAttribute('aria-pressed', x.dataset.g === String(g)));
    try { const d = await load(g); if (my !== seq || !box()) return; data = d;
      draft.s = draft.s.filter(s => d.subjects.some(x => x.s === s));
      draft.b = draft.b.filter(b => d.subjects.some(x => x.b.some(y => y.id === b.id)));
      step = 2; draw(); }
    catch { if (my === seq && box()) window.P8.say('Не вдалося завантажити список книжок. Перевір інтернет і спробуй ще раз.'); }
  }
  function finish() {
    const order = data.subjects.map(x => x.s);
    draft.b.sort((a, b) => order.indexOf(a.s) - order.indexOf(b.s));
    saved = { g: draft.g, s: draft.s, b: draft.b };
    store.set('mybooks', saved);
    document.querySelector('.set-ov:not(.m-ghost) .set-x')?.click();
    dispatchEvent(new CustomEvent('p8:books', { detail: { scroll: true } }));
  }
  document.addEventListener('click', e => {
    const t = e.target.closest('.mb button'); if (!t) return;
    const d = t.dataset;
    if (d.g) pickGrade(+d.g);
    else if ('all' in d) {
      const on = draft.s.length < data.subjects.length;
      draft.s = on ? data.subjects.map(x => x.s) : [];
      if (!on) draft.b = [];
      box().querySelectorAll('.mb-sub').forEach(x => x.setAttribute('aria-pressed', on));
      t.textContent = on ? 'Зняти всі' : 'Вибрати всі'; syncFoot();
    } else if (d.s) {
      const on = !draft.s.includes(d.s);
      draft.s = on ? [...draft.s, d.s] : draft.s.filter(x => x !== d.s);
      if (!on) draft.b = draft.b.filter(b => b.s !== d.s);
      t.setAttribute('aria-pressed', on);
      box().querySelector('[data-all]').textContent = draft.s.length === data.subjects.length ? 'Зняти всі' : 'Вибрати всі'; syncFoot();
    } else if (d.b) {
      const on = !picked(d.b), s = t.closest('.mb-sec').dataset.sec;
      if (on) { const { id, t: tt, a, y, slug } = data.subjects.find(x => x.s === s).b.find(x => x.id === d.b); draft.b.push({ id, s, t: tt, a, y, ...(slug && { slug }) }); }
      else draft.b = draft.b.filter(x => x.id !== d.b);
      t.setAttribute('aria-pressed', on); syncFoot();
    } else if (d.more) {
      more[d.more] = (more[d.more] || 0) + MORE;
      const el = t.closest('.mb-sec'), n = el.querySelectorAll('.mb-book').length;
      el.innerHTML = sec(data.subjects.find(x => x.s === d.more));
      el.querySelectorAll('.mb-book')[n]?.focus({ preventScroll: true });
    } else if ('next' in d) { if (step === 2) { step = 3; draw(); } else finish(); }
  });

  /* ---------- головна ---------- */
  // мої книжки: споріднені предмети поруч — мови, математика, природничі, історія й суспільство, технології, мистецтво й здоров’я
  const ORDER = ['Українська мова', 'Рідна мова', 'Українська література', 'Література', 'Літературне читання', 'Зарубіжна література', 'Світова література',
    'Англійська мова', 'Німецька мова', 'Французька мова', 'Іспанська мова', 'Мови національних меншин', 'Математика', 'Алгебра', 'Геометрія', 'Інформатика',
    'Фізика', 'Астрономія', 'Хімія', 'Біологія', 'Біологія і екологія', 'Пізнаємо природу', 'Природознавство', 'Я досліджую світ', 'Я у світі', 'Я і Україна', 'Географія',
    'Історія України', 'Історія', 'Всесвітня історія', 'Громадянська освіта', 'Правознавство', 'Людина і світ', 'Етика', 'Підприємництво і фінансова грамотність', 'Економіка',
    'Технології', 'Дизайн і технології', 'Мистецтво', 'Художня культура', 'Музичне мистецтво', 'Здоров’я', 'Захист Вітчизни'];
  const place = b => (ORDER.indexOf(bare(b.s)) + 1) || 99;
  // Рядки завжди повні: 17 книжок у 4 колонки — це 4+4+3+3+3, а не одна самотня картка внизу. Сітка має 12 частин.
  const span = (i, n, cols) => {
    const rows = Math.ceil(n / cols), k = Math.floor(n / rows), wide = n % rows;   // перші wide рядків мають на картку більше
    return 12 / (i < wide * (k + 1) ? k + 1 : k);
  };
  let mix = null;   // випадкові книжки: однакові, поки сайт відкритий; ті, що вже читали, — першими
  const random = list => {
    if (!mix) {
      const r = new Map(list.map(b => [b.slug, (store.get('last:' + b.slug) ? 0 : 1) + Math.random()]));
      mix = [...list].sort((a, b) => r.get(a.slug) - r.get(b.slug)).slice(0, FEW).map(b => b.slug);
    }
    return mix.map(s => list.find(b => b.slug === s)).filter(Boolean);
  };
  // великий банер угорі головної — поки книжки не вибрано
  const FAN = ['9-16f48612', '8-d2327c51', '9-7adf2415', '8-1afc7a06', '9-8f420c20'];
  const bannerHtml = () => saved ? '' : `
    <section class="mb-hero" aria-label="Вибери свої підручники">
      <div class="mb-fan" aria-hidden="true">${FAN.map((id, i) => `<img src="${COVER(id)}" alt="" style="--i:${i - 2}" width="110" height="148" decoding="async">`).join('')}</div>
      <div class="mb-hero-t"><h2>Вибери свої підручники</h2><p>Є книжки для ${DONE[0]}–${DONE.at(-1)} класів. Познач свої предмети й книжки, і на головній будуть тільки вони.</p>
        <button type="button" class="mb-btn big" data-mb-open>Вибрати книжки</button></div>
    </section>`;
  function homeHtml(all, card, groups, every = all) {
    if (saved) return `
      <section class="cy-group" style="--n:#00f0ff" aria-label="Мої підручники" id="list">
        <h3>Мої підручники · ${saved.g} клас</h3>
        <div class="cy-grid mb-grid">${[...saved.b].sort((a, b) => place(a) - place(b)).map((b, i, { length: n }) => {
          const r = b.slug && every.find(x => x.slug === b.slug);
          return `<button class="cy-card mb-card" style="${sc(b.s)};--c4:${span(i, n, 4)};--c3:${span(i, n, 3)};--c2:${span(i, n, 2)}" ${r ? `data-slug="${esc(b.slug)}"` : `data-soon="${b.slug ? 'off' : ''}"`}>
            <img class="mb-pic" src="${COVER(b.id)}" alt="" width="84" height="114" loading="lazy" decoding="async">
            <span><b>${esc(window.P8.soft(b.s))}</b><span class="cy-meta"><span>${esc([b.a, b.y || ''].filter(Boolean).join(' · '))}</span>${r ? card.res(r) : `<span class="mb-soon">${b.slug ? 'Тимчасово немає' : 'Немає на сайті'}</span>`}</span></span>
            ${r ? '<span class="cy-arr" aria-hidden="true">→</span>' : ''}</button>`;
        }).join('')}</div>
        <div class="mb-tip slim"><p>Не та книжка чи новий клас? Вибір можна змінити будь-коли.</p><button type="button" class="mb-btn" data-mb-open>Змінити книжки</button></div>
      </section>`;
    const tip = `<div class="mb-tip"><span class="em-in mb-tip-ico" aria-hidden="true">${window.Emblem?.('books', 52) || ''}</span><p>${look ? 'Хочеш бачити лише свої книжки?' : 'Тут показано випадкові підручники різних класів.'} Щоб вибрати свої, натисни шестерню вгорі, а в ній «Мої підручники».</p>
      <button type="button" class="mb-btn big" data-mb-open>Вибрати свої</button></div>`;
    const top = t => `<section class="cy-group" style="--n:#00f0ff" aria-label="${t}" id="list"><h3>${t}</h3>${chips()}`;
    if (look) return `${top(`Підручники · ${look} клас`)}</section>${groups()}${tip}`;
    return `${top('У якому ти класі?')}
      <div class="cy-grid">${random(all).map(card).join('')}</div>${tip}</section>`;
  }
  document.addEventListener('click', e => {
    if (e.target.closest('[data-mb-open]')) window.SiteThemes?.openSet('books');
    else if (e.target.closest('.cy [data-look]')) setLook(+e.target.closest('[data-look]').dataset.look, false);
    else if (e.target.closest('[data-soon="off"]')) window.P8.say('Цієї книжки зараз немає на сайті. Твої закладки й нотатки збережено.');
    else if (e.target.closest('[data-soon]')) window.P8.say('Цієї книжки немає на сайті. Натисни «Змінити книжки» й вибери ту, яку вже можна читати.');
  });

  // тести, СР, КР, екзамени й пошук: якщо клас ще невідомий — спершу питаємо його → Promise<чи можна далі>
  function need() {
    if (saved || look) return Promise.resolve(true);
    return new Promise(done => {
      const ov = document.createElement('div'), back = document.activeElement;
      ov.className = 'auth-modal-overlay p8-dlg'; ov.setAttribute('aria-hidden', 'true');
      ov.innerHTML = `<div class="auth-modal-backdrop" data-close></div>
        <div class="auth-modal-box p8-dlg-box" role="dialog" aria-modal="true" aria-label="У якому ти класі?">
          <header class="auth-modal-head"><h3 class="auth-modal-title">У якому ти класі?</h3></header>
          <div class="auth-modal-body">${chips()}<div class="p8-dlg-btns"><button type="button" class="auth-cancel-btn" data-close>Скасувати</button></div></div></div>`;
      document.body.classList.add('auth-modal-open');
      const end = g => {
        document.removeEventListener('keydown', key, true);
        ov.setAttribute('aria-hidden', 'true'); ov.innerHTML = ''; ov.remove();
        document.body.classList.remove('auth-modal-open');
        if (g) setLook(g, false); else back?.blur?.();
        done(!!g);
      };
      const key = e => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); end(0); } };
      document.addEventListener('keydown', key, true);
      ov.addEventListener('click', e => {
        const b = e.target.closest('[data-look]');
        if (b) end(+b.dataset.look); else if (e.target.closest('[data-close]')) end(0);
      });
      document.body.appendChild(ov);
      requestAnimationFrame(() => { ov.setAttribute('aria-hidden', 'false'); ov.querySelector('[data-look]')?.focus({ preventScroll: true }); });
    });
  }

  document.addEventListener('focusin', e => {
    if (e.target.id === 'srch-input' && !saved && !look) need().then(ok => ok && document.getElementById('srch-input')?.focus());
  });
  setTimeout(fresh, 0);
  window.MyBooks = {
    html, homeHtml, bannerHtml, need,
    has: slug => !!saved?.b.some(b => b.slug === slug),
    get grade() { return saved?.g || look; },   // null — клас ще не вибрано
    get mine() { return !!saved; },
    val: () => saved ? `${saved.g} клас · ${nBooks(saved.b.length)}` : 'Вибери клас і книжки',
    back() { if (!box() || step === 1) return false; step--; draw(); return true; },
    // для СР, КР та екзаменів: лише свої книжки, які вже є на сайті; якщо таких немає — увесь клас; клас невідомий — усе
    only(list) { const m = saved ? list.filter(b => saved.b.some(x => x.slug === b.slug)) : []; const g = saved?.g || look; return m.length || !g ? (saved ? m : list) : list.filter(b => gOf(b) === g); },
  };
})();
