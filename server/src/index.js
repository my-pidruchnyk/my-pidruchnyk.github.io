/* Сервер «Мого підручника» (Cloudflare Worker + база D1).
   Що вміє:
   • POST /teacher/login {code}          — перевірка коду вчителя (лише тут, у браузері його хешу більше немає);
                                           10 невдалих спроб за 15 хв з однієї адреси → пауза;
                                           відповідь — підписаний токен на 30 днів.
   • GET  /teacher/classes               — класи вчителя з кількістю учнів            (потрібен токен)
   • POST /teacher/classes {name}        — створити клас, повертає код для учнів        (токен)
   • DELETE /teacher/classes/:code       — видалити клас разом з учнями                 (токен)
   • GET  /teacher/classes/:code         — учні класу та їхні підсумки                  (токен)
   • DELETE /teacher/students/:id        — прибрати учня з класу                        (токен)
   • POST /join {code, name}             — учень приєднується до класу → {id, secret, className}
   • POST /sync {id, secret, data}       — учень надсилає підсумок (сторінки, тести, серія, помилки)
   • POST /leave {id, secret}            — учень виходить з класу (його дані видаляються)
   🎮 Гра «Нічна бібліотека» — рейтинг:
   • POST /game/join {nick, region}      — записатися в рейтинг → {id, secret, nick, region}
   • POST /game/start {stage}            — «квиток етапу»: підписаний сервером час початку (stage = 'fizyka:3')
   • POST /game/finish {ticket, score}   — завершення етапу: перевіряємо, що етап тривав правдоподібно довго,
                                           а очок не забагато як на цей час → підписане «підтвердження» результату
   • POST /game/score {id, secret, proofs:[…], student?:{id, secret}|null} — зарахувати підтвердження в рейтинг
                                           (кожне — лише раз і лише одному гравцю); student — прив'язка до класу
   • GET  /game/top?region=&cls=1&grade=9&id= — топ-50 (усі, область або мій клас; grade — лише очки за етапи цього класу) + моє місце
   Секрети (npx wrangler secret put): TEACHER_HASH — SHA-256 коду вчителя, TOKEN_KEY — ключ підпису токенів. */

const ORIGINS = ['https://my-pidruchnyk.github.io', 'http://localhost:8765'];
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';   // без 0/O, 1/I — щоб учні не плутали
const TOKEN_DAYS = 30;
const MAX_CLASSES = 50, MAX_STUDENTS = 60, MAX_DATA = 6000;

// гра: розділи — предмети 1–11 класів (список друкує tools/game_slugs.py), у кожному 8 етапів; більше GAME_MAX очок за етап не буває
const GAME_SLUGS = [
  'ukr-mova', 'ukr-lit', 'zar-lit', 'english', 'algebra', 'geometria', 'fizyka', 'khimiia', 'biolohiia', 'heohrafiia',
  'istoriia-ukr', 'vsesvitnia', 'hromadianska', 'pidpryiemnytstvo', 'informatyka', 'tekhnolohii', 'mystetstvo', 'zdorovia',
  'bukvar-1', 'english-1', 'matematyka-1', 'yads-1', 'mystetstvo-1', 'ukr-mova-2', 'english-2', 'matematyka-2', 'yads-2',
  'mystetstvo-2', 'ukr-mova-3', 'english-3', 'matematyka-3', 'yads-3', 'mystetstvo-3', 'ukr-mova-4', 'chytannia-4', 'english-4',
  'matematyka-4', 'yads-4', 'informatyka-4', 'mystetstvo-4', 'dyzain-4', 'ukr-mova-5', 'ukr-lit-5', 'zar-lit-5', 'english-5',
  'matematyka-5', 'pryroda-5', 'istoriia-5', 'informatyka-5', 'tekhnolohii-5', 'mystetstvo-5', 'zdorovia-5', 'etyka-5',
  'ukr-mova-6', 'ukr-lit-6', 'zar-lit-6', 'english-6', 'matematyka-6', 'pryroda-6', 'heohrafiia-6', 'istoriia-6', 'tekhnolohii-6',
  'mystetstvo-6', 'zdorovia-6', 'ukr-mova-7', 'ukr-lit-7', 'zar-lit-7', 'english-7', 'algebra-7', 'geometria-7', 'fizyka-7',
  'khimiia-7', 'biolohiia-7', 'heohrafiia-7', 'istoriia-ukr-7', 'vsesvitnia-7', 'hromadianska-7', 'mystetstvo-7', 'zdorovia-7',
  'ukr-mova-9', 'ukr-lit-9', 'zar-lit-9', 'english-9', 'algebra-9', 'geometria-9', 'fizyka-9', 'khimiia-9', 'biolohiia-9',
  'heohrafiia-9', 'istoriia-ukr-9', 'vsesvitnia-9', 'hromadianska-9', 'pidpryiemnytstvo-9', 'informatyka-9', 'tekhnolohii-9',
  'mystetstvo-9', 'zdorovia-9', 'ukr-mova-10', 'ukr-lit-10', 'zar-lit-10', 'english-10', 'matematyka-10', 'fizyka-10', 'khimiia-10',
  'biolohiia-10', 'heohrafiia-10', 'istoriia-ukr-10', 'vsesvitnia-10', 'hromadianska-10', 'informatyka-10', 'tekhnolohii-10',
  'mystetstvo-10', 'zakhyst-10', 'ukr-mova-11', 'ukr-lit-11', 'zar-lit-11', 'english-11', 'matematyka-11', 'fizyka-11',
  'khimiia-11', 'biolohiia-11', 'heohrafiia-11', 'istoriia-ukr-11', 'vsesvitnia-11', 'informatyka-11', 'zakhyst-11', 'etyka-6', 'informatyka-6', 'hromadianska-6', 'pravoznavstvo-9', 'astronomiia-11', 'pravoznavstvo-10', 'pravoznavstvo-11', 'ekonomika-10', 'ekonomika-11', 'geometria-10', 'geometria-11', 'algebra-10', 'algebra-11'];
