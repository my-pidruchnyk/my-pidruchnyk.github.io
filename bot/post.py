#!/usr/bin/env python3
"""Щоденний пост бота «Школярик» у канал (і, за бажання, у чат) про сайт «Мій підручник».

Логіка — без стану, усе виводиться з дати запуску:
  * перші N днів від guide_start (bot/config.json) — гайд: bot/guide/01.html, 02.html, …
    (якщо за добу були оновлення сайту — коротко згадуються внизу поста гайду);
  * «✨ Нове на сайті» — пости-пояснення про нові функції, яких немає в гайді (bot/features/*.html):
    кожен виходить один раз, не більше одного на день, разом зі звичайним постом дня; що вже вийшло — у state.json;
  * далі — щодня «Питання дня» (вікторина Telegram з термінів підручників) і, якщо за добу були коміти,
    пост «Оновлення сайту» з їх аналізом.
Доба = 24 год до останнього «часу посту» (post_hour_utc), тож запуск із запізненням нічого не губить.

Запуск:
  python bot/post.py                 # звичайний щоденний запуск (GitHub Actions)
  python bot/post.py --dry-run       # лише показати, що буде опубліковано
  python bot/post.py --day 3         # примусово пост гайду № 3
  python bot/post.py --next          # наступний день гайду зараз (кнопка «📤 Наступний гайд»)
  python bot/post.py --updates       # примусово пост про оновлення
  python bot/post.py --quiz          # примусово «Питання дня»
  python bot/post.py --feature       # наступний пост «Нове на сайті» зараз (лише він)
  python bot/post.py --since 7d      # вікно комітів (для перевірки): 7d, 48h …
  python bot/post.py --chat-id …     # надіслати в інший чат (тест)
Токен: змінна середовища TELEGRAM_BOT_TOKEN або --token-file <файл>.
Лише стандартна бібліотека Python — нічого встановлювати не треба.
"""
from __future__ import annotations

import argparse
import datetime as dt
import html
import json
import os
import re
import subprocess
import sys
import urllib.error
import urllib.request
from pathlib import Path

BOT_DIR = Path(__file__).resolve().parent
REPO = BOT_DIR.parent
CONFIG = json.loads((BOT_DIR / "config.json").read_text(encoding="utf-8"))
GUIDE = sorted((BOT_DIR / "guide").glob("*.html"))
FEATURES = sorted((BOT_DIR / "features").glob("*.html"))   # «Нове на сайті»: 001-…, 002-… — у порядку виходу
DAILY = BOT_DIR / "daily"   # пости за розкладом: 2026-12-21.html … — виходять того дня разом із «Питанням дня»
STATE_FILE = BOT_DIR / "state.json"   # який день гайду вже вийшов (пише бот; комітить workflow)


