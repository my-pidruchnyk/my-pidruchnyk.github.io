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

-- 🎮 Гра «Нічна бібліотека»: рейтинг гравців
CREATE TABLE IF NOT EXISTS game_players (
  id      TEXT PRIMARY KEY,          -- випадковий ідентифікатор гравця
  secret  TEXT NOT NULL,             -- SHA-256 від секрету (сам секрет лише в браузері гравця)
  nick    TEXT NOT NULL,             -- нік, який бачать усі
  nick_l  TEXT NOT NULL UNIQUE,      -- нік малими літерами — щоб не було двох однакових
  region  TEXT NOT NULL,             -- область
  total   INTEGER NOT NULL DEFAULT 0,  -- сума найкращих очок за всі етапи
  levels  INTEGER NOT NULL DEFAULT 0,  -- скільки етапів пройдено
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL,          -- коли востаннє покращив результат (при рівних очках вище той, хто раніше)
  class_code TEXT                    -- клас учителя, якщо гравець у ньому (рейтинг «Мій клас»)
);
CREATE INDEX IF NOT EXISTS game_class ON game_players(class_code, total DESC, updated);
CREATE INDEX IF NOT EXISTS game_top ON game_players(total DESC, updated);
CREATE INDEX IF NOT EXISTS game_region ON game_players(region, total DESC, updated);
CREATE TABLE IF NOT EXISTS game_scores (
  player TEXT NOT NULL,              -- game_players.id
  stage  TEXT NOT NULL,              -- «предмет:номер етапу», напр. fizyka:3
  score  INTEGER NOT NULL,           -- найкращий результат етапу
  PRIMARY KEY (player, stage)
);
CREATE TABLE IF NOT EXISTS game_used (  -- «квитки етапу»: кожен зараховується лише раз і лише одному гравцю
  nonce  TEXT PRIMARY KEY,
  ts     INTEGER NOT NULL,           -- коли етап завершено
  player TEXT                        -- хто вже зарахував цей результат (NULL — ще ніхто)
);
