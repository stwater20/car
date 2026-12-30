# Generates site/guide/*, site/sitemap.xml. Run: python3 tools/build_guides.py
import json, os, html
from build_tour import build_collections
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'site')
BASE = 'https://car.sectools.tw/'
PUBLISHED = '2026-12-08'
DATE = '2026-12-16'
COLLECTIONS = [('tour', '環島集章攻略', '四站實景與限定車色。'), ('cars', '車款圖鑑', '比較七款車的尺寸、迴轉半徑和解鎖條件。')]
HARBOR_DATE = '2026-12-29'
DUTY_DATE = '2026-12-30'
DRIVE_DATE = '2026-12-30'
COVERS = {
    'reverse-parking': ('reverse-bay', '俯視駕訓班倒車入庫的綠色車格與黃線'),
    'parallel-parking': ('parallel', '路邊停車場地和前後紅白桿'),
    's-curve': ('s-curve', '藍色跑車從黃線之間駛入 S 彎'),
    'parking-missions': ('nightmarket', '夜市巷口的路邊停車委託'),
    'parking-tips': ('garage-b3', 'B3 停車場裡的柱子與車格'),
    'driving-test-2026': ('reverse-bay', '場考模擬使用的倒車入庫練習場地'),
    'license-steps': ('parallel', '停好停滿的駕訓班路邊停車場地'),
    '': ('hint-route', '俯視停車軌跡和目標車格'),
}
MAKER = {"@type": "Organization", "name": "sectools.tw", "url": "https://sectools.tw/"}

def page(slug, title, h1, desc, lede, body, faqs, related, keywords, crumbs_name):
    modified = DUTY_DATE if slug == 'parking-missions' else HARBOR_DATE if not slug else DATE
    url = BASE + 'guide/' + (slug + '/' if slug else '')
    cover, image_alt = COVERS[slug]
    image = BASE + 'assets/' + cover + '.jpg'
    ld = [
      {"@context": "https://schema.org", "@type": "Article", "headline": h1, "description": desc, "inLanguage": "zh-Hant-TW",
       "datePublished": DATE if slug == "parking-missions" else PUBLISHED, "dateModified": modified, "author": MAKER, "publisher": MAKER, "mainEntityOfPage": url,
       "image": image, "keywords": ", ".join(keywords)},
      {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": 1, "name": "停好停滿", "item": BASE},
        {"@type": "ListItem", "position": 2, "name": "教學", "item": BASE + "guide/"}] + ([{"@type": "ListItem", "position": 3, "name": crumbs_name, "item": url}] if slug else [])},
    ]
    if not slug:
        ld[0] = {
            "@context": "https://schema.org", "@type": "CollectionPage", "name": h1,
            "url": url, "description": desc, "image": image, "inLanguage": "zh-Hant-TW",
            "mainEntity": {"@type": "ItemList", "itemListElement": [
                {"@type": "ListItem", "position": i, "name": g["crumb"], "url": url + k + "/"}
                for i, (k, g) in enumerate(GUIDES.items(), 1)
            ]},
        }
        items = ld[0]["mainEntity"]["itemListElement"]
        items.append({"@type":"ListItem", "position":len(items)+1, "name":"雨港夜班送貨攻略", "url":BASE+"harbor/"})
        for path, name, _ in COLLECTIONS:
            items.append({"@type":"ListItem", "position":len(items)+1, "name":name, "url":BASE+path+"/"})
    if faqs:
        ld.append({"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [{"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in faqs]})
    faq_html = ''.join(f'<details><summary>{html.escape(q)}</summary><p>{html.escape(a)}</p></details>' for q, a in faqs)
    rel_html = ''.join(f'<a href="../{s}/">{t}<span>{d}</span></a>' for s, t, d in related)
    crumbs = f'<a href="../../">停好停滿</a> › <a href="../">教學</a> › {crumbs_name}' if slug else '<a href="../">停好停滿</a> › 教學'
    up = '../../' if slug else '../'
    demo_script = f'<script src="{up}route.js" defer></script>' if 'class="route"' in body else ''
    return f"""<!doctype html>
<html lang="zh-Hant-TW">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>{html.escape(title)}</title>
<meta name="description" content="{html.escape(desc)}">
<link rel="canonical" href="{url}">
<meta name="author" content="sectools.tw">
<meta name="theme-color" content="#090b13">
<link rel="icon" href="{up}favicon.svg" type="image/svg+xml">
<meta property="og:type" content="{'article' if slug else 'website'}">
<meta property="og:locale" content="zh_TW">
<meta property="og:site_name" content="停好停滿 Park Formosa">
<meta property="og:title" content="{html.escape(h1)}">
<meta property="og:description" content="{html.escape(desc)}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{image}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="{image_alt}">
<meta name="robots" content="max-image-preview:large">
<meta name="twitter:title" content="{html.escape(h1)}">
<meta name="twitter:description" content="{html.escape(desc)}">
<meta name="twitter:image" content="{image}">
<meta name="twitter:image:alt" content="{image_alt}">
<meta name="twitter:card" content="summary_large_image">
<link rel="stylesheet" href="{up}park.css">
<link rel="stylesheet" href="{up}guide.css">
{demo_script}
{''.join('<script type="application/ld+json">' + json.dumps(x, ensure_ascii=False) + '</script>' for x in ld)}
</head>
<body>
<header class="top"><div class="wrap"><a class="brand" href="{up}" aria-label="停好停滿 Park Formosa 首頁"><img src="{up}favicon.svg" width="48" height="42" alt=""><span>PARK<br>FORMOSA</span></a><nav class="links" aria-label="教學導覽"><a href="{up}guide/reverse-parking/">倒車入庫</a><a href="{up}guide/parallel-parking/">路邊停車</a><a href="{up}guide/driving-test-2026/">場考扣分</a><a href="{up}play/#levels">開始遊戲</a></nav></div></header>
<main class="wrap">
<div class="crumbs">{crumbs}</div>
<h1>{h1}</h1>
<p class="lede">{lede}</p>
<p class="meta">更新於 <time datetime="{modified}">{modified}</time>・由 <a href="https://sectools.tw/tools" target="_blank" rel="noopener author">sectools.tw</a> 製作與維護</p>
{body}
{'<h2>常見問題</h2>' + faq_html if faqs else ''}
{'<h2>延伸閱讀</h2><div class="related">' + rel_html + '</div>' if related else ''}
</main>
<footer><div class="wrap"><p><a href="{up}guide/parking-missions/">車手委託攻略</a>　<a href="{up}play/">停車遊戲</a>　<a href="{up}drive/">花蓮自由駕駛</a></p><p class="maker">停好停滿（Park Formosa）由 <a href="https://sectools.tw/tools" target="_blank" rel="noopener author">sectools.tw</a> 製作與維護。</p><p>教學內容為一般駕駛技巧整理，不同車型、座椅位置和考場的參考點都不一樣，請以駕訓班教練指導和報考監理站公告為準。遊戲只能幫你熟悉步驟，不能取代實車練習。</p></div></footer>
</body>
</html>
"""

