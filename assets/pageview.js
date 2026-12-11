/* 🔍 Перегляд сторінки на весь екран (сенсорні екрани: телефон, планшет).
   Дотик до сторінки в читалці → сторінка на весь екран:
   • двома пальцями — збільшити / зменшити (до ×5); подвійний дотик — збільшити тут / повернути;
   • одним пальцем — пересувати збільшену сторінку;
   • свайп уліво/вправо (коли не збільшено) — наступна / попередня сторінка;
   • свайп униз, ✕ або кнопка «Назад» телефона — закрити.
   • телефон лежачи — сторінка на всю ширину, гортай її пальцем згори вниз; свайп убік — інша сторінка.
   Показує копію листа (.sheet) — з підсвіткою пошуку й перекладом, якщо вони ввімкнені.
   API: PageView.open({ sheet, turn(d), label() }), PageView.refresh(), PageView.isOpen(). */
(() => {
  'use strict';

  let ui = null;        // { root, box, lbl }
  let opts = null;
  let W = 0, H = 0;     // розмір листа в пікселях (як у читалці)
  let s = 1, s0 = 1, s1 = 1, tx = 0, ty = 0;   // s0 — уся сторінка в екрані, s1 — початковий масштаб
  const pts = new Map();
  let g = null;         // поточний жест
  let lastTap = 0;
  let cur = '';         // адреса (#предмет.сторінка) поточної сторінки в перегляді

  const clamp = (v, a, b) => Math.min(Math.max(v, a), b);

  function build() {
    const root = document.createElement('div');
    root.className = 'pv';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-label', 'Сторінка на весь екран');
    root.innerHTML = `<div class="pv-box"></div>
      <button class="pv-x" type="button" aria-label="Закрити">✕</button>
      <div class="pv-bar"><button class="pv-nav" data-d="-1" type="button" aria-label="Попередня сторінка">‹</button>
        <span class="pv-lbl"></span>
        <button class="pv-nav" data-d="1" type="button" aria-label="Наступна сторінка">›</button></div>
      <div class="pv-hint">Двома пальцями — збільшити</div>`;
    root.querySelector('.pv-x').addEventListener('click', () => history.back());
    root.querySelectorAll('.pv-nav').forEach(b => b.addEventListener('click', () => opts.turn(+b.dataset.d)));
    const box = root.querySelector('.pv-box');
    root.addEventListener('pointerdown', down);
    root.addEventListener('pointermove', move);
    root.addEventListener('pointerup', up);
    root.addEventListener('pointercancel', up);
    root.addEventListener('wheel', e => { e.preventDefault(); zoomAt(s * (e.deltaY < 0 ? 1.15 : 1 / 1.15), e.clientX, e.clientY); }, { passive: false });
    return { root, box, lbl: root.querySelector('.pv-lbl') };
  }

  // копія листа: без id (щоб не дублювати), без анімації перегортання
  function copy() {
    const src = opts.sheet();
    if (!src) return;
    const r = src.getBoundingClientRect();
    W = r.width; H = r.height;
    const c = src.cloneNode(true);
    c.querySelectorAll('.flip').forEach(f => f.remove());
    [c, ...c.querySelectorAll('[id]')].forEach(el => el.removeAttribute('id'));
    c.classList.add('pv-sheet');
    c.style.width = W + 'px';
    c.style.height = H + 'px';
    ui.box.replaceChildren(c);
    ui.lbl.textContent = opts.label?.() || '';
    cur = location.hash;
    fit();
  }

  function fit() {
    s0 = Math.min(innerWidth / W, innerHeight / H);
    // телефон лежачи (екран ширший за висоту) — сторінка на всю ширину, читаємо згори вниз, гортаючи пальцем
    s1 = innerWidth > innerHeight ? Math.max(s0, innerWidth / W) : s0;
    s = s1;
    tx = 0; ty = 0;
    bound();
    apply();
  }

  // не даємо «загубити» сторінку: менша за екран — по центру, більша — краї не відходять від країв екрана
  function bound() {
    const w = W * s, h = H * s;
    tx = w <= innerWidth ? (innerWidth - w) / 2 : clamp(tx, innerWidth - w, 0);
    ty = h <= innerHeight ? (innerHeight - h) / 2 : clamp(ty, innerHeight - h, 0);
  }

  function apply(anim) {
    ui.box.style.transition = anim ? 'transform .22s ease' : 'none';
    ui.box.style.transform = `translate(${tx}px, ${ty}px) scale(${s})`;
    ui.root.classList.toggle('zoomed', s > s1 * 1.02);
  }

  function zoomAt(ns, cx, cy, anim) {
    ns = clamp(ns, s0, s0 * 5);
    tx = cx - (cx - tx) * ns / s;
    ty = cy - (cy - ty) * ns / s;
    s = ns;
    bound();
    apply(anim);
  }

  function down(e) {
    if (e.target.closest('button')) return;
    try { ui.root.setPointerCapture(e.pointerId); } catch {}
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    ui.root.classList.add('touched');
    if (pts.size === 2) {
      const [a, b] = [...pts.values()];
      g = { pinch: true, d: Math.hypot(a.x - b.x, a.y - b.y), s, tx, ty, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
    } else if (pts.size === 1) {
      g = { x: e.clientX, y: e.clientY, tx, ty, t: Date.now(), moved: false };
    }
  }

  function move(e) {
    if (!pts.has(e.pointerId) || !g) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (g.pinch && pts.size >= 2) {
      const [a, b] = [...pts.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      const ns = clamp(g.s * d / g.d, s0 * 0.85, s0 * 5);
      // точка під пальцями лишається під пальцями
      tx = mx - (g.mx - g.tx) * ns / g.s;
      ty = my - (g.my - g.ty) * ns / g.s;
      s = ns;
      apply();
      return;
    }
    if (g.pinch) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (Math.hypot(dx, dy) > 8) g.moved = true;
    if (W * s > innerWidth + 1 || H * s > innerHeight + 1) {   // сторінка більша за екран — тягнемо її
      tx = g.tx + dx; ty = g.ty + dy;
      bound();
      apply();
    } else if (dy > 0 && Math.abs(dy) > Math.abs(dx)) {   // не збільшено — свайп униз «відпускає» сторінку
      ui.box.style.transition = 'none';
      ui.box.style.transform = `translate(${tx}px, ${ty + dy}px) scale(${s})`;
      ui.root.style.setProperty('--pv-fade', String(clamp(1 - dy / 400, 0.3, 1)));
    }
  }

  function up(e) {
    if (!pts.has(e.pointerId)) return;
    pts.delete(e.pointerId);
    if (!g) return;
    if (g.pinch) {
      if (pts.size === 0) {
        if (s < s0) { s = s0; }
        bound(); apply(true);
        g = null;
      } else {          // один палець лишився — продовжуємо тягнути від нього
        if (s < s0) { s = s0; bound(); apply(true); }   // зменшили менше за екран — повертаємо «на весь екран»
        const [p] = pts.values();
        g = { x: p.x, y: p.y, tx, ty, t: Date.now(), moved: true };
      }
      return;
    }
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    const zoomed = s > s1 * 1.02;
    const fitsW = W * s <= innerWidth + 1, fitsH = H * s <= innerHeight + 1;
    ui.root.style.removeProperty('--pv-fade');
    if (!g.moved) {               // дотик без руху: подвійний — збільшити/повернути
      const now = Date.now();
      if (now - lastTap < 300) {
        lastTap = 0;
        if (zoomed) { zoomAt(s1, e.clientX, e.clientY, true); }
        else zoomAt(s1 * 2.5, e.clientX, e.clientY, true);
      } else lastTap = now;
    } else {
      // свайп униз закриває, лише коли сторінку видно цілком; свайп убік гортає, коли сторінка вміщається по ширині
      if (fitsH && dy > 110 && Math.abs(dy) > Math.abs(dx)) { g = null; history.back(); return; }
      if (fitsW && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) opts.turn(dx < 0 ? 1 : -1);
      else if (fitsH) apply(true);
    }
    g = null;
  }

  function onKey(e) {
    if (e.key === 'Escape') history.back();
    else if (e.key === 'ArrowRight') opts.turn(1);
    else if (e.key === 'ArrowLeft') opts.turn(-1);
  }

  // «Назад» повертає запис, з якого відкрили перегляд; якщо там гортали — лишаємо ту сторінку, де зупинились
  function onPop() {
    close();
    if (cur && location.hash !== cur) history.replaceState(null, '', cur);
  }

  function open(o) {
    if (ui) return;
    opts = o;
    ui = build();
    document.body.appendChild(ui.root);
    document.documentElement.classList.add('pv-open');
    copy();
    history.pushState({ pv: 1 }, '');          // «Назад» на телефоні закриває перегляд, а не виходить із підручника
    addEventListener('popstate', onPop);
    addEventListener('keydown', onKey);
    addEventListener('resize', fit);
    ui.root.querySelector('.pv-x').focus({ preventScroll: true });
  }

  function close() {
    if (!ui) return;
    removeEventListener('popstate', onPop);
    removeEventListener('keydown', onKey);
    removeEventListener('resize', fit);
    ui.root.remove();
    ui = null; g = null; pts.clear();
    document.documentElement.classList.remove('pv-open');
  }

  // читалка показала нову сторінку — оновлюємо копію, щойно картинка завантажилась
  function refresh() {
    if (!ui) return;
    const img = opts.sheet()?.querySelector('img');
    if (img && !img.complete) img.addEventListener('load', () => ui && copy(), { once: true });
    else copy();
  }

  window.PageView = { open, refresh, close, isOpen: () => !!ui };
})();
