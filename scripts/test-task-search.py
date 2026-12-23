"""Проверка светлого поиска на локальной сборке. Запуск после npm run build с Python Playwright и Chromium."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import which
from threading import Thread

from playwright.sync_api import expect, sync_playwright


class StaticFiles(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def keyboard(page, height=None):
    page.evaluate("""height => {
        if (height === null) delete visualViewport.height;
        else Object.defineProperty(visualViewport, 'height', {value: height, configurable: true});
        visualViewport.dispatchEvent(new Event('resize'));
    }""", height)


def check_search(page, url, reduced):
    page.goto(url)
    field = page.locator('.catalog-search input').first
    field.click()
    hub = page.locator('[data-task-search] .search-hub')
    listing = hub.locator('.swipe-pager__page:not([inert]) .hub-results')
    matches = listing.locator('.task-match')
    actions = hub.locator('.settings-actions')
    tabs = hub.locator('.hub-tabs')
    expect(listing.get_by_text('Недавние')).to_be_visible()
    page.evaluate('document.fonts.ready')

    field.blur()
    field.click()
    keyboard(page, 320)
    expect(listing.get_by_text('Недавние')).to_be_visible()
    keyboard(page)

    # Пустую выдачу на низком экране не должны перекрывать кнопки.
    field.fill('ыыыыыыыы')
    expect(listing.get_by_text('Ничего не найдено')).to_be_visible()
    expect(listing.locator('.chat-empty p')).to_be_in_viewport(ratio=1)
    hub.evaluate('e => Promise.all(e.getAnimations({subtree:true}).map(a => a.finished.catch(()=>{})))')
    empty = listing.locator('.chat-empty')
    before = empty.bounding_box()
    keyboard(page, 320)
    assert empty.bounding_box() == before
    keyboard(page)
    field.fill('тревога')
    expect(matches.first).to_be_visible()
    assert matches.count() == int(actions.locator('.badge').inner_text())
    field.fill('')
    expect(listing.get_by_text('Недавние')).to_be_visible()

    # Нулевой счётчик не меняет ширину чипса и положение следующих карточек.
    page.get_by_role('button', name='Фильтры', exact=True).click()
    sheet = page.get_by_role('dialog', name='Фильтры')
    groups = sheet.locator('.filter-group')
    expect(groups.first).to_be_visible()
    sheet.evaluate('e => Promise.all(e.getAnimations({subtree:true}).map(a => a.finished.catch(()=>{})))')
    assert abs(sheet.bounding_box()['y'] - tabs.bounding_box()['y']) < 1
    positions = 'els => els.map(el => el.offsetTop)'
    before = groups.evaluate_all(positions)
    groups.first.locator('button').first.click()
    expect(groups.first.locator('[aria-pressed=true]')).to_have_count(1)
    assert groups.evaluate_all(positions) == before
    page.get_by_role('button', name='Готово', exact=True).click()
    selected = listing.locator('.task-filter-picked button').first
    expect(selected).to_have_text('Тревога')
    selected.click()
    expect(listing.locator('.task-filter-options')).to_be_visible()
    if reduced:
        assert not listing.evaluate('el => el.getAnimations({subtree:true}).length')
    field.click()
    expect(listing.locator('.task-filter-options')).to_be_visible()
    field.blur()
    page.go_back()
    expect(listing.locator('.task-filter-options')).to_have_count(0)
    expect(selected).to_have_text('Тревога')
    actions.get_by_text('Сбросить').click()
    expect(listing.get_by_text('Недавние')).to_be_visible()

    # Выбор другой строки не открывает задание. Отмена сохраняет обе записи.
    matches.first.locator('.hub-row').click(button='right')
    expect(actions.get_by_text('Удалить')).to_be_visible()
    matches.nth(1).locator('.hub-row').click()
    expect(matches.nth(1)).to_have_attribute('data-selected', 'true')
    actions.get_by_text('Отмена').click()
    expect(listing.locator('.task-match[data-selected]')).to_have_count(0)

    actions.get_by_text('Показать').click()
    expect(listing.get_by_text('Найдено')).to_be_visible()
    listing.evaluate("e => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))")
    listing.evaluate("e => Promise.all(e.getAnimations({subtree:true}).map(a => a.finished.catch(()=>{})))")
    listing.evaluate('e => e.scrollTop = e.scrollHeight')
    expect(matches.last).to_be_in_viewport(ratio=1)
    row = matches.last.bounding_box()
    assert abs(actions.bounding_box()['y'] - row['y'] - row['height'] - 16) < 1, (reduced, actions.bounding_box(), row)

    # Повторный фокус не сбрасывает «Показать» и прокрутку. Размеры панели
    # и элементов не меняются и в промежуточных кадрах открытия клавиатуры.
    def bounds():
        return [el.bounding_box() for el in (field, tabs, listing, matches.last, actions)]

    fixed = bounds()
    field.click()
    expect(listing.get_by_text('Найдено')).to_be_visible()
    for height in [page.viewport_size['height'] - 90, 350, 320]:
        keyboard(page, height)
        assert bounds() == fixed
    listing.evaluate('e => e.scrollTop = e.scrollHeight')
    row = matches.last.bounding_box()
    assert abs(row['y'] + row['height'] + 16 - 320) < 1

    field.fill('пирог')
    expect(matches.first).to_contain_text('Пирог ответственности')
    assert bounds()[:3] == fixed[:3]
    assert actions.bounding_box() == fixed[-1]
    keyboard(page)
    expect(listing).to_have_css('padding-bottom', '16px')


if __name__ == '__main__':
    dist = Path(__file__).resolve().parents[1] / 'dist'
    handler = partial(StaticFiles, directory=str(dist))
    with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(executable_path=which('chromium'))
        for width, height, reduced in [(320, 480, True), (390, 844, False)]:
            page = browser.new_page(viewport={'width': width, 'height': height}, has_touch=True,
                                    color_scheme='light', reduced_motion='reduce' if reduced else 'no-preference')
            page.set_default_timeout(5000)
            check_search(page, f'http://127.0.0.1:{server.server_port}/#/tasks/', reduced)
            page.close()
        browser.close()
        server.shutdown()
        print('Поиск заданий проверен с анимациями и без них')
