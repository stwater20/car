"""Build the same public files for local previews and GitHub Pages."""
from hashlib import sha256
from html import escape
import json
from pathlib import Path
import re
import shutil

ROOT = Path(__file__).resolve().parents[1]
SITE = Path('_site')
ORIGIN = 'https://car.sectools.tw/'
GAMES = {
    'play': {
        'source': 'index.html',
        'name': '停好停滿 Park Formosa',
        'title': '線上玩停好停滿｜3D 停車挑戰與汽車場考模擬',
        'description': '台灣 3D 停車遊戲，挑戰螺旋坡道、機械車塔、公車進站和聯結車倒庫，也可以布置專屬練習場。另有巷弄勤務、每日派車、環島集章、12 關停車挑戰、3 趟雨港夜班、7 款座駕與 8 項汽車場考模擬。',
        'image': 'nightmarket', 'alt': '開著藍色 TW-9 GT 在夜市巷口找停車位',
        'id': ORIGIN + '#game',
    },
    'drive': {
        'source': 'drive.html',
        'name': '花蓮公路之旅 Formosa Drive',
        'title': '花蓮自由駕駛｜Formosa Drive 開放世界開車遊戲',
        'description': '自選 GT、旅行車或競技跑車，從花蓮市區沿七星潭前往清水斷崖與太魯閣。探索南城街道，體驗單人競速、載客與山海拉力，或到車庫買車、保養與改裝。',
        'image': 'coast', 'alt': '藍色跑車行駛在花蓮海岸公路，右側是太平洋',
        'id': ORIGIN + 'drive/#game',
    },
}


def versioned_asset(asset):
    revision = sha256((ROOT / 'site' / asset).read_bytes()).hexdigest()[:12]
    return f'{asset}?v={revision}'


def game_page(slug, game):
    url = ORIGIN + slug + '/'
    image = ORIGIN + 'assets/' + game['image'] + '.jpg'
    title, description, alt = (escape(game[k]) for k in ('title', 'description', 'alt'))
    graph = {
        '@context': 'https://schema.org',
        '@graph': [
            {'@type': 'WebPage', '@id': url, 'url': url, 'name': game['title'], 'inLanguage': 'zh-Hant-TW',
             'isPartOf': {'@id': ORIGIN + '#website'}, 'mainEntity': {'@id': game['id']}},
            {'@type': 'VideoGame', '@id': game['id'], 'url': url, 'name': game['name'],
             'description': game['description'], 'image': image, 'screenshot': image,
             'author': {'@type': 'Organization', 'name': 'sectools.tw', 'url': 'https://sectools.tw/'},
             'gamePlatform': 'Web browser', 'applicationCategory': 'Game', 'inLanguage': 'zh-Hant-TW',
             'playMode': 'https://schema.org/SinglePlayer', 'isAccessibleForFree': True,
             'offers': {'@type': 'Offer', 'price': '0', 'priceCurrency': 'TWD'}},
        ],
    }
    source = (ROOT / game['source']).read_text(encoding='utf8')
    # Source pages run from the project root. Give the deployed adapters a
    # content-based URL so returning drivers don't reuse an older interface.
    def driver_url(match):
        return f'"../{versioned_asset(match.group(1))}"'

    source = re.sub(r'"site/(assets/driver-[a-z-]+\.(?:css|js))"', driver_url, source)
    head, body = source.split('</title>', 1)[1].split('</style>', 1)
    return f'''<!doctype html>
<html lang="zh-Hant-TW">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>{title}</title>
<meta name="description" content="{description}">
<meta name="author" content="sectools.tw">
<meta name="theme-color" content="#0b0c1c">
<meta name="robots" content="max-image-preview:large">
<link rel="canonical" href="{url}">
<link rel="icon" href="../favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>
<meta property="og:locale" content="zh_TW">
<meta property="og:site_name" content="停好停滿 Park Formosa">
<meta property="og:type" content="website">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{description}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{image}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="{alt}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{title}">
<meta name="twitter:description" content="{description}">
<meta name="twitter:image" content="{image}">
<meta name="twitter:image:alt" content="{alt}">
<script type="application/ld+json">{json.dumps(graph, ensure_ascii=False)}</script>
{head}</style>
</head>
<body>
<noscript>
<style>body > :not(noscript){{display:none!important}}body{{overflow:auto;padding:2rem}}a{{color:#3df49c}}</style>
<h2>{title}</h2>
<p>{description}</p>
<p>遊戲需要 JavaScript 和 WebGL。你也可以先閱讀<a href="../guide/">停車教學</a>或回到<a href="../">遊戲首頁</a>。</p>
</noscript>
{body}
</body>
</html>
'''


if __name__ == '__main__':
    shutil.copytree(ROOT / 'site', SITE, dirs_exist_ok=True)
    # Keep the mode cards and their layout in sync for returning players.
    home = SITE / 'index.html'
    html = home.read_text(encoding='utf8')
    html = html.replace('href="home.css"', 'href="' + versioned_asset('home.css') + '"')
    home.write_text(html, encoding='utf8')
    for slug, game in GAMES.items():
        folder = SITE / slug
        folder.mkdir(exist_ok=True)
        (folder / 'index.html').write_text(game_page(slug, game), encoding='utf8')