def cta(primary, label, more=()):
    s = f'<div class="cta"><a class="btn" href="../../play/#{primary}">{label} →</a>'
    for h, t in more: s += f'<a class="btn ghost" href="../../play/#{h}">{t}</a>'
    return s + '</div>'

# The path traces the rear axle. Keep the initial pose in the SVG for readers without JS.
def diagram(title, scenery, path, start, reverse=True):
    return f"""<svg viewBox="0 0 640 320" role="img" aria-labelledby="route-title" data-reverse="{int(reverse)}">
<title id="route-title">{title}</title>
<defs>
  <pattern id="curb" width="52" height="10" patternUnits="userSpaceOnUse"><rect width="52" height="10" fill="#fff"/><rect width="26" height="10" fill="#f56650"/></pattern>
  <pattern id="grass" width="40" height="40" patternUnits="userSpaceOnUse"><rect width="40" height="40" fill="#508776"/><path d="M9 12l4 5 3-8m10 19 3 4 4-7" fill="none" stroke="#67a28c" stroke-width="3"/></pattern>
  <g id="sign"><rect width="44" height="44" rx="8" fill="#1156eb" stroke="white" stroke-width="3"/><path fill="white" fill-rule="evenodd" d="M11 36V8h14c15 0 15 20 0 20h-6v8zm8-15h6c5 0 5-6 0-6h-6z"/></g>
  <g id="car">
    <rect x="-20" y="-16" width="88" height="42" rx="9" fill="#101934" opacity=".55"/>
    <rect x="-20" y="-21" width="88" height="42" rx="9" stroke="#101934" stroke-width="2.5" fill="currentColor"/>
    <path d="M-9-17H43L48-11V11L43 17H-9L-13 12V-12Z" fill="#123352"/>
    <path d="M31-14 42-11V11L31 14ZM-4-14H-8L-10-10V10L-8 14H-4Z" fill="#5686ac"/>
    <path d="M0-14H30V14H0Z" fill="currentColor"/>
    <path d="M35-10 38-5V6L35 2ZM50-12H61V-8H50ZM3-12H27V-9H3Z" fill="#fff" opacity=".6"/>
    <path d="M-20-14v9m0 10v9" stroke="#f84626" stroke-width="5"/>
    <path d="M65-14v9m0 10v9" stroke="#fff" stroke-width="5"/>
    <path d="M33-20v-5m0 45v5" stroke="#192c46" stroke-width="5" stroke-linecap="round"/>
  </g>
</defs>
<rect width="640" height="320" fill="#354564"/>
{scenery}
<path class="route" d="{path}" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-dasharray="10 12" fill="none"/>
<g class="driver" transform="translate({start})"><use href="#car" color="#3b7dff"/></g>
</svg>
<div class="demo" hidden>
  <button type="button">播放路線</button>
  <input type="range" min="0" max="1000" value="0" aria-label="拖曳查看車輛位置，往左可倒回前一步">
</div>"""

SVG_BAY = diagram('倒車入庫。先開過車庫，再沿白色虛線倒進車位。', """
<rect width="640" height="19" fill="url(#grass)"/>
<rect width="640" y="19" height="8" fill="url(#curb)"/>
<rect width="640" y="295" height="25" fill="url(#grass)"/>
<path d="M0 292H640M0 152H264V34H338V152H640" fill="none" stroke="#ffce52" stroke-width="5"/>
<path d="M112 34V152M188 34V152M414 34V152M490 34V152" stroke="#afc0d9" stroke-width="4"/>
<rect x="267" y="37" width="68" height="115" fill="#1dbb8d" opacity=".55"/>
<use href="#sign" x="549" y="67"/>
<use href="#car" color="#e9edf4" transform="translate(150 66) rotate(90)"/>
<use href="#car" color="#71acfa" transform="translate(226 66) rotate(90)"/>
<use href="#car" color="#ee705a" transform="translate(376 66) rotate(90)"/>
<path d="M288 81l13-22 13 22" fill="none" stroke="white" stroke-width="5"/>
<path d="M38 216H130m-20-19 20 19-20 19" fill="none" stroke="#899aba" stroke-width="8"/>""",
    'M476 216H406 A105 105 0 0 1 301 111V62', '476 216')

SVG_PAR = diagram('右側路邊停車。從並排的位置倒車，回正後再反方向轉入車位。', """
<rect width="640" height="41" fill="url(#grass)"/>
<path d="M0 57H640" stroke="#ffce52" stroke-width="6"/>
<rect width="640" y="262" height="58" fill="#8a9eb4"/>
<rect width="640" y="258" height="8" fill="url(#curb)"/>
<rect x="186" y="191" width="166" height="66" fill="#1dbb8d" fill-opacity=".55" stroke="#ffce52" stroke-width="5"/>
<path d="M0 191H186M352 191H640M20 191V257M518 191V257" stroke="#afc0d9" stroke-width="4"/>
<use href="#car" color="#71acfa" x="80" y="224"/>
<use href="#car" color="#e9edf4" x="411" y="224"/>
<use href="#sign" x="559" y="203"/>
<path d="M266 212l-21 13 21 13" fill="none" stroke="white" stroke-width="5"/>
<path d="M90 123H184m-20-19 20 19-20 19" fill="none" stroke="#899aba" stroke-width="8"/>""",
    'M452 130H428 A106 106 0 0 0 353 161L320 194 A106 106 0 0 1 245 225', '452 130')

