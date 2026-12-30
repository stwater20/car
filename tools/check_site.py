"""Check public HTML, links, game deep links and sitemap before deploying."""
from html.parser import HTMLParser
import json
from pathlib import Path
import re
from urllib.parse import urljoin, urlsplit
from xml.etree import ElementTree

from build_site import ORIGIN, SITE, versioned_asset


class Page(HTMLParser):
    def __init__(self, html):
        super().__init__()
        self.ids, self.links, self.graph, self.canonicals = set(), [], [], []
        self.meta = {}
        self.title = ''
        self.headings = self.titles = 0
        self.in_head = self.in_title = self.in_graph = False
        self.feed(html)
        self.close()

    def handle_starttag(self, tag, attrs):
        assert len(attrs) == len(dict(attrs)), ('Repeated HTML attribute', tag, attrs)
        attrs = dict(attrs)
        if tag == 'head':
            self.in_head = True
        if tag == 'h1':
            self.headings += 1
        if self.in_head and tag == 'title':
            self.titles += 1
            self.in_title = True
        if tag == 'meta' and self.in_head:
            self.meta[attrs.get('property') or attrs.get('name')] = attrs.get('content', '')
        if tag == 'link' and attrs.get('rel') == 'canonical' and self.in_head:
            self.canonicals.append(attrs['href'])
        if tag == 'script' and attrs.get('type') == 'application/ld+json':
            self.in_graph = True
        if 'id' in attrs:
            assert attrs['id'] not in self.ids, ('Duplicate id', attrs['id'])
            self.ids.add(attrs['id'])
        if tag == 'img':
            assert 'alt' in attrs, attrs
        self.links.extend(attrs[key] for key in ('href', 'src') if attrs.get(key))

    def handle_data(self, data):
        if self.in_title:
            self.title += data
        if self.in_graph:
            self.graph.append(json.loads(data))

    def handle_endtag(self, tag):
        if tag == 'title':
            self.in_title = False
        elif tag == 'head':
            self.in_head = False
        elif tag == 'script':
            self.in_graph = False


