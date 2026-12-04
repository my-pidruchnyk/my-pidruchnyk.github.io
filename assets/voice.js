/* 🔊 Нейроголос для «Слухати»: українська модель Piper «ukrainian_tts» прямо в браузері, без серверів і ключів.
   - усе лежить на нашому сайті, жодних сторонніх сервісів: модель assets/voice/uk_tts.onnx (39 МБ, ваги у 16 біт —
     див. tools/voice_fp16.py) і рушій onnxruntime-web assets/vendor/ort/ (WebAssembly, 10,6 МБ);
   - качається ОДИН раз і зберігається в браузері (Cache Storage), далі вмикається за 1–2 с;
   - рушій працює у фоновому потоці (assets/voice-worker.js), сторінка не «підвисає»;
   - текст готуємо так, як модель вчили: малі літери, числа словами, наголоси (знак ́ після наголошеної голосної)
     зі словника assets/stress.json (якщо він є), розклад Unicode NFD (й = и + ̆, ї = і + ̈).
   API: window.Voice = { supported, ready, load(onProgress), speak(text) → Promise<{pcm, rate}>, prepare(text) } */
(() => {
  'use strict';

  const V = '17.7';
  const BASE = `assets/voice/uk_tts.onnx`;
  const WASM = `assets/vendor/ort/ort-wasm-simd.wasm`;
  const CACHE = 'p8-voice-v2';
  // старий голос (77 МБ з HuggingFace) більше не потрібен — звільняємо місце в браузері
  window.caches?.delete('p8-voice-v1').catch(() => {});
  const SPEAKER = 1;          // 0 — Лада, 1 — Микита (обрав власник сайту), 2 — Тетяна
  const SLOW = 1.05;          // трохи повільніше за «рідну» швидкість моделі — для конспекту якраз

  const supported = !!(window.Worker && window.WebAssembly && window.caches && (window.AudioContext || window.webkitAudioContext));

  let config = null;
  let worker = null;
  let loading = null;
  let stress = null;          // { слово: позиція наголошеної голосної (0 — перша голосна) }
  let seq = 0;
  const waiting = new Map();

  // ---------------------------------------------------------------- завантаження
  async function cached(url, onProgress, keep = true) {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(url);
    if (hit) { onProgress?.(1); return hit.arrayBuffer(); }
    const res = await fetch(`${url}?v=${V}`);
    if (!res.ok) throw new Error(`Не вдалося завантажити голос (${res.status})`);
    const total = +res.headers.get('content-length') || 0;
    const reader = res.body.getReader();
    const parts = [];
    let got = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
      got += value.length;
      if (total) onProgress?.(got / total);
    }
    const blob = new Blob(parts);
    if (keep) try { await cache.put(url, new Response(blob)); } catch { /* немає місця — просто не збережемо */ }
    return blob.arrayBuffer();
  }

  function load(onProgress) {
    if (loading) return loading;
    loading = (async () => {
      // спільний прогрес: модель (~39 МБ) + рушій (~10,6 МБ)
      const part = { model: 0, wasm: 0 };
      const tick = () => onProgress?.(part.model * 0.785 + part.wasm * 0.215);
      const [cfg, model, dict] = await Promise.all([
        cached(`${BASE}.json`).then(b => JSON.parse(new TextDecoder().decode(b))),
        cached(BASE, p => { part.model = p; tick(); }),
        fetch(`assets/stress.json?v=${V}`).then(r => (r.ok ? r.json() : null)).catch(() => null),
        // рушій кладемо в той самий кеш — фоновий потік візьме його звідти
        cached(WASM, p => { part.wasm = p; tick(); }),
      ]);
      config = cfg;
      stress = dict;
      worker = new Worker(`assets/voice-worker.js?v=${V}`);
      worker.onmessage = ({ data: m }) => {
        const w = waiting.get(m.id ?? 'init');
        if (!w) return;
        waiting.delete(m.id ?? 'init');
        if (m.type === 'error') w.reject(new Error(m.message));
        else w.resolve(m);
      };
      await new Promise((resolve, reject) => {
        waiting.set('init', { resolve, reject });
        worker.postMessage({ type: 'init', model, wasm: new URL(WASM, location.href).href, cache: CACHE, config: {
          inference: cfg.inference, audio: cfg.audio, num_speakers: cfg.num_speakers } }, [model]);
      });
    })();
    loading.catch(() => { loading = null; });
    return loading;
  }

  // ---------------------------------------------------------------- числа словами
  const ONES_M = ['', 'один', 'два', 'три', 'чотири', "п'ять", 'шість', 'сім', 'вісім', "дев'ять"];
  const ONES_F = ['', 'одна', 'дві', 'три', 'чотири', "п'ять", 'шість', 'сім', 'вісім', "дев'ять"];
  const TEENS = ['десять', 'одинадцять', 'дванадцять', 'тринадцять', 'чотирнадцять', "п'ятнадцять",
    'шістнадцять', 'сімнадцять', 'вісімнадцять', "дев'ятнадцять"];
  const TENS = ['', '', 'двадцять', 'тридцять', 'сорок', "п'ятдесят", 'шістдесят', 'сімдесят', 'вісімдесят', "дев'яносто"];
  const HUNDREDS = ['', 'сто', 'двісті', 'триста', 'чотириста', "п'ятсот", 'шістсот', 'сімсот', 'вісімсот', "дев'ятсот"];
  const SCALES = [null, ['тисяча', 'тисячі', 'тисяч', true], ['мільйон', 'мільйони', 'мільйонів'], ['мільярд', 'мільярди', 'мільярдів']];

  const form = (n, [one, few, many]) => {
    const t = n % 100, u = n % 10;
    return t >= 11 && t <= 14 ? many : u === 1 ? one : u >= 2 && u <= 4 ? few : many;
  };

  function triple(n, fem) {
    const w = [HUNDREDS[Math.floor(n / 100)]];
    const t = n % 100;
    if (t >= 10 && t < 20) w.push(TEENS[t - 10]);
    else w.push(TENS[Math.floor(t / 10)], (fem ? ONES_F : ONES_M)[t % 10]);
    return w.filter(Boolean).join(' ');
  }

  function numWords(s) {
    let n = parseInt(s, 10);
    if (!Number.isFinite(n) || s.length > 12) return s.split('').map(d => numWords(d)).join(' ');
    if (n === 0) return 'нуль';
    const out = [];
    for (let i = SCALES.length - 1; i >= 0; i--) {
      const unit = 1000 ** i;
      const part = Math.floor(n / unit);
      n %= unit;
      if (!part) continue;
      if (i === 0) out.push(triple(part, false));
      else if (part === 1 && i === 1) out.push('тисяча');
      else out.push(triple(part, !!SCALES[i][3]), form(part, SCALES[i]));
    }
    return out.join(' ');
  }

  // ---------------------------------------------------------------- підготовка тексту
  const L = "А-Яа-яІіЇїЄєҐґ'";
  const w = (src, flags = 'g') => new RegExp(`(?<![${L}])${src}(?![${L}])`, flags);
  const ABBR = [
    [w('ст\\.'), 'століття'], [w('тис\\.'), 'тисяч'], [w('млн\\.?'), 'мільйонів'], [w('млрд\\.?'), 'мільярдів'],
    [w('напр\\.'), 'наприклад'], [w('див\\.'), 'дивись'], [w('т\\.\\s?д\\.'), 'тощо'], [w('т\\.\\s?п\\.'), 'тощо'],
    [w('рр\\.'), 'роки'], [w('км'), 'кілометрів'], [w('кг'), 'кілограмів'], [w('см'), 'сантиметрів'],
    [w('мм'), 'міліметрів'], [/%/g, ' відсотків'], [/°\s?C/g, ' градусів Цельсія'], [/°/g, ' градусів'],
    [/\+/g, ' плюс '], [/=/g, ' дорівнює '], [/×/g, ' помножити на '], [/№/g, 'номер '], [/§§?/g, 'параграф '],
  ];
  const VOWELS = 'аеєиіїоуюя';
  const WORD = /[а-щьюяєіїґ']+/g;

  function addStress(word) {
    const v = stress?.[word];
    if (v == null) return word;
    const want = new Set(Array.isArray(v) ? v : [v]);   // складні слова мають кілька наголосів
    let k = -1, out = '';
    for (const ch of word) {
      out += ch;
      if (VOWELS.includes(ch) && want.has(++k)) out += '́';
    }
    return out;
  }


  function prepare(text) {
    let t = ` ${String(text)} `
      .replace(/[’ʼ`´]/g, "'")
      .replace(/[«»"“”„()[\]{}]/g, ' ')
      .replace(/[–−]/g, '—');
    for (const [re, to] of ABBR) t = t.replace(re, to);
    t = t
      .replace(/(\d+),(\d+)/g, (_, a, b) => `${numWords(a)} кома ${numWords(b)}`)
      .replace(/(\d)[\s ](?=\d{3}\b)/g, '$1')
      .replace(/\d+/g, d => ` ${numWords(d)} `)
      .toLowerCase()
      .replace(WORD, addStress)
      .normalize('NFD');
    const known = config?.phoneme_id_map;
    if (known) t = [...t].filter(ch => ch in known).join('');
    return t.replace(/\s+/g, ' ').replace(/\s+([,.!?:;])/g, '$1').trim();
  }

  function toIds(text) {
    const map = config.phoneme_id_map;
    const pad = map._[0];
    const ids = [map['^'][0], pad];
    for (const ch of text) {
      if (!(ch in map)) continue;
      ids.push(...map[ch], pad);
    }
    ids.push(map.$[0]);
    return ids;
  }

  // довгі пункти ріжемо на речення (~250 символів), щоб звук починався швидше
  function chunks(text) {
    const out = [];
    for (const s of text.match(/[^.!?;…]+[.!?;…]*/g) || [text]) {
      const last = out.length - 1;
      if (last >= 1 && (out[last] + s).length < 160) out[last] += s;   // перше речення — окремо, щоб звук почався швидше
      else out.push(s);
    }
    return out.map(s => s.trim()).filter(s => /[а-яієїґ]/i.test(s));
  }

  async function speak(text) {
    await load();
    const id = ++seq;
    const res = await new Promise((resolve, reject) => {
      waiting.set(id, { resolve, reject });
      worker.postMessage({ type: 'speak', id, ids: toIds(prepare(text)), sid: SPEAKER, slow: SLOW });
    });
    // модель говорить тихувато (пік ~0,3) — підсилюємо до ~0,85, не більш ніж утричі
    const pcm = res.pcm;
    let peak = 0;
    for (let i = 0; i < pcm.length; i++) peak = Math.max(peak, Math.abs(pcm[i]));
    const gain = peak ? Math.min(3, 0.85 / peak) : 1;
    for (let i = 0; i < pcm.length; i++) pcm[i] *= gain;
    return { pcm, rate: res.rate };
  }

  async function isCached() {
    try { return !!(await (await caches.open(CACHE)).match(BASE)); } catch { return false; }
  }

  // «розігрів»: якщо голос уже є в кеші (учень колись слухав), запускаємо рушій у фоні, щойно на сторінці з'явилась
  // кнопка «Слухати» — тоді після натискання звук іде майже одразу. Хто голосом не користувався — нічого не вантажимо.
  if (supported) {
    let warmed = false;
    const warm = async () => {
      if (warmed || !document.getElementById('btn-tts')) return;
      warmed = true;
      obs.disconnect();
      if (await isCached()) (window.requestIdleCallback || setTimeout)(() => load().catch(() => {}), { timeout: 3000 });
    };
    const obs = new MutationObserver(warm);
    const start = () => { obs.observe(document.body, { childList: true, subtree: true }); warm(); };
    if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
  }

  window.Voice = { supported, load, speak, prepare: t => prepare(t), chunks, isCached, numWords,
    get ready() { return !!worker && !!config; } };
})();
