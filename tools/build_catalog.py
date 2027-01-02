"""Каталог підручників 1–11 для меню «Мої підручники».

  python tools/build_catalog.py "D:/онлайн підручники"

Читає назви файлів у Підручники/ та Обкладинки/ і пише:
  catalog/<клас>.json        — книжки класу за предметами (це бачить сайт)
  catalog/covers/<id>.webp   — маленькі обкладинки
  .tools/catalog-files.json  — id → які PDF належать книжці (лише для наступних кроків, на сайт не йде)
"""
import collections, hashlib, io, json, os, re, sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT, COVERS = ROOT / 'catalog', ROOT / 'catalog' / 'covers'
FRESH = 2021          # старіші видання меню ховає за кнопкою «Показати ще»
W = 220               # ширина обкладинки

# папка → назва предмета на сайті
SUBJ = {
    'Здоров’я': 'Здоров’я', "Основи здоров’я": 'Здоров’я',
    'Правознаство': 'Правознавство', 'Я дослідую світ': 'Я досліджую світ',
    'Мови нац меншин': 'Мови національних меншин', 'Українська мова. Буквар': 'Українська мова',
    'Трудове навчання': 'Технології', 'Дизайн і технології': 'Технології',
}
# книжки, які вже є на сайті повністю: slug → прізвище, предмет
READY = {
    'ukr-mova': ('Українська мова', 'Заболотний'), 'ukr-lit': ('Українська література', 'Заболотний'),
    'zar-lit': ('Зарубіжна література', 'Ніколенко'), 'english': ('Англійська мова', 'Карпюк'),
    'algebra': ('Алгебра', 'Істер'), 'geometria': ('Геометрія', 'Істер'), 'fizyka': ('Фізика', 'Бар’яхтар'),
    'khimiia': ('Хімія', 'Мідак'), 'biolohiia': ('Біологія', 'Балан'), 'heohrafiia': ('Географія', 'Запотоцький'),
    'istoriia-ukr': ('Історія України', 'Щупак'), 'vsesvitnia': ('Всесвітня історія', 'Щупак'),
    'hromadianska': ('Громадянська освіта', 'Пометун'),
    'pidpryiemnytstvo': ('Підприємництво і фінансова грамотність', 'Кузнєцова'),
    'informatyka': ('Інформатика', 'Біос'), 'tekhnolohii': ('Технології', 'Ходзицька'),
    'mystetstvo': ('Мистецтво', 'Гайдамака'), 'zdorovia': ('Здоров’я', 'Гущина'),
}
# книжки інших класів, які вже є на сайті: id каталогу → slug (див. books.json → more)
READY_ID = {
    '10-571d3d3a': 'algebra-10',
    '11-04e5d0e6': 'algebra-11',
    '10-600f7cd2': 'ekonomika-10',
    '11-a34e3789': 'ekonomika-11',
    '10-99a7304e': 'geometria-10',
    '11-7eb69c96': 'geometria-11',
    '11-a5bbde3d': 'astronomiia-11',
    '10-32ed2847': 'pravoznavstvo-10',
    '11-7e9b47cd': 'pravoznavstvo-11',
    '9-0e456614': 'pravoznavstvo-9',
    '9-9586bbac': 'pravoznavstvo-r-9',
    '9-ba4158ce': 'pravoznavstvo-f-9',
    '9-9d9bcdca': 'pravoznavstvo-v-9',
    '8-0fafd8fe': 'khimiia-l-8',
    '8-533af7a0': 'khimiia-h-8',
    '8-4bd40469': 'biolohiia-z-8',
    '8-768cc463': 'istoriia-ukr-p-8',
    '8-ed97f16d': 'istoriia-ukr-h-8',
    '8-2ccf47e0': 'ukr-mova-h-8',
    '8-e0cb2bfd': 'ukr-mova-o-8',
    '6-9cd1bf5a': 'hromadianska-6',
    '6-4c3659fc': 'etyka-b-6',
    '6-f45f7051': 'etyka-6',
    '6-f5fb052a': 'informatyka-b-6',
    '6-9598c254': 'informatyka-6',
    '7-50a1ca81': 'informatyka-b-7',
    '7-31d718e1': 'tekhnolohii-b-7',
    '8-fb5ab6f7': 'algebra-b-8',
    '8-c3bbcdd6': 'algebra-t-8',
    '8-3e1b05dc': 'geometria-b-8',
    '8-8009c245': 'ukr-lit-a-8',
    '8-6990711c': 'ukr-lit-y-8',
    '8-8f441761': 'ukr-lit-k-8',
    '8-91334fb2': 'khimiia-y-8',
    '8-5ef663ec': 'biolohiia-s-8',
    '8-40edc62d': 'istoriia-ukr-v-8',
    '8-7801a36e': 'algebra-m-8',
    '8-f6e21cce': 'geometria-m-8',
    '8-4f643255': 'ukr-mova-a-8',
    '8-5e3473f4': 'informatyka-b',
    '9-94f774f3': 'informatyka-b-9',
    '9-b441e724': 'fizyka-b-9',
    '9-4affafd1': 'tekhnolohii-b-9',
    '6-04a4c9f8': 'ukr-mova-6',
    '6-a7cf2239': 'ukr-lit-6',
    '6-cb4ada18': 'zar-lit-6',
    '6-af4e0031': 'english-6',
    '6-fb8eca6d': 'matematyka-6',
    '6-2b066395': 'pryroda-6',
    '6-b0f78f37': 'heohrafiia-6',
    '6-2cebc383': 'istoriia-6',
    '6-f7e38b72': 'tekhnolohii-6',
    '6-d3730b2b': 'mystetstvo-6',
    '6-97bf45fd': 'zdorovia-6',
    '7-431b5347': 'ukr-mova-7',
    '7-eeaeda27': 'ukr-lit-7',
    '7-ae4b038f': 'zar-lit-7',
    '7-fa50ba10': 'english-7',
    '7-f0b39c41': 'algebra-7',
    '7-76300da9': 'geometria-7',
    '7-c8608287': 'fizyka-7',
    '7-8264a4a8': 'khimiia-7',
    '7-905ce927': 'biolohiia-7',
    '7-e55f49d3': 'heohrafiia-7',
    '7-68caf1ce': 'istoriia-ukr-7',
    '7-2660872d': 'vsesvitnia-7',
    '7-7eab6f5f': 'hromadianska-7',
    '7-c7567893': 'mystetstvo-7',
    '7-0b068878': 'zdorovia-7',
    '10-347a726e': 'ukr-mova-10',
    '10-687c8b1a': 'ukr-lit-10',
    '10-a2685bc1': 'zar-lit-10',
    '10-af3af961': 'english-10',
    '10-42c52e39': 'matematyka-10',
    '10-d453087a': 'fizyka-10',
    '10-fe331456': 'khimiia-10',
    '10-3dce8433': 'biolohiia-10',
    '10-f38e924a': 'heohrafiia-10',
    '10-9202ec41': 'istoriia-ukr-10',
    '10-49c27b1f': 'vsesvitnia-10',
    '10-32c4d32a': 'hromadianska-10',
    '10-c12f641c': 'informatyka-10',
    '10-a97d9d38': 'tekhnolohii-10',
    '10-cbbc35ac': 'mystetstvo-10',
    '10-a234b410': 'zakhyst-10',
    '11-a0dc1fae': 'ukr-mova-11',
    '11-75dc9e23': 'ukr-lit-11',
    '11-937de7c2': 'zar-lit-11',
    '11-38b288ce': 'english-11',
    '11-640ddb3b': 'matematyka-11',
    '11-ae58d46f': 'fizyka-11',
    '11-ddac2b3c': 'khimiia-11',
    '11-80a5ae3c': 'biolohiia-11',
    '11-6e102a87': 'heohrafiia-11',
    '11-1f54d62a': 'istoriia-ukr-11',
    '11-9a2ec6d8': 'vsesvitnia-11',
    '11-e850ca06': 'informatyka-11',
    '11-b922fc29': 'zakhyst-11',
    '5-2e286313': 'ukr-mova-5',
    '5-633310b6': 'ukr-lit-5',
    '5-33f657d2': 'zar-lit-5',
    '5-8e597a1a': 'english-5',
    '5-dabbf8ac': 'matematyka-5',
    '5-5ec12483': 'pryroda-5',
    '5-a0b546c0': 'istoriia-5',
    '5-505816ac': 'informatyka-5',
    '5-d874dc71': 'tekhnolohii-5',
    '5-784d564c': 'mystetstvo-5',
    '5-19d0916a': 'zdorovia-5',
    '5-1e3241e2': 'etyka-5',
    '4-05a93b78': 'ukr-mova-4',
    '4-9be05793': 'chytannia-4',
    '4-2f17d86c': 'english-4',
    '4-d4a6e3e2': 'matematyka-4',
    '4-bb30dc74': 'yads-4',
    '4-3097a6e9': 'informatyka-4',
    '4-f2be8c29': 'mystetstvo-4',
    '4-c0fbea81': 'dyzain-4',
    '3-82ceb154': 'ukr-mova-3',
    '3-3ecce8bb': 'english-3',
    '3-743bd5ce': 'matematyka-3',
    '3-dedb4cc5': 'yads-3',
    '3-327e9047': 'mystetstvo-3',
    '2-69fbed03': 'ukr-mova-2',
    '2-d65e04c1': 'english-2',
    '2-9162fb88': 'matematyka-2',
    '2-a21704e7': 'yads-2',
    '2-37d25b88': 'mystetstvo-2',
    '1-5fb0312e': 'bukvar-1',
    '1-7c2e7f31': 'english-1',
    '1-d8a64652': 'matematyka-1',
    '1-664b6271': 'yads-1',
    '1-63d225f9': 'mystetstvo-1',
    '9-53417af7': 'ukr-mova-9',
    '9-70e99aa1': 'ukr-lit-9',
    '9-7adf2415': 'zar-lit-9',
    '9-7b928b97': 'english-9',
    '9-8f420c20': 'algebra-9',
    '9-b0d19ff4': 'geometria-9',
    '9-4af66afc': 'fizyka-9',
    '9-5b322e76': 'khimiia-9',
    '9-cf5e19a7': 'heohrafiia-9',
    '9-9102e597': 'istoriia-ukr-9',
    '9-15dc3fd4': 'vsesvitnia-9',
    '9-316028a2': 'hromadianska-9',
    '9-771fa933': 'pidpryiemnytstvo-9',
    '9-b4fbf81c': 'informatyka-9',
    '9-864397fb': 'tekhnolohii-9',
    '9-ae9c173d': 'mystetstvo-9',
    '9-c78508e9': 'zdorovia-9',
    '9-16f48612': 'biolohiia-9',
}
# сховані з сайту через права видавництва (у books.json вони з позначкою hidden)
HIDDEN = set()
ABC = ' ’абвгґдеєжзиіїйклмнопрстуфхцчшщьюя'
apo = lambda s: re.sub(r"[‘'`ʼ]", '’', s)
PART = re.compile(r'\s*-\s*(?:посібник,\s*)?(?:(\d)\s*частина|частина\s*(\d)).*$', re.I)


