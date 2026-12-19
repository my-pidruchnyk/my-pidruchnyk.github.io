# Будує assets/xmas.css — новорічні прикраси у стилі кожної теми (замети, гірлянди, шапки).
# Запуск: python tools/build_xmas.py
from pathlib import Path


def url(svg): return 'url("data:image/svg+xml,' + svg.replace('%', '%25').replace('#', '%23').replace('"', "'") + '")'
def svg(w, h, body, extra=''): return f"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 {w} {h}' width='{w}' height='{h}' {extra}>{body}</svg>"


# ---------- замети (плитка 120×24, край картки — на y≈14) ----------
TOP = 'M0 8C9 3 20 2.5 30 6C40 2 51 1 62 5C73 1.5 86 2 96 6C105 3.5 114 4 120 8'
BOT = 'L95 15C93 15 92.5 16 92.5 18C92.5 21.5 91.5 22.5 90 22.5C88.5 22.5 87.5 21.5 87.5 18C87.5 16 87 15 85 15L57 15C55.5 15 55 16 55 17C55 19 54.2 19.6 53.2 19.6C52.2 19.6 51.4 19 51.4 17C51.4 16 51 15 49.5 15L24 15C22.5 15 22 16 22 18C22 20.4 21 21.2 19.8 21.2C18.6 21.2 17.6 20.4 17.6 18C17.6 16 17.2 15 15.5 15L0 15'


def drift(c0, c1, line=None, lw=1.4, extra=''):
    b = (f"<defs><linearGradient id='g' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='{c0}'/><stop offset='1' stop-color='{c1}'/></linearGradient></defs>"
         f"<path fill='url(#g)' d='{TOP}L120 15{BOT}Z'/>")
    if line: b += f"<path d='{TOP}M120 15{BOT}' fill='none' stroke='{line}' stroke-width='{lw}' stroke-linejoin='round'/>"
    return svg(120, 24, b + extra)


def pixcap():   # східчастий сніг із «пікселів» 4×4
    top = [2, 1, 1, 0, 0, 1, 1, 2, 2, 1, 0, 0, 0, 1, 2] * 2
    bot = [3, 3, 5, 3, 3, 3, 4, 3, 3, 3, 3, 5, 4, 3, 3] * 2
    r = ''.join(f"<rect x='{i*4}' y='{a*4}' width='4' height='{(z-a+1)*4}' fill='#0f380f'/>" for i, (a, z) in enumerate(zip(top, bot)))
    r += ''.join(f"<rect x='{i*4}' y='{a*4+4}' width='4' height='{(z-a-1)*4}' fill='#eefcc0'/>" for i, (a, z) in enumerate(zip(top, bot)) if z - a > 1)
    return svg(120, 24, r, "shape-rendering='crispEdges'")


def bauhauscap():   # півкола, трикутники, прямокутники
    k = "fill='#fff' stroke='#111' stroke-width='2'"
    return svg(120, 24, "<path d='M0 14H120V3H0Z' fill='#fff'/><path d='M0 3H120' stroke='#111' stroke-width='2'/>"
        f"<path d='M0 13A15 9 0 0 0 30 13' {k}/><path d='M30 13L40 22L50 13' {k}/><path d='M50 13V19H70V13' {k}/><path d='M70 13A15 9 0 0 0 100 13' {k}/><path d='M100 13L110 22L120 13' {k}/>")


# ---------- гірлянди (плитка 120×26) ----------
WIRE = 'M0 4Q15 14 30 6T60 6T90 6T120 4'
def wire(c, w=1.4): return f"<path d='{WIRE}' fill='none' stroke='{c}' stroke-width='{w}'/>"
def bulbs(cols, cap, gloss=.6):
    return ''.join(f"<rect x='{x-1.8}' y='7' width='3.6' height='3.4' fill='{cap}'/><ellipse cx='{x}' cy='14.6' rx='3.8' ry='5.2' fill='{c}'/><ellipse cx='{x-1.2}' cy='13' rx='1.1' ry='1.8' fill='#fff' opacity='{gloss}'/>" for x, c in zip((15, 45, 75, 105), cols))


def kalyna(x, y):   # гроно калини з листям
    return (f"<path d='M{x} {y}C{x-12} {y-4} {x-16} {y+3} {x-18} {y+7}C{x-10} {y+9} {x-4} {y+6} {x} {y}Z' fill='#1f6b3a'/>"
            f"<path d='M{x} {y}C{x+12} {y-4} {x+16} {y+3} {x+18} {y+7}C{x+10} {y+9} {x+4} {y+6} {x} {y}Z' fill='#2c8a4d'/>"
            + ''.join(f"<circle cx='{x+a}' cy='{y+b}' r='3.4' fill='#b3261e'/><circle cx='{x+a-1}' cy='{y+b-1}' r='1' fill='#ffc9b8'/>"
                      for a, b in ((-5, 6), (5, 6), (0, 5), (-2.6, 11), (2.8, 11), (0, 15.5))))


