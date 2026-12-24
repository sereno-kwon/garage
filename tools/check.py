#!/usr/bin/env python3
"""사이트를 띄워 PC, 휴대폰, 움직임 줄이기 설정에서 눌러 보고 화면을 저장합니다. 저장 위치: 임시 폴더의 rubi-check"""
import functools, http.server, os, pathlib, shutil, sys, tempfile, threading
from playwright.sync_api import sync_playwright
R = pathlib.Path(__file__).resolve().parent.parent
OUT = pathlib.Path(tempfile.gettempdir())/'rubi-check'; OUT.mkdir(exist_ok=True)
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(R)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{srv.server_port}/?season=winter&weather=clear'
chrome = os.environ.get('CHROME') or next(filter(None, map(shutil.which, ('google-chrome', 'chromium', 'chrome'))), None)
bad = []
def ok(name, yes, more=''):
    print('ok  ' if yes else 'FAIL', name, more)
    if not yes: bad.append(name)
SCREENS = [('pc', 1440, 900, {}), ('phone', 390, 844, dict(has_touch=True, is_mobile=True)), ('phone-short', 390, 664, dict(has_touch=True, is_mobile=True)),
           ('phone-small', 375, 553, dict(has_touch=True, is_mobile=True)), ('calm', 1280, 800, dict(reduced_motion='reduce'))]
with sync_playwright() as p:
    b = p.chromium.launch(**({'executable_path': chrome} if chrome else {}), args=['--no-sandbox'] if sys.platform == 'linux' else [])
    for name, w, h, o in SCREENS:
        c = b.new_context(viewport={'width': w, 'height': h}, **o); g = c.new_page(); err = []
        g.on('pageerror', lambda e: err.append(str(e)))
        state = lambda: g.evaluate('document.body.className')
        shot = lambda k: g.screenshot(path=str(OUT/f'{name}-{k}.png'))
        def wait(sel):
            try: g.wait_for_selector(sel, timeout=9000); return True
            except Exception: return False
        g.goto(URL, wait_until='domcontentloaded'); g.wait_for_timeout(1200); shot('1-shut')
        g.evaluate("document.getElementById('bark').dataset.seen='';new MutationObserver(()=>{const b=document.getElementById('bark');if(b.style.visibility==='visible')b.dataset.seen+='1'}).observe(document.getElementById('bark'),{attributes:true,attributeFilter:['style']})")
        dx, dy = {'pc': (380, 672), 'calm': (338, 598)}.get(name, (30, h*.69)); g.mouse.click(dx, dy); g.wait_for_timeout(700); shot('1-bark')
        ok(f'{name}: 강아지가 짖고 셔터는 그대로', bool(g.evaluate("document.getElementById('bark').dataset.seen")) and 'shut' in state()); g.wait_for_timeout(1500)
        g.click('#door'); ok(f'{name}: 셔터 열림', wait('body.in')); g.wait_for_timeout(900); shot('2-open')
        cut = g.evaluate("[...document.querySelectorAll('#goods b')].filter(e=>{const r=e.getBoundingClientRect();return r.left<0||r.right>innerWidth||r.bottom>innerHeight-20}).map(e=>e.textContent)")
        ok(f'{name}: 제목이 잘리지 않음', not cut, ' '.join(cut))
        g.click('#goods>li:first-child button'); g.wait_for_timeout(1600); ok(f'{name}: 제품 설명', 'near' in state()); shot('3-item')
        g.click('#card .back'); g.wait_for_timeout(1300)
        g.click('#goods>li:nth-child(2) button'); g.wait_for_timeout(1600)
        li = g.evaluate("(()=>{const b=document.querySelector('#card .back').getBoundingClientRect(),a=[...document.querySelectorAll('#card .list a')];return [a.length,a.filter(x=>x.querySelector('img').naturalWidth).length,b.bottom<=innerHeight]})()")
        ok(f'{name}: 상품 목록과 사진', li[0] > 0 and li[1] > 0 and li[2], str(li)); shot('3-list'); g.click('#card .back'); g.wait_for_timeout(1300)
        seen = set()
        for _ in range(3):
            g.evaluate("document.getElementById('deal').click()"); g.wait_for_timeout(3200); seen.add(g.text_content('#card h2')); up = 'near' in state()
            ok(f'{name}: 할인 상자 열림', up, g.text_content('#card .tag')); shot('4-deal')
            if up: g.click('#card .back'); g.wait_for_timeout(1200)
        ok(f'{name}: 상품이 겹치지 않음', len(seen) == 3)
        g.click('#mystery'); ok(f'{name}: 물음표 상자에서 게임 시작', wait('#game')); g.wait_for_timeout(2200)
        for _ in range(3): g.keyboard.press(' '); g.wait_for_timeout(500)
        shot('6-game'); ok(f'{name}: 시간이 가고 코인이 모임', int(g.text_content('#game .time b')) < 30 and int(g.text_content('#game .got b')) > 0, g.text_content('#game .got b'))
        if name in ('pc', 'phone-short'):   # 끝까지 해 보고 이름 남기기
            for _ in range(34):
                if g.is_visible('#game .end'): break
                g.keyboard.press(' '); g.wait_for_timeout(1000)
            g.wait_for_timeout(400); shot('7-end')
            if g.is_visible('#gname'):
                g.fill('#gname', '도도'); g.click('#game form button'); g.wait_for_timeout(700); ok(f'{name}: 이름을 남기면 순위에 오름', '도도' in g.inner_text('#game .board')); shot('8-rank')
        g.keyboard.press('Escape'); ok(f'{name}: 창고로 돌아옴', wait('body.in:not(.dive)') and not g.query_selector('#game')); g.wait_for_timeout(500)
        g.click('#close'); ok(f'{name}: 셔터 닫힘', wait('body.shut'))
        g.click('#ndoor'); ok(f'{name}: 공지사항', wait('body.board')); g.wait_for_timeout(600); shot('5-notice')
        g.click('#close'); ok(f'{name}: 밖으로', wait('body.shut')); ok(f'{name}: 스크립트 오류 없음', not err, ' '.join(err)); c.close()
    b.close()
print('화면:', OUT); sys.exit(bool(bad))