def parse(stem, folder):
    """Назва файла → (назва, автор, рік, уточнення)."""
    s = re.sub(r'\s+', ' ', apo(stem).replace('_', ' ')).strip().replace('Заруубіжна', 'Зарубіжна')
    years = [int(y) for y in re.findall(r'(?:19|20)\d\d', s)]
    title, author, note = folder, '', ''
    groups = re.findall(r'\(([^)]*)\)', s)
    for g in groups:
        if re.match(r'українська та зарубіжна', g) or re.search(r'\d+ клас|^\d+$', g): continue
        if re.match(r'(проф|станд|поглиб|\d)', g, re.I): note = note or g; continue
        if re.match(r'[А-ЯІЇЄҐA-Z]', g) and not author:
            a, *rest = re.split(r',\s*(?=\d)', g); author = a; note = note or ', '.join(rest)
    head = re.split(r'\s*\((?!українська та)|\s+\d+(?:-\d+)?\s*\(?\d*\)?\s*кла[сc]', s)[0].strip(' -')
    if re.match(r'[А-ЯІЇЄҐ]', head): title = head
    if not author:      # «… 10 клас Сорочинська 2018»
        m = re.search(r'(?:кла[сc]\)?|\(\d{4}\)|зарубіжна\))\s*([А-ЯІЇЄҐ][а-яіїєґ’-]+(?:, [А-ЯІЇЄҐ][а-яіїєґ’-]+)*)', s)
        if m: author = m.group(1)
    if re.search(r'поглибл', s, re.I): note = note or 'поглиблене вивчення'
    m = re.search(r'з навчанням (\w+)', s)
    if m: note = note or m.group(0)
    m = re.search(r'(\d+-й рік)', s)
    if m and not note: note = m.group(1)
    return title, author, max(years, default=0), note.replace('проф', 'профільний рівень') if note.lower() == 'проф' else note.lower()


