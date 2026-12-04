"""Словник наголосів для нейроголосу «Слухати» (assets/stress.json).

Бере всі слова, які читає кнопка «Слухати» (заголовок, тези, «Запам'ятай», приклад з books/*/theses.json),
і для кожного знаходить наголос бібліотекою ukrainian-word-stress (на її розмітці вчили модель ukrainian_tts).
Неоднозначні слова (за́мок / замо́к): найчастіші — вибрані вручну (OVERRIDES), решту модель вгадує сама.
Результат: {слово: номер наголошеної голосної (0 — перша)}; для складних слів — список номерів.

Запуск: python tools/build_stress.py   (потрібно: pip install ukrainian-word-stress)
"""
from __future__ import annotations

import collections
import glob
import json
import re
import sys
from pathlib import Path

from ukrainian_word_stress import Stressifier, OnAmbiguity, Disambiguation, find_accent_positions

ROOT = Path(__file__).resolve().parent.parent
VOWELS = set("аеєиіїоуюяАЕЄИІЇОУЮЯ")
WORD = re.compile(r"[А-Яа-яІіЇїЄєҐґ']+")


def spoken_texts():
    for f in sorted(glob.glob(str(ROOT / "books" / "*" / "theses.json"))):
        pages = json.load(open(f, encoding="utf-8")).get("pages", {})
        for t in (pages.values() if isinstance(pages, dict) else pages):
            if not isinstance(t, dict):
                continue
            parts = [t.get("title") or ""] + list(t.get("points") or [])
            parts += [f"{x.get('term', '')} — {x.get('def', '')}" for x in t.get("terms") or []]
            parts.append(t.get("example") or "")
            yield [p for p in parts if p]


def vowel_index(word: str, pos: int) -> int:
    """accent position (insert index after the vowel) → number of the stressed vowel"""
    return sum(1 for ch in word[:pos] if ch in VOWELS) - 1


# найчастіші неоднозначні слова наших тез (за́мок / замо́к) — наголос, який трапляється в підручниках найчастіше;
# вибрано вручну, бо розбір речень (Stanza, ~500 МБ моделей) для цього завеликий
OVERRIDES = """рече́ння слова́ речови́ни тому́ при́клад робо́та коли́ бу́ти гро́ші води́ рече́нь сто́рони землі́ яка́ робо́ти яку́ пона́д кути́ ті́ла при́клади озна́ки пе́ред одного́ чи́сла пра́ва усі́ основні́ си́ли війни́ пра́вила причи́ни поді́ї використа́ння рі́зні була́ ко́ла змі́ни робо́ту су́ма це́ркви зв'язо́к пі́дсумки відпові́сти о́браз джере́ла па́рах доби́ то́чки тво́ри о́брази ві́йська о́рганів з'є́днання порівня́ння мі́ста па́рі зна́ки осві́ти поми́лки ри́си са́ме мі́сця на́зви му́зика се́рця рі́чки прикладні́ пісні́ ду́мки приро́ди викона́ння поді́л прослу́хати кута́ основна́ пра́вило ві́дстань я́ва на́зву ме́тоди сторі́нки додатко́ві богда́н рече́нні мала́ ди́хання держа́в су́му ріди́ни па́м'ятка ро́лі дохо́ди за́мість зв'язку́ програ́ми го́ри о́ргани поді́й кни́жки ві́рші по́слуги за́ходи підлі́тків тире́ ме́тод кі́стки кри́му ста́ли розділо́ві мо́ря ме́жі о́дяг ча́стки по́ля рече́ннях су́ми того́ скла́ду ни́тки впли́ву тепло́ наро́ду зо́ни пра́вил складні́ пі́дмет висо́ти основни́х дієсло́ва му́зики о́зера то́чка ро́змір об'є́днання бо́ку стає́ батькі́в самі́ тепла́ пе́тлі усе́ набі́р зв'язки́ о́рган дро́би воло́кна похо́ди ві́домості""".split()


def main() -> None:
    words = collections.Counter()
    for parts in spoken_texts():
        for p in parts:
            words.update(w.lower().strip("'") for w in WORD.findall(p.replace("’", "'").replace("ʼ", "'")))
    print(f"різних слів у тезах: {len(words)}")

    st = Stressifier(on_ambiguity=OnAmbiguity.All, disambiguation=Disambiguation.Dictionary)
    out, ambiguous, missing = {}, 0, 0
    for w in words:
        if not any(ch in VOWELS for ch in w):
            continue
        acc = find_accent_positions(st.dict, {"text": w}, OnAmbiguity.All)
        if not acc:
            missing += 1
            continue
        if len(acc) > 1 and not find_accent_positions(st.dict, {"text": w}, OnAmbiguity.Skip):
            ambiguous += 1   # кілька варіантів — без контексту не вгадати; лишаємо моделі (або OVERRIDES нижче)
            continue
        out[w] = sorted({vowel_index(w, a) for a in acc})
    for sw in OVERRIDES:
        plain = sw.replace("́", "")
        out[plain] = [vowel_index(plain, sw.index("́"))]
    print(f"з наголосом: {len(out)}, немає в словнику: {missing}, неоднозначних без вибору: {ambiguous - len(OVERRIDES)}")

    compact = {w: (v[0] if len(v) == 1 else v) for w, v in sorted(out.items())}
    dst = ROOT / "assets" / "stress.json"
    dst.write_text(json.dumps(compact, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"записано {dst.name}: {dst.stat().st_size / 1e6:.2f} МБ, {len(compact)} слів")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
