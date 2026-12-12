-- Таблиці сервера (npx wrangler d1 execute pidruchnyk-db --remote --file schema.sql)
CREATE TABLE IF NOT EXISTS classes (
  code    TEXT PRIMARY KEY,          -- код класу, який учні вводять на сайті (6 знаків)
  name    TEXT NOT NULL,             -- «8-А»
  created INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS students (
  id         TEXT PRIMARY KEY,       -- випадковий ідентифікатор учня
  class_code TEXT NOT NULL REFERENCES classes(code) ON DELETE CASCADE,
  name       TEXT NOT NULL,          -- ім'я + перша літера прізвища
  secret     TEXT NOT NULL,          -- SHA-256 від секрету учня (сам секрет лише в його браузері)
  joined     INTEGER NOT NULL,
  last_seen  INTEGER NOT NULL,
  data       TEXT NOT NULL DEFAULT '{}'   -- підсумок: сторінки, тести, серія, помилки
);
CREATE INDEX IF NOT EXISTS students_class ON students(class_code);
CREATE TABLE IF NOT EXISTS attempts (  -- невдалі спроби входу вчителя (захист від підбору пароля)
  ip TEXT NOT NULL,
  ts INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS attempts_ip ON attempts(ip, ts);
