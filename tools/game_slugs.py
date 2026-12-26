# -*- coding: utf-8 -*-
"""Друкує список розділів гри для GAME_SLUGS у server/src/index.js (той самий відбір, що й getBooks у assets/game.js).
   python -X utf8 tools/game_slugs.py          — надрукувати
   python -X utf8 tools/game_slugs.py --check  — звірити з сервером"""
import json, re, sys
b = json.load(open('books.json', encoding='utf8'))
S = [x['slug'] for x in b['subjects'] + b['more'] if x.get('pages') and not x.get('hidden') and not re.search(r'-[a-z](-\d+)?$', x['slug'])]
if '--check' in sys.argv:
    src = open('server/src/index.js', encoding='utf8').read()
    have = set(re.findall(r"'([a-z0-9-]+)'", re.search(r'GAME_SLUGS = \[(.*?)\]', src, re.S)[1]))
    print('бракує:', sorted(set(S) - have), 'зайві:', sorted(have - set(S)), 'усього', len(S))
    sys.exit(have != set(S))
print(', '.join(f"'{s}'" for s in S))
