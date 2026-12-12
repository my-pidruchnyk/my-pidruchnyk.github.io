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
   Секрети (npx wrangler secret put): TEACHER_HASH — SHA-256 коду вчителя, TOKEN_KEY — ключ підпису токенів. */

const ORIGINS = ['https://my-pidruchnyk.github.io', 'http://localhost:8765'];
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';   // без 0/O, 1/I — щоб учні не плутали
const TOKEN_DAYS = 30;
const MAX_CLASSES = 50, MAX_STUDENTS = 60, MAX_DATA = 6000;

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
