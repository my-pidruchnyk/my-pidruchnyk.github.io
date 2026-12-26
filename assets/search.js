/* 🔍 Пошук — один «двигун» на два місця:
   • головна (під розділами) — по всіх підручниках: поле #srch-input, список #srch-results;
   • читалка (у шапці) — лише по відкритому підручнику: поле #rs-input, список #rs-results.
   Шукаємо в тексті самої книжки — books/<slug>/text.json (текст кожної сторінки підручника), а не в конспекті.
   Тексти вантажаться, щойно торкнулися поля; кожен підручник додає свої результати, щойно завантажився.
   Для читалки вантажиться лише її підручник (окремий індекс на кожен slug). Усе в браузері — без серверів.
   Українські закінчення: «фотосинтезу» знаходить «фотосинтез», «клітини» — «клітина» (обрізаємо закінчення запиту
   і шукаємо початок слова). Кілька слів — сторінка має містити всі; де слова стоять поруч — вище в списку.
   Перехід: посилання '#slug.n' (app.js слухає hashchange; у межах того ж підручника — просто гортає),
   а запит передаємо в find.js — він підсвітить знайдене прямо на сторінці. */
(() => {
  'use strict';
  const { esc, plural } = window.P8;   // assets/core.js

  const norm = s => String(s ?? '')
    .replace(/-\s*\n\s*/g, '')                 // перенос слова в тексті сторінки: «фото-\nсинтез»
    .toLowerCase()
    .replace(/[’ʼ`‘´]/g, "'")
    .replace(/ё/g, 'е')
    .replace(/\s+/g, ' ');
  const LETTER = /[\p{L}\p{N}']/u;

  const label = (b, i) => {         // та сама формула, що label() в app.js
    if (b.page_offset == null) return String(i);
    if (b.part2 && i >= b.part2) return `${i - b.part2 + 1} (ч. 2)`;   // книжка з двох частин: у другій нумерація знову з 1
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
  addEventListener('p8:books', () => indexes.delete('*'));   // змінили свої книжки — інший набір для пошуку
  function getIndex(slug) {
    const key = slug || '*';
    if (!indexes.has(key)) indexes.set(key, { slug: slug || null, books: null, docs: null, loading: null, done: 0, textReady: false, onBook: new Set() });
    return indexes.get(key);
  }

  // тексти сторінок; кожен підручник, щойно завантажився, одразу потрапляє в пошук (ix.onBook — перемалювати список)
  function loadIndex(ix) {
    if (ix.loading) return ix.loading;
    ix.loading = (async () => {
      ix.books = window.P8.allBooks(await getJSON(window.P8.BOOKS)).filter(b => b.pages && (ix.slug ? b.slug === ix.slug : window.MyBooks?.has(b.slug) || (b.grade || 8) === (window.MyBooks?.grade || 8)));
      ix.docs = [];
      await Promise.all(ix.books.map(async b => {
        let t = {};
        try {
          if (b.nopages) {   // тексту книжки немає — шукаємо в нашому конспекті
            const th = (await getJSON(`${window.P8.dir(b.slug)}/theses.json`)).pages || {};
            for (const [k, p] of Object.entries(th)) t[k] = [p.title, ...(p.points || []), ...(p.terms || []).map(x => `${x.term} — ${x.def}`)].filter(Boolean).join('\n');
          } else t = await getJSON(`${window.P8.dir(b.slug)}/text.json`);
        } catch {}
        for (const [k, txt] of Object.entries(t)) {
          const n = parseInt(k, 10);
          if (!n || !txt || !String(txt).trim()) continue;
          ix.docs.push({ slug: b.slug, n, label: label(b, n), subject: b.subject, color: b.color, rawText: String(txt), tx: norm(txt) });
        }
        ix.done++;
        ix.onBook.forEach(f => f());
      }));
      ix.textReady = true;
    })();
    ix.loading.catch(() => { ix.loading = null; });
    return ix.loading;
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

  // де основа трапляється на початку слова (до 30 місць)
  function positions(hay, stem) {
    const out = [];
    let i = hay.indexOf(stem);
    while (i !== -1 && out.length < 30) {
      if (!i || !LETTER.test(hay[i - 1])) out.push(i);
      i = hay.indexOf(stem, i + stem.length);
    }
    return out;
  }

  function search(q, ix = getIndex(null)) {
    const ss = stems(q);
    if (!ss.length || !ix.docs) return [];
    const phrase = ss.length > 1 ? norm(q).trim() : '';
    const res = [];
    for (const d of ix.docs) {
      let score = 0, ok = true;
      const pos = [];
      for (const s of ss) {
        const p = positions(d.tx, s);
        if (!p.length) { ok = false; break; }
        score += Math.min(p.length, 10);
        pos.push(p);
      }
      if (!ok) continue;
      if (phrase && d.tx.includes(phrase)) score += 25;          // уся фраза дослівно
      else if (pos.length > 1) {                                 // усі слова поруч (у межах ~60 символів)
        const near = pos[0].some(a => pos.slice(1).every(ps => ps.some(b => Math.abs(b - a) < 60)));
        if (near) score += 12;
      }
      res.push({ d, score });
    }
    res.sort((a, b) => b.score - a.score || a.d.slug.localeCompare(b.d.slug) || a.d.n - b.d.n);
    return res;
  }

  // фрагмент тексту сторінки навколо першого збігу, збіги — <mark>
  function snippet(d, ss) {
    const flat = d.rawText.replace(/-\s*\n\s*/g, '').replace(/\s+/g, ' ');
    const low = norm(flat);
    let at = -1;
    for (const s of ss) {
      const p = positions(low, s)[0];
      if (p != null && (at === -1 || p < at)) at = p;
    }
    if (at === -1) at = 0;
    const from = Math.max(0, at - 50), to = Math.min(flat.length, at + 130);
    const piece = (from ? '…' : '') + flat.slice(from, to) + (to < flat.length ? '…' : '');
    return markAll(esc(piece), ss);
  }

  // підсвітити збіги (початок слова + решта слова) у вже екранованому тексті
  // усі слова запиту — одним проходом: інакше друге слово (напр. «mark») знаходилося б у вже вставленому тегові <mark>
  function markAll(out, ss) {
    const alt = [...ss].filter(Boolean).sort((x, y) => y.length - x.length).map(s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
    if (!alt) return out;
    const re = new RegExp(`(^|[^\\p{L}\\p{N}'])(?<!&#?\\w*|&#39;)((?:${alt})[\\p{L}'-]*)`, 'giu');
    return out.replace(re, '$1<mark>$2</mark>');
  }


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
    if (!ix.docs || (ui.book && !ix.textReady)) { show(true); box.innerHTML = `<p class="srch-note">${ui.book ? 'Завантажую підручник…' : 'Завантажую підручники…'}</p>`; return; }
    const res = search(q, ix);
    const more = ix.textReady || ui.book ? '' : `<p class="srch-note srch-wait">Завантажую тексти підручників… ${ix.done} з ${ix.books?.length || '…'}</p>`;
    show(true);
    if (!res.length) {
      box.innerHTML = `<p class="srch-note">${ix.textReady ? `Нічого не знайшлося за запитом «${esc(q.trim())}». Спробуй інше слово або коротшу форму.` : 'Поки не знайшлося…'}</p>${more}`;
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
              <span class="srch-snip">${snippet(d, ss)}</span>
            </a>
          </li>`;
        }).join('')}
      </ul>${more}`;
  }

  const timers = new WeakMap(), lastQ = new Map();
  for (const ui of [UI.home, UI.book]) {
    let t = 0;
    ui.rerender = () => {
      if (t) return;
      t = setTimeout(() => { t = 0; const q = lastQ.get(ui); if (q && document.getElementById(ui.input)?.value === q) render(ui, q); }, 250);
    };
  }
  function onInput(ui, input) {
    const q = input.value;
    lastQ.set(ui, q);
    document.querySelector(ui.wrap)?.classList.toggle('has-q', !!q);
    clearTimeout(timers.get(ui));
    timers.set(ui, setTimeout(async () => {
      render(ui, q);
      if (!stems(q).length) return;
      const ix = ui.ix();
      if (!ix.onBook.has(ui.rerender)) ix.onBook.add(ui.rerender);   // кожен завантажений підручник доповнює список
      loadIndex(ix).then(() => { if (lastQ.get(ui) === q) render(ui, q); }, () => {});
    }, 180));
  }

  // ---------------------------------------------------------------- розмітка
  function html() {
    return `
      <section class="cy-search" role="search">
        <label class="srch-field">
          <span class="srch-ico" aria-hidden="true">🔍</span>
          <input type="search" id="srch-input" placeholder="Пошук у підручниках${window.MyBooks?.grade ? ` за ${window.MyBooks.grade} клас` : ''} — наприклад, «${(window.MyBooks?.grade || 8) > 4 ? 'фотосинтез' : 'весна'}»"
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

  // «Назад» на телефоні, коли відкрито пошук у підручнику: закриваємо лише пошук, а книжка лишається на тій самій сторінці
  const inBook = () => /^#[a-z0-9-]+\.\d+$/i.test(location.hash);
  addEventListener('popstate', () => {
    const w = rs(), slug = document.getElementById('rs-input')?.dataset.slug;
    if (!w?.classList.contains('open') || !document.getElementById('rs-toggle')?.offsetWidth || inBook() || !slug) return;
    closeReader({ clear: true });
    history.pushState({ p8book: 1 }, '', `#${slug}.${window.P8.store.get('last:' + slug) || 1}`);
  });

  document.addEventListener('focusin', e => {
    const ui = uiOf(e.target);
    if (!ui || (e.target.id !== ui.input)) return;
    loadIndex(ui.ix()).catch(() => {});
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
    if (e.target.closest('#rs-results .srch-item')) { closeReader(); return; }   // перехід за посиланням — список ховаємо (запит для підсвітки — у слухачі нижче)
    if (!w.contains(e.target)) closeReader({ blur: false });                     // клік повз пошук
  });

  // перехід за підказкою: запам'ятати запит — find.js підсвітить його на відкритій сторінці
  document.addEventListener('click', e => {
    const a = e.target.closest('.srch-item');
    if (!a || !window.Find) return;
    const ui = uiOf(a), m = a.getAttribute('href').match(/^#([a-z0-9-]+)\.(\d+)$/i);
    const q = ui && document.getElementById(ui.input)?.value;
    if (!m || !q) return;
    window.Find.request({ slug: m[1], n: +m[2], q });
    // та сама сторінка, що вже відкрита, — hashchange не буде, підсвічуємо одразу
    if (location.hash === a.getAttribute('href')) setTimeout(() => window.Find.again(), 0);
  }, true);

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

  // ✂️ виділене в тезах → пошук у цьому підручнику (assets/selmenu.js); без фокусу, щоб на телефоні не вискакувала клавіатура
  function ask(q) {
    const input = document.getElementById(UI.book.input);
    if (!input || !q) return false;
    openReader(false);
    input.value = q;
    onInput(UI.book, input);
    return true;
  }

  window.Search = { html, readerHtml, search, stems, markAll, ask };
})();
