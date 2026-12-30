"""Render crawlable route and vehicle guides from the playable game's data."""
from html import escape
import json
import math
from pathlib import Path

STAMP = {
    'taitung': 'M13 35c-5-6-10-11-10-18a17 17 0 0 1 34 0c0 7-5 12-10 18zM15 35q-12-23 5-34 17 11 5 34M3 17h34M17 39h6',
    'taipei': 'M8 39h24M14 38V26l-4-7h20l-4 7v12M12 27h16M14 19l-4-7h20l-4 7M15 12l-3-6h16l-3 6M20 6V0M8 38V24H3v14M30 38V29h7v9',
    'tainan': 'M3 37h34M7 36V22h26v14M1 17q19 7 38 0l-6 6H7zM5 5q15 7 30 0l-5 7H10zM12 12v7m16-7v7M16 36V26h8v10',
    'chiayi': 'M7 29V8q13-7 26 0v21zM7 19h26M20 7v12M10 29l-6 10m26-10 6 10M10 35h20M14 24h1m10 0h1M16 2h8'
}
TIPS = {
    'kei':'只比胖卡短兩公分，起步就能選。第一次練倒車，先用它抓車尾的位置。',
    'gt':'駕駛座低，俯視比較容易判斷側面餘裕。想完成跑車限定委託時記得換回來。',
    'suv':'留意右前角外拋。夜市巷口與地下停車場限制這款車，進關前可換車。',
    'truck':'車斗比後輪再伸出一截。倒車時看顯影比看後輪準，想先體驗可以跑雨港夜班。',
    'wagon':'七款車中車身最長，用車頂長板確認方向，轉彎後多往前帶一點，留空間給車尾。',
    'taxi':'車身比跑車窄，車長卻多了八公分。練習靠站時，車頭進框後再看車尾有沒有越線。',
    'van':'車身最窄、迴轉半徑最小。巷口轉彎很俐落，倒車要比開旅行車更早回正。'
}


def collection(root, base, slug, title, desc, cover, alt, names, content):
    url = f'{base}{slug}/'
    image = base + 'assets/' + cover
    items = [{'@type': 'ListItem', 'position': i, 'name': name, 'url': url + '#' + key}
             for i, (key, name) in enumerate(names.items(), 1)]
    graph = {'@context':'https://schema.org', '@graph':[
        {'@type':'CollectionPage', '@id':url, 'url':url, 'name':title, 'description':desc,
         'inLanguage':'zh-Hant-TW', 'image':image, 'isPartOf':{'@id':base+'#website'},
         'about':{'@type':'VideoGame', '@id':base+'#game', 'name':'停好停滿 Park Formosa'},
         'mainEntity':{'@type':'ItemList','numberOfItems':len(items),'itemListElement':items}},
        {'@type':'BreadcrumbList','itemListElement':[
            {'@type':'ListItem','position':1,'name':'停好停滿','item':base},
            {'@type':'ListItem','position':2,'name':title.split('｜')[0],'item':url}]}
    ]}
    folder = root / slug
    folder.mkdir(exist_ok=True)
    nav = ''.join(f'<a href="../{key}"' + (' aria-current="page"' if key.rstrip('/')==slug else '') + f'>{name}</a>'
                  for key,name in [('tour/','環島護照'),('cars/','車款圖鑑'),('play/#garage','車庫')])
    preload = '<link rel="preload" href="../assets/tour.webp" as="image" fetchpriority="high">' if slug=='tour' else ''
    (folder / 'index.html').write_text(f'''<!doctype html>
<html lang="zh-Hant-TW">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>{title}</title>
<meta name="description" content="{desc}">
<meta name="robots" content="max-image-preview:large">
<meta name="theme-color" content="#090b13">
<link rel="canonical" href="{url}">
<link rel="icon" href="../favicon.svg" type="image/svg+xml">
{preload}
<link rel="stylesheet" href="../park.css">
<link rel="stylesheet" href="../tour.css">
<meta property="og:type" content="website">
<meta property="og:locale" content="zh_TW">
<meta property="og:site_name" content="停好停滿 Park Formosa">
<meta property="og:url" content="{url}">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{desc}">
<meta property="og:image" content="{image}">
<meta property="og:image:alt" content="{alt}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{title}">
<meta name="twitter:description" content="{desc}">
<meta name="twitter:image" content="{image}">
<meta name="twitter:image:alt" content="{alt}">
<script type="application/ld+json">{json.dumps(graph,ensure_ascii=False)}</script>
<script src="../tour.js" defer></script>
</head>
<body class="{slug}">
<header class="top"><div class="wrap"><a class="brand" href="../" aria-label="回到停好停滿遊戲首頁"><img width="48" height="42" src="../favicon.svg" alt=""><span>PARK<br>FORMOSA</span></a>
<nav class="links" aria-label="選單">{nav}</nav></div></header>
<main>
{content}
</main>
<footer class="wrap"><a href="../">遊戲首頁</a><a href="../guide/parking-missions/">車手委託攻略</a><a href="../harbor/">雨港夜班</a><a href="../guide/">停車教學</a></footer>
</body>
</html>
''', encoding='utf-8')


