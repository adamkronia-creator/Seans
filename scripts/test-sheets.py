"""После npm run build запустить python scripts/test-sheets.py с Playwright и Chromium."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import which
from threading import Thread

from playwright.sync_api import expect, sync_playwright


class StaticFiles(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def visit(page, route):
    page.goto('about:blank')
    page.goto(base + route)
    page.locator('.screen[data-layer=top]').last.wait_for()


def dialog(page, name):
    panel = page.get_by_role('dialog', name=name, exact=True)
    expect(panel).to_be_visible()
    expect(panel).to_have_attribute('aria-modal', 'true')
    expect(panel.locator(':scope > .sheet__close')).to_have_count(1)
    assert panel.evaluate("""el => el.scrollWidth <= el.clientWidth && el.offsetWidth <= 480 &&
        [...el.querySelectorAll('.sheet__body')].every(body => body.scrollWidth <= body.clientWidth)""")
    return panel


def keyboard(page, height):
    # Имитируем доступную часть экрана, как при открытии и закрытии клавиатуры на телефоне.
    page.evaluate("""h => {
        Object.defineProperty(visualViewport, 'height', {configurable: true, value: h});
        visualViewport.dispatchEvent(new Event('resize'));
    }""", height)


def contact(page):
    visit(page, 'new')
    add = page.get_by_role('button', name='Добавить контакт', exact=True)
    add.click()
    panel = dialog(page, 'Новый контакт')
    name = panel.get_by_role('textbox', name='Имя', exact=True)
    phone = panel.get_by_role('textbox', name='Номер телефона')
    submit = panel.get_by_role('button', name='Создать', exact=True)
    expect(submit).to_be_disabled()
    page.evaluate("document.documentElement.style.setProperty('--safe-bottom', '20px')")
    expect(panel).to_have_css('padding-bottom', '20px')
    name.fill('Проверка')
    expect(submit).to_be_enabled()
    expect(submit).to_have_css('height', '48px')
    expect(panel.locator('.sheet__heading')).to_have_css('font-size', '20px')
    expect(panel.locator('.sheet__body')).to_have_css('gap', '16px')
    expect(panel.locator('.sheet__footer')).to_have_css('gap', '12px')
    # Первый и последний элементы, клавиша Tab в обоих направлениях.
    name.focus()
    page.keyboard.press('Shift+Tab')
    expect(panel.locator('.sheet__close')).to_be_focused()
    page.keyboard.press('Tab')
    expect(name).to_be_focused()
    # Поле можно редактировать при маленькой видимой области. Верх и низ неподвижны.
    keyboard(page, 336)
    expect(panel).to_have_css('padding-bottom', '0px')
    expect(submit).to_have_css('height', '44px')
    phone.fill('9001234567')
    expect(phone).to_have_value('900 123 4567')
    page.wait_for_function("""() => {
        const panel = document.querySelector('.sheet');
        const rect = cls => panel.querySelector(cls).getBoundingClientRect();
        const field = rect('[inputmode=tel]');
        return field.top >= rect('.sheet__header').bottom && field.bottom <= rect('.sheet__footer').top &&
            rect('.sheet__footer').bottom <= 336.5;
    }""")
    body = panel.locator('.sheet__body')
    assert body.evaluate('el => el.scrollHeight > el.clientHeight')
    pos = submit.bounding_box()['y']
    body.evaluate('el => el.scrollTop = el.scrollHeight')
    assert abs(submit.bounding_box()['y'] - pos) <= 1
    keyboard(page, 256)
    expect(panel.locator('.sheet__header')).to_be_hidden()
    assert body.bounding_box()['height'] >= 80
    expect(submit).to_be_in_viewport()
    keyboard(page, page.viewport_size['height'])
    expect(panel.locator('.sheet__header')).to_be_visible()
    expect(panel).to_have_css('padding-bottom', '20px')
    page.keyboard.press('Escape')
    expect(panel).to_have_count(0)
    expect(add).to_be_focused()
    assert page.evaluate("document.body.style.overflow !== 'hidden'")


def attachments(page):
    visit(page, 'chat/maxim')
    opener = page.get_by_role('button', name='Прикрепить', exact=True)
    opener.click()
    menu = dialog(page, 'Прикрепить')
    tile = menu.get_by_role('button', name='Тест', exact=True)
    tile.click()
    search = dialog(page, 'Выберите тест')
    expect(search).to_be_focused()
    search.get_by_role('searchbox').fill('опросник')
    page.evaluate('history.back()')
    expect(tile).to_be_focused()
    page.keyboard.press('Escape')
    expect(menu).to_have_count(0)
    expect(opener).to_be_focused()
    # Жест от ручки должен закрыть окно, нажатие снаружи тоже.
    opener.click()
    handle = menu.locator('.sheet__close')
    expect(handle).to_be_visible()
    handle.scroll_into_view_if_needed()
    box = handle.bounding_box()
    x, y = box['x'] + box['width'] / 2, box['y'] + box['height'] - 12
    cdp = page.context.new_cdp_session(page)
    for dy in (0, 18, 50, 90, 130, 170):
        cdp.send('Input.dispatchTouchEvent', {
            'type': 'touchMove' if dy else 'touchStart',
            'touchPoints': [{'x': x, 'y': y + dy}],
        })
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
    cdp.detach()
    expect(menu).to_have_count(0)
    opener.click()
    expect(menu).to_be_visible()
    page.touchscreen.tap(22, 38)
    expect(menu).to_have_count(0)


def nested(page):
    visit(page, 'tests/itt')
    page.locator('.screen[data-layer=top] .settings-actions > button').first.click()
    preview = page.locator('.sheet--bare:not([inert])')
    steps = preview.locator('.task-pass-header__steps')
    steps.click()
    jump = dialog(page, 'Все вопросы')
    expect(jump).to_be_focused()
    expect(page.locator('.sheet-overlay[inert] .sheet--bare')).to_have_count(1)
    page.keyboard.press('Escape')
    expect(jump).to_have_count(0)
    expect(steps).to_be_focused()
    assert page.evaluate("document.body.style.overflow === 'hidden'")
    page.evaluate('history.back()')
    expect(page.get_by_role('dialog')).to_have_count(0)
    assert page.url.endswith('tests/itt')


if __name__ == '__main__':
    dist = Path(__file__).resolve().parents[1] / 'dist'
    handler = partial(StaticFiles, directory=str(dist))
    with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        base = f'http://127.0.0.1:{server.server_port}/#/'
        browser = pw.chromium.launch(executable_path=which('chromium'))
        for width, height, motion in [(320, 640, 'reduce'), (390, 844, 'no-preference')]:
            page = browser.new_page(viewport={'width': width, 'height': height}, locale='ru-RU',
                                    has_touch=True, is_mobile=True, reduced_motion=motion)
            page.add_init_script("if (location.protocol === 'http:') localStorage.setItem('seans-bg-color', 'white')")
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)))
            for check in (contact, attachments, nested):
                check(page)
                assert not errors, errors
                print('OK', check.__name__, width, motion)
            page.close()
        browser.close()
        server.shutdown()
