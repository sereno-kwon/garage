#!/usr/bin/env python3
"""data/week.json, data/deals.json, data/game.json, data/notice.json 으로 index.html, sitemap.xml 을 만듭니다."""
import json, datetime, pathlib, hashlib
from html import escape as e
R = pathlib.Path(__file__).resolve().parent.parent
d = json.loads((R/'data/week.json').read_text())
day = datetime.date.fromisoformat(d['week']); d['no'] = day.isocalendar()[1]
end = day + datetime.timedelta(days=6)
v = hashlib.md5(b''.join((R/'assets'/f).read_bytes() for f in ('site.css', 'scene.js', 'game.js'))).hexdigest()[:8]
S = d['shop']
off = lambda i: i.get('channel') == 'offline'
link = lambda i: S['url'] if off(i) else i['url'] or d['store']
# 할인 상자: 할인율은 정가(was)와 판매가(now)로 계산한다
deal = json.loads((R/'data/deals.json').read_text()); won = lambda n: f'{n:,}원'
for i in deal['items']:
    if deal['sample']:
        i.update(rate='00%', before='000,000원', price='000,000원')
    else:
        assert 0 < i['now'] < i['was'], f"{i['name']}: 판매가가 정가보다 낮아야 합니다"
        i.update(pct=int((i['was']-i['now'])*100/i['was']), before=won(i['was']), price=won(i['now'])); i['rate'] = f"{i['pct']}%"
d['game'] = json.loads((R/'data/game.json').read_text()); d['game']['steps'].sort(key=lambda s: s['coins'])
deal['items'].sort(key=lambda i: -i.get('pct', 0)); d['deals'] = deal['items']
sale = '' if deal['sample'] else '''  <section class="sale" aria-label="할인 상자 상품">
    <h2>할인 상자</h2>
    <ul>
''' + '\n'.join(f'''      <li><b>{e(i['name'])}</b> {i['rate']} 할인 <s>{i['before']}</s> {i['price']} <a href="{e(link(i))}">{'매장 안내 보기' if off(i) else '스마트스토어에서 보기'}</a></li>''' for i in deal['items']) + '\n    </ul>\n  </section>\n'
names = ', '.join(i['name'] for i in d['items'])
T = '루비개러지 | Rubi Garage'
D = '루비개러지는 루비워크샵의 조금 다른 공간입니다. 창고의 셔터를 열면 이번 주 하이라이트 제품이 팔레트 위에 놓여 있습니다. 시즌이 지났거나 단종된 자전거 부품과 용품, 아직 더 탈 수 있는 자전거를 소개합니다.'
U = 'https://rubigarage.com/'
ld = {"@context": "https://schema.org", "@graph": [
  {"@type": "WebSite", "@id": U+"#website", "url": U, "name": "루비개러지", "alternateName": ["Rubi Garage", "rubi garage"], "inLanguage": "ko-KR", "publisher": {"@id": U+"#store"}},
  {"@type": "OnlineStore", "@id": U+"#store", "name": "루비개러지", "alternateName": "Rubi Garage", "url": U, "image": U+"images/og.png", "sameAs": [d['store']],
   "parentOrganization": {"@type": "BicycleStore", "@id": "https://rubiworkshop.com/#store", "name": "루비워크샵", "alternateName": "Rubi Workshop", "url": "https://rubiworkshop.com/", "telephone": "1551-5320",
     "address": {"@type": "PostalAddress", "streetAddress": "신반포로 320 루비빌딩", "addressLocality": "서초구", "addressRegion": "서울", "addressCountry": "KR"}}}]}
if not d.get('sample'):
    ld['@graph'].append({"@type": "ItemList", "name": f"{day.month}월 {day.day}일 주 하이라이트", "itemListElement": [{"@type": "ListItem", "position": n, "name": i['name'], "url": link(i)} for n, i in enumerate(d['items'], 1)]})
