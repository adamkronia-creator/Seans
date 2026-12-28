"""После npm run build запустить python scripts/test-archive-pull.py с Playwright и Chromium."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import which
from threading import Thread

from playwright.sync_api import expect, sync_playwright


class StaticFiles(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def check(page, base, compact=False):
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    # Настоящий жест браузера. dispatchEvent не проверит конкуренцию с прокруткой и pointercancel.
    session = page.context.new_cdp_session(page)

    def touch(phase, x=160, y=405):
        points = [{'x': x, 'y': y}] if phase in ('Start', 'Move') else []
        session.send('Input.dispatchTouchEvent', {'type': 'touch' + phase, 'touchPoints': points})

    def drag(dy, dx=0, release=True):
        page.wait_for_function("!document.documentElement.hasAttribute('data-transition') && !document.body.classList.contains('is-paging')")
        touch('Start')
        for step in range(1, 11):
            touch('Move', 160 + dx * step / 10, 405 + dy * step / 10)
        if release:
            touch('End')

    if compact:
        page.add_init_script("""localStorage.setItem('seans-bg-default-2','1');
            localStorage.setItem('seans-bg-color','white');localStorage.setItem('seans-theme','night')""")
    page.goto(base)
    top = page.locator('.screen[data-layer=top]')
    listing = top.locator('.swipe-pager__page:not([inert]) > .messages__list')
    row = listing.locator('.pull-archive')
    expect(row).to_have_css('height', '0px')
    expect(top.locator('.chats-header__archive')).to_have_count(0)
    page.evaluate('document.fonts.ready')
    height = row.locator('.chat-item').evaluate('el => el.offsetHeight')
    opened = f'{height}px'
    first = listing.locator('.messages__rows')
    initial = first.bounding_box()['y']

    drag(48, release=False)
    partial_height = row.bounding_box()['height']
    assert 0 < partial_height < height
    assert abs(first.bounding_box()['y'] - initial - partial_height) < 1
    touch('End')
    expect(row).to_have_css('height', '0px')

    drag(128, release=False)
    expect(row).to_have_attribute('data-ready', '')
    touch('Cancel')
    expect(row).to_have_css('height', '0px')
    drag(128)
    expect(row).to_have_css('height', opened)
    expect(row).to_contain_text('Богдан Ермолаев')
    assert abs(first.bounding_box()['y'] - initial - height) < 1

    if compact:
        expect(page.locator('html')).to_have_attribute('data-ink', 'light')
        expect(page.locator('html')).to_have_attribute('data-bg', 'white')
        # На высоком экране все чаты помещаются без прокрутки.
        assert listing.evaluate('el => el.scrollHeight === el.clientHeight')
        drag(-110)
        expect(row).to_have_css('height', '0px')
        page.keyboard.press('Tab')
        row.focus()
        expect(row).to_have_css('height', opened)
        page.keyboard.press('Enter')
        expect(page).to_have_url(base + 'archive')
        top.locator('[data-chat=bogdan] .chat-item__button').click(button='right')
        page.get_by_text('Вернуть из архива', exact=True).click()
        expect(top.get_by_text('В архиве пусто', exact=True)).to_be_visible()
        top.get_by_role('button', name='Назад', exact=True).tap()
        expect(row).to_contain_text('В архиве пока нет чатов')
        expect(listing.locator('[data-chat=bogdan]')).to_have_count(1)
    else:
        row.tap()
        expect(page).to_have_url(base + 'archive')
        expect(top.locator('.archive__list')).to_contain_text('Богдан Ермолаев')
        top.get_by_role('button', name='Назад', exact=True).tap()
        expect(row).to_have_css('height', opened)
        drag(-205)
        expect(row).to_have_css('height', '0px')
        assert listing.evaluate('el => el.scrollTop > 0')
        drag(130)
        expect(row).to_have_css('height', '0px')
        listing.evaluate('el => { el.scrollTop = 0 }')
        page.wait_for_function("document.querySelector('.pull-archive').parentElement.scrollTop === 0")
        drag(0, -154)
        expect(top.locator('.swipe-pager')).to_have_attribute('data-page', '1')
        expect(row).to_have_count(0)
        drag(115)
        expect(page).to_have_url(base)
        drag(0, 154)
        expect(top.locator('.swipe-pager')).to_have_attribute('data-page', '0')
        expect(row).to_have_css('height', '0px')

        # Архивирование обновляет имена и считает диалоги, даже если сообщений несколько.
        listing.locator('[data-chat=vera] .chat-item__button').click(button='right')
        expect(row).to_have_count(0)
        top.get_by_role('button', name='В архив', exact=True).click()
        expect(row).to_have_css('height', '0px')
        page.mouse.move(160, 300)
        page.mouse.down()
        page.mouse.move(160, 440, steps=10)
        page.mouse.up()
        expect(row).to_have_css('height', opened)
        expect(row).to_contain_text('Вера Филиппова')
        expect(row.locator('.badge')).to_have_text('1')
        page.mouse.wheel(0, 240)
        expect(row).to_have_css('height', '0px')
        listing.evaluate('el => { el.scrollTop = 0 }')
        page.mouse.wheel(0, -120)
        expect(row).to_have_css('height', opened)
    assert not errors, errors


if __name__ == '__main__':
    handler = partial(StaticFiles, directory=str(Path(__file__).resolve().parents[1] / 'dist'))
    with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(executable_path=which('chromium'))
        for small in (False, True):
            page = browser.new_page(viewport={'width': 320, 'height': 1600} if small else {'width': 390, 'height': 844},
                                    is_mobile=True, has_touch=True, reduced_motion='reduce' if small else 'no-preference')
            page.set_default_timeout(10000)
            check(page, f'http://127.0.0.1:{server.server_port}/#/', small)
            page.close()
        browser.close()
        server.shutdown()
        print('OK — архив, сенсорные жесты, мышь, клавиатура и уменьшение движения')