SVG_S = diagram('曲線進退。沿著 S 彎前進，往回拖曳可查看倒車時的車身位置。', """
<rect width="640" height="320" fill="url(#grass)"/>
<path id="lane" d="M0 246H158C302 246 287 74 431 74H640" fill="none"/>
<use href="#lane" stroke="#ffce52" stroke-width="126"/>
<use href="#lane" stroke="#354564" stroke-width="114"/>
<path d="M520 61l21 13-21 13" fill="none" stroke="white" stroke-width="5"/>
<path d="M70 85h88m-20-18 20 18-20 18M479 236h88m-20-18 20 18-20 18" fill="none" stroke="#add9b8" stroke-width="8"/>""",
    'M51 246H158C302 246 287 74 431 74H540', '51 246', reverse=False)

TEST_TABLE = """<div class="table-wrap"><table><thead><tr><th>項目</th><th>常見扣分</th><th>扣分</th></tr></thead><tbody>
<tr><td>起駛</td><td>未繫安全帶</td><td class="pts">−32</td></tr>
<tr><td>起駛</td><td>起駛前未依規定顯示方向燈</td><td class="pts">−32</td></tr>
<tr><td>起駛／環場（2026 新制）</td><td>起步、打方向燈前未轉頭查看照後鏡與死角</td><td class="pts">−32</td></tr>
<tr><td>行人穿越道（2026 新制）</td><td>無號誌路口未減速、未停讓行人</td><td class="pts">−32</td></tr>
<tr><td>行人穿越道</td><td>停車時前懸超越停止線</td><td class="pts">−32</td></tr>
<tr><td>鐵路平交道</td><td>不停車察看、闖越、前輪超越停止線</td><td class="pts">−32</td></tr>
<tr><td>倒車入庫</td><td>車輪壓線、未停入規定範圍</td><td class="pts">−16</td></tr>
<tr><td>平行路邊停車</td><td>車輪壓線、未停入規定範圍</td><td class="pts">−16</td></tr>
<tr><td>上坡起步</td><td>車輪壓線；上坡倒退 15 公分以上（連續扣分）</td><td class="pts">−16</td></tr>
<tr><td>曲線進退</td><td>前進時車輪壓線</td><td class="pts">−32</td></tr>
<tr><td>曲線進退</td><td>普小後退壓線不扣分，但往前修正每次</td><td class="pts">−8</td></tr>
<tr><td>多數項目</td><td>中途熄火（連續扣分）或停車</td><td class="pts">−8</td></tr>
</tbody></table></div>"""

GUIDES = {}
GUIDES['reverse-parking'] = dict(
  title='倒車入庫技巧與口訣：5 步驟圖解，新手不壓線｜停好停滿',
  h1='倒車入庫技巧與口訣：5 個步驟一次停進去',
  desc='倒車入庫怎麼停才不會壓線？從停車點、方向盤打到底的時機、什麼時候回正，到場考壓線扣 16 分的規則，用圖解一次講清楚，還能直接在網頁遊戲裡免費練習。',
  lede='倒車入庫是汽車場考必考、也是日常最常用的停車方式。重點只有三個：停車點要對、方向盤要一次打到底、車身正了就回正。',
  summary='播放倒車路線，觀察車尾何時轉入車庫、車身何時回正。',
  crumb='倒車入庫技巧', kw=['倒車入庫', '倒車入庫技巧', '倒車入庫口訣', '倒車入庫 方向盤', '倒車入庫 壓線', '汽車場考'],
  body=f"""<figure>{SVG_BAY}<figcaption>示意圖，比例已簡化。實際參考點會因車型和座椅位置不同。</figcaption></figure>
<h2>倒車入庫 5 個步驟</h2>
<ol class="steps">
<li><b>先開過車庫再停。</b>車身和車庫口保持大約 50 公分到 1 公尺，往前開到車尾超過車庫一點點再停下。停得太早，倒車時車尾會切到庫角。</li>
<li><b>確認後方、打倒車檔。</b>停穩後轉頭看後方和兩側照後鏡，確定沒有人車再倒。</li>
<li><b>方向盤一次打到底，慢慢倒。</b>車子要往哪邊轉，方向盤就往哪邊打。速度越慢，越有時間看照後鏡修正。</li>
<li><b>車身快要和車庫平行時回正。</b>從照後鏡看兩側車庫線，兩邊和車身的距離差不多時，把方向盤轉回正中間。</li>
<li><b>直直退到底再停。</b>車尾快到庫底就停，不要撞到後方標線或障礙物。</li>
</ol>
<div class="callout">口訣整理：「過庫停、打到底、平行回正、直退到底」。不同駕訓班的參考點不一樣（車庫角、C 柱、照後鏡），請以教練教的為主。</div>
<h2>常見錯誤</h2>
<ul>
<li><b>太早打方向盤：</b>內側後輪會切過庫角，最常見的壓線原因。</li>
<li><b>忘了回正：</b>車身已經正了還繼續打，車尾就會甩到另一邊。</li>
<li><b>倒太快：</b>來不及看照後鏡修正。場考不計時，慢慢倒沒關係。</li>
</ul>
<h2>場考怎麼扣分</h2>
<p>依公路局小型車場考評分標準，倒車入庫<b>車輪壓線或未停入規定範圍扣 16 分</b>，中途熄火每次扣 8 分；入庫後駛出時，起駛前沒打方向燈或沒轉頭查看照後鏡、死角，各扣 32 分（2026 年 3 月 31 日起新制）。完整表格見 <a href="../driving-test-2026/">汽車駕照場考扣分標準</a>。</p>
<h2>在網頁遊戲裡練習</h2>
<p>「停好停滿」的倒車入庫關卡用真實的轉向幾何計算，太早打方向盤一樣會壓線。手機、電腦都能玩，不用下載。</p>
{cta('lv-bay', '練習倒車入庫', [('exam-bay', '場考模擬：倒車入庫'), ('lv-b3', '地下停車場倒車入位')])}""",
  faqs=[('倒車入庫什麼時候打方向盤？', '先往前開到車尾稍微超過車庫口再停，倒車時才把方向盤一次打到底。太早打，內側後輪容易切過庫角壓線。'),
        ('倒車入庫什麼時候回正？', '從兩側照後鏡看車身和左右兩條庫線的距離，差不多相等、車身和車庫平行時就回正，然後直直退到底。'),
        ('倒車入庫壓線扣幾分？', '依公路局小型車場考評分標準，倒車入庫車輪壓線或未停入規定範圍扣 16 分，中途熄火每次扣 8 分。70 分及格。'),
        ('可以在家練習倒車入庫嗎？', '可以用網頁遊戲「停好停滿」熟悉步驟和方向盤的方向感，但真正的參考點還是要在實車上跟教練確認。')],
  related=[('parallel-parking', '路邊停車技巧', '並排、45 度、擺正三步'), ('driving-test-2026', '場考扣分標準', '2026 新制一次看'), ('s-curve', 'S 型曲線進退', '前進與後退的看法'), ('parking-tips', '新手停車技巧', '斜角、迴轉、地下室')])

