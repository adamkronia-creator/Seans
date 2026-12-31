"""Размеры и безопасные зоны в обеих темах. Запуск после npm run build."""
from shutil import which

from playwright.sync_api import expect, sync_playwright

from browser_server import serve_dist


def check_reading_sizes(page, base):
    # Ползунок меняет кегль с шагом в пиксель. В соседней вкладке наблюдаем
    # реальные строки списка с короткими и длинными превью.
    settings = page.context.new_page()
    settings.goto(base + 'settings/chats')
    slider = settings.get_by_role('slider')
    rows = page.locator('.swipe-pager__page:not([inert]) .messages__rows .chat-item')
    for size in range(14, 23):
        slider.press('Home' if size == 14 else 'ArrowRight')
        expect(rows.first.locator('.chat-item__name')).to_have_css('font-size', f'{size}px')
        metrics = rows.evaluate_all("""items => items.map(item => {
            const leading = selector => parseFloat(getComputedStyle(item.querySelector(selector)).lineHeight);
            return [item.getBoundingClientRect().height, leading('.chat-item__name'), leading('.chat-item__preview')];
        })""")
        assert len(set(map(tuple, metrics))) == 1, (size, metrics)
        height, title, preview = metrics[0]
        assert height % 8 == title % 4 == preview % 4 == 0, (size, metrics)
    settings.close()


def check_row_alignment(rows):
    metrics = rows.evaluate_all("""rows => rows.map(row => {
        const box = selector => row.querySelector(selector)?.getBoundingClientRect();
        const center = el => el.top + el.height / 2;
        const name = box('.chat-item__name'), time = box('.chat-item__time');
        const preview = box('.chat-item__preview'), badge = box('.badge');
        return [time && center(time) - center(name), badge && [
            center(badge) - center(preview), preview.top - name.bottom, preview.height
        ]];
    })""")
    assert {time for time, _ in metrics if time is not None} == {0}, metrics
    return {tuple(badge) for _, badge in metrics if badge is not None}