def check():
    entries = ElementTree.parse(SITE / 'sitemap.xml').findall('{*}url')
    urls = [entry.findtext('{*}loc') for entry in entries]
    assert len(urls) == len(set(urls)), 'Duplicate sitemap entries'
    assert f'Sitemap: {ORIGIN}sitemap.xml' in (SITE / 'robots.txt').read_text()
    pages = {ORIGIN + path.relative_to(SITE).as_posix()[:-len('index.html')]: Page(path.read_text())
             for path in SITE.rglob('index.html')}
    assert set(pages) == set(urls), set(pages) ^ set(urls)
    assert versioned_asset('home.css') in pages[ORIGIN].links
    image_count = 0
    for entry, url in zip(entries, urls):
        images = [image.text for image in entry.findall('{*}image/{*}loc')]
        assert len(images) == len(set(images)), ('Duplicate sitemap images', url)
        for image in images:
            assert image.startswith(ORIGIN + 'assets/'), image
            assert any(urljoin(url, link) == image for link in pages[url].links), (url, image)
        image_count += len(images)
    game = (SITE / 'play/index.html').read_text()
    levels = json.loads(game.split('id="contracts">', 1)[1].split('</script>', 1)[0])
    exam = game.split('const EXAM = [', 1)[1].split('// ---------- exam flow')[0]
    stations = re.findall(r"id: '([a-z]+)'", exam)
    assert len(levels) == 12 and len(stations) == 8
    for level in levels:
        assert f"id: '{level}'" in game and (SITE / f'assets/stages/{level}.webp').is_file(), level
    actions = {'exam', 'levels', 'garage'} | {'lv-' + k for k in levels} | {'exam-' + k for k in stations}
    district = game.split('const DISTRICT = [', 1)[1].split('];', 1)[0]
    duties = re.findall(r"id:\s*'([a-z]+)',\s*name:", district)
    assert len(duties) == len(set(duties)) == 3, duties
    actions.update({'dispatch', 'daily'})
    academy = game.split('const ACADEMY=[', 1)[1].split('];', 1)[0]
    lessons = re.findall(r"id:\s*'([a-z]+)',\s*name:", academy)
    assert len(lessons) == len(set(lessons)) == 3, lessons
    assert 'play/#academy' in pages[ORIGIN].links
    actions.add('academy')
    actions.update('academy-' + slug for slug in lessons)
    drive = (SITE / 'drive/index.html').read_text()
    fares = re.findall(r"id:\s*'(taxi-[a-z]+)',\s*name:", drive)
    assert len(fares) == len(set(fares)) == 3, fares
    assert 'drive/#taxi' in pages[ORIGIN].links
    assert all("'#" + slug + "'" in drive for slug in ['taxi', *fares])
    drive_actions = pages[ORIGIN + 'drive/'].ids | {'taxi', *fares}
    trailer = game.split('const TRAILER=[', 1)[1].split('].map(', 1)[0]
    jobs = re.findall(r"id:\s*'([a-z]+)',\s*name:", trailer)
    assert len(jobs) == len(set(jobs)) == 3, jobs
    actions.add('trailer')
    actions.update('trailer-' + slug for slug in jobs)
    rally = (SITE / 'assets/driver-rally.js').read_text()
    stages = re.findall(r"id:\s*'(rally-[a-z]+)',\s*name:", rally)
    assert len(stages) == len(set(stages)) == 3, stages
    assert all("'#" + slug + "'" in drive for slug in ['rally', *stages])
    drive_actions.update(['rally', *stages])
    worksites = (SITE / 'assets/driver-parking.js').read_text().split('const stages=')[1].split('].map')[0]
    challenges = re.findall(r"\['([a-z]+)','", worksites)
    assert len(set(challenges)) == 9 and 'yard' in challenges
    actions.update({'parking', 'career'})
    actions.update('parking-' + slug for slug in challenges)
    drive_actions.update({'explore', 'career'})
    for slug in ('drive', 'play'):
        assert f'{slug}/#career' in pages[ORIGIN].links
        assert 'careerOpen' in pages[ORIGIN + slug + '/'].ids
    for path, mode in [('play', 'trailer'), ('drive', 'rally'), ('play', 'parking'), ('drive', 'explore')]:
        assert f'{path}/#{mode}' in pages[ORIGIN].links
        assert f'assets/stages/{mode}.webp' in pages[ORIGIN].links
    for slug in duties:
        action = 'duty-' + slug
        actions.add(action)
        assert 'play/#' + action in pages[ORIGIN].links, slug
        assert 'assets/stages/' + action + '.webp' in pages[ORIGIN].links, slug
    dispatch = pages[ORIGIN + 'harbor/']
    port = game.split('const PORT = [', 1)[1].split('];', 1)[0]
    routes = re.findall(r"id: '([a-z]+)', name: '([^']+)'", port)
    items = dispatch.graph[0]['@graph'][0]['mainEntity']['itemListElement']
    assert len(routes) == len(items) == len(set(k for k, _ in routes)) == 3
    for i, (slug, name) in enumerate(routes):
        action = 'port-' + slug
        actions.add(action)
        assert slug in dispatch.ids and '../play/#' + action in dispatch.links, slug
        assert '../assets/stages/' + action + '.webp' in dispatch.links, slug
        assert items[i]['url'] == ORIGIN + 'harbor/#' + slug, slug
        assert items[i]['name'] == name and items[i]['position'] == i + 1, slug
    tour = json.loads(game.split('id="tour-data">', 1)[1].split('</script>', 1)[0])
    cars = json.loads(game.split('id="car-data">', 1)[1].split('</script>', 1)[0])
    assert len(tour) == 4 and len(cars) == 7
    assert {v['stamp'] for v in cars if 'stamp' in v} <= {lv['id'] for lv in tour}
    assert {lv['car'] for lv in tour} <= {v['id'] for v in cars}
    for section, records in [('tour',tour), ('cars',cars)]:
        address = ORIGIN + section + '/'
        guide = pages[address]
        items = guide.graph[0]['@graph'][0]['mainEntity']['itemListElement']
        assert len(records) == len(items) == len({r['id'] for r in records})
        assert {item['url'] for item in items} == {address+'#'+r['id'] for r in records}
        for record in records:
            key = record['id']
            assert key in guide.ids, key
            if section == 'tour':
                action = 'tour-' + key
                actions.add(action)
                assert '../play/#'+action in guide.links, key
                assert '../assets/stages/'+action+'.webp' in guide.links, key
            else:
                assert '../assets/cars/'+key+'.webp' in guide.links, key
    for url, page in pages.items():
        assert page.canonicals == [url] and page.meta.get('og:url') == url, url
        assert page.headings == page.titles == 1 and page.title.strip(), url
        assert all(obj.get('@context') == 'https://schema.org' for obj in page.graph) and page.graph, url
        for key in ['description', 'og:title', 'og:description', 'og:image', 'og:image:alt', 'twitter:image']:
            assert page.meta.get(key, '').strip(), (url, key)
        for link in page.links + [page.meta['og:image'], page.meta['twitter:image']]:
            u = urlsplit(urljoin(url, link))
            if u.netloc != urlsplit(ORIGIN).netloc:
                continue
            target = ORIGIN + u.path.lstrip('/')
            if target in pages:
                if u.fragment:
                    options = {ORIGIN + 'play/': actions, ORIGIN + 'drive/': drive_actions}.get(target, pages[target].ids)
                    assert u.fragment in options, (url, link)
            else:
                assert (SITE / u.path.lstrip('/')).is_file(), (url, link)
    for field in [lambda p: p.title, lambda p: p.meta['description']]:
        assert len({field(page) for page in pages.values()}) == len(pages), 'Duplicate title or description'
    print(f'Checked {len(pages)} pages, {sum(len(p.links) for p in pages.values())} references and sitemap with {image_count} images.')


if __name__ == '__main__':
    check()
