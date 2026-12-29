"""После npm run build проверить обе версии и изоляцию предпросмотра в Chromium."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from os import getenv
from pathlib import Path
from shutil import which
from threading import Thread

from playwright.sync_api import expect, sync_playwright


class StaticFiles(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def check(page, base):
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(base + '#/settings/chats')
    page.get_by_role('button', name='Ночная', exact=True).click()
    page.evaluate("""() => {
        sessionStorage.setItem('test-private', 'only in app');
        localStorage.setItem('test-private', 'only in app');
    }""")
    page.locator('[data-option=compare]').click()
    expect(page.locator('#screen')).to_have_value('')
    loading = page.locator('[role=status]')

    def ready():
        expect(loading).to_be_hidden(timeout=12000)
        assert not errors, errors
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')

    ready()
    before = page.frame_locator('#before iframe')
    now = page.frame_locator('#now iframe')
    for frame in [before, now]:
        expect(frame.locator('html')).to_have_attribute('data-ink', 'light')
        assert frame.locator('html').evaluate("""el => {
            const w = el.ownerDocument.defaultView;
            return !w.localStorage.getItem('test-private') && !w.sessionStorage.getItem('test-private');
        }""")
    page.locator('#theme').click()
    for frame in [before, now]:
        expect(frame.locator('html')).to_have_attribute('data-ink', 'dark')
    page.locator('#screen').select_option('tests/smol')
    ready()
    expect(now.locator('.material-heading h1')).to_have_text('СМОЛ')
    expect(before.locator('.material-heading h1')).to_contain_text('Сокращённый')
    expect(now.locator('.screen[data-layer=top] .tabbar__create')).to_have_css('width', '56px')
    expect(before.locator('.screen[data-layer=top] .tabbar__create')).to_have_css('width', '64px')
    # Настоящий жест, затем переключение без сброса позиции.
    session = page.context.new_cdp_session(page)
    for i in range(9):
        session.send('Input.dispatchTouchEvent', {
            'type': 'touchMove' if i else 'touchStart',
            'touchPoints': [{'x': 150, 'y': 365 - 15 * i}],
        })
        page.wait_for_timeout(30)
    session.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
    page.wait_for_timeout(700)
    scroll = """() => Array.from(document.querySelectorAll('iframe'), frame =>
        frame.contentDocument.querySelector('.test-feed__page').scrollTop)"""
    left, right = page.evaluate(scroll)
    assert right > 40 and abs(left - right) <= 1, (left, right)
    page.locator('button[data-mode=before]').click()
    expect(page.locator('#before iframe')).to_be_visible()
    expect(page.locator('#now iframe')).to_be_hidden()
    assert abs(page.evaluate(scroll)[0] - left) <= 1
    page.set_viewport_size(dict(width=1080, height=800))
    expect(page.locator('main')).to_have_attribute('data-mode', 'both')
    expect(page.locator('#before iframe')).to_be_visible()
    expect(page.locator('#now iframe')).to_be_visible()
    page.locator('#screen').select_option('delivery')
    ready()
    for frame in [before, now]:
        expect(frame.locator('.send-sheet--delivery')).to_be_visible()
    page.locator('#wall').click()
    ready()
    for frame in [before, now]:
        expect(frame.locator('html')).to_have_attribute('data-bg', '1')
    page.locator('#back').click()
    expect(page).to_have_url(base + '#/settings/chats')
    expect(page.locator('html')).to_have_attribute('data-ink', 'light')
    assert page.evaluate("localStorage.getItem('seans-theme')") == 'night'
    assert page.evaluate("sessionStorage.getItem('test-private')") == 'only in app'
    assert not errors, errors


if __name__ == '__main__':
    files = partial(StaticFiles, directory=str(Path(__file__).resolve().parents[1] / 'dist'))
    with ThreadingHTTPServer(('127.0.0.1', 0), files) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(executable_path=None if getenv('GITHUB_ACTIONS') else which('chromium'))
        check(browser.new_page(viewport=dict(width=320, height=568), is_mobile=True, has_touch=True,
                               reduced_motion='reduce'), f'http://127.0.0.1:{server.server_port}/')
        browser.close()
        server.shutdown()
        print('Сравнение версий, прокрутка, темы и изоляция данных проверены')