GUIDES['parallel-parking'] = dict(
  title='路邊停車技巧與口訣：並排、45 度、擺正三步驟圖解｜停好停滿',
  h1='路邊停車技巧與口訣：三個轉向點記住就會',
  desc='路邊停車（平行停車）怎麼停？與前車並排的距離、方向盤右打到底、約 45 度回正、再左打擺正，圖解每一步，加上場考壓線扣分規則和免費網頁練習。',
  lede='路邊停車（平行路邊停車）看起來難，其實只有三個轉向點：並排停好、右打到底倒到約 45 度、回正後左打擺正。',
  summary='從並排到倒進車格，拖曳進度條查看每一步的轉向。',
  crumb='路邊停車技巧', kw=['路邊停車', '路邊停車技巧', '路邊停車口訣', '平行停車', '平行路邊停車', '路邊停車 新手'],
  body=f"""<figure>{SVG_PAR}<figcaption>示意圖：右側路邊停車。在台灣，路邊停車格通常在行車方向的右側。</figcaption></figure>
<h2>路邊停車 4 個步驟</h2>
<ol class="steps">
<li><b>和前方車子（或標竿）並排停好。</b>車身和它平行、間隔大約 50 公分到 1 公尺，車尾和它的車尾大約對齊。</li>
<li><b>方向盤右打到底，慢慢倒車。</b>倒車前先轉頭看後方和右後方，確認沒有機車、行人。</li>
<li><b>車身斜約 45 度時回正。</b>從左側照後鏡看到後方車子的車頭，或車身和路緣大約 45 度時，把方向盤轉回正中間，直直往後倒。</li>
<li><b>車頭快進格子時左打到底擺正。</b>車頭的右前角過了前車車尾，就把方向盤左打到底，車身會慢慢擺正貼近路緣。最後往前或往後微調置中。</li>
</ol>
<div class="callout">口訣整理：「並排、右打、45 度回正、左打擺正」。參考點會因車長和座椅位置不同，空間越小，第 3 步的角度要越大。</div>
<h2>常見錯誤</h2>
<ul>
<li><b>並排距離太遠：</b>倒進去之後車身離路緣太遠，要來回修正很多次。</li>
<li><b>左打太早：</b>車頭右前角還沒過前車車尾就左打，會擦到前車或前方標竿。</li>
<li><b>輪胎撞路緣：</b>擺正時倒太快。慢慢倒，右後輪靠近路緣就停。</li>
</ul>
<h2>場考怎麼扣分</h2>
<p>平行路邊停車<b>車輪壓線或未停入規定範圍扣 16 分</b>，熄火每次扣 8 分。停好駛出時，沒打左方向燈、沒轉頭看照後鏡和死角，各扣 32 分。詳見 <a href="../driving-test-2026/">場考扣分標準</a>。</p>
<h2>在網頁遊戲裡練習</h2>
<p>遊戲裡有駕訓班的路邊停車關卡，也有空間更小、旁邊停滿機車的夜市巷口路邊停車。</p>
{cta('lv-parallel', '練習路邊停車', [('lv-night', '夜市巷口路邊停車'), ('exam-parallel', '場考模擬：路邊停車')])}""",
  faqs=[('路邊停車方向盤怎麼打？', '並排後方向盤右打到底倒車，車身斜約 45 度時回正直倒，車頭快進格子時左打到底擺正。'),
        ('路邊停車要離前車多遠開始倒？', '一般建議車身和前車平行、間隔約 50 公分到 1 公尺，車尾大約對齊前車車尾。實際距離依車型和教練教的參考點調整。'),
        ('路邊停車壓線扣幾分？', '依公路局小型車場考評分標準，平行路邊停車車輪壓線或未停入規定範圍扣 16 分，起駛前未打方向燈扣 32 分。'),
        ('路邊停車要打方向燈嗎？', '靠邊停車和駛出前都應該依規定顯示方向燈。場考駛出時沒打方向燈扣 32 分。')],
  related=[('reverse-parking', '倒車入庫技巧', '5 步驟圖解'), ('driving-test-2026', '場考扣分標準', '2026 新制'), ('parking-tips', '新手停車技巧', '斜角停車、三點迴轉'), ('license-steps', '考駕照流程與費用', '報名、預約、重考')])

