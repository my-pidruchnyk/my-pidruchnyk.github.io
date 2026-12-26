/* Переклад сторінок — лише для підручників, у яких є books/<slug>/translation.json (зараз англійська).
   Праворуч від оригіналу — копія сторінки, де інструкції до вправ, заголовки й слова зі словничка закрито
   плашками кольору фону з українським перекладом; тексти книжки лишаються англійською (так і задумано — це
   підручник англійської, і це не відтворення книжки). Координати й кольори — з OCR (scripts/translate_en_*.py
   у робочому репо). У конспекті — «Словничок сторінки».
   ПК: дві сторінки поруч, кнопка «Переклад» ховає/показує праву. Телефон (≤900px): кнопка перемикає
   «Оригінал ⇄ Переклад». Вибір пам'ятається окремо для ПК і телефона. */
(function () {
  const BOOKS = ['english'];
  const cache = {};
  const mq = matchMedia('(max-width: 900px)');
  let cur = null;   // {slug, n}

  const key = () => 'p8:tr:' + (mq.matches ? 'mob' : 'desk');
  const isOn = () => { const v = localStorage.getItem(key()); return v == null ? !mq.matches : v === '1'; };
  const has = b => !!b && BOOKS.includes(b.slug);
  const { esc } = window.P8;   // assets/core.js

  function load(slug) {
    return cache[slug] ??= fetch(`${window.P8.dir(slug)}/translation.json?v=25.5.1`).then(r => r.ok ? r.json() : {}).catch(() => ({}));
  }

  function markup(b) {
    if (!has(b)) return '';
    return `<div class="tr-page" id="trpage" role="img" aria-label="Сторінка з перекладом українською">
      <img id="trimg" alt=""><div class="tr-layer" id="trlayer" lang="uk"></div><span class="tr-badge" aria-hidden="true">UA · переклад</span></div>`;
  }

  function button(b) {
    if (!has(b)) return '';
    return `<button id="trbtn" type="button" aria-pressed="false"><span class="tr-ico" aria-hidden="true">文A</span><span class="tr-txt">Переклад</span></button>`;
  }

  function apply() {
    const sheet = document.getElementById('sheet'), btn = document.getElementById('trbtn');
    if (!sheet || !btn) return;
    const on = isOn();
    sheet.classList.add('tr');
    sheet.classList.toggle('tr-show', on);
    document.getElementById('stage')?.classList.add('tr-book');
    btn.classList.toggle('on', on);
    btn.setAttribute('aria-pressed', String(on));
    // телефон: кнопка підписана тим, що відкриється; ПК — перемикач «показати переклад»
    btn.querySelector('.tr-txt').textContent = mq.matches ? (on ? 'Оригінал' : 'Переклад') : 'Переклад';
    btn.title = mq.matches ? (on ? 'Показати оригінал сторінки' : 'Показати сторінку з перекладом')
      : (on ? 'Сховати переклад' : 'Показати переклад поруч');
    if (on) requestAnimationFrame(fitAll);
  }

  function init(b) {
    if (!has(b)) return;
    // пропорції сторінки (у підручнику є трохи нижчі сторінки) — для однакового розміру обох половин
    const main = document.getElementById('img');
    main.addEventListener('load', () => {
      if (main.naturalWidth) document.getElementById('sheet')?.style.setProperty('--ar', main.naturalWidth / main.naturalHeight);
    });
    lastW = 0;
    ro.disconnect();
    ro.observe(document.getElementById('trlayer'));
    document.getElementById('trbtn').onclick = () => { localStorage.setItem(key(), isOn() ? '0' : '1'); apply(); };
    apply();
  }
  mq.addEventListener?.('change', apply);

  async function show(b, n) {
    if (!has(b)) return;
    cur = { slug: b.slug, n };
    const img = document.getElementById('trimg'), layer = document.getElementById('trlayer');
    if (!img || !layer) return;
    img.src = document.getElementById('img').src;
    layer.innerHTML = '';
    const data = await load(b.slug);
    if (cur.slug !== b.slug || cur.n !== n) return;   // поки вантажилось, вже перегорнули
    const blocks = data.p?.[String(n)] || [];
    // блок: [x, y, w, h (у %), висота рядка (% ширини), фон, колір тексту, жирний, рядків в оригіналі,
    //        до якої ширини (%) праворуч чистий фон — туди довший переклад може вийти, крок рядків (% ширини), текст]
    layer.innerHTML = blocks.map(([x, y, w, h, lh, bg, fg, bold, nl, wm, lp, t]) =>
      `<div class="tr-b${bold ? ' bold' : ''}" data-lh="${lh}" data-nl="${nl}" data-wm="${wm}" data-lp="${lp}" style="left:${x}%;top:${y}%;width:${w}%;height:${h}%;background:${bg};color:${fg}"><span>${esc(t)}</span></div>`).join('');
    document.getElementById('trpage').classList.toggle('empty', !blocks.length);
    fitAll();
  }

  /* Підгонка: кожен рядок перекладу — на місці свого англійського рядка (ті самі відступи між рядками),
     шрифт — як в оригіналі, а якщо українською рядок довший — менший, доки не влізе в ширину.
     Якщо й на 60 % не влазить — дозволяємо переносити слова й зменшуємо далі (не дрібніше 40 %). */
  function fit(el, W) {
    el.hidden = false;
    const s = el.style, sp = el.firstElementChild, t = sp.style;
    const ocr = +el.dataset.lh / 100 * W, base = ocr * 0.95;      // висота англійського рядка → розмір шрифту
    const maxW = Math.max(+el.dataset.wm / 100 * W, el.clientWidth);   // ширина + чистий фон праворуч
    const lines = el.textContent.split(String.fromCharCode(10)).length, nl = +el.dataset.nl || 1;
    const cs = getComputedStyle(el), H = el.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    // рядків стільки ж, скільки в оригіналі → той самий крок, і кожен рядок на місці свого англійського;
    // інакше ділимо висоту блоку порівну
    let pitch = Math.min(H / lines, base * 1.25), shift = 0;
    if (lines === nl && nl > 1 && +el.dataset.lp) {
      pitch = +el.dataset.lp / 100 * W;
      shift = Math.max((pitch - ocr) / 2, 0);   // рядок центрується у своїй смузі — піднімаємо на пів-зазору
    }
    s.whiteSpace = 'pre';
    s.lineHeight = pitch + 'px';
    t.marginTop = -shift + 'px';
    t.maxWidth = 'none';
    t.transform = '';
    let f = Math.min(base, pitch * 0.92);
    s.fontSize = f + 'px';
    const box = lines * pitch + 2;   // у режимі «рядок у рядок» висоту задає саме крок рядків
    const over = () => sp.offsetWidth > maxW + 1 || sp.offsetHeight > box;
    while (over() && f > base * 0.6) { f *= 0.94; s.fontSize = f + 'px'; }
    if (!over()) return;
    // і на 60 % не влазить — дозволяємо переносити слова, зменшуємо далі (не дрібніше 40 %)
    s.whiteSpace = 'pre-line';
    s.lineHeight = '1.08';
    t.marginTop = '0';
    t.maxWidth = maxW + 'px';
    while ((sp.offsetWidth > maxW + 1 || sp.offsetHeight > H + 1) && f > base * 0.6) { f *= 0.94; s.fontSize = f + 'px'; }
    if (sp.offsetHeight <= H + 1 && sp.offsetWidth <= maxW + 1) return;
    // не влазить і так. Часто винен мінімальний шрифт браузера (у застосунку на Android ≈ 8 px): font-size
    // далі не зменшується, хоч ми й просимо. Тоді — рядки як в оригіналі, стиснуті масштабом (його мінімум не обмежує)
    s.whiteSpace = 'pre';
    s.lineHeight = pitch + 'px';
    t.marginTop = -shift + 'px';
    t.maxWidth = 'none';
    f = Math.min(base, pitch * 0.92);
    s.fontSize = f + 'px';
    const k = Math.min(maxW / sp.offsetWidth, box / sp.offsetHeight, 1);
    // і в масштабі дрібніше 40 % від оригіналу — краще показати англійський оригінал, ніж нечитабельний текст
    const real = parseFloat(getComputedStyle(el).fontSize) || f;   // справжній розмір — уже з мінімумом браузера
    if (real * k < base * 0.4) { el.hidden = true; return; }
    t.transformOrigin = '0 0';
    t.transform = `scale(${k})`;
  }

  function fitAll() {
    const layer = document.getElementById('trlayer');
    const W = layer?.offsetWidth;
    if (!W) return;   // сховано (телефон, режим «Оригінал») — підженемо при показі
    for (const el of layer.children) fit(el, W);
  }
  // розміри в пікселях — тож при зміні розміру сторінки (вікно, «Збільшити») підганяємо заново, раз на кадр
  let raf = 0, lastW = 0;
  const ro = new ResizeObserver(es => {
    const w = es[0].contentRect.width;
    if (!w || Math.abs(w - lastW) < 1) return;
    lastW = w;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(fitAll);
  });
  document.fonts?.ready.then(() => fitAll());

  // словничок сторінки — у конспекті, тим самим оформленням, що «Запам'ятай» (тож у стилі кожної теми)
  async function notes(b, n, el) {
    if (!has(b) || !el) return;
    const w = (await load(b.slug)).w?.[String(n)];
    if (!w?.length || !el.isConnected || cur?.n !== n) return;
    const box = document.createElement('section');
    box.className = 'tr-words';
    box.innerHTML = `<h3>Словничок сторінки</h3><dl class="terms">${w.map(([en, uk]) =>
      `<div><dt lang="en">${esc(en)}</dt><dd>${esc(uk)}</dd></div>`).join('')}</dl>`;
    el.insertBefore(box, el.querySelector('#raw'));
  }

  window.PageTr = { has, markup, button, init, show, notes };
})();
