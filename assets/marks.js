/* ⭐ Закладки й 📝 нотатки до сторінок підручника.
   Усе зберігається лише в цьому браузері/телефоні (localStorage 'p8:marks'), на сервер нічого не йде.
   Ключ запису — «slug.сторінка»: { star, note, lb (надрукований номер), title (заголовок тез), t (час) }.
   app.js: Marks.head() — кнопки в шапці конспекту, Marks.body() — поле нотатки, Marks.bind() — оживити їх,
   Marks.hubCard() — картка на головній, Marks.openList() — вікно «Мої закладки». */
(() => {
  'use strict';
  const { esc } = window.P8;   // assets/core.js
  const KEY = 'p8:marks';
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
  const save = m => { try { localStorage.setItem(KEY, JSON.stringify(m)); } catch { /* приватний режим */ } };
  const get = (slug, n) => load()[`${slug}.${n}`] || {};
  function put(slug, n, patch) {
    const m = load(), k = `${slug}.${n}`;
    const r = { ...(m[k] || {}), ...patch, t: Date.now() };
    if (!r.star && !(r.note || '').trim()) delete m[k]; else m[k] = r;
    save(m);
    refreshHub();
  }
  const count = () => Object.keys(load()).length;

  const EM = (name, size) => window.Emblem ? window.Emblem(name, size) : '';   // assets/emblems.js
  function head() { return ''; }   // ☆ і 📝 тепер на лівих полях (marginBtn)
  // ☆ закладка й 📝 нотатка на лівих полях — під кнопкою «ТЕСТ»
  function marginBtn(slug, n) {
    const r = get(slug, n);
    return `<button type="button" class="nb-margin-quiz nb-mb${r.star ? ' on' : ''}" id="btn-star" aria-pressed="${!!r.star}"
        title="${r.star ? 'Прибрати закладку' : 'Додати закладку на цю сторінку'}" aria-label="Закладка на цю сторінку"><span class="nb-mq-ico" aria-hidden="true">${EM(r.star ? 'star-on' : 'star', 26) || (r.star ? '★' : '☆')}</span><span class="nb-mq-txt">ЗАКЛАДКА</span></button>
      <button type="button" class="nb-margin-quiz nb-mb${r.note ? ' on' : ''}" id="btn-note" aria-expanded="${!!r.note}"
        title="Моя нотатка до сторінки" aria-label="Моя нотатка до сторінки"><span class="nb-mq-ico" aria-hidden="true">${EM('note', 26) || '📝'}</span><span class="nb-mq-txt">НОТАТКА</span></button>`;
  }
  function body(slug, n) {
    const r = get(slug, n);
    return `<div class="nb-note" id="nb-note"${r.note ? '' : ' hidden'}>
        <label for="nb-note-ta">📝 Моя нотатка <small>(бачиш лише ти)</small></label>
        <textarea id="nb-note-ta" rows="3" maxlength="2000" placeholder="Що запам'ятати, що спитати у вчителя…">${esc(r.note || '')}</textarea>
        <small class="nb-note-st" id="nb-note-st" aria-live="polite"></small>
      </div>`;
  }
  function bind(root, book, n, lb, title) {
    const star = root.querySelector('#btn-star'), nb = root.querySelector('#btn-note');
    const box = root.querySelector('#nb-note'), ta = root.querySelector('#nb-note-ta'), st = root.querySelector('#nb-note-st');
    if (!star || !nb || !box) return;
    const meta = { lb: lb || String(n), title: title || '' };
    star.onclick = () => {
      const on = !get(book.slug, n).star;
      put(book.slug, n, { ...meta, star: on });
      star.classList.toggle('on', on);
      star.setAttribute('aria-pressed', String(on));
      star.querySelector('.nb-mq-ico').innerHTML = EM(on ? 'star-on' : 'star', 26) || (on ? '★' : '☆');
      star.title = on ? 'Прибрати закладку' : 'Додати закладку на цю сторінку';
    };
    nb.onclick = () => {
      box.hidden = !box.hidden;
      nb.setAttribute('aria-expanded', String(!box.hidden));
      if (!box.hidden) { box.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); ta.focus(); }
    };
    let timer;
    ta.addEventListener('input', () => {
      clearTimeout(timer);
      st.textContent = '';
      timer = setTimeout(() => {
        put(book.slug, n, { ...meta, note: ta.value.trim() });
        nb.classList.toggle('on', !!ta.value.trim());
        st.textContent = 'Збережено ✓';
      }, 500);
    });
  }

  // ✂️ виділене в тезах → дописати в нотатку відкритої сторінки (assets/selmenu.js); зберігає той самий обробник input
  function quote(text) {
    const ta = document.getElementById('nb-note-ta'), box = document.getElementById('nb-note'), nb = document.getElementById('btn-note');
    if (!ta || !box || !text) return false;
    const add = `«${text}»`, cur = ta.value.replace(/\s+$/, '');
    if (cur.includes(add)) { open(); return true; }
    const next = cur ? `${cur}\n${add}` : add;
    if (next.length > ta.maxLength) { window.P8.say('Нотатка вже майже заповнена — скороти її, щоб додати ще.'); open(); return false; }
    ta.value = next;
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    open();
    return true;
    function open() {
      if (box.hidden) { box.hidden = false; nb?.setAttribute('aria-expanded', 'true'); }
      box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }

  function hubCard() {
    const c = count();
    return `<button type="button" class="cy-hub-card hub-marks" data-hub="marks" style="--hub-c:#ffb84d;">
        <div class="cy-hub-head">
          <span class="cy-hub-ico" aria-hidden="true">${EM('marks', 40) || '⭐'}</span>
          <span class="cy-hub-badge${c ? ' has' : ''}" data-marks-badge>${c ? c : 'Порожньо'}</span>
        </div>
        <h4 class="cy-hub-title">Мої закладки</h4>
        <p class="cy-hub-desc">Сторінки з ⭐ і твої нотатки — усе в одному місці</p>
        <div class="cy-hub-foot"><span data-marks-foot>${c ? 'Відкрити список' : 'Натисни ☆ біля конспекту'}</span><span class="cy-arr" aria-hidden="true">→</span></div>
      </button>`;
  }
  function refreshHub() {
    const c = count();
    document.querySelectorAll('[data-marks-badge]').forEach(el => { el.textContent = c || 'Порожньо'; el.classList.toggle('has', !!c); });
    document.querySelectorAll('[data-marks-foot]').forEach(el => { el.textContent = c ? 'Відкрити список' : 'Натисни ☆ біля конспекту'; });
  }

  // вікно «Мої закладки»: групи за підручниками, найсвіжіші зверху; open(slug, page) відкриває сторінку
  function openList(books, open) {
    if (document.getElementById('mk-overlay')) return;
    const m = load();
    const by = new Map();
    for (const [k, r] of Object.entries(m).sort((a, b) => b[1].t - a[1].t)) {
      const i = k.lastIndexOf('.'), slug = k.slice(0, i), n = +k.slice(i + 1);
      const b = books.find(x => x.slug === slug);
      if (!b) continue;
      if (!by.has(slug)) by.set(slug, { b, items: [] });
      by.get(slug).items.push({ n, ...r });
    }
    const ov = document.createElement('div');
    ov.id = 'mk-overlay';
    ov.className = 'auth-modal-overlay';
    ov.setAttribute('aria-hidden', 'true');
    ov.innerHTML = `
      <div class="auth-modal-backdrop" data-close></div>
      <div class="auth-modal-box mk-box" role="dialog" aria-modal="true" aria-labelledby="mk-title">
        <header class="auth-modal-head">
          <h3 id="mk-title" class="auth-modal-title">⭐ Мої закладки й нотатки</h3>
          <button type="button" class="auth-modal-close" data-close aria-label="Закрити">✕</button>
        </header>
        <div class="auth-modal-body">
          ${by.size ? [...by.values()].map(({ b, items }) => `
            <section class="mk-book"><h4>${esc(b.subject)}</h4>
              ${items.map(r => `<div class="mk-row">
                <button type="button" class="mk-go" data-slug="${esc(b.slug)}" data-page="${r.n}">
                  <span class="mk-ico" aria-hidden="true">${r.star ? '★' : '📝'}</span>
                  <span class="mk-txt"><b>с. ${esc(r.lb)}</b>${r.title ? ` · ${esc(r.title)}` : ''}${r.note ? `<i>${esc(r.note)}</i>` : ''}</span>
                </button>
                <button type="button" class="mk-del" data-key="${esc(b.slug)}.${r.n}" aria-label="Видалити закладку й нотатку сторінки ${esc(r.lb)}" title="Видалити">🗑</button>
              </div>`).join('')}
            </section>`).join('')
          : `<p class="mk-empty">Поки порожньо. Відкрий підручник і натисни <b>☆ Закладка</b> або <b>📝 Нотатка</b> над конспектом — сторінка з'явиться тут.</p>`}
        </div>
      </div>`;
    document.body.appendChild(ov);
    requestAnimationFrame(() => ov.setAttribute('aria-hidden', 'false'));   // плавна поява (.auth-modal-overlay)
    const close = () => { ov.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    ov.addEventListener('click', async e => {
      if (e.target.closest('[data-close]')) return close();
      const go = e.target.closest('.mk-go');
      if (go) { close(); open(go.dataset.slug, +go.dataset.page); return; }
      const del = e.target.closest('.mk-del');
      if (del && await P8.ask('Видалити цю закладку разом із нотаткою?', { ok: 'Видалити', danger: true })) {
        if (!del.isConnected) return;   // вікно закладок уже закрили
        const mm = load(); delete mm[del.dataset.key]; save(mm); refreshHub();
        const row = del.closest('.mk-row'), sec = row.closest('.mk-book');
        row.remove();
        if (!sec.querySelector('.mk-row')) sec.remove();
      }
    });
    ov.querySelector('.auth-modal-close').focus();
  }

  window.Marks = { head, marginBtn, body, bind, hubCard, openList, count, quote };
})();