GUIDES['s-curve'] = dict(
  title='S 型曲線進退技巧：前進不壓線、後退看照後鏡｜停好停滿',
  h1='曲線進退（S 型）技巧：前進貼外側，後退看後輪',
  desc='汽車場考曲線進退（S 型彎道）怎麼開？前進時車頭貼外側線、後退時看照後鏡讓後輪留在線內，加上前進壓線扣 32 分、後退修正扣 8 分的規則與免費練習。',
  lede='曲線進退要開進一條 S 型彎道再整段倒退出來。前進的關鍵是「車頭貼外側」，後退的關鍵是「看照後鏡顧後輪」。',
  summary='沿著 S 彎前進或倒退，觀察車頭和後輪走過的路線。',
  crumb='曲線進退技巧', kw=['曲線進退', 'S型', 'S 型 倒車', '曲線前進', '曲線後退', '汽車場考 S 型'],
  body=f"""<figure>{SVG_S}<figcaption>白色虛線代表後輪軸中心的路線。車頭和後輪在轉彎時會走過不同的位置。</figcaption></figure>
<h2>前進：車頭貼外側線</h2>
<ol class="steps">
<li><b>入彎前放慢，用怠速慢慢走。</b></li>
<li><b>左彎時車頭貼右側線，右彎時車頭貼左側線。</b>後輪會走在前輪內側，車頭走外側，內側後輪才不會切到內線。</li>
<li><b>換彎時方向盤慢慢回正再打另一邊。</b>彎道交接處最容易壓線。</li>
</ol>
<h2>後退：看照後鏡顧後輪</h2>
<ol class="steps">
<li><b>想讓車尾往哪邊，方向盤就往哪邊打。</b></li>
<li><b>輪流看兩側照後鏡，</b>讓後輪和兩側黃線的距離差不多。</li>
<li><b>小幅度修正、慢慢退。</b>普通小型車後退壓線不扣分，但往前修正每次扣 8 分，所以盡量一路退到底。</li>
</ol>
<h2>場考怎麼扣分</h2>
<p>曲線進退<b>前進時車輪壓線扣 32 分</b>；普通小型車<b>後退時壓線不扣分</b>，但往前修正每次扣 8 分，中途熄火或停車扣 8 分（停車最多扣 2 次）。詳見 <a href="../driving-test-2026/">場考扣分標準</a>。</p>
<h2>在網頁遊戲裡練習</h2>
{cta('lv-scurve', '練習曲線前進', [('lv-screv', '練習曲線後退'), ('exam-curve', '場考模擬：曲線進退')])}""",
  faqs=[('S 型前進要怎麼看才不會壓線？', '左彎時車頭貼右側線、右彎時車頭貼左側線。因為後輪會走在前輪內側，車頭走外側，內側後輪才不會壓到內線。'),
        ('曲線後退壓線會扣分嗎？', '依公路局評分標準，普通小型車後退時壓線不扣分，但往前修正每次扣 8 分，中途熄火或停車也扣 8 分。'),
        ('曲線前進壓線扣幾分？', '前進時車輪壓線扣 32 分，等於一次扣掉將近三分之一。')],
  related=[('reverse-parking', '倒車入庫技巧', '過庫停、打到底'), ('parallel-parking', '路邊停車技巧', '三個轉向點'), ('driving-test-2026', '場考扣分標準', '完整項目表'), ('license-steps', '考駕照流程與費用', '報名到拿照')])

GUIDES['driving-test-2026'] = dict(
  title='汽車駕照場考扣分標準與 2026 新制：停讓行人、轉頭看死角｜停好停滿',
  h1='汽車駕照場考扣分標準（2026 新制整理）',
  desc='小型車場考 100 分起扣、70 分及格。整理起駛、行人穿越道、平交道、倒車入庫、路邊停車、上坡起步、曲線進退的扣分項目，以及 2026 年 3 月 31 日起新增的停讓行人與轉頭確認死角規定。',
  lede='汽車駕照（小型車）場考滿分 100、70 分及格。一次扣 32 分的動作只要漏三次就一定不及格，所以最重要的是把「繫安全帶、轉頭看、打方向燈、停讓」練成習慣。',
  summary='查看小型車場考的常見扣分項目，練習容易漏掉的動作。',
  crumb='場考扣分標準', kw=['汽車場考', '汽車駕照 扣分', '場考扣分標準', '2026 考照新制', '停讓行人 扣32分', '考駕照'],
  body=f"""<h2>2026 年 3 月 31 日起的新制</h2>
<ul>
<li><b>無號誌路口停讓行人：</b>經過行人穿越道要減速，有行人要停讓，沒做到扣 32 分。</li>
<li><b>起步、環場與打方向燈前轉頭確認：</b>要轉頭查看照後鏡和視野死角，沒做到扣 32 分。</li>
<li>適用以考試日期為準：3 月 31 日（含）以後考試用新評分表。</li>
</ul>
<h2>常見扣分項目</h2>
{TEST_TABLE}
<div class="callout">以上整理自公路局小型車場考評分標準與 2026 新制報導，項目名稱、順序和細節各監理站可能不同，請以報考監理站公告的最新評分表為準。</div>
<h2>最容易被當的 5 件事</h2>
<ol class="steps">
<li><b>上車忘了繫安全帶。</b>一起步就扣 32 分。</li>
<li><b>起步、打方向燈前沒轉頭。</b>2026 新制，只看照後鏡不夠，要轉頭看死角。</li>
<li><b>行人穿越道沒停讓。</b>看到斑馬線就先放慢。</li>
<li><b>平交道沒有完全停下來左右看。</b>停、看、聽。</li>
<li><b>曲線前進壓線。</b>前進壓線扣 32 分，後退壓線不扣分。</li>
</ol>
<h2>用模擬考練流程</h2>
<p>「停好停滿」的考照模擬照著這份扣分標準做了 8 站：起駛、行人穿越道、號誌路口、平交道、上坡起步、路邊停車、倒車入庫、曲線進退。考完會列出每一個扣分原因，手機也能玩。</p>
{cta('exam', '開始場考模擬考', [('exam-rail', '只練平交道'), ('exam-cross', '只練停讓行人')])}""",
  faqs=[('汽車場考幾分及格？', '小型車場考滿分 100 分，70 分及格。'),
        ('2026 汽車考照新制改了什麼？', '2026 年 3 月 31 日起，小型車場考新增無號誌路口停讓行人，以及起步、環場、打方向燈前要轉頭確認死角，沒做到都是扣 32 分。'),
        ('場考哪些動作一次扣 32 分？', '例如未繫安全帶、起駛前未打方向燈、未轉頭確認死角、未停讓行人、平交道不停車察看、曲線前進壓線等。'),
        ('倒車入庫和路邊停車壓線扣幾分？', '兩者都是車輪壓線或未停入規定範圍扣 16 分。')],
  related=[('reverse-parking', '倒車入庫技巧', '5 步驟圖解'), ('parallel-parking', '路邊停車技巧', '並排、45 度、擺正'), ('s-curve', 'S 型曲線進退', '前進與後退'), ('license-steps', '考駕照流程與費用', '報名、預約、重考')])