notes = json.loads((R/'data/notice.json').read_text())
papers = '\n'.join(f'''      <article><time datetime="{e(n['date'])}">{e(n['date'].replace('-', '. '))}</time><h3>{e(n['title'])}</h3>{''.join(f'<p>{e(x)}</p>' for x in n['body'])}</article>''' for n in notes)
js = lambda o: json.dumps(o, ensure_ascii=False).replace('<', '\\u003c')
lis = '\n'.join(f'''      <li id="{e(i['id'])}"{' class="off"' if off(i) else ''}><button type="button"><b>{e(i['name'])}</b><small>{e(i['note'])}</small>{'<span class="sr">오프라인 전용</span>' if off(i) else ''}</button><div class="more"><p>{e(i['desc'])}</p><a href="{e(link(i))}">{'오프라인 전용, 매장 안내 보기' if off(i) else '스마트스토어에서 보기'}</a></div></li>''' for i in d['items'])
(R/'index.html').write_text(f'''<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<!-- tools/build.py 가 data/week.json 으로 만드는 파일입니다. 직접 고치지 마세요. -->
<script>document.documentElement.className='js';(function(){{function f(){{if(!window.rubiReady)document.documentElement.className=''}}window.addEventListener('error',f);window.addEventListener('load',function(){{setTimeout(f,3000)}})}})()</script>
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>{T}</title>
<meta name="description" content="{D}">
<link rel="canonical" href="{U}">
<meta name="robots" content="index,follow,max-image-preview:large">
<meta name="theme-color" content="#f6f6f4">
<!-- 네이버 서치어드바이저, 구글 서치 콘솔 소유 확인 메타 태그는 tools/build.py 의 이 자리에 붙여 넣습니다 -->
<meta property="og:type" content="website">
<meta property="og:site_name" content="루비개러지">
<meta property="og:locale" content="ko_KR">
<meta property="og:url" content="{U}">
<meta property="og:title" content="{T}">
<meta property="og:description" content="셔터를 열면 이번 주 하이라이트 제품이 놓여 있습니다.">
<meta property="og:image" content="{U}images/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="연한 블루 셔터가 내려진 큰 창고와 문 옆에서 자고 있는 루비개러지 강아지">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{T}">
<meta name="twitter:description" content="셔터를 열면 이번 주 하이라이트 제품이 놓여 있습니다.">
<meta name="twitter:image" content="{U}images/og.png">
<link rel="preload" as="image" href="assets/dog-sit.webp">
<link rel="icon" href="assets/favicon.svg" type="image/svg+xml">
<link id="font" media="print" onload="this.media='all'" rel="stylesheet" href="https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.css">
<noscript><link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.css"></noscript>
<link rel="stylesheet" href="assets/site.css?v={v}">
<script type="application/ld+json">{js(ld)}</script>
</head>
<body class="shut">
<main>
  <h1 class="sr">루비개러지</h1>
  <p class="sr">{D}</p>
  <canvas id="view" aria-hidden="true"></canvas>
  <button type="button" id="door" aria-label="창고 셔터 열기"></button>
  <button type="button" id="ndoor" aria-label="공지사항 게시판으로 들어가기"></button>
  <section aria-label="이번 주 하이라이트, {day.month}월 {day.day}일부터 {end.month}월 {end.day}일까지">
    <ol id="goods">
{lis}
    </ol>
  </section>
  <button type="button" id="deal">할인 상자 열기</button>
  <button type="button" id="mystery" aria-label="물음표 상자, 코인 달리기 게임 시작"></button>
{sale}  <section id="notice" aria-label="공지사항">
    <h2 aria-label="공지사항">notice</h2>
    <div class="papers">
{papers}
    </div>
    <p class="credit">날씨 효과: <a href="https://www.met.no/en">MET Norway</a> 예보 (CC BY 4.0), 서울 반포 기준</p>
  </section>
  <section id="card" aria-live="polite">
    <p class="tag" hidden>오프라인 전용</p><p class="n"></p><h2></h2><p class="d"></p><p class="price" hidden></p>
    <p class="shop" hidden><b>{e(S['name'])}에서 만나보실 수 있습니다</b><span>{e(S['address'])}</span><span>{e(S['hours'])}</span><a href="tel:{e(S['tel'])}">{e(S['tel'])}</a></p>
    <div class="acts"><a href="{e(d['store'])}">스마트스토어에서 보기</a><button type="button" class="back">창고로 돌아가기</button></div>
  </section>
  <div class="bar"><button type="button" id="close">셔터 내리기</button><a href="{e(d['store'])}">루비개러지 스마트스토어</a></div>
</main>
<script type="application/json" id="week">{js(d)}</script>
<script src="assets/scene.js?v={v}" data-walk="assets/dog-walk.webp" data-sit="assets/dog-sit.webp" data-game="assets/game.js?v={v}"></script>
</body>
</html>
''')
(R/'sitemap.xml').write_text(f'''<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>{U}</loc><lastmod>{max(day, datetime.date.today())}</lastmod><changefreq>weekly</changefreq></url>
</urlset>
''')
print('Week', d['no'], names)