def check_list_sizes(page, base, theme):
    page.set_viewport_size(dict(width=320, height=720))
    page.add_init_script(f"""
        localStorage.setItem('seans-bg-color', 'white');
        localStorage.setItem('seans-theme', '{theme}');
        for (const section of ['tests', 'tasks'])
            localStorage.setItem('seans-settings-' + section, JSON.stringify({{layout: 'list'}}));
    """)
    screen = page.locator('.screen[data-layer=top]')

    def check_row(row, size, main, secondary, avatar='.avatar',
                  title='.chat-item__name', preview='.chat-item__preview'):
        expect(row).to_be_visible()
        icon = row.locator(avatar)
        heading = row.locator(title)
        caption = row.locator(preview).first
        expect(heading).to_have_css('font-size', f'{main}px')
        expect(caption).to_have_css('font-size', f'{secondary}px')
        picture = icon.bounding_box()
        assert picture['width'] == picture['height'] == size, picture
        assert heading.bounding_box()['x'] == caption.bounding_box()['x'] == picture['x'] + size + 12
        return row.bounding_box(), picture, heading.bounding_box()['y'], caption.bounding_box()['y']

    page.goto(base)
    first = screen.locator('.messages__rows .chat-item').first
    reference = check_row(first, 56, 16, 14)
    assert screen.evaluate("""screen => {
        const color = (selector, pseudo) => getComputedStyle(screen.querySelector(selector), pseudo).backgroundColor;
        const background = color('.messages__list');
        return color('.chats-header', '::before') === background &&
            color('.tabbar', '::before') === background;
    }""")
    page.set_viewport_size(dict(width=390, height=720))
    page.evaluate('document.fonts.ready')
    rows = screen.locator('.swipe-pager__page:not([inert]) .messages__rows .chat-item')
    assert check_row_alignment(rows) == {(0, 4, 20), (0, 4, 40)}
    page.set_viewport_size(dict(width=320, height=720))
    screen.locator('.list-search input').first.fill('а')
    check_row(screen.locator('.hub-row').first, 40, 14, 12, '.hub-picture', '.hub-caption strong', '.hub-caption > span')

    for catalog in ['tests/', 'tasks/']:
        page.goto('about:blank')
        page.goto(base + catalog)
        listing = screen.locator('.swipe-pager__page:not([inert]) .catalog-list')
        row = listing.locator('.chat-item').first
        assert check_row(row, 56, 16, 14) == reference
        expect(row.locator('.avatar')).to_have_css('border-radius', '999px')
        item = listing.locator('.chat-item:has(.lib-card__favorite[aria-pressed=true])').first
        item_id = item.get_attribute('data-item')
        item = listing.locator(f'[data-item="{item_id}"]')
        heart = item.locator('.chat-item__title .lib-card__favorite')
        assert heart.bounding_box()['x'] + 16 <= 320 - 16
        heart.click()
        expect(heart).to_have_attribute('aria-pressed', 'false')
        expect(heart).to_be_visible()
        expect(heart).to_have_css('pointer-events', 'auto')
        item.locator('.catalog-row__open').click(button='right')
        screen.get_by_role('button', name='Добавить в избранное', exact=True).click()
        expect(heart).to_have_attribute('aria-pressed', 'true')
        screen.get_by_role('button', name='Закрепить', exact=True).click()
        expect(item.locator('.chat-item__title [aria-label="Закреплено"]')).to_be_visible()
        screen.get_by_role('button', name='Отменить выбор').click()

        # На узком экране отметки не перекрывают друг друга и не открывают материал.
        for mode in ('Плитка', 'Лента', 'Список'):
            screen.locator('.chats-header__settings').click()
            screen.locator('.prefs-layout').get_by_role('button', name=mode, exact=True).click()
            screen.locator('.prefs-header').get_by_role('button', name='Назад').click()
            current = screen.locator(f'.swipe-pager__page:not([inert]) .lib-card[data-item="{item_id}"]')
            pin = current.locator('.task-pin')
            favorite = current.locator('.lib-card__favorite')
            expect(pin).to_be_visible()
            expect(favorite).to_have_attribute('aria-pressed', 'true')
            left, right = pin.bounding_box(), favorite.bounding_box()
            if mode == 'Плитка':
                assert left['y'] + left['height'] <= right['y']
                assert current.evaluate('''tile => {
                    const box = tile.getBoundingClientRect();
                    const pin = tile.querySelector('.task-pin').getBoundingClientRect();
                    const label = tile.querySelector('.test-tile__badge').getBoundingClientRect();
                    const title = tile.querySelector('.test-tile__label').getBoundingClientRect();
                    const heart = tile.querySelector('.test-tile__badge .lib-card__favorite').getBoundingClientRect();
                    return [pin.left - box.left, box.bottom - label.bottom].every(gap => Math.abs(gap - 8) < 1)
                        && Math.abs(heart.left - title.right - heart.width * .25) < 1
                        && Math.abs(heart.top + heart.height / 2 - label.top - label.height / 2) < 1;
                }''')
            else:
                expect(current.locator('.lib-card__marks .lib-card__favorite')).to_be_visible()
                assert left['width'] == right['width']
                assert abs(right['x'] - left['x'] - left['width'] * 1.25) < 1
            favorite.click()
            if mode == 'Список':
                expect(favorite).to_have_attribute('aria-pressed', 'false')
                favorite.click()
            else:
                expect(favorite).to_have_count(0)
                current.locator('.test-tile, .catalog-row__open').click(button='right')
                screen.get_by_role('button', name='Добавить в избранное', exact=True).click()
                screen.get_by_role('button', name='Отменить выбор').click()
            expect(favorite).to_have_attribute('aria-pressed', 'true')

        item.locator('.catalog-row__open').click()
        expect(screen.locator('.material-heading')).to_be_visible()

    page.goto('about:blank')
    page.goto(base + 'chat/maxim')
    screen.get_by_role('button', name='Меню чата').click()
    screen.locator('.chip-menu__item').filter(has_text='Заметки').click()
    check_row(screen.locator('.cf-row').first, 48, 15, 13, '.cf-icon')
    check_row_alignment(screen.locator('.cf-row'))
    assert screen.evaluate("""screen => {
        const color = selector => getComputedStyle(screen.querySelector(selector), '::before').backgroundColor;
        return color('.chat__header') === color('.composer');
    }""")
    page.close()