GUIDES['license-steps'] = dict(
  title='考汽車駕照流程與費用：報名、預約、筆試、場考、路考｜停好停滿',
  h1='考汽車駕照流程懶人包：從報名到拿到駕照',
  desc='第一次考汽車駕照要怎麼準備？整理網路預約報名、駕訓班或自學、筆試、場考、路考的順序、自行報考的費用，以及 2026 年起未到考會暫停預約的規定。',
  lede='考汽車駕照大致分成：上網預約、筆試、場地駕駛考驗（場考）、道路駕駛考驗（路考）。下面是新手最常問的流程與注意事項。',
  summary='從報名、筆試到場考和路考，整理費用與預約方式。',
  crumb='考駕照流程', kw=['考汽車駕照', '考駕照流程', '汽車駕照 費用', '汽車駕照 報名', '駕訓班', '自學考駕照'],
  body=f"""<h2>考照流程</h2>
<ol class="steps">
<li><b>決定上駕訓班或自學。</b>駕訓班結業可以在駕訓班考場考；自學要先申請學習駕駛證，由有駕照的人陪同在規定時間地點練習，再到監理站考。</li>
<li><b>體檢與上網預約。</b>目前考照採網路預約，到監理服務網選考試日期與監理站。</li>
<li><b>筆試。</b>交通規則與標誌的選擇、是非題，及格才能考路考。</li>
<li><b>場地駕駛考驗（場考）。</b>起駛、行人穿越道、平交道、倒車入庫、路邊停車、上坡起步、曲線進退等，100 分起扣、70 分及格。</li>
<li><b>道路駕駛考驗（路考）。</b>在實際道路上依指示行駛。</li>
<li><b>通過後領照。</b></li>
</ol>
<h2>費用</h2>
<p>不透過駕訓班、直接到監理站報考汽車駕照，網路上整理的首次全項費用約 450 元、一年內重考每次約 225 元；駕訓班學費另計。費用可能調整，請以監理服務網公告為準。</p>
<h2>預約要注意</h2>
<ul>
<li>2026 年起，預約後沒取消也沒到考，會被暫停預約：第 1 次 15 天、第 2 次 30 天、第 3 次 60 天。不能去就記得線上取消。</li>
<li>熱門監理站名額常常很滿，最好提早預約。</li>
</ul>
<div class="callout">以上整理自公開報導與監理單位資訊，規定可能變動。報名條件、費用、考試項目請以交通部公路局監理服務網和報考監理站的最新公告為準。</div>
<h2>考前用模擬考熟悉流程</h2>
{cta('exam', '免費場考模擬', [('lv-bay', '練倒車入庫'), ('lv-parallel', '練路邊停車')])}""",
  faqs=[('考汽車駕照要多少錢？', '自行到監理站報考，網路整理的首次全項費用約 450 元、一年內重考每次約 225 元，駕訓班學費另計。實際以監理服務網公告為準。'),
        ('考駕照可以現場報名嗎？', '目前採網路預約，請到監理服務網預約考試日期與監理站。'),
        ('預約考試沒去會怎樣？', '2026 年起，未取消又未到考會被暫停預約，第 1 次 15 天、第 2 次 30 天、第 3 次 60 天。'),
        ('場考跟路考差在哪？', '場考是在考場內考倒車入庫、路邊停車等項目；路考是在實際道路上依指示行駛。場考 70 分及格才能接著考路考。')],
  related=[('driving-test-2026', '場考扣分標準', '2026 新制'), ('reverse-parking', '倒車入庫技巧', '5 步驟圖解'), ('parallel-parking', '路邊停車技巧', '三個轉向點'), ('s-curve', 'S 型曲線進退', '不壓線的看法')])

