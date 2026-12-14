"""Run from the root after node offline.mjs. Requires Python Playwright and Chrome."""
from pathlib import Path
from urllib.parse import urlparse
import mimetypes
import os

from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
errors = []
offline = (root / "Памятаем.html").as_uri()
web = "https://example.test/svyaz-space/"
output = root / "qa"
output.mkdir(exist_ok=True)


def serve(route):
    url = route.request.url
    if not url.startswith(web):
        errors.append(url)
        return route.abort()
    path = (root / (urlparse(url).path.removeprefix("/svyaz-space/") or "index.html")).resolve()
    if not path.is_relative_to(root) or not path.is_file():
        errors.append(str(path))
        return route.abort()
    mime = {".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2"}
    route.fulfill(path=path, content_type=mime.get(path.suffix) or mimetypes.guess_type(path)[0])


def open_page(browser, width, height, file=False, reduced=False, scripts=True, init=None, hash=""):
    context = browser.new_context(viewport={"width": width, "height": height},
        java_script_enabled=scripts, reduced_motion="reduce" if reduced else "no-preference",
        is_mobile=width<750, has_touch=width<750, offline=file)
    if not file:
        context.route("**/*", serve)
    page = context.new_page()
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text[:160]) if m.type=="error" else None)
    if init:
        page.add_init_script(init)
    page.set_default_timeout(6000)
    page.goto((offline if file else web) + hash)
    page.evaluate("document.fonts.ready")
    return page


def frames(browser, w, h):
    p = open_page(browser, w, h, file=w==1366)
    p.wait_for_function("window.__lenis && document.querySelector('#counter').innerText")
    assert p.locator(".xcross").count()==149
    assert p.locator("#world img").count()==18
    assert p.evaluate("Array.from(document.querySelectorAll('#world img[data-full]')).length === 10")
    assert p.evaluate("Array.from(document.querySelectorAll('#world img')).every(i=>i.complete && i.naturalWidth && document.getElementById(i.dataset.credit))")
    assert p.evaluate("Array.from(document.links).every(a=>!a.hash || !a.getAttribute('href').startsWith('#') || document.getElementById(a.hash.slice(1)))")
    assert p.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
    for i in range(11):
        p.evaluate("i=>__lenis.scrollTo(i*__seg(),{immediate:true})",i)
        p.wait_for_function("i=>document.querySelector('.hud .is-active').dataset.go == i",arg=i)
        result = p.locator(".panel").nth(i).evaluate("""el=>{
          const rect = sel=>document.querySelector(sel).getBoundingClientRect();
          let b=el.getBoundingClientRect(), left=rect('.hud').right;
          return [b.left>=left-1,b.right<=innerWidth+1,b.top>=rect('.topbar').bottom-1,
            b.bottom<=rect('#pilot').top+1,[...el.querySelectorAll('h1,h2,p,a,.stat')].every(node=>node.scrollWidth<=node.clientWidth+1),
            ...[b.left,b.top,b.right,b.bottom].map(Math.round)];
        }""")
        if not all(result[:5]):
            errors.append((w,h,i,result))
        if i==5:
            p.click('#openPhotos')
            assert p.locator('#photoIndex').inner_text()=='1 / 3'
            p.keyboard.press('ArrowLeft')
            assert p.locator('#photoIndex').inner_text()=='3 / 3'
            assert 'commons.wikimedia.org' in p.locator('#photoCredit').get_attribute('href')
            p.wait_for_function("document.querySelector('#album img').naturalWidth===2000")
            if w==390:
                p.screenshot(path=output/'museum.jpg')
            p.keyboard.press('Escape')
            assert not p.locator('#album').is_visible()
    print('11 scenes',w,h, 'errors:',len(errors))
    p.context.close()


