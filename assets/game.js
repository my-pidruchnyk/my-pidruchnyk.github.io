/* 🎮 «Нічна бібліотека» — гра-платформер «Мого підручника».
   Маленька книжка біжить нічними полицями бібліотеки: збирає сторінки й зірки знань, стрибає на «Помилки»,
   «Клякси», павучків-«Нудьг» і «Шпаргалки», оминає щілини, чорнило й томи, що падають.
   Розділи — підручники обраного класу 1–11 (по одному на предмет), у кожному 8 етапів (відкриваються по черзі, щоразу довші й хитріші).
   Клас береться з «Моїх підручників» (MyBooks.grade), у меню гри його можна змінити; для 1–6 класів етапи легші (GRADE_EASE).
   Етап має дві половини; наприкінці кожної — питання з тез цього підручника («Знайко»): правильно — ще одне життя.
   По трасі розкидані літери «слова етапу» (термін із тез) — зібрав усі: +100 і життя.
   Траси однакові для всіх (зерно — предмет і номер етапу), тож рейтинг чесний: сума найкращих очок за всі етапи.
   Рейтинг — сервер server/src/index.js (/game/...), гравець записується ніком і областю; окремо за клас і разом за всі класи.
   Новий предмет чи клас у грі — додай slug і в GAME_SLUGS на сервері (tools/game_slugs.py).
   «Квиток етапу»: на старті сервер видає підписаний час початку, на фініші перевіряє, що етап тривав правдоподібно
   довго й очок не забагато, і дає підтвердження (d.proof). У рейтинг ідуть лише підтверджені результати.
   Якщо учень у класі вчителя (classroom.js, 'p8:class') — є ще вкладка «Мій клас».
   Після 4 етапів поспіль — картка «Перерва» (20 секунд відпочинку для очей).
   Узимку (window.Xmas.on) — «Моя ялинка»: 12 прикрас у фіксованих місцях (TOYS; для інших класів — toysFor), знайдена одразу висить на ялинці в меню (d.toys).
   Очок прикраси не дають, щоб рейтинг лишався чесним.
   Прогрес і значки — у localStorage 'p8:game'. Вантажиться лише коли гру відкрили (app.js → openGame).
   Вікно гри має клас .gm — backnav.js: «Назад» спершу ставить на паузу, вдруге — виходить. */
