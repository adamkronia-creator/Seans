"""Настройки трёх разделов. Запуск после npm run build с Python Playwright и Chromium."""
from shutil import which

from playwright.sync_api import expect, sync_playwright

from browser_server import serve_dist


def check(page, base, night):
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    top = page.locator('.screen[data-layer=top]')
    prefs = top.locator('.prefs')
    active = top.locator('.swipe-pager__page:not([inert])')
    slider = prefs.get_by_role('slider', name='Размер текста')
    menu = prefs.get_by_role('button', name='Меню настроек')
    reset = prefs.get_by_role('menuitem', name='Сбросить')
    headings = {'tests': 'Настройка диагностики', 'tasks': 'Настройка практики', 'chats': 'Настройка чатов'}
    if night:
        page.add_init_script("if (location.protocol === 'http:') localStorage.setItem('seans-bg-color', 'white')")

    def visit(path):
        page.goto('about:blank')
        page.goto(base + path)

    def settings(scope):
        header = top.locator('[data-section-header]')
        gear = header.locator('.chats-header__settings')
        expect(gear).to_be_visible()
        expect(header.locator('.catalog-folders')).to_have_count(0)
        expect(header.locator('.chats-header__tools button')).to_have_count(2 if scope == 'chats' else 1)
        rect = header.bounding_box()
        left = header.locator('.chats-header__task-heading').bounding_box()
        right = gear.bounding_box()
        assert left['x'] == rect['x'] + 16
        assert rect['x'] + rect['width'] - right['x'] - right['width'] == 4
        if scope == 'chats':
            bell = header.get_by_role('button', name='События').bounding_box()
            assert left['x'] + left['width'] <= bell['x'] and bell['x'] + bell['width'] <= right['x']
        gear.click()
        expect(page).to_have_url(base + 'settings/' + scope)
        expect(slider).to_be_visible()
        expect(prefs.locator('h1')).to_have_text(headings[scope])
        expect(prefs.get_by_role('group', name='Тема приложения')).to_be_in_viewport(ratio=1)
        assert prefs.locator('.prefs-body').evaluate('el => el.scrollWidth <= el.clientWidth')
        assert prefs.locator('.prefs-card > h2').evaluate_all('''headings => headings.every(h =>
            h.nextElementSibling.getBoundingClientRect().top - h.getBoundingClientRect().bottom === 16
        )''')
        assert prefs.locator('.prefs-sample, .prefs-catalog').evaluate_all('''els => els.every(el => {
            const box = el.getBoundingClientRect(), card = el.closest('.prefs-card');
            const bounds = card.getBoundingClientRect();
            const controls = card.querySelector('.prefs-slider, .prefs-layout').getBoundingClientRect();
            const style = getComputedStyle(el);
            return box.left === bounds.left && box.right === bounds.right && box.bottom === bounds.bottom &&
                box.top - controls.bottom === 16 && style.padding === '16px';
        })''')
        if scope != 'chats':
            title = 'Формат отображения ' + ('практики' if scope == 'tasks' else 'диагностики')
            expect(prefs.locator('.prefs-format h2')).to_have_text(title)
            assert prefs.locator('.prefs-card > h2').evaluate_all(
                'els => new Set(els.map(el => getComputedStyle(el).font)).size === 1')
            expect(prefs.get_by_role('combobox')).to_have_count(0)
            expect(prefs.locator('.prefs-sample .test-wallpaper svg')).to_be_visible()
            expect(prefs.locator('.prefs-catalog .test-wallpaper svg')).to_be_visible()
        menu.click()
        expect(prefs.get_by_role('menuitem')).to_have_count(1)
        expect(reset).to_be_visible()
        page.keyboard.press('Escape')
        expect(menu).to_be_focused()
        expect(prefs.get_by_role('menu')).to_have_count(0)

    def back():
        prefs.get_by_role('button', name='Назад').click()
        expect(top.locator('.chats-header__settings')).to_be_visible()

    def check_avatars(size):
        expect(prefs.get_by_role('heading', name='Размер иконки')).to_be_visible()
        sample = prefs.locator('.prefs-list-sample')
        for diameter, delta in ((56, 0), (40, -2), (48, -1)):
            choice = prefs.get_by_role('button', name=f'{diameter} px', exact=True)
            choice.click()
            expect(choice).to_have_attribute('aria-pressed', 'true')
            expect(choice.locator('img')).to_have_css('width', f'{diameter}px')
            expect(choice.locator('img')).to_have_css('height', f'{diameter}px')
            expect(sample.locator('.avatar')).to_have_css('width', f'{diameter}px')
            expect(sample.locator('.chat-item__button')).to_have_css('padding', '0px')
            expect(sample.locator('.chat-item__name')).to_have_css('font-size', f'{size + delta}px')
            expect(sample.locator('.chat-item__preview')).to_have_css('font-size', f'{size + delta - 2}px')

    def check_tiles(columns):
        grid = active.locator('.catalog-test-tiles')
        expect(grid).to_be_visible()
        assert grid.evaluate("el => getComputedStyle(el).gridTemplateColumns.split(' ').length") == columns
        page.evaluate('document.fonts.ready')
        badges = grid.locator('.test-tile__badge')
        expect(badges.first).to_be_visible()
        # Область касания сердца выходит за капсулу. Измеряем текст и видимые края.
        assert badges.evaluate_all('''els => els.every(badge => {
            const label = badge.querySelector('.test-tile__label');
            const tile = badge.closest('.lib-card').getBoundingClientRect();
            const rect = badge.getBoundingClientRect();
            return label.scrollWidth <= label.clientWidth && rect.left >= tile.left && rect.right <= tile.right;
        })''')

    visit('tests/')
    # Устаревший выбор сортировки не должен менять порядок каталога.
    page.evaluate("localStorage.setItem('seans-settings-tests', JSON.stringify({sort:'alpha',layout:'cards'}))")
    page.reload()
    expect(active.locator('.lib-card[data-item]').first).to_have_attribute('data-item', 'smol')
    settings('tests')
    if night:
        prefs.get_by_role('button', name='Ночная').click()
    prefs.locator('.prefs-body').evaluate('el => el.scrollTop = 0')
    start = slider.bounding_box()['y']
    slider.press('End')
    expect(prefs.locator('.blank-question__prompt')).to_have_css('font-size', '22px')
    expect(prefs.locator('.blank-question__prompt')).to_have_css('line-height', '32px')
    expect(prefs.get_by_role('radio')).to_have_count(4)
    prefs.locator('.blank-answer').nth(1).click()
    expect(prefs.get_by_role('radio').nth(1)).to_be_checked()
    expect(prefs.locator('.prefs-layout button')).to_have_text(['Список', 'Плитка', 'Лента'])
    expect(prefs.locator('.prefs-format .lib-card__cover')).to_be_visible()
    expect(prefs.locator('.prefs-format .lib-card')).to_have_css('border-bottom-left-radius', '0px')
    expect(prefs.locator('.prefs-format .lib-card__fact-list svg').first).to_be_visible()
    expect(prefs.locator('.prefs-format .lib-card__favorite')).to_have_count(0)
    expect(prefs.get_by_role('heading', name='Дополнительно')).to_be_visible()
    assert slider.bounding_box()['y'] == start
    expect(prefs.get_by_role('button', name='Увеличить текст')).to_be_disabled()
    prefs.get_by_role('button', name='Список', exact=True).click()
    check_avatars(22)
    prefs.get_by_role('switch', name='Показывать описания').click()
    expect(prefs.locator('.prefs-list-sample .chat-item__preview')).to_have_count(0)
    back()
    page.reload()
    listing = active.locator('.catalog-list')
    expect(listing.locator('.avatar').first).to_have_css('width', '48px')
    expect(listing.locator('.test-card__title').first).to_have_css('font-size', '21px')
    expect(listing.locator('.test-card__description')).to_have_count(0)
    expect(listing.locator('.lib-card').first).to_have_attribute('data-item', 'smol')
    visit('tests/gad7')
    expect(top.locator('[data-feed-part] p').first).to_have_css('font-size', '22px')
    expect(top.locator('.test-feed__links')).to_be_visible()
    assert top.locator('.test-feed__links').evaluate('el => el.scrollWidth <= el.clientWidth')

    visit('tasks/')
    expect(active.locator('.catalog-cards').first).to_be_visible()
    settings('tasks')
    expect(slider).to_have_value('16')
    expect(prefs.locator('.tf-entry-panel__title')).to_have_text('Шаг поддержки')
    prefs.get_by_role('button', name='Список', exact=True).click()
    expect(prefs.locator('.prefs-list-sample .avatar')).to_have_css('width', '56px')
    check_avatars(16)
    prefs.get_by_role('button', name='Плитка', exact=True).click()
    expect(prefs.locator('.prefs-list-sample')).to_have_count(0)
    columns = prefs.get_by_role('group', name='Количество рядов')
    expect(columns.get_by_role('button', name='3')).to_have_attribute('aria-pressed', 'true')
    expect(prefs.locator('.prefs-format .test-tile')).to_have_count(3)
    expect(columns.get_by_role('button')).to_have_text(['', ''])
    expect(prefs.locator('.prefs-format .lib-card__favorite')).to_have_count(0)
    expect(prefs.get_by_role('switch')).to_have_count(0)
    slider.press('End')
    expect(prefs.locator('.tf-hint').first).to_have_css('font-size', '22px')
    prefs.locator('[data-option=folders]').click()
    expect(top.get_by_role('heading', name='Настройка сборников')).to_be_visible()
    top.get_by_role('button', name='Назад').click()
    back()
    check_tiles(3)
    settings('tasks')
    columns.get_by_role('button', name='2').click()
    expect(prefs.locator('.prefs-format .test-tile')).to_have_count(2)
    back()
    page.reload()
    check_tiles(2)
    visit('tasks/smer')
    expect(top.locator('.ts-row__label').first).to_have_css('font-size', '22px')
    assert top.locator('.ts-row__label').evaluate_all('els => els.every(el => el.scrollWidth <= el.clientWidth)')

    visit('')
    settings('chats')
    expect(slider).to_have_value('16')
    slider.press('End')
    expect(prefs.locator('.prefs-sample--chat')).to_have_css('font-size', '22px')
    assert prefs.locator('.prefs-body').evaluate('el => el.scrollWidth <= el.clientWidth')
    slider.press('Home')
    expect(prefs.get_by_role('button', name='Уменьшить текст')).to_be_disabled()
    slider.press('ArrowRight')
    slider.press('ArrowRight')
    prefs.get_by_role('button', name='Увеличить текст').click()
    prefs.get_by_role('switch', name='Текст сообщений').click()
    prefs.get_by_role('switch', name='Сначала непрочитанные').click()
    back()
    chat_list = active.locator('.messages__rows')
    expect(chat_list.locator('.chat-item__name').first).to_have_css('font-size', '17px')
    expect(chat_list.locator('.chat-item__preview')).to_have_count(0)
    expect(chat_list.locator('.chat-item').first).to_contain_text('Избранное')
    expect(chat_list.locator('[data-chat]').first.locator('.badge')).to_be_visible()
    visit('chat/maxim')
    expect(top.locator('.bubble').first).to_have_css('font-size', '17px')
    expect(top.locator('.composer__input').first).to_have_css('font-size', '17px')
    expect(top.locator('.bubble').first).to_have_css('line-height', '24px')

    # Изменения в другой вкладке применяются сразу. Сброс не затрагивает другие разделы и общую тему.
    other = page.context.new_page()
    other.goto(base + 'settings/chats')
    other.get_by_role('slider').press('Home')
    expect(top.locator('.bubble').first).to_have_css('font-size', '14px')
    other.close()
    visit('settings/tests')
    menu.click()
    reset.click()
    page.get_by_role('dialog').get_by_role('button', name='Сбросить').click()
    expect(slider).to_have_value('16')
    expect(prefs.get_by_role('button', name='Лента')).to_have_attribute('aria-pressed', 'true')
    prefs.get_by_role('button', name='Список', exact=True).click()
    expect(prefs.locator('.prefs-list-sample .avatar')).to_have_css('width', '56px')
    prefs.get_by_role('button', name='Плитка', exact=True).click()
    expect(columns.get_by_role('button', name='3')).to_have_attribute('aria-pressed', 'true')
    expect(page.locator('html')).to_have_attribute('data-ink', 'light' if night else 'dark')
    back()
    expect(page).to_have_url(base + 'tests/')
    check_tiles(3)
    visit('tasks/')
    check_tiles(2)
    visit('')
    expect(chat_list.locator('.chat-item__name').first).to_have_css('font-size', '14px')
    expect(chat_list.locator('.chat-item__preview')).to_have_count(0)

    # В ленте у каждого материала своя панорама без обрезки.
    for scope in ('tests', 'tasks'):
        visit(scope + '/')
        settings(scope)
        prefs.get_by_role('button', name='Лента').click()
        back()
        page.reload()
        covers = active.locator('[data-material-feed=feed] .lib-card__cover')
        expect(covers.first).to_be_visible()
        dimensions = covers.evaluate_all('''async imgs => Promise.all(imgs.map(async img => {
            img.loading = 'eager';
            await img.decode();
            return [img.src, img.naturalWidth, img.naturalHeight, img.width, img.height];
        }))''')
        assert len({url for url, *_ in dimensions}) == 12
        assert all(w == 960 and h == 317 and abs(width * h / w - height) < 1 for _, w, h, width, height in dimensions)
        settings(scope)
        expect(prefs.get_by_role('button', name='Лента')).to_have_attribute('aria-pressed', 'true')
        expect(prefs.get_by_role('button', name='Карточки')).to_have_count(0)
    assert not errors, errors


if __name__ == '__main__':
    with serve_dist() as server, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=which('chromium'))
        for width, night in ((320, True), (390, False)):
            context = browser.new_context(viewport={'width': width, 'height': 720}, reduced_motion='reduce')
            page = context.new_page()
            page.set_default_timeout(5000)
            check(page, f'http://127.0.0.1:{server.server_port}/#/', night)
            context.close()
        browser.close()
        print('OK — вид каталогов, размер текста, приватность чатов и независимый сброс настроек')