G = {}
G['base'] = svg(120, 26, wire('#3d4a3f') + bulbs(['#ff4d5e', '#ffd54a', '#4fe08a', '#5bb8ff'], '#5b5b66'))
G['pixel'] = svg(120, 26, ''.join(f"<rect x='{i*4}' y='{(0, 4, 4, 4, 4)[i % 5]}' width='4' height='4' fill='#0f380f'/>" for i in range(30))
    + ''.join(f"<rect x='{x}' y='8' width='12' height='16' fill='#0f380f'/><rect x='{x+2}' y='12' width='8' height='10' fill='{c}'/><rect x='{x+2}' y='12' width='4' height='4' fill='#f6ffd8'/>"
              for x, c in ((10, '#eefcc0'), (40, '#4d8a3a'), (70, '#eefcc0'), (100, '#4d8a3a'))), "shape-rendering='crispEdges'")
k = "stroke='#111' stroke-width='1.6'"
G['bauhaus'] = svg(120, 26, f"<path d='M0 3H120' {k}/><circle cx='15' cy='12.5' r='8' fill='#d62828' {k}/><path d='M36 4H54L45 21Z' fill='#f4b400' {k}/><rect x='67.5' y='5' width='15' height='15' fill='#003f88' {k}/><path d='M96 4A9 14 0 0 0 114 4Z' fill='#fff' {k}/>")
G['scrapbook'] = svg(120, 26, "<path d='M0 4Q30 9 60 4T120 4' fill='none' stroke='#fffdf6' stroke-width='1.8'/>"
    + ''.join(f"<path d='M{x} {y}L{x+20} {y+d}L{x+10} 22Z' fill='#3b2f2a' opacity='.25' transform='translate(1 1.8)'/><path d='M{x} {y}L{x+20} {y+d}L{x+10} 22Z' fill='{c}' stroke='#fffdf6' stroke-width='1.6'/>"
              for x, y, d, c in ((5, 5, 1.5, '#d1495b'), (35, 6, -1, '#3a9d5d'), (65, 3.5, -1.5, '#ffd23f'), (95, 2.5, 1, '#2e86ab'))))
G['petrykivka'] = svg(120, 26, "<path d='M0 4Q30 10 60 4T120 4' fill='none' stroke='#1f6b3a' stroke-width='1.8'/>" + kalyna(30, 6) + kalyna(90, 3))
G['aero'] = svg(120, 26, wire('#0a77bd') + ''.join(
    f"<defs><radialGradient id='a{i}' cx='.5' cy='.85' r='.8'><stop offset='0' stop-color='{l}'/><stop offset='1' stop-color='{c}'/></radialGradient></defs><rect x='{x-2}' y='6' width='4' height='3' fill='#e8f4fb' stroke='#0a77bd' stroke-width='.6'/><circle cx='{x}' cy='15.5' r='7' fill='url(#a{i})' stroke='#fff' stroke-width='.8'/><ellipse cx='{x}' cy='12.2' rx='4.6' ry='2.8' fill='#fff' opacity='.75'/>"
    for i, (x, c, l) in enumerate(((15, '#e0301e', '#ff9c8a'), (45, '#2a9d16', '#b6f58e'), (75, '#f08c00', '#ffe08a'), (105, '#0a6fc0', '#8adcff')))))
G['newspaper'] = svg(120, 26, wire('#1a1a1a', 1.1) + ''.join(
    f"<rect x='{x-2}' y='6.5' width='4' height='3.4' fill='#1a1a1a'/><path d='M{x} 9.5C{x+7} 12 {x+5} 20 {x} 24C{x-5} 20 {x-7} 12 {x} 9.5Z' fill='{f}' stroke='#1a1a1a' stroke-width='1.1'/><path d='M{x+1} 12V21M{x+3} 13V18' stroke='#1a1a1a' stroke-width='.7'/>"
    for x, f in ((15, '#faf7f0'), (45, '#9b1c1c'), (75, '#faf7f0'), (105, '#9b1c1c'))))
ch = "stroke-linecap='round' stroke-width='1.6' fill='none'"
G['chalk'] = svg(120, 26, f"<path d='{WIRE}' stroke='#f3f3ea' {ch} stroke-dasharray='7 2.5'/>" + ''.join(
    f"<ellipse cx='{x}' cy='15' rx='4' ry='5.5' stroke='{c}' {ch}/><path d='M{x-2} 13L{x+2} 18' stroke='{c}' {ch}/>" for x, c in ((15, '#ff9ecb'), (45, '#ffe873'), (75, '#a8e6a1'), (105, '#9fd8ff'))))
