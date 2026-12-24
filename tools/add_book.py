"""Сторінки й текст нового підручника з каталогу.

  python tools/add_book.py <id з catalog> <slug> "D:/онлайн підручники" [--halves]

--halves: файл підручника зверстано розворотами, тож кожен розворот ділимо на дві сторінки.
Пише books/<slug>/pages/NNNN.webp (ширина 1200) і books/<slug>/text.json. Конспект (theses.json) робиться окремо.
"""
import json, re, sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from fix_text import fix

ROOT = Path(__file__).resolve().parent.parent
W, Q = 1200, 62


def clean(t):
    t = t.replace('\xad', '').replace('\u00a0', ' ')
    t = re.sub(r'(?<=[а-яіїєґ])-[ \t]*\n(?=[а-яіїєґ])', '', t)     # перенос слова
    return re.sub(r'[ \t]{2,}', ' ', t).strip()


def job(a):
    import pymupdf
    from PIL import Image
    pdf, out, items = a          # items — (сторінка pdf, половина 0/1 або None, номер у нас)
    d, T = pymupdf.open(pdf), {}
    for i, half, num in items:
        p = d[i]; f = Path(out) / f'{num:04d}.webp'; c = p.rect
        if half is not None: c = pymupdf.Rect(c.x0 + c.width / 2 * half, c.y0, c.x0 + c.width / 2 * (half + 1), c.y1)
        if not f.exists():
            z = W / c.width; m = p.get_pixmap(matrix=pymupdf.Matrix(z, z), clip=c, alpha=False)
            Image.frombytes('RGB', (m.width, m.height), m.samples).save(f, 'WEBP', quality=Q, method=4)
        T[num] = fix(clean(p.get_text() if half is None else p.get_text(clip=c)))[0]     # fix — старе кодування в PDF
    return T


if __name__ == '__main__':
    halves = '--halves' in sys.argv
    bid, slug, src = [a for a in sys.argv[1:] if a != '--halves'][:3]
    import pymupdf
    pdfs = json.load(open(ROOT / '.tools/catalog-files.json', encoding='utf8'))[bid]
    jobs, n = [], 0              # книжка з кількох частин — сторінки йдуть підряд
    for p in pdfs:
        pdf = f'{src}/Підручники/{p}'; items = []
        for i, pg in enumerate(pymupdf.open(pdf)):
            for h in ((0, 1) if halves and pg.rect.width > pg.rect.height else (None,)): n += 1; items.append((i, h, n))
        jobs += [(pdf, items[j::12]) for j in range(12)]
    m = re.search(r'-(\d+)$', slug)      # інші класи — у сусідніх сховищах books-9, books-7…
    base = ROOT.parent / f'books-{m[1]}' if m else ROOT / 'books'
    out = base / slug / 'pages'; out.mkdir(parents=True, exist_ok=True)
    T = {}
    with ProcessPoolExecutor(6) as ex:
        for r in ex.map(job, [(pdf, str(out), items) for pdf, items in jobs]): T.update(r)
    json.dump({str(k): T[k] for k in sorted(T)}, open(out.parent / 'text.json', 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
    print(slug, n, 'сторінок', round(sum(f.stat().st_size for f in out.iterdir()) / 1e6, 1), 'МБ, знаків', sum(map(len, T.values())))