def check_capsule(filters, theme):
    # Контур идёт по видимой заливке, а не по внешнему краю области касания.
    edge = 'rgba(255, 255, 255, 0.05)' if theme == 'night' else 'rgba(0, 0, 0, 0.04)'
    expect(filters).to_have_css('outline-style', 'none')
    expect(filters.locator('.chip').first).to_be_visible()
    assert filters.evaluate("""(row, edge) => {
        const box = row.getBoundingClientRect();
        const chip = row.querySelector('.chip').getBoundingClientRect();
        const style = getComputedStyle(row);
        const fill = parseFloat(style.maskSize);
        const dialogs = row.closest('.messages--dialogs');
        if (dialogs) {
            const frame = getComputedStyle(row.closest('.chats-header'), '::after');
            if (!frame.boxShadow.includes(edge) || frame.height !== '40px' || fill !== 32) return false;
        } else if (!style.backgroundImage.includes(edge) || fill !== 40) return false;
        return box.height === 48 && chip.height === 32 && chip.left - box.left === 4 &&
            chip.top - box.top === 8 && box.bottom - chip.bottom === 8;
    }""", edge)


def check_actions(screen, scroller):
    # Между кнопками можно начать прокрутку. Внешний контейнер не накрывает список.
    row = screen.locator('.settings-actions')
    expect(row).to_have_css('background-color', 'rgba(0, 0, 0, 0)')
    expect(row).to_have_css('background-image', 'none')
    expect(row).to_have_css('pointer-events', 'none')
    expect(scroller).to_have_css('mask-image', 'none')
    expect(scroller).to_have_css('clip-path', 'none')
    left, right = [button.bounding_box() for button in row.locator('button').all()]
    center = screen.locator('.tabbar__create').bounding_box()
    area = screen.bounding_box()
    assert center['width'] == center['height'] == 56
    assert center['x'] + 28 == area['x'] + area['width'] / 2
    assert left['height'] == right['height'] == 48 and left['width'] == right['width']
    assert left['y'] == right['y'] == center['y'] - 56
    assert left['x'] == area['x'] + 16 and right['x'] + right['width'] == area['x'] + area['width'] - 16
    assert scroller.evaluate("""(list, point) => {
        const {x, y} = point;
        return list.contains(document.elementFromPoint(x, y));
    }""", dict(x=center['x'] + 28, y=left['y'] + 24))


def check_wallpaper(page, base, theme):
    page.add_init_script(f"localStorage.setItem('seans-theme', '{theme}')")
    page.set_viewport_size(dict(width=375, height=800))
    for route in ['', 'tests/']:
        page.goto(base + route)
        expect(page.locator('html')).not_to_have_attribute('data-bg', 'white')
        check_capsule(page.locator('.screen[data-layer=top] .screen-header__chips').first, theme)
    screen = page.locator('.screen[data-layer=top]')
    page.goto(base + 'new/group/info')
    expect(screen.locator('.tabbar__create')).to_have_attribute('aria-label', 'Создать')
    check_actions(screen, screen.locator('.fp__scroll'))
    page.goto(base + 'profile/edit')
    expect(screen.locator('.tabbar__create')).to_have_attribute('aria-label', 'Готово')
    expect(screen.locator('.tabbar')).to_be_visible()
    page.close()


