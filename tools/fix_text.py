#!/usr/bin/env python
"""Виправляє в text.json слова, які PDF віддав у старому кодуванні («Ìèñòåöòâî» → «Мистецтво»).
   python -X utf8 tools/fix_text.py <text.json…> [--write]   без --write лише показує, що знайдено"""
import sys, re, json
EXT = re.compile('[À-ÿ]')
LET = re.compile('[À-ÿ²³ªº¿¯´¥¹]')

def dec(t):
    return LET.sub(lambda m: m[0].encode('cp1252').decode('cp1251'), t)

def fix(s):
    """Повертає (текст, скільки слів виправлено)."""
    heavy = len(re.findall('[À-ÖØ-åç-öø-ÿ]', s)) >= 30     # без æ, × і ÷
    many = len(EXT.findall(s)) >= 200
    n = 0
    def one(m):
        nonlocal n
        t = m[0]
        ext = EXT.findall(t)
        if not ext:
            if heavy and re.fullmatch(r'\W*[²³ºª¿]\W*', t) and not re.search(r'\d', t.translate({178: '', 179: ''})): pass
            else: return t
        elif set(ext) <= set('×÷') and not re.search('[À-ÖØ-öø-ÿа-яіїєґ]', t): 
            if not (many and re.fullmatch(r'\W*[×÷]\W*', t) is None and not re.search(r'\d', t)): return t
        elif set(ext) == {'æ'} and not many: return t
        elif re.search('[À-ÿ]{4}', t) and re.search('[à-ÿ]', t): pass      # слово, де старе кодування змішане зі звичайним
        elif not heavy and (len(ext) < 2 or re.search('[A-Za-zА-Яа-яІіЇїЄєҐґ]', t)): return t
        r = dec(t)
        if r != t: n += 1
        return r
    return re.sub(r'\S+', one, s), n

if __name__ == '__main__':
    for p in [a for a in sys.argv[1:] if a != '--write']:
        d = json.load(open(p, encoding='utf8')); tot = pages = 0; ex = []
        for k, v in list(d.items()):
            if not isinstance(v, str): continue
            r, n = fix(v)
            if n:
                tot += n; pages += 1; d[k] = r
                if len(ex) < 8: ex += [b for a, b in zip(v.split(), r.split()) if a != b][:3]
        left = len(EXT.findall(json.dumps(d, ensure_ascii=False)))
        if tot: print(p, '— слів', tot, 'на', pages, 'с.; лишилось', left, ex[:8])
        if tot and '--write' in sys.argv:
            json.dump(d, open(p, 'w', encoding='utf8', newline=''), ensure_ascii=False, separators=(',', ':'))