def build_collections(root, base):
    root = Path(root)
    game = (root.parent / 'index.html').read_text(encoding='utf-8')

    def data(name):
        return json.loads(game.split(f'id="{name}-data">',1)[1].split('</script>',1)[0])

    stops = {r['id']:r for r in data('tour')}
    cars = {v['id']:v for v in data('car')}
    stamps, stations = [], []
    for i, (key, r) in enumerate(stops.items(), 1):
        city = r['place'][:2]
        v = cars[r['car']]
        prize = '解鎖' + v['name'] if v['stamp']==key else '集滿四章解鎖山櫻粉'
        stamps.append(f'''<a href="#{key}" data-stamp="{key}">
<svg aria-hidden="true" viewBox="0 0 64 64"><circle cx="32" cy="32" r="30"/><circle stroke-dasharray="2 3" cx="32" cy="32" r="26"/><path transform="translate(12 12)" d="{STAMP[key]}"/></svg>
<strong>{city}</strong><span>看攻略</span></a>''')
        stations.append(f'''<article id="{key}" data-stop="{key}">
<div class="shot"><img src="../assets/stages/tour-{key}.webp" loading="lazy" width="960" height="540" alt="{r['place']}的{v['name']}遊戲實景"><b>{i:02}</b></div>
<div class="story"><small>{r['place']}　／　<a href="../cars/#{v['id']}">{v['name']}</a></small>
<h3>{r['name']}</h3><div class="record">目標 {r['par']} 秒　限時 {r['time']} 秒<span></span></div>
<p>{escape(r['guide'])}</p><div class="bottom"><a class="go" href="../play/#tour-{key}" aria-label="挑戰{city}{r['name']}">出發</a><b>{prize}</b></div></div>
</article>''')
    collection(root,base,'tour','環島集章｜台灣四站停車遊戲與新車解鎖攻略｜停好停滿',
               '免費線上開車環島。在台東稻田開旅行車、台北信義開小黃、台南廟埕倒胖卡、嘉義等小火車。四站實景攻略與直達關卡，集章解鎖三款車和山櫻粉車色。',
               'tour-share.jpg','小晴與綁著黃色衝浪板的旅行車，背後是台東稻田和熱氣球',
               {k:r['place']+'・'+r['name'] for k,r in stops.items()}, f'''
<section class="cover">
<img src="../assets/tour.webp" width="1877" height="838" alt="小晴拿起相機，海風旅行車停在台東縱谷稻田旁" fetchpriority="high">
<div class="wrap"><div class="poster"><b>停好停滿　／　PF-09</b>
<h1>環島<em>集章</em></h1><div lang="en">FORMOSA ROAD TRIP</div></div>
<p>「相機帶了，衝浪板也綁好了。<br>走吧，第一張照片就去稻田拍！」</p>
<a class="go" id="depart" href="../play/#tour-taitung">出發環島</a><a class="more" href="#routes">查看四站 ↓</a></div></section>
<section class="wrap" id="routes">
<div class="passport"><div><small>PARK FORMOSA　 /　 PASSPORT</small><h2>環島護照</h2><p id="count">四站自由挑戰</p></div>
<nav aria-label="各站集章紀錄">{''.join(stamps)}</nav></div>
<div class="brief"><h2>四站停車攻略</h2><p>每站都會借你指定車款。任選一站出發，整台車停進綠框、對正箭頭、鬆開油門停穩一秒。過關就能蓋章，解鎖的車可帶回<a href="../play/#garage">車庫</a>跑一般停車挑戰。</p></div>
{''.join(stations)}
</section>
<section class="wrap notes"><h2>環島集章怎麼玩？</h2>
<details open><summary>一定要三星才能解鎖新車嗎？</summary><p>一星就能蓋章。台東送海風旅行車、台北送小黃計程車、台南送復古胖卡。嘉義站也有一個章，四站各過一次可在車庫選山櫻粉。重複過同一站不會多算。</p></details>
<details><summary>怎麼拿到 12 顆星？</summary><p>每站送達或停好拿一星，在目標時間內拿兩星。再把最後停車時的左右偏移控制在 15 公分內，角度誤差在 1.5° 內，就有三星。撞車可以倒帶，該趟最多兩星。四站星數與一般挑戰、雨港夜班分開計算，進度保存在這台裝置的瀏覽器。</p></details>
<details><summary>怎麼在手機與電腦操作？</summary><p>手機按住右邊踏板並轉動左側方向盤，放手後點「回正」。電腦用 W、S 前進和倒車，A、D 轉向，空白鍵煞車，C 切換視角。要練倒車，可以先看<a href="../guide/reverse-parking/">倒車入庫動態圖解</a>。四站是以台灣景色為靈感的遊戲場景。</p></details>
</section>''')
    cards = []
    for key in ['wagon','taxi','van','kei','gt','suv','truck']:
        v=cars[key]
        # Same outer turning envelope as turnRadius() in the game.
        radius=math.hypot(v['wb']/math.tan(v['maxD'])+v['hw'],v['rear']+v['hl'])
        length,width=v['hl']*2,v['hw']*2
        stamp=v.get('stamp','')
        need=v.get('need',0)
        if stamp:
            label=stops[stamp]['place'][:2]+'站過關'
            link,text='../play/#tour-'+stamp,'挑戰解鎖'
        elif need:
            label=f'一般挑戰 {need} 星'
            link,text='../play/#levels','收集星星'
        else:
            label='初始車款'
            link,text=f'../play/?driver={key}#garage','進車庫選用'
        cards.append(f'''<article id="{key}" data-need="{need}" data-reward="{stamp}" data-length="{length:.2f}" data-width="{width:.2f}" data-radius="{radius:.3f}">
<img src="../assets/cars/{key}.webp" width="640" height="400" loading="{'eager' if len(cards)<3 else 'lazy'}" alt="停好停滿 3D 車庫的{v['name']}（{v['en']}）">
<div class="copy"><small>{v['en']}</small><h2>{v['name']}</h2>
<dl><div><dt>車長</dt><dd>{length:.2f} m</dd></div><div><dt>車寬</dt><dd>{width:.2f} m</dd></div><div><dt>迴轉半徑</dt><dd>{radius:.1f} m</dd></div></dl>
<p>{TIPS[key]}</p><div class="bottom"><a class="go" href="{link}">{text}</a><b>{label}</b></div></div>
</article>''')
    collection(root,base,'cars','車款圖鑑｜7 款車長、車寬、迴轉半徑與解鎖方式｜停好停滿',
               '比較停好停滿 7 款遊戲車輛的尺寸與迴轉半徑，找出適合窄巷、倒車入庫的車。查看小黃、復古胖卡、旅行車、休旅車和發財車的解鎖條件，直接進關。',
               'cars-share.jpg','車庫中的海風旅行車、小黃計程車與復古胖卡',
               {k:cars[k]['name'] for k in ['wagon','taxi','van','kei','gt','suv','truck']}, f'''
<section class="wrap catalogue"><div class="brief"><small>PARK FORMOSA　 /　 GARAGE</small><h1>車款<em>圖鑑</em></h1>
<p>要轉進窄巷，先看車寬和迴轉半徑。停短車格就從車長挑起。這裡列的是遊戲內的尺寸，迴轉半徑以方向盤打到底時車頭外角的軌跡計算。</p></div>
<div class="sort" hidden><label for="order">比較七款車</label><select id="order"><option value="">預設順序</option><option value="length">車長由短到長</option><option value="width">車寬由窄到寬</option><option value="radius">迴轉半徑由小到大</option></select><span id="owned"></span></div>
<div class="fleet">{''.join(cards)}</div></section>
<section class="wrap notes"><h2>選車與解鎖</h2>
<details open><summary>倒車入庫先練哪台？</summary><p>小車一開始就能用，車身最短。復古胖卡的迴轉半徑更小，適合需要在巷內大幅轉向的停車位。可以先玩<a href="../play/#tour-tainan">廟埕開攤</a>試手感，再到<a href="../play/#lv-bay">倒車入庫</a>練習。</p></details>
<details><summary>一般關卡、集章和雨港的星星可以合併嗎？</summary><p>分開記錄。休旅車和發財車看<a href="../guide/parking-missions/">一般 12 關的星數</a>，其他三款新車靠<a href="../tour/#routes">環島集章</a>解鎖。想先開發財車可以直接去<a href="../harbor/">雨港夜班</a>。進度只會存放在目前的瀏覽器。</p></details>
</section>''')
    return {'tour/':['tour.webp']+[f'stages/tour-{k}.webp' for k in stops],
            'cars/':[f'cars/{k}.webp' for k in cars]}
