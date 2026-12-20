/* 🎄 Новорічне оформлення (з 10 грудня по 19 січня — далі вимикається саме):
   • клас html.xmas + assets/xmas.css — шапка на логотипі, гірлянда, замети на картках: свій набір для кожної теми;
   • падаючий сніг на головній (легке полотно поверх сторінки, крізь нього все натискається). Сніжинки теж свої:
     8-біт — пікселі, Баухаус — фігури, Скрапбук — паперові витинанки, Петриківка — квіти-сніжинки,
     Aero — скляні кульки й кристали, Газета — чорнильні гравюри, Крейда — штрихи, Креслення — контури, Термінал — символи.
   • вимикач «Сніг» у меню тем (шестерня): window.Xmas.snow / setSnow, вибір — localStorage 'p8:snow';
   • «Зимова шухляда» на головній (homeHtml, openDrawers → assets/drawers.js).
   Хто просить менше руху (motion.js, window.P8Motion) — сніг не падає. Гра бере ту саму перевірку дат: window.Xmas.on. */
(() => {
  'use strict';
  const d = new Date(), m = d.getMonth() + 1, day = d.getDate();
  const on = (m === 12 && day >= 10) || (m === 1 && day <= 19);
  let snow = true;
  try { snow = localStorage.getItem('p8:snow') !== 'off'; } catch { /* приватний режим */ }
  const X = window.Xmas = { on, get snow() { return snow; },
    setSnow(v) { snow = !!v; try { if (snow) localStorage.removeItem('p8:snow'); else localStorage.setItem('p8:snow', 'off'); } catch { /* */ } } };
  if (!on) return;
  const css = document.createElement('link');
  css.rel = 'stylesheet'; css.href = document.currentScript.src.replace('xmas.js', 'xmas.css');
  document.head.appendChild(css);
  document.documentElement.classList.add('xmas');

  // ---- «Зимова шухляда»: плашка на головній, саме вікно вантажимо лише коли натиснули ----
  const ver = document.currentScript.src.split('v=')[1] || '1';
  const seen = () => { try { return JSON.parse(localStorage.getItem('p8:drawers'))?.length || 0; } catch { return 0; } };
  const note = () => seen() ? `Переглянуто ${seen()} з 24 карток про зиму` : '24 картки про зиму з твоїх предметів';
  X.homeHtml = () => `
          <section class="xd-home" aria-label="Зимова шухляда">
            ${window.Emblem ? window.Emblem('drawer', 44) : ''}
            <span class="xd-ht"><b>Зимова шухляда</b><small>${note()}</small></span>
            <button type="button" class="xd-open">Відкрити</button>
          </section>`;
  X.syncHome = () => { const el = document.querySelector('.xd-home small'); if (el) el.textContent = note(); };
  let loading = null;
  X.openDrawers = (books, openBook) => {
    loading ??= new Promise((ok, fail) => {
      const s = document.createElement('script');
      s.src = `assets/drawers.js?v=${ver}`;
      s.onload = ok; s.onerror = () => { loading = null; s.remove(); fail(); };
      document.head.appendChild(s);
    });
    loading.then(() => window.Drawers.open(books, openBook), () => window.P8?.say('Не вдалося відкрити шухляду — перевір інтернет і спробуй ще раз.'));
  };

  // ---- малюнки сніжинок: кожна — функція (c, R), центр у 0,0, радіус R ----
  const TAU = Math.PI * 2;
  const rays = (c, n, f) => { for (let i = 0; i < n; i++) { c.save(); c.rotate(i * TAU / n); f(i); c.restore(); } };
  const dot = (c, x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); };
  const crystal = (col, lw, tw = 2) => (c, R) => {   // класична шестикутна сніжинка з гілочками
    c.strokeStyle = col; c.lineWidth = R * lw; c.lineCap = 'round';
    rays(c, 6, () => {
      c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -R);
      for (let k = 1; k <= tw; k++) {
        const y = -R * (0.3 + k * 0.25), s = R * (0.36 - k * 0.07);
        c.moveTo(-s, y - s * 0.7); c.lineTo(0, y); c.lineTo(s, y - s * 0.7);
      }
      c.stroke();
    });
  };
  const soft = col => (c, R) => { c.fillStyle = col; dot(c, 0, 0, R * 0.55); };
  const outlined = (dark, light) => (c, R) => { crystal(dark, 0.36)(c, R * 0.9); crystal(light, 0.17)(c, R * 0.9); };
  const drafted = col => (c, R) => {   // креслярська: контур із шестикутником
    crystal(col, 0.09, 1)(c, R * 0.95);
    c.lineWidth = R * 0.08; c.beginPath();
    for (let i = 0; i < 6; i++) c.lineTo(Math.sin(i * TAU / 6) * R * 0.5, -Math.cos(i * TAU / 6) * R * 0.5);
    c.closePath(); c.stroke();
  };
  const pix = rows => (c, R) => {
    const n = rows.length, s = Math.max(1, Math.round(R * 2 / n));
    rows.forEach((r, y) => [...r].forEach((ch, x) => {
      if (ch === '.') return;
      c.fillStyle = ch === 'D' ? '#0f380f' : '#eefcc0';
      c.fillRect(Math.round((x - n / 2) * s), Math.round((y - n / 2) * s), s, s);
    }));
  };
  const shape = (path, fill) => (c, R) => {
    c.beginPath(); path(c, R); c.closePath(); c.fillStyle = fill; c.fill();
    c.strokeStyle = '#111'; c.lineWidth = R * 0.18; c.stroke();
  };
  const glyph = (ch, col) => (c, R) => {
    c.fillStyle = col; c.font = `700 ${R * 2.2}px "JetBrains Mono", monospace`;
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(ch, 0, 0);
  };
  const paper = col => (c, R) => {   // паперова витинанка з тінню
    c.shadowColor = 'rgba(60,35,10,.6)'; c.shadowBlur = R * 0.5; c.shadowOffsetY = R * 0.2;
    c.fillStyle = col; c.beginPath();
    for (let i = 0; i < 24; i++) { const a = i * TAU / 24, r = R * 0.9 * [1, 0.66, 0.82, 0.66][i % 4]; c.lineTo(Math.sin(a) * r, -Math.cos(a) * r); }
    c.closePath(); c.fill();
    c.shadowColor = 'transparent'; c.globalCompositeOperation = 'destination-out';
    rays(c, 6, () => { c.beginPath(); c.moveTo(0, -R * 0.2); c.lineTo(R * 0.12, -R * 0.42); c.lineTo(0, -R * 0.66); c.lineTo(-R * 0.12, -R * 0.42); c.fill(); });
    c.globalCompositeOperation = 'source-over';
  };
  const petal = (main, tip, core) => (c, R) => {   // петриківська квітка-сніжинка: мазки-пелюстки й крапки
    rays(c, 6, () => {
      c.fillStyle = main; c.beginPath(); c.moveTo(0, -R * 0.14);
      c.quadraticCurveTo(R * 0.34, -R * 0.5, 0, -R * 0.8); c.quadraticCurveTo(-R * 0.34, -R * 0.5, 0, -R * 0.14); c.fill();
      c.fillStyle = tip; dot(c, 0, -R * 0.92, R * 0.09);
    });
    c.rotate(TAU / 12); c.fillStyle = tip; rays(c, 6, () => dot(c, 0, -R * 0.55, R * 0.08));
    c.fillStyle = core; dot(c, 0, 0, R * 0.17);
  };
  const bubble = (c, R) => {   // скляна кулька з відблиском
    const g = c.createRadialGradient(0, R * 0.3, R * 0.1, 0, 0, R * 0.8);
    g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(0.65, 'rgba(160,220,255,.75)'); g.addColorStop(1, 'rgba(10,119,189,.9)');
    c.fillStyle = g; dot(c, 0, 0, R * 0.8);
    c.fillStyle = 'rgba(255,255,255,.9)'; c.beginPath(); c.ellipse(0, -R * 0.38, R * 0.42, R * 0.22, 0, 0, TAU); c.fill();
  };
  const engraved = (c, R) => { crystal('#1a1a1a', 0.1)(c, R * 0.95); c.lineWidth = R * 0.07; c.beginPath(); c.arc(0, 0, R * 0.3, 0, TAU); c.stroke(); };
  const star8 = col => (c, R) => {
    c.fillStyle = col; c.beginPath();
    for (let i = 0; i < 16; i++) { const a = i * TAU / 16, r = R * (i % 2 ? 0.28 : i % 4 ? 0.6 : 0.95); c.lineTo(Math.sin(a) * r, -Math.cos(a) * r); }
    c.fill();
  };
  const PX1 = ['...D...', '.D.D.D.', '..DWD..', 'DDWWWDD', '..DWD..', '.D.D.D.', '...D...'], PX2 = ['.DD.', 'DWWD', 'DWWD', '.DD.'];

  // n — густота, r — радіус від/до, a — непрозорість, spin — чи крутиться, step — рух ривками (8-біт, термінал)
  const SETS = {
    neon:       { n: 0.8, r: [3, 7], a: 0.8, spin: 1, art: [soft('#ffffff'), crystal('#00f0ff', 0.14), crystal('#ff2bd6', 0.14)] },
    space:      { n: 1, r: [2, 6.5], a: 0.9, spin: 1, art: [soft('#ffffff'), soft('#ffffff'), crystal('#dff3ff', 0.13)] },
    chalk:      { n: 0.7, r: [4, 8], a: 0.8, spin: 1, art: [crystal('#f3f3ea', 0.2, 1), soft('#f3f3ea'), crystal('#f3f3ea', 0.16)] },
    blueprint:  { n: 0.7, r: [4, 9], a: 0.85, spin: 1, art: [crystal('#ffffff', 0.11), drafted('#ffffff')] },
    pixel:      { n: 0.6, r: [4, 10.5], a: 1, step: 4, art: [pix(PX1), pix(PX2)] },
    bauhaus:    { n: 0.5, r: [5, 9], a: 0.92, spin: 1, art: [
      shape((c, R) => c.arc(0, 0, R * 0.75, 0, TAU), '#fff'),
      shape((c, R) => { c.moveTo(0, -R * 0.85); c.lineTo(R * 0.8, R * 0.6); c.lineTo(-R * 0.8, R * 0.6); }, '#f4b400'),
      shape((c, R) => c.rect(-R * 0.65, -R * 0.65, R * 1.3, R * 1.3), '#fff'),
      crystal('#003f88', 0.24, 1), crystal('#d62828', 0.24, 1)] },
    scrapbook:  { n: 0.5, r: [7, 13], a: 1, spin: 1, art: [paper('#fffdf6'), paper('#8ecbe6'), paper('#fffdf6'), paper('#e98595'), paper('#8ecbe6')] },
    petrykivka: { n: 0.5, r: [7, 12], a: 0.9, spin: 1, art: [petal('#3f6fa8', '#8fb4dc', '#c8961e'), petal('#5b8fc9', '#b3261e', '#b3261e'), crystal('#3f6fa8', 0.13)] },
    aero:       { n: 0.6, r: [5, 10], a: 0.95, spin: 1, art: [outlined('#2a8fd0', '#ffffff'), bubble, outlined('#2a8fd0', '#ffffff')] },
    newspaper:  { n: 0.5, r: [5, 10], a: 0.8, spin: 1, art: [engraved, star8('#1a1a1a'), engraved, star8('#9b1c1c')] },
    crt:        { n: 0.6, r: [4, 8], a: 0.85, step: 3, art: [glyph('*', '#ffb000'), glyph('+', '#ff8c00'), glyph('·', '#ffd98a')] },
  };

  let cv = null, cx = null, flakes = [], last = 0, w = 0, h = 0, dpr = 1, theme = null, set = null, sprites = [];
  const SIZES = 3;   // кожен малюнок готуємо наперед у трьох розмірах — у кадрі лише копіюємо, телефону легко
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const falling = () => snow && (window.P8Motion ? window.P8Motion.on : !still.matches);
  const home = () => !!document.querySelector('.cy-wrap') && !document.querySelector('.gm');
  function build() {
    sprites = set.art.flatMap(art => Array.from({ length: SIZES }, (_, i) => {
      const R = set.r[0] + (set.r[1] - set.r[0]) * i / (SIZES - 1), box = Math.ceil(R + 4) * 2;
      const s = document.createElement('canvas'); s.width = s.height = Math.round(box * dpr);
      const c = s.getContext('2d'); c.scale(dpr, dpr); c.translate(box / 2, box / 2);
      art(c, R);
      return { s, box };
    }));
    const n = Math.round(Math.max(14, Math.min(70, w * h / 16000) * set.n));
    flakes = Array.from({ length: n }, () => flake(true));
  }
  function size() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    w = innerWidth; h = innerHeight;
    cv.width = w * dpr; cv.height = h * dpr;
    if (set) build();
  }
  function flake(any) {
    const z = Math.floor(Math.random() * SIZES);   // «глибина»: дальні — менші й повільніші
    return { x: Math.random() * w, y: any ? Math.random() * h : -16, k: Math.floor(Math.random() * set.art.length) * SIZES + z,
      vy: 18 + z * 14 + Math.random() * 14, sw: Math.random() * 6.3, rot: Math.random() * 6.3, vr: (Math.random() - 0.5) * 1.2, a: set.a * (0.75 + z * 0.125) };
  }
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000 || 0); last = now;
    if (!falling() || !home() || document.hidden) { if (cv.style.display !== 'none') cv.style.display = 'none'; return; }
    cv.style.display = '';
    const t = document.documentElement.dataset.theme || 'neon';
    if (t !== theme) { theme = t; set = SETS[t] || SETS.space; build(); }   // тему змінили — інші сніжинки
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cx.clearRect(0, 0, w, h);
    const q = set.step ? v => Math.round(v / set.step) * set.step : v => v;
    for (const f of flakes) {
      f.y += f.vy * dt; f.sw += dt * 1.3; f.rot += f.vr * dt; f.x += Math.sin(f.sw) * 12 * dt;
      if (f.y > h + 16) Object.assign(f, flake(false));
      const { s, box } = sprites[f.k];
      cx.save();
      cx.globalAlpha = f.a; cx.translate(q(f.x), q(f.y));
      if (set.spin) cx.rotate(f.rot);
      cx.drawImage(s, -box / 2, -box / 2, box, box);
      cx.restore();
    }
  }
  function start() {
    cv = document.createElement('canvas');
    cv.className = 'xm-snow'; cv.setAttribute('aria-hidden', 'true');
    document.body.appendChild(cv);
    cx = cv.getContext('2d');
    size();
    // на телефоні панель адреси весь час міняє висоту — не скидаємо сніг через дрібниці
    addEventListener('resize', () => { if (innerWidth !== w || Math.abs(innerHeight - h) > 140) size(); });
    requestAnimationFrame(frame);
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();
