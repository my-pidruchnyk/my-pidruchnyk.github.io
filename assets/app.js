/* Читалка підручників: вибір предмета → сторінка зліва, тези справа.
   Адреса: #<slug>.<сторінка> (лише літери/цифри/крапка/дефіс — так працює і на claude.ai, і на будь-якому хостингу). */
(() => {
  'use strict';
  const { esc, store, pl } = window.P8;   // assets/core.js
  const app = document.getElementById('app');
  const KIND = { cover: 'Обкладинка', toc: 'Зміст', text: 'Тема', exercises: 'Завдання', image: 'Ілюстрація', empty: 'Порожня сторінка', intro: 'Вступ', answers: 'Відповіді', index: 'Покажчик' };
  const state = { books: null, book: null, theses: {}, texts: null, page: 1, busy: false };
  const cache = new Map();
  // масштаб шрифту конспекту: кроки A−/A+, 1 = як у макеті
  const FS = [0.85, 1, 1.15, 1.3, 1.5, 1.75];

  const getJSON = async url => {
    if (!cache.has(url)) cache.set(url, fetch(url).then(r => { if (!r.ok) throw new Error(r.status + ' ' + url); return r.json(); }));
    try { return await cache.get(url); } catch (e) { cache.delete(url); throw e; }
  };
  // книжка без сканів: замість сторінки — картка з номером, учень відкриває свій підручник
  const paperCard = (b, n) => {
    const lb = label(b, n), t = (y, size, weight, fill, s) => `<text x="300" y="${y}" font-size="${size}" font-weight="${weight}" fill="${fill}">${esc(s)}</text>`;
    return 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 560" width="1200" height="1120"><rect width="600" height="560" fill="#fbf7ec"/>
      <rect x="28" y="28" width="544" height="504" rx="22" fill="none" stroke="${b.color}" stroke-width="4"/>
      <g transform="translate(0 -92)" fill="none" stroke="${b.color}" stroke-width="9" stroke-linejoin="round" stroke-linecap="round"><path d="M300 190c-34-24-78-32-130-28v128c52-4 96 4 130 28 34-24 78-32 130-28V162c-52-4-96 4-130 28zM300 190v128"/></g>
      <g font-family="Segoe UI,Roboto,Arial,sans-serif" text-anchor="middle">${t(290, 32, 400, '#4a4636', 'Відкрий свій підручник')}
      ${lb ? t(376, 76, 800, '#1d1b14', 'с. ' + lb) : t(366, 48, 800, '#1d1b14', 'початок книжки')}
      ${t(440, 28, 700, '#1d1b14', `${b.subject}, ${window.P8.gradeOf(b)}`)}
      ${t(492, 24, 400, '#5d5848', 'Конспект і тест — поруч')}</g></svg>`);
  };
  // над конспектом такої книжки: пояснення й кнопки — схожий підручник з усіма сторінками (twin) та видання на сайті видавництва (official)
  const paperNote = (b, lb) => {
    const tw = b.twin && window.P8.allBooks(state.books).find(x => x.slug === b.twin && ready(x));
    return `<section class="np" aria-label="Як користуватися цим підручником">
      <p>Читай ${lb ? `с. ${lb}` : 'сторінку'} у своєму підручнику, а тут коротке пояснення й тест. Книжки під рукою немає?</p>
      <div>${tw ? `<button type="button" class="np-b" data-np-twin="${esc(tw.slug)}" title="${esc(tw.subject)}. Порядок тем може відрізнятися">Схожий підручник зі сторінками</button>` : ''}
      ${b.official ? `<a class="np-b" href="${esc(b.official)}" target="_blank" rel="noopener noreferrer" title="Безкоштовно, але треба зареєструватися">Ця книжка на сайті видавництва</a>` : ''}</div>
    </section>`;
  };
  document.addEventListener('click', e => {
    const t = e.target.closest?.('[data-np-twin]');
    if (t) openBook(t.dataset.npTwin);
    // застосунок на телефоні без браузера: посилання нема чим відкрити — показуємо адресу
    const l = window.P8.inApp && e.target.closest?.('a.np-b');
    if (l) setTimeout(() => { if (!document.hidden && document.hasFocus()) window.P8.say(`На цьому телефоні немає браузера, щоб відкрити сайт видавництва. Відкрий цю адресу на іншому пристрої: ${l.href.replace('https://', '')}`); }, 1800);
  });
  const pageUrl = (slug, n) => state.book?.nopages && state.book.slug === slug ? paperCard(state.book, n) : `${window.P8.dir(slug)}/pages/${String(n).padStart(4, '0')}.webp`;
  const ready = b => (b.pages || 0) > 0;
  // Номер, НАДРУКОВАНИЙ у книжці (page_offset/page_scale з scripts/page_labels.py); адреса й файли — за номером PDF.
  // page_scale 2 — PDF з розворотів: на одній сторінці PDF дві сторінки книжки («78–79»).
  const label = (b, i) => {
    if (b.page_offset == null) return String(i);
    if (b.part2 && i >= b.part2) return `${i - b.part2 + 1} (ч. 2)`;   // книжка з двох частин: у другій нумерація знову з 1
    const s = b.page_scale || 1, p = s * i - b.page_offset;
    if (p < 1) return '';
    return s === 2 ? `${p}–${p + 1}` : String(p);
  };
  const fromLabel = (b, x) => (b.page_offset == null ? x : Math.floor((x + b.page_offset) / (b.page_scale || 1)));
  const short = l => l.replace(/ \(ч\. 2\)$/, '');   // у вузькому полі — лише число
  const lastLabel = b => { const l = label(b, b.pages); return l.includes('–') ? l.split('–')[1] : l; };

  function parseHash() {
    const m = location.hash.slice(1).match(/^([a-z0-9-]+)(?:\.(\d+))?$/i);
    return m ? { slug: m[1], page: m[2] ? +m[2] : null } : null;
  }
  // З головної в підручник — новий запис в історії, щоб «Назад» (жест чи ◁ на телефоні) повертав на головну,
  // а не закривав застосунок; гортання сторінок усередині підручника — без нових записів.
  function go(slug, page) {
    const h = slug ? `#${slug}.${page}` : '#';
    if (location.hash === h) return;
    const url = h === '#' ? location.pathname + location.search : h;
    if (slug && !parseHash()) history.pushState({ p8book: 1 }, '', url);
    else history.replaceState(history.state, '', url);
  }
  // відкрили одразу підручник (посилання, оновлення сторінки) — підкладаємо головну під нього в історію
  if (parseHash() && !history.state?.p8book) {
    const h = location.hash;
    history.replaceState(null, '', location.pathname + location.search);
    history.pushState({ p8book: 1 }, '', h);
  }

  /* ---------- Вибір предмета: «Дія» × кіберпанк (макет design/landing-ideas/04a) ---------- */
  // неон — за групою предметів; невідома група — блакитний
  const NEON = { 'Мови й література': '#00f0ff', 'Математика': '#ff2bd6', 'Природничі науки': '#7dff4d', 'Суспільство': '#ffe14d', 'Технології': '#ff8a3d', "Мистецтво й здоров'я": '#b77dff' };
  const ICON = {
    'ukr-mova': '✍️', 'ukr-lit': '📖', 'zar-lit': '🌍', english: '💬', algebra: '➗', geometria: '📐',
    matematyka: '➗', pryroda: '🧬', istoriia: '🏰', etyka: '🤝', chytannia: '📖', yads: '🔎', bukvar: '✍️', dyzain: '🛠️',
    fizyka: '⚡', astronomiia: '🪐', khimiia: '🧪', biolohiia: '🧬', heohrafiia: '🗺️', 'istoriia-ukr': '🏰', vsesvitnia: '🏛️',
    hromadianska: '🤝', pravoznavstvo: '⚖️', pidpryiemnytstvo: '💰', ekonomika: '💰', informatyka: '💻', tekhnolohii: '🛠️', mystetstvo: '🎨', zdorovia: '🍎', zakhyst: '🛡️',
  };
  // знахідний відмінок для «Продовжимо …?» (з назвою в називному виходить «Продовжимо фізика?»)
  const ACC = {
    'ukr-mova': 'українську мову', 'ukr-lit': 'українську літературу', 'zar-lit': 'зарубіжну літературу', english: 'англійську',
    matematyka: 'математику', pryroda: '«Пізнаємо природу»', istoriia: 'історію', etyka: 'етику', chytannia: '«Літературне читання»', yads: '«Я досліджую світ»', bukvar: '«Буквар»', dyzain: '«Дизайн і технології»',
    algebra: 'алгебру', geometria: 'геометрію', fizyka: 'фізику', astronomiia: 'астрономію', khimiia: 'хімію', biolohiia: 'біологію', heohrafiia: 'географію',
    'istoriia-ukr': 'історію України', vsesvitnia: 'всесвітню історію', hromadianska: 'громадянську освіту', pravoznavstvo: 'правознавство',
    pidpryiemnytstvo: 'підприємництво', ekonomika: 'економіку', informatyka: 'інформатику', tekhnolohii: 'технології', mystetstvo: 'мистецтво', zdorovia: "«Здоров'я, безпека та добробут»", zakhyst: '«Захист України»',
  };
  const base = slug => slug.replace(/(?:-[a-z])?(?:-\d+)?$/, '');   // -b — друга книжка з предмета; 'biolohiia-9' → 'biolohiia'
  const num = n => n.toLocaleString('uk-UA');
  const EM = (name, size) => window.Emblem ? window.Emblem(name, size) : '';   // емблеми замість смайликів (assets/emblems.js)

  /* ---- Модал Екзамени (Крок 4) ---- */
  function renderHome() {
    window.Speech?.stop();     // повернулись на головну — читання конспекту зупиняємо
    window.Progress?.leave();  // і відлік «сторінку дочитано» теж
    document.title = window.MyBooks.grade ? `Мій підручник — ${window.MyBooks.grade} клас` : 'Мій підручник — 1–11 клас';
    const every = window.P8.allBooks(state.books), grade = window.MyBooks.grade;   // клас невідомий (null) — показуємо «1–11»
    const all = grade ? every.filter(b => (b.grade || 8) === grade) : every;
    const mine = window.MyBooks.only(every);   // лічильники й «Продовжимо» — лише за своїми книжками
    const groups = new Map();
    for (const b of all) {
      if (!groups.has(b.group)) groups.set(b.group, []);
      groups.get(b.group).push(b);
    }
    const nReady = mine.filter(ready).length;
    const nPages = mine.reduce((s, b) => s + (b.pages || 0), 0);
    // остання відкрита книжка (state 'recent' пише show()); закладка на обкладинці — теж закладка
    const rb = (window.MyBooks.grade ? mine : every).find(b => b.slug === store.get('recent') && ready(b));
    const rp = rb && Math.min(store.get('last:' + rb.slug) || 1, rb.pages);
    const hello = rb
      ? `<div><div class="cy-sys">// система готова · ${nReady} ${pl(nReady, 'підручник', 'підручники', 'підручників')} · ${num(nPages)} сторінок</div>
          <h2>Привіт! Продовжимо <span>${esc(ACC[base(rb.slug)] || rb.subject)}</span>${window.MyBooks.grade ? '' : ` (${window.P8.gradeOf(rb).replace(" ", "\u00a0")})`}?<i class="cy-cur" aria-hidden="true"></i></h2>
          <p>${label(rb, rp) ? `Закладка на сторінці ${label(rb, rp)}.` : 'Закладка на початку книжки.'} Тези вже чекають поруч.</p>
          <div class="cy-bar" role="progressbar" aria-label="Прочитано" aria-valuemin="0" aria-valuemax="${rb.pages}" aria-valuenow="${rp}"><i style="width:${Math.round(rp / rb.pages * 100)}%"></i></div></div>
        <button class="cy-go" data-slug="${esc(rb.slug)}">Продовжити →</button>`
      : `<div><div class="cy-sys">// система готова · ${nReady} ${pl(nReady, 'підручник', 'підручники', 'підручників')} · ${num(nPages)} сторінок</div>
          <h2>Привіт! Обери <span>предмет</span><i class="cy-cur" aria-hidden="true"></i></h2>
          <p>Ліворуч сторінка підручника, праворуч короткі тези саме цієї сторінки.</p></div>
        <button class="cy-go" id="to-list">До предметів ↓</button>`;
    const isTeacher = !!window.isTeacher?.();
    const resume = b => { const last = store.get('last:' + b.slug); return last > 1 && label(b, last) ? `<span class="res">▶ с. ${label(b, last)}</span>` : ''; };
    const card = b => {
      const meta = ready(b)
        ? `<span>${grade ? '' : `${window.P8.gradeOf(b)} · `}${b.pages} с. · ${b.nopages ? 'конспект і тести' : 'тези'}</span>${b.demo ? '<span class="demo">демо</span>' : ''}${resume(b)}`
        : `<span>${esc(b.note || 'чекає на PDF')}</span>`;
      return `<button class="cy-card" data-slug="${esc(b.slug)}" ${ready(b) ? '' : 'disabled'}>
          <span class="cy-ico" aria-hidden="true">${EM(b.slug, 46) || ICON[base(b.slug)] || '📘'}</span>
          <span><b>${esc(window.P8.soft(b.subject))}</b><span class="cy-meta">${meta}</span></span>
          <span class="cy-arr" aria-hidden="true">→</span>
        </button>`;
    };
    card.res = resume;
    // усі книжки класу за групами предметів (клас вибрано кнопкою на головній, assets/mybooks.js)
    const allGroups = () => [...groups].map(([g, list]) => `
      <section class="cy-group" style="--n:${NEON[g] || '#00f0ff'}" aria-label="${esc(g)}">
        <h3>${esc(g)}</h3>
        <div class="cy-grid">${list.map(card).join('')}</div>
      </section>`).join('');
    app.innerHTML = `
      <main class="cy">
        <div class="cy-sky" aria-hidden="true"></div><div class="cy-floor" aria-hidden="true"></div>
        <div class="cy-wrap">
          <header class="cy-top">
            <img class="cy-logo" src="assets/icons/logo.svg" alt="" width="40" height="40">
            <h1>Підручники</h1>
            <span class="cy-lv">${grade ? `${grade} клас` : '1–11 класи'}</span>
            <button class="cy-teacher-btn ${isTeacher ? 'authorized' : ''}" id="btn-teacher-top" type="button" title="${isTeacher ? 'Кабінет вчителя (авторизовано)' : 'Вхід для вчителя'}">
              <span class="t-ico" aria-hidden="true">👩‍🏫</span>
              <span class="t-txt">${isTeacher ? 'Вчитель ✓' : 'Вхід для вчителя'}</span>
            </button>
            <button type="button" class="cy-game-btn" id="cy-game" title="Гра «Нічна бібліотека»${gameBest() ? ` · твої очки: ${gameBest()}` : ''}">
              <span class="g-ico" aria-hidden="true">🎮</span><span class="t-txt">Гра</span>
            </button>
            ${window.Social ? window.Social.html() : ''}
            ${window.Pwa ? window.Pwa.headBtn() : ''}
            <span class="cy-me" aria-hidden="true">${grade || '1–11'}</span>
          </header>
          ${window.MyBooks.bannerHtml()}
          <!-- головне: «Продовжити» (2 колонки) + серія днів (1 колонка) -->
          <div class="cy-lead">
            <section class="cy-hello">${hello}</section>
            ${window.Progress ? window.Progress.html() : ''}
          </div>

          <!-- 4 ключові розділи контролю знань (хаби) -->
          <section class="cy-hubs" aria-label="Розділи оцінювання та контролю знань">
            <div class="cy-hubs-grid">
              <button type="button" class="cy-hub-card active" data-hub="tests" style="--hub-c: #00f0ff;">
                <div class="cy-hub-head">
                  <span class="cy-hub-ico" aria-hidden="true">${EM('tests', 40)}</span>
                  <span class="cy-hub-badge ready">Активно</span>
                </div>
                <h4 class="cy-hub-title">Тести</h4>
                <p class="cy-hub-desc">12 інтерактивних запитань до кожної сторінки конспекту</p>
                <div class="cy-hub-foot">
                  <span>${grade ? window.P8.plural(mine.length, 'предмет', 'предмети', 'предметів') : '1–11 класи'}</span>
                  <span class="cy-arr" aria-hidden="true">→</span>
                </div>
              </button>

              <button type="button" class="cy-hub-card" data-hub="sr" style="--hub-c: #7dff4d;">
                <div class="cy-hub-head">
                  <span class="cy-hub-ico" aria-hidden="true">${EM('sr', 40)}</span>
                  <span class="cy-hub-badge ready">Активно</span>
                </div>
                <h4 class="cy-hub-title">Самостійні роботи (СР)</h4>
                <p class="cy-hub-desc">Тренувальні та діагностичні завдання за темами програми</p>
                <div class="cy-hub-foot">
                  <span>Завдання та PDF</span>
                  <span class="cy-arr" aria-hidden="true">→</span>
                </div>
              </button>

              <button type="button" class="cy-hub-card" data-hub="kr" style="--hub-c: #ff2bd6;">
                <div class="cy-hub-head">
                  <span class="cy-hub-ico" aria-hidden="true">${EM('kr', 40)}</span>
                  <span class="cy-hub-badge ready">Активно</span>
                </div>
                <h4 class="cy-hub-title">Контрольні роботи (КР)</h4>
                <p class="cy-hub-desc">Тематичні та семестрові зрізи знань для оцінювання</p>
                <div class="cy-hub-foot">
                  <span>Оцінювання</span>
                  <span class="cy-arr" aria-hidden="true">→</span>
                </div>
              </button>

              <button type="button" class="cy-hub-card" data-hub="exams" style="--hub-c: #ffe14d;">
                <div class="cy-hub-head">
                  <span class="cy-hub-ico" aria-hidden="true">${EM('exams', 40)}</span>
                  <span class="cy-hub-badge ready">Активно</span>
                </div>
                <h4 class="cy-hub-title">Екзамени</h4>
                <p class="cy-hub-desc">Підсумкова річна атестація та комплексні зрізи</p>
                <div class="cy-hub-foot">
                  <span>Підсумкові зрізи</span>
                  <span class="cy-arr" aria-hidden="true">→</span>
                </div>
              </button>

              ${window.Marks ? window.Marks.hubCard() : ''}

              <!-- Банк помилок: колір — з активної теми (CSS-змінні), лічильник оновлює quiz.js (MistakeBank) -->
              <button type="button" class="cy-hub-card hub-mistakes" data-hub="mistakes">
                <div class="cy-hub-head">
                  <span class="cy-hub-ico" aria-hidden="true">${EM('mistakes', 40)}</span>
                  <span class="cy-hub-badge mb-badge${window.MistakeBank?.count() ? ' has' : ''}" data-mistakes-badge>${window.MistakeBank?.badgeText() || 'Порожньо'}</span>
                </div>
                <h4 class="cy-hub-title">Банк помилок</h4>
                <p class="cy-hub-desc">Питання, у яких ви помилились, — повторюйте, доки не відповісте правильно</p>
                <div class="cy-hub-foot">
                  <span data-mistakes-foot>${window.MistakeBank?.footText() || 'Помилок поки немає'}</span>
                  <span class="cy-arr" aria-hidden="true">→</span>
                </div>
              </button>
            </div>
          </section>

          <!-- 🎮 гра «Нічна бібліотека» (assets/game.js вантажиться лише при відкритті) -->

          <!-- «Мій клас» і взимку «Зимова шухляда» — парою -->
          <div class="cy-pair">
            ${window.Classroom ? window.Classroom.homeHtml() : ''}
            ${window.Xmas?.homeHtml?.() || ''}
          </div>

          <!-- пошук — одразу над книжками -->
          ${window.Search ? window.Search.html() : ''}

          ${window.MyBooks.homeHtml(all, card, allGroups, every)}
          <footer class="cy-foot">© ${new Date().getFullYear()} «Мій підручник» · Усі права захищено.
            Тексти й ілюстрації підручників належать їхнім авторам і видавництвам.</footer>
        </div>
      </main>`;
    app.querySelectorAll('.cy-card[data-slug]:not([disabled]), .cy-go[data-slug]').forEach(el =>
      el.addEventListener('click', () => openBook(el.dataset.slug)));
    document.getElementById('to-list')?.addEventListener('click', () => document.getElementById('list').scrollIntoView({ behavior: 'smooth' }));
    document.getElementById('btn-teacher-top')?.addEventListener('click', () => window.TeacherAuth?.openAuthModal());
    window.Classroom?.onHome();   // «👥 Мій клас» + надіслати вчителю свіжий підсумок (assets/classroom.js)
    document.getElementById('cy-game')?.addEventListener('click', openGame);
    app.querySelector('.xd-open')?.addEventListener('click', () => window.Xmas.openDrawers(state.books.subjects, openBook));   // «Зимова шухляда» (xmas.js)
    app.querySelectorAll('.cy-hub-card').forEach(card => {
      const hub = card.dataset.hub;
      card.addEventListener('click', async () => {
        if (['tests', 'sr', 'kr', 'exams'].includes(hub) && !await window.MyBooks.need()) return;
        if (hub === 'sr') window.Works?.work('sr', window.MyBooks.only(window.P8.allBooks(state.books)));
        else if (hub === 'kr') window.Works?.work('kr', window.MyBooks.only(window.P8.allBooks(state.books)));
        else if (hub === 'exams') window.Works?.exams(window.MyBooks.only(window.P8.allBooks(state.books)));
        else if (hub === 'mistakes') window.Quiz?.openMistakesChooser();
        else if (hub === 'marks') window.Marks?.openList(window.P8.allBooks(state.books), (slug, page) => openBook(slug, page));
        else window.TeacherAuth?.openHubModal(hub);
      });
    });
  }

  // вибрали книжки в шестерні — перемальовуємо головну
  addEventListener('p8:books', e => {
    if (parseHash() || !state.books) return;
    const y = scrollY; renderHome(); scrollTo(0, y);
    if (e.detail?.scroll) requestAnimationFrame(() => document.getElementById('list')?.scrollIntoView({ block: 'start' }));
  });

  /* ---------- 🎮 Гра ---------- */
  function gameBest() {   // сума найкращих очок за всі етапи гри
    try { return Object.values(JSON.parse(localStorage.getItem('p8:game'))?.prog || {}).flat().reduce((a, v) => a + (v || 0), 0); } catch { return 0; }
  }
  let gameLoading = null;
  function openGame() {
    gameLoading ??= window.Game ? Promise.resolve() : new Promise((ok, fail) => {
      const s = document.createElement('script');
      s.src = `assets/game.js?v=${document.querySelector('script[src*="app.js?v="]')?.src.split('v=')[1] || '1'}`;
      s.onload = ok; s.onerror = () => { gameLoading = null; fail(); };
      document.head.appendChild(s);
    });
    gameLoading.then(() => {
      window.Game.onClose = () => { const el = document.getElementById('cy-game'); if (el && gameBest()) el.title = `Гра «Нічна бібліотека» · твої очки: ${gameBest()}`; };
      window.Game.open();
    }, () => window.P8?.say('Не вдалося завантажити гру — перевір інтернет і спробуй ще раз.'));
  }

  /* ---------- Читалка ---------- */
  let openSeq = 0;
  let homeY = 0;   // де була прокручена головна — туди ж і повертаємо після книжки
  const jump = y => scrollTo({ top: y, behavior: 'instant' });
  const backHome = () => { state.book = null; renderHome(); jump(homeY); };
  async function openBook(slug, page) {
    if (document.querySelector('.cy-wrap')) homeY = scrollY;
    const b = window.P8.allBooks(state.books).find(x => x.slug === slug);
    if (!b || !ready(b)) { go(); renderHome(); return; }
    state.book = b; state.texts = null;
    state.page = Math.min(Math.max(page || store.get('last:' + slug) || 1, 1), b.pages);
    const my = ++openSeq;   // швидко перейшли в інший підручник — тези цього вже не потрібні
    let theses = {}, offline = false;
    try { theses = (await getJSON(`${window.P8.dir(slug)}/theses.json`)).pages || {}; }
    catch { offline = !navigator.onLine; }   // без інтернету й не збережено — скажемо про це чесно
    if (my !== openSeq || state.book !== b) return;
    state.theses = theses; state.thesesOffline = offline;
    renderReader();
    jump(0);   // книжка відкривається з початку сторінки (раніше лишалась прокрутка головної — і відкривався самий низ)
  }

  function renderReader() {
    const b = state.book;
    const isTeacher = !!window.isTeacher?.();
    document.title = `${b.subject} · ${window.P8.gradeOf(b)}`;
    app.innerHTML = `
      <div class="reader${b.nopages ? ' nopages' : ''}" style="--n:${NEON[b.group] || '#00f0ff'}">
        <div class="cy-sky" aria-hidden="true"></div>
        <header class="bar">
          <button class="back" id="back" title="До списку предметів">← Предмети</button>
          <div class="title"><span class="dot"></span><b>${esc(b.title || b.subject)}</b></div>
          ${window.Search?.readerHtml ? window.Search.readerHtml(b) : ''}
          <button class="cy-teacher-btn compact ${isTeacher ? 'authorized' : ''}" id="btn-teacher-reader" type="button" title="${isTeacher ? 'Кабінет вчителя (авторизовано)' : 'Вхід для вчителя'}">
            <span class="t-ico" aria-hidden="true">👩‍🏫</span>
            <span class="t-txt">${isTeacher ? 'Вчитель ✓' : 'Вчитель'}</span>
          </button>
          <nav class="pager" aria-label="Сторінки">
            <button id="prev" aria-label="Попередня сторінка">‹</button>
            <input id="pnum" type="text" inputmode="numeric" aria-label="Номер сторінки, як надруковано в підручнику">
            ${b.part2 ? '<button class="of part" id="part" type="button"></button>' : `<span class="of">з ${lastLabel(b)}</span>`}
            <button id="next" aria-label="Наступна сторінка">›</button>
          </nav>
        </header>
        <div class="split">
          <section class="stage" id="stage" aria-label="Сторінка підручника">
            <div class="stage-scroll" id="stagescroll"><div class="sheet" id="sheet"><img id="img" alt="">${window.PageTr?.markup(b) || ''}</div></div>
            <button class="hit l" id="hitl" aria-label="Попередня сторінка"></button>
            <button class="hit r" id="hitr" aria-label="Наступна сторінка"></button>
            <div class="stage-tools">
              <button class="zoom-nav" id="zprev" type="button" aria-label="Попередня сторінка">‹</button>
              <button class="zoom-nav" id="znext" type="button" aria-label="Наступна сторінка">›</button>
              <button id="zoom" type="button" aria-pressed="false" title="Збільшити сторінку">
              <svg class="zoom-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.4 15.4 21 21M7.5 10.5h6"/><path class="zoom-plus" d="M10.5 7.5v6"/></svg>
              <span class="zoom-txt">Збільшити</span></button>${window.PageTr?.button(b) || ''}</div>
          </section>
          <aside class="notebook" id="notes" aria-label="Конспект сторінки">
            <button class="nb-toggle" id="nbtoggle" aria-controls="nbbody"><i aria-hidden="true">‹</i><span>Конспект</span></button>
            <div id="nbbody" aria-live="polite"></div>
          </aside>
        </div>
      </div>`;
    const $ = id => document.getElementById(id);
    $('back').onclick = () => { if (history.state?.p8book) history.back(); else { go(); backHome(); } };
    $('btn-teacher-reader')?.addEventListener('click', () => window.TeacherAuth?.openAuthModal());
    $('prev').onclick = $('hitl').onclick = $('zprev').onclick = () => turn(-1);
    $('next').onclick = $('hitr').onclick = $('znext').onclick = () => turn(1);
    $('pnum').onchange = e => { const v = e.target.value, x = parseInt(v, 10), two = b.part2 && (/ч/i.test(v) ? /ч\D*2/i.test(v) : state.page >= b.part2);
      show(Number.isFinite(x) ? (two ? x + b.part2 - 1 : fromLabel(b, x)) : state.page, 0); };
    // конспект: згорнути/розгорнути (лишається смужка-поле, по якій його відкривають знову) і розмір шрифту
    $('nbtoggle').onclick = () => { store.set('nbClosed', !store.get('nbClosed')); applyNotebook(); };
    $('notes').addEventListener('click', e => {
      const btn = e.target.closest('[data-fs]');
      if (!btn) return;
      const i = Math.min(Math.max(fsIndex() + +btn.dataset.fs, 0), FS.length - 1);
      store.set('nbFont', FS[i]);
      applyNotebook();
    });
    applyNotebook();
    $('zoom').onclick = () => {
      const z = $('stage').classList.toggle('zoom');
      const btn = $('zoom');
      btn.querySelector('.zoom-txt').textContent = z ? 'Вмістити' : 'Збільшити';
      btn.title = z ? 'Вмістити сторінку в екран' : 'Збільшити сторінку';
      btn.setAttribute('aria-pressed', String(z));
      btn.classList.toggle('on', z);
    };
    // зони гортання лежать над рамкою прокрутки — коліщатко над ними передаємо рамці, щоб збільшена сторінка гортались і там
    for (const h of [$('hitl'), $('hitr')]) h.addEventListener('wheel', e => {
      if (!$('stage').classList.contains('zoom')) return;
      e.preventDefault();
      $('stagescroll').scrollBy({ left: e.deltaX, top: e.deltaY * (e.deltaMode === 1 ? 40 : 1) });
    }, { passive: false });
    // свайп на телефоні
    let x0 = null, y0 = null;
    $('stage').addEventListener('touchstart', e => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
    $('stage').addEventListener('touchend', e => {
      if (x0 == null || $('stage').classList.contains('zoom')) return;
      const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) turn(dx < 0 ? 1 : -1);
      x0 = null;
    }, { passive: true });
    // сенсорний екран: дотик до сторінки — на весь екран, там двома пальцями збільшувати (assets/pageview.js)
    $('stage').addEventListener('click', e => {
      if (!matchMedia('(pointer: coarse)').matches || !window.PageView) return;
      if (e.target.closest('button, a, input, .stage-tools, .find-bar') || $('stage').classList.contains('zoom')) return;
      window.PageView.open({
        sheet: () => document.getElementById('sheet'),
        turn,
        label: () => `${b.subject} · с. ${label(b, state.page) || state.page}`,
      });
    });
    window.PageTr?.init(b);   // переклад сторінок (лише англійська, assets/translate.js)
    show(state.page, 0);
  }

  function turn(d) { show(state.page + d, d); }

  function fsIndex() { const i = FS.indexOf(store.get('nbFont')); return i < 0 ? FS.indexOf(1) : i; }

  // стан конспекту з localStorage → класи/атрибути; викликається після кожного renderNotes (кнопки A−/A+ перемальовуються)
  function applyNotebook() {
    const el = document.getElementById('notes');
    if (!el) return;
    const closed = !!store.get('nbClosed'), i = fsIndex();
    el.closest('.split').classList.toggle('nb-closed', closed);
    el.classList.toggle('closed', closed);
    el.style.setProperty('--nb-fs', FS[i]);
    const t = document.getElementById('nbtoggle');
    t.setAttribute('aria-expanded', String(!closed));
    t.title = closed ? 'Показати конспект' : 'Сховати конспект';
    t.setAttribute('aria-label', t.title);
    el.querySelectorAll('[data-fs]').forEach(b => { b.disabled = +b.dataset.fs < 0 ? i === 0 : i === FS.length - 1; });
    const pct = el.querySelector('.nb-font');
    if (pct) pct.title = `Шрифт конспекту: ${Math.round(FS[i] * 100)}%`;
  }

  function show(n, dir) {
    const b = state.book;
    n = Math.min(Math.max(n, 1), b.pages);
    const img = document.getElementById('img');
    if (!img) return;
    // перемикач «Анімації» (motion.js); без нього — системне «менше руху»
    const reduce = window.P8Motion ? !window.P8Motion.on : matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (dir && n !== state.page && img.complete && img.naturalWidth && !reduce) {
      // стара сторінка перегортається поверх нової
      document.querySelectorAll('.flip').forEach(f => f.remove());
      const flip = document.createElement('div');
      flip.className = 'flip ' + (dir > 0 ? 'next' : 'prev');
      flip.innerHTML = `<img src="${img.src}" alt="">`;
      document.getElementById('sheet').appendChild(flip);
      flip.addEventListener('animationend', () => flip.remove());
    }
    // нова сторінка у збільшеному режимі — читаємо з початку (раніше лишалась прокрутка попередньої, часто з самого низу)
    const flipped = n !== state.page;
    if (flipped) document.getElementById('stagescroll')?.scrollTo(0, 0);
    state.page = n;
    img.src = pageUrl(b.slug, n);
    const lb = label(b, n);
    img.alt = `${b.subject}, сторінка ${lb || n}`;
    window.PageTr?.show(b, n);
    const pn = document.getElementById('pnum');
    pn.value = short(lb);
    const pt = document.getElementById('part');
    if (pt) {   // підручник із двох частин: яка зараз і перехід до іншої
      const second = n >= b.part2;
      pt.textContent = `ч. ${second ? 2 : 1} ⇄`;
      pt.title = second ? 'Перейти до частини 1' : 'Перейти до частини 2';
      pt.setAttribute('aria-label', `Частина ${second ? 2 : 1}. ${pt.title}`);
      pt.onclick = () => show(second ? 1 : b.part2, 0);
    }
    pn.placeholder = lb ? '' : 'обкл.';
    document.getElementById('prev').disabled = document.getElementById('zprev').disabled = n <= 1;
    document.getElementById('next').disabled = document.getElementById('znext').disabled = n >= b.pages;
    store.set('last:' + b.slug, n);
    window.Progress?.page(b.slug, n);   // ≥ 8 с на сторінці → «прочитано» (assets/progress.js)
    store.set('recent', b.slug);
    go(b.slug, n);
    renderNotes();
    // телефон: гортали, читаючи конспект, — конспект нової сторінки показуємо з його початку, а не з середини
    if (flipped) {
      const gap = document.getElementById('notes').getBoundingClientRect().top - (document.querySelector('.bar')?.getBoundingClientRect().bottom || 0);
      if (gap < 0) jump(Math.max(0, scrollY + gap));
    }
    window.Find?.onPage(b, n);   // перейшли з пошуку — підсвітити знайдене на сторінці (assets/find.js)
    window.PageView?.refresh();  // відкрито на весь екран — показати нову сторінку і там
    // наперед — сусідні сторінки (гортання без очікування); з «Економією трафіку» телефона — не вантажимо зайвого
    if (!navigator.connection?.saveData) for (const k of [n + 1, n + 2, n - 1]) if (k >= 1 && k <= b.pages) new Image().src = pageUrl(b.slug, k);
  }

  function renderNotes() {
    window.Speech?.stop();   // нова сторінка — старий конспект більше не читаємо
    const el = document.getElementById('nbbody');
    const n = state.page, t = state.theses[String(n)], lb = label(state.book, n);
    let html = `<div class="nb-page${lb.includes("–") ? " wide" : ""}" aria-label="Сторінка ${lb || n}">${short(lb) || '·'}</div>`;
    const font = `<span class="nb-font" role="group" aria-label="Розмір шрифту конспекту">
        <button data-fs="-1" aria-label="Зменшити шрифт конспекту">A−</button><button data-fs="1" aria-label="Збільшити шрифт конспекту">A+</button></span>`;
    // 🔊 «Слухати» — читає конспект уголос (assets/speech.js); лише коли на сторінці є тези
    const speak = window.Speech && t
      ? `<button type="button" class="nb-tts" id="btn-tts" aria-pressed="false" title="Прочитати конспект уголос"><span class="tts-ico" aria-hidden="true">🔊</span> <span class="tts-txt">Слухати</span></button>`
      : '';
    // «Знайшли помилку?» — готовий текст про цю сторінку + перехід у гілку чату (assets/social.js)
    const report = window.Social?.report
      ? `<button type="button" class="nb-margin-quiz nb-mb" id="btn-report" title="Знайшли помилку в тезах? Напишіть нам"
           aria-label="Повідомити про помилку в тезах цієї сторінки"><span class="nb-mq-ico" aria-hidden="true">${EM('report', 26) || '⚠️'}</span><span class="nb-mq-txt">ПОМИЛКА</span></button>`
      : '';
    // ⭐ закладка й 📝 нотатка (assets/marks.js)
    const marks = window.Marks ? window.Marks.head(state.book.slug, n) : '';
    // ліві поля: ⚡ ТЕСТ, ☆ закладка, 📝 нотатка, 📥 офлайн, ⚠️ помилка — один стовпчик кнопок
    const quiz = t && window.Quiz?.hasQuestions(t, state.book, state.page)
      ? `<button class="nb-margin-quiz" id="btn-quiz-launch" type="button" aria-label="Пройти тест до сторінки (12 питань)" title="Пройти тест (12 питань)">
          <span class="nb-mq-ico" aria-hidden="true">${EM('tests', 26) || '⚡'}</span>
          <span class="nb-mq-txt">ТЕСТ</span>
          <span class="nb-mq-cnt">12</span>
        </button>` : '';
    const side = quiz + (window.Marks?.marginBtn(state.book.slug, n) || '') + (state.book.nopages ? '' : window.Offline?.marginBtn() || '') + report;
    if (side) html += `<div class="nb-margin">${side}</div>`;
    if (state.book.nopages) html += paperNote(state.book, lb);
    // блоки нотатки й збереження — одразу під рядком кнопок (відкриваються кнопками з полів)
    const extras = (window.Marks ? window.Marks.body(state.book.slug, n) : '') + (window.Offline ? window.Offline.html() : '');
    if (!t) {
      html += `<div class="nb-head">${font}${marks}</div>` + extras;
      html += state.thesesOffline
        ? `<div class="empty"><b>Немає інтернету</b><span>Конспект цього підручника ще не збережений у телефоні. Відкрий підручник один раз з інтернетом — і далі він працюватиме й без нього.</span></div>`
        : `<div class="empty"><b>Тез ще немає</b><span>Для сторінки ${lb || n} конспект ще не згенеровано. Сторінку можна читати зліва.</span></div>`;
    } else {
      html += `<div class="nb-head"><span class="nb-kind">${esc(KIND[t.kind] || 'Сторінка')}</span>${font}${speak}${marks}</div>`;
      html += extras;
      if (t.title) html += `<h2>${esc(t.title)}</h2>`;
      if (t.points?.length) html += `<ul class="points">${t.points.map(p => `<li>${esc(p)}</li>`).join('')}</ul>`;
      if (t.formulas?.length) html += `<h3>Формули</h3>${t.formulas.map(f => `<div class="formula">${esc(f)}</div>`).join(' ')}`;
      if (t.terms?.length) html += `<h3>Запам'ятай</h3><dl class="terms">${t.terms.map(x => `<div><dt>${esc(x.term)}</dt><dd>${esc(x.def)}</dd></div>`).join('')}</dl>`;
      if (t.example) html += `<h3>Приклад</h3><p class="example">${esc(t.example)}</p>`;
    }
    if (!state.book.nopages) html += `<details class="raw" id="raw"><summary>Текст сторінки</summary><pre id="rawtext">…</pre></details>`;
    el.innerHTML = html;
    window.PageTr?.notes(state.book, n, el);   // словничок сторінки (лише англійська)
    document.getElementById('notes').scrollTop = 0;
    applyNotebook();
    const triggerQuiz = () => {
      if (window.Quiz) {
        window.Quiz.open({
          book: state.book,
          page: state.page,
          pageLabel: lb || String(state.page),
          theses: state.theses,
          onNextPage: () => turn(1)
        });
      }
    };
    window.Marks?.bind(el, state.book, n, lb, t?.title);
    window.Offline?.paint(state.book);
    const offBtn = document.getElementById('btn-off'), offBox = document.getElementById('nb-off');
    if (offBtn && offBox) offBtn.onclick = () => {
      offBox.hidden = !offBox.hidden;
      offBtn.setAttribute('aria-expanded', String(!offBox.hidden));
      offBtn.classList.toggle('on', !offBox.hidden);
      if (!offBox.hidden) offBox.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    };
    document.getElementById('btn-quiz-launch')?.addEventListener('click', triggerQuiz);
    document.getElementById('btn-tts')?.addEventListener('click', e => window.Speech?.toggle(e.currentTarget, el));
    document.getElementById('btn-report')?.addEventListener('click', e => window.Social?.report({
      subject: state.book.subject, page: lb || String(state.page), title: t?.title || '', url: location.origin + location.pathname + location.hash, from: e.currentTarget,
    }));
    document.getElementById('raw')?.addEventListener('toggle', async e => {
      if (!e.target.open) return;
      try {
        state.texts ??= await getJSON(`${window.P8.dir(state.book.slug)}/text.json`);
        document.getElementById('rawtext').textContent = state.texts[String(state.page)] || '(на сторінці немає текстового шару — скан або малюнок)';
      } catch { document.getElementById('rawtext').textContent = 'Не вдалося завантажити текст сторінки.'; }
    });
  }

  document.addEventListener('keydown', e => {
    if (!state.book || !document.getElementById('img') || e.target.closest('input, textarea')) return;
    if (e.key === 'ArrowRight' || e.key === 'PageDown') { turn(1); e.preventDefault(); }
    else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { turn(-1); e.preventDefault(); }
    else if (e.key === 'Home') show(1, -1);
    else if (e.key === 'End') show(state.book.pages, 1);
  });

  function route() {
    const raw = location.hash.slice(1);
    if (raw === 'game') {   // пряме посилання на гру (з Telegram): прибираємо #game з адреси, щоб «Назад» не відкривав її знову
      history.replaceState(history.state, '', location.pathname + location.search);
      state.book = null; renderHome(); openGame();
      return;
    }
    if (['tests', 'sr', 'kr', 'exams', 'hub-tests', 'hub-sr', 'hub-kr', 'hub-exams'].includes(raw)) {
      state.book = null;
      renderHome();
      const k = raw.replace('hub-', '');
      if (!window.MyBooks.grade) { window.MyBooks.need().then(ok => ok && route()); return; }
      // прямі посилання на розділи (#sr, #kr, #exams) — ті самі вікна, що й картки на головній
      if (k === 'sr' || k === 'kr') window.Works?.work(k, window.MyBooks.only(window.P8.allBooks(state.books)));
      else if (k === 'exams') window.Works?.exams(window.MyBooks.only(window.P8.allBooks(state.books)));
      else window.TeacherAuth?.openHubModal(k);
      return;
    }
    const h = parseHash();
    // інша сторінка того самого підручника (пошук у шапці, «Назад» у браузері) — просто гортаємо,
    // не перемальовуючи читалку: лишаються запит пошуку, збільшення й анімація перегортання
    if (h && state.book?.slug === h.slug && h.page && document.getElementById('img')) {
      if (h.page !== state.page) show(h.page, Math.sign(h.page - state.page));
      return;
    }
    if (h) openBook(h.slug, h.page); else backHome();
  }

  getJSON(window.P8.BOOKS).then(data => { state.books = data; route(); })
    .catch(() => { app.innerHTML = '<p class="loading">Не вдалося завантажити список предметів (books.json). Оновіть сторінку.</p>'; });
  window.addEventListener('hashchange', () => { if (state.books) route(); });
})();