GUIDES['parking-tips'] = dict(
  title='新手停車技巧：斜角停車、三點迴轉、地下停車場倒車入位｜停好停滿',
  h1='新手停車技巧：生活中最常遇到的 5 種停車',
  desc='拿到駕照後最常遇到的停車情境：賣場停車格、斜角停車、加油站、三點迴轉、地下停車場柱子旁倒車入位、透天厝車庫，整理新手技巧並附免費停車遊戲練習關卡。',
  lede='考完駕照才是開始。停車場的柱子、旁邊的休旅車、巷口的機車，才是新手最常擦撞的地方。',
  summary='挑選斜角停車、加油站、三點迴轉或地下停車場練習。',
  crumb='新手停車技巧', kw=['新手停車', '停車技巧', '斜角停車', '三點迴轉', '地下停車場 停車', '停車遊戲'],
  body=f"""<h2>1. 賣場停車格（車頭朝內）</h2>
<p>車頭朝內最簡單：開到車位正前方再轉進去。太早轉，後輪會切到旁邊的車（內輪差）。</p>
{cta('lv-mall', '練習賣場停車')}
<h2>2. 斜角停車</h2>
<p>斜角車位只要轉約 60 度，比直角車位好進。車頭對準車位再轉，注意右後方。</p>
{cta('lv-angle', '練習斜角停車')}
<h2>3. 加油站</h2>
<p>進加油島前就要對正，進去之後兩側空間很小，幾乎沒有修正空間。</p>
{cta('lv-gas', '練習加油站')}
<h2>4. 三點迴轉</h2>
<ol class="steps">
<li><b>方向盤左打到底往前，</b>前輪快碰到對面路緣就停。</li>
<li><b>方向盤右打到底倒車，</b>車尾快碰到另一側就停。</li>
<li><b>再左打到底往前，</b>就轉過來了。巷子窄的話可能要來回多次。</li>
</ol>
{cta('lv-uturn', '練習三點迴轉')}
<h2>5. 地下停車場倒車入位</h2>
<p>柱子通常在車位的前角，太早打方向盤一定擦到。倒車雷達變紅就停，往前修正再退。大車（休旅車）在窄車位會更難。</p>
{cta('lv-b3', '練習地下停車場', [('lv-house', '透天厝車庫（最難）')])}
<h2>為什麼用停車遊戲練習？</h2>
<p>「停好停滿」是免費、免下載的網頁停車遊戲，用真實轉向幾何計算車子的行進路線，能幫你建立「方向盤打多少、車尾會跑去哪」的感覺；卡關時可以叫出提示路線，也有練習模式擦撞不會失敗。</p>""",
  faqs=[('新手停車最常擦撞在哪？', '多半是轉進車位時太早打方向盤，後輪走在前輪內側（內輪差）切到旁邊的車或柱子。'),
        ('三點迴轉怎麼做？', '左打到底往前到快碰路緣，右打到底倒車，再左打到底往前。巷子窄可能要來回多次。'),
        ('有免費的停車遊戲可以練習嗎？', '「停好停滿」是免費網頁停車遊戲，有 12 個停車關卡和汽車場考模擬，手機、電腦都能玩。')],
  related=[('reverse-parking', '倒車入庫技巧', '5 步驟圖解'), ('parallel-parking', '路邊停車技巧', '並排、45 度、擺正'), ('driving-test-2026', '場考扣分標準', '2026 新制'), ('license-steps', '考駕照流程與費用', '報名、預約、重考')])

# Generate one useful, crawlable walk-through from the same objectives shown in the game.
with open(os.path.join(ROOT, '..', 'index.html')) as game:
    contracts = json.loads(game.read().split('id="contracts">', 1)[1].split('</script>', 1)[0])
strategies = {
    'mall': ('新手上路', '先在直道加速。看小地圖上的綠格，讓車頭對準開口再轉進去，預留最後停穩的一秒。'),
    'angle': ('斜角停車', '選小車，沿車道左側留出轉彎空間。進格前用煞車減速，別用倒車鍵代替。'),
    'bay': ('倒車入庫', '切俯視看兩邊空隙。車尾進去一半就開始回正，左右間距不均時往前拉直再倒。'),
    'parallel': ('路邊停車', '先超過前方紅白桿，倒進去後再往前拉齊。中途停車觀察可以放開踏板，不會多算一次換向。'),
    'gas': ('加油站', '起點就對著加油位。保持方向盤正中，用直線滑行進格，靠近加油機時輕踩煞車。'),
    'scurve': ('曲線前進', '把方向盤回正的時間留在兩彎交界處。快碰黃線時先煞停，再慢慢打方向盤。'),
    'uturn': ('三點迴轉', '小車比較好轉。向左前進、向右倒車，再向左前進。停穩後才換方向，避免浪費修正次數。'),
    'screv': ('曲線後退', '慢慢倒回去。看小地圖的虛線確認後輪軸走向，曲率變化時先停下來調整轉角。'),
    'night': ('夜市巷口', '先進車庫選小柚的小車。等機車通過再往前，和計程車並排後，利用車尾顯影倒入空格。'),
    'lookout': ('斷崖觀景台', '車頭朝海。俯視時比較車身和格線的夾角，接近垂直入格時提早回正。'),
    'b3': ('地下停車場', '換成阿嵐的跑車。留意入口柱子和另一側的休旅車，切俯視確認車頭也有空間擺動。'),
    'house': ('透天厝車庫', '先從巷子外側拉大轉彎半徑。進入車庫後，若左右間距差太多，往前一小段再調整。'),
}
assert contracts.keys() == strategies.keys()
missions = []
for number, (key, (job, requirement, _, _)) in enumerate(contracts.items(), 1):
    level, strategy = strategies[key]
    missions.append(f"""<li><a href="../../play/#lv-{key}"><img src="../../assets/stages/{key}.webp" alt="" width="480" height="264" loading="lazy">
<div><h3>{number:02}　{level} <span>進關 →</span></h3><b>{job} · {requirement}</b><p>{strategy}</p></div></a></li>""")
GUIDES['parking-missions'] = dict(
  title='停好停滿攻略｜12 關車手委託、三星條件與車色解鎖',
  h1='停好停滿攻略｜12 關車手委託怎麼過？',
  desc='查詢《停好停滿》12 關的委託目標、轉向和停車技巧，直接進入指定關卡練習。了解三星評分、換向次數，以及隱藏車色與車款的解鎖方式。',
  lede='停進格子算過關，車手委託是另外一個挑戰。想拿到限定車色，可以先從新手上路、斜角停車和加油站這三關開始。',
  summary='12 關實景、委託條件、三星與隱藏車色。', crumb='車手委託攻略', kw=['停好停滿', '遊戲攻略', '車手委託'],
  body=f"""<div class="callout">先關閉練習模式。委託需要在同一趟完成指定條件並停妥，全程不用提示路線或倒帶，也不能收到罰單。駕駛從車窗丟東西會被警察開單，每張加計 5 秒。小地圖、倒車顯影和切換視角都能照常使用。</div>
<h2>每關的目標與過關技巧</h2>
<p>點關卡圖就能直接挑戰。小地圖裡的白車是你，綠格內的箭頭是最後車頭該朝的方向，虛線則依現在的轉角推算後輪軸會走的路線。</p>
<ol class="missions">{''.join(missions)}</ol>
<h2>三星怎麼拿？</h2>
<ol class="steps"><li>整台車停進綠框並對準方向，放開踏板停穩一秒，拿到第一顆星。</li>
<li>在關卡的目標時間內完成，再多一顆星。畫面右上方大字是剩餘時間。</li>
<li>同時達到目標時間、左右偏移不超過 15 公分、角度誤差不超過 1.5°，就能拿到三星。用了提示或倒帶最多兩星，練習模式最多一星。</li></ol>
<h2>解鎖車款與限定車色</h2>
<p>每一關只採計最高星數。收集 10 顆星解鎖休旅車，20 顆解鎖發財車。委託按完成的關卡數計算，重複過同一關不會累加。</p>
<ul><li>3 份委託解鎖薄荷汽水。</li><li>8 份委託解鎖暮光紫。</li><li>12 份委託全完成就能使用海岸金。</li></ul>
<p>另外三台車來自<a href="../../tour/">環島集章</a>。台東站過關解鎖海風旅行車、台北站解鎖小黃計程車、台南站解鎖復古胖卡。四站都完成再送山櫻粉。挑戰前可以先到<a href="../../cars/">車款圖鑑比較車長與迴轉半徑</a>。</p>
<p>想先試開發財車？<a href="../../harbor/">雨港夜班的三趟碼頭送貨任務</a>提供專用的 PF-07。夜班另外記錄星星和成績，不影響這 12 關的解鎖進度。</p>
{cta('garage', '進車庫換色', [('levels','查看關卡進度')])}""",
  faqs=[('換向次數怎麼算？','車子從前進變倒車，或從倒車變前進，各算一次。停住、轉方向盤或繼續往原方向開，都不會增加次數。'),
        ('完成委託一定要拿三星嗎？','不用。委託與星星分開記錄。即使超過三星的目標時間，只要還在關卡時限內，也符合委託條件，就能完成。')],
  related=[('parking-tips','新手停車技巧','常見的停車情境'), ('parallel-parking','路邊停車','動態圖解'), ('reverse-parking','倒車入庫','動態圖解'), ('s-curve','S 彎','曲線進退')])