const GAME_LEVELS = 8, GAME_MAX = 6000;
// найкоротший можливий час етапу: траса ≈ 3300 + 300·n одиниць, герой біжить не швидше 150 од./с (беремо 75% — із запасом)
const gameMinMs = n => (3300 + 300 * n) / 150 * 0.75 * 1000;
const gameMaxScore = ms => Math.min(GAME_MAX, Math.round(400 + 90 * ms / 1000));   // більше очок за такий час не зібрати
const GAME_TICKET_MS = 3 * 3600e3;   // етап треба завершити протягом 3 годин після початку
const REGIONS = ['Вінницька', 'Волинська', 'Дніпропетровська', 'Донецька', 'Житомирська', 'Закарпатська', 'Запорізька', 'Івано-Франківська',
  'Київська', 'Кіровоградська', 'Луганська', 'Львівська', 'Миколаївська', 'Одеська', 'Полтавська', 'Рівненська', 'Сумська', 'Тернопільська',
  'Харківська', 'Херсонська', 'Хмельницька', 'Черкаська', 'Чернівецька', 'Чернігівська', 'м. Київ', 'АР Крим'];
// грубі слова в ніках (сайт для дітей) — перевіряємо без пробілів і розділювачів
const BAD = /(хуй|хуе|хує|хуя|пизд|пізд|ебат|ебан|ёб|їба|бляд|бля|сука|суки|мудак|мудил|гандон|залуп|дроч|шлюх|підар|пидар|пидор|підор|педик|fuck|shit|bitch|dick|cock|porn|порн|секс|sex|nazi|нацист|гітлер|гитлер|срак|жоп|говн|лайн[оа])/i;
function cleanNick(s) {
  const n = String(s ?? '').replace(/\s+/g, ' ').trim();
  if (!/^[\p{L}\p{N}][\p{L}\p{N} _.-]{1,15}$/u.test(n)) return null;
  return BAD.test(n.replace(/[\s_.-]/g, '').replace(/0/g, 'о')) ? false : n;
}

const enc = new TextEncoder();
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
const sha256 = async s => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const b64url = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const rand = n => crypto.getRandomValues(new Uint8Array(n));
const code6 = () => [...rand(6)].map(b => ALPHA[b % ALPHA.length]).join('');
function same(a, b) {   // порівняння без витоку часу
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

async function hmac(key, msg) {
  const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64url(new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(msg))));
}
async function makeToken(env) {
  const body = 't.' + (Date.now() + TOKEN_DAYS * 864e5);
  return body + '.' + await hmac(env.TOKEN_KEY, body);
}
async function checkToken(env, req) {
  const tok = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const m = tok.match(/^(t\.(\d+))\.([\w-]+)$/);
  if (!m || +m[2] < Date.now()) return false;
  return same(await hmac(env.TOKEN_KEY, m[1]), m[3]);
}

