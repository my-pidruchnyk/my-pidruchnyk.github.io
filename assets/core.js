/* 🧰 Спільні дрібниці для всіх модулів сайту (раніше кожен файл мав власну копію):
   P8.esc(s)            — текст → безпечний для вставки в HTML;
   P8.store.get/set(k)  — localStorage з префіксом 'p8:' і JSON (приватний режим / немає місця — тихо ігнорує);
   P8.pl(n, a, b, c)    — українська множина: pl(5, 'варіант', 'варіанти', 'варіантів') → 'варіантів';
   P8.plural(n, a, b, c) — те саме разом із числом: '5 варіантів'.
   Підключається першим (index.html), до решти скриптів. */
(() => {
  'use strict';
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ESC[c]);
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem('p8:' + k)); } catch { return null; } },
    set(k, v) { try { localStorage.setItem('p8:' + k, JSON.stringify(v)); } catch { /* приватний режим / немає місця */ } },
  };
  const pl = (n, one, few, many) => {
    const a = Math.abs(n) % 10, b = Math.abs(n) % 100;
    return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many;
  };
  const plural = (n, one, few, many) => `${n} ${pl(n, one, few, many)}`;
  window.P8 = Object.freeze({ esc, store, pl, plural });
})();