G['blueprint'] = svg(120, 26, f"<path d='{WIRE}' stroke='#fff' fill='none'/>" + ''.join(
    f"<path d='M{x} 4V25M{x-7} 15H{x+7}' stroke='#fff' stroke-width='.6' stroke-dasharray='3 2' opacity='.7'/><circle cx='{x}' cy='15' r='5' fill='{f}' stroke='#fff'/>" for x, f in ((15, 'none'), (45, '#ff8a5c'), (75, 'none'), (105, '#ff8a5c'))))
G['crt'] = svg(120, 26, wire('#b98a3a') + bulbs(['#ffb000', '#ff6a00', '#ffb000', '#ffd98a'], '#5a3c0a', .4))
G['neon'] = svg(120, 26, wire('#00f0ff', 1.2) + ''.join(
    f"<circle cx='{x}' cy='15' r='5' fill='none' stroke='{c}' stroke-width='2'/><circle cx='{x}' cy='15' r='1.6' fill='{c}'/>" for x, c in ((15, '#00f0ff'), (45, '#ff2bd6'), (75, '#00f0ff'), (105, '#ffe600'))))


# ---------- шапки (40×34) ----------
CONE = 'M5 24C7 12 16 3 30 5.5l3.5 3.5C25 10 25.5 17 31 24z'
def hat(red='#d62839', hi='#f2485a', fur='#fff', shade='#dfe7f2', line=None, lw=1.4, extra=''):
    s = f"stroke='{line}' stroke-width='{lw}' stroke-linejoin='round'" if line else ''
    return svg(40, 34, f"<path d='{CONE}' fill='{red}' {s}/><path d='M9 23C11 14 18 8 26 7c-6 3-8 9-7 16z' fill='{hi}' opacity='.55'/>{extra}<rect x='2.5' y='20.5' width='31' height='9' rx='4.5' fill='{fur}' {s}/>"
               + ('' if line else f"<rect x='2.5' y='26' width='31' height='3.5' rx='1.8' fill='{shade}'/>") + f"<circle cx='33' cy='8' r='4.6' fill='{fur}' {s}/>")


def pixhat():
    rows = ['......DDDD..', '....DDRRRDD.', '...DRRRRRDWD', '..DRRRRRRDDD', '..DRRRRRRD..', '.DRRRRRRRRD.', 'DDDDDDDDDDDD', 'DWWWWWWWWWWD', 'DWWWWWWWWWWD', 'DDDDDDDDDDDD']
    col = {'D': '#0f380f', 'R': '#4d8a3a', 'W': '#eefcc0'}
    return svg(40, 34, ''.join(f"<rect x='{2+x*3}' y='{2+y*3}' width='3' height='3' fill='{col[c]}'/>" for y, r in enumerate(rows) for x, c in enumerate(r) if c != '.'), "shape-rendering='crispEdges'")


H = {
    'base': hat(), 'pixel': pixhat(),
    'bauhaus': svg(40, 34, "<g stroke='#111' stroke-width='2'><path d='M5 22L33 6L31 22Z' fill='#d62828'/><rect x='2' y='21' width='32' height='8' fill='#fff'/><circle cx='33' cy='7' r='5' fill='#f4b400'/></g>"),
    'scrapbook': hat('#d1495b', '#e98595', '#fffdf6', line='#fffdf6', lw=2.4, extra="<path d='M11 19l3-2M15 12h3M21 17l2-3' stroke='#fffdf6' stroke-width='1.6' stroke-linecap='round'/>"),
    'petrykivka': hat('#b3261e', '#d9534a', '#fffaf0', line='#c8961e', lw=1.2, extra="<path d='M12 15l2.5 2.5L12 20l-2.5-2.5zM19 10l2 2-2 2-2-2zM22 16l2 2-2 2-2-2z' fill='#f2c14e'/>"),
    'aero': svg(40, 34, f"<defs><linearGradient id='r' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#ff8f86'/><stop offset='.49' stop-color='#ec3325'/><stop offset='.5' stop-color='#c81708'/><stop offset='1' stop-color='#ff5a49'/></linearGradient><linearGradient id='w' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#fff'/><stop offset='1' stop-color='#b9dcf2'/></linearGradient></defs><path d='{CONE}' fill='url(#r)'/><rect x='2.5' y='20.5' width='31' height='9' rx='4.5' fill='url(#w)' stroke='#7fb9dc' stroke-width='.7'/><circle cx='33' cy='8' r='4.8' fill='url(#w)' stroke='#7fb9dc' stroke-width='.7'/>"),
    'newspaper': hat('#9b1c1c', '#9b1c1c', '#faf7f0', line='#1a1a1a', lw=1.3, extra="<path d='M10 21L21 8M14 21L25 8M18 21L24 13' stroke='#1a1a1a' stroke-width='.8'/>"),
    'chalk': hat('#e8788c', '#ffb3c1', '#f3f3ea', line='#f3f3ea', lw=1.2),
    'blueprint': hat('#ff8a5c', '#ffb090', '#0d4a9e', line='#fff', lw=1.3),
    'crt': hat('#ff6a00', '#ffb000', '#ffd98a', shade='#ffb000'),
    'neon': hat('#ff2bd6', '#ff8aeb', '#e8fdff', shade='#00f0ff'),
}