function cors(req) {
  const o = req.headers.get('Origin');
  return {
    'Access-Control-Allow-Origin': ORIGINS.includes(o) ? o : ORIGINS[0],
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}
const json = (req, data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...cors(req) },
});
const fail = (req, status, error) => json(req, { error }, status);

// ім'я учня: 2–40 символів, лише літери, пробіл, апостроф, дефіс, крапка
function cleanName(s) {
  const n = String(s ?? '').replace(/\s+/g, ' ').trim();
  return /^[\p{L}][\p{L} '’ʼ.-]{1,39}$/u.test(n) ? n : null;
}
// підсумок учня: лише числа й короткі рядки, до 2 рівнів вкладеності, не більше MAX_DATA байт
function cleanData(d, depth = 0) {
  if (typeof d === 'number') return Number.isFinite(d) ? Math.round(d * 100) / 100 : 0;
  if (typeof d === 'string') return d.slice(0, 60);
  if (d && typeof d === 'object' && !Array.isArray(d) && depth < 3) {
    const o = {};
    for (const [k, v] of Object.entries(d).slice(0, 60)) o[String(k).slice(0, 40)] = cleanData(v, depth + 1);
    return o;
  }
  return null;
}

async function body(req) { try { return await req.json(); } catch { return {}; } }

async function student(env, b) {
  if (typeof b.id !== 'string' || typeof b.secret !== 'string') return null;
  const s = await env.DB.prepare('SELECT id, class_code, secret FROM students WHERE id = ?').bind(b.id).first();
  return s && same(s.secret, await sha256(b.secret)) ? s : null;
}

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req) });
    const url = new URL(req.url);
    const p = url.pathname.replace(/\/+$/, '') || '/';
    const now = Date.now();
    try {
      if (p === '/' ) return json(req, { ok: true, name: 'pidruchnyk-api' });

      // ---------- вчитель ----------
      if (p === '/teacher/login' && req.method === 'POST') {
        const ip = req.headers.get('CF-Connecting-IP') || 'x';
        await env.DB.prepare('DELETE FROM attempts WHERE ts < ?').bind(now - 864e5).run();
        const { n } = await env.DB.prepare('SELECT COUNT(*) AS n FROM attempts WHERE ip = ? AND ts > ?').bind(ip, now - 15 * 60e3).first();
        if (n >= 10) return fail(req, 429, 'Забагато спроб. Зачекайте 15 хвилин.');
        const b = await body(req);
        const code = String(b.code ?? '').trim().toUpperCase();
        if (code && same(await sha256(code), env.TEACHER_HASH)) return json(req, { token: await makeToken(env), days: TOKEN_DAYS });
        await env.DB.prepare('INSERT INTO attempts (ip, ts) VALUES (?, ?)').bind(ip, now).run();
        return fail(req, 401, 'Невірний код доступу.');
      }
      if (p.startsWith('/teacher/')) {
        if (!(await checkToken(env, req))) return fail(req, 401, 'Увійдіть як вчитель ще раз.');
        if (p === '/teacher/classes' && req.method === 'GET') {
          const { results } = await env.DB.prepare(
            'SELECT c.code, c.name, c.created, COUNT(s.id) AS students FROM classes c LEFT JOIN students s ON s.class_code = c.code GROUP BY c.code ORDER BY c.created').all();
          return json(req, { classes: results });
        }
        if (p === '/teacher/classes' && req.method === 'POST') {
          const name = String((await body(req)).name ?? '').replace(/\s+/g, ' ').trim().slice(0, 30);
          if (!name) return fail(req, 400, 'Вкажіть назву класу.');
          const { n } = await env.DB.prepare('SELECT COUNT(*) AS n FROM classes').first();
          if (n >= MAX_CLASSES) return fail(req, 400, 'Забагато класів.');
          for (let i = 0; i < 5; i++) {
            const code = code6();
            const r = await env.DB.prepare('INSERT OR IGNORE INTO classes (code, name, created) VALUES (?, ?, ?)').bind(code, name, now).run();
            if (r.meta.changes) return json(req, { code, name });
          }
          return fail(req, 500, 'Спробуйте ще раз.');
        }
        let m = p.match(/^\/teacher\/classes\/([A-Z0-9]{6})$/);
        if (m && req.method === 'GET') {
          const c = await env.DB.prepare('SELECT code, name FROM classes WHERE code = ?').bind(m[1]).first();
          if (!c) return fail(req, 404, 'Клас не знайдено.');
          const { results } = await env.DB.prepare('SELECT id, name, joined, last_seen, data FROM students WHERE class_code = ? ORDER BY name').bind(m[1]).all();
          return json(req, { ...c, students: results.map(s => ({ ...s, data: JSON.parse(s.data || '{}') })) });
        }
        if (m && req.method === 'DELETE') {
          await env.DB.batch([
            env.DB.prepare('DELETE FROM students WHERE class_code = ?').bind(m[1]),
            env.DB.prepare('DELETE FROM classes WHERE code = ?').bind(m[1]),
          ]);
          return json(req, { ok: true });
        }
        m = p.match(/^\/teacher\/students\/([\w-]{10,40})$/);
        if (m && req.method === 'DELETE') {
          await env.DB.prepare('DELETE FROM students WHERE id = ?').bind(m[1]).run();
          return json(req, { ok: true });
        }
        return fail(req, 404, 'Немає такої дії.');
      }

      // ---------- гра: рейтинг ----------
      if (p === '/game/join' && req.method === 'POST') {
        const ip = req.headers.get('CF-Connecting-IP') || 'x', gip = 'game:' + ip;
        await env.DB.prepare('DELETE FROM attempts WHERE ts < ?').bind(now - 864e5).run();
        const { n: tries } = await env.DB.prepare('SELECT COUNT(*) AS n FROM attempts WHERE ip = ? AND ts > ?').bind(gip, now - 3600e3).first();
        if (tries >= 60) return fail(req, 429, 'Забагато спроб. Спробуй за годину.');
        await env.DB.prepare('INSERT INTO attempts (ip, ts) VALUES (?, ?)').bind(gip, now).run();
        const b = await body(req);
        const nick = cleanNick(b.nick);
        if (nick === false) return fail(req, 400, 'Такий нік не підходить — придумай інший, без поганих слів.');
        if (!nick) return fail(req, 400, 'Нік — від 2 до 16 літер чи цифр (можна пробіл, _ . -).');
        const region = String(b.region ?? '');
        if (!REGIONS.includes(region)) return fail(req, 400, 'Обери область зі списку.');
        const taken = await env.DB.prepare('SELECT 1 FROM game_players WHERE nick_l = ?').bind(nick.toLowerCase()).first();
        if (taken) return fail(req, 409, 'Такий нік уже зайнятий — придумай інший.');
        const id = b64url(rand(12)), secret = b64url(rand(24));
        await env.DB.prepare('INSERT INTO game_players (id, secret, nick, nick_l, region, created, updated) VALUES (?, ?, ?, ?, ?, ?, ?)')
          .bind(id, await sha256(secret), nick, nick.toLowerCase(), region, now, now).run();
        return json(req, { id, secret, nick, region });
      }
      if (p === '/game/start' && req.method === 'POST') {
        const stage = String((await body(req)).stage ?? '');
        const m = stage.match(/^([a-z0-9-]+):(\d)$/);
        if (!m || !GAME_SLUGS.includes(m[1]) || +m[2] >= GAME_LEVELS) return fail(req, 400, 'Немає такого етапу.');
        const head = `${stage}.${now}.${b64url(rand(12))}`;
        return json(req, { ticket: head + '.' + await hmac(env.TOKEN_KEY, 'gt|' + head) });
      }
      if (p === '/game/finish' && req.method === 'POST') {
        const b = await body(req);
        const m = String(b.ticket ?? '').match(/^(([a-z0-9-]+):(\d))\.(\d+)\.([\w-]{16})\.([\w-]+)$/);
        if (!m || !same(await hmac(env.TOKEN_KEY, 'gt|' + `${m[1]}.${m[4]}.${m[5]}`), m[6])) return fail(req, 400, 'Квиток етапу недійсний.');
        const ms = now - +m[4], score = Math.floor(Number(b.score));
        if (ms > GAME_TICKET_MS) return fail(req, 400, 'Етап тривав надто довго — результат не зараховано.');
        if (ms < gameMinMs(+m[3])) return fail(req, 400, 'Надто швидко для цього етапу — результат не зараховано.');
        if (!(score > 0) || score > gameMaxScore(ms)) return fail(req, 400, 'Забагато очок як на цей час — результат не зараховано.');
        const r = await env.DB.prepare('INSERT OR IGNORE INTO game_used (nonce, ts) VALUES (?, ?)').bind(m[5], now).run();
        if (!r.meta.changes) return fail(req, 409, 'Цей етап уже зараховано.');
        const head = `${m[1]}.${score}.${m[5]}`;
        return json(req, { proof: head + '.' + await hmac(env.TOKEN_KEY, 'gp|' + head), score });
      }
      if (p === '/game/score' && req.method === 'POST') {
        const b = await body(req);
        if (typeof b.id !== 'string' || typeof b.secret !== 'string') return fail(req, 400, 'Немає гравця.');
        const pl = await env.DB.prepare('SELECT id, secret, total, class_code FROM game_players WHERE id = ?').bind(b.id).first();
        if (!pl || !same(pl.secret, await sha256(b.secret))) return fail(req, 404, 'Гравця не знайдено — запишись у рейтинг ще раз.');
        // підтвердження результатів: лише справжні (підпис сервера) і лише ті, що не зарахував хтось інший
        const st = [];
        for (const pr of (Array.isArray(b.proofs) ? b.proofs : []).slice(0, 160)) {
          const m = String(pr).match(/^(([a-z0-9-]+):(\d))\.(\d+)\.([\w-]{16})\.([\w-]+)$/);
          if (!m || !GAME_SLUGS.includes(m[2]) || +m[3] >= GAME_LEVELS) continue;
          if (!same(await hmac(env.TOKEN_KEY, 'gp|' + `${m[1]}.${m[4]}.${m[5]}`), m[6])) continue;
          const own = await env.DB.prepare('UPDATE game_used SET player = ? WHERE nonce = ? AND (player IS NULL OR player = ?)').bind(pl.id, m[5], pl.id).run();
          if (!own.meta.changes) continue;
          st.push(env.DB.prepare('INSERT INTO game_scores (player, stage, score) VALUES (?, ?, ?) ON CONFLICT(player, stage) DO UPDATE SET score = MAX(score, excluded.score)')
            .bind(pl.id, m[1], Math.min(+m[4], GAME_MAX)));
        }
        if (st.length) await env.DB.batch(st);
        // клас учителя: лише якщо учень справді в ньому (перевіряємо його секрет)
        let cls = pl.class_code;
        if ('student' in b) {
          const s = b.student ? await student(env, b.student) : null;
          cls = s ? s.class_code : null;
          if (cls !== pl.class_code) await env.DB.prepare('UPDATE game_players SET class_code = ? WHERE id = ?').bind(cls, pl.id).run();
        }
        const agg = await env.DB.prepare('SELECT COALESCE(SUM(score), 0) AS total, COUNT(*) AS levels FROM game_scores WHERE player = ?').bind(pl.id).first();
        if (agg.total !== pl.total) await env.DB.prepare('UPDATE game_players SET total = ?, levels = ?, updated = ? WHERE id = ?').bind(agg.total, agg.levels, now, pl.id).run();
        return json(req, { ok: true, total: agg.total, levels: agg.levels, inClass: !!cls });
      }
      if (p === '/game/top' && req.method === 'GET') {
        const region = url.searchParams.get('region') || '', id = url.searchParams.get('id') || '', byClass = url.searchParams.get('cls') === '1';
        if (region && !REGIONS.includes(region)) return fail(req, 400, 'Немає такої області.');
        const grade = Math.floor(Number(url.searchParams.get('grade'))) || 0;
        if (grade < 0 || grade > 11) return fail(req, 400, 'Немає такого класу.');
        // очки за один клас: етапи 8 класу — «fizyka:3», інших — «fizyka-9:3»
        const T = grade ? `(SELECT p.id, p.nick, p.region, p.class_code, p.updated, SUM(s.score) AS total FROM game_scores s JOIN game_players p ON p.id = s.player
          WHERE s.stage ${grade === 8 ? "NOT GLOB '*-[0-9]*'" : `GLOB '*-${grade}:*'`} GROUP BY p.id)` : 'game_players';
        let where = 'WHERE total > 0', bind = [], className = null;
        if (byClass) {   // рейтинг «Мій клас»: лише гравці з того самого класу, що й я
          const c = id ? await env.DB.prepare('SELECT g.class_code AS code, c.name FROM game_players g JOIN classes c ON c.code = g.class_code WHERE g.id = ?').bind(id).first() : null;
          if (!c) return json(req, { top: [], me: null, players: 0, className: null });
          where += ' AND class_code = ?'; bind = [c.code]; className = c.name;
        } else if (region) { where += ' AND region = ?'; bind = [region]; }
        const { results } = await env.DB.prepare(`SELECT id, nick, region, total FROM ${T} ${where} ORDER BY total DESC, updated ASC LIMIT 50`).bind(...bind).all();
        const { n: players } = await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${T} ${where}`).bind(...bind).first();
        let me = null;
        if (id) {
          const m = await env.DB.prepare(`SELECT nick, region, total, updated FROM ${T} WHERE id = ?`).bind(id).first();
          if (m && (byClass || !region || m.region === region)) {
            const { n } = await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${T} ${where} AND (total > ? OR (total = ? AND updated < ?))`)
              .bind(...bind, m.total, m.total, m.updated).first();
            me = { nick: m.nick, region: m.region, total: m.total, rank: m.total > 0 ? n + 1 : null };
          }
        }
        return json(req, { top: results.map(r => ({ nick: r.nick, region: r.region, total: r.total, me: !!id && r.id === id })), me, players, className });
      }

      // ---------- учень ----------
      if (p === '/join' && req.method === 'POST') {
        // захист від засмічення класу: не більше 100 приєднань за годину з однієї адреси
        // (уся школа часто виходить в інтернет з однієї адреси, тож поріг високий)
        const ip = req.headers.get('CF-Connecting-IP') || 'x', jip = 'join:' + ip;
        await env.DB.prepare('DELETE FROM attempts WHERE ts < ?').bind(now - 864e5).run();
        const { n: joins } = await env.DB.prepare('SELECT COUNT(*) AS n FROM attempts WHERE ip = ? AND ts > ?').bind(jip, now - 3600e3).first();
        if (joins >= 100) return fail(req, 429, 'Забагато спроб. Спробуй за годину.');
        await env.DB.prepare('INSERT INTO attempts (ip, ts) VALUES (?, ?)').bind(jip, now).run();
        const b = await body(req);
        const code = String(b.code ?? '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
        const name = cleanName(b.name);
        if (!name) return fail(req, 400, "Напиши ім'я та першу літеру прізвища, наприклад «Олена К.»");
        const c = await env.DB.prepare('SELECT code, name FROM classes WHERE code = ?').bind(code).first();
        if (!c) return fail(req, 404, 'Такого коду класу немає. Перевір, що ввів його без помилок.');
        const { n } = await env.DB.prepare('SELECT COUNT(*) AS n FROM students WHERE class_code = ?').bind(code).first();
        if (n >= MAX_STUDENTS) return fail(req, 400, 'У класі вже забагато учнів.');
        const id = b64url(rand(12)), secret = b64url(rand(24));
        await env.DB.prepare('INSERT INTO students (id, class_code, name, secret, joined, last_seen) VALUES (?, ?, ?, ?, ?, ?)')
          .bind(id, code, name, await sha256(secret), now, now).run();
        return json(req, { id, secret, className: c.name, code });
      }
      if (p === '/sync' && req.method === 'POST') {
        const b = await body(req);
        const s = await student(env, b);
        if (!s) return fail(req, 404, 'Тебе немає в класі (можливо, вчитель прибрав).');
        const data = JSON.stringify(cleanData(b.data) || {});
        if (data.length > MAX_DATA) return fail(req, 413, 'Завеликий підсумок.');
        await env.DB.prepare('UPDATE students SET data = ?, last_seen = ? WHERE id = ?').bind(data, now, s.id).run();
        const c = await env.DB.prepare('SELECT name FROM classes WHERE code = ?').bind(s.class_code).first();
        return json(req, { ok: true, className: c?.name });
      }
      if (p === '/leave' && req.method === 'POST') {
        const s = await student(env, await body(req));
        if (s) await env.DB.prepare('DELETE FROM students WHERE id = ?').bind(s.id).run();
        return json(req, { ok: true });
      }
      return fail(req, 404, 'Немає такої адреси.');
    } catch (e) {
      console.log('error', e?.stack || e);
      return fail(req, 500, 'Помилка сервера. Спробуйте пізніше.');
    }
  },
};