def load_state() -> dict:
    try:
        return json.loads(STATE_FILE.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def save_state(st: dict) -> None:
    st = {**load_state(), **st}   # дописуємо, не стираючи інших записів (гайд і «Нове на сайті» — окремо)
    STATE_FILE.write_text(json.dumps(st, ensure_ascii=False, indent=2) + chr(10), encoding="utf-8")

MONTHS = ["січня", "лютого", "березня", "квітня", "травня", "червня",
          "липня", "серпня", "вересня", "жовтня", "листопада", "грудня"]

# які частини сайту зачепив коміт — за шляхами файлів (порядок важливий: перше збігання)
AREAS = [
    (r"^assets/themes\.", "🎨 Теми оформлення"),
    (r"^assets/motion\.", "🎬 Анімації"),
    (r"^assets/quiz\.js", "⚡ Тести й банк помилок"),
    (r"^assets/auth\.js", "👩‍🏫 Вхід для вчителя"),
    (r"^assets/pdf-export\.js", "📄 Експорт у PDF"),
    (r"^assets/app\.(js|css)", "📖 Головна й читалка"),
    (r"^books/[^/]+/theses\.json", "📝 Тези підручників"),
    (r"^books/", "📚 Підручники"),
    (r"^books\.json", "📚 Список підручників"),
    (r"^index\.html", "🌐 Сторінка сайту"),
]
# службові файли — коміти лише з ними в пост не потрапляють
META = re.compile(r"^(bot/|\.github/|README\.md$|\.nojekyll$|\.gitignore$)")
FIX_WORDS = re.compile(r"\b(fix|виправ|помилк|баг)", re.I)
# технічні подробиці комітів, незрозумілі учням (файли, змінні, API браузера)
TECH = re.compile(r"[\w-]+\.(js|css|html|json|py)\b|localStorage|@media|window\.|html\.m-|Element\.|"
                  r"View Transitions|\bp8:|prefers-reduced|z-index|\bvh\b|\d+px")


# ---------------------------------------------------------------- час і вікно комітів
def last_post_boundary(now: dt.datetime) -> dt.datetime:
    b = now.replace(hour=int(CONFIG["post_hour_utc"]), minute=0, second=0, microsecond=0)
    return b if now >= b else b - dt.timedelta(days=1)


def parse_span(s: str) -> dt.timedelta:
    m = re.fullmatch(r"(\d+)([dh])", s.strip())
    if not m:
        raise SystemExit(f"--since: очікую формат 7d або 48h, отримав {s!r}")
    n = int(m.group(1))
    return dt.timedelta(days=n) if m.group(2) == "d" else dt.timedelta(hours=n)


def plural(n: int, one: str, few: str, many: str) -> str:
    """1 файл, 2 файли, 5 файлів."""
    if n % 10 == 1 and n % 100 != 11:
        return f"{n} {one}"
    if 2 <= n % 10 <= 4 and not 12 <= n % 100 <= 14:
        return f"{n} {few}"
    return f"{n} {many}"


def ua_date(d: dt.date) -> str:
    return f"{d.day} {MONTHS[d.month - 1]}"


# ---------------------------------------------------------------- коміти
def git(*args: str) -> str:
    return subprocess.run(["git", *args], cwd=REPO, check=True, capture_output=True,
                          text=True, encoding="utf-8").stdout


def commits_between(start: dt.datetime, end: dt.datetime) -> list[dict]:
    raw = git("log", "--no-merges", f"--since={start.isoformat()}", f"--until={end.isoformat()}",
              "--format=%H%x1f%s%x1f%b%x1e")
    out = []
    for rec in raw.split("\x1e"):
        rec = rec.strip("\n")
        if not rec:
            continue
        sha, subject, body = (rec.split("\x1f") + ["", ""])[:3]
        files, added, removed = [], 0, 0
        for line in git("show", "--numstat", "--format=", sha).splitlines():
            parts = line.split("\t")
            if len(parts) != 3:
                continue
            a, r, path = parts
            files.append(path)
            added += int(a) if a.isdigit() else 0
            removed += int(r) if r.isdigit() else 0
        if not files or all(META.match(f) for f in files):
            continue  # лише службові зміни (бот, README…) — не новина для читачів
        out.append({"sha": sha, "subject": subject.strip(), "body": body, "files": files,
                    "added": added, "removed": removed})
    out.reverse()  # від старших до новіших
    return out


REVERT = re.compile(r'^Revert "(.*)"$')


def split_version(subject: str) -> tuple[str, str | None]:
    """«Назва (v14.9)» → («Назва», «v14.9»); відкат «Revert "Назва (v15.0)"» → («Скасовано: Назва», None)."""
    if (rv := REVERT.match(subject.strip())):
        return "Скасовано: " + split_version(rv.group(1))[0], None
    m = re.search(r"\s*\((v\d+(?:\.\d+)*)\)\s*$", subject)
    return (subject[:m.start()], m.group(1)) if m else (subject, None)


def bullets(body: str, limit: int = 5) -> list[str]:
    items = []
    for line in body.splitlines():
        line = line.strip()
        if re.match(r"^(co-authored-by|signed-off-by):", line, re.I):
            continue
        if line.startswith(("- ", "* ", "• ")):
            items.append(line[2:].strip())
        elif items and line and not line.endswith(":") and not re.match(r"^[A-ZА-ЯІЇЄҐ]", line):
            items[-1] += " " + line  # перенесений рядок попереднього пункту
    return items[:limit]


def humanize(text: str) -> str:
    """Прибрати з пункту коміту технічні фрагменти, лишивши зрозуміле:
    «Новий шар motion.css: поява карток…» → «Поява карток…»."""
    text = re.sub(r"\s*\([^)]*\)", lambda m: "" if TECH.search(m.group()) else m.group(), text)
    text = re.sub(r"(?<!\.)\.\.(?!\.)", ".", text)  # «Вимк. (…)» → «Вимк..» → «Вимк.»
    keep = []
    for part in re.split(r"(?<=[;.])\s+(?=\S)", text):
        if TECH.search(part):
            _, sep, tail = part.partition(":")
            if sep and tail.strip() and not TECH.search(tail):
                part = tail.strip()
                part = part[:1].upper() + part[1:]
            else:
                continue
        keep.append(part)
    return " ".join(keep).strip().rstrip(";,").strip()


def areas_of(files: list[str]) -> list[str]:
    found = []
    for f in files:
        for pat, name in AREAS:
            if re.match(pat, f):
                if name not in found:
                    found.append(name)
                break
    return found


# ---------------------------------------------------------------- тексти постів
def updates_post(commits: list[dict], day: dt.date) -> str:
    e = html.escape
    # версія — та, що реально опублікована (index.html в останньому коміті), а не з назв комітів:
    # після відкату назва старого коміту ще містить «(v15.0)», а на сайті вже попередня версія
    try:
        live = re.search(r"\?v=(\d+(?:\.\d+)*)", git("show", "HEAD:index.html"))
        versions = [f"v{live.group(1)}"] if live else []
    except subprocess.CalledProcessError:
        versions = [v for c in commits if (v := split_version(c["subject"])[1])]
    fixes = sum(1 for c in commits if FIX_WORDS.search(c["subject"]))
    lines = [f"🛠 <b>Оновлення сайту · {ua_date(day)}</b>"]
    if versions:
        lines.append(f"🏷 Версія сайту: <b>{e(versions[-1])}</b>")
    lines += ["", "<b>Що нового:</b>"]
    for c in commits[::-1][:8]:  # найновіші — першими
        title, _ = split_version(c["subject"])
        icon = "↩️" if REVERT.match(c["subject"]) else "🐞" if FIX_WORDS.search(c["subject"]) else "✨"
        lines.append(f"{icon} <b>{e(title)}</b>")
        for b in bullets(c["body"]):
            if (b := humanize(b)):
                lines.append(f"   • {e(b)}")
    if len(commits) > 8:
        lines.append(f"…і ще {plural(len(commits) - 8, 'зміна', 'зміни', 'змін')} раніше.")

    areas, files = [], set()
    for c in commits:
        files.update(c["files"])
        for a in areas_of(c["files"]):
            if a not in areas:
                areas.append(a)
    added = sum(c["added"] for c in commits)
    removed = sum(c["removed"] for c in commits)
    lines += ["", "📊 <b>Коротко про оновлення</b>"]
    if areas:
        lines.append("Зачеплено: " + ", ".join(areas))
    news = len(commits) - fixes
    kind = ", ".join(x for x in (
        plural(news, "нововведення", "нововведення", "нововведень") if news else "",
        plural(fixes, "виправлення", "виправлення", "виправлень") if fixes else "",
    ) if x)
    lines.append(f"{kind} · {plural(len(files), 'файл', 'файли', 'файлів')} · +{added} / −{removed} рядків")
    lines += ["", "🔄 Не бачиш змін? Натисни <b>Ctrl + F5</b> (на телефоні — онови сторінку)."]
    return "\n".join(lines)


def updates_footer(commits: list[dict]) -> str:
    e = html.escape
    titles = [split_version(c["subject"])[0] for c in commits[::-1][:3]]
    tail = f" (і ще {len(commits) - 3})" if len(commits) > 3 else ""
    return ("\n\n🛠 <b>А ще за добу на сайті:</b>\n"
            + "\n".join(f"• {e(t)}" for t in titles) + tail)


# ---------------------------------------------------------------- Telegram
def tg(token: str, method: str, payload: dict) -> dict:
    req = urllib.request.Request(
        f"https://api.telegram.org/bot{token}/{method}",
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            data = json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as err:
        data = json.loads(err.read().decode("utf-8") or "{}")
    if not data.get("ok"):
        raise SystemExit(f"Telegram {method}: помилка — {data.get('description', data)}")
    return data["result"]


def buttons() -> dict:
    row = [{"text": "🌐 Відкрити сайт", "url": CONFIG["site_url"]}]
    if CONFIG.get("chat_url"):
        row.append({"text": "💬 Чат", "url": CONFIG["chat_url"]})
    return {"inline_keyboard": [row]}


def read_token(token_file: str | None) -> str:
    if token_file:
        return Path(token_file).read_text(encoding="utf-8").strip()
    tok = os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()
    if not tok:
        raise SystemExit("Немає токена: задайте TELEGRAM_BOT_TOKEN або --token-file.")
    return tok


# ---------------------------------------------------------------- «Питання дня» (після гайду)
# Як у тестах сайту (assets/quiz.js, «Визначення → Термін»): визначення з тез «Запам'ятай» і 4 терміни на вибір;
# неправильні варіанти — інші терміни того ж підручника. Вибір детермінований від дня: предмети чергуються,
# у межах предмета питання не повторюються, доки не вичерпаються (3000+ термінів — на роки).
QUIZ_Q_MAX, QUIZ_OPT_MAX, QUIZ_EXPL_MAX = 300, 100, 200   # ліміти Telegram для вікторин


def page_label(book: dict, n: int) -> str:
    """Номер сторінки «як надруковано» — та сама формула, що label() в assets/app.js."""
    if book.get("page_offset") is None:
        return str(n)
    sc = book.get("page_scale") or 1
    p = sc * n - book["page_offset"]
    if p < 1:
        return ""
    return f"{p}–{p + 1}" if sc == 2 else str(p)


def shorten(text: str, limit: int) -> str:
    text = re.sub(r"\s+", " ", str(text)).strip()
    if len(text) <= limit:
        return text
    cut = text[: limit - 1]
    sp = cut.rfind(" ")
    return (cut[:sp] if sp > limit * 0.6 else cut).rstrip(" ,;:—-") + "…"


def quiz_pool() -> list[dict]:
    """Предмети з термінами: [{book, items: [(n, label, term, def)…]}]."""
    books = json.loads((REPO / "books.json").read_text(encoding="utf-8"))["subjects"]
    pool = []
    for b in books:
        if b["slug"].endswith("-b"):     # друга книжка з предмета — не змінює чергу предметів
            continue
        f = REPO / "books" / b["slug"] / "theses.json"
        if not f.exists():
            continue
        pages = json.loads(f.read_text(encoding="utf-8")).get("pages", {})
        items, seen = [], set()
        for key in sorted((k for k in pages if k.isdigit()), key=int):
            lb = page_label(b, int(key))
            for t in pages[key].get("terms") or []:
                term, d = str(t.get("term", "")).strip(), str(t.get("def", "")).strip()
                if not lb or not term or not d or len(term) > 60 or len(d) < 12 or term.lower() in seen:
                    continue
                seen.add(term.lower())
                items.append((int(key), lb, term, d))
        if len(items) >= 8:
            pool.append({"book": b, "items": items})
    pool.sort(key=lambda x: x["book"]["slug"])
    return pool


def pick_quiz(day_index: int) -> dict:
    import random
    pool = quiz_pool()
    subj, k = pool[day_index % len(pool)], day_index // len(pool)
    if subj["book"].get("nopages"):     # книжку сховано з сайту — того дня інший предмет, терміни з кінця списку (щоб не повторювались)
        seen = [x for x in pool if not x["book"].get("nopages")]
        subj, k = seen[k % len(seen)], -1 - k // len(seen)
    order = list(range(len(subj["items"])))
    random.Random(subj["book"]["slug"]).shuffle(order)          # фіксований порядок для предмета
    n, lb, term, d = subj["items"][order[k % len(order)]]
    rnd = random.Random(f"{subj['book']['slug']}:{term}")
    others = [it[2] for it in subj["items"] if it[2].lower() != term.lower() and len(it[2]) <= QUIZ_OPT_MAX]
    rnd.shuffle(others)
    options = [term[:QUIZ_OPT_MAX]] + others[:3]
    rnd.shuffle(options)
    b = subj["book"]
    head = f"🧠 Питання дня · {b['subject']}, с. {lb}\n\nЯкий термін означає: «"
    question = head + shorten(d, QUIZ_Q_MAX - len(head) - 2) + "»?"
    expl = shorten(f"✅ {term} — {d}", QUIZ_EXPL_MAX)
    return {"question": question, "options": options, "correct": options.index(term[:QUIZ_OPT_MAX]),
            "explanation": expl, "url": f"{CONFIG['site_url']}#{b['slug']}.{n}", "subject": b["subject"], "label": lb}


def quiz_preview(q: dict) -> str:
    letters = "АБВГ"
    opts = "\n".join(f"  {letters[i]}) {o}{'   ✓' if i == q['correct'] else ''}" for i, o in enumerate(q["options"]))
    return f"{q['question']}\n{opts}\n  пояснення: {q['explanation']}\n  кнопка: {q['url']}"


# ---------------------------------------------------------------- головне
def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--dry-run", action="store_true", help="лише показати пост, нічого не надсилати")
    ap.add_argument("--day", type=int, help="примусово пост гайду № N (1…)")
    ap.add_argument("--next", action="store_true", help="наступний день гайду (після останнього опублікованого)")
    ap.add_argument("--updates", action="store_true", help="примусово пост про оновлення")
    ap.add_argument("--quiz", action="store_true", help="примусово «Питання дня» (вікторина)")
    ap.add_argument("--feature", action="store_true", help="лише наступний пост «Нове на сайті»")
    ap.add_argument("--date", help="показати рубрику дня на дату РРРР-ММ-ДД (разом із --dry-run)")
    ap.add_argument("--since", help="вікно комітів замість доби: 7d, 48h …")
    ap.add_argument("--chat-id", help="куди надіслати замість каналу з config.json (тест)")
    ap.add_argument("--token-file", help="файл із токеном замість TELEGRAM_BOT_TOKEN")
    a = ap.parse_args()

    if a.date and not a.dry_run:
        raise SystemExit("--date працює лише разом із --dry-run.")

    now = dt.datetime.now(dt.timezone.utc)
    end = last_post_boundary(now)
    start = end - (parse_span(a.since) if a.since else dt.timedelta(days=1))
    commits = commits_between(start, end if not a.since else now)

    days_since_start = (end.date() - dt.date.fromisoformat(CONFIG["guide_start"])).days
    guide_day = days_since_start + 1
    state = load_state()
    last_day = int(state.get("guide_last_day", 0))
    if last_day and not (a.day or a.next or a.feature):
        # гайд іде за журналом: наступний день після опублікованого, але не більше одного на добу
        if last_day < len(GUIDE):
            if state.get("guide_last_date") == now.date().isoformat():
                print(f"[{now:%Y-%m-%d %H:%M} UTC] Сьогодні гайд (день {last_day}) уже вийшов — пропускаю.")
                return
            guide_day = last_day + 1
        else:
            guide_day = max(guide_day, len(GUIDE) + 1)
    if a.next:
        if last_day >= len(GUIDE):
            raise SystemExit(f"Гайд уже завершено: опубліковано всі {len(GUIDE)} днів.")
        guide_day = last_day + 1
    if a.day:
        guide_day = a.day
    if a.updates or a.quiz or a.feature:
        guide_day = 0

    # «Нове на сайті»: перший ще не опублікований пост із bot/features/
    done = set(state.get("features_done", []))
    feature = next((f for f in FEATURES if f.stem not in done), None)
    if a.feature and not feature:
        raise SystemExit("Нових постів «Нове на сайті» немає: усі з bot/features/ уже опубліковано.")

    if guide_day < 1 and not (a.updates or a.quiz or a.feature):
        print(f"[{now:%Y-%m-%d %H:%M} UTC] Гайд ще не почався — перший пост {CONFIG['guide_start']}.")
        return

    posts: list[tuple[str, object, str]] = []   # (вид, текст або вікторина, опис)
    if a.feature:
        pass   # лише «Нове на сайті» (нижче)
    elif 1 <= guide_day <= len(GUIDE):
        text = GUIDE[guide_day - 1].read_text(encoding="utf-8").strip()
        if commits:
            text += updates_footer(commits)
        posts.append(("text", text, f"гайд, день {guide_day} з {len(GUIDE)}"))
    else:
        # технічний пост «Оновлення сайту» (список комітів) — лише якщо ввімкнено в config.json або --updates;
        # для учнів пишемо короткі людські пости в bot/features/
        if commits and not a.quiz and (CONFIG.get("updates_daily", True) or a.updates):
            posts.append(("text", updates_post(commits, end.date()),
                          f"оновлення: {plural(len(commits), 'коміт', 'коміти', 'комітів')}"))
        planned = DAILY / f"{a.date or end.date().isoformat()}.html"
        if planned.exists() and not (a.quiz or a.updates):
            posts.append(("text", planned.read_text(encoding="utf-8").strip(), f"рубрика дня: {planned.stem}"))
        if (CONFIG.get("quiz_daily", True) and not a.updates) or a.quiz:
            q = pick_quiz(max(days_since_start - len(GUIDE), 0))
            posts.append(("quiz", q, f"питання дня: {q['subject']}, с. {q['label']}"))

    # один пост «Нове на сайті» на день — разом із постом дня (у дні гайду, оновлень чи вікторини),
    # але не тоді, коли примусово просять щось інше (--day, --next, --updates, --quiz)
    if feature and (a.feature or (CONFIG.get("features_daily", True)
                                  and not (a.day or a.next or a.updates or a.quiz))):
        posts.append(("text", feature.read_text(encoding="utf-8").strip(), f"нове на сайті: {feature.stem}"))

    # GitHub часто запізнюється або пропускає запуск, тож workflow пробує багато разів на день:
    # що вже вийшло за цю добу (journal daily_done у state.json) — вдруге не публікуємо, вночі не турбуємо
    auto = not (a.day or a.next or a.updates or a.quiz or a.feature or a.since or a.chat_id or a.date)
    day = end.date().isoformat()
    kind_of = lambda desc: desc.split(":")[0]
    out = state.get("daily_done", {})
    out = out.get("kinds", []) if out.get("date") == day else []
    if auto:
        if not a.dry_run and not 7 <= now.hour < 19:
            print(f"[{now:%Y-%m-%d %H:%M} UTC] Зараз ніч або ранок — не публікую.")
            return
        posts = [p for p in posts if kind_of(p[2]) not in out]

    if not posts:
        print(f"[{now:%Y-%m-%d %H:%M} UTC] Сьогодні публікувати нічого.")
        return
    for kind, body, desc in posts:
        if kind == "text":
            if len(body) > 4096:
                raise SystemExit(f"Пост задовгий для Telegram: {len(body)} символів (максимум 4096).")
            print(f"=== {desc} · {len(body)} символів · коміти з {start:%Y-%m-%d %H:%M} до {end:%Y-%m-%d %H:%M} UTC ===")
            print(body)
        else:
            print(f"=== {desc} ===")
            print(quiz_preview(body))
    if a.dry_run:
        print("=== dry-run: нічого не надіслано ===")
        return

    token = read_token(a.token_file)
    target = a.chat_id or CONFIG["channel"]
    group = CONFIG.get("group_chat_id")
    for kind, body, desc in posts:
        if kind == "text":
            msg = tg(token, "sendMessage", {
                "chat_id": target, "text": body, "parse_mode": "HTML",
                "link_preview_options": {"is_disabled": True}, "reply_markup": buttons(),
            })
        else:
            poll = {
                "question": body["question"],
                "options": [{"text": o} for o in body["options"]],
                "type": "quiz", "correct_option_id": body["correct"], "is_anonymous": True,
                "explanation": body["explanation"],
                "reply_markup": {"inline_keyboard": [[{"text": "📖 Відкрити сторінку", "url": body["url"]}]]},
            }
            msg = tg(token, "sendPoll", {"chat_id": target, **poll})
        print(f"Опубліковано в {target}: {desc} (message_id {msg['message_id']}).")
        if auto:
            out = out + [kind_of(desc)]
            save_state({"daily_done": {"date": day, "kinds": out}})
        if desc.startswith("гайд") and not a.chat_id and guide_day > last_day:
            save_state({"guide_last_day": guide_day, "guide_last_date": now.date().isoformat()})
        if desc.startswith("нове на сайті") and not a.chat_id:
            save_state({"features_done": sorted(done | {feature.stem})})
        if group and not a.chat_id:
            # вікторину з каналу Telegram часом не дає переслати («the message can't be forwarded») —
            # тоді надсилаємо її в чат напряму; збій пересилання не валить увесь запуск (пост у каналі вже є)
            try:
                tg(token, "forwardMessage", {"chat_id": group, "from_chat_id": msg["chat"]["id"],
                                             "message_id": msg["message_id"]})
                print(f"  переслано в чат {group}.")
            except SystemExit as err:
                if kind != "text":
                    try:
                        tg(token, "sendPoll", {"chat_id": group, **poll})
                        print(f"  переслати не вдалося ({err}) — надіслано в чат {group} напряму.")
                        continue
                    except SystemExit as err2:
                        err = err2
                print(f"::warning::Не вдалося переслати в чат: {err}")
    if os.environ.get("GITHUB_OUTPUT"):   # для кроку аналітики: звіт лише після справжньої публікації
        with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as f:
            f.write("posted=true\n")


if __name__ == "__main__":
    for _s in (sys.stdout, sys.stderr):
        _s.reconfigure(encoding="utf-8")
    # на GitHub журнал видно лише після входу, а «анотації» — усім на сторінці запуску:
    # пишемо туди причину збою (без токена), щоб її було видно одразу
    def _annotate(reason: object) -> None:
        if os.environ.get("GITHUB_ACTIONS") != "true":
            return
        text = str(reason)
        tok = os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()
        if tok:
            text = text.replace(tok, "***")
        text = text.replace("%", "%25").replace(chr(13), " ").replace(chr(10), " ")
        print(f"::error title=Школярик не опублікував пост::{text}", flush=True)

    try:
        main()
    except SystemExit as err:
        if err.code not in (None, 0):
            _annotate(err.code)
        raise
    except Exception as err:  # мережа, кривий токен у секреті тощо
        _annotate(f"{type(err).__name__}: {err}")
        raise
