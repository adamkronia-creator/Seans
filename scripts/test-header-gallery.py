"""После npm run build запустить python scripts/test-header-gallery.py с Playwright и Chromium."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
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
    top = page.locator('.screen[data-layer=top]')
    gallery = top.locator('.hg')
    cards = gallery.locator('.hg-open')
    samples = cards.locator('.hd-sample')
    compare = gallery.locator('.hg-trio .hd-sample')

    def click(name):
        top.get_by_role('button', name=name, exact=True).click()

    for route, section, label in [('tests/', 'tests', 'Тесты'), ('tasks/', 'tasks', 'Задания'), ('', 'chats', 'Чаты')]:
        page.goto(base + route)
        top.locator('.chats-header__settings').click()
        page.get_by_role('button', name='Варианты шапки').click()
        expect(page).to_have_url(base + 'headers/' + section)
        expect(gallery.locator('.hg-sections [aria-pressed=true]')).to_have_text(label)
        expect(cards).to_have_count(10)
        expect(cards.locator('[data-section=' + section + ']')).to_have_count(10)
        assert samples.evaluate_all('els => new Set(els.map(e => e.dataset.design)).size') == 10
        page.evaluate('document.fonts.ready')
        rows = cards.locator('.hd-tabs, .hd-row, .hd-search, .hd-recents small')
        assert rows.evaluate_all('els => els.every(e => e.scrollWidth <= e.clientWidth + 1)'), section
        cards.last.scroll_into_view_if_needed()
        listing = gallery.locator('.hg-scroll').first
        offset = listing.evaluate('el => el.scrollTop')
        cards.last.click()
        expect(compare).to_have_count(3)
        expect(compare.first).to_have_attribute('data-section', section)
        click('Следующий вариант')
        expect(compare.first).to_have_attribute('data-design', 'horizon')
        page.go_back()
        expect(cards.last).to_be_focused()
        assert listing.evaluate('el => el.scrollTop') == offset > 0
        click('Назад')
        expect(page).to_have_url(base + 'settings/' + section)
        click('Назад')
        expect(page).to_have_url(base + route)
        expect(top.locator('.chats-header__settings')).to_be_visible()
        expect(page.get_by_role('dialog')).to_have_count(0)

    page.goto(base + 'headers')
    page.set_viewport_size({'width': 1200, 'height': 850})
    click('Чаты')
    expect(samples.first).to_have_attribute('data-section', 'chats')
    click('Показать ночные шапки')
    expect(gallery).to_have_attribute('data-dark', 'true')
    expect(page.locator('html')).to_have_attribute('data-ink', 'dark')
    click('В закладки — Горизонт')
    click('В закладки — Маркер')
    page.reload()
    click('Показать закладки')
    expect(cards).to_have_count(2)
    cards.first.click()
    page.keyboard.press('ArrowLeft')
    expect(compare.first).to_have_attribute('data-design', 'marker')
    assert compare.evaluate_all('els => new Set(els.map(e => e.getBoundingClientRect().top)).size') == 1
    click('Убрать из закладок — Маркер')
    expect(gallery.locator('.hg-pager')).to_have_text('1 из 1')
    page.keyboard.press('Escape')
    expect(cards.first).to_be_visible()
    click('Убрать из закладок — Горизонт')
    click('Все варианты')
    expect(cards).to_have_count(10)
    assert not errors, errors


if __name__ == '__main__':
    handler = partial(StaticFiles, directory=str(Path(__file__).resolve().parents[1] / 'dist'))
    with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(executable_path=which('chromium'))
        check(browser.new_page(viewport={'width': 320, 'height': 680}, reduced_motion='reduce'),
              f'http://127.0.0.1:{server.server_port}/#/')
        browser.close()
        server.shutdown()
        print('OK — 10 шапок в трёх разделах, сравнение, навигация и закладки')
