"""Сторінки й текст нового підручника з каталогу.

  python tools/add_book.py <id з catalog> <slug> "D:/онлайн підручники"

Пише books/<slug>/pages/NNNN.webp (ширина 1200) і books/<slug>/text.json. Конспект (theses.json) робиться окремо.
"""
import json, re, sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
W, Q = 1200, 62


def clean(t):
    t = t.replace('\xad', '').replace('\u00a0', ' ')
    t = re.sub(r'(?<=[а-яіїєґ])-[ \t]*\n(?=[а-яіїєґ])', '', t)     # перенос слова
    return re.sub(r'[ \t]{2,}', ' ', t).strip()


def job(a):
    import pymupdf
    from PIL import Image
    pdf, out, nums, add = a      # add — скільки сторінок було в попередніх частинах
    d, T = pymupdf.open(pdf), {}
    for i in nums:
        p = d[i]; f = Path(out) / f'{i + 1 + add:04d}.webp'
        if not f.exists():
            z = W / p.rect.width; m = p.get_pixmap(matrix=pymupdf.Matrix(z, z), alpha=False)
            Image.frombytes('RGB', (m.width, m.height), m.samples).save(f, 'WEBP', quality=Q, method=4)
        T[i + 1 + add] = clean(p.get_text())
    return T


if __name__ == '__main__':
    bid, slug, src = sys.argv[1:4]
    import pymupdf
    pdfs = json.load(open(ROOT / '.tools/catalog-files.json', encoding='utf8'))[bid]
    jobs, n = [], 0              # книжка з кількох частин — сторінки йдуть підряд
    for p in pdfs:
        pdf = f'{src}/Підручники/{p}'; k = len(pymupdf.open(pdf))
        jobs += [(pdf, list(range(j, k, 12)), n) for j in range(12)]; n += k
    m = re.search(r'-(\d+)$', slug)      # інші класи — у сусідніх сховищах books-9, books-7…
    base = ROOT.parent / f'books-{m[1]}' if m else ROOT / 'books'
    out = base / slug / 'pages'; out.mkdir(parents=True, exist_ok=True)
    T = {}
    with ProcessPoolExecutor(6) as ex:
        for r in ex.map(job, [(pdf, str(out), nums, add) for pdf, nums, add in jobs]): T.update(r)
    json.dump({str(k): T[k] for k in sorted(T)}, open(out.parent / 'text.json', 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
    print(slug, n, 'сторінок', round(sum(f.stat().st_size for f in out.iterdir()) / 1e6, 1), 'МБ, знаків', sum(map(len, T.values())))
