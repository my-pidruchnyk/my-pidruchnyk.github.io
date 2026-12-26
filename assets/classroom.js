/* 👥 Клас учителя.
   Учень: на головній — «Мій клас»: вводить код класу від учителя та ім'я з першою літерою прізвища.
          Далі сайт сам надсилає на сервер короткий підсумок: прочитані сторінки, тести (по предметах),
          серію днів, кількість помилок у банку. Більше нічого (ні закладок, ні нотаток, ні відповідей).
          Вийти з класу — його дані на сервері видаляються.
   Вчитель: «Кабінет вчителя» → «👥 Мої класи»: створити клас (отримати код), бачити учнів, прибрати учня.
   Сервер — server/src/index.js (Cloudflare Worker), адреса — window.P8_API (assets/auth.js).
   Зберігається в браузері: 'p8:class' = { id, secret, className, code, synced }. */
(() => {
  'use strict';
  const { esc } = window.P8;   // assets/core.js
  const API = () => window.P8_API;
  const KEY = 'p8:class';
  const SYNC_EVERY = 60e3;   // не частіше ніж раз на хвилину — 100 учнів не навантажать сервер
  const me = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
  const setMe = v => { try { v ? localStorage.setItem(KEY, JSON.stringify(v)) : localStorage.removeItem(KEY); } catch { /* */ } };
  let books = null;
  const bookName = async slug => {
    try { books ??= window.P8.allBooks(await (await fetch(window.P8.BOOKS)).json(), true); } catch { books = []; }
    return books.find(b => b.slug === slug)?.subject || (slug === 'різне' ? 'Кілька предметів' : slug);
  };

  async function call(path, { method = 'GET', body, token } = {}) {
    const headers = {};
    if (body) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = 'Bearer ' + token;
    let r;
    try { r = await fetch(API() + path, { method, headers, body: body ? JSON.stringify(body) : undefined, keepalive: method === 'POST' }); }
    catch { throw new Error('Немає зв\'язку з сервером. Перевір інтернет.'); }
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(d.error || 'Помилка ' + r.status); e.status = r.status; throw e; }
    return d;
  }

  /* ---------------- учень ---------------- */
  function summary() {
    const s = window.Progress?.stats?.() || {};
    const mist = {};
    for (const e of window.MistakeBank?.all?.() || []) { const k = e.slug || e.subject || 'різне'; mist[k] = (mist[k] || 0) + 1; }
    return {
      read: s.pagesRead || 0, pagesBy: s.pagesBy || {},
      streak: s.streak || 0, best: s.best || 0, days: s.daysTotal || 0, lastDay: s.lastDay || '',
      tests: s.tests || 0, acc: s.accuracy ?? -1, testsBy: s.testsBy || {},
      mistakes: window.MistakeBank?.count?.() || 0, mistBy: mist,
    };
  }
  let last = 0, timer = null;
  function sync(force) {
    const m = me();
    if (!m || !navigator.onLine) return;
    clearTimeout(timer);
    const wait = force ? 0 : Math.max(0, last + SYNC_EVERY - Date.now());
    timer = setTimeout(async () => {
      last = Date.now();
      try {
        const d = await call('/sync', { method: 'POST', body: { id: m.id, secret: m.secret, data: summary() } });
        setMe({ ...m, className: d.className || m.className, synced: Date.now(), gone: false });
      } catch (e) {
        if (e.status === 404) setMe({ ...m, gone: true });   // учителя прибрав учня або видалив клас
      }
      paint();
    }, wait);
  }
  // сторінки рахуються «прочитаними» через 8 с — надішлемо підсумок, коли учень іде зі сторінки чи ховає вкладку
  addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') sync(true); });

  function homeHtml() {
    return `<section class="cy-class" id="cy-class" aria-label="Мій клас"></section>`;
  }
  function ago(t) {
    if (!t) return 'ще ні разу';
    const m = Math.round((Date.now() - t) / 60e3);
    return m < 1 ? 'щойно' : m < 60 ? `${m} хв тому` : m < 1440 ? `${Math.round(m / 60)} год тому` : new Date(t).toLocaleDateString('uk-UA');
  }
  function paint() {
    const el = document.getElementById('cy-class');
    if (!el) return;
    const m = me();
    if (!m) {
      el.innerHTML = `<span class="cl-ico" aria-hidden="true">👥</span>
        <span class="cl-t"><b>Мій клас</b><small>Вчитель дав код класу? Приєднайся — і він бачитиме твій прогрес.</small></span>
        <button type="button" class="cl-btn" data-cl="join">Приєднатися</button>`;
    } else if (m.gone) {
      el.innerHTML = `<span class="cl-ico" aria-hidden="true">👥</span>
        <span class="cl-t"><b>Тебе більше немає в класі «${esc(m.className)}»</b><small>Можливо, вчитель видалив клас. Можна приєднатися знову з новим кодом.</small></span>
        <button type="button" class="cl-btn" data-cl="forget">Зрозуміло</button>`;
    } else {
      el.innerHTML = `<span class="cl-ico" aria-hidden="true">👥</span>
        <span class="cl-t"><b>Клас «${esc(m.className)}» · ${esc(m.name || '')}</b><small>Вчитель бачить твій прогрес · оновлено ${ago(m.synced)}</small></span>
        <button type="button" class="cl-btn ghost" data-cl="leave">Вийти</button>`;
    }
    el.onclick = async e => {
      const a = e.target.closest('[data-cl]')?.dataset.cl;
      if (a === 'join') openJoin();
      else if (a === 'forget') { setMe(null); paint(); }
      else if (a === 'leave' && await P8.ask('Вийти з класу? Вчитель більше не бачитиме твій прогрес, а твої дані на сервері буде видалено. Сам прогрес у телефоні лишиться.', { ok: 'Вийти', danger: true })) {
        call('/leave', { method: 'POST', body: { id: m.id, secret: m.secret } }).catch(() => {});
        setMe(null); paint();
      }
    };
  }
  function onHome() { paint(); sync(); }

  function modal(id, title, inner) {
    document.getElementById(id)?.remove();
    const ov = document.createElement('div');
    ov.id = id;
    ov.className = 'auth-modal-overlay';
    ov.setAttribute('aria-hidden', 'true');
    ov.innerHTML = `<div class="auth-modal-backdrop" data-close></div>
      <div class="auth-modal-box cl-box" role="dialog" aria-modal="true" aria-labelledby="${id}-t">
        <header class="auth-modal-head"><h3 id="${id}-t" class="auth-modal-title">${title}</h3>
          <button type="button" class="auth-modal-close" data-close aria-label="Закрити">✕</button></header>
        <div class="auth-modal-body">${inner}</div></div>`;
    document.body.appendChild(ov);
    requestAnimationFrame(() => ov.setAttribute('aria-hidden', 'false'));
    const close = () => { ov.remove(); removeEventListener('keydown', onKey); };
    const onKey = e => { if (e.key === 'Escape') close(); };
    addEventListener('keydown', onKey);
    ov.addEventListener('click', e => { if (e.target.closest('[data-close]')) close(); });
    return { ov, close, body: ov.querySelector('.auth-modal-body') };
  }

  function openJoin() {
    const { ov, close } = modal('cl-join', '👥 Приєднатися до класу', `
      <form class="cl-form" id="cl-join-f">
        <label>Код класу <small>(дав учитель, 6 знаків)</small>
          <input id="cl-code" maxlength="8" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Напр. K7MP2Q" required></label>
        <label>Ім'я та перша літера прізвища
          <input id="cl-name" maxlength="40" autocomplete="off" placeholder="Напр. Олена К." required></label>
        <p class="cl-note">🔒 Вчитель бачитиме лише: скільки сторінок ти прочитав, твої тести, серію днів і кількість помилок у банку. Закладки, нотатки й відповіді — ні. Вийти з класу можна будь-коли.</p>
        <p class="cl-err" id="cl-err" hidden></p>
        <div class="auth-actions"><button type="submit" class="auth-submit-btn" id="cl-go">Приєднатися</button>
          <button type="button" class="auth-cancel-btn" data-close>Скасувати</button></div>
      </form>`);
    const f = ov.querySelector('#cl-join-f'), err = ov.querySelector('#cl-err'), go = ov.querySelector('#cl-go');
    ov.querySelector('#cl-code').focus();
    f.onsubmit = async e => {
      e.preventDefault();
      err.hidden = true; go.disabled = true;
      try {
        const name = ov.querySelector('#cl-name').value;
        const d = await call('/join', { method: 'POST', body: { code: ov.querySelector('#cl-code').value, name } });
        setMe({ id: d.id, secret: d.secret, className: d.className, code: d.code, name: name.replace(/\s+/g, ' ').trim(), synced: 0 });
        close(); paint(); sync(true);
      } catch (x) { err.textContent = x.message; err.hidden = false; }
      go.disabled = false;
    };
  }

  /* ---------------- вчитель ---------------- */
  const tok = () => window.TeacherAuth?.token();
  async function openTeacher() {
    if (!tok()) { window.TeacherAuth?.openAuthModal(); return; }
    const { ov, body } = modal('cl-teacher', '👥 Мої класи', '<p class="cl-load">Завантажую…</p>');
    ov.querySelector('.auth-modal-box').classList.add('cl-wide');
    const fail = x => {
      if (x.status === 401) { window.TeacherAuth?.logout(); body.innerHTML = '<p class="cl-err">Сесія закінчилась — увійдіть як вчитель ще раз.</p>'; }
      else body.innerHTML = `<p class="cl-err">${esc(x.message)}</p>`;
    };
    async function list() {
      body.innerHTML = '<p class="cl-load">Завантажую…</p>';
      let d;
      try { d = await call('/teacher/classes', { token: tok() }); } catch (x) { return fail(x); }
      body.innerHTML = `
        <form class="cl-new" id="cl-new"><input id="cl-new-name" maxlength="30" placeholder="Назва класу, напр. 8-А" required>
          <button type="submit" class="auth-submit-btn">＋ Створити клас</button></form>
        ${d.classes.length ? d.classes.map(c => `
          <div class="cl-row">
            <button type="button" class="cl-open" data-code="${esc(c.code)}"><b>${esc(c.name)}</b>
              <span>код для учнів: <code>${esc(c.code)}</code> · учнів: ${c.students}</span></button>
            <button type="button" class="cl-del" data-del="${esc(c.code)}" data-name="${esc(c.name)}" title="Видалити клас" aria-label="Видалити клас ${esc(c.name)}">🗑</button>
          </div>`).join('') : '<p class="cl-note">Класів ще немає. Створіть клас і дайте учням його код — вони введуть його на головній у блоці «👥 Мій клас».</p>'}`;
      body.querySelector('#cl-new').onsubmit = async e => {
        e.preventDefault();
        try { await call('/teacher/classes', { method: 'POST', token: tok(), body: { name: body.querySelector('#cl-new-name').value } }); list(); }
        catch (x) { fail(x); }
      };
    }
    async function one(code) {
      body.innerHTML = '<p class="cl-load">Завантажую…</p>';
      let d;
      try { d = await call('/teacher/classes/' + code, { token: tok() }); } catch (x) { return fail(x); }
      // дані учня приходять із сервера як є — у HTML пускаємо лише числа (інакше рядок з <img onerror> виконався б у вчителя)
      const N = v => (Number.isFinite(+v) ? +v : 0);
      const pct = (c, t) => N(t) ? Math.round(N(c) / N(t) * 100) + '%' : '—';
      const rows = await Promise.all(d.students.map(async s => {
        const x = s.data || {};
        const subj = new Set([...Object.keys(x.pagesBy || {}), ...Object.keys(x.testsBy || {}), ...Object.keys(x.mistBy || {})]);
        const det = (await Promise.all([...subj].map(async k => {
          const t = x.testsBy?.[k];
          return `<tr><td>${esc(await bookName(k))}</td><td>${N(x.pagesBy?.[k])}</td><td>${t ? `${N(t.n)} · ${pct(t.c, t.t)}` : '—'}</td><td>${N(x.mistBy?.[k])}</td></tr>`;
        }))).join('');
        return `<details class="cl-st"><summary>
            <b>${esc(s.name)}</b>
            <span title="Серія днів">🔥 ${N(x.streak)}</span>
            <span title="Прочитано сторінок">📖 ${N(x.read)}</span>
            <span title="Тести · правильних">⚡ ${N(x.tests)}${N(x.acc) > 0 || x.acc === 0 ? ` · ${N(x.acc)}%` : ''}</span>
            <span title="Помилок у банку">🔁 ${N(x.mistakes)}</span>
            <small>${s.last_seen ? 'був ' + ago(s.last_seen) : ''}</small></summary>
          ${det ? `<table class="cl-tb"><thead><tr><th>Предмет</th><th>Сторінок</th><th>Тести · %</th><th>Помилок</th></tr></thead><tbody>${det}</tbody></table>` : '<p class="cl-note">Учень ще нічого не читав.</p>'}
          <p class="cl-meta">Днів навчання: ${N(x.days)} · рекорд серії: ${N(x.best)} · востаннє вчився: ${esc(x.lastDay || '—')}
            <button type="button" class="cl-kick" data-kick="${esc(s.id)}" data-name="${esc(s.name)}">Прибрати з класу</button></p>
        </details>`;
      }));
      const rep = await report(d, N);
      body.innerHTML = `<button type="button" class="cl-back" id="cl-back">← Усі класи</button>
        <h4 class="cl-h">${esc(d.name)} <span>код для учнів: <code>${esc(d.code)}</code></span></h4>
        <p class="cl-note">Учні вводять цей код на головній у блоці «👥 Мій клас». Дані оновлюються, коли учень заходить на сайт. Натисніть на учня — деталі по предметах.</p>
        ${d.students.length ? `${rep.html}
        <div class="cl-exp">
          <button type="button" class="cl-btn" data-exp="csv">⬇ Завантажити таблицю Excel</button>
          <button type="button" class="cl-btn ghost" data-exp="copy">📋 Копіювати</button>
          <small class="cl-exp-st" aria-live="polite">Відкривається в Excel чи Google Таблицях</small>
        </div>` : ''}
        ${rows.join('') || '<p class="cl-note">У класі ще немає учнів.</p>'}`;
      body.querySelector('#cl-back').onclick = list;
      body.onclick = async e => {
        const x = e.target.closest('[data-exp]');
        if (x) {
          const st = body.querySelector('.cl-exp-st');
          if (x.dataset.exp === 'csv' && window.P8.inApp) {
            st.textContent = 'Застосунок не вміє зберігати файли. Натисніть «Копіювати» і вставте в таблицю або відкрийте сайт у браузері.';
          } else if (x.dataset.exp === 'csv') {
            download(`Клас ${d.name} — ${new Date().toLocaleDateString('uk-UA')}.xlsx`, window.Xlsx.blob(rep.sheets));
            st.textContent = 'Файл збережено в «Завантаження». Якщо не з\'явився — натисніть «Копіювати» і вставте в таблицю.';
          } else {
            st.textContent = await copy(rep.table.map(r => r.map(cell).join('\t')).join('\n'))
              ? 'Скопійовано. Відкрийте Excel чи Google Таблиці й вставте (Ctrl+V).' : 'Не вдалося скопіювати — спробуйте «Завантажити таблицю».';
          }
          return;
        }
        const k = e.target.closest('[data-kick]');
        if (k && await P8.ask(`Прибрати ${k.dataset.name} з класу? Його дані на сервері буде видалено.`, { ok: 'Прибрати', danger: true })) {
          try { await call('/teacher/students/' + k.dataset.kick, { method: 'DELETE', token: tok() }); one(code); } catch (x) { fail(x); }
        }
      };
    }
    body.addEventListener('click', async e => {
      const o = e.target.closest('[data-code]');
      if (o) return one(o.dataset.code);
      const del = e.target.closest('[data-del]');
      if (del && await P8.ask(`Видалити клас «${del.dataset.name}» разом з усіма учнями? Це не можна скасувати.`, { ok: 'Видалити', danger: true })) {
        try { await call('/teacher/classes/' + del.dataset.del, { method: 'DELETE', token: tok() }); list(); } catch (x) { fail(x); }
      }
    });
    list();
  }

  /* ---------------- вивантаження для вчителя ----------------
     Таблиця (Excel, assets/xlsx.js): учень → загальні показники + по кожному предмету (сторінки, тести, % правильних, помилки).
     Підсумок над списком: найслабші предмети класу за % правильних і хто давно не заходив. */
  async function report(d, N) {
    const subj = new Set();
    for (const s of d.students) { const x = s.data || {}; for (const o of [x.pagesBy, x.testsBy, x.mistBy]) Object.keys(o || {}).forEach(k => subj.add(k)); }
    const keys = [...subj];
    const names = await Promise.all(keys.map(bookName));
    const order = keys.map((k, i) => [k, names[i]]).sort((a, b) => a[1].localeCompare(b[1], 'uk'));
    const pc = (c, t) => (N(t) ? Math.round(N(c) / N(t) * 100) : '');
    const day = t => (t ? new Date(t).toLocaleDateString('uk-UA') : '');
    const head = ['Учень', 'Був на сайті', 'Серія днів', 'Рекорд серії', 'Днів навчання', 'Прочитано сторінок', 'Тестів', '% правильних', 'Помилок у банку'];
    for (const [, n] of order) head.push(`${n}: сторінок`, `${n}: тестів`, `${n}: % правильних`, `${n}: помилок`);
    const table = [head];
    const agg = {};   // предмет → сума правильних / питань / учнів з тестами
    for (const s of d.students) {
      const x = s.data || {};
      const acc = x.acc === 0 || N(x.acc) > 0 ? N(x.acc) : '';
      const r = [String(s.name || ''), day(s.last_seen), N(x.streak), N(x.best), N(x.days), N(x.read), N(x.tests), acc, N(x.mistakes)];
      for (const [k] of order) {
        const tt = x.testsBy?.[k];
        r.push(N(x.pagesBy?.[k]), tt ? N(tt.n) : 0, tt ? pc(tt.c, tt.t) : '', N(x.mistBy?.[k]));
        if (tt && N(tt.t)) { const a = agg[k] ??= { c: 0, t: 0, n: 0 }; a.c += N(tt.c); a.t += N(tt.t); a.n++; }
      }
      table.push(r);
    }
    // слабкі предмети: щонайменше 10 відповідей у класі, найнижчий % правильних — угорі
    const weak = order.filter(([k]) => agg[k]?.t >= 10).map(([k, n]) => ({ n, p: Math.round(agg[k].c / agg[k].t * 100), who: agg[k].n }))
      .sort((a, b) => a.p - b.p).slice(0, 3);
    const WEEK = 7 * 864e5;
    const away = d.students.filter(s => !s.last_seen || Date.now() - s.last_seen > WEEK).map(s => s.name);
    const html = (weak.length || away.length) ? `<div class="cl-sum">
        ${weak.length ? `<p><b>Слабші предмети класу</b> (за % правильних у тестах):<br>${weak.map(w =>
          `<span class="cl-chip${w.p < 60 ? ' low' : ''}">${esc(w.n)} — ${w.p}% <small>(${P8.plural(w.who, 'учень', 'учні', 'учнів')})</small></span>`).join(' ')}</p>` : ''}
        ${away.length ? `<p><b>Не заходили понад тиждень:</b> ${away.map(esc).join(', ')}</p>` : ''}
      </div>` : '';
    return { table, html, sheets: sheets(d, N, order, agg, weak, away) };
  }

  // гарна таблиця Excel: аркуш «Учні» (кольорові відсотки, закріплена шапка, фільтри, середнє по класу) і «Підсумок»
  function sheets(d, N, order, agg, weak, away) {
    const X = window.Xlsx, WEEK = 7 * 864e5, now = Date.now();
    const pctCell = (c, t) => {
      if (!N(t)) return { v: '', s: 'pct' };
      const v = Math.round(N(c) / N(t) * 100) / 100;
      return { v, s: v >= 0.8 ? 'good' : v >= 0.6 ? 'mid' : 'low' };
    };
    const accCell = a => (a === 0 || N(a) > 0 ? pctCell(N(a), 100) : { v: '', s: 'pct' });
    const BASE = ['Учень', 'Був на сайті', 'Серія днів', 'Рекорд серії', 'Днів навчання', 'Прочитано сторінок', 'Тестів', '% правильних', 'Помилок у банку'];
    const SUB = ['Сторінок', 'Тестів', '% прав.', 'Помилок'];
    const nb = BASE.length, last = nb + order.length * 4 - 1, wide = X.col(Math.max(last, 8));
    const title = [{ v: `Клас ${d.name} — звіт «Мій підручник»`, s: 'title' }];
    const sub = [{ v: `Станом на ${new Date().toLocaleString('uk-UA', { dateStyle: 'long', timeStyle: 'short' })} · учнів: ${d.students.length} · код класу ${d.code}`, s: 'sub' }];
    const h1 = BASE.map(v => ({ v, s: 'head' })), h2 = BASE.map(() => ({ v: '', s: 'head' }));
    const merges = BASE.map((_, i) => `${X.col(i)}3:${X.col(i)}4`);
    order.forEach(([, n], j) => {
      const c0 = nb + j * 4;
      h1.push({ v: n, s: 'head' }, { v: '', s: 'head' }, { v: '', s: 'head' }, { v: '', s: 'head' });
      SUB.forEach(v => h2.push({ v, s: 'head2' }));
      merges.push(`${X.col(c0)}3:${X.col(c0 + 3)}3`);
    });
    merges.push(`A1:${wide}1`, `A2:${wide}2`);
    const rows = [title, sub, h1, h2];
    const studs = [...d.students].sort((a, b) => String(a.name).localeCompare(String(b.name), 'uk'));
    studs.forEach((s, i) => {
      const x = s.data || {}, z = i % 2 ? 'zebra' : 'num';
      const seen = s.last_seen ? { v: X.day(s.last_seen), s: now - s.last_seen > WEEK ? 'dateOld' : 'date' } : { v: 'ще не заходив', s: 'never' };
      const r = [{ v: String(s.name || ''), s: i % 2 ? 'nameZ' : 'name' }, seen,
        { v: N(x.streak), s: z }, { v: N(x.best), s: z }, { v: N(x.days), s: z }, { v: N(x.read), s: z }, { v: N(x.tests), s: z },
        accCell(x.acc), { v: N(x.mistakes), s: z }];
      for (const [k] of order) {
        const tt = x.testsBy?.[k];
        r.push({ v: N(x.pagesBy?.[k]), s: z }, { v: tt ? N(tt.n) : 0, s: z }, tt ? pctCell(tt.c, tt.t) : { v: '', s: 'pct' }, { v: N(x.mistBy?.[k]), s: z });
      }
      rows.push(r);
    });
    // середнє по класу: числа — середнє на учня, % — усі правильні / усі відповіді
    const n = studs.length || 1, avg = f => Math.round(studs.reduce((a, s) => a + N(f(s.data || {})), 0) / n * 10) / 10;
    const accs = studs.map(s => s.data?.acc).filter(a => a === 0 || N(a) > 0);
    const tot = [{ v: 'Середнє по класу', s: 'tot' }, { v: '', s: 'tot' }, { v: avg(x => x.streak), s: 'totNum' }, { v: avg(x => x.best), s: 'totNum' },
      { v: avg(x => x.days), s: 'totNum' }, { v: avg(x => x.read), s: 'totNum' }, { v: avg(x => x.tests), s: 'totNum' },
      { v: accs.length ? Math.round(accs.reduce((a, b) => a + N(b), 0) / accs.length) / 100 : '', s: 'totPct' }, { v: avg(x => x.mistakes), s: 'totNum' }];
    for (const [k] of order) {
      const a = agg[k];
      tot.push({ v: avg(x => x.pagesBy?.[k]), s: 'totNum' }, { v: avg(x => x.testsBy?.[k]?.n), s: 'totNum' },
        { v: a?.t ? Math.round(a.c / a.t * 100) / 100 : '', s: 'totPct' }, { v: avg(x => x.mistBy?.[k]), s: 'totNum' });
    }
    rows.push(tot);
    const cols = [26, 13, 9, 9, 10, 11, 8, 11, 10, ...order.flatMap(() => [9, 8, 9, 9])];
    const main = { name: 'Учні', rows, cols, merges, heights: { 2: 32, 3: 30 }, freeze: { row: 4, col: 1 }, filter: `A4:${X.col(last)}${4 + studs.length}` };

    // аркуш «Підсумок»: предмети від найслабшого, хто давно не заходив, пояснення кольорів
    const sr = [[{ v: `Підсумок класу ${d.name}`, s: 'title' }], [{ v: 'Предмети — від найслабшого за % правильних відповідей у тестах', s: 'sub' }], [],
      ['Предмет', 'Учнів з тестами', 'Відповідей', '% правильних', 'Прочитано сторінок', 'Помилок у банку'].map(v => ({ v, s: 'head' }))];
    const subj = order.map(([k, nm]) => ({ nm, a: agg[k], pages: studs.reduce((s, x) => s + N(x.data?.pagesBy?.[k]), 0), mist: studs.reduce((s, x) => s + N(x.data?.mistBy?.[k]), 0) }))
      .sort((p, q) => (p.a?.t ? p.a.c / p.a.t : 2) - (q.a?.t ? q.a.c / q.a.t : 2));
    subj.forEach(({ nm, a, pages, mist }, i) => {
      const z = i % 2 ? 'zebra' : 'num';
      sr.push([{ v: nm, s: i % 2 ? 'nameZ' : 'name' }, { v: a?.n || 0, s: z }, { v: a?.t || 0, s: z }, a?.t ? pctCell(a.c, a.t) : { v: '', s: 'pct' }, { v: pages, s: z }, { v: mist, s: z }]);
    });
    if (!subj.length) sr.push([{ v: 'Учні ще не читали підручників і не проходили тестів.', s: 'note' }]);
    sr.push([], [{ v: 'Не заходили понад тиждень', s: 'h2' }]);
    if (away.length) away.forEach(nm => sr.push([{ v: String(nm), s: 'text' }]));
    else sr.push([{ v: 'Усі учні заходили цього тижня 👍', s: 'plain' }]);
    sr.push([], [{ v: 'Як читати кольори', s: 'h2' }], [{ v: 0.85, s: 'good' }, { v: '80% і більше правильних — тема засвоєна', s: 'plain' }],
      [{ v: 0.7, s: 'mid' }, { v: '60–79% — варто повторити', s: 'plain' }], [{ v: 0.4, s: 'low' }, { v: 'менше 60% — тема потребує уваги', s: 'plain' }],
      [], [{ v: 'Дані оновлюються, коли учень заходить на сайт. «Помилок у банку» — питання, на які учень відповів неправильно й ще не виправив.', s: 'note' }]);
    const sum = { name: 'Підсумок', rows: sr, cols: [30, 15, 12, 14, 18, 16], merges: ['A1:F1', 'A2:F2', `A${sr.length}:F${sr.length}`],
      heights: { [sr.length - 1]: 34, 3: 30 } };
    return [main, sum];
  }
  // клітинка таблиці: ім'я учня, що починається з = + - @, Excel виконав би як формулу — додаємо апостроф
  const cell = v => { const s = String(v ?? '').replace(/[\t\r\n]+/g, ' '); return /^[=+\-@]/.test(s) ? "'" + s : s; };
  function download(name, blob) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name.replace(/[\\/:*?"<>|]+/g, '-');
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch { /* старий браузер / WebView */ }
    const ta = Object.assign(document.createElement('textarea'), { value: text });
    ta.style.cssText = 'position:fixed;opacity:0';
    document.body.appendChild(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch { /* */ }
    ta.remove(); return ok;
  }

  window.Classroom = { homeHtml, onHome, sync, openTeacher };
})();