def check(page, base, theme):
    page.add_init_script(f"""
        localStorage.setItem('seans-bg-color', 'white');
        localStorage.setItem('seans-theme', '{theme}');
    """)
    page.goto(base)
    screen = page.locator('.screen[data-layer=top]')
    gear = screen.get_by_role('button', name='Настройки чатов')
    expect(gear).to_be_visible()
    expect(page.locator('html')).to_have_attribute('data-ink', 'light' if theme == 'night' else 'dark')
    page.evaluate('document.fonts.ready')

    def check_back(header, safe_top):
        expect(header).to_be_visible()
        rect = header.bounding_box()
        assert rect['y'] == 0 and rect['height'] == safe_top + 56, rect
        back = header.get_by_role('button', name='Назад')
        expect(back).to_have_css('width', '48px')
        expect(back).to_have_css('height', '48px')
        icon = back.locator('svg').bounding_box()
        assert icon['width'] == icon['height'] == 24 and icon['y'] == safe_top + 16, icon

    # Меняем размеры без перезагрузки. Вырезы специально не кратны шагу сетки.
    for width, height, top, right, bottom, left in [
        (320, 568, 0, 0, 0, 0), (390, 844, 47, 0, 34, 0),
        (520, 360, 0, 13, 21, 47), (844, 390, 0, 47, 21, 47),
    ]:
        page.set_viewport_size(dict(width=width, height=height))
        page.evaluate("""insets => {
            for (const [side, value] of Object.entries(insets))
                document.documentElement.style.setProperty('--safe-' + side, value + 'px')
        }""", dict(top=top, right=right, bottom=bottom, left=left))
        column = min(480, width - left - right)
        x = left + (width - left - right - column) / 2
        assert screen.bounding_box() == dict(x=x, y=0, width=column, height=height)
        assert screen.locator('.chats-header__top').bounding_box()['y'] == top
        search = screen.locator('.list-search .search-field').first.bounding_box()
        assert search == dict(x=x + 16, y=top + 64, width=column - 32, height=48), search
        rows = screen.locator('.messages__rows .chat-item')
        assert rows.count() > 2
        assert [rows.nth(i).bounding_box()['height'] for i in range(3)] == [80] * 3
        avatar = rows.first.locator('.avatar').bounding_box()
        assert avatar['x'] == x + 16 and avatar['height'] == avatar['width'] == 56
        expect(rows.first.locator('.chat-item__name')).to_have_css('line-height', '20px')
        assert screen.locator('.tabbar').bounding_box() == dict(
            x=x, y=height - bottom - 72, width=column, height=72 + bottom)
        labels = screen.locator('.tabbar__label')
        expect(labels).to_have_text(['Задания', 'Диагностика', 'Чаты', 'Профиль'])
        assert labels.evaluate_all("""labels => labels.every(label => {
            const button = label.closest('button').getBoundingClientRect();
            const text = label.getBoundingClientRect();
            return button.width >= 48 && button.height >= 48 && text.left >= button.left &&
                text.right <= button.right && text.bottom <= button.bottom;
        })""")
        action = screen.locator('.tabbar__create').bounding_box()
        assert action['y'] == height - bottom - 72 and action['width'] == action['height'] == 56
        gear.click()
        prefs = screen.locator('.prefs')
        check_back(prefs.locator('.prefs-header'), top)
        card = prefs.locator('.prefs-card').first.bounding_box()
        assert card['x'] == x + 16 and card['width'] == column - 32, card
        prefs.get_by_role('button', name='Меню настроек').click()
        reset = prefs.get_by_role('menuitem', name='Сбросить')
        expect(reset).to_be_visible()
        rect = reset.bounding_box()
        assert x <= rect['x'] and rect['x'] + rect['width'] <= x + column, rect
        reset.click()
        sheet = page.get_by_role('dialog', name='Сбросить настройки?')
        button = sheet.get_by_role('button', name='Отмена')
        expect(button).to_be_visible()
        expect(button).to_have_css('border-radius', '999px')
        rect = sheet.bounding_box()
        assert rect['x'] == x and rect['width'] == column and rect['y'] >= top, rect
        rect = button.bounding_box()
        assert rect['height'] == 48 and rect['y'] + rect['height'] <= height - bottom - 8, rect
        button.click()
        expect(sheet).to_have_count(0)
        prefs.get_by_role('button', name='Назад').click()
        expect(gear).to_be_visible()
        print('OK', theme, width, height)

    page.set_viewport_size(dict(width=320, height=720))
    page.reload()
    expect(gear).to_be_visible()
    check_reading_sizes(page, base)
    for catalog in ['tests/', 'tasks/']:
        page.goto(base + catalog)
        listing = screen.locator('.swipe-pager__page:not([inert])')
        title = listing.locator('.test-card__title').first
        filters = listing.locator('.screen-header__chips')
        expect(title).to_be_visible()
        expect(title).to_have_css('font-size', '18px')
        expect(title).to_have_css('line-height', '24px')
        expect(filters.locator('button').first).to_have_css('font-size', '14px')
        check_capsule(filters, theme)
        for width, bottom in [(320, '0px'), (360, '0'), (375, '0px'), (390, '34px')]:
            page.set_viewport_size(dict(width=width, height=720))
            page.evaluate("v => document.documentElement.style.setProperty('--safe-bottom', v)", bottom)
            for element in (screen.locator('.search-field').first, filters, title,
                            listing.locator('.test-card__description').first):
                rect = element.bounding_box()
                assert rect['x'] == 16 and rect['x'] + rect['width'] <= width - 16, (catalog, width, rect)
            cover = listing.locator('.test-card__avatar').first.bounding_box()
            assert cover['x'] == 0 and cover['width'] == width, (catalog, width, cover)

        screen.locator('.list-search input').first.click()
        expect(screen.locator('.chats-header h1')).to_have_text('Поиск')
        check_capsule(screen.locator('.hub-tabs'), theme)
        screen.locator('.search-field__back').click()

    page.set_viewport_size(dict(width=320, height=720))
    page.goto(base + 'tests/smol')
    page.evaluate("document.documentElement.style.setProperty('--safe-top', '47px')")
    check_back(screen.locator('.test-feed__bar'), 47)
    expect(screen.locator('.material-heading h1')).to_have_text('СМОЛ')
    expect(screen.locator('.material-heading .avatar')).to_be_hidden()
    expect(screen.get_by_role('heading', name='Описание теста')).to_have_count(1)
    expect(screen.locator('.settings-switch').first).to_have_css('column-gap', '16px')
    expect(screen.locator('.ts-info-rows').first).to_have_css('row-gap', '24px')
    action = screen.locator('.settings-actions > button').first
    expect(action).to_have_css('border-radius', '999px')
    expect(action).to_have_css('font-weight', '500')
    check_actions(screen, screen.locator('.test-feed__page'))

    expect(screen.locator('.ts-info-rows .ts-row').first).to_have_css('min-height', '32px')
    expect(screen.locator('.switch--on').first).not_to_have_css('box-shadow', 'none')
    expect(screen.locator('.switch:not(.switch--on)').first).to_have_css('box-shadow', 'none')

    for path in ('new', 'new/group'):
        page.goto(base + path)
        panel = screen.locator('.nc-directory')
        expect(panel.locator('.nc-folders')).to_be_visible()
        expect(panel).to_have_css('border-radius', '24px')
        assert panel.evaluate('''panel => {
            const box = selector => panel.querySelector(selector).getBoundingClientRect();
            const field = box('.search-field');
            const tabs = box('.nc-folders');
            const avatar = box('.chat-item .avatar');
            const name = box('.chat-item__row--top');
            const note = box('.chat-item__row--bottom');
            return field.top - panel.getBoundingClientRect().top === 16 &&
                tabs.top + 4 - field.bottom === 8 &&
                avatar.width === 40 && avatar.height === 40 && name.left - avatar.right === 12 &&
                getComputedStyle(panel.querySelector('.chat-item__name')).fontSize === '14px' &&
                getComputedStyle(panel.querySelector('.chat-item__preview')).fontSize === '12px' &&
                panel.querySelectorAll('.chat-item .avatar')[1].getBoundingClientRect().top - avatar.bottom === 16 &&
                Math.abs(avatar.top + avatar.bottom - name.top - note.bottom) < 1;
        }''')

    page.goto(base + 'profile/edit')
    expect(screen.locator('.pe__field-head').first).to_have_css('margin-bottom', '16px')
    expect(screen.locator('.pe__field-text').first).to_have_css('margin-inline', '16px')
    expect(screen.locator('.pe__field-text').first).to_have_css('padding-bottom', '16px')


if __name__ == '__main__':
    with serve_dist() as server, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=which('chromium'))
        for theme in ['light', 'night']:
            context = browser.new_context(reduced_motion='reduce', is_mobile=True, has_touch=True)
            context.set_default_timeout(10000)
            base = f'http://127.0.0.1:{server.server_port}/#/'
            check_wallpaper(context.new_page(), base, theme)
            check(context.new_page(), base, theme)
            context.close()
            # Режим списка и избранное сохраняются между экранами.
            lists = browser.new_context(reduced_motion='reduce', is_mobile=True, has_touch=True)
            lists.set_default_timeout(10000)
            check_list_sizes(lists.new_page(), base, theme)
            lists.close()
        browser.close()
