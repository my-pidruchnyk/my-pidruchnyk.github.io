/* 🖍 Підсвітка знайденого на сторінці.
   Пошук (search.js) шукає в тексті самої книжки. Коли учень натискає підказку, search.js кличе Find.request({slug, n, q}),
   а читалка (app.js → show) — Find.onPage(book, n). Тоді:
   • над сторінкою з'являється смужка «🔍 запит · знайдено N  ‹ ›  ✕»;
   • у «Тексті сторінки» (під конспектом) збіги стають <mark>;
   • на самій картинці сторінки збіги обводяться кольоровими рамками. Координат слів у нас немає (сторінки — картинки),
     тож картинку розпізнаємо прямо в браузері: Tesseract.js (Apache 2.0) з нашого ж сайту, assets/vendor/tesseract/
     (~6 МБ, вантажиться лише першого разу, коли перейшли з пошуку; далі — з кешу браузера).
   Нічого не надсилається на сервери. Якщо розпізнавання не вдалося — лишається підсвітка в тексті сторінки. */
(() => {
  'use strict';

  const DIR = new URL('assets/vendor/tesseract/', location.href).href;
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const clean = s => String(s ?? '').toLowerCase().replace(/[’ʼ`‘´]/g, "'").replace(/ё/g, 'е').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}'-]+$/gu, '');

  let pending = null;     // {slug, n, q} — куди щойно перейшли з пошуку
  let active = null;      // {slug, n, q, ss, boxes, cur}
  const ocrCache = new Map();   // 'slug.n' → [{t, x0, y0, x1, y1}] у пікселях картинки

  try { pending = JSON.parse(sessionStorage.getItem('p8-find') || 'null'); } catch {}

  function request(p) {
    pending = { slug: p.slug, n: +p.n, q: String(p.q || '').trim() };
    if (!pending.q) { pending = null; return; }
    try { sessionStorage.setItem('p8-find', JSON.stringify(pending)); } catch {}
  }

  // ---------------------------------------------------------------- Tesseract (лінивo; один «працівник» на мову)
  // мова розпізнавання: англійський підручник — англійська (eng), решта — українська (ukr)
  const LANG = slug => (slug === 'english' ? 'eng' : 'ukr');
  const workers = new Map();   // мова → Promise<worker>
  const progressFns = new Set();
  function loadScript(src) {
    return new Promise((ok, fail) => {
      if (window.Tesseract) return ok();
      const s = document.createElement('script');
      s.src = src; s.onload = ok; s.onerror = () => fail(new Error('script'));
      document.head.appendChild(s);
    });
  }
  function worker(lang) {
    if (!workers.has(lang)) {
      workers.set(lang, (async () => {
        await loadScript(DIR + 'tesseract.min.js?v=5.1.1');
        return Tesseract.createWorker(lang, 1, {
          workerPath: DIR + 'worker.min.js',
          corePath: DIR + 'tesseract-core-simd-lstm.wasm.js',
          langPath: DIR.replace(/\/$/, ''),
          gzip: true,
          workerBlobURL: false,
          logger: m => progressFns.forEach(f => f(m)),
        });
      })().catch(e => { workers.delete(lang); throw e; }));
    }
    return workers.get(lang);
  }

  async function ocr(slug, n, img) {
    const key = `${slug}.${n}`;
    if (ocrCache.has(key)) return ocrCache.get(key);
    const w = await worker(LANG(slug));
    const { data } = await w.recognize(img);
    const words = (data.words || []).map(x => ({ t: x.text, ...x.bbox })).filter(x => x.t && x.x1 > x.x0);
    ocrCache.set(key, words);
    return words;
  }

  // ---------------------------------------------------------------- збіги
  // основа запиту на початку слова; для довгих основ прощаємо одну помилку розпізнавання (е/є, і/ї, л/п…)
  function wordHit(w, ss) {
    for (const s of ss) {
      if (w.startsWith(s)) return true;
      if (s.length >= 6 && w.length >= s.length) {
        let bad = 0;
        for (let i = 0; i < s.length && bad < 2; i++) if (w[i] !== s[i]) bad++;
        if (bad < 2) return true;
      }
    }
    return false;
  }
  function matchBoxes(words, ss) {
    const out = [];
    for (let i = 0; i < words.length; i++) {
      const w = clean(words[i].t);
      if (!w) continue;
      if (wordHit(w.replace(/-$/, ''), ss)) { out.push(words[i]); continue; }
      // перенос: «фото-» в кінці рядка + «синтез» на наступному
      if (w.endsWith('-') && words[i + 1]) {
        const joined = w.slice(0, -1) + clean(words[i + 1].t);
        if (wordHit(joined, ss)) { out.push(words[i], words[i + 1]); i++; }
      }
    }
    return out;
  }

  // ---------------------------------------------------------------- смужка й рамки
  function bar() {
    let b = document.getElementById('findbar');
    if (b) return b;
    const stage = document.getElementById('stage');
    if (!stage) return null;
    b = document.createElement('div');
    b.id = 'findbar';
    b.className = 'find-bar';
    b.setAttribute('role', 'status');
    b.innerHTML = `<span class="fb-q"></span><span class="fb-st"></span>
      <button type="button" class="fb-nav" data-d="-1" aria-label="Попередній збіг">‹</button>
      <button type="button" class="fb-nav" data-d="1" aria-label="Наступний збіг">›</button>
      <button type="button" class="fb-x" aria-label="Прибрати підсвітку">✕</button>`;
    b.addEventListener('click', e => {
      const nav = e.target.closest('.fb-nav');
      if (nav) step(+nav.dataset.d);
      else if (e.target.closest('.fb-x')) clear();
    });
    stage.appendChild(b);
    return b;
  }
  function status(txt, { nav = false } = {}) {
    const b = bar();
    if (!b) return;
    b.querySelector('.fb-q').textContent = `🔍 «${active.q}»`;
    b.querySelector('.fb-st').textContent = txt;
    b.classList.toggle('has-nav', nav);
  }

  function layer() {
    const sheet = document.getElementById('sheet'), img = document.getElementById('img');
    if (!sheet || !img) return null;
    let l = document.getElementById('findlayer');
    if (!l) {
      l = document.createElement('div');
      l.id = 'findlayer';
      l.className = 'find-layer';
      l.setAttribute('aria-hidden', 'true');
      sheet.appendChild(l);
      new ResizeObserver(place).observe(img);
    }
    place();
    return l;
  }
  function place() {   // шар точно над картинкою (у .sheet поруч може бути ще й переклад)
    const l = document.getElementById('findlayer'), img = document.getElementById('img');
    if (!l || !img) return;
    Object.assign(l.style, { left: img.offsetLeft + 'px', top: img.offsetTop + 'px', width: img.offsetWidth + 'px', height: img.offsetHeight + 'px' });
  }

  function drawBoxes(img) {
    const l = layer();
    if (!l) return;
    const W = img.naturalWidth, H = img.naturalHeight, pad = 0.004;
    l.innerHTML = active.boxes.map((b, i) => `<i class="find-box" data-i="${i}" style="left:${(b.x0 / W - pad) * 100}%;top:${(b.y0 / H - pad) * 100}%;width:${((b.x1 - b.x0) / W + 2 * pad) * 100}%;height:${((b.y1 - b.y0) / H + 2 * pad) * 100}%"></i>`).join('');
  }

  function step(d) {
    if (!active?.boxes?.length) return;
    const n = active.boxes.length;
    active.cur = ((active.cur ?? -1) + d + n) % n;
    focusBox(active.cur);
  }
  function focusBox(i) {
    const l = document.getElementById('findlayer');
    if (!l) return;
    l.querySelectorAll('.find-box.cur').forEach(x => x.classList.remove('cur'));
    const el = l.querySelector(`.find-box[data-i="${i}"]`);
    if (!el) return;
    el.classList.add('cur');
    el.scrollIntoView({ block: 'center', inline: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    status(`${i + 1} з ${active.boxes.length} на сторінці`, { nav: active.boxes.length > 1 });
  }

  // ---------------------------------------------------------------- «Текст сторінки» під конспектом
  function markText() {
    const raw = document.getElementById('raw'), pre = document.getElementById('rawtext');
    if (!raw || !pre || !active || !window.Search?.markAll) return;
    const run = () => {
      if (!active || pre.dataset.find === active.q || pre.textContent === '…') return;
      const html = window.Search.markAll(esc(pre.textContent), active.ss);
      pre.dataset.find = active.q;
      pre.innerHTML = html;
      active.textHits = pre.querySelectorAll('mark').length;
    };
    new MutationObserver((_, mo) => { if (!document.body.contains(pre)) return mo.disconnect(); run(); }).observe(pre, { childList: true, characterData: true, subtree: true });
    if (!raw.open) raw.open = true;   // app.js сам дозавантажить текст сторінки
    run();
  }

  // ---------------------------------------------------------------- головне
  let last = null;   // остання показана сторінка — для again()
  async function onPage(book, n) {
    last = [book, n];
    clearMarks();
    if (pending && pending.slug === book.slug && pending.n === n) {
      active = { ...pending, ss: window.Search?.stems(pending.q) || [], boxes: null, cur: null };
      pending = null;
      try { sessionStorage.removeItem('p8-find'); } catch {}
    } else if (active && !(active.slug === book.slug && active.n === n)) {
      active = null;   // перегорнули на іншу сторінку — підсвітка цієї сторінки більше не потрібна
    }
    if (!active || !active.ss.length) { document.getElementById('findbar')?.remove(); active = null; return; }

    const me = active;
    status('шукаю на сторінці…');
    markText();
    const img = document.getElementById('img');
    try {
      if (!img.complete || !img.naturalWidth) await new Promise((ok, fail) => { img.addEventListener('load', ok, { once: true }); img.addEventListener('error', fail, { once: true }); });
      if (me !== active) return;
      const first = !workers.has(LANG(book.slug));
      const prog = m => {
        if (me !== active) return;
        if (m.status === 'recognizing text') status(`розпізнаю сторінку… ${Math.round(m.progress * 100)}%`);
        else if (first && /load|initializ/i.test(m.status)) status('готую розпізнавання (лише перший раз)…');
      };
      progressFns.add(prog);
      let words;
      try { words = await ocr(book.slug, n, img); } finally { progressFns.delete(prog); }
      if (me !== active) return;
      me.boxes = matchBoxes(words, me.ss);
      if (!me.boxes.length) {
        status(me.textHits ? 'на картинці не розгледів — дивись «Текст сторінки» під конспектом' : 'на цій сторінці збігів не видно');
        return;
      }
      drawBoxes(img);
      me.cur = 0;
      focusBox(0);
    } catch {
      if (me === active) status('підсвітила збіги в «Тексті сторінки» під конспектом');
    }
  }

  function clearMarks() {
    const l = document.getElementById('findlayer');
    if (l) l.innerHTML = '';
  }
  function clear() {
    active = null;
    clearMarks();
    document.getElementById('findbar')?.remove();
    const pre = document.getElementById('rawtext');
    if (pre?.dataset.find) { pre.textContent = pre.textContent; delete pre.dataset.find; }
  }

  window.Find = { request, onPage, clear, again: () => last && onPage(...last) };
})();
