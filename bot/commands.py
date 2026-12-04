#!/usr/bin/env python3
"""Кнопки бота «Школярик» — лише для власника (TELEGRAM_OWNER_ID).

GitHub Actions запускає цей скрипт кожні ~5 хвилин (.github/workflows/telegram-commands.yml).
Скрипт забирає нові повідомлення боту (getUpdates) і реагує ТІЛЬКИ на власника, в особистому чаті:
  /start або /menu          — показати кнопку «📤 Наступний гайд» (її бачить лише власник);
  «📤 Наступний гайд» або /next — опублікувати наступний день гайду (bot/post.py --next).
Усі інші повідомлення ігноруються.

Запуск:
  python bot/commands.py                       # токен і ID з TELEGRAM_BOT_TOKEN / TELEGRAM_OWNER_ID
  python bot/commands.py --token-file <файл> --owner <ID>
  python bot/commands.py --who --token-file <файл>   # лише показати, хто писав боту (щоб дізнатись свій ID)
"""
from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import urllib.error
import urllib.request
from pathlib import Path

BOT_DIR = Path(__file__).resolve().parent
NEXT_BTN = "📤 Наступний гайд"
KEYBOARD = {"keyboard": [[{"text": NEXT_BTN}]], "resize_keyboard": True, "is_persistent": True}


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


def say(token: str, chat: int, text: str) -> None:
    tg(token, "sendMessage", {"chat_id": chat, "text": text, "parse_mode": "HTML", "reply_markup": KEYBOARD})


def publish_next(token: str) -> str:
    """Запускає post.py --next і повертає коротку відповідь для власника."""
    env = dict(os.environ, TELEGRAM_BOT_TOKEN=token, PYTHONIOENCODING="utf-8")
    r = subprocess.run([sys.executable, str(BOT_DIR / "post.py"), "--next"],
                       capture_output=True, text=True, encoding="utf-8", env=env)
    out = (r.stdout + r.stderr).replace(token, "***")
    print(out)
    done = [ln for ln in out.splitlines() if ln.startswith("Опубліковано")]
    if r.returncode == 0 and done:
        return "✅ " + done[0]
    reason = [ln for ln in out.splitlines() if ln.strip()][-1:] or ["невідома помилка"]
    return "⚠️ Не вийшло: " + reason[0][:300]


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--token-file", help="файл із токеном замість TELEGRAM_BOT_TOKEN")
    ap.add_argument("--owner", help="Telegram ID власника замість TELEGRAM_OWNER_ID")
    ap.add_argument("--who", action="store_true", help="лише показати, хто писав боту, нічого не позначаючи")
    a = ap.parse_args()

    token = (Path(a.token_file).read_text(encoding="utf-8") if a.token_file
             else os.environ.get("TELEGRAM_BOT_TOKEN", "")).strip()
    if not token:
        raise SystemExit("Немає токена: задайте TELEGRAM_BOT_TOKEN або --token-file.")

    updates = tg(token, "getUpdates", {"timeout": 0, "allowed_updates": ["message"]})
    if a.who:
        for u in updates:
            m = u.get("message") or {}
            if m.get("chat", {}).get("type") == "private":
                f = m["from"]
                print(f"ID {f['id']} · {f.get('first_name', '')} @{f.get('username', '')} · {m.get('text', '')[:30]!r}")
        if not updates:
            print("Нових повідомлень боту немає.")
        return

    owner = (a.owner or os.environ.get("TELEGRAM_OWNER_ID", "")).strip()
    if not owner.lstrip("-").isdigit():
        raise SystemExit("Немає TELEGRAM_OWNER_ID — не знаю, кому показувати кнопку.")
    owner_id = int(owner)

    if not updates:
        print("Нових повідомлень немає.")
        return
    # одразу «підтверджуємо» прочитане, щоб наступний запуск не обробив його вдруге
    tg(token, "getUpdates", {"offset": updates[-1]["update_id"] + 1, "timeout": 0})

    published = False
    for u in updates:
        m = u.get("message") or {}
        if m.get("chat", {}).get("type") != "private" or m.get("from", {}).get("id") != owner_id:
            continue  # чужі та групові повідомлення — ігноруємо
        text = (m.get("text") or "").strip()
        cmd = text.split("@")[0].lower()
        if text == NEXT_BTN or cmd == "/next":
            if published:  # кілька натискань за раз — публікуємо лише один день
                say(token, owner_id, "ℹ️ Повторне натискання пропущено — один день гайду за раз.")
                continue
            say(token, owner_id, "⏳ Публікую наступний день гайду…")
            say(token, owner_id, publish_next(token))
            published = True
        elif cmd in ("/start", "/menu"):
            tg(token, "setMyCommands", {
                "commands": [{"command": "next", "description": "Опублікувати наступний день гайду"},
                             {"command": "menu", "description": "Показати кнопку"}],
                "scope": {"type": "chat", "chat_id": owner_id},
            })
            say(token, owner_id, f"Привіт! Кнопка «{NEXT_BTN}» внизу публікує наступний день гайду в канал.\n"
                                 "Її бачиш лише ти. Бот перевіряє натискання кожні ~5 хвилин, тож відповідь "
                                 "прийде не миттєво.")


if __name__ == "__main__":
    for _s in (sys.stdout, sys.stderr):
        _s.reconfigure(encoding="utf-8")
    try:
        main()
    except SystemExit as err:
        if err.code not in (None, 0) and os.environ.get("GITHUB_ACTIONS") == "true":
            print(f"::error title=Кнопки бота::{err.code}")
        raise
