"""После npm run build запустить python scripts/test-search-fields.py с Playwright и Chromium."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import which
from threading import Thread

from playwright.sync_api import expect, sync_playwright


class StaticFiles(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def appearance(field):
    return field.evaluate("""async input => {
        const box = input.closest('.search-field');
        await Promise.allSettled(box.getAnimations({subtree:true}).map(a => a.finished));
        const s = getComputedStyle(box), text = getComputedStyle(input);
        return [s.height, s.borderRadius, s.backgroundColor, s.outline, s.gap, s.padding,
                text.font, text.color, getComputedStyle(input, '::placeholder').color,
                input.offsetLeft - (input.offsetParent === box ? 0 : box.offsetLeft)];
    }""")


def check_controls(field):
    box = field.locator('..')
    field.fill('Тревога')
    field.press('Enter')
    expect(field).not_to_be_focused()
    expect(field).to_have_value('Тревога')
    box.get_by_role('button', name='Очистить запрос').tap()
    expect(field).to_be_focused()
    expect(field).to_have_value('')
    field.fill('тест')
    field.press('Escape')
    expect(field).to_have_value('')
    expect(field).to_be_focused()
    field.press('Escape')


def check_inline(field, idle, active):
    expect(field).to_be_visible()
    assert appearance(field) == idle
    field.tap()
    expect(field).to_be_focused()
    assert appearance(field) == active
    check_controls(field)
    expect(field).not_to_be_focused()
    assert appearance(field) == idle
    field.fill('тест')
    field.locator('..').get_by_role('button', name='Закрыть поиск').tap()
    expect(field).to_have_value('')
    expect(field).not_to_be_focused()
    assert appearance(field) == idle


def check_page(page, url):
    def visit(path):
        page.goto('about:blank')
        page.goto(url + path)

    visit('tests/')
    start = page.get_by_role('searchbox').first
    idle = appearance(start)
    start.tap()
    search = page.locator('.floating-search input')
    expect(search).to_be_focused()
    active = appearance(search)
    assert idle != active
    check_controls(search)
    expect(search).to_have_count(0)

    visit('')
    assert appearance(start) == idle
    start.tap()
    expect(search).to_be_focused()
    assert appearance(search) == active
    check_controls(search)
    expect(search).to_have_count(0)

    for path in ('new', 'archive', 'events'):
        visit(path)
        check_inline(start, idle, active)

    visit('chat/maxim')
    page.get_by_role('button', name='Меню чата').tap()
    page.get_by_text('Поиск', exact=True).last.tap()
    field = page.get_by_role('searchbox', name='Поиск по чату')
    expect(field).to_be_focused()
    assert appearance(field) == active
    field.fill('а')
    count = page.locator('.chat__search-count')
    initial = count.inner_text()
    field.press('Enter')
    expect(count).not_to_have_text(initial)
    field.press('Shift+Enter')
    expect(count).to_have_text(initial)
    field.fill('очень длинный поисковый запрос' * 3)
    expect(count).to_have_text('Нет')
    assert field.bounding_box()['width'] > 40
    assert page.locator('.chat__search').evaluate('el => el.scrollWidth <= el.clientWidth')
    field.press('Escape')
    expect(page.get_by_role('button', name='Выбрать дату')).to_be_visible()
    field.press('Escape')
    expect(field).to_have_count(0)

    page.locator('li.bubble').last.click(button='right')
    page.get_by_text('Переслать', exact=True).last.tap()
    forward = page.get_by_role('dialog', name='Переслать')
    recipient = forward.get_by_role('searchbox')
    expect(recipient).to_be_focused()
    assert appearance(recipient) == active
    forward.get_by_text('Избранное', exact=True).tap()
    recipient.fill('Максим')
    forward.get_by_role('button', name='Закрыть поиск').tap()
    expect(recipient).to_have_value('')
    expect(forward.locator('.fwd-page__send .badge')).to_have_text('1')
    forward.get_by_role('button', name='Отмена').tap()
    expect(forward).to_have_count(0)

    page.get_by_role('button', name='Прикрепить', exact=True).tap()
    page.get_by_role('button', name='Тест', exact=True).tap()
    sheet = page.get_by_role('dialog', name='Выберите тест')
    check_inline(sheet.get_by_role('searchbox'), idle, active)
    page.evaluate('history.back()')
    expect(page.get_by_role('button', name='Тест', exact=True)).to_be_visible()


if __name__ == '__main__':
    dist = Path(__file__).resolve().parents[1] / 'dist'
    handler = partial(StaticFiles, directory=str(dist))
    with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(executable_path=which('chromium'))
        for width, motion in [(320, 'reduce'), (390, 'no-preference')]:
            page = browser.new_page(viewport={'width': width, 'height': 740}, has_touch=True,
                                    is_mobile=True, reduced_motion=motion)
            page.set_default_timeout(6000)
            page.add_init_script("localStorage.setItem('seans-bg-color', 'white')")
            check_page(page, f'http://127.0.0.1:{server.server_port}/#/')
            page.close()
        browser.close()
        server.shutdown()
        print('Строки поиска проверены с анимациями и без них')
