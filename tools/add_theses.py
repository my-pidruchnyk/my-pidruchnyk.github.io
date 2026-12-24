# -*- coding: utf-8 -*-
"""Збирає конспект із простих текстових файлів cNN.txt у books/<slug>/theses.json і перевіряє його.
   python -X utf8 tools/add_theses.py <slug> <тека з cNN.txt> [--check]
   Формат: @N вид|назва · «- теза» · «= термін: визначення» · «~ формула»"""
import sys, re, json, glob, hashlib, datetime, os

slug, src = sys.argv[1], sys.argv[2]
m = re.search(r'-(\d+)$', slug)
base = f'books/{slug}' if os.path.isdir(f'books/{slug}') or not m else f'../books-{m[1]}/{slug}'
raw = open(f'{base}/text.json', 'rb').read()
text = json.loads(raw)
pages, cur = {}, None
for f in sorted(glob.glob(os.path.join(src, 'c[0-9][0-9].txt'))):
    for i, ln in enumerate(open(f, encoding='utf8'), 1):
        ln = ln.strip()
        if not ln: continue
        if ln[0] == '@':
            m = re.match(r'@(\d+) (\w+)\|(.+)$', ln)
            if not m or m[1] in pages: sys.exit(f'{f}:{i}: погана або повторна сторінка: {ln}')
            cur = pages[m[1]] = {'kind': m[2], 'title': m[3], 'points': []}
        elif ln[:2] == '- ': cur['points'].append(ln[2:])
        elif ln[:2] == '= ':
            if ': ' not in ln: sys.exit(f'{f}:{i}: термін без визначення: {ln}')
            t, d = ln[2:].split(': ', 1); cur.setdefault('terms', []).append({'term': t, 'def': d})
        elif ln[:2] == '~ ': cur.setdefault('formulas', []).append(ln[2:])
        else: sys.exit(f'{f}:{i}: незрозумілий рядок: {ln}')

miss = [n for n in text if n not in pages]
extra = [n for n in pages if n not in text]
if miss or extra: sys.exit(f'немає сторінок {miss}; зайві {extra}')

norm = lambda s: re.sub(r'(?<=\d)[\s\u00a0]+(?=\d{3}\b)', '', s.replace('₂', '2').replace('³', '3').replace('²', '2'))
bad = 0
for n in sorted(pages, key=int):
    p = pages[n]
    if p['kind'] == 'text' and len(p['points']) + len(p.get('terms', [])) < 3: print(f'с. {n}: замало тез')
    near = norm(' '.join(text.get(str(int(n) + d), '') for d in (0,)))
    body = ' '.join(p['points'] + [t['term'] + ' ' + t['def'] for t in p.get('terms', [])] + p.get('formulas', []))
    lost = [x for x in re.findall(r'\d+(?:,\d+)?', norm(body)) if x not in near]
    if lost: bad += 1; print(f'с. {n}: чисел немає на сторінці: {lost}')
print(f'{len(pages)} сторінок, із розбіжностями в числах: {bad}')
if '--check' not in sys.argv:
    out = {'_meta': {'generator': 'Claude у локальній сесії (текст сторінок)', 'prompt_version': 4,
                     'generated': datetime.date.today().isoformat(), 'text_sha256': hashlib.sha256(raw).hexdigest()},
           'pages': {n: pages[n] for n in sorted(pages, key=int)}}
    json.dump(out, open(f'{base}/theses.json', 'w', encoding='utf8', newline='\n'), ensure_ascii=False, indent=1)
