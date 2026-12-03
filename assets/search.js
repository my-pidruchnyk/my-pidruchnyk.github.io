/* 🔍 Пошук — один «двигун» на два місця:
   • головна (під розділами) — по всіх підручниках: поле #srch-input, список #srch-results;
   • читалка (у шапці) — лише по відкритому підручнику: поле #rs-input, список #rs-results.
   Дані вже є на сайті: books/<slug>/theses.json (тези) і text.json (текст сторінок). Тези вантажаться, щойно
   торкнулися поля; текст сторінок — у фоні після першого запиту, результати з нього доповнюють список.
   Для читалки вантажиться лише її підручник (окремий індекс на кожен slug). Усе в браузері — без серверів.
   Українські закінчення: «фотосинтезу» знаходить «фотосинтез», «клітини» — «клітина» (обрізаємо закінчення запиту
   і шукаємо початок слова). Кілька слів — сторінка має містити всі.
   Перехід: посилання '#slug.n' (app.js слухає hashchange; у межах того ж підручника — просто гортає). */
(() => {
  'use strict';

  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const norm = s => String(s ?? '')
    .replace(/-\s*\n\s*/g, '')                 // перенос слова в тексті сторінки: «фото-\nсинтез»
    .toLowerCase()
    .replace(/[’ʼ`‘´]/g, "'")
    .replace(/ё/g, 'е')
    .replace(/\s+/g, ' ');
  const LETTER = /[\p{L}\p{N}']/u;

  const label = (b, i) => {         // та сама формула, що label() в app.js
    if (b.page_offset == null) return String(i);
    const s = b.page_scale || 1, p = s * i - b.page_offset;
    if (p < 1) return '';
    return s === 2 ? `${p}–${p + 1}` : String(p);
  };

  async function getJSON(url) {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`${r.status} ${url}`);
    return r.json();
  }

  // ---------------------------------------------------------------- індекси: '*' — усі підручники, інакше — один slug
  const indexes = new Map();
  function getIndex(slug) {
    const key = slug || '*';
    if (!indexes.has(key)) indexes.set(key, { slug: slug || null, books: null, docs: null, loadingTheses: null, loadingText: null, textReady: false });
    return indexes.get(key);
  }

  function loadTheses(ix) {
    if (ix.loadingTheses) return ix.loadingTheses;
    ix.loadingTheses = (async () => {
      ix.books = (await getJSON('books.json')).subjects.filter(b => b.pages && (!ix.slug || b.slug === ix.slug));
      const all = await Promise.all(ix.books.map(b => getJSON(`books/${b.slug}/theses.json`).then(t => [b, t.pages || {}]).catch(() => [b, {}])));
      const docs = [];
      for (const [b, pages] of all) {
        for (const [k, t] of Object.entries(pages)) {
          const n = parseInt(k, 10);
          if (!n || !t) continue;
          const terms = (t.terms || []).map(x => `${x.term} — ${x.def}`).join(' • ');
          docs.push({
            slug: b.slug, n, label: label(b, n), subject: b.subject, color: b.color,
            title: t.title || '',
            raw: [...(t.points || []), terms, t.example].filter(Boolean).join(' • '),   // заголовок показуємо окремо
            tt: norm(t.title), th: norm([...(t.points || []), t.example].filter(Boolean).join(' ')), tm: norm(terms), tx: '',
          });
        }
      }
      docs.sort((a, b) => a.slug.localeCompare(b.slug) || a.n - b.n);
      ix.docs = docs;
    })();
    return ix.loadingTheses;
  }

  function loadText(ix) {
    if (ix.loadingText) return ix.loadingText;
    ix.loadingText = (async () => {
      await loadTheses(ix);
      const byKey = new Map(ix.docs.map(d => [`${d.slug}.${d.n}`, d]));
      await Promise.all(ix.books.map(async b => {
        let t;
        try { t = await getJSON(`books/${b.slug}/text.json`); } catch { return; }
        for (const [k, txt] of Object.entries(t)) {
          const n = parseInt(k, 10);
          if (!n || !txt) continue;
          let d = byKey.get(`${b.slug}.${n}`);
          if (!d) {   // сторінка без тез — шукаємо лише в тексті
            d = { slug: b.slug, n, label: label(b, n), subject: b.subject, color: b.color, title: '', raw: '', tt: '', th: '', tm: '', tx: '' };
            ix.docs.push(d); byKey.set(`${b.slug}.${n}`, d);
          }
          d.rawText = String(txt);
          d.tx = norm(txt);
        }
      }));
      ix.textReady = true;
    })();
    return ix.loadingText;
  }

  // запит → основи слів: довгим словам обрізаємо закінчення (знайде інші відмінки)
  function stems(q) {
    return norm(q).split(/[^\p{L}\p{N}']+/u).filter(w => w.length >= 2).map(w => {
      if (/\d/.test(w)) return w;
      if (w.length >= 8) return w.slice(0, -2);
      if (w.length >= 5) return w.slice(0, -1);
      return w;
    });
  }

  // скільки разів основа трапляється на початку слова
  function hits(hay, stem) {
    if (!hay) return 0;
    let c = 0, i = hay.indexOf(stem);
    while (i !== -1 && c < 20) {
      if (!i || !LETTER.test(hay[i - 1])) c++;
      i = hay.indexOf(stem, i + stem.length);
    }
    return c;
  }

  function search(q, ix = getIndex(null)) {
    const ss = stems(q);
    if (!ss.length || !ix.docs) return [];
    const res = [];
    for (const d of ix.docs) {
      let score = 0, ok = true;
      for (const s of ss) {
        const h = hits(d.tt, s) * 12 + hits(d.tm, s) * 6 + hits(d.th, s) * 4 + Math.min(hits(d.tx, s), 8);
        if (!h) { ok = false; break; }
        score += h;
      }
      if (ok) res.push({ d, score });
    }
    res.sort((a, b) => b.score - a.score || a.d.slug.localeCompare(b.d.slug) || a.d.n - b.d.n);
    return res;
  }

  // фрагмент навколо першого збігу (з тез, якщо є, інакше з тексту сторінки), збіги — <mark>
  function snippet(d, ss) {
    for (const raw of [d.raw, d.rawText || '']) {
      if (!raw) continue;
      const flat = raw.replace(/-\s*\n\s*/g, '').replace(/\s+/g, ' ');
      const low = norm(flat);
      let at = -1;
      for (const s of ss) {
        let i = low.indexOf(s);
        while (i > 0 && LETTER.test(low[i - 1])) i = low.indexOf(s, i + 1);
        if (i !== -1 && (at === -1 || i < at)) at = i;
      }
      if (at === -1) continue;
      const from = Math.max(0, at - 50), to = Math.min(flat.length, at + 110);
      const piece = (from ? '…' : '') + flat.slice(from, to) + (to < flat.length ? '…' : '');
      return markAll(esc(piece), ss);
    }
    return '';
  }

  // підсвітити збіги (початок слова + решта слова) у вже екранованому тексті
  function markAll(out, ss) {
    for (const s of ss) {
      const re = new RegExp(`(^|[^\\p{L}\\p{N}'])(${s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[\\p{L}'-]*)`, 'giu');
      out = out.replace(re, '$1<mark>$2</mark>');
    }
    return out;
  }

  const plural = (n, one, few, many) => {
    const a = n % 10, b = n % 100;
    return `${n} ${a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many}`;
  };

  // ---------------------------------------------------------------- два місця пошуку
  const curHash = () => {
    const m = location.hash.slice(1).match(/^([a-z0-9-]+)(?:\.(\d+))?$/i);
    return m ? { slug: m[1], n: +m[2] || 0 } : {};
  };
  const UI = {
    home: {
      input: 'srch-input', results: 'srch-results', wrap: '.cy-search', pfx: 'srch',
      ix: () => getIndex(null),
    },
    book: {
      input: 'rs-input', results: 'rs-results', wrap: '.rsrch', pfx: 'rs', book: true,
      ix: () => getIndex(document.getElementById('rs-input')?.dataset.slug),
    },
  };
  const uiOf = el => (el?.id === UI.book.input || el?.closest?.('#rs-results, .rsrch')) ? UI.book
    : (el?.id === UI.home.input || el?.closest?.('#srch-results, .cy-search')) ? UI.home : null;

  function render(ui, q) {
    const box = document.getElementById(ui.results);
    if (!box) return;
    const ix = ui.ix(), ss = stems(q);
    const show = on => { box.hidden = !on; document.querySelector(ui.wrap)?.classList.toggle('has-res', on); };
    if (!ss.length) { show(false); box.innerHTML = ''; return; }
    if (!ix.docs) { show(true); box.innerHTML = `<p class="srch-note">${ui.book ? 'Завантажую підручник…' : 'Завантажую підручники…'}</p>`; return; }
    const res = search(q, ix);
    const more = ix.textReady ? '' : '<p class="srch-note srch-wait">Шукаю також у повному тексті сторінок…</p>';
    show(true);
    if (!res.length) {
      box.innerHTML = `<p class="srch-note">${ix.textReady ? `Нічого не знайшлося за запитом «${esc(q.trim())}». Спробуй інше слово або коротшу форму.` : 'У тезах не знайшлося…'}</p>${more}`;
      return;
    }
    const top = res.slice(0, ui.book ? 60 : 40);
    const cur = curHash();
    const count = ui.book
      ? `Знайдено ${plural(res.length, 'сторінку', 'сторінки', 'сторінок')} у цьому підручнику`
      : `Знайдено ${plural(res.length, 'сторінку', 'сторінки', 'сторінок')} у ${plural(new Set(res.map(r => r.d.slug)).size, 'підручнику', 'підручниках', 'підручниках')}`;
    box.innerHTML = `
      <p class="srch-count">${count}${res.length > top.length ? ` · показано ${top.length} найкращих` : ''}</p>
      <ul class="srch-list" role="listbox" aria-label="Результати пошуку">
        ${top.map(({ d }, i) => {
          const here = ui.book && d.slug === cur.slug && d.n === cur.n;
          const page = d.label ? `с. ${esc(d.label)}` : 'обкладинка';
          return `
          <li role="option" id="${ui.pfx}-opt-${i}" aria-selected="false">
            <a class="srch-item${here ? ' is-here' : ''}" href="#${d.slug}.${d.n}"${ui.book ? '' : ` style="--sc:${esc(d.color || 'var(--cy-c)')}"`} tabindex="-1"${here ? ' aria-current="page"' : ''}>
              <span class="srch-meta">${ui.book ? `<b>${page}</b>${here ? '<span class="srch-here">ти тут</span>' : ''}` : `<b>${esc(d.subject)}</b><span>${page}</span>`}</span>
              ${d.title ? `<span class="srch-title">${markAll(esc(d.title), ss)}</span>` : ''}
              <span class="srch-snip">${snippet(d, ss)}</span>
            </a>
          </li>`;
        }).join('')}
      </ul>${more}`;
  }

  const timers = new WeakMap(), lastQ = new Map();
  function onInput(ui, input) {
    const q = input.value;
    lastQ.set(ui, q);
    document.querySelector(ui.wrap)?.classList.toggle('has-q', !!q);
    clearTimeout(timers.get(ui));
    timers.set(ui, setTimeout(async () => {
      render(ui, q);
      if (!stems(q).length) return;
      const ix = ui.ix();
      try { await loadTheses(ix); } catch { return; }
      if (lastQ.get(ui) === q) render(ui, q);
      loadText(ix).then(() => { if (lastQ.get(ui) === q) render(ui, q); }, () => {});
    }, 180));
  }

  // ---------------------------------------------------------------- розмітка
  function html() {
    return `
      <section class="cy-search" role="search">
        <label class="srch-field">
          <span class="srch-ico" aria-hidden="true">🔍</span>
          <input type="search" id="srch-input" placeholder="Пошук по всіх підручниках — наприклад, «фотосинтез»"
                 autocomplete="off" spellcheck="false" aria-label="Пошук по всіх підручниках" aria-controls="srch-results">
          <kbd class="srch-kbd" aria-hidden="true">/</kbd>
        </label>
        <div class="srch-results" id="srch-results" hidden></div>
      </section>`;
  }

  // шапка читалки: на ПК — поле посередині; на телефоні — кнопка 🔍, що розгортає поле рядком під шапкою
  function readerHtml(book) {
    const name = esc(book.subject || book.title || '');
    return `
      <div class="rsrch" role="search">
        <button type="button" class="rsrch-toggle" id="rs-toggle" aria-expanded="false" aria-controls="rs-panel"
                title="Пошук у цьому підручнику" aria-label="Пошук у цьому підручнику">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.4 15.4 21 21"/></svg>
        </button>
        <div class="rsrch-panel" id="rs-panel">
          <label class="rsrch-field">
            <svg class="rsrch-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.4 15.4 21 21"/></svg>
            <input type="search" id="rs-input" data-slug="${esc(book.slug)}" placeholder="Пошук у підручнику «${name}»"
                   autocomplete="off" spellcheck="false" enterkeyhint="search"
                   aria-label="Пошук у підручнику ${name}" aria-controls="rs-results">
            <kbd class="srch-kbd" aria-hidden="true">/</kbd>
            <button type="button" class="rsrch-close" id="rs-close" aria-label="Закрити пошук">✕</button>
          </label>
          <div class="srch-results rsrch-results" id="rs-results" hidden></div>
        </div>
      </div>`;
  }

  // ---------------------------------------------------------------- події (делеговано: сторінки перемальовуються через innerHTML)
  const rs = () => document.querySelector('.rsrch');
  function openReader(focus = true) {
    const w = rs();
    if (!w) return;
    w.classList.add('open');
    document.getElementById('rs-toggle')?.setAttribute('aria-expanded', 'true');
    if (focus) { const i = document.getElementById('rs-input'); i?.focus(); i?.select(); }
  }
  function closeReader({ clear = false, blur = true } = {}) {
    const w = rs();
    if (!w) return;
    const input = document.getElementById('rs-input');
    if (clear && input) { input.value = ''; onInput(UI.book, input); }
    w.classList.remove('open', 'has-res');
    document.getElementById('rs-results')?.setAttribute('hidden', '');
    document.getElementById('rs-toggle')?.setAttribute('aria-expanded', 'false');
    if (blur && document.activeElement && w.contains(document.activeElement)) document.activeElement.blur();
  }

  document.addEventListener('focusin', e => {
    const ui = uiOf(e.target);
    if (!ui || (e.target.id !== ui.input)) return;
    loadTheses(ui.ix()).catch(() => {});
    if (ui.book) {   // повернулись у поле з уже введеним запитом — показати список знову
      openReader(false);
      if (e.target.value.trim()) render(ui, e.target.value);
    }
  });
  document.addEventListener('input', e => { const ui = uiOf(e.target); if (ui && e.target.id === ui.input) onInput(ui, e.target); });

  document.addEventListener('click', e => {
    if (e.target.closest('#rs-toggle')) { rs()?.classList.contains('open') ? closeReader() : openReader(); return; }
    if (e.target.closest('#rs-close')) { closeReader({ clear: true }); return; }
    if (e.target.id === 'rs-input') {   // клік у поле з уже введеним запитом — показати список знову
      openReader(false);
      if (e.target.value.trim() && document.getElementById('rs-results')?.hidden) render(UI.book, e.target.value);
      return;
    }
    const w = rs();
    if (!w) return;
    if (e.target.closest('#rs-results .srch-item')) { closeReader(); return; }   // перехід за посиланням — список ховаємо
    if (!w.contains(e.target)) closeReader({ blur: false });                     // клік повз пошук
  });

  document.addEventListener('keydown', e => {
    const bookInput = document.getElementById(UI.book.input), homeInput = document.getElementById(UI.home.input);
    // «/» — до поля пошуку (якщо не друкуємо в іншому полі): у читалці — пошук по підручнику
    if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.target.closest('input, textarea, select, [contenteditable]')) {
      if (bookInput) { e.preventDefault(); openReader(); return; }
      if (homeInput) { e.preventDefault(); homeInput.focus(); homeInput.select(); return; }
    }
    const ui = uiOf(e.target);
    if (!ui) return;
    const input = document.getElementById(ui.input);
    if (!input || (e.target !== input && !e.target.closest(`#${ui.results}`))) return;
    const items = [...document.querySelectorAll(`#${ui.results} .srch-item`)];
    const cur = items.indexOf(document.activeElement);
    if (e.key === 'ArrowDown' && items.length) { e.preventDefault(); items[Math.min(cur + 1, items.length - 1)].focus(); }
    else if (e.key === 'ArrowUp' && items.length) { e.preventDefault(); (cur <= 0 ? input : items[cur - 1]).focus(); }
    else if (e.key === 'Enter' && e.target === input && items.length) { e.preventDefault(); items[0].click(); }
    else if (e.key === 'Escape') {
      e.preventDefault();
      // перше Esc — очистити запит, друге (поле вже порожнє) — закрити пошук
      if (ui.book && !input.value) { closeReader(); return; }
      input.value = ''; onInput(ui, input); input.focus();
    }
  });

  window.Search = { html, readerHtml, search, stems };
})();
