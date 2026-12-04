/* 🔊 «Слухати» — читає конспект уголос.
   Основний голос — нейромодель прямо в браузері (assets/voice.js: Piper «ukrainian_tts», диктор Микита,
   з правильними наголосами зі словника). Перше натискання качає голос (~77 МБ) і зберігає його в браузері — далі миттєво.
   Якщо браузер не вміє (старий, без WebAssembly) або голос не завантажився — читає вбудований голос системи (Web Speech API).
   Читає те, що видно в конспекті: заголовок, тези, «Запам'ятай» (термін — визначення), приклад; формули пропускає.
   Пункт, що звучить, підсвічується. Кнопку малює app.js (renderNotes), сторінка змінилась — читання зупиняється (Speech.stop()). */
(() => {
  'use strict';

  const synth = window.speechSynthesis;
  const sysAvailable = !!(synth && window.SpeechSynthesisUtterance);
  const available = !!window.Voice?.supported || sysAvailable;
  let voices = [];
  let playing = false;
  let session = 0;          // щоб «хвости» старого читання не підсвічували нову сторінку
  let btn = null;
  let ctx = null;           // AudioContext нейроголосу
  let sources = [];
  let timers = [];

  const loadVoices = () => { voices = sysAvailable ? synth.getVoices() : []; };
  if (sysAvailable) {
    loadVoices();
    synth.addEventListener?.('voiceschanged', loadVoices);
  }

  // найкращий системний український голос: «Natural/Online» (Edge), потім Google, потім будь-який uk
  function ukVoice() {
    const uk = voices.filter(v => /^uk(-|_|$)/i.test(v.lang));
    const score = v => (/natural|online/i.test(v.name) ? 3 : 0) + (/google/i.test(v.name) ? 2 : 0) + (v.localService ? 0 : 1);
    return uk.sort((a, b) => score(b) - score(a))[0] || null;
  }

  function setBtn(state, label) {
    if (!btn) return;
    btn.classList.toggle('playing', state);
    btn.setAttribute('aria-pressed', String(state));
    btn.querySelector('.tts-txt').textContent = label || (state ? 'Стоп' : 'Слухати');
    btn.querySelector('.tts-ico').textContent = state ? '⏹' : '🔊';
    btn.title = state ? 'Зупинити читання' : 'Прочитати конспект уголос';
  }

  function clearMarks() {
    document.querySelectorAll('.tts-now').forEach(el => el.classList.remove('tts-now'));
  }

  function mark(el) {
    clearMarks();
    el.classList.add('tts-now');
    el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  function stop() {
    session++;
    if (sysAvailable) synth.cancel();
    sources.forEach(s => { try { s.stop(); } catch { /* вже зупинено */ } });
    sources = [];
    timers.forEach(clearTimeout);
    timers = [];
    playing = false;
    clearMarks();
    setBtn(false);
  }

  // що читаємо: [{el, text}] — у порядку, як у конспекті
  function collect(root) {
    const items = [];
    const push = (el, text) => {
      text = String(text || '').replace(/\s+/g, ' ').replace(/[«»"]/g, '').trim();
      if (text) items.push({ el, text });
    };
    for (const el of root.querySelectorAll('h2, .points li, h3, .terms > div, .example')) {
      if (el.matches('h3')) {
        // заголовки розділів читаємо лише перед тим, що справді читатимемо (не «Формули»)
        if (/формул/i.test(el.textContent)) continue;
        push(el, el.textContent);
      } else if (el.matches('.terms > div')) {
        push(el, `${el.querySelector('dt')?.textContent || ''} — ${el.querySelector('dd')?.textContent || ''}`);
      } else {
        push(el, el.textContent);
      }
    }
    return items;
  }

  function hint(root, text) {
    let h = root.querySelector('.tts-hint');
    if (!text) { h?.remove(); return; }
    if (!h) {
      h = document.createElement('p');
      h.className = 'tts-hint';
      h.setAttribute('role', 'status');
      root.querySelector('.nb-head')?.after(h);
    }
    h.textContent = text;
  }

  // ---------------------------------------------------------------- нейроголос
  async function playNeural(items, root, my) {
    const V = window.Voice;
    if (!V.ready) {
      const first = !(await V.isCached());
      if (first) hint(root, 'Завантажую український голос (~50 МБ, лише перший раз) — далі він вмикатиметься за секунду-дві.');
      setBtn(true, 'Голос…');
      await V.load(p => { if (my === session) setBtn(true, `Голос ${Math.round(p * 100)}%`); });
      if (my !== session) return;
      hint(root, '');
      setBtn(true);
    }
    const queue = [];
    for (const it of items) {
      const parts = V.chunks(it.text);
      parts.forEach((text, i) => queue.push({ el: it.el, text, last: i === parts.length - 1 }));
    }
    let t = ctx.currentTime + 0.1;
    for (const q of queue) {
      // не забігаємо наперед більш ніж на ~20 с звуку — щоб «Стоп» і зміна сторінки не марнували роботу
      while (t - ctx.currentTime > 20 && my === session) await new Promise(r => setTimeout(r, 300));
      if (my !== session) return;
      const { pcm, rate } = await V.speak(q.text);
      if (my !== session) return;
      const buf = ctx.createBuffer(1, pcm.length, rate);
      buf.copyToChannel(pcm, 0);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      const at = Math.max(t, ctx.currentTime + 0.05);
      src.start(at);
      sources.push(src);
      timers.push(setTimeout(() => { if (my === session) mark(q.el); }, (at - ctx.currentTime) * 1000));
      t = at + buf.duration + (q.last ? 0.35 : 0.12);
    }
    timers.push(setTimeout(() => { if (my === session) stop(); }, (t - ctx.currentTime) * 1000));
  }

  // ---------------------------------------------------------------- системний голос (запасний)
  function playSystem(items, root, my) {
    if (!sysAvailable) { hint(root, 'Цей браузер не вміє читати вголос. Спробуй Chrome, Edge або Safari.'); stop(); return; }
    const voice = ukVoice();
    if (!voice) hint(root, 'На цьому пристрої немає українського голосу — читатиме з акцентом. Найкраще звучить у браузері Edge або на Android.');
    items.forEach((it, i) => {
      const u = new SpeechSynthesisUtterance(it.text);
      u.lang = 'uk-UA';
      if (voice) u.voice = voice;
      u.rate = 0.95;
      u.onstart = () => { if (my === session) mark(it.el); };
      if (i === items.length - 1) u.onend = () => { if (my === session) stop(); };
      u.onerror = e => { if (my === session && e.error !== 'interrupted' && e.error !== 'canceled') stop(); };
      synth.speak(u);
    });
  }

  function play(button, root) {
    if (!available) { hint(root, 'Цей браузер не вміє читати вголос. Спробуй Chrome, Edge або Safari.'); return; }
    stop();
    btn = button;
    const items = collect(root);
    if (!items.length) return;
    const my = ++session;
    playing = true;
    setBtn(true);
    if (window.Voice?.supported) {
      // AudioContext треба «розбудити» саме в обробнику кліку, інакше браузер не дасть звуку
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      ctx.resume?.();
      playNeural(items, root, my).catch(err => {
        if (my !== session) return;
        console.warn('Нейроголос недоступний, читаю системним:', err);
        hint(root, 'Не вдалося завантажити новий голос (перевір інтернет) — поки читає голос системи.');
        sources = [];
        playSystem(items, root, my);
      });
    } else {
      playSystem(items, root, my);
    }
  }

  function toggle(button, root) {
    if (playing && btn === button) stop();
    else play(button, root);
  }

  // пішли зі сторінки / сховали вкладку надовго — не говоримо в порожнечу
  window.addEventListener('pagehide', stop);

  window.Speech = { available, toggle, stop, get playing() { return playing; } };
})();
