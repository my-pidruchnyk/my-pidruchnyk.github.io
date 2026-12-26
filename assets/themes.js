/* Теми сайту + шестерня-перемикач (замість кружечка з номером класу в шапці головної).
   - Тема ставиться на <html data-theme="…" data-tone="light|dark"> ще ДО малювання (скрипт у <head>) — без «спалаху».
   - Вибір зберігається в localStorage `p8:theme`; «Неон» = поточний дизайн = без атрибута.
   - app.js не змінюється: головна перемальовується через innerHTML, тож шестерню підставляємо MutationObserver-ом
     на місце .cy-me щоразу, коли вона з'являється.
   - Шрифти теми вантажаться лише для обраної теми (не всі 14 одразу).
   Палітри й «фішки» тем — assets/themes.css; макет-лабораторія — design/theme-ideas/themes.html. */
(() => {
  'use strict';

  const KEY = 'p8:theme';
  const G = 'https://fonts.googleapis.com/css2?display=swap&family=';
  const THEMES = [
    { id: 'space',      name: 'Обсерваторія',    note: 'Зорі й полярне сяйво — основна',             tone: 'dark',  sw: ['#050816', '#7cf5c3', '#b48cff'], fonts: ['Montserrat+Alternates:wght@500;700', 'Manrope:wght@400;600;800'] },
    { id: 'neon',       name: 'Неон',            note: 'Кіберпанк «Дія»',                 tone: 'dark',  sw: ['#07060f', '#00f0ff', '#ff2bd6'] },
    { id: 'chalk',      name: 'Крейдяна дошка',  note: 'Дошка, крейда, дерев\'яна рама',  tone: 'dark',  sw: ['#23382f', '#ffe873', '#ff9ecb'], fonts: ['Neucha'] },
    { id: 'blueprint',  name: 'Креслення',       note: 'Синька й міліметрівка',            tone: 'dark',  sw: ['#0d4a9e', '#ffffff', '#ff8a5c'], fonts: ['IBM+Plex+Mono:wght@400;600;700'] },
    { id: 'pixel',      name: '8-біт',           note: 'Кишенькова консоль 1989',          tone: 'light', sw: ['#0f380f', '#306230', '#9bbc0f'], fonts: ['Press+Start+2P'] },
    { id: 'bauhaus',    name: 'Баухаус',         note: 'Коло, трикутник, квадрат',         tone: 'light', sw: ['#d62828', '#003f88', '#f4b400'], fonts: ['Jost:wght@400;500;700;800'] },
    { id: 'scrapbook',  name: 'Скрапбук',        note: 'Крафт, скотч і наліпки',           tone: 'light', sw: ['#c9a77c', '#d1495b', '#ffd23f'], fonts: ['Caveat:wght@600;700', 'Nunito:wght@400;600;800'] },
    { id: 'petrykivka', name: 'Петриківка',      note: 'Орнамент і квітка-розпис',         tone: 'light', sw: ['#b3261e', '#1f6b3a', '#e0a526'], fonts: ['Kurale', 'Lora:ital,wght@0,400;0,600;1,400'] },
    { id: 'aero',       name: 'Frutiger Aero',   note: 'Глянцеве скло 2000-х',             tone: 'light', sw: ['#2eaaee', '#6fd04b', '#ffffff'], fonts: ['Comfortaa:wght@500;700', 'Nunito:wght@400;600;800'] },
    { id: 'newspaper',  name: 'Газета 1920-х',   note: 'Растр, лінійки, буквиця',          tone: 'light', sw: ['#f1ece0', '#1a1a1a', '#9b1c1c'], fonts: ['Playfair+Display:ital,wght@0,700;0,900;1,700', 'PT+Serif:ital,wght@0,400;0,700;1,400'] },
    { id: 'crt',        name: 'Термінал',        note: 'Бурштиновий кінескоп',             tone: 'dark',  sw: ['#0c0802', '#ffb000', '#ff6a00'] },
  ];
  const byId = id => THEMES.find(t => t.id === id) || THEMES[0];
  const root = document.documentElement;

  const read = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
  // тема за замовчуванням (для тих, хто ще нічого не обирав) — «Обсерваторія»; «Неон» — дизайн app.css без атрибута
  const DEFAULT = 'space';
  const save = id => { try { id === DEFAULT ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, JSON.stringify(id)); } catch {} };

  function loadFonts(t) {
    if (!t.fonts) return;
    const href = G + t.fonts.join('&family=');
    if (document.querySelector(`link[data-theme-fonts="${t.id}"]`)) return;
    const l = document.createElement('link');
    l.rel = 'stylesheet'; l.href = href; l.dataset.themeFonts = t.id;
    document.head.appendChild(l);
  }

  function apply(id) {
    const t = byId(id);
    if (t.id === 'neon') { root.removeAttribute('data-theme'); root.removeAttribute('data-tone'); }
    else { root.setAttribute('data-theme', t.id); root.setAttribute('data-tone', t.tone); }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = t.sw[0];
    loadFonts(t);
    return t;
  }

  // 1) одразу, ще в <head>
  let current = apply(read() || DEFAULT).id;

  // 2) шестерня й меню — коли з'явиться DOM
  const GEAR_SVG = `
    <svg class="gear-svg" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="gear-grad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style="stop-color:var(--gear-a, var(--cy-c, #00f0ff))"/>
          <stop offset="1" style="stop-color:var(--gear-b, var(--cy-m, #ff2bd6))"/>
        </linearGradient>
      </defs>
      <!-- ротор: повільне «холосте» обертання (CSS), поверх нього — оберти від кліків (--gear-rot на .gear-svg) -->
      <g class="gear-rotor">
        <path class="gear-body" fill="url(#gear-grad)" d="${gearPath(50, 50, 48, 38, 10)}"/>
        <circle class="gear-ring" cx="50" cy="50" r="27" fill="none" stroke-width="2.5"/>
        <g class="gear-bolts">${[0, 1, 2, 3, 4].map(i => {
          const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
          return `<circle cx="${(50 + 32.5 * Math.cos(a)).toFixed(2)}" cy="${(50 + 32.5 * Math.sin(a)).toFixed(2)}" r="2.2"/>`;
        }).join('')}</g>
      </g>
    </svg>`;

  // зубчасте колесо: n зубів, трапеції між радіусами rIn і rOut
  function gearPath(cx, cy, rOut, rIn, n) {
    const pts = [];
    const step = (Math.PI * 2) / n;
    for (let i = 0; i < n; i++) {
      const a = i * step - Math.PI / 2;
      const p = (r, da) => [cx + r * Math.cos(a + da), cy + r * Math.sin(a + da)];
      pts.push(p(rIn, -step * 0.5), p(rIn, -step * 0.28), p(rOut, -step * 0.18), p(rOut, step * 0.18), p(rIn, step * 0.28));
    }
    return 'M' + pts.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join(' L') + ' Z';
  }

  let spins = 0;
  const reduced = () => window.P8Motion ? !window.P8Motion.on : matchMedia('(prefers-reduced-motion: reduce)').matches;
  // перезапуск одноразової CSS-анімації: зняти клас → reflow → поставити знову
  const replay = (el, cls) => { if (!el) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };
  const spin = (turns = 1) => {
    spins += turns;
    document.querySelectorAll('.gear-svg').forEach(s => s.style.setProperty('--gear-rot', `${spins * 120}deg`));
    document.querySelectorAll('.gear-btn').forEach(b => replay(b, 'burst'));  // кільце-хвиля від шестерні
  };

  /* Меню шестерні — короткий список налаштувань; кожен пункт відкриває своє окреме вікно (openSet). */
  const SETS = [
    { id: 'books', ico: 'books', col: 'var(--g3, #7dff4d)', name: 'Мої підручники', hint: '',
      val: () => window.MyBooks.val(), html: () => window.MyBooks.html(), on: () => !!window.MyBooks },
    { id: 'theme', ico: 'mystetstvo', col: 'var(--g6, #b77dff)', name: 'Тема сайту', hint: 'Клацай теми одну за одною — сайт змінюється одразу.',
      val: () => byId(current).name, html: themesHTML, on: () => true },
    { id: 'motion', ico: 'motion', col: 'var(--g1, #00f0ff)', name: 'Анімації', hint: 'Рух на сайті. Вимкни, якщо він відволікає або телефон гальмує.',
      val: () => MOTION.find(m => m.id === window.P8Motion.mode)?.long + (window.Xmas?.on ? ` · сніг ${window.Xmas.snow && window.P8Motion.on ? 'падає' : 'не падає'}` : ''),
      html: () => motionHTML() + snowHTML(), on: () => !!window.P8Motion },
  ];
  const ico = s => `<span class="em-in tm-ico" style="--em:${s.col}" aria-hidden="true">${window.Emblem?.(s.ico, 30) || ''}</span>`;

  function menuHTML() {
    return `
      <div class="theme-menu" id="theme-menu" role="menu" aria-label="Налаштування" hidden>
        <div class="tm-head"><span>Налаштування</span><kbd>Esc</kbd></div>
        ${SETS.filter(s => s.on()).map(s => `
          <button type="button" class="tm-row" role="menuitem" aria-haspopup="dialog" data-set="${s.id}">
            ${ico(s)}<span class="tm-txt"><b>${s.name}</b><small>${s.val()}</small></span><span class="tm-go" aria-hidden="true">›</span>
          </button>`).join('')}
      </div>`;
  }
  const syncMenu = () => SETS.filter(s => s.on()).forEach(s => {
    const el = document.querySelector(`.tm-row[data-set="${s.id}"] small`);
    if (el) el.textContent = s.val();
  });

  function themesHTML() {
    return `
        <div class="tm-list" role="radiogroup" aria-label="Тема сайту">
          ${THEMES.map((t, i) => `
            <button type="button" class="tm-item" role="radio" data-theme-id="${t.id}"
                    aria-checked="${t.id === current}" style="--i:${i};--s1:${t.sw[0]};--s2:${t.sw[1]};--s3:${t.sw[2]}">
              <span class="tm-sw" aria-hidden="true"><i></i><i></i><i></i></span>
              <span class="tm-txt"><b>${t.name}</b><small>${t.note}</small></span>
              <span class="tm-check" aria-hidden="true">✓</span>
            </button>`).join('')}
        </div>`;
  }

  /* Вікно одного налаштування. Клас .auth-modal-overlay — спільний для вікон сайту: анімації (motion.js)
     і «Назад» на телефоні (backnav.js тисне .auth-modal-close) працюють самі. */
  const openedSet = () => document.querySelector('.set-ov:not(.m-ghost)');
  function openSet(id) {
    const s = SETS.find(x => x.id === id);
    if (!s || openedSet()) return;
    const ov = document.createElement('div');
    ov.className = 'auth-modal-overlay set-ov';
    ov.setAttribute('aria-hidden', 'true');
    ov.innerHTML = `
      <div class="auth-modal-backdrop" data-set-close></div>
      <div class="auth-modal-box set-box${id !== 'motion' ? ' wide' : ''}" role="dialog" aria-modal="true" aria-labelledby="set-title">
        <header class="auth-modal-head">
          ${ico(s)}<h3 class="auth-modal-title" id="set-title">${s.name}</h3>
          <button type="button" class="auth-modal-close set-x" data-set-close aria-label="Закрити">✕</button>
          <button type="button" class="auth-modal-close set-back" data-set-back aria-label="До налаштувань" title="До налаштувань">‹</button>
        </header>
        <div class="auth-modal-body">${s.hint ? `<p class="set-hint">${s.hint}</p>` : ''}${s.html()}</div>
      </div>`;
    document.body.appendChild(ov);
    document.body.classList.add('auth-modal-open');
    requestAnimationFrame(() => ov.setAttribute('aria-hidden', 'false'));
    (ov.querySelector('[aria-checked="true"]') || ov.querySelector('.set-x')).focus({ preventScroll: true });
  }
  function closeSet(back) {
    const ov = openedSet();
    if (!ov) return;
    ov.setAttribute('aria-hidden', 'true');   // для backnav.js вікно вже закрите
    ov.remove();
    document.body.classList.remove('auth-modal-open');
    const gear = document.querySelector('.gear-btn');
    if (back && gear) toggle(gear, true); else gear?.focus({ preventScroll: true });
  }

  /* перемикач «Анімації» (стан і логіка — window.P8Motion у motion.js) */
  const MOTION = [
    { id: 'auto', label: 'Як у системі', long: 'Як у системі' },
    { id: 'on', label: 'Увімк.', long: 'Увімкнено' },
    { id: 'off', label: 'Вимк.', long: 'Вимкнено' },
  ];
  const motionNote = () => {
    const M = window.P8Motion;
    if (!M) return '';
    if (M.mode !== 'auto') return M.on ? 'Увімкнено на цьому сайті' : 'Сайт нерухомий';
    return M.system ? 'Зараз: увімкнено (як у системі)' : 'Зараз: вимкнено — у системі «менше руху»';
  };
  function motionHTML() {
    const M = window.P8Motion;
    if (!M) return '';
    const i = MOTION.findIndex(m => m.id === M.mode);
    return `
        <div class="tm-motion" role="radiogroup" aria-label="Анімації">
          <div class="tm-motion-head"><span>Картки, вікна, кнопки</span><small class="tm-motion-note">${motionNote()}</small></div>
          <div class="tm-seg" style="--seg-i:${i}">
            ${MOTION.map(m => `<button type="button" class="tm-seg-btn" role="radio" data-motion="${m.id}"
                    aria-checked="${m.id === M.mode}">${m.label}</button>`).join('')}
          </div>
        </div>`;
  }
  // вимикач «Сніг» (лише під час новорічного оформлення; стан — window.Xmas у xmas.js). Шапка, гірлянда й замети лишаються
  const snowNote = () => !window.Xmas.snow ? 'Прикраси лишаються' : window.P8Motion && !window.P8Motion.on ? 'Не падає: рух вимкнено' : 'Падає на головній і в грі';
  function snowHTML() {
    if (!window.Xmas?.on) return '';
    const on = window.Xmas.snow;
    return `
        <div class="tm-motion tm-snow" role="radiogroup" aria-label="Сніг">
          <div class="tm-motion-head"><span>Сніг</span><small class="tm-motion-note">${snowNote()}</small></div>
          <div class="tm-seg two" style="--seg-i:${on ? 0 : 1}">
            <button type="button" class="tm-seg-btn" role="radio" data-snow="on" aria-checked="${on}">Увімк.</button>
            <button type="button" class="tm-seg-btn" role="radio" data-snow="off" aria-checked="${!on}">Вимк.</button>
          </div>
        </div>`;
  }
  function syncSnow() {
    const box = document.querySelector('.tm-snow');
    if (!box) return;
    const on = window.Xmas.snow;
    box.querySelector('.tm-seg').style.setProperty('--seg-i', on ? 0 : 1);
    box.querySelectorAll('[data-snow]').forEach(b => b.setAttribute('aria-checked', String((b.dataset.snow === 'on') === on)));
    box.querySelector('.tm-motion-note').textContent = snowNote();
  }

  function syncMotion() {
    const M = window.P8Motion;
    if (!M) return;
    const i = MOTION.findIndex(m => m.id === M.mode);
    document.querySelectorAll('.tm-motion:not(.tm-snow) .tm-seg').forEach(seg => seg.style.setProperty('--seg-i', i));
    document.querySelectorAll('.tm-seg-btn[data-motion]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.motion === M.mode)));
    document.querySelectorAll('.tm-motion:not(.tm-snow) .tm-motion-note').forEach(n => { n.textContent = motionNote(); });
  }

  function mount(me) {
    const grade = me.textContent.trim() || '1–11';   // клас не вибрано
    const wrap = document.createElement('div');
    wrap.className = 'gear-wrap';
    wrap.innerHTML = `
      <button type="button" class="gear-btn" aria-haspopup="menu" aria-expanded="false" aria-controls="theme-menu"
              title="Налаштування" aria-label="Налаштування сайту">${GEAR_SVG}<span class="gear-num${grade.length > 2 ? ' all' : ''}">${grade}</span></button>
      ${menuHTML()}`;
    me.replaceWith(wrap);
    wrap.querySelector('.gear-svg').style.setProperty('--gear-rot', `${spins * 120}deg`);
  }

  const openMenu = () => document.querySelector('.gear-btn[aria-expanded="true"]');

  function toggle(btn, force) {
    const menu = btn.parentElement.querySelector('.theme-menu');
    const open = force ?? btn.getAttribute('aria-expanded') !== 'true';
    btn.setAttribute('aria-expanded', String(open));
    spin(open ? 1 : -1);
    menu.setAttribute('aria-hidden', String(!open));   // «Назад» на телефоні закриває меню, а не застосунок (backnav.js)
    if (open) {
      syncMenu();
      menu.hidden = false;
      requestAnimationFrame(() => menu.classList.add('open'));
      menu.querySelector('.tm-row')?.focus({ preventScroll: true });
    } else {
      menu.classList.remove('open');
      setTimeout(() => { if (!menu.classList.contains('open')) menu.hidden = true; }, 220);
    }
  }

  function choose(id) {
    const run = () => {
      current = apply(id).id;
      save(current);
      document.querySelectorAll('.tm-item').forEach(b => b.setAttribute('aria-checked', String(b.dataset.themeId === current)));
    };
    // нова тема «розливається» колом від шестерні (View Transitions; де їх немає — миттєво)
    const gear = document.querySelector('.gear-btn');
    if (id !== current && gear && document.startViewTransition && !reduced()) {
      const r = gear.getBoundingClientRect();
      const x = r.left + r.width / 2, y = r.top + r.height / 2;
      root.style.setProperty('--vt-x', `${x}px`);
      root.style.setProperty('--vt-y', `${y}px`);
      root.style.setProperty('--vt-r', `${Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))}px`);
      root.classList.add('theme-vt');
      const vt = document.startViewTransition(run);
      // швидке перемикання тем пропускає попередній перехід — це нормально, тема все одно ставиться (run виконується)
      vt.ready.catch(() => {});
      vt.updateCallbackDone.catch(() => {});
      vt.finished.catch(() => {}).finally(() => root.classList.remove('theme-vt'));
    } else run();
    spin(2);  // «клац» — шестерня докручується при зміні теми
    replay(document.querySelector('.gear-num'), 'pop');
  }

  function init() {
    window.P8Motion?.onChange(() => { syncMotion(); syncSnow(); });  // режим міг змінитись і в іншому місці (системне налаштування)
    const scan = () => document.querySelectorAll('.cy-me').forEach(mount);
    scan();
    new MutationObserver(scan).observe(document.body, { childList: true, subtree: true });

    // клік поза відкритим меню лише закриває його і далі НЕ проходить
    // (інакше той самий клік відкрив би картку предмета під курсором)
    document.addEventListener('click', e => {
      // клік під час «розливання» теми браузер віддає сторінці-знімку, тож самі шукаємо, на яку кнопку вікна він припав
      if (root.classList.contains('theme-vt') && e.target === root) {
        const hit = [...document.querySelectorAll('.set-ov :is(.tm-item, .tm-seg-btn, .auth-modal-close)')].find(el => {
          const r = el.getBoundingClientRect();
          return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
        });
        if (hit) hit.click();
        return;
      }
      const b = openMenu();
      if (!b || e.target.closest('.theme-menu, .gear-btn')) return;
      e.preventDefault();
      e.stopPropagation();
      toggle(b, false);
    }, true);

    document.addEventListener('click', e => {
      const btn = e.target.closest('.gear-btn');
      if (btn) { toggle(btn); return; }
      const row = e.target.closest('.tm-row');
      if (row) { toggle(row.closest('.gear-wrap').querySelector('.gear-btn'), false); openSet(row.dataset.set); return; }
      if (e.target.closest('[data-set-back]')) { if (!window.MyBooks?.back()) closeSet(true); return; }
      if (e.target.closest('[data-set-close]')) { closeSet(); return; }
      const seg = e.target.closest('.tm-seg-btn');
      if (seg?.dataset.snow) { window.Xmas.setSnow(seg.dataset.snow === 'on'); syncSnow(); spin(1); return; }
      if (seg) { window.P8Motion?.set(seg.dataset.motion); spin(1); return; }  // вікно лишається відкритим
      const item = e.target.closest('.tm-item');
      // вікно лишається відкритим: теми можна клацати одну за одною й порівнювати
      if (item) { choose(item.dataset.themeId); item.focus({ preventScroll: true }); }
    });

    document.addEventListener('keydown', e => {
      const b = openMenu(), ov = openedSet();
      if (!b && !ov) return;
      if (e.key === 'Escape') { e.preventDefault(); if (ov) closeSet(); else { toggle(b, false); b.focus(); } return; }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Home' || e.key === 'End') {
        const items = [...(ov || b.parentElement).querySelectorAll(ov ? '.tm-item, .tm-seg-btn' : '.tm-row')];
        const i = items.indexOf(document.activeElement);
        const n = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1
          : (i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
        e.preventDefault(); items[n].focus();
      }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.SiteThemes = { openSet, list: THEMES.map(t => t.id), apply: choose, get current() { return current; } };
})();