for slug, g in GUIDES.items():
    os.makedirs(f'{ROOT}/guide/{slug}', exist_ok=True)
    with open(f'{ROOT}/guide/{slug}/index.html', 'w') as f:
        f.write(page(slug, g['title'], g['h1'], g['desc'], g['lede'], g['body'], g['faqs'], g['related'], g['kw'], g['crumb']))

# guide hub
cards = ''.join(f'<a href="./{s}/">{g["crumb"]}<span>{g["summary"]}</span></a>' for s, g in GUIDES.items())
cards += '<a href="../harbor/">雨港夜班送貨攻略<span>開發財車取貨、避讓堆高機和倒車交貨。</span></a>'
cards += ''.join(f'<a href="../{path}/">{name}<span>{summary}</span></a>' for path, name, summary in COLLECTIONS)
hub = page('', '停車技巧與考駕照教學：倒車入庫、路邊停車、場考扣分｜停好停滿', '停車技巧與考駕照教學',
  '新手停車與汽車駕照考試教學整理：倒車入庫技巧、路邊停車口訣、S 型曲線進退、2026 場考扣分新制、考駕照流程費用，每篇都能直接在免費網頁遊戲裡練習。',
  '看倒車入庫、路邊停車和 S 彎的動態圖解，也能比較七款車，查閱 12 關委託、雨港夜班和環島集章攻略，從每一站直接進入遊戲。',
  f'<div class="related">{cards}</div><div class="cta"><a class="btn" href="../play/#levels">開始玩停好停滿 →</a><a class="btn ghost" href="../play/#exam">場考模擬考</a></div>',
  [], [], ['停車技巧', '倒車入庫', '路邊停車', '考駕照', '汽車場考'], '教學')
os.makedirs(f'{ROOT}/guide', exist_ok=True)
open(f'{ROOT}/guide/index.html', 'w').write(hub)

# sitemap
extra_images = build_collections(ROOT, BASE)
updated = set(extra_images) | {'', 'play/', 'harbor/', 'guide/', 'guide/parking-missions/'}
urls = ['', 'play/', 'drive/', 'harbor/', *extra_images, 'guide/'] + [f'guide/{s}/' for s in GUIDES]
images = {
    **extra_images,
    '': ['tour.webp', 'harbor.webp', 'tw9.webp', 'kei.webp',
         'stages/duty-bakery.webp', 'stages/duty-fish.webp', 'stages/duty-cinema.webp',
         'stages/trailer.webp', 'stages/rally.webp', 'stages/parking.webp', 'stages/explore.webp'],
    'harbor/': ['harbor.webp', 'stages/port-pier.webp', 'stages/port-crossing.webp', 'stages/port-berth.webp'],
    'guide/parking-missions/': [f'stages/{key}.webp' for key in contracts],
}
sm = ('<?xml version="1.0" encoding="UTF-8"?>\n'
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" '
      'xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n')
for u in urls:
    modified = DUTY_DATE if u in ('', 'play/', 'guide/parking-missions/') else HARBOR_DATE if u in updated else DATE
    if u == 'drive/':
        modified = DRIVE_DATE
    sm += f'  <url><loc>{BASE}{u}</loc><lastmod>{modified}</lastmod>'
    for asset in images.get(u, []):
        sm += f'\n    <image:image><image:loc>{BASE}assets/{asset}</image:loc></image:image>'
    sm += ('\n  ' if u in images else '') + '</url>\n'
sm += '</urlset>\n'
open(f'{ROOT}/sitemap.xml', 'w').write(sm)
print('ok', len(GUIDES))
