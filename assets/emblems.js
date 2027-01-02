/* Емблеми замість смайликів — медалі-шестикутники з градієнтом і білим лінійним символом
   (той самий стиль, що й значки досягнень у Platforma: badge-icon.tsx).
   Колір медалі — змінна --em (за замовчуванням --hub-c / --n картки), тож кожна з 11 тем
   перефарбовує емблеми сама: теми вже підміняють --n і --hub-c своїми кольорами груп.
   Emblem(name, size) → рядок SVG. */
(() => {
  'use strict';
  // символи в системі 24×24, лінії stroke="currentColor"
  const G = {
    motion: '<path d="M2.500 8h6M1.500 12h4.500M2.500 16h6"/><circle cx="15.500" cy="12" r="6"/>',   // «Анімації» в налаштуваннях
    // предмети
    'ukr-mova': '<path d="M4 20l3.5-1 11-11a2.1 2.1 0 0 0-3-3l-11 11z"/><path d="M14 6.5l3 3"/>',
    'ukr-lit': '<path d="M3 5.5c3-1.3 6-1.3 9 .5v14c-3-1.8-6-1.8-9-.5z"/><path d="M21 5.5c-3-1.3-6-1.3-9 .5v14c3-1.8 6-1.8 9-.5z"/>',
    'zar-lit': '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.6 2.4 3.8 5.2 3.8 8.5S14.6 18.1 12 20.5M12 3.5C9.4 5.9 8.2 8.7 8.2 12s1.2 6.1 3.8 8.5"/>',
    english: '<path d="M4 5h16v10.5H10l-4.5 4v-4H4z"/><path d="M8.5 9.5h7M8.5 12.5h4.5"/>',
    algebra: '<path d="M5 12h14"/><circle cx="12" cy="6.5" r="1.3" fill="currentColor"/><circle cx="12" cy="17.5" r="1.3" fill="currentColor"/>',
    geometria: '<path d="M4 20V4l16 16z"/><path d="M4 14.5a5.5 5.5 0 0 1 5.5 5.5"/>',
    fizyka: '<path d="M13 2.5 5 13.5h6.5L10.5 21.5 19 10.5h-6.5z"/>',
    astronomiia: '<circle cx="12" cy="12" r="5"/><path d="M7.6 14.4c-3.3 2.2-5.3 4-4.7 4.8.9 1.2 6-1 11.200-5s8.700-8.200 7.800-9.400c-.6-.8-3.100.1-6.600 2.200"/><path d="M5 4v3M3.500 5.500h3"/>',
    ekonomika: '<circle cx="12" cy="12" r="8.500"/><path d="M9.200 9c.4-1.300 1.500-2 2.900-2 1.600 0 2.800.9 2.800 2.300 0 2.800-5.800 2.500-5.800 5.300 0 1.500 1.300 2.400 2.900 2.400 1.500 0 2.600-.7 3-2"/><path d="M7.800 10.800h8.400M7.800 13.200h8.400"/>',
    khimiia: '<path d="M9.5 3.5h5M10.5 3.5v5.5L5 18.5a1.5 1.5 0 0 0 1.3 2.2h11.4a1.5 1.5 0 0 0 1.3-2.2L13.5 9V3.5"/><path d="M7.5 14.5h9"/>',
    biolohiia: '<path d="M8 3c0 6 8 6 8 12s-8 3-8 6M16 3c0 6-8 6-8 12s8 3 8 6"/><path d="M9.5 7.5h5M9.5 16.5h5"/>',
    heohrafiia: '<path d="M3.5 6.5 9 4l6 2.5 5.5-2.5v13.5L15 20l-6-2.5-5.5 2.5z"/><path d="M9 4v13.5M15 6.5V20"/>',
    'istoriia-ukr': '<path d="M4 21V9l2.5-1.5L9 9V6l3-2 3 2v3l2.5-1.5L20 9v12z"/><path d="M10 21v-4.5a2 2 0 0 1 4 0V21"/>',
    vsesvitnia: '<path d="M3.5 9 12 4l8.5 5z"/><path d="M5.5 9.5v8M10 9.5v8M14 9.5v8M18.5 9.5v8M3.5 20.5h17"/>',
    hromadianska: '<circle cx="8.5" cy="8" r="3"/><circle cx="16" cy="9" r="2.5"/><path d="M3 19.5c.6-3.3 2.8-5 5.5-5s4.9 1.7 5.5 5M14.5 14.6c2.8-.6 5.6.8 6.5 4.9"/>',
    pravoznavstvo: '<path d="M12 4v16M7.5 20.5h9M5 7h14"/><path d="M5.5 7 3 13.5h5zM18.5 7 16 13.5h5z"/><path d="M3 13.5a2.5 2.5 0 0 0 5 0M16 13.5a2.5 2.5 0 0 0 5 0"/>',
    pidpryiemnytstvo: '<path d="M4 19.5h16"/><path d="M6.5 16v-4M11 16V8.5M15.5 16v-6"/><path d="m4.5 10 5-4.5 4 3 6-4.5"/>',
    informatyka: '<rect x="3.5" y="4.5" width="17" height="11.5" rx="1.5"/><path d="M8.5 20h7M12 16v4"/><path d="m9 8.5-2 2 2 2M15 8.5l2 2-2 2"/>',
    tekhnolohii: '<path d="M14.5 6.5a4 4 0 0 0-5.3 5.3l-5.7 5.7a1.8 1.8 0 0 0 2.5 2.5l5.7-5.7a4 4 0 0 0 5.3-5.3L14.5 11.5l-2-2z"/>',
    mystetstvo: '<path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.5 0 2-1 1.4-2.2-.7-1.4.2-2.8 1.8-2.8H17a3.5 3.5 0 0 0 3.5-3.5c0-4.7-3.8-8.5-8.5-8.5z"/><circle cx="7.5" cy="11.5" r="1.1" fill="currentColor"/><circle cx="10.5" cy="7.5" r="1.1" fill="currentColor"/><circle cx="15" cy="8" r="1.1" fill="currentColor"/>',
    zdorovia: '<path d="M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10z"/><path d="M6 12.5h3.5l1.5-2.5 2 4.5 1.5-2h3.5"/>',
    // розділи головної
    tests: '<path d="M13 2.5 5 13.5h6.5L10.5 21.5 19 10.5h-6.5z"/>',
    sr: '<rect x="5" y="3.5" width="14" height="17" rx="2"/><path d="M9 3.5V2.5h6v1"/><path d="m8.5 12 2 2 4-4.5M8.5 17h7"/>',
    kr: '<path d="M4 20.5h16"/><rect x="5.5" y="12" width="3" height="6" rx=".6"/><rect x="10.5" y="7.5" width="3" height="10.5" rx=".6"/><rect x="15.5" y="4" width="3" height="14" rx=".6"/>',
    exams: '<path d="m2 9 10-5 10 5-10 5z"/><path d="M6 11v5c3.5 2.5 8.5 2.5 12 0v-5"/><path d="M22 9v5.5"/>',
    marks: '<path d="m12 3 2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z"/>',
    mistakes: '<path d="M20 11.5A8 8 0 0 0 6 6.3L4 8.5"/><path d="M4 3.5v5h5"/><path d="M4 12.5A8 8 0 0 0 18 17.7l2-2.2"/><path d="M20 20.5v-5h-5"/>',
    // кнопки сторінки
    star: '<path d="m12 3 2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z"/>',
    'star-on': '<path d="m12 3 2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z" fill="currentColor"/>',
    note: '<path d="M14.5 3.5H6.5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V8.5z"/><path d="M14.5 3.5v5h5M8.5 13h7M8.5 16.5h4.5"/>',
    offline: '<path d="M12 3.5v11"/><path d="m7.5 10 4.5 4.5 4.5-4.5"/><path d="M4.5 16v2.5a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V16"/>',
    report: '<path d="M10.3 4.2 2.8 17.5A2 2 0 0 0 4.5 20.5h15a2 2 0 0 0 1.7-3L13.7 4.2a2 2 0 0 0-3.4 0z"/><path d="M12 9.5v4.5"/><circle cx="12" cy="17" r=".9" fill="currentColor"/>',
    book: '<path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5z"/><path d="M5 19.5A1.5 1.5 0 0 0 6.5 21H19v-3"/>',
    // інші смайлики сайту (вікна, прогрес, клас, вчитель)
    fire: '<path d="M12 21c-4 0-7-2.7-7-6.7 0-3.3 2.2-5.3 3.6-7.3.4 1.8 1.4 3 2.6 3.6C11 7.5 12.4 5 15 3c-.5 3 .8 5 2.3 7 1 1.4 1.7 2.8 1.7 4.4C19 18.3 16 21 12 21z"/><path d="M12 21c-1.7 0-3-1.2-3-3 0-1.5 1-2.4 2-3.5.3 1 .9 1.5 1.5 1.7.2-1.3.7-2.2 1.5-3 .5 1.4 1.5 2.6 1.5 4.6 0 1.9-1.6 3.2-3.5 3.2z"/>',
    users: '<circle cx="9" cy="8" r="3.2"/><circle cx="17" cy="9.5" r="2.5"/><path d="M3 20c.6-3.6 3-5.5 6-5.5s5.4 1.9 6 5.5M15 14.7c3.1-.4 5.4 1.3 6 4.8"/>',
    teacher: '<circle cx="9" cy="7" r="3"/><path d="M3.5 20.5c.5-4 2.6-6 5.5-6 1.6 0 3 .6 3.9 1.8"/><rect x="13" y="10.5" width="8" height="6" rx="1"/><path d="M15 20.5l2-4 2 4"/>',
    school: '<path d="M3 21h18M5 21V10l7-5 7 5v11"/><path d="M10 21v-5h4v5M12 5V2.5h3.5"/><circle cx="12" cy="11" r="1.6"/>',
    doc: '<path d="M14.5 3.5H6.5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V8.5z"/><path d="M14.5 3.5v5h5M8.5 13h7M8.5 16.5h7"/>',
    docs: '<path d="M8 3.5h8l3.5 3.5v10.5a1.5 1.5 0 0 1-1.5 1.5H8a1.5 1.5 0 0 1-1.5-1.5v-12A1.5 1.5 0 0 1 8 3.5z"/><path d="M4.5 7v12.5A1.5 1.5 0 0 0 6 21h9"/><path d="M10 11h6M10 14.5h4"/>',
    books: '<rect x="3.5" y="4" width="4.5" height="16.5" rx="1"/><rect x="8.5" y="6.5" width="4.5" height="14" rx="1"/><path d="m14 7.5 4.3-1.2 3.4 12.9-4.3 1.2z"/>',
    search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m20 20-4.6-4.6"/>',
    pin: '<path d="M9 3.5h6M10 3.5v5.5L6.5 13h11L14 9V3.5M12 13v8"/>',
    trophy: '<path d="M8 21h8M12 16.5V21"/><path d="M7 3.5h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h2.5v1.5A3.5 3.5 0 0 1 16.5 10M7 5H4.5v1.5A3.5 3.5 0 0 0 7.5 10"/>',
    target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r=".9" fill="currentColor"/>',
    bulb: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/>',
    party: '<path d="M4 20.5 9 6.5l8.5 8.5z"/><path d="M13 6.5c.5-1.5.3-2.5-.5-3.5M16.5 9c1.5-.5 2.5-.3 3.5.5M15.5 3.5l.8 1M20.5 7l-1 .8M7 15l2 2"/>',
    lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/><circle cx="12" cy="15.5" r="1.2" fill="currentColor"/>',
    trash: '<path d="M4 6.5h16M9.5 6.5V4h5v2.5"/><path d="M6 6.5l1 14h10l1-14"/><path d="M10 10.5v6M14 10.5v6"/>',
    cut: '<circle cx="6.5" cy="6.5" r="2.5"/><circle cx="6.5" cy="17.5" r="2.5"/><path d="M8.6 8 20 18M8.6 16 20 6"/>',
    check: '<circle cx="12" cy="12" r="8.5"/><path d="m8 12.2 2.8 2.8L16.2 9.5"/>',
    megaphone: '<path d="M3.5 10v4h3l8 4.5v-13l-8 4.5z"/><path d="M6.5 14l1.5 6h2.5l-1-5.3M18 9.5a3.5 3.5 0 0 1 0 5"/>',
    clipboard: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V2.5h6V4M8.5 10h7M8.5 13.5h7M8.5 17h4"/>',
    speaker: '<path d="M4 9.5v5h3.5l5 4v-13l-5 4z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11"/>',
    // гра «Нічна бібліотека»
    mute: '<path d="M4 9.5v5h3.5l5 4v-13l-5 4z"/><path d="m16 9.5 5 5M21 9.5l-5 5"/>',
    game: '<rect x="2.5" y="7" width="19" height="11" rx="5.5"/><path d="M7.5 10.5v4M5.5 12.5h4"/><circle cx="15.5" cy="11" r="1" fill="currentColor"/><circle cx="18" cy="13.8" r="1" fill="currentColor"/>',
    owl: '<path d="M5 9.5C5 6 8 3.5 12 3.5S19 6 19 9.5v5.5c0 3.5-3 6-7 6s-7-2.5-7-6z"/><circle cx="9" cy="10.5" r="2"/><circle cx="15" cy="10.5" r="2"/><path d="m11 14 1 1.3 1-1.3"/>',
    flag: '<path d="M5.5 21V3.5"/><path d="M5.5 4h12l-2.8 4.3 2.8 4.2h-12"/>',
    cup: '<path d="M4.5 9.5h12v4.5a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5z"/><path d="M16.5 11h1.3a2.5 2.5 0 0 1 0 5h-1.6"/><path d="M8.5 3.5c-.9 1.1.9 2 0 3.2M12.5 3.5c-.9 1.1.9 2 0 3.2"/>',
    dice: '<rect x="4" y="4" width="16" height="16" rx="3.5"/><circle cx="8.6" cy="8.6" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/><circle cx="15.4" cy="15.4" r="1.2" fill="currentColor"/>',
    shield: '<path d="M12 3 4.5 6v5.5c0 4.5 3.2 8 7.5 9.5 4.3-1.5 7.5-5 7.5-9.5V6z"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
    letters: '<path d="m3.5 18 4-12 4 12M5 14h5"/><path d="M14 18V6.5h3.2a2.6 2.6 0 0 1 0 5.2H14M17.2 11.7a3.1 3.1 0 0 1 0 6.3H14"/>',
    bookmark: '<path d="M7 3.5h10v17l-5-3.6-5 3.6z"/>',
    gem: '<path d="M6.5 4h11L21 9l-9 11.5L3 9z"/><path d="M3 9h18M9.5 4 8 9l4 11.5L16 9l-1.5-5"/>',
    heart: '<path d="M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 6.8 4.3 4.3 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10z" fill="currentColor"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
    phone: '<rect x="6.5" y="2.5" width="11" height="19" rx="2"/><path d="M10.5 18.5h3"/>',
    chat: '<path d="M4 5h16v10.5H10l-4.5 4v-4H4z"/><path d="M8.5 9.5h7M8.5 12.5h4.5"/>',
    // новорічне: сніжинка, шухляда картотеки, ялинка
    snow: '<path d="M12 2.5v19M3.8 7.2l16.4 9.6M20.2 7.2 3.8 16.8"/><path d="m9.5 4.5 2.5 2 2.5-2M9.5 19.5l2.5-2 2.5 2M4 10.6l3-1.2-.4-3.2M20 13.4l-3 1.2.4 3.2M4 13.4l3 1.2-.4 3.2M20 10.6l-3-1.2.4-3.2" stroke-width="1.5"/>',
    drawer: '<rect x="3.5" y="3.5" width="17" height="17" rx="1.8"/><path d="M3.5 9.2h17M3.5 14.8h17M12 3.5v5.7M12 14.8v5.7"/><path d="M10 12h4M7 6.4h1.6M15.4 6.4H17M7 17.7h1.6M15.4 17.7H17"/>',
    tree: '<path d="M12 2.8 7.5 8.5h2L5.5 13.5H8L3.8 18.5h16.4L16 13.5h2.5l-4-5h2z"/><path d="M12 18.5v3"/>',
    stop: '<rect x="6.5" y="6.5" width="11" height="11" rx="1.5"/>',
  };

  // шестикутник із заокругленими кутами, вписаний у 48×48
  const HEX = 'M24 2.5c1.2 0 2.3.3 3.3.9l14 8.1c2 1.2 3.3 3.3 3.3 5.7v13.6c0 2.4-1.3 4.5-3.3 5.7l-14 8.1c-2 1.2-4.6 1.2-6.6 0l-14-8.1c-2-1.2-3.3-3.3-3.3-5.7V17.2c0-2.4 1.3-4.5 3.3-5.7l14-8.1c1-.6 2.1-.9 3.3-.9z';
  let uid = 0;
  // великі значки (предмети й розділи головної) — намальовані картинки, окремий набір для кожної теми:
  // assets/icons/emblems/<тема>.webp — спрайт 5×5 у цьому порядку; тема підставляє свій файл через --emi в app.css
  const PIC = ['ukr-mova', 'ukr-lit', 'zar-lit', 'english', 'algebra', 'geometria', 'fizyka', 'khimiia',
    'biolohiia', 'heohrafiia', 'istoriia-ukr', 'vsesvitnia', 'hromadianska', 'pidpryiemnytstvo', 'informatyka',
    'tekhnolohii', 'mystetstvo', 'zdorovia', 'tests', 'sr', 'kr', 'exams', 'marks', 'mistakes'];
  // предмети 5–6 класів, що беруть значок рідного предмета
  const ALIAS = { matematyka: 'algebra', pryroda: 'biolohiia', istoriia: 'istoriia-ukr', etyka: 'heart', zakhyst: 'shield', chytannia: 'ukr-lit', yads: 'eye', bukvar: 'ukr-mova', dyzain: 'tekhnolohii' };
  function Emblem(name, size = 44) {
    name = String(name).replace(/(?:-[a-z])?(?:-\d+)?$/, '');   // 'biolohiia-9' → емблема біології
    name = ALIAS[name] || name;
    const k = size >= 32 ? PIC.indexOf(name) : -1;
    if (k >= 0) return `<span class="emblem emi" style="width:${size}px;height:${size}px;background-position:${(k % 5) * 25}% ${Math.floor(k / 5) * 25}%" aria-hidden="true"></span>`;
    const id = 'em' + (++uid);
    const glyph = G[name] || G.book;
    return `<svg class="emblem" width="${size}" height="${size}" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="${id}g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" class="em-a"/><stop offset="1" class="em-b"/></linearGradient>
        <linearGradient id="${id}s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".38"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/></linearGradient>
      </defs>
      <path d="${HEX}" fill="url(#${id}g)"/>
      <path d="${HEX}" fill="url(#${id}s)"/>
      <path d="${HEX}" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="1.2" transform="translate(24 24) scale(.84) translate(-24 -24)"/>
      <g transform="translate(12 12)" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" color="#fff">${glyph}</g>
    </svg>`;
  }
  Emblem.has = name => name in G;
  window.Emblem = Emblem;

  /* Автозаміна: будь-який смайлик у тексті сторінки (блоки, вікна СР/КР/тестів, клас, кабінет учителя…)
     → маленька медаль того самого змісту в кольорах теми. Поля введення, <pre> і текст, що копіюється, не чіпаємо. */
  const C = { a: 'var(--g1, #00f0ff)', b: 'var(--g2, #ff2bd6)', c: 'var(--g3, #7dff4d)', d: 'var(--g4, #ffe14d)', e: 'var(--g5, #ff8a3d)', f: 'var(--g6, #b77dff)' };
  const MAP = {
    '⚡': ['tests', 'a'], '📝': ['note', 'e'], '📊': ['kr', 'f'], '🎓': ['exams', 'd'], '⭐': ['marks', 'd'], '🔁': ['mistakes', 'b'],
    '📥': ['offline', 'c'], '⚠': ['report', 'b'], '🔥': ['fire', 'e'], '👥': ['users', 'a'], '👩‍🏫': ['teacher', 'f'], '👨‍🏫': ['teacher', 'f'],
    '🏫': ['school', 'a'], '📄': ['doc', 'a'], '📑': ['docs', 'f'], '📚': ['books', 'c'], '📖': ['ukr-lit', 'a'], '📘': ['book', 'a'],
    '🔍': ['search', 'a'], '📌': ['pin', 'b'], '🏆': ['trophy', 'd'], '🎯': ['target', 'b'], '💡': ['bulb', 'd'], '🎉': ['party', 'f'],
    '🔒': ['lock', 'f'], '🗑': ['trash', 'b'], '✂': ['cut', 'e'], '✅': ['check', 'c'], '📢': ['megaphone', 'e'], '📋': ['clipboard', 'a'],
    '🔊': ['speaker', 'a'], '⏹': ['stop', 'b'], '👁': ['eye', 'a'], '📲': ['phone', 'c'], '💬': ['chat', 'a'],
    '✍': ['ukr-mova', 'a'], '🌍': ['zar-lit', 'a'], '➗': ['algebra', 'b'], '📐': ['geometria', 'b'], '🧪': ['khimiia', 'c'], '🧬': ['biolohiia', 'c'],
    '🗺': ['heohrafiia', 'c'], '🏰': ['istoriia-ukr', 'd'], '🏛': ['vsesvitnia', 'd'], '🤝': ['hromadianska', 'd'], '💰': ['pidpryiemnytstvo', 'd'],
    '💻': ['informatyka', 'e'], '🛠': ['tekhnolohii', 'e'], '🎨': ['mystetstvo', 'f'], '🍎': ['zdorovia', 'f'],
    '🎮': ['game', 'b'], '🦉': ['owl', 'f'], '🏁': ['flag', 'c'], '☕': ['cup', 'e'], '🎲': ['dice', 'a'], '🛡': ['shield', 'a'],
    '🔤': ['letters', 'c'], '🔖': ['bookmark', 'd'], '📗': ['book', 'c'], '📕': ['book', 'b'], '🌟': ['star-on', 'd'], '💎': ['gem', 'f'],
    '❄': ['snow', 'a'], '🎬': ['motion', 'a'], '🎄': ['tree', 'c'],
    '❤': ['heart', 'b'], '🔇': ['mute', 'b'],
  };
  // 🔥 — не медаль, а справжній живий вогонь: 8 кадрів полум'я (намальовані Gemini, фон прибрано),
  // зібрані в анімований WebP з прозорим тлом (assets/icons/fire.webp, ≈40 КБ).
  function Fire(size = 20) {
    return `<img class="fire" src="assets/icons/fire.webp?v=26.9" width="${size}" height="${size}" alt="" aria-hidden="true" draggable="false">`;
  }
  window.Fire = Fire;
  const RX = /\p{Extended_Pictographic}️?(?:‍\p{Extended_Pictographic}️?)*/gu;
  const SKIP = 'textarea, input, select, option, pre, script, style, svg, code, [contenteditable], [data-no-emblem]';
  const key = e => { const k = e.replace(/️/g, ''); return MAP[k] ? k : null; };
  function swap(node) {
    const t = node.nodeValue;
    RX.lastIndex = 0;
    if (!t || !RX.test(t)) return;
    const p = node.parentElement;
    if (!p || p.closest(SKIP)) return;
    RX.lastIndex = 0;
    let html = '', last = 0, hit = false, m;
    const esc = s => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
    while ((m = RX.exec(t))) {
      const k = key(m[0]);
      if (!k) continue;
      hit = true;
      const [name, col] = MAP[k];
      html += esc(t.slice(last, m.index)) + (name === 'fire'
        ? `<span class="em-in em-fire">${Fire(20)}</span>`
        : `<span class="em-in" style="--em:${C[col]}">${Emblem(name, 20)}</span>`);
      last = m.index + m[0].length;
    }
    if (!hit) return;
    html += esc(t.slice(last));
    const tpl = document.createElement('template');
    tpl.innerHTML = html;
    node.replaceWith(tpl.content);
  }
  function scan(root) {
    if (root.nodeType === 3) { swap(root); return; }
    if (root.nodeType !== 1 || root.closest?.(SKIP)) return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const list = [];
    while (w.nextNode()) list.push(w.currentNode);
    list.forEach(swap);
  }
  let pending = new Set(), queued = false;
  function flush() { queued = false; const l = [...pending]; pending = new Set(); l.forEach(n => n.isConnected && scan(n)); }
  const mo = new MutationObserver(rs => {
    for (const r of rs) {
      if (r.type === 'characterData') pending.add(r.target);
      else r.addedNodes.forEach(n => { if (!(n.nodeType === 1 && n.classList?.contains('em-in'))) pending.add(n); });
    }
    if (!queued && pending.size) { queued = true; requestAnimationFrame(flush); }
  });
  function start() {
    scan(document.body);
    mo.observe(document.body, { subtree: true, childList: true, characterData: true });
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();
