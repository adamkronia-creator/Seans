"""Проверка светлого поиска на локальной сборке. Запуск после npm run build с Python Playwright и Chromium."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from itertools import product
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


def check_sticky_tabs(page, listing, first):
    field = listing.locator('.list-search .search-field')
    tabs = listing.locator('.screen-header__chips')
    expect(tabs).to_be_visible()
    expect(field.locator('input')).to_be_visible()
    expect(listing.locator('.sticky-tabs')).to_have_css('position', 'sticky')
    controls = [field, tabs, first]
    initial = [node.bounding_box()['y'] for node in controls]
    box, area = tabs.bounding_box(), listing.bounding_box()
    assert abs(box['x'] - area['x'] - 16) < 1 and abs(area['width'] - box['width'] - 32) < 1
    assert box['height'] == 48
    # Над и под видимой заливкой касание по-прежнему попадает в кнопку.
    assert tabs.locator('.chip').first.evaluate("""el => {
        const {x, y, width, height} = el.getBoundingClientRect();
        return [-7, height + 7].every(dy => el.contains(document.elementFromPoint(x + width / 2, y + dy)));
    }""")
    expect(tabs).to_have_css('column-gap', '8px')
    expect(tabs.locator('.chip').first).to_have_css('height', '32px')
    content = first.locator('.chat-item__body').first if first.evaluate("el => el.matches('.messages__rows')") else first
    assert abs(content.bounding_box()['y'] - initial[1] - box['height'] - 16) < 1

    # Прокрутка начинается прямо над чипсом. До шапки все три элемента идут вместе.
    page.mouse.move(tabs.bounding_box()['x'] + 40, initial[1] + 20)
    page.mouse.wheel(0, 24)
    page.wait_for_function('el => el.scrollTop === 24', arg=listing.element_handle())
    for node, y in zip(controls, initial):
        assert abs(y - node.bounding_box()['y'] - 24) < 1

    # После закрепления поиск уезжает дальше, ряд гаснет и возвращается на том же месте.
    listing.evaluate('el => el.scrollTop = 140')
    expect(tabs).to_have_css('opacity', '0')
    expect(tabs).to_have_css('pointer-events', 'none')
    assert field.bounding_box()['y'] < 0
    pinned = initial[0] - (box['height'] - 40) / 2
    assert tabs.bounding_box()['y'] == pinned
    listing.evaluate('el => el.scrollTop = 160')
    expect(tabs).to_have_css('opacity', '1')
    assert tabs.bounding_box()['y'] == pinned
    # Сквозь верхние пиксели списка не должен проступать белый фон.
    expect(listing).to_have_css('mask-image', 'none')

    # На обратном пути нет скачка в точке открепления.
    distance = initial[1] - pinned
    for top in (distance + 1, distance, distance - 1, 0):
        listing.evaluate('(el, y) => el.scrollTop = y', top)
        assert tabs.bounding_box()['y'] == max(pinned, initial[1] - top)
    return tabs


def check_catalog(page, url):
    page.goto(url)
    catalog = page.locator('.catalog-library')
    listing = catalog.locator('.library-page__body .swipe-pager__page:not([inert]) > .library-page__page')

    def layout(label):
        catalog.locator('.chats-header__settings').click()
        page.get_by_role('group', name='Формат отображения').get_by_role('button', name=label, exact=True).click()
        page.locator('.prefs-header').get_by_role('button', name='Назад').click()
        expect(page).to_have_url(url)
        expect(page.locator('.prefs')).to_have_count(0)
        expect(catalog.locator('.chats-header__settings')).to_be_visible()

    tiles = listing.locator('.test-tile')
    expect(listing.locator('.test-card').first).to_be_visible()
    page.evaluate('document.fonts.ready')

    tabs = check_sticky_tabs(page, listing, listing.locator('.lib-card[data-item]').first)

    # Проверяем координату материала, а не только scrollTop. Расчётная высота
    # скрытых карточек могла сдвинуть конец ленты после смены вида.
    listing.evaluate('el => el.scrollTop = el.scrollHeight')
    last = listing.locator('.lib-card[data-item]').last
    expect(last).to_be_in_viewport()
    bottom = last.bounding_box()['y']
    for mode in ('Плитка', 'Список', 'Лента'):
        layout(mode)
        expect(catalog.locator('.catalog-transition')).to_have_count(0)
    assert abs(last.bounding_box()['y'] - bottom) < 1

    listing.evaluate('el => el.scrollTop = 0')
    tabs.locator('.chip').get_by_text('Избранное', exact=True).click()
    layout('Плитка')
    expect(tiles.first).to_be_in_viewport(ratio=1)
    expect(catalog.locator('.catalog-transition')).to_have_count(0)
    count = tiles.count()
    assert count >= 2
    assert listing.evaluate("""el => [...el.querySelectorAll('.lib-card[data-item]')].every(row => {
        const label = row.querySelector('.test-tile__badge').getBoundingClientRect();
        const title = row.querySelector('.test-tile__label');
        const heart = row.querySelector('.test-tile__badge .lib-card__favorite').getBoundingClientRect();
        return title.scrollWidth <= title.clientWidth && title.getBoundingClientRect().right < heart.left &&
            heart.right < label.right && heart.top >= label.top && heart.bottom <= label.bottom;
    })""")

    # Отпускание после удержания не открывает материал, второе нажатие срабатывает сразу.
    tiles.first.click(trial=True)
    box = tiles.first.bounding_box()
    page.mouse.move(box['x'] + 24, box['y'] + box['height'] / 2)
    page.mouse.down()
    expect(catalog.locator('.library-selection__title .badge')).to_have_text('1')
    page.mouse.up()
    tiles.nth(1).click()
    expect(catalog.locator('.library-selection__title .badge')).to_have_text('2')

    assert catalog.locator('.chats-header__top--select button').evaluate_all("""buttons =>
        buttons.length > 1 && buttons.every(b => getComputedStyle(b).backgroundColor === 'rgba(0, 0, 0, 0)')""")
    shadow = catalog.locator('.library-send button').evaluate('el => getComputedStyle(el).boxShadow')
    assert shadow != 'none'

    # Поиск временно управляет панелью действий, выбор восстанавливается после закрытия.
    def chip_style(row):
        return row.evaluate('''el => {
            const active = getComputedStyle(el.querySelector('.chip--active'));
            const inactive = getComputedStyle(el.querySelector('.chip:not(.chip--active)'));
            return [getComputedStyle(el).backgroundColor, getComputedStyle(el.querySelector('.chips-pill')).backgroundColor,
                    active.color, inactive.color, active.height, active.font];
        }''')

    field = catalog.locator('.catalog-search input')
    colors = chip_style(tabs)
    field.click()
    expect(catalog.locator('.hub-tabs .chip--active')).to_be_visible()
    expect(field).to_be_focused()
    assert chip_style(catalog.locator('.hub-tabs')) == colors
    results = catalog.locator('.swipe-pager__page:not([inert]) .hub-results')
    expect(catalog.locator('.chats-header h1')).to_have_text('Поиск')
    expect(catalog.locator('.chats-header__settings')).to_be_visible()
    expect(catalog.locator('.search-hub .settings-actions button').last).to_have_css('box-shadow', shadow)
    chips = results.locator('.hub-tabs')
    expect(chips).to_be_visible()
    expect(results.locator('.hub-row').first).to_have_css('column-gap', '12px')
    expect(results.locator('.hub-matches')).to_have_css('row-gap', '16px')
    # Отсчитываем от видимой границы капсулы, внутри области нажатия есть 4 px.
    topics = results.get_by_text('Темы', exact=True)
    topics.evaluate('el => Promise.allSettled(el.getAnimations().map(a => a.finished))')
    y = chips.bounding_box()['y']
    gap = topics.bounding_box()['y'] - y - 44
    assert abs(gap - 16) < 1, gap
    # На высоком экране все недавние материалы могут помещаться без прокрутки.
    catalog.locator('.search-hub .filter-dock button[aria-label^="Показать"]').click()
    expect(results.get_by_text('Найдено')).to_be_visible()
    page.mouse.move(chips.bounding_box()['x'] + 32, y + 24)
    page.mouse.wheel(0, 24)
    page.wait_for_function('el => el.scrollTop === 24', arg=results.element_handle(), timeout=3000)
    assert chips.bounding_box()['y'] == y - 24
    expect(catalog.locator('.floating-search')).to_have_attribute('data-scrolled', '')
    results.evaluate('el => el.scrollTop = 0')
    expect(catalog.locator('.floating-search')).not_to_have_attribute('data-scrolled', '')
    # Список продолжается за кнопками, как при выборе карточки в библиотеке.
    expect(results).to_have_css('mask-image', 'none')
    assert results.evaluate('''list => {
        const actions = list.closest('.search-hub').querySelector('.settings-actions');
        return list.getBoundingClientRect().bottom >= actions.getBoundingClientRect().bottom;
    }'''), results.bounding_box()
    field.fill('тревога')
    expect(catalog.locator('.library-send')).to_be_hidden()
    catalog.locator('.search-hub .filter-dock button[aria-label^="Показать"]').click()
    catalog.locator('.search-field__back').click()
    expect(catalog.locator('.library-selection__title .badge')).to_have_text('2')
    expect(catalog.locator('.library-send')).to_be_visible()
    catalog.get_by_role('button', name='Убрать из избранного', exact=True).click()
    expect(listing.locator('.lib-card[data-item]')).to_have_count(count - 2)
    expect(catalog.locator('.library-selection__title')).to_have_count(0)
    toast = catalog.locator('.test-settings__toast')
    expect(toast).to_contain_text('Убрано из избранного: 2')
    toast.evaluate('el => Promise.all(el.getAnimations().map(a => a.finished))')
    box = toast.bounding_box()
    assert box['y'] + box['height'] <= page.locator('.tabbar__create').first.bounding_box()['y']


def check_search(page, url, reduced, kind):
    topic = 'Депрессия' if kind == 'test' else 'Тревога'
    page.goto(url)
    field = page.locator('.catalog-search input').first
    field.click()
    hub = page.locator(f'[data-library-search="{kind}"] .search-hub')
    listing = hub.locator('.swipe-pager__page:not([inert]) .hub-results')
    matches = listing.locator('.library-match')
    actions = hub.locator('.settings-actions')
    tabs = hub.locator('.hub-tabs')
    expect(listing.get_by_text('Недавние')).to_be_visible()
    page.evaluate('document.fonts.ready')

    field.blur()
    field.click()
    keyboard(page, 320)
    expect(listing.get_by_text('Недавние')).to_be_visible()
    keyboard(page)

    if kind == 'test':
        buttons = tabs.locator('button')
        expect(buttons).to_have_text(['Все', 'До 5 мин.', '5–15 мин.', 'Больше 15 мин.'])
        buttons.nth(1).click()
        expect(matches).to_have_count(6)
        expect(actions.locator('.badge')).to_have_text('6')
        buttons.first.click()
        expect(listing.get_by_text('Недавние')).to_be_visible()

    heart = matches.first.locator('.lib-card__favorite')
    pressed = heart.get_attribute('aria-pressed')
    heart.click()
    expect(heart).not_to_have_attribute('aria-pressed', pressed)
    heart.click()
    expect(heart).to_have_attribute('aria-pressed', pressed)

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
    expect(groups.locator('h2 svg')).to_have_count(groups.count())
    sheet.evaluate('e => Promise.all(e.getAnimations({subtree:true}).map(a => a.finished.catch(()=>{})))')
    assert abs(sheet.bounding_box()['y'] - tabs.bounding_box()['y'] - 4) < 1
    positions = 'els => els.map(el => el.offsetTop)'
    before = groups.evaluate_all(positions)
    groups.first.locator('button').first.click()
    expect(groups.first.locator('[aria-pressed=true]')).to_have_count(1)
    assert groups.evaluate_all(positions) == before
    page.get_by_role('button', name='Готово', exact=True).click()
    selected = listing.locator('.library-filter-picked button').first
    expect(selected).to_have_text(topic)
    selected.click()
    expect(listing.locator('.library-filter-options')).to_be_visible()
    if reduced:
        assert not listing.evaluate('el => el.getAnimations({subtree:true}).length')
    field.click()
    expect(listing.locator('.library-filter-options')).to_be_visible()
    field.blur()
    page.go_back()
    expect(listing.locator('.library-filter-options')).to_have_count(0)
    expect(selected).to_have_text(topic)
    actions.get_by_text('Сбросить').click()
    expect(listing.get_by_text('Недавние')).to_be_visible()

    # Выбор другой строки не открывает материал. Отмена сохраняет обе записи.
    matches.first.locator('.hub-row').click(button='right')
    expect(actions.get_by_text('Удалить')).to_be_visible()
    matches.nth(1).locator('.hub-row').click()
    expect(matches.nth(1)).to_have_attribute('data-selected', 'true')
    actions.get_by_text('Отмена').click()
    expect(listing.locator('.library-match[data-selected]')).to_have_count(0)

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

    # В конце выдачи поле скрыто, капсула закреплена под шапкой.
    page.wait_for_function("() => document.querySelector('.floating-search').hasAttribute('data-scrolled')")
    header = page.locator('.chats-header').first.bounding_box()
    assert abs(tabs.bounding_box()['y'] - header['y'] - header['height'] - 4) < 1
    listing.evaluate('el => el.scrollTop = 0')
    expect(page.locator('.floating-search').first).not_to_have_attribute('data-scrolled', '')
    fixed = bounds()
    field.click()
    expect(listing.get_by_text('Найдено')).to_be_visible()
    for height in [page.viewport_size['height'] - 90, 350, 320]:
        keyboard(page, height)
        assert bounds() == fixed
    listing.evaluate('e => e.scrollTop = e.scrollHeight')
    row = matches.last.bounding_box()
    assert abs(row['y'] + row['height'] + 16 - 320) < 1

    field.fill('PHQ-9' if kind == 'test' else 'пирог')
    expect(matches.first).to_contain_text('Опросник депрессивного состояния' if kind == 'test' else 'Пирог ответственности')
    assert bounds()[:3] == fixed[:3]
    assert actions.bounding_box() == fixed[-1]
    keyboard(page)
    # В конце прокрутки последняя строка остаётся в 16 px над действиями.
    reserve = page.viewport_size['height'] - actions.bounding_box()['y'] + 16
    expect(listing).to_have_css('padding-bottom', f'{reserve:g}px')


if __name__ == '__main__':
    dist = Path(__file__).resolve().parents[1] / 'dist'
    handler = partial(StaticFiles, directory=str(dist))
    with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(executable_path=which('chromium'))
        devices = [(320, 480, True), (390, 844, False)]
        for kind, (width, height, reduced) in product(('task', 'test'), devices):
            page = browser.new_page(viewport={'width': width, 'height': height}, has_touch=True,
                                    color_scheme='light', reduced_motion='reduce' if reduced else 'no-preference')
            page.set_default_timeout(5000)
            url = f'http://127.0.0.1:{server.server_port}/#/{kind}s/'
            check_search(page, url, reduced, kind)
            page.goto('about:blank')
            page.add_init_script("localStorage.setItem('seans-bg-color', 'white')")
            check_catalog(page, url)
            if kind == 'test':
                page.goto('about:blank')
                page.goto(f'http://127.0.0.1:{server.server_port}/#/')
                dialogs = page.locator('.messages--dialogs .swipe-pager__page:not([inert]) > .messages__list')
                check_sticky_tabs(page, dialogs, dialogs.locator('.messages__rows'))
            page.close()
        browser.close()
        server.shutdown()
        print('Библиотеки заданий и тестов и поиск проверены с анимациями и без них')