def cover(job):
    from PIL import Image
    bid, src, pdf = job
    dst = COVERS / f'{bid}.webp'
    if dst.exists(): return bid, True
    try:
        if src: im = Image.open(src)
        else:
            import pymupdf
            im = Image.open(io.BytesIO(pymupdf.open(pdf)[0].get_pixmap(dpi=60).tobytes('png')))
        im = im.convert('RGB'); h = round(im.height * W / im.width)
        im.resize((W, h), Image.LANCZOS).crop((0, 0, W, min(h, 330))).save(dst, 'WEBP', quality=68, method=5)
        return bid, True
    except Exception as e:
        return f'{bid} {src or pdf}: {e}', False


def main(src):
    books, covs = Path(src) / 'Підручники', Path(src) / 'Обкладинки'
    bad = set()
    f = Path(src) / 'Неповні книжки.txt'
    if f.exists(): bad = {m.replace('\\', '/') for m in re.findall(r'\d+\.\s+(\d+ клас\\.+?\.pdf)', f.read_text('utf-8-sig'))}
    pics = {}
    for p in covs.rglob('*'):
        if p.suffix.lower() in ('.jpg', '.jpeg', '.png', '.webp', '.gif'):
            k = p.relative_to(covs).with_suffix('') if p.name.count('.') == 1 else Path(str(p.relative_to(covs))[:-len(p.suffix)])
            k = k.as_posix(); pics[k] = p; pics.setdefault(PART.sub('', k), p)
    group = collections.OrderedDict()
    for p in sorted(books.rglob('*.pdf')):
        k = p.relative_to(books).as_posix()[:-4]
        group.setdefault(PART.sub('', k), []).append(p)
    cat, files, jobs = collections.defaultdict(lambda: collections.defaultdict(list)), {}, []
    used = set()
    for key, pdfs in group.items():
        grade, folder = int(key.split()[0]), apo(key.split('/')[1])
        subj = SUBJ.get(folder, folder)
        title, author, year, note = parse(key.split('/')[-1], subj)
        bid = f'{grade}-' + hashlib.sha1(key.encode()).hexdigest()[:8]
        b = {'id': bid, 't': title, 'a': author, 'y': year}
        if len(pdfs) > 1: b['parts'] = len(pdfs)
        if note: b['n'] = note
        if year < FRESH or 'Попередні видання' in key: b['old'] = 1
        if any(p.relative_to(books).as_posix() in bad for p in pdfs): b['cut'] = 1
        if grade == 8 and year == 2025:
            for slug, (s, a) in READY.items():
                if slug not in used and s == subj and author.split(',')[0] == a and (title == s or s == 'Здоров’я'):
                    b['slug'] = slug; used.add(slug); break
        if bid in READY_ID: b['slug'] = READY_ID[bid]
        if b.get('slug') in HIDDEN: del b['slug']
        if b.get('slug') in ('informatyka', 'informatyka-9', 'fizyka-9', 'tekhnolohii-9', 'etyka-6', 'informatyka-6', 'hromadianska-6'): b['np'] = 1   # лише конспект (nopages у books.json)
        cat[grade][subj].append(b)
        files[bid] = [p.relative_to(books).as_posix() for p in pdfs]
        rel = [p.relative_to(books).as_posix()[:-4] for p in pdfs]
        pic = pics.get(key) or next((pics[r] for r in rel if r in pics), None)
        jobs.append((bid, pic, pdfs[0]))
    COVERS.mkdir(parents=True, exist_ok=True)
    with ProcessPoolExecutor(6) as ex: res = list(ex.map(cover, jobs, chunksize=20))
    fail = [r for r, ok in res if not ok]
    good = {r for r, ok in res if ok}
    for g, subs in cat.items():
        for L in subs.values():
            for b in L:
                if b['id'] not in good: b['nocover'] = 1
            L.sort(key=lambda b: ('slug' not in b, b.get('old', 0), -b['y'], b['a'], b['t']))
        json.dump({'grade': g, 'subjects': [{'s': s, 'b': subs[s]} for s in sorted(subs, key=lambda s: [ABC.find(c) for c in s.lower()])]},
                  open(OUT / f'{g}.json', 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
    json.dump(files, open(ROOT / '.tools' / 'catalog-files.json', 'w', encoding='utf8'), ensure_ascii=False, indent=0)
    A = [b for s in cat.values() for L in s.values() for b in L]
    print('книжок', len(A), '| нових', sum('old' not in b for b in A), '| без автора', sum(not b['a'] for b in A),
          '| без року', sum(not b['y'] for b in A), '| неповних', sum('cut' in b for b in A), 'зі списку', len(bad),
          '| обкладинок', len(good), 'помилки', fail[:5], '| готові', len(used), set(READY) - used)
    return cat


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf8')
    main(sys.argv[1])
