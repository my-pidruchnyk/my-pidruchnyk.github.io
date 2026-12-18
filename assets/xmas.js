/* 🎄 Новорічне оформлення (з 10 грудня по 19 січня — далі вимикається саме):
   • клас html.xmas — CSS малює шапку Санти на логотипі (на телефоні — на першій літері «ПІДРУЧНИКИ»),
     гірлянду над шапкою головної і сніжні шапки на картках розділів;
   • падаючий сніг на головній (легке полотно поверх сторінки, крізь нього все натискається).
   На світлих темах (data-tone="light") сніжинки сіро-блакитні — інакше їх не видно на світлому тлі.
   Хто просить менше руху (prefers-reduced-motion) — сніг не падає. Гра бере ту саму перевірку дат: window.Xmas.on. */
(() => {
  'use strict';
  const d = new Date(), m = d.getMonth() + 1, day = d.getDate();
  const on = (m === 12 && day >= 10) || (m === 1 && day <= 19);
  window.Xmas = { on };
  if (!on) return;
  document.documentElement.classList.add('xmas');
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  let cv = null, cx = null, flakes = [], raf = 0, last = 0, w = 0, h = 0, dpr = 1;
  const home = () => !!document.querySelector('.cy-wrap') && !document.querySelector('.gm');
  function size() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    w = innerWidth; h = innerHeight;
    cv.width = w * dpr; cv.height = h * dpr;
    const n = Math.round(Math.min(70, w * h / 16000));   // на телефоні ~25, на великому екрані до 70
    while (flakes.length < n) flakes.push(flake(true));
    flakes.length = n;
  }
  function flake(any) {
    const z = Math.random();   // «глибина»: дальні — менші й повільніші
    return { x: Math.random() * w, y: any ? Math.random() * h : -10, r: 1 + z * 2.6, vy: 18 + z * 42, sw: Math.random() * 6.3, a: 0.45 + z * 0.5 };
  }
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000 || 0); last = now;
    if (!home() || document.hidden) { if (cv.style.display !== 'none') { cv.style.display = 'none'; } return; }
    cv.style.display = '';
    const light = document.documentElement.dataset.tone === 'light';
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cx.clearRect(0, 0, w, h);
    for (const f of flakes) {
      f.y += f.vy * dt; f.sw += dt * 1.3; f.x += Math.sin(f.sw) * 12 * dt;
      if (f.y > h + 8) Object.assign(f, flake(false));
      cx.globalAlpha = f.a;
      cx.fillStyle = light ? '#8fa9cc' : '#ffffff';
      cx.beginPath(); cx.arc(f.x, f.y, f.r, 0, 6.29); cx.fill();
    }
  }
  function start() {
    cv = document.createElement('canvas');
    cv.className = 'xm-snow'; cv.setAttribute('aria-hidden', 'true');
    document.body.appendChild(cv);
    cx = cv.getContext('2d');
    size(); addEventListener('resize', size);
    raf = requestAnimationFrame(frame);
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();