def interactions(browser):
    p=open_page(browser,1366,768,True,hash='#s-khatyn')
    p.wait_for_function("Math.abs(scrollY/__seg()-5)<.01")
    p.keyboard.press("ArrowRight")
    p.wait_for_function("Math.abs(scrollY/__seg()-6)<.01")
    p.click('#play')
    assert p.locator('#play').get_attribute('aria-pressed')=='true'
    p.keyboard.press('Escape')
    assert p.locator('#play').get_attribute('aria-pressed')=='false'
    p.click('#viewMode')
    assert p.locator('#s-geroini').bounding_box()['y'] < 10
    p.click('#viewMode')
    p.wait_for_function("Math.abs(scrollY/__seg()-6)<.01")
    p.click('#nav a[href="#geroini"]')
    p.locator('.heroine-btn').first.click()
    p.wait_for_function("document.querySelector('#h1').offsetHeight>20")
    p.click('#nav a[href="#sprosi"]')
    p.click('#deckNext')
    p.wait_for_function("document.querySelector('#deck .card:last-child').innerText.includes('2 из 12')")
    p.click('a.step-link[href="#vyshyvka"]')
    p.click('#clearBtn')
    p.focus('#studio')
    p.keyboard.press('ArrowRight')
    p.keyboard.press('Space')
    p.click('#undoBtn')
    p.click('#motifs [data-motif=tree]')
    with p.expect_download() as downloaded:
        p.click('#saveBtn')
    assert downloaded.value.suggested_filename.endswith('.png')
    p.click('a.step-link[href="#stena"]')
    p.fill('#wallName','Тестовый пример')
    p.fill('#wallNote','Бабушка научила меня узнавать по голосам лесных птиц.')
    p.click('#wallForm button')
    with p.expect_download() as downloaded:
        p.click('#postcard a')
    card=downloaded.value.path().read_bytes()
    assert int.from_bytes(card[16:20],'big')==1200 and int.from_bytes(card[20:24],'big')==1500
    p.keyboard.press('Escape')
    p.reload()
    p.click('.tag--mine .card-download')
    with p.expect_download() as downloaded:
        p.click('#postcard a')
    assert downloaded.value.path().read_bytes()==card
    p.keyboard.press('Escape')
    p.click('.tag-del')
    assert not p.locator('.tag--mine').count()
    p.click('#wallNoteMsg + button')
    assert p.locator('.tag--mine').count()==1
    p.click('.brand')
    p.wait_for_function('scrollY<2')
    p.context.close()
    print('Offline journey and postcard OK')


with sync_playwright() as pw:
    browser=pw.chromium.launch(channel=os.environ.get('BROWSER_CHANNEL','chrome'),headless=True)
    for w,h in [(320,568),(390,844),(768,1024),(1024,650),(1280,720),(1366,768),(1920,1080)]:
        frames(browser,w,h)
    p=open_page(browser,961,540)
    p.mouse.wheel(0,250)
    p.wait_for_function('Math.abs(scrollY/__seg()-1)<.01')
    p.wait_for_timeout(250)
    p.mouse.wheel(0,-250)
    p.wait_for_function('scrollY<4')
    p.context.close()
    interactions(browser)
    p=open_page(browser,390,844,reduced=True,hash='#s-khatyn')
    assert p.locator('.flat .xcross:visible').count()==149
    assert not p.locator('#pilot').is_visible()
    p.click('#menuBtn')
    p.click('#nav a[href="#stena"]')
    p.wait_for_function("document.querySelector('#stena').getBoundingClientRect().top<80")
    p.context.close()
    p=open_page(browser,844,390,scripts=False)
    assert p.locator('.scene h2:visible').count()==10
    assert p.locator('#h1').bounding_box()['height']>0
    p.context.close()
    p=open_page(browser,1280,720,init="""Object.defineProperty(window,'localStorage',{get(){throw Error('disabled')}})""",hash='#stena')
    p.fill('#wallName','Пример')
    p.click('#wallForm button')
    assert 'до перезагрузки' in p.locator('#wallNoteMsg').text_content()
    assert p.locator('#postcard').is_visible()
    browser.close()
    assert not errors,errors[:5]
    print('PASS')
