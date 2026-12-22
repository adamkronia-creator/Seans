"""После npm run build: pip install playwright && playwright install chromium
Запуск: python scripts/test-collection-chips.py. Использует только локальную сборку.
"""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import which
from threading import Thread

from playwright.sync_api import expect, sync_playwright


class StaticFiles(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def check_picker(page):
    picker = page.locator('.folder-picker')
    for mode in ('empty', 'query', 'collapsed'):
        page.locator('.collection-add').click()
        expect(picker).to_be_visible()
        picker.evaluate('el => Promise.all(el.getAnimations({subtree:true}).map(a => a.finished))')
        if mode == 'query':
            picker.locator('input').fill('пирог')
            expect(picker.locator('.chip .badge')).to_have_count(0)
        elif mode == 'collapsed':
            picker.locator('.send-sheet__recipients').first.evaluate('el => el.scrollTop = 300')
            expect(picker.locator('.send-sheet__search')).to_have_attribute('inert', '')

        # Сравниваем координаты относительно самой панели, пока она уезжает вниз.
        frames = page.evaluate("""() => new Promise(resolve => {
            const frames = [];
            const start = performance.now();
            function sample() {
                const sheet = document.querySelector('.folder-picker');
                if (!sheet || performance.now() - start > 2000) return resolve(frames);
                const field = sheet.querySelector('.search-field__input').getBoundingClientRect();
                const box = sheet.getBoundingClientRect();
                frames.push([field.x - box.x, field.y - box.y, !!sheet.closest('.is-leaving')]);
                requestAnimationFrame(sample);
            }
            sample();
            history.back();
        })""")
        assert any(leaving for _, _, leaving in frames), (mode, frames)
        x0, y0, _ = frames[0]
        assert all(abs(x - x0) < 1 and abs(y - y0) < 1 for x, y, _ in frames), (mode, frames)
        expect(picker).to_have_count(0)
        expect(page.locator('.collection-add')).to_be_visible()


def check_library(page):
    row = page.locator('.catalog-library .screen-header__chips')
    item = row.locator('.chip').filter(has_text='Практика')
    expect(item).to_be_visible()
    page.evaluate('document.fonts.ready')
    box = item.bounding_box()
    x, y = box['x'] + box['width'] / 2, box['y'] + box['height'] / 2
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x - 100, y, steps=8)
    page.mouse.up()
    assert row.evaluate('el => el.scrollLeft') > 0
    expect(row.locator('.chip--active')).to_contain_text('Все')

    listing = page.locator('.catalog-library .swipe-pager__page:not([inert]) > .library-page__page')
    listing.evaluate('el => el.scrollTop = 400')
    item.click(button='right')
    page.get_by_role('menuitem', name='Сдвинуть влево', exact=True).click()
    expect(row.locator('.chip').nth(1)).to_contain_text('Практика')
    assert listing.evaluate('el => el.scrollTop') == 400
    item.click(button='right')
    page.get_by_role('menuitem', name='Настроить сборник', exact=True).click()
    check_picker(page)


if __name__ == '__main__':
    dist = Path(__file__).resolve().parents[1] / 'dist'
    if not (dist / 'index.html').exists():
        raise SystemExit('Сначала выполните npm run build')
    handler = partial(StaticFiles, directory=str(dist))
    with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(executable_path=which('chromium'))
        page = browser.new_page(viewport={'width': 390, 'height': 844}, has_touch=True,
                                reduced_motion='no-preference')
        page.set_default_timeout(6000)
        page.goto(f'http://127.0.0.1:{server.server_port}/#/tasks/')
        check_library(page)
        browser.close()
        server.shutdown()
        print('Чипсы, прокрутка и закрытие выбора заданий проверены')