glint = "<path d='M8 6C14 4 20 4 25 5M45 3.5C50 2.5 55 2.6 58 3.6M76 3.6C82 2.8 88 3 92 4.5' stroke='#fff' stroke-width='1.2' stroke-linecap='round' fill='none' opacity='.9'/>"
hatch = "<path d='M84 8l-5 6M89 8l-5 6M94 8l-5 6M99 9l-4 5M22 8l-5 6M27 8l-5 6M32 8l-5 6M54 8l-4 5M59 8l-4 5' stroke='#1a1a1a' stroke-width='.7' opacity='.65'/>"
folk = "<g fill='#4a78ad'>" + ''.join(f"<circle cx='{x}' cy='10' r='1.5'/>" for x in (8, 36, 44, 68, 76, 104)) + ''.join(f"<path d='M{x} 6.5q3 3.4 0 7q-3-3.6 0-7z'/>" for x in (40, 72, 108)) + '</g>'
C = {
    'base': drift('#ffffff', '#c9dbef', extra=glint), 'pixel': pixcap(), 'bauhaus': bauhauscap(),
    'scrapbook': drift('#ffffff', '#e9f1f7', extra="<path d='M3 11.5H118' stroke='#2e86ab' stroke-width='1.1' stroke-dasharray='5 4' opacity='.75'/>"),
    'petrykivka': drift('#ffffff', '#dbe8f6', '#4a78ad', 1.3, folk),
    'aero': drift('#ffffff', '#9fd6f7', '#3d9fd8', 1.1, "<path d='M6 8C14 4 22 4 30 8C42 4 52 3 62 7C73 4 86 4 96 8C104 6 110 6 116 8V10C80 7 40 12 6 10Z' fill='#fff' opacity='.95'/>"),
    'newspaper': drift('#ffffff', '#ffffff', '#1a1a1a', 1.2, hatch),
    'chalk': drift('#f6f6ee', '#c9d2cc', extra="<path d='M4 12L12 6M16 13L26 5M36 13L46 4M60 13L70 4M78 12L86 4M100 13L110 6' stroke='#23382f' stroke-width='.8' opacity='.35'/>"),
    'blueprint': drift('#1a5cb8', '#1a5cb8', '#ffffff', 1.2, "<path d='M4 13L12 7M14 13L24 6M34 13L44 5M54 13L62 6M70 13L80 5M96 13L104 7' stroke='#fff' stroke-width='.6' opacity='.7'/>"),
    'crt': drift('#ffd98a', '#c77f00'), 'neon': drift('#f2feff', '#7fe9ff'),
}

css = ['/* 🎄 Новорічні прикраси: свій набір для кожної теми. ФАЙЛ ЗГЕНЕРОВАНО tools/build_xmas.py — правити там.\n'
       '   Підключає assets/xmas.js, лише з 10.12 по 19.01 (html.xmas). Падаючий сніг малює xmas.js. */']
def vars_(sel, n): css.append(f'{sel} {{ --xm-hat: {url(H[n])}; --xm-gar: {url(G[n])}; --xm-cap: {url(C[n])}; }}')
# плитку замету розтягує background-repeat: round — без цього SVG лишає проміжки між плитками
C = {n: s.replace("<svg ", "<svg preserveAspectRatio='none' ", 1) for n, s in C.items()}
vars_('html.xmas', 'base')
for t in ('pixel', 'bauhaus', 'scrapbook', 'petrykivka', 'aero', 'newspaper', 'chalk', 'blueprint', 'crt'): vars_(f'html.xmas[data-theme="{t}"]', t)
vars_('html.xmas:not([data-theme])', 'neon')
css.append(Path(__file__).with_name('xmas_layout.css').read_text(encoding='utf8'))
Path(__file__).parent.parent.joinpath('assets/xmas.css').write_bytes('\n'.join(css).encode('utf8'))
print('ok', sum(map(len, css)), 'байтів')