(() => {
  'use strict';
  // шрифт сайту й у грі: системний шрифт телефона часом без української «і» чи «є»
  let gfont = '';
  const GF = () => gfont ||= getComputedStyle(document.documentElement).getPropertyValue('--f-body').trim() || 'sans-serif';
  const P8 = window.P8;
  const KEY = 'p8:game';
  const H = 270;                       // висота світу в ігрових одиницях (ширина — за пропорцією екрана)
  const G = 1500, JUMP = 430, RUN = 150, HOLD = 0.22;
  const PARTS = 2, LEVELS = 8;                 // половин в етапі (питання після кожної) і етапів у розділі
  const partLen = n => 1250 + n * 150;          // довжина половини етапу: 1-й етап коротший, 8-й — найдовший
  // складність розділу (додається до складності етапу): більше ворогів, пасток і ширші щілини
  const HARD = { mystetstvo: -0.3, tekhnolohii: -0.3, zdorovia: -0.3,
    'ukr-lit': 0, 'zar-lit': 0, hromadianska: 0, pravoznavstvo: 0, heohrafiia: 0,
    'ukr-mova': 0.3, english: 0.3, biolohiia: 0.3, 'istoriia-ukr': 0.3, vsesvitnia: 0.3, astronomiia: 0.3, pidpryiemnytstvo: 0.3, ekonomika: 0.3, informatyka: 0.3,
    fizyka: 0.6, khimiia: 0.6, algebra: 0.9, geometria: 0.9,
    // предмети інших класів
    dyzain: -0.3, etyka: -0.3, bukvar: 0, chytannia: 0, yads: 0, pryroda: 0, istoriia: 0.3, zakhyst: 0.3, matematyka: 0.9 };
  // молодшим — легше: наскільки складнішає кожен наступний етап і скільки відняти від складності розділу
  const GRADE_EASE = g => g <= 2 ? [0.14, 0.5] : g <= 4 ? [0.2, 0.35] : g <= 6 ? [0.25, 0.15] : [0.3, 0];
  const HARD_NAME = { '-0.3': [1, 'легкий'], 0: [2, 'нескладний'], 0.3: [3, 'середній'], 0.6: [4, 'складний'], 0.9: [5, 'найскладніший'] };
  const meter = k => `<span class="gm-hard" data-k="${k}"><i></i><i></i><i></i><i></i><i></i></span>`;
  const hardTag = slug => { const [k, name] = HARD_NAME[hardOf(slug)]; return meter(k) + name; };
  // «папки» меню: розділи, згруповані за складністю
  const FOLDERS = [[-0.3, 'Легкі'], [0, 'Нескладні'], [0.3, 'Середні'], [0.6, 'Складні'], [0.9, 'Найскладніші']];
  const gradeOfSlug = slug => +(slug.match(/-(\d+)$/)?.[1] || 8);
  const hardOf = slug => HARD[slug.replace(/-\d+$/, '')] ?? 0.3;
  const diffOf = (slug, n) => { const [st, off] = GRADE_EASE(gradeOfSlug(slug)); return Math.max(0, n * st + hardOf(slug) - off); };

  // ---------------------------------------------------------------- збереження
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
  const save = d => { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* приватний режим */ } };
  const BADGES = [
    ['first', '🏁', 'Перший етап', 'Пройти будь-який етап'],
    ['clean', '🛡', 'Без подряпини', 'Пройти етап, жодного разу не втративши життя'],
    ['word', '🔤', 'Слово етапу', 'Зібрати всі літери слова етапу'],
    ['hunter', '🎯', 'Мисливець на помилки', 'Перемогти 10 ворогів за один етап'],
    ['wise', '🦉', 'Знайко', 'Правильно відповісти на обидва питання етапу'],
    ['gold', '🔖', 'Золота закладка', 'Знайти золоту закладку'],
    ['sec1', '📗', 'Розділ пройдено', 'Пройти всі 8 етапів одного розділу'],
    ['sec5', '📚', 'П\'ять розділів', 'Пройти 5 розділів повністю'],
    ['sec18', '🏛', 'Уся бібліотека', 'Пройти всі розділи одного класу'],
    ['stars', '🌟', 'Зоряний учень', 'Зібрати 3 зірки в усіх етапах одного розділу'],
    ['k10', '💎', 'Десять тисяч', 'Набрати 10 000 очок разом'],
    ['lb', '🏆', 'У рейтингу', 'Записатися в рейтинг гравців'],
  ];
  // 🎄 прикраси: ключ, назва, розділ, етап (з нуля), вигляд і колір, місце на ялинці (SVG 200×230)
  const TOYS8 = [
    ['sova', 'Сова', 'mystetstvo', 0, 'owl', '#b98a5a', 100, 62], ['klubok', 'Клубок', 'tekhnolohii', 0, 'ball', '#ff7a59', 80, 88],
    ['yabluko', 'Яблуко', 'zdorovia', 0, 'apple', '#e23b4e', 121, 92], ['pero', 'Перо', 'ukr-lit', 0, 'feather', '#8fd3ff', 100, 113],
    ['dzvin', 'Дзвоник', 'english', 0, 'bell', '#ffcf4a', 76, 122], ['hlobus', 'Глобус', 'heohrafiia', 0, 'globe', '#4aa8ff', 125, 123],
    ['lyst', 'Лист', 'ukr-mova', 0, 'letter', '#fff4d6', 82, 150], ['vertep', 'Зоря вертепу', 'istoriia-ukr', 0, 'star', '#ffb02e', 119, 150],
    ['metelyk', 'Метелик', 'biolohiia', 1, 'fly', '#c48bff', 57, 181], ['lampa', 'Лампочка', 'fizyka', 1, 'bulb', '#ffe566', 143, 181],
    ['kolba', 'Колба', 'khimiia', 1, 'flask', '#5ee0b0', 86, 180], ['kub', 'Кристал', 'geometria', 1, 'gem', '#7fe9ff', 114, 180],
  ];
  let TOYS = TOYS8;
  // в інших класах ті самі 12 прикрас: де є такий самий предмет — там, решта — по черзі в розділах, де прикрас найменше
  function toysFor(list) {
    if (list.some(b => b.slug === 'mystetstvo')) return TOYS8;
    const cnt = new Map(list.map(b => [b.slug, 0])), out = [], rest = [];
    const put = (t, slug) => { const n = cnt.get(slug); cnt.set(slug, n + 1); out.push([t[0], t[1], slug, n, ...t.slice(4)]); };
    for (const t of TOYS8) {
      const same = list.find(b => b.slug.replace(/-\d+$/, '') === t[2] && !cnt.get(b.slug));
      if (same) put(t, same.slug); else rest.push(t);
    }
    for (const t of rest) put(t, [...cnt].sort((a, b) => a[1] - b[1])[0][0]);
    return TOYS8.map(t => out.find(o => o[0] === t[0]));
  }
  const REGIONS = ['Вінницька', 'Волинська', 'Дніпропетровська', 'Донецька', 'Житомирська', 'Закарпатська', 'Запорізька', 'Івано-Франківська',
    'Київська', 'Кіровоградська', 'Луганська', 'Львівська', 'Миколаївська', 'Одеська', 'Полтавська', 'Рівненська', 'Сумська', 'Тернопільська',
    'Харківська', 'Херсонська', 'Хмельницька', 'Черкаська', 'Чернівецька', 'Чернігівська', 'м. Київ', 'АР Крим'];
  const regName = r => /^(м\.|АР)/.test(r) ? r : r + ' обл.';
  const total = (d, g) => Object.entries(d.prog || {}).reduce((a, [slug, arr]) => g && gradeOfSlug(slug) !== g ? a : a + arr.reduce((x, y) => x + (y || 0), 0), 0);
  const fmt = n => Number(n || 0).toLocaleString('uk-UA');


  // ---------------------------------------------------------------- випадковість із зерном (траса дня однакова для всіх)
  function rng(seed) {
    let a = 0;
    for (const ch of String(seed)) a = (Math.imul(a ^ ch.charCodeAt(0), 2654435761) + 0x9e3779b9) | 0;
    return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const hash = n => { let x = Math.imul(n | 0, 2654435761) ^ 0x5bd1e995; x ^= x >>> 13; x = Math.imul(x, 0x27d4eb2d); return ((x ^ (x >>> 15)) >>> 0) / 4294967296; };

  // ---------------------------------------------------------------- розділи, питання й слово етапу з тез
  let books = null, all = null, grade = null;   // розділи обраного класу, усі книжки сайту, клас
  const GRADES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  const banks = new Map();
  async function getBooks() {
    // один розділ на предмет: книжки інших авторів (-m-8, -b-9, informatyka-b) у грі не повторюємо
    all ??= P8.allBooks(await (await fetch(P8.BOOKS)).json()).filter(b => b.pages && !/-[a-z](-\d+)?$/.test(b.slug));
    books = all.filter(b => (b.grade || 8) === grade);
    TOYS = toysFor(books);
    return books;
  }
  async function subjBank(b) {   // усі пари «термін — означення» підручника
    if (banks.has(b.slug)) return banks.get(b.slug);
    const pages = (await (await fetch(`${window.P8.dir(b.slug)}/theses.json`)).json()).pages || {};
    const items = [], seen = new Set();
    for (const tz of Object.values(pages)) for (const x of tz.terms || []) {
      const term = String(x.term || '').trim(), def = String(x.def || '').trim();
      if (!term || term.length > 40 || def.length < 15 || def.length > 170 || seen.has(term.toLowerCase()) || def.toLowerCase().includes(term.toLowerCase())) continue;   // відповідь не має бути в самому питанні
      seen.add(term.toLowerCase());
      items.push({ term, def });
    }
    banks.set(b.slug, items);
    return items;
  }
  async function stageData(b, n) {   // два питання й слово етапу — однакові для всіх
    let items = [];
    try { items = await subjBank(b); } catch { /* немає інтернету, а тези не збережені — граємо без питань */ }
    const r = rng(`q:${b.slug}:${n}`);
    const qs = [];
    if (items.length >= 6) {
      const pool = items.slice().sort(() => r() - 0.5);
      for (let k = 0; k < PARTS; k++) {
        const it = pool[k];
        const others = pool.slice(PARTS).filter(x => x.term !== it.term).sort(() => r() - 0.5).slice(0, 3).map(x => x.term);
        qs.push({ subject: b.subject, def: it.def, answer: it.term, options: [it.term, ...others].sort(() => r() - 0.5) });
      }
    }
    const words = items.filter(x => /^[A-Za-zА-ЯІЇЄҐа-яіїєґ]{4,8}$/.test(x.term));
    const w = words.length ? words[Math.floor(r() * words.length)] : { term: 'знання', def: 'те, що ти дізнаєшся, читаючи підручник' };
    return { qs, word: { ...w, subject: b.subject, up: w.term.toUpperCase() } };
  }

  // ---------------------------------------------------------------- траса
  function build(seed, word, diff, len) {
    const r = rng(seed);
    const rr = (a, b) => a + r() * (b - a);
    const L = { blocks: [], shelves: [], items: [], foes: [], hazards: [], springs: [], goals: [], end: 0 };
    let x = 0, top = 230;
    const letters = [...word];
    let li = 0;
    for (let s = 0; s < PARTS; s++) {
      const x0 = x, d = diff + s * 0.2;
      // спокійний початок етапу
      L.blocks.push({ x, y: top, w: 320, h: H - top + 40 });
      if (s === 0) for (let i = 0; i < 4; i++) L.items.push({ k: 'page', x: x + 140 + i * 24, y: top - 24 });
      x += 320;
      const letterAt = [];
      const per = Math.ceil(letters.length / PARTS);
      for (let i = 0; i < per && li + i < letters.length; i++) letterAt.push(x0 + 450 + (i + 0.5) * (len - 800) / per);
      let gold = false;
      while (x < x0 + len) {
        // подвійного стрибка немає: щілини такі, щоб їх брав один стрибок (≈120 одиниць з розгону)
        const gapBig = r() < 0.16 + 0.05 * d;
        let gw = 0;
        if (r() < 0.6) {
          gw = gapBig ? rr(78, 98) : rr(34, Math.min(74, 52 + 10 * d));
          x += gw;
        }
        let step = [0, 0, -20, 20, -40, 40][Math.floor(r() * 6)];
        if (gw > 66) step = Math.min(step, 0);   // через широку щілину — не вгору
        top = Math.max(170, Math.min(240, top + step));
        const w = rr(150, 330);
        const b = { x, y: top, w, h: H - top + 40 };
        L.blocks.push(b);
        const mid = x + w / 2;
        // вміст полиці
        const roll = r();
        if (roll < 0.34 + 0.1 * d) L.foes.push({ k: 'err', x: mid, y: top - 14, w: 16, h: 14, a: x + 10, b: x + w - 26, vx: -38 - 8 * d });
        else if (roll < 0.52 + 0.12 * d) L.foes.push({ k: 'blob', x: mid + 20, y: top - 14, w: 16, h: 14, a: x + 10, b: x + w - 26, vx: 0, t: r() * 2, ground: top });
        if (r() < 0.16 + 0.04 * d && w > 200) L.hazards.push({ k: 'ink', x: x + w * 0.3, y: top - 4, w: 34, h: 4 });
        if (r() < 0.13 + 0.05 * d) L.hazards.push({ k: 'tome', x: x + w * 0.62, y: -40, w: 26, h: 32, state: 0, vy: 0, t: 0 });
        if (r() < 0.12 + 0.06 * d && w > 180) L.foes.push({ k: 'spider', x: x + w * 0.75, y: 120, w: 16, h: 14, top: 30, lo: 100, hi: top - 34, t: r() * 6 });
        if (r() < 0.6) {
          const n = 3 + Math.floor(r() * 3), arc = r() < 0.5;
          for (let i = 0; i < n; i++) L.items.push({ k: 'page', x: x + 30 + i * 22, y: top - 22 - (arc ? Math.sin(i / (n - 1) * Math.PI) * 30 : 0) });
        }
        if (r() < 0.45) {
          const sy = top - rr(62, 80), sx = x + rr(20, Math.max(30, w - 110)), sw = rr(64, 120);
          L.shelves.push({ x: sx, y: sy, w: sw });
          const c = r();
          if (c < 0.18) L.items.push({ k: ['wings', 'lamp', 'clip'][Math.floor(r() * 3)], x: sx + sw / 2 - 8, y: sy - 22 });
          else if (c < 0.5) L.items.push({ k: 'star', x: sx + sw / 2 - 7, y: sy - 20 });
          else for (let i = 0; i < 3; i++) L.items.push({ k: 'page', x: sx + 10 + i * 20, y: sy - 18 });
          // золота закладка — високо: довгий стрибок із полиці
          if (!gold && r() < 0.35 && x > x0 + 600 && sy > 120) {
            gold = true;
            L.shelves.push({ x: sx + 10, y: sy - 62, w: 46 });
            L.items.push({ k: 'gold', x: sx + 26, y: sy - 86 });
          }
        }
        if (r() < 0.1 + 0.03 * d) L.springs.push({ x: x + w - 40, y: top - 10, w: 22, h: 10, t: 0 });
        while (letterAt.length && letterAt[0] < x + w) {
          const lx = Math.max(x + 20, Math.min(x + w - 20, letterAt.shift()));
          L.items.push({ k: 'letter', ch: letters[li], i: li, x: lx, y: top - 70 });
          li++;
        }
        x += w;
      }
      // кінець етапу: лампа-фінішна
      const fx = x + 30;
      top = Math.max(190, top);
      L.blocks.push({ x: x + 30, y: top, w: 260, h: H - top + 40 });
      while (li < letters.length && s === PARTS - 1) { L.items.push({ k: 'letter', ch: letters[li], i: li, x: fx + 30 + li * 4, y: top - 70 }); li++; }
      L.goals.push({ x: fx + 200, y: top - 56, w: 26, h: 56, stage: s, done: false });
      x = fx + 260;
    }
    L.end = x;
    for (const it of L.items) { it.w = it.w || 14; it.h = it.h || 16; it.bob = hash(it.x) * 6; }
    return L;
  }

  // ---------------------------------------------------------------- звук (короткі синтезовані сигнали)
  let ac = null;
  function beep(kind) {
    if (load().mute) return;
    try {
      ac ??= new (window.AudioContext || window.webkitAudioContext)();
      const now = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
      const S = { jump: [420, 640, .09, 'square', .05], coin: [880, 1320, .08, 'triangle', .07], stomp: [300, 120, .12, 'square', .07],
        hurt: [220, 70, .3, 'sawtooth', .07], power: [520, 1040, .35, 'triangle', .07], win: [660, 990, .5, 'triangle', .08], spring: [300, 900, .18, 'sine', .08] }[kind];
      if (!S) return;
      o.type = S[3]; o.frequency.setValueAtTime(S[0], now); o.frequency.exponentialRampToValueAtTime(S[1], now + S[2]);
      g.gain.setValueAtTime(S[4], now); g.gain.exponentialRampToValueAtTime(0.001, now + S[2]);
      o.connect(g).connect(ac.destination); o.start(now); o.stop(now + S[2] + 0.02);
    } catch { /* без звуку */ }
  }

  // ---------------------------------------------------------------- малювання персонажів і предметів
  // 🎄 новорічний вигляд (ті самі дати, що й на сайті — assets/xmas.js): шапка на книжці, сніг, гірлянди
  const XMAS = !!window.Xmas?.on;
  // прикраси малюємо тими самими контурами і на полотні (Path2D), і на ялинці в меню (SVG); коробка 20×20, центр 10,10
  const TOY_ART = {
    owl: ['M3 8C3 3 17 3 17 8V13C17 17 14 19 10 19S3 17 3 13Z', 'M7 9.5m-2.4 0a2.4 2.4 0 1 0 4.8 0a2.4 2.4 0 1 0-4.8 0M13 9.5m-2.4 0a2.4 2.4 0 1 0 4.8 0a2.4 2.4 0 1 0-4.8 0'],
    ball: ['M10 2.5a8 8 0 1 0 .01 0Z', 'M4 7.2C8 5.6 13 7 16.6 10.4L15.6 12C12 9 8 7.6 3.2 9ZM3 12C7 11 11 12.6 13.6 16.4L12 17.2C9.6 14 6.6 13.4 3.6 14Z'],
    apple: ['M10 6C6 3.4 2.6 6 2.8 10.4C3 15 6.4 19 10 17.6C13.6 19 17 15 17.2 10.4C17.4 6 14 3.4 10 6Z', 'M10 5.4C10 2.6 12 1.4 14.4 1.6C14.2 4 12.4 5.4 10 5.4Z'],
    feather: ['M17 2C8 2 3 8 4.4 15.6C12 16.4 17.6 11 17 2Z', 'M2.4 18.4L13.6 5.4L14.4 6.2L3.4 19.2Z'],
    bell: ['M10 2.4C5.8 2.4 5 6.4 4.8 9.6C4.6 12.4 3.4 13.6 2.4 15H17.6C16.6 13.6 15.4 12.4 15.2 9.6C15 6.4 14.2 2.4 10 2.4Z', 'M10 15.4m-2.4 1a2.4 2.4 0 1 0 4.8 0Z'],
    globe: ['M10 2.5a8 8 0 1 0 .01 0Z', 'M5 6C7.4 4.4 9.6 5.6 9 8C8.4 10 5.6 9.4 5.4 12C4 10.6 3.6 8 5 6ZM12 9.6C14.4 8.6 16.4 10 16 12.4C15.2 14.8 12.6 16 11.6 14C11 12.4 10.8 10.4 12 9.6Z'],
    letter: ['M2 4.6H18V16H2Z', 'M2 4.6L10 11.6L18 4.6L17 4L10 9.8L3 4ZM10 11.4m-1.8 1.4a1.8 1.8 0 1 0 3.6 0a1.8 1.8 0 1 0-3.6 0'],
    star: ['M10 1L12.2 6L17.4 4L15.2 9L19.4 12L14.4 13.2L14.6 18.6L10 15.6L5.4 18.6L5.6 13.2L.6 12L4.8 9L2.6 4L7.8 6Z', 'M10 7.2a3.2 3.2 0 1 0 .01 0Z'],
    fly: ['M9.4 10C7 3.6 1.6 3 1.8 7C2 10 5 11 7 11C4 12 4 16.4 7 16.6C9 16.6 9.6 13 10 11.4C10.4 13 11 16.6 13 16.6C16 16.4 16 12 13 11C15 11 18 10 18.2 7C18.4 3 13 3.6 10.6 10Z', 'M9.2 6H10.8V17H9.2Z'],
    bulb: ['M10 1.6C5.8 1.6 3.4 4.6 3.6 8C3.8 11 6.6 12 6.8 14.4H13.2C13.4 12 16.2 11 16.4 8C16.6 4.6 14.2 1.6 10 1.6Z', 'M7 15.2H13V17H7ZM8 17.6H12V19H8Z'],
    flask: ['M7.6 2H12.4V8L17.4 16C18 17.4 17.2 18.6 15.8 18.6H4.2C2.8 18.6 2 17.4 2.6 16L7.6 8Z', 'M6.6 2H13.4V3.6H6.6ZM5.8 13.4H14.2L15.6 16.2H4.4Z'],
    gem: ['M10 1.4L17.4 5.7V14.3L10 18.6L2.6 14.3V5.7Z', 'M10 5L14.2 7.5V12.5L10 15L5.8 12.5V7.5Z'],
  };
  const TOY_INK = { owl: '#fffbe9', feather: '#33658f', letter: '#d6495b', bell: '#a8671a', bulb: '#8b93a8', star: '#fff6d0', ball: '#ffd9cc', apple: '#5fbf5a', globe: '#8be08a', fly: '#5a2e8a', flask: '#eafff6', gem: '#eaffff' };
  const toyPaths = {};
  function drawToy(c, kind, col, x, y) {
    const p = toyPaths[kind] ??= TOY_ART[kind].map(d => new Path2D(d));
    c.save(); c.translate(x - 10, y - 10);
    c.fillStyle = col; c.fill(p[0]); c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 1; c.stroke(p[0]);
    c.fillStyle = TOY_INK[kind]; c.fill(p[1]); c.restore();
  }
  const toySvg = (t, x, y, k) => `<g transform="translate(${x - 10 * k} ${y - 10 * k}) scale(${k})"><path d="${TOY_ART[t[4]][0]}" fill="${t[5]}" stroke="#fff" stroke-opacity=".8" stroke-width=".9"/><path d="${TOY_ART[t[4]][1]}" fill="${TOY_INK[t[4]]}"/></g>`;
  const BULBS = ['#ff4d5e', '#ffd54a', '#4fe08a', '#5bb8ff'];
  const FLAKES = Array.from({ length: 70 }, (_, i) => ({ x: hash(i * 7 + 1) * 1000, y: hash(i * 13 + 5) * 300, v: 14 + hash(i * 3 + 2) * 30, r: 0.6 + hash(i * 5 + 9) * 1.5, d: 0.2 + hash(i * 11) * 0.8 }));
  const COL = { cover: '#2bb8a3', cover2: '#1d8a7a', pages: '#fff4d6', scarf: '#ff5a6e', wood: '#8a5631', wood2: '#b5793f', shelf: '#24160f' };
  const SPINES = ['#7d3c3c', '#3c5a7d', '#4f7d3c', '#7d6a3c', '#5b3c7d', '#3c7d77', '#8a5a2b', '#6b6f80'];
  function drawHero(c, p, t) {
    const run = p.ground && Math.abs(p.vx) > 10;
    const sq = p.squash || 0;
    const w = 16 * (1 + sq * 0.25), h = 20 * (1 - sq * 0.2);
    const x = p.x + 8 - w / 2, y = p.y + 20 - h;
    c.save();
    if (p.inv > 0 && Math.floor(t * 20) % 2) c.globalAlpha = 0.35;
    // ніжки
    c.fillStyle = '#1c2a3a';
    const k = run ? Math.sin(t * 22) * 3 : 0;
    c.fillRect(x + 3 + k, y + h - 1, 3, 4); c.fillRect(x + w - 6 - k, y + h - 1, 3, 4);
    // шарф-закладка, що тріпоче позаду
    c.strokeStyle = COL.scarf; c.lineWidth = 3; c.lineCap = 'round';
    const back = p.face > 0 ? x : x + w;
    c.beginPath(); c.moveTo(back, y + 7);
    for (let i = 1; i <= 4; i++) c.lineTo(back - p.face * i * 4, y + 7 + Math.sin(t * 14 + i) * 2 + i);
    c.stroke();
    // обкладинка й сторінки
    c.fillStyle = COL.pages; c.fillRect(x + (p.face > 0 ? 2 : -2), y + 1, w, h - 2);
    c.fillStyle = COL.cover; c.fillRect(x, y, w, h);
    c.fillStyle = COL.cover2; c.fillRect(p.face > 0 ? x : x + w - 3, y, 3, h);
    c.fillStyle = '#ffe9a8'; c.fillRect(x + 5, y + 14, w - 9, 2);
    // очі
    const ex = x + w / 2 + p.face * 2;
    c.fillStyle = '#fff'; c.beginPath(); c.arc(ex - 3, y + 7, 2.6, 0, 7); c.arc(ex + 3, y + 7, 2.6, 0, 7); c.fill();
    c.fillStyle = '#132'; c.beginPath(); c.arc(ex - 3 + p.face, y + 7.4, 1.3, 0, 7); c.arc(ex + 3 + p.face, y + 7.4, 1.3, 0, 7); c.fill();
    if (XMAS) {   // новорічна шапка: червоний ковпак, біле хутро й помпон, що гойдається на бігу
      const sw = Math.sin(t * (run ? 14 : 3)) * (run ? 2 : 1);
      const tipX = x + w / 2 - p.face * 9 + sw, tipY = y - 11;
      c.fillStyle = '#d62839';
      c.beginPath(); c.moveTo(x + 1, y + 1); c.quadraticCurveTo(x + w / 2, y - 9, tipX, tipY); c.lineTo(x + w - 1, y + 1); c.fill();
      c.fillStyle = '#fff'; c.fillRect(x - 1, y - 1, w + 2, 3.5);
      c.beginPath(); c.arc(tipX, tipY, 2.4, 0, 7); c.fill();
    }
    if (p.wings > 0) {   // крила-закладки
      c.fillStyle = 'rgba(255,255,255,.85)';
      const f = Math.sin(t * 30) * 4;
      c.beginPath(); c.moveTo(x + w / 2, y + 6); c.lineTo(x - 8, y - 2 + f); c.lineTo(x - 2, y + 10); c.fill();
      c.beginPath(); c.moveTo(x + w / 2, y + 6); c.lineTo(x + w + 8, y - 2 + f); c.lineTo(x + w + 2, y + 10); c.fill();
    }
    c.restore();
  }
  function drawItem(c, it, t) {
    const y = it.y + Math.sin(t * 3 + it.bob) * 2, x = it.x;
    if (it.k === 'page') {
      c.save(); c.translate(x + 7, y + 8); c.rotate(Math.sin(t * 2 + it.bob) * 0.15);
      c.fillStyle = '#fffbe9'; c.fillRect(-6, -8, 12, 16);
      c.fillStyle = '#9fb0c8'; for (let i = 0; i < 4; i++) c.fillRect(-4, -5 + i * 3.5, i === 3 ? 5 : 8, 1);
      c.restore();
    } else if (it.k === 'star') star(c, x + 7, y + 8, 8, '#ffd54a');
    else if (it.k === 'gold') {
      glow(c, x + 7, y + 10, 18, 'rgba(255,214,90,.45)');
      c.fillStyle = '#ffcc33'; c.beginPath(); c.moveTo(x + 2, y); c.lineTo(x + 12, y); c.lineTo(x + 12, y + 20); c.lineTo(x + 7, y + 15); c.lineTo(x + 2, y + 20); c.fill();
      c.fillStyle = '#fff3b0'; c.fillRect(x + 4, y + 2, 2, 12);
    } else if (it.k === 'toy') {   // ялинкова прикраса: сяйво й мотузочка
      glow(c, x + 10, y + 10, 24 + Math.sin(t * 4) * 2, 'rgba(255,240,200,.5)');
      c.strokeStyle = '#ffe9a8'; c.lineWidth = 1; c.beginPath(); c.arc(x + 10, y - 2, 2.4, 0, 7); c.stroke();
      drawToy(c, it.toy[4], it.toy[5], x + 10, y + 10);
    } else if (it.k === 'letter') {
      glow(c, x + 7, y + 8, 14, 'rgba(124,245,195,.35)');
      c.fillStyle = '#123a4a'; c.beginPath(); c.arc(x + 7, y + 8, 9, 0, 7); c.fill();
      c.strokeStyle = '#7cf5c3'; c.lineWidth = 1.5; c.stroke();
      c.fillStyle = '#eafff6'; c.font = 'bold 11px ' + GF(); c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(it.ch.toUpperCase(), x + 7, y + 8.5);
    } else powerIcon(c, it.k, x + 7, y + 8, t);
  }
  function powerIcon(c, k, x, y, t) {
    glow(c, x, y, 16, k === 'wings' ? 'rgba(170,220,255,.45)' : k === 'lamp' ? 'rgba(255,200,90,.5)' : 'rgba(200,170,255,.45)');
    if (k === 'wings') {
      c.fillStyle = '#eaf6ff';
      const f = Math.sin(t * 8) * 2;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x - 9, y - 6 + f); c.lineTo(x - 4, y + 5); c.fill();
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + 9, y - 6 + f); c.lineTo(x + 4, y + 5); c.fill();
      c.fillStyle = COL.scarf; c.fillRect(x - 1.5, y - 3, 3, 9);
    } else if (k === 'lamp') {
      c.fillStyle = '#5a4630'; c.fillRect(x - 1, y + 2, 2, 6); c.fillRect(x - 5, y + 7, 10, 2);
      c.fillStyle = '#ffcf5a'; c.beginPath(); c.moveTo(x - 7, y + 2); c.lineTo(x + 7, y + 2); c.lineTo(x + 4, y - 6); c.lineTo(x - 4, y - 6); c.fill();
      c.fillStyle = '#fff6c9'; c.fillRect(x - 2, y + 1, 4, 2);
    } else {   // скріпка-магніт
      c.strokeStyle = '#d7d2ff'; c.lineWidth = 2; c.lineCap = 'round';
      c.beginPath(); c.moveTo(x - 3, y + 7); c.lineTo(x - 3, y - 5); c.arc(x, y - 5, 3, Math.PI, 0); c.lineTo(x + 3, y + 5); c.arc(x + 1, y + 5, 2, 0, Math.PI); c.lineTo(x - 1, y - 3); c.stroke();
    }
  }
  function star(c, x, y, r, col) {
    glow(c, x, y, r * 2.2, 'rgba(255,214,80,.35)');
    c.fillStyle = col; c.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.45 : r; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
    c.fill();
  }
  const glowCache = new Map();
  function glow(c, x, y, r, col) {
    let g = glowCache.get(col);
    if (!g) {
      g = document.createElement('canvas'); g.width = g.height = 64;
      const gc = g.getContext('2d'), gr = gc.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)'); gc.fillStyle = gr; gc.fillRect(0, 0, 64, 64);
      glowCache.set(col, g);
    }
    c.drawImage(g, x - r, y - r, r * 2, r * 2);
  }
  function eyes(c, x, y, look, sleepy) {
    c.fillStyle = '#fff'; c.beginPath(); c.arc(x - 3, y, 2.4, 0, 7); c.arc(x + 3, y, 2.4, 0, 7); c.fill();
    c.fillStyle = '#111'; c.beginPath(); c.arc(x - 3 + look, y + (sleepy ? 1 : 0.3), 1.2, 0, 7); c.arc(x + 3 + look, y + (sleepy ? 1 : 0.3), 1.2, 0, 7); c.fill();
    if (sleepy) { c.fillStyle = '#5b5f73'; c.fillRect(x - 6, y - 3, 5, 2); c.fillRect(x + 1, y - 3, 5, 2); }
  }
  function drawFoe(c, f, t) {
    const look = f.vx < 0 ? -1 : 1;
    if (f.k === 'err') {   // «Помилка» — червоне закреслення на ніжках
      const wob = Math.sin(t * 10 + f.x) * 1.5;
      c.strokeStyle = '#ff4d5e'; c.lineWidth = 4; c.lineCap = 'round';
      c.beginPath(); c.moveTo(f.x + 1, f.y + 1 + wob); c.lineTo(f.x + 15, f.y + 13); c.moveTo(f.x + 15, f.y + 1 - wob); c.lineTo(f.x + 1, f.y + 13); c.stroke();
      eyes(c, f.x + 8, f.y + 3, look, false);
    } else if (f.k === 'blob') {   // «Клякса»
      c.fillStyle = '#2a1b4a';
      c.beginPath(); c.ellipse(f.x + 8, f.y + 9, 9, 7 + Math.sin(t * 8) * 0.8, 0, 0, 7); c.fill();
      c.strokeStyle = '#8f7cff'; c.lineWidth = 1.2; c.stroke();   // світлий контур — щоб не зливалась із темним фоном
      c.beginPath(); c.arc(f.x + 1, f.y + 13, 2.5, 0, 7); c.arc(f.x + 15, f.y + 12, 2, 0, 7); c.fill();
      c.fillStyle = 'rgba(160,140,255,.5)'; c.beginPath(); c.arc(f.x + 4, f.y + 5, 1.6, 0, 7); c.fill();
      eyes(c, f.x + 8, f.y + 7, look, false);
    } else if (f.k === 'spider') {   // павучок-«Нудьга» на павутинці
      c.strokeStyle = 'rgba(220,220,240,.45)'; c.lineWidth = 1; c.beginPath(); c.moveTo(f.x + 8, f.top); c.lineTo(f.x + 8, f.y); c.stroke();
      c.strokeStyle = '#6b6f80'; c.lineWidth = 1.5;
      for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(f.x + 3, f.y + 6 + i * 2); c.lineTo(f.x - 3, f.y + 4 + i * 4); c.moveTo(f.x + 13, f.y + 6 + i * 2); c.lineTo(f.x + 19, f.y + 4 + i * 4); c.stroke(); }
      c.fillStyle = '#8a8fa6'; c.beginPath(); c.arc(f.x + 8, f.y + 8, 7, 0, 7); c.fill();
      eyes(c, f.x + 8, f.y + 8, 0, true);
    } else if (f.k === 'plane') {   // «Шпаргалка» — паперовий літачок
      c.fillStyle = '#f4f0e2';
      c.beginPath(); c.moveTo(f.x, f.y + 7); c.lineTo(f.x + 20, f.y); c.lineTo(f.x + 14, f.y + 13); c.closePath(); c.fill();
      c.fillStyle = '#c9c3ad'; c.beginPath(); c.moveTo(f.x, f.y + 7); c.lineTo(f.x + 14, f.y + 13); c.lineTo(f.x + 11, f.y + 8); c.fill();
      c.fillStyle = '#9aa3b8'; c.fillRect(f.x + 8, f.y + 4, 7, 1); c.fillRect(f.x + 8, f.y + 6, 5, 1);
      eyes(c, f.x + 12, f.y + 3, -1, false);
    }
  }
  function drawHazard(c, h, t) {
    if (h.k === 'ink') {
      c.fillStyle = '#1b1030'; c.beginPath(); c.ellipse(h.x + h.w / 2, h.y + 3, h.w / 2 + 3, 4, 0, 0, 7); c.fill();
      c.fillStyle = 'rgba(150,120,255,.55)'; c.fillRect(h.x + 6 + Math.sin(t * 2) * 3, h.y + 1, 6, 1);
    } else if (h.k === 'tome') {
      const sh = h.state === 1 ? Math.sin(t * 60) * 1.5 : 0;
      c.fillStyle = '#5a2a2a'; c.fillRect(h.x + sh, h.y, h.w, h.h);
      c.fillStyle = '#ead9b0'; c.fillRect(h.x + 3 + sh, h.y + 3, h.w - 3, 3);
      c.fillStyle = '#d4a645'; c.fillRect(h.x + 4 + sh, h.y + 12, h.w - 8, 2); c.fillRect(h.x + 4 + sh, h.y + 20, h.w - 8, 2);
    }
  }

  // ---------------------------------------------------------------- фон: полиці-силуети (один раз у прихований canvas)
  let bgTile = null;
  function makeBg() {
    const t = document.createElement('canvas'); t.width = 640; t.height = H;
    const c = t.getContext('2d');
    for (let row = 0; row < 5; row++) {
      const y = 28 + row * 50;
      c.fillStyle = '#1a1430'; c.fillRect(0, y + 34, 640, 6);
      let x = 0, i = row * 97;
      while (x < 640) {
        const w = 6 + hash(i) * 9, h = 20 + hash(i + 7) * 14;
        c.fillStyle = SPINES[Math.floor(hash(i + 3) * SPINES.length)];
        c.globalAlpha = 0.22; c.fillRect(x, y + 34 - h, w - 1, h);
        x += w + (hash(i + 11) < 0.08 ? 14 : 0); i++;
      }
      c.globalAlpha = 1;
    }
    return t;
  }

  // ---------------------------------------------------------------- гра
  let root = null, cv = null, cx = null, S = null, raf = 0, last = 0, acc = 0, scale = 1, W = 480, dpr = 1, offY = 0;
  const keys = { l: false, r: false, j: false };
  let jumpPressed = false;

  const MENU_SEC = { slug: 'menu', subject: '', color: '#5b3c7d' };
  function mix(a, b, k) {   // змішати два кольори #rrggbb
    const pa = [1, 3, 5].map(i => parseInt(a.slice(i, i + 2), 16)), pb = [1, 3, 5].map(i => parseInt(b.slice(i, i + 2), 16));
    return `rgb(${pa.map((v, i) => Math.round(v + (pb[i] - v) * k)).join(',')})`;
  }
  function newRun(sec = MENU_SEC, n = 0, data = null) {
    const word = data?.word?.up || 'ЗНАННЯ';
    const diff = diffOf(sec.slug, n);
    const L = build(`${sec.slug}:${n}`, word, diff, partLen(n));
    return {
      sec, n, data, diff, L, word, t: 0, state: 'play', stage: 0, score: 0, lives: 3, stomps: 0, right: 0, hurtStage: false, cleanStages: 0,
      sky: [mix('#0c0a24', sec.color, 0.16), mix('#1d1236', sec.color, 0.22)],
      got: new Array(word.length).fill(false), parts: [], floats: [], planeT: 3,
      p: { x: 60, y: 180, vx: 0, vy: 0, face: 1, ground: false, jumps: 0, hold: 0, coyote: 0, buf: 0, inv: 0, wings: 0, lamp: 0, clip: 0, squash: 0, safe: { x: 60, y: 180 } },
      cam: 0, gold: false,
    };
  }

  function resize() {
    if (!cv) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = root.clientWidth, h = root.clientHeight;
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    cv.style.width = w + 'px'; cv.style.height = h + 'px';
    // світ завжди не вужчий за 360 одиниць: на телефоні «стоячи» — смуга посередині, згори й знизу вільно (там кнопки)
    scale = Math.min(cv.height / H, cv.width / (cv.width < cv.height ? 250 : 360));   // «стоячи» — крупніше
    W = Math.min(cv.width / scale, H * 2.4);
    offY = Math.max(0, (cv.height / scale - H) * 0.32);
  }

  const solids = () => S.L.blocks;
  function hit(a, b) { return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y; }

  function addScore(n, x, y) {
    const v = n * (S.p.lamp > 0 ? 2 : 1);
    S.score += v;
    S.floats.push({ x, y, txt: '+' + v, t: 0.9 });
  }
  function burst(x, y, col, n = 8) { for (let i = 0; i < n; i++) S.parts.push({ x, y, vx: (Math.random() - 0.5) * 140, vy: -Math.random() * 140, t: 0.5 + Math.random() * 0.3, col }); }
  function hurt() {
    const p = S.p;
    if (p.inv > 0 || S.state !== 'play') return;
    S.lives--; S.hurtStage = true; p.inv = 1.6; p.vy = -260; beep('hurt');
    burst(p.x + 8, p.y + 10, '#ff5a6e', 10);
    if (S.lives <= 0) gameOver();
  }

  function step(dt) {
    const p = S.p, L = S.L;
    S.t += dt;
    // керування
    const dir = (keys.r ? 1 : 0) - (keys.l ? 1 : 0);
    const target = dir * RUN;
    p.vx += (target - p.vx) * Math.min(1, dt * (p.ground ? 14 : 7));
    if (dir) p.face = dir;
    if (jumpPressed) { p.buf = 0.12; jumpPressed = false; }
    p.buf = Math.max(0, p.buf - dt); p.coyote = Math.max(0, p.coyote - dt);
    if (p.buf > 0) {
      if (p.ground || p.coyote > 0) { p.vy = -JUMP; p.jumps = 1; p.hold = HOLD; p.buf = 0; p.coyote = 0; p.ground = false; beep('jump'); p.squash = -0.6; }
      else if (p.wings > 0) { p.vy = Math.min(p.vy, -230); p.buf = 0; }   // з крилами можна «махати» в повітрі
    }
    let g = G;
    if (keys.j && p.hold > 0 && p.vy < 0) { g = G * 0.35; p.hold -= dt; } else p.hold = 0;
    if (p.wings > 0) { g *= 0.45; if (keys.j) p.vy = Math.max(p.vy - 900 * dt, -200); }
    p.vy = Math.min(p.vy + g * dt, 520);
    p.squash += (0 - p.squash) * Math.min(1, dt * 10);
    // рух по X і зіткнення з полицями-блоками
    const box = { x: p.x, y: p.y, w: 16, h: 20 };
    box.x += p.vx * dt;
    if (box.x < S.cam - 2) { box.x = S.cam - 2; p.vx = 0; }
    for (const b of solids()) if (b.x < box.x + 40 && b.x + b.w > box.x - 40 && hit(box, b)) {
      box.x = p.vx > 0 ? b.x - box.w : b.x + b.w; p.vx = 0;
    }
    // рух по Y
    const wasGround = p.ground;
    p.ground = false;
    const prevBottom = box.y + box.h;
    box.y += p.vy * dt;
    for (const b of solids()) if (b.x < box.x + 40 && b.x + b.w > box.x - 40 && hit(box, b)) {
      if (p.vy > 0) { box.y = b.y - box.h; p.vy = 0; p.ground = true; p.safe = { x: Math.max(b.x + 4, Math.min(box.x, b.x + b.w - 20)), y: b.y - 20 }; }
      else { box.y = b.y + b.h; p.vy = 0; }
    }
    if (p.vy >= 0) for (const s of L.shelves) {   // полички «на один бік»: стрибаєш крізь них знизу
      if (box.x + box.w > s.x + 2 && box.x < s.x + s.w - 2 && prevBottom <= s.y + 1 && box.y + box.h >= s.y) { box.y = s.y - box.h; p.vy = 0; p.ground = true; }
    }
    if (p.ground && !wasGround) { p.squash = 0.7; p.jumps = 0; }
    if (!p.ground && wasGround) p.coyote = 0.08;
    p.x = box.x; p.y = box.y;
    if (p.y < 4 && p.vy < 0) { p.y = 4; p.vy = 0; }
    // впав у щілину
    if (p.y > H + 30) {
      if (S.state !== 'play') return;
      S.lives--; S.hurtStage = true; beep('hurt');
      if (S.lives <= 0) { gameOver(); return; }
      p.x = p.safe.x; p.y = p.safe.y - 4; p.vx = 0; p.vy = 0; p.inv = 1.6;
    }
    // таймери підсилень
    p.inv = Math.max(0, p.inv - dt); p.wings = Math.max(0, p.wings - dt); p.lamp = Math.max(0, p.lamp - dt); p.clip = Math.max(0, p.clip - dt);

    // предмети
    const pb = { x: p.x - 2, y: p.y - 2, w: 20, h: 24 };
    for (const it of L.items) {
      if (it.got) continue;
      if (p.clip > 0) {   // скріпка притягує сторінки й зірки
        const dx = p.x + 8 - (it.x + 7), dy = p.y + 10 - (it.y + 8), dd = Math.hypot(dx, dy);
        if (dd < 110 && (it.k === 'page' || it.k === 'star')) { it.x += dx / dd * 260 * dt; it.y += dy / dd * 260 * dt; }
      }
      if (!hit(pb, it)) continue;
      it.got = true;
      if (it.k === 'page') { addScore(10, it.x, it.y); beep('coin'); }
      else if (it.k === 'star') { addScore(50, it.x, it.y); beep('coin'); burst(it.x + 7, it.y + 8, '#ffd54a'); }
      else if (it.k === 'gold') { addScore(200, it.x, it.y); beep('power'); burst(it.x + 7, it.y + 8, '#ffcc33', 14); S.gold = true; }
      else if (it.k === 'letter') {
        S.got[it.i] = true; addScore(20, it.x, it.y); beep('coin'); burst(it.x + 7, it.y + 8, '#7cf5c3');
        if (S.got.every(Boolean)) { addScore(100, it.x, it.y - 12); S.lives = Math.min(5, S.lives + 1); beep('power'); S.floats.push({ x: it.x, y: it.y - 26, txt: 'СЛОВО ЗІБРАНО! +ЖИТТЯ', t: 1.6 }); }
      } else if (it.k === 'toy') {   // прикраса одразу на ялинці — навіть якщо етап не пройдено
        const d = load(); (d.toys ||= {})[it.toy[0]] = Date.now(); save(d); (S.toys ||= []).push(it.toy);
        beep('win'); burst(it.x + 10, it.y + 10, it.toy[5], 18);
        S.floats.push({ x: it.x, y: it.y - 12, txt: `«${it.toy[1]}» — НА ЯЛИНКУ!`, t: 2.2 });
      } else { p[it.k] = it.k === 'wings' ? 5 : it.k === 'lamp' ? 10 : 8; beep('power'); burst(it.x + 7, it.y + 8, '#bfe3ff', 12); }
    }
    // пружини
    for (const s of L.springs) {
      s.t = Math.max(0, s.t - dt);
      if (p.vy > 0 && hit({ x: p.x, y: p.y, w: 16, h: 20 }, { x: s.x, y: s.y - 2, w: s.w, h: s.h })) { p.vy = -620; p.jumps = 1; s.t = 0.25; beep('spring'); }
    }
    // вороги
    S.planeT -= dt;
    if (S.planeT <= 0 && S.sec !== MENU_SEC) {
      S.planeT = Math.max(2.5, 6.5 - S.diff * 1.5) + Math.random() * 3;
      L.foes.push({ k: 'plane', x: S.cam + W + 20, y: 60 + Math.random() * 110, w: 20, h: 13, vx: -90 - S.diff * 18, base: 0, t: Math.random() * 6 });
    }
    for (const f of L.foes) {
      if (f.dead) { f.dead -= dt; continue; }
      if (f.x < S.cam - 120 && f.k === 'plane') { f.gone = true; continue; }
      if (Math.abs(f.x - p.x) > W + 80) continue;   // далекі — не рухаємо
      if (f.k === 'err') { f.x += f.vx * dt; if (f.x < f.a || f.x > f.b) { f.vx = -f.vx; f.x = Math.max(f.a, Math.min(f.b, f.x)); } }
      else if (f.k === 'blob') {
        f.t += dt; f.vy = (f.vy || 0) + G * 0.8 * dt; f.y += f.vy * dt;
        if (f.y >= f.ground - f.h) { f.y = f.ground - f.h; f.vy = 0; if (f.t > 1.1) { f.t = 0; f.vy = -330; f.vx = (p.x > f.x ? 1 : -1) * 40; } else f.vx = 0; }
        f.x = Math.max(f.a, Math.min(f.b, f.x + f.vx * dt));
      } else if (f.k === 'spider') { f.t += dt; f.y = f.lo + (Math.sin(f.t * 1.3) * 0.5 + 0.5) * (f.hi - f.lo); }
      else if (f.k === 'plane') { f.t += dt; f.x += f.vx * dt; f.y += Math.sin(f.t * 3) * 20 * dt; }
      const fb = { x: f.x + 1, y: f.y + 1, w: f.w - 2, h: f.h - 1 };
      if (!hit({ x: p.x, y: p.y, w: 16, h: 20 }, fb)) continue;
      if (p.vy > 60 && p.y + 20 - f.y < 12) {   // прыжок зверху — переміг
        f.dead = 0.4; S.stomps++; p.vy = keys.j ? -JUMP : -320; p.jumps = 1; p.hold = keys.j ? HOLD : 0;
        addScore({ err: 30, blob: 25, spider: 40, plane: 30 }[f.k], f.x, f.y); beep('stomp');
        burst(f.x + 8, f.y + 8, f.k === 'err' ? '#ff4d5e' : f.k === 'blob' ? '#5b3fa8' : '#cfd3e6', 10);
      } else hurt();
    }
    L.foes = L.foes.filter(f => !f.gone && !(f.dead !== undefined && f.dead <= 0));
    // небезпеки
    for (const h of L.hazards) {
      if (h.k === 'ink') { if (hit({ x: p.x + 3, y: p.y, w: 10, h: 20 }, h)) hurt(); continue; }
      if (h.state === 0 && Math.abs(p.x - h.x) < 80 && p.x < h.x + 10) { h.state = 1; h.t = 0.35; h.y = -36; }
      if (h.state === 1) { h.t -= dt; if (h.t <= 0) h.state = 2; }
      if (h.state === 2) { h.vy += G * dt; h.y += h.vy * dt; if (hit({ x: p.x + 2, y: p.y + 2, w: 12, h: 18 }, h)) { hurt(); h.state = 3; } if (h.y > H + 60) h.state = 3; }
    }
    // фініш етапу
    for (const gl of L.goals) if (!gl.done && p.x + 16 > gl.x + 4) { gl.done = true; stageDone(gl.stage); return; }   // фініш — «ворота» на всю висоту: перестрибнути лампу не вийде
    // ефекти
    for (const q of S.parts) { q.t -= dt; q.vy += 500 * dt; q.x += q.vx * dt; q.y += q.vy * dt; }
    S.parts = S.parts.filter(q => q.t > 0);
    for (const f of S.floats) { f.t -= dt; f.y -= 30 * dt; }
    S.floats = S.floats.filter(f => f.t > 0);
    // камера
    const want = p.x - W * 0.38 + p.face * 30;
    S.cam += (want - S.cam) * Math.min(1, dt * 5);
    S.cam = Math.max(0, Math.min(S.cam, L.end - W));
  }

  // ---------------------------------------------------------------- малювання кадру
  function draw() {
    const c = cx, t = S.t;
    c.setTransform(scale, 0, 0, scale, 0, 0);
    const vw = cv.width / scale;
    const off = (vw - W) / 2;   // дуже широкий екран — світ посередині
    // небо-стіна бібліотеки
    const vh = cv.height / scale;
    const gr = c.createLinearGradient(0, offY, 0, offY + H);
    gr.addColorStop(0, S.sky[0]); gr.addColorStop(1, S.sky[1]);
    c.fillStyle = gr; c.fillRect(0, 0, vw, vh);
    c.fillStyle = '#120b1c'; c.fillRect(0, offY + H, vw, vh - offY - H);
    c.save(); c.translate(off, offY);
    // вікна з зорями (далекий шар)
    const wx = -(S.cam * 0.12) % 700;
    for (let i = -1; i < 3; i++) {
      const x = wx + i * 700 + 220;
      c.fillStyle = '#0a1540'; c.beginPath(); c.moveTo(x, 150); c.lineTo(x, 70); c.arc(x + 45, 70, 45, Math.PI, 0); c.lineTo(x + 90, 150); c.fill();
      for (let k = 0; k < 9; k++) { const sx = x + 8 + hash(k + i * 31 + 900) * 74, sy = 40 + hash(k + i * 17 + 400) * 100; c.fillStyle = `rgba(255,255,255,${0.4 + 0.5 * Math.abs(Math.sin(t * 1.5 + k))})`; c.fillRect(sx, sy, 1.5, 1.5); }
      c.strokeStyle = '#3a2a55'; c.lineWidth = 4; c.stroke(); c.fillStyle = '#3a2a55'; c.fillRect(x + 43, 28, 4, 122); c.fillRect(x, 98, 90, 4);
    }
    // полиці-силуети (середній шар)
    bgTile ??= makeBg();
    const bx = -(S.cam * 0.3) % 640;
    for (let i = -1; i < Math.ceil(W / 640) + 1; i++) c.drawImage(bgTile, bx + i * 640, 0);
    // теплі плями ламп
    for (let i = -1; i < 4; i++) glow(c, (-(S.cam * 0.3) % 520) + i * 520 + 120, 60, 90, 'rgba(255,190,90,.10)');

    c.save(); c.translate(-Math.round(S.cam * 10) / 10, 0);
    const L = S.L, x0 = S.cam - 60, x1 = S.cam + W + 60;
    // полиці-підлога: дошка + ряди корінців
    for (const b of L.blocks) {
      if (b.x > x1 || b.x + b.w < x0) continue;
      c.fillStyle = COL.shelf; c.fillRect(b.x, b.y, b.w, b.h);
      for (let ry = b.y + 10; ry < H; ry += 38) {
        let sx = b.x + 3, i = Math.floor(b.x) + ry * 7;
        while (sx < b.x + b.w - 4) {
          const w = 5 + hash(i) * 8, h = 20 + hash(i + 5) * 12;
          c.fillStyle = SPINES[Math.floor(hash(i + 2) * SPINES.length)];
          c.fillRect(sx, ry + 32 - h, Math.min(w - 1, b.x + b.w - 4 - sx), h);
          if (w > 9) { c.fillStyle = 'rgba(255,230,160,.35)'; c.fillRect(sx + 2, ry + 36 - h, w - 5, 1.5); }
          sx += w; i++;
        }
        c.fillStyle = '#3b2414'; c.fillRect(b.x, ry + 32, b.w, 4);
      }
      c.fillStyle = COL.wood; c.fillRect(b.x - 2, b.y, b.w + 4, 8);
      c.fillStyle = COL.wood2; c.fillRect(b.x - 2, b.y, b.w + 4, 2);
      if (XMAS) {
        // сніг на дошці
        c.fillStyle = '#eef5ff'; c.fillRect(b.x - 2, b.y - 2, b.w + 4, 3);
        for (let sx = b.x + 4; sx < b.x + b.w - 2; sx += 13) { c.beginPath(); c.arc(sx, b.y - 1.5, 2 + hash(sx) * 1.6, Math.PI, 0); c.fill(); }
        // гірлянда під дошкою: провід провисає, лампочки по черзі блимають
        c.strokeStyle = '#2c3a2e'; c.lineWidth = 0.8; c.beginPath(); c.moveTo(b.x, b.y + 8);
        for (let gx = b.x; gx < b.x + b.w; gx += 24) c.quadraticCurveTo(gx + 12, b.y + 16, Math.min(gx + 24, b.x + b.w), b.y + 8);
        c.stroke();
        let k = Math.floor(b.x / 24);
        for (let gx = b.x + 12; gx < b.x + b.w - 4; gx += 24, k++) {
          const col = BULBS[k % 4], lit = Math.sin(t * 3 + k * 1.7) > -0.3;
          if (lit) glow(c, gx, b.y + 15, 9, col + '55');
          c.fillStyle = lit ? col : '#555a66'; c.beginPath(); c.ellipse(gx, b.y + 15, 1.8, 2.6, 0, 0, 7); c.fill();
        }
      }
    }
    for (const s of L.shelves) {
      if (s.x > x1 || s.x + s.w < x0) continue;
      c.fillStyle = '#5a3820'; c.fillRect(s.x + 6, s.y + 6, 3, 8); c.fillRect(s.x + s.w - 9, s.y + 6, 3, 8);
      c.fillStyle = COL.wood; c.fillRect(s.x, s.y, s.w, 6); c.fillStyle = COL.wood2; c.fillRect(s.x, s.y, s.w, 2);
      if (XMAS) { c.fillStyle = '#eef5ff'; c.fillRect(s.x, s.y - 2, s.w, 2.5); for (let sx = s.x + 5; sx < s.x + s.w - 3; sx += 12) { c.beginPath(); c.arc(sx, s.y - 1.5, 1.8 + hash(sx) * 1.2, Math.PI, 0); c.fill(); } }
    }
    for (const s of L.springs) {   // розкрита книжка-пружина
      if (s.x > x1 || s.x < x0) continue;
      const k = s.t > 0 ? 6 : 0;
      c.fillStyle = '#c0392b'; c.fillRect(s.x, s.y + 6, s.w, 4);
      c.fillStyle = '#fff4d6'; c.beginPath(); c.moveTo(s.x + 1, s.y + 6); c.lineTo(s.x + s.w / 2, s.y + 2 - k); c.lineTo(s.x + s.w - 1, s.y + 6); c.fill();
      c.strokeStyle = '#9fb0c8'; c.lineWidth = 1; c.beginPath(); c.moveTo(s.x + s.w / 2, s.y + 2 - k); c.lineTo(s.x + s.w / 2, s.y + 6); c.stroke();
    }
    for (const gl of L.goals) {   // фінішна лампа етапу
      if (gl.x > x1 || gl.x < x0) continue;
      glow(c, gl.x + 13, gl.y + 8, gl.done ? 30 : 46 + Math.sin(t * 4) * 4, 'rgba(255,210,110,.55)');
      c.fillStyle = '#4a3a2a'; c.fillRect(gl.x + 11, gl.y + 12, 4, 44); c.fillRect(gl.x + 3, gl.y + 52, 20, 4);
      c.fillStyle = gl.done ? '#a08a5a' : '#ffd36a'; c.beginPath(); c.moveTo(gl.x, gl.y + 14); c.lineTo(gl.x + 26, gl.y + 14); c.lineTo(gl.x + 19, gl.y); c.lineTo(gl.x + 7, gl.y); c.fill();
      if (!gl.done) { c.fillStyle = '#fff'; c.font = 'bold 9px ' + GF(); c.textAlign = 'center'; c.fillText(gl.stage === PARTS - 1 ? 'ФІНІШ' : 'ДАЛІ', gl.x + 13, gl.y - 6); }
    }
    for (const h of L.hazards) if (h.x < x1 && h.x + h.w > x0 && h.state !== 3 && (h.k === 'ink' || h.state > 0)) drawHazard(c, h, t);
    for (const it of L.items) if (!it.got && it.x < x1 && it.x > x0) drawItem(c, it, t);
    for (const f of L.foes) {
      if (f.x > x1 || f.x < x0) continue;
      if (f.dead !== undefined) { c.save(); c.globalAlpha = Math.max(0, f.dead / 0.4); c.translate(f.x + 8, f.y + f.h); c.scale(1.2, 0.35); c.translate(-f.x - 8, -f.y - f.h); drawFoe(c, f, t); c.restore(); }
      else drawFoe(c, f, t);
    }
    drawHero(c, S.p, t);
    for (const q of S.parts) { c.fillStyle = q.col; c.globalAlpha = Math.min(1, q.t * 2); c.fillRect(q.x, q.y, 2.5, 2.5); }
    c.globalAlpha = 1;
    c.font = 'bold 10px ' + GF(); c.textAlign = 'center';
    for (const f of S.floats) { c.fillStyle = `rgba(255,240,180,${Math.min(1, f.t * 1.5)})`; c.fillText(f.txt, f.x + 7, f.y); }
    c.restore();
    if (XMAS && window.Xmas.snow) {   // вимикач «Сніг» — у меню тем на головній
      for (const f of FLAKES) {
        const fx = ((f.x - S.cam * f.d * 0.6 + Math.sin(t * 0.8 + f.x) * 8) % vw + vw) % vw;
        const fy = ((f.y + t * f.v) % (H + 20)) - 10;
        c.globalAlpha = 0.35 + f.d * 0.5; c.fillStyle = '#fff';
        c.beginPath(); c.arc(fx - off, fy, f.r, 0, 7); c.fill();
      }
      c.globalAlpha = 1;
    }
    c.restore();
    hud(c, vw);
  }

  function hud(c, vw) {
    const p = S.p;
    if (S.sec === MENU_SEC) return;
    c.setTransform(scale, 0, 0, scale, 0, offY * scale);
    c.fillStyle = 'rgba(5,8,22,.55)'; c.fillRect(0, 0, vw, 22);
    c.textBaseline = 'middle'; c.textAlign = 'left';
    for (let i = 0; i < Math.max(3, S.lives); i++) heart(c, 10 + i * 13, 11, i < S.lives);
    c.font = 'bold 11px ' + GF(); c.fillStyle = '#ffe9a8';
    c.fillText(`★ ${S.score}`, 10 + Math.max(3, S.lives) * 13 + 6, 11.5);
    c.textAlign = 'center'; c.fillStyle = '#9fb3d9'; c.font = 'bold 9px ' + GF();
    if (S.sec !== MENU_SEC) c.fillText(`ЕТАП ${S.n + 1}/${LEVELS}${S.stage ? ' · ½' : ''}`, vw < 300 ? 30 : vw / 2, vw < 300 ? 30 : 11.5);
    // слово етапу: клітинки
    const n = S.word.length, cw = 11, sx = vw - 10 - n * cw - (offY * scale / dpr > 56 ? 0 : 150 * dpr / scale);   // угорі праворуч — кнопки ✕ ❚❚ 🔊
    for (let i = 0; i < n; i++) {
      c.fillStyle = S.got[i] ? '#1f6f62' : 'rgba(255,255,255,.08)'; c.fillRect(sx + i * cw, 4, cw - 2, 14);
      if (S.got[i]) { c.fillStyle = '#eafff6'; c.font = 'bold 9px ' + GF(); c.fillText(S.word[i], sx + i * cw + 4.5, 11.5); }
    }
    // підсилення
    let y = vw < 300 ? 40 : 30;
    for (const [k, v, lbl] of [['wings', p.wings, 'Крила'], ['lamp', p.lamp, '×2'], ['clip', p.clip, 'Магніт']]) {
      if (v <= 0) continue;
      c.fillStyle = 'rgba(5,8,22,.6)'; c.fillRect(6, y, 62, 14);
      powerIcon(c, k, 14, y + 7, S.t);
      c.fillStyle = '#eaf6ff'; c.textAlign = 'left'; c.font = 'bold 8px ' + GF(); c.fillText(`${lbl} ${Math.ceil(v)}`, 24, y + 7.5);
      y += 17;
    }
  }
  function heart(c, x, y, on) {
    c.fillStyle = on ? '#ff5a6e' : 'rgba(255,255,255,.15)';
    c.beginPath(); c.moveTo(x, y + 4); c.bezierCurveTo(x - 7, y - 1, x - 3, y - 6, x, y - 2); c.bezierCurveTo(x + 3, y - 6, x + 7, y - 1, x, y + 4); c.fill();
  }

  // ---------------------------------------------------------------- цикл
  function loop(now) {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000 || 0); last = now;
    if (S.state === 'play') { acc += dt; while (acc >= 1 / 60) { step(1 / 60); acc -= 1 / 60; if (S.state !== 'play') break; } }
    else acc = 0;
    draw();
  }

  // ---------------------------------------------------------------- екрани (DOM поверх полотна)
  const $ = sel => root.querySelector(sel);
  let outT = 0;
  function panel(html) {
    const box = $('.gm-panel');
    clearTimeout(outT);
    if (!html) {   // плавно ховаємо
      root.classList.remove('gm-has-panel');
      if (box.hidden) return;
      box.classList.remove('gm-pop'); box.classList.add('gm-out');
      outT = setTimeout(() => { box.hidden = true; box.classList.remove('gm-out'); box.innerHTML = ''; }, 170);
      return;
    }
    box.innerHTML = html; box.hidden = false;
    root.classList.add('gm-has-panel');
    // анімація появи: панель «вискакує», пункти списків з'являються по черзі (--i — порядковий номер)
    box.classList.remove('gm-out', 'gm-pop'); void box.offsetWidth; box.classList.add('gm-pop');
    box.querySelectorAll('.gm-secs, .gm-folders, .gm-lvls, .gm-opts, .gm-lb, .gm-badges, .gm-gotb, .gm-leg, .gm-btns, .gm-stars').forEach(list =>
      [...list.children].forEach((el, i) => el.style.setProperty('--i', Math.min(i, 20))));
    // фокус — на саму панель, а не на першу кнопку: інакше в питанні перша відповідь виглядала б «підсвіченою»
    box.scrollTop = 0; box.focus({ preventScroll: true });
  }
  const esc = s => P8.esc(String(s ?? ''));
  function legend() {
    const ic = (draw, w = 26) => { const k = document.createElement('canvas'); k.width = k.height = w * 2; const c = k.getContext('2d'); c.scale(2, 2); draw(c); return `<img src="${k.toDataURL()}" width="${w}" height="${w}" alt="">`; };
    const it = k => ic(c => drawItem(c, { k, x: 6, y: 5, bob: 0, ch: 'А' }, 0));
    const fo = k => ic(c => drawFoe(c, { k, x: 5, y: 6, w: 16, h: 14, vx: -1, top: 0 }, 0));
    return `<div class="gm-leg">
      <div><b>Збирай</b><span>${it('page')} сторінка <i>+10</i></span><span>${it('star')} зірка знань <i>+50</i></span><span>${it('gold')} золота закладка <i>+200</i></span><span>${it('letter')} літери слова етапу <i>+❤</i></span></div>
      <div><b>Підсилення</b><span>${it('wings')} крила — політ 5 с</span><span>${it('lamp')} лампа — ×2 очки</span><span>${it('clip')} скріпка — магніт</span></div>
      <div><b>Стрибай зверху</b><span>${fo('err')} Помилка</span><span>${fo('blob')} Клякса</span><span>${fo('spider')} Нудьга</span><span>${fo('plane')} Шпаргалка</span></div>
      <div><b>Оминай</b><span>щілини між полицями, чорнило й томи, що падають згори</span></div>
    </div>`;
  }
  const secInfo = (d, b) => {
    const pr = d.prog?.[b.slug] || [], st = d.stars?.[b.slug] || [];
    return { done: pr.filter(v => v > 0).length, stars: st.reduce((a, v) => a + (v || 0), 0), pr, st };
  };
  async function menu() {
    S.state = 'menu'; hist();
    if (!grade) { gradePanel(); return; }
    if (!books) {
      panel('<h2>📚 Нічна бібліотека</h2><p class="gm-sub">Відкриваємо полиці…</p>');
      try { await getBooks(); } catch { panel('<h2>Немає зв\'язку</h2><p class="gm-sub">Не вдалося завантажити список підручників. Перевір інтернет.</p><div class="gm-btns"><button type="button" class="gm-go" data-act="menu">Спробувати ще</button></div>'); return; }
      if (!root) return;
    }
    const d = load();
    const allStars = books.reduce((a, b) => a + secInfo(d, b).stars, 0);
    panel(`<h2>📚 Нічна бібліотека</h2>
      <p class="gm-grade"><b>${grade} клас</b><button type="button" data-act="grade">Змінити клас</button></p>
      <p class="gm-sub">${P8.plural(books.length, 'розділ', 'розділи', 'розділів')} — по одному на кожен предмет, у кожному 8 етапів. Двічі за етап — питання з цього підручника: правильна відповідь дає ❤.</p>
      <p class="gm-rec">Очок за ${grade} клас: <b>${fmt(total(d, grade))}</b> · зірок: <b>${allStars}</b> з ${books.length * LEVELS * 3}${d.lb ? ` · у рейтингу як <b>${esc(d.lb.nick)}</b>` : ''}</p>
      <div class="gm-folders">${FOLDERS.map(([h, name], fi) => {
        const list = books.filter(b => hardOf(b.slug) === h);
        if (!list.length) return '';
        const info = list.map(b => secInfo(d, b));
        const done = info.reduce((a, x) => a + x.done, 0), max = list.length * LEVELS;
        return `<button type="button" class="gm-fold" data-fold="${fi}" data-k="${fi + 1}"><span class="gm-fold-tab"></span>
          <b>${meter(fi + 1)}${name}</b><small>${list.map(b => esc(b.subject)).join(' · ')}</small>
          <span class="gm-fold-st">${list.length} розд. · ${done}/${max} етапів · ★ ${info.reduce((a, x) => a + x.stars, 0)}${toysIn(list) ? ` · 🎄 ${toysIn(list)}` : ''}</span><i style="width:${done / max * 100}%"></i></button>`;
      }).join('')}</div>
      <div class="gm-btns"><button type="button" class="gm-go" data-act="lb">🏆 Рейтинг</button>${XMAS || d.toys ? `<button type="button" data-act="tree">🎄 Моя ялинка ${toysGot(d)}/${TOYS.length}</button>` : ''}<button type="button" data-act="badges">Значки</button><button type="button" data-act="help">Як грати</button></div>`);
  }
  function gradePanel() {   // вибір класу: свій клас уже відмічено
    S.state = 'menu'; hist();
    panel(`<h2>У якому ти класі?</h2>
      <p class="gm-sub">Питання в грі будуть із підручників цього класу. Пройдені етапи інших класів збережуться.</p>
      <div class="gm-cls" role="group" aria-label="Клас">${GRADES.map(g => `<button type="button" data-grade="${g}" class="${g === grade ? 'on' : ''}" aria-pressed="${g === grade}" aria-label="${g} клас">${g}</button>`).join('')}</div>
      ${grade ? '<div class="gm-btns"><button type="button" data-act="menu">← Назад</button></div>' : ''}`);
  }
  function setGrade(g) { grade = lbGrade = g; books = null; curSec = curLvl = curFold = 0; menu(); }
  let curSec = 0, curLvl = 0, curFold = 0;
  function folder(fi) {   // відкрита «папка»: розділи однієї складності
    S.state = 'menu'; hist(); curFold = fi;
    const [h, name] = FOLDERS[fi], d = load();
    panel(`<h2>${meter(fi + 1)}${name}</h2>
      <p class="gm-sub">Обери розділ — у кожному 8 етапів.</p>
      <div class="gm-secs">${books.map((b, i) => [b, i]).filter(([b]) => hardOf(b.slug) === h).map(([b, i]) => { const s = secInfo(d, b); return `<button type="button" data-sec="${i}" style="--c:${b.color}"><b>${esc(b.subject)}</b><small>${s.done}/${LEVELS} етапів · ★ ${s.stars}${toysIn([b]) ? ' · 🎄' : ''}</small><i style="width:${s.done / LEVELS * 100}%"></i></button>`; }).join('')}</div>
      <div class="gm-btns"><button type="button" data-act="menu">← Усі папки</button></div>`);
  }
  function levels(i) {
    S.state = 'menu'; hist(); curSec = i; curFold = FOLDERS.findIndex(f => f[0] === hardOf(books[i].slug));
    const b = books[i], { pr, st } = secInfo(load(), b);
    panel(`<h2><span class="gm-dot" style="--c:${b.color}"></span>${esc(b.subject)}</h2>
      <p class="gm-sub">Складність розділу: <b>${hardTag(b.slug)}</b>. Етапи відкриваються по черзі, кожен наступний — довший і хитріший. Зірки: ★ — пройти, ★ — зібрати слово етапу, ★ — без жодної подряпини.</p>
      <div class="gm-lvls">${Array.from({ length: LEVELS }, (_, n) => {
        const open = n === 0 || pr[n - 1] > 0, s = st[n] || 0;
        return `<button type="button" data-lvl="${n}"${open ? '' : ' disabled'}><b>${open ? n + 1 : '🔒'}</b><span>${'★'.repeat(s)}<em>${'☆'.repeat(3 - s)}</em></span><small>${pr[n] ? fmt(pr[n]) : open ? 'грати' : ''}</small>${toyAt(b.slug, n) ? '<i class="gm-toy" title="Тут чекає прикраса">🎄</i>' : ''}</button>`;
      }).join('')}</div>
      <div class="gm-btns"><button type="button" data-act="folder">← До папки «${FOLDERS[curFold][1]}»</button></div>`);
  }
  function helpPanel() {
    panel(`<h2>Як грати</h2>
      <p class="gm-keys"><b>ПК:</b> ← → — біг, <kbd>Пробіл</kbd> або ↑ — стрибок (утримуй — вище), <kbd>P</kbd> — пауза. <b>Телефон:</b> кнопки внизу екрана.</p>
      ${legend()}
      <p class="gm-sub">Очки етапу — найкращий результат. Рейтинг рахує суму найкращих очок за всі етапи всіх розділів.</p>
      <div class="gm-btns"><button type="button" class="gm-go" data-act="menu">Зрозуміло</button></div>`);
  }
  function badgesPanel() {
    const got = load().badges || {};
    panel(`<h2>Значки</h2><div class="gm-badges">${BADGES.map(([k, e, n, how]) => `<div class="${got[k] ? 'on' : ''}"><span>${e}</span><b>${n}</b><small>${how}</small></div>`).join('')}</div>
      <div class="gm-btns"><button type="button" class="gm-go" data-act="menu">Назад</button></div>`);
  }
  // «Моя ялинка»: усі 12 прикрас і місця, де вони чекають, видно наперед
  const toysGot = d => TOYS.filter(t => d.toys?.[t[0]]).length;
  const toysIn = list => { const d = load(); return XMAS ? TOYS.filter(t => !d.toys?.[t[0]] && list.some(b => b.slug === t[2])).length : 0; };   // скільки прикрас ще чекає в розділах
  const toyAt = (slug, n) => XMAS && TOYS.find(t => t[2] === slug && t[3] === n && !load().toys?.[t[0]]);
  function treePanel() {
    S.state = 'menu'; hist();
    const d = load(), n = toysGot(d), all = n === TOYS.length;
    const left = TOYS.length - n;
    panel(`<h2>🎄 Моя ялинка</h2>
      <p class="gm-sub">${all ? 'Усі 12 прикрас на ялинці — і зоря засвітилася! Гарна робота.' : `На полицях сховано 12 прикрас. Знайдена одразу висить тут. Лишилося знайти: ${left}.`}</p>
      <div class="gm-tree"><svg viewBox="0 0 200 230" role="img" aria-label="Ялинка: прикрас ${n} з ${TOYS.length}">
        <ellipse cx="100" cy="219" rx="66" ry="7" fill="#eef5ff" opacity=".9"/><rect x="91" y="196" width="18" height="23" rx="2" fill="#7a4c2b"/>
        <path d="M100 100 24 198Q62 210 100 204Q138 210 176 198Z" fill="#146b4a"/><path d="M100 64 38 152Q70 164 100 158Q130 164 162 152Z" fill="#1b8259"/><path d="M100 24 54 104Q76 115 100 110Q124 115 146 104Z" fill="#23996a"/>
        <path d="M60 96Q98 116 134 88M46 144Q100 168 148 136M34 190Q100 212 164 180" fill="none" stroke="#ffe9a8" stroke-width="1.4" stroke-dasharray="1 5" stroke-linecap="round" opacity=".8"/>
        <path class="gm-star${all ? ' on' : ''}" d="M100 4 105.600 17.600 120 18.600 109 28 112.600 42 100 34.400 87.400 42 91 28 80 18.600 94.400 17.600Z"/>
        ${TOYS.map(t => d.toys?.[t[0]] ? toySvg(t, t[6], t[7], 1.05) : `<circle cx="${t[6]}" cy="${t[7]}" r="8" fill="rgb(0 0 0 / .22)" stroke="#d8f5e6" stroke-opacity=".55" stroke-dasharray="3 3"/>`).join('')}
      </svg>
      <div class="gm-toys">${TOYS.map(t => {
        const i = books.findIndex(b => b.slug === t[2]), on = !!d.toys?.[t[0]];
        return `<button type="button" data-sec="${i}" class="${on ? 'on' : ''}"><svg viewBox="-2 -2 24 24" width="26" height="26" aria-hidden="true">${toySvg(t, 10, 10, 1)}</svg><span><b>${t[1]}</b><small>${on ? 'на ялинці ✓' : `${esc(books[i]?.subject || '')}, етап ${t[3] + 1}`}</small></span></button>`;
      }).join('')}</div></div>
      <div class="gm-btns"><button type="button" class="gm-go" data-act="menu">Назад</button></div>`);
  }
  function award(list) {
    const d = load(); d.badges ||= {};
    const fresh = list.filter(k => !d.badges[k]);
    for (const k of fresh) d.badges[k] = Date.now();
    save(d);
    return fresh.map(k => BADGES.find(b => b[0] === k)).filter(Boolean);
  }
  function finish(won) {
    const d = load(); d.prog ||= {}; d.stars ||= {};
    const slug = S.sec.slug, n = S.n;
    const pr = d.prog[slug] ||= new Array(LEVELS).fill(0), st = d.stars[slug] ||= new Array(LEVELS).fill(0);
    let isNew = false, stars = 0;
    const word = S.got.every(Boolean), clean = S.cleanStages >= PARTS;
    if (won) {
      stars = 1 + (word ? 1 : 0) + (clean ? 1 : 0);
      isNew = S.score > (pr[n] || 0);
      pr[n] = Math.max(pr[n] || 0, S.score); st[n] = Math.max(st[n] || 0, stars);
    }
    save(d);
    const list = [];
    if (won) list.push('first');
    if (won && clean) list.push('clean');
    if (word) list.push('word');
    if (S.stomps >= 10) list.push('hunter');
    if (S.right >= PARTS) list.push('wise');
    if (S.gold) list.push('gold');
    const passed = a => (a || []).filter(v => v > 0).length >= LEVELS, full = Object.values(d.prog).filter(passed).length;
    if (full >= 1) list.push('sec1');
    if (full >= 5) list.push('sec5');
    if (books.every(b => passed(d.prog[b.slug]))) list.push('sec18');
    if (Object.values(d.stars).some(a => a.length >= LEVELS && a.every(v => v >= 3))) list.push('stars');
    if (total(d) >= 10000) list.push('k10');
    return { isNew, stars, fresh: award(list) };
  }
  let played = 0, breakT = 0;
  const BREAK_EVERY = 4, BREAK_SEC = 20;
  function endPanel(won) {
    const { isNew, stars, fresh } = finish(won);
    const w = S.data?.word, d = load();
    const rest = ++played >= BREAK_EVERY;
    if (rest) played = 0;
    panel(`<h2>${won ? `🏁 Етап ${S.n + 1} пройдено!` : '📕 Книжку закрито…'}</h2>
      ${won ? `<p class="gm-stars">${[0, 1, 2].map(i => `<span class="${i < stars ? 'on' : ''}">${i < stars ? '★' : '☆'}</span>`).join('')}</p>` : ''}
      <p class="gm-big">★ ${fmt(S.score)}${isNew ? ' <span class="gm-new">новий рекорд етапу!</span>' : ''}</p>
      <p class="gm-sub">${esc(S.sec.subject)} · переможено ворогів: ${S.stomps} · правильних відповідей: ${S.right} з ${S.data?.qs?.length || 0}</p>
      ${w ? `<div class="gm-word"><small>Слово етапу ${S.got.every(Boolean) ? 'зібрано ✓' : `— зібрано ${S.got.filter(Boolean).length} з ${S.word.length}`}</small><b>${esc(w.term)}</b><span>${esc(w.def)}</span></div>` : ''}
      ${S.toys ? `<div class="gm-gotb">${S.toys.map(t => `<span>🎄 «${t[1]}» на ялинці</span>`).join('')}</div>` : ''}
      ${fresh.length ? `<div class="gm-gotb">${fresh.map(b => `<span>${b[1]} ${b[2]}</span>`).join('')}</div>` : ''}
      ${won ? `<p class="gm-sub gm-rk-st">${d.lb ? '🏆 Зараховуємо в рейтинг…' : 'Хочеш змагатися з іншими? Запишись у <button type="button" class="gm-link" data-act="lb">🏆 рейтинг</button> — результат збережеться.'}</p>` : ''}
      ${rest ? `<div class="gm-break"><b>☕ Час на перерву!</b><span>Ти зіграв(ла) ${BREAK_EVERY} етапи поспіль. Подивись у вікно на щось далеке й покліпай очима — грати далі можна за <b class="gm-cd">${BREAK_SEC}</b> с.</span></div>` : ''}
      <div class="gm-btns">${won && S.n < LEVELS - 1 ? '<button type="button" class="gm-go" data-act="nextlvl">Наступний етап →</button><button type="button" data-act="again">Ще раз</button>'
        : `<button type="button" class="gm-go" data-act="again">Ще раз</button>`}<button type="button" data-act="levels">До етапів</button></div>`);
    if (rest) {   // поки йде перерва — «Наступний етап» і «Ще раз» недоступні
      const lock = [...root.querySelectorAll('[data-act="nextlvl"], [data-act="again"]')];
      lock.forEach(b => { b.disabled = true; });
      let left = BREAK_SEC;
      clearInterval(breakT);
      breakT = setInterval(() => {
        const cd = root?.querySelector('.gm-cd');
        if (!cd) { clearInterval(breakT); return; }
        cd.textContent = --left;
        if (left <= 0) { clearInterval(breakT); lock.forEach(b => { b.disabled = false; }); cd.closest('span').textContent = 'Молодець, що відпочив(ла)! Можна грати далі.'; }
      }, 1000);
    }
    if (won) proveRun(S);
  }
  // підтвердження результату сервером («квиток етапу») і відправка в рейтинг
  async function proveRun(run) {
    const say = txt => { const el = root?.querySelector('.gm-rk-st'); if (el && S === run && load().lb) el.textContent = txt; };
    const key = `${run.sec.slug}:${run.n}`, d0 = load();
    if (run.score <= (d0.proof?.[key]?.s || 0)) { say('🏆 Твій кращий результат цього етапу вже в рейтингу.'); return; }
    let ticket = null;
    try { ticket = await run.ticket; } catch { /* немає зв'язку на старті */ }
    if (!ticket) { say('Без інтернету на старті етапу — у рейтинг цей результат не піде.'); return; }
    try {
      const r = await api('/game/finish', { ticket, score: run.score });
      const d = load(); d.proof ||= {};
      if (r.score > (d.proof[key]?.s || 0)) d.proof[key] = { s: r.score, p: r.proof };
      save(d);
      if (d.lb) { const s = await syncScores(); say(s ? `🏆 Зараховано! У рейтингу: ${fmt(s.total)} очок.` : 'Не вдалося надіслати — спробуємо, коли відкриєш рейтинг.'); }
    } catch (e) { say(e.status ? e.message : 'Немає зв\'язку — у рейтинг цей результат не піде.'); }
  }
  function gameOver() { S.state = 'over'; hist(); beep('hurt'); setTimeout(() => endPanel(false), 500); }
  function stageDone(s) {
    S.state = 'quiz'; hist(); beep('win');
    if (!S.hurtStage) S.cleanStages++;
    S.hurtStage = false;
    addScore(100, S.p.x, S.p.y - 10);
    const q = S.data?.qs?.[s];
    const isLast = s >= PARTS - 1;
    const next = () => {
      if (isLast) { S.state = 'won'; hist(); endPanel(true); return; }
      S.stage = s + 1; panel(''); S.state = 'play'; S.p.inv = Math.max(S.p.inv, 1.2); resume();   // після питання — мить невразливості
    };
    S.onNext = next;
    if (!q) { panel(`<h2>${isLast ? 'Фініш!' : 'Половину пройдено!'}</h2><div class="gm-btns"><button type="button" class="gm-go" data-act="next">Далі</button></div>`); return; }
    panel(`<h2>🦉 Знайко</h2><p class="gm-sub">${esc(q.subject)}. Який термін означає:</p>
      <p class="gm-q">«${esc(q.def)}»</p>
      <div class="gm-opts">${q.options.map((o, i) => `<button type="button" data-opt="${i}">${esc(o)}</button>`).join('')}</div>
      <p class="gm-sub gm-hint">Правильно — ще одне ❤ і +50. Помилка нічого не забирає.</p>`);
    S.onAnswer = i => {
      if (S.answered) return;
      S.answered = true;
      const ok = q.options[i] === q.answer;
      root.querySelectorAll('[data-opt]').forEach(b => { b.disabled = true; if (q.options[+b.dataset.opt] === q.answer) b.classList.add('ok'); else if (+b.dataset.opt === i) b.classList.add('bad'); });
      if (ok) { S.right++; S.lives = Math.min(5, S.lives + 1); addScore(50, S.p.x, S.p.y - 20); beep('power'); } else beep('hurt');
      $('.gm-hint').textContent = ok ? 'Правильно! +❤' : `Правильна відповідь: «${q.answer}»`;
      $('.gm-hint').insertAdjacentHTML('afterend', `<div class="gm-btns gm-in"><button type="button" class="gm-go" data-act="next">${isLast ? 'До результату' : 'Далі'}</button></div>`);
      $('[data-act="next"]').focus({ preventScroll: true });
    };
    S.answered = false;
  }
  function resume() { last = performance.now(); acc = 0; hist(); }
  // скільки записів «Назад» тримати (backnav.js): під час етапу 2 — перше «Назад» ставить паузу, друге закриває гру.
  // Викликаємо одразу після дотику (старт, «Грати далі», «Далі»), інакше Chrome пропустить запис.
  function hist() { if (root) root.dataset.hist = S?.state === 'play' && S.sec !== MENU_SEC ? '2' : '1'; }
  function pause(on) {
    if (on && S.state === 'play') {
      S.state = 'pause'; hist();
      panel(`<h2>Пауза</h2><div class="gm-btns"><button type="button" class="gm-go" data-act="resume">Грати далі</button><button type="button" data-act="levels">До етапів</button><button type="button" data-act="exit">Вийти з гри</button></div>`);
    } else if (!on && S.state === 'pause') { panel(''); S.state = 'play'; resume(); }
  }
  async function start(i, n) {
    curSec = i; curLvl = n;
    panel('<h2>Готуємо полиці…</h2><p class="gm-sub">Шукаємо питання в підручнику</p>');
    const data = await stageData(books[i], n);
    if (!root) return;
    S = newRun(books[i], n, data);
    const toy = toyAt(books[i].slug, n);
    if (toy) {   // прикраса — над полицею, найближчою до середини другої половини етапу (місце однакове для всіх)
      const at = S.L.end * 0.7, sh = S.L.shelves.filter(s => s.y > 110).sort((a, b) => Math.abs(a.x - at) - Math.abs(b.x - at))[0];
      const bl = S.L.blocks.find(b => b.x + b.w > at);
      S.L.items.push({ k: 'toy', toy, w: 20, h: 20, bob: 0, x: sh ? sh.x + sh.w - 26 : bl.x + bl.w / 2, y: sh ? sh.y - 46 : bl.y - 70 });
    }
    S.ticket = api('/game/start', { stage: `${books[i].slug}:${n}` }).then(r => r.ticket, () => null);   // «квиток етапу»
    panel(''); resume();
  }

  // ---------------------------------------------------------------- рейтинг (сервер /game/...)
  async function api(path, body) {
    const r = await fetch((window.P8_API || 'https://pidruchnyk-api.my-pidruchnyk.workers.dev') + path,
      body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : undefined);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.error || 'Сервер не відповідає. Спробуй пізніше.'); e.status = r.status; throw e; }
    return j;
  }
  async function syncScores() {
    const d = load();
    if (!d.lb) return null;
    // лише ще не надіслані підтвердження (у кожного ok — нік, на який воно вже зараховане), не більше 40 за раз
    const fresh = Object.entries(d.proof || {}).filter(([, x]) => x.ok !== d.lb.id).slice(0, 40), proofs = fresh.map(([, x]) => x.p);
    let cls = null;
    try { const c = JSON.parse(localStorage.getItem('p8:class')); if (c?.id && c?.secret) cls = { id: c.id, secret: c.secret }; } catch { /* */ }
    try {
      const r = await api('/game/score', { id: d.lb.id, secret: d.lb.secret, proofs, student: cls });
      const x = load();
      for (const [k, v] of fresh) if (x.proof?.[k]?.p === v.p) x.proof[k].ok = d.lb.id;
      save(x);
      return fresh.length === 40 ? syncScores() : r;
    }
    catch (e) { if (e.status === 404) { const x = load(); delete x.lb; save(x); } return null; }
  }
  let lbScope = 'all', lbGrade = null, lbTok = 0;   // lbGrade: клас або 0 — усі класи разом
  async function lbPanel(scope) {
    S.state = 'menu'; hist();
    lbGrade ??= grade || 0;
    if (scope) lbScope = scope;
    const tok = ++lbTok, me = load().lb;
    let inClass = false;
    try { inClass = !!JSON.parse(localStorage.getItem('p8:class'))?.id; } catch { /* */ }
    if (!me || (lbScope === 'cls' && !inClass)) lbScope = 'all';
    panel('<h2>🏆 Рейтинг</h2><p class="gm-sub">Завантажуємо…</p>');
    let res;
    try {
      if (me) await syncScores();
      const q = new URLSearchParams({ region: lbScope === 'reg' && me ? me.region : '', cls: lbScope === 'cls' ? '1' : '', grade: lbGrade || '', id: load().lb?.id || '' });
      res = await api('/game/top?' + q);
    } catch (e) {
      if (tok === lbTok && root) panel(`<h2>🏆 Рейтинг</h2><p class="gm-sub">${esc(e.message)}</p><div class="gm-btns"><button type="button" class="gm-go" data-act="lb">Спробувати ще</button><button type="button" data-act="menu">Назад</button></div>`);
      return;
    }
    if (tok !== lbTok || !root) return;
    const d = load(), my = d.lb;
    const row = (r, rank) => `<li class="${r.me ? 'me' : ''}"><span class="gm-rk">${rank}</span><span class="gm-nk"><b>${esc(r.nick)}</b><small>${esc(regName(r.region))}</small></span><span class="gm-sc">${fmt(r.total)}</span></li>`;
    const empty = lbScope === 'cls' ? 'У рейтингу поки немає нікого з твого класу. Поділись грою з однокласниками!' : 'Тут поки порожньо — стань першим!';
    const list = res.top.length ? `<ol class="gm-lb">${res.top.map((r, i) => row(r, i + 1)).join('')}${res.me && res.me.rank > res.top.length ? `<li class="gm-gap">…</li>${row({ ...res.me, me: true }, res.me.rank)}` : ''}</ol>`
      : `<p class="gm-sub">${empty}</p>`;
    panel(`<h2>🏆 Найкращі читачі</h2>
      <div class="gm-tabs"><button type="button" data-act="lb-all" class="${lbScope === 'all' ? 'on' : ''}">Уся Україна</button><button type="button" data-act="lb-reg" class="${lbScope === 'reg' ? 'on' : ''}"${my ? '' : ' disabled'}>${my ? esc(regName(my.region)) : 'Моя область'}</button>${inClass ? `<button type="button" data-act="lb-cls" class="${lbScope === 'cls' ? 'on' : ''}"${my ? '' : ' disabled'}>${res.className ? 'Клас ' + esc(res.className) : 'Мій клас'}</button>` : ''}</div>
      ${grade ? `<div class="gm-tabs"><button type="button" data-act="lb-g" class="${lbGrade ? 'on' : ''}">${grade} клас</button><button type="button" data-act="lb-g0" class="${lbGrade ? '' : 'on'}">Усі класи разом</button></div>` : ''}
      ${my ? `<p class="gm-rec">Ти — <b>${esc(my.nick)}</b> · місце: <b>${res.me?.rank || '—'}</b> · очок у рейтингу: <b>${fmt(res.me?.total || 0)}</b> · гравців: ${fmt(res.players)}</p>` : ''}
      ${list}
      ${my ? '' : `<form class="gm-reg"><p><b>Потрапити в рейтинг:</b> придумай нік і обери область. Нік бачать усі — не пиши справжнє ім'я й прізвище.</p>
        <div><input name="nick" maxlength="16" autocomplete="off" placeholder="Нік, напр. Зірочка_8" required><button type="button" class="gm-dice" data-act="dice" title="Придумати нік" aria-label="Придумати нік">🎲</button>
        <select name="region" required><option value="">Область…</option>${REGIONS.map(r => `<option>${esc(r)}</option>`).join('')}</select>
        <button type="submit" class="gm-go">Записатися</button></div><p class="gm-err" hidden></p></form>`}
      <div class="gm-btns"><button type="button" data-act="menu">← Назад</button></div>`);
  }
  const NICK_A = ['Зоряна', 'Нічна', 'Мудра', 'Швидка', 'Тиха', 'Сміла', 'Хитра', 'Весела', 'Яскрава', 'Сонячна', 'Космічна', 'Золота'];
  const NICK_B = ['Сова', 'Книжка', 'Закладка', 'Комета', 'Лисиця', 'Ракета', 'Зірка', 'Сторінка', 'Ластівка', 'Хмаринка', 'Білка'];
  const dice = () => `${NICK_A[Math.floor(Math.random() * NICK_A.length)]} ${NICK_B[Math.floor(Math.random() * NICK_B.length)]}`.slice(0, 13) + ' ' + Math.floor(10 + Math.random() * 90);
  async function register(f) {
    const nick = f.nick.value.trim(), region = f.region.value, err = f.querySelector('.gm-err'), btn = f.querySelector('button[type=submit]');
    btn.disabled = true; err.hidden = true;
    try {
      const r = await api('/game/join', { nick, region });
      const d = load(); d.lb = { id: r.id, secret: r.secret, nick: r.nick, region: r.region }; save(d);
      award(['lb']);
      lbPanel('all');
    } catch (e) { err.textContent = e.message; err.hidden = false; btn.disabled = false; }
  }

  // ---------------------------------------------------------------- відкриття / закриття
  function onKey(e) {
    if (!root || e.target.closest?.('input, textarea, select')) return;
    const k = e.key, down = e.type === 'keydown';
    if (k === 'ArrowLeft' || k === 'a' || k === 'A' || k === 'ф' || k === 'Ф') { keys.l = down; e.preventDefault(); }
    else if (k === 'ArrowRight' || k === 'd' || k === 'D' || k === 'в' || k === 'В') { keys.r = down; e.preventDefault(); }
    else if (k === ' ' || k === 'ArrowUp' || k === 'w' || k === 'W' || k === 'ц' || k === 'Ц') {
      if (S?.state !== 'play') return;   // у меню пробіл натискає кнопку
      if (down && !keys.j) jumpPressed = true; keys.j = down; e.preventDefault();
    } else if (down && (k === 'p' || k === 'P' || k === 'з' || k === 'Escape')) {
      if (S.state === 'play') { pause(true); e.preventDefault(); e.stopPropagation(); }
      else if (S.state === 'pause' && k !== 'Escape') pause(false);
    }
  }
  function bindPad() {
    for (const b of root.querySelectorAll('[data-pad]')) {
      const k = b.dataset.pad;
      const on = e => { e.preventDefault(); b.setPointerCapture?.(e.pointerId); b.classList.add('on'); if (k === 'j' && !keys.j) jumpPressed = true; keys[k] = true; };
      const off = e => { e.preventDefault(); b.classList.remove('on'); keys[k] = false; };
      b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('lostpointercapture', off);
      b.addEventListener('contextmenu', e => e.preventDefault());
    }
  }
  function onVis() { if (document.hidden && S?.state === 'play') pause(true); }

  let own = null;   // клас із «Моїх підручників», з яким відкривали гру востаннє
  function open() {
    if (root) return;
    root = document.createElement('div');
    root.className = 'gm';
    root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'Гра «Нічна бібліотека»');
    root.innerHTML = `<canvas class="gm-cv" aria-hidden="true"></canvas>
      <div class="gm-top"><button type="button" class="gm-ib" data-close aria-label="Пауза або вийти">✕</button>
        <button type="button" class="gm-ib" data-act="pause" aria-label="Пауза">❚❚</button>
        <button type="button" class="gm-ib" data-act="mute" aria-label="Звук">${load().mute ? '🔇' : '🔊'}</button></div>
      <div class="gm-pad" aria-hidden="true"><button type="button" data-pad="l"><svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><path d="M15.5 4.5v15L5 12z" fill="currentColor"/></svg></button><button type="button" data-pad="r"><svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><path d="M8.5 4.5v15L19 12z" fill="currentColor"/></svg></button><button type="button" data-pad="j" class="gm-j"><svg viewBox="0 0 24 24" width="36" height="36" aria-hidden="true"><path d="M5 4.5h14M12 20V8.5M6.5 14 12 8.5l5.5 5.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button></div>
      <div class="gm-panel" hidden></div>`;
    document.body.appendChild(root);
    document.documentElement.classList.add('gm-open');
    cv = $('.gm-cv'); cx = cv.getContext('2d', { alpha: false });
    resize();
    S = newRun();
    $('.gm-panel').tabIndex = -1;
    root.dataset.hist = '1';
    root.setAttribute('aria-hidden', 'false');
    root.addEventListener('click', e => {
      const a = e.target.closest('[data-act], [data-opt], [data-close], [data-sec], [data-lvl], [data-fold], [data-grade]');
      if (!a || a.disabled) return;
      if (a.hasAttribute('data-close')) { if (S.state === 'play') pause(true); else close(); return; }
      if (a.dataset.opt !== undefined) { S.onAnswer?.(+a.dataset.opt); return; }
      if (a.dataset.sec !== undefined) { levels(+a.dataset.sec); return; }
      if (a.dataset.fold !== undefined) { folder(+a.dataset.fold); return; }
      if (a.dataset.lvl !== undefined) { start(curSec, +a.dataset.lvl); return; }
      if (a.dataset.grade !== undefined) { setGrade(+a.dataset.grade); return; }
      const act = a.dataset.act;
      if (act === 'grade') gradePanel();
      else if (act === 'lb-g') { lbGrade = grade; lbPanel(); }
      else if (act === 'lb-g0') { lbGrade = 0; lbPanel(); }
      else if (act === 'again') start(curSec, curLvl);
      else if (act === 'nextlvl') start(curSec, curLvl + 1);
      else if (act === 'levels') { S = newRun(); levels(curSec); }
      else if (act === 'help') helpPanel();
      else if (act === 'folder') folder(curFold);
      else if (act === 'lb') lbPanel();
      else if (act === 'dice') { const f = root.querySelector('.gm-reg'); f.nick.value = dice(); }
      else if (act === 'lb-all') lbPanel('all');
      else if (act === 'lb-reg') lbPanel('reg');
      else if (act === 'lb-cls') lbPanel('cls');
      else if (act === 'badges') badgesPanel();
      else if (act === 'tree') treePanel();
      else if (act === 'menu') { if (S.sec !== MENU_SEC) S = newRun(); menu(); }
      else if (act === 'resume') pause(false);
      else if (act === 'exit') close();
      else if (act === 'pause') S.state === 'pause' ? pause(false) : pause(true);
      else if (act === 'next') S.onNext?.();
      else if (act === 'mute') { const d = load(); d.mute = !d.mute; save(d); a.textContent = d.mute ? '🔇' : '🔊'; }
    });
    root.addEventListener('submit', e => { e.preventDefault(); register(e.target); });
    bindPad();
    addEventListener('keydown', onKey, true); addEventListener('keyup', onKey, true);
    addEventListener('resize', resize); document.addEventListener('visibilitychange', onVis);
    const mine = window.MyBooks?.grade || null;   // клас учня; у меню гри його можна змінити
    if (mine !== own) { own = mine; if (mine) { grade = lbGrade = mine; books = null; } }
    menu();
    last = performance.now(); raf = requestAnimationFrame(loop);
  }
  function close() {
    if (!root) return;
    cancelAnimationFrame(raf); clearInterval(breakT); played = 0;
    removeEventListener('keydown', onKey, true); removeEventListener('keyup', onKey, true);
    removeEventListener('resize', resize); document.removeEventListener('visibilitychange', onVis);
    root.setAttribute('aria-hidden', 'true');
    root.remove(); root = null; cv = null; S = null;
    keys.l = keys.r = keys.j = false;
    document.documentElement.classList.remove('gm-open');
    if (location.hash === '#game') history.replaceState(history.state, '', location.pathname + location.search);
    window.Game.onClose?.();
  }
  const best = () => total(load());
  window.Game = { open, close, best };
  // для перевірки (лише якщо в localStorage є 'p8:gmdebug'): стан поточної гри
  try { if (localStorage.getItem('p8:gmdebug')) window.Game.dbg = () => S; } catch { /* немає localStorage */ }
})();
