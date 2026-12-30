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


def check_reorder_exit(page):
    chip = page.locator('[data-collections] .chip:has(.chip__x)').first
    cross = chip.locator('.chip__x')
    for action in ('back', 'done'):
        chip.click(button='right')
        page.get_by_role('menuitem', name='Изменить порядок').click()
        expect(cross).to_have_css('width', '16px')
        widths = cross.evaluate("""(x, action) => new Promise(resolve => {
            const widths = [x.offsetWidth];
            const start = performance.now();
            function sample() {
                widths.push(x.offsetWidth);
                if (!x.offsetWidth || performance.now() - start > 1500) return resolve(widths);
                requestAnimationFrame(sample);
            }
            if (action === 'back') history.back();
            else document.querySelector('.screen[data-layer=top] .tabbar__create').click();
            requestAnimationFrame(sample);
        })""", action)
        assert widths[-1] == 0 and any(0 < w < 16 for w in widths), (action, widths)
        expect(cross).to_be_hidden()
        expect(page.locator('.chip--editing')).to_have_count(0)
        expect(page.locator('.screen[data-layer=top] .tabbar__create')).to_have_attribute('data-action', 'plus')


def check_chip_fill(row):
    # Поровну распределяется свободная ширина после учёта подписей и счётчиков.
    extra = row.evaluate("""row => {
        const chips = [...row.querySelectorAll(':scope > .chip')];
        const widths = chips.map(chip => chip.getBoundingClientRect().width);
        chips.forEach(chip => chip.style.flexGrow = '0');
        const extra = chips.map((chip, i) => widths[i] - chip.getBoundingClientRect().width);
        chips.forEach(chip => chip.style.removeProperty('flex-grow'));
        return extra;
    }""")
    assert min(extra) > 0 and max(extra) - min(extra) < 1, extra


def check_sheet_controls(panel, picker=True):
    active = panel.locator('.swipe-pager__page:not([inert]) > .send-sheet__recipients')
    field = active.locator('.search-field')
    tabs = panel.locator('.send-sheet__folders')
    expect(field).to_be_visible()
    expect(tabs).to_be_visible()
    expect(field).to_have_css('animation-name', 'none')
    panel.evaluate('el => Promise.all(el.getAnimations().map(a => a.finished))')
    bounds = panel.bounding_box()

    def position(node, top):
        box = node.bounding_box()
        assert abs(box['x'] - bounds['x'] - 16) < 1 and abs(bounds['width'] - box['width'] - 32) < 1
        assert abs(box['y'] - bounds['y'] - top) < 1, (box, bounds, top)

    position(field, 16)
    position(tabs, 68)
    if picker:
        first, last = tabs.locator('.chip').all()
        assert abs(first.bounding_box()['x'] - bounds['x'] - 20) < 1
        assert abs(last.bounding_box()['x'] - first.bounding_box()['x'] - first.bounding_box()['width'] - 8) < 1
        check_chip_fill(tabs)
        assert abs(last.bounding_box()['x'] + last.bounding_box()['width'] - bounds['x'] - bounds['width'] + 20) < 1
    active.evaluate('el => el.scrollTop = 24')
    position(field, -8)
    position(tabs, 44)
    active.evaluate('el => el.scrollTop = 112')
    position(tabs, 12)
    expect(tabs).to_have_css('opacity', '0')
    expect(tabs).to_have_css('pointer-events', 'none')
    active.evaluate('el => el.scrollTop = 80')
    expect(tabs).to_have_css('opacity', '1')
    position(tabs, 12)
    # Строки не пропадают за кнопками, последний элемент прокручивается выше них.
    expect(active).to_have_css('mask-image', 'none')
    bounds = active.bounding_box()
    dock = panel.locator('xpath=following-sibling::*[1]')
    row = dock.locator('.settings-actions').bounding_box()
    assert bounds['y'] + bounds['height'] >= row['y'] + row['height']
    assert float(active.evaluate("el => parseFloat(getComputedStyle(el).paddingBottom)")) >= bounds['y'] + bounds['height'] - row['y'] + 16
    active.evaluate('el => el.scrollTop = 0')
    position(tabs, 68)
    return field.locator('input')


def check_folders(page, chats):
    row = page.locator('[data-collections] .screen-header__chips')
    all_chip = row.locator('.chip').first
    all_chip.click(button='right')
    page.get_by_role('menuitem', name='Настроить сборники', exact=True).click()
    expect(page.locator('.screen[data-layer=top] .collection-header')).to_have_text('Настройка сборников')
    rows = page.locator('.collection-rows .fs-row[data-id]')
    expect(rows.first.locator('.fs-row__grip')).to_have_css('background-color', 'rgba(0, 0, 0, 0)')
    assert rows.nth(1).evaluate("row => getComputedStyle(row, '::before').content") == 'none'
    suggestion = page.locator('.fs-rec').first
    title = suggestion.locator('.fs-rec__name').inner_text()
    suggestion.locator('button').click()
    expect(page.locator('.fs-row__name').filter(has_text=title)).to_be_visible()
    page.locator('.fs-row--create').click()
    expect(page.locator('.screen[data-layer=top] .collection-header')).to_have_text('Настройка сборника')
    page.locator('.fp__input').fill('Проверка')
    expect(page.locator('.folder-marker')).to_have_count(4 if chats else 2)
    page.get_by_role('button', name='Цвет сборника').click()
    page.get_by_role('radio', name='Красный', exact=True).click()
    page.locator('.collection-add').click()
    picker = page.locator('.folder-picker')
    expect(picker.locator('.chip')).to_have_text(['Все чаты' if chats else 'Все материалы', 'Выбранные'])
    if not chats:
        tests = picker.locator('.send-sheet__recipients').first
        for note in ('Комплексная оценка личности', 'Типологическая оценка личности', 'Клиническая симптоматика'):
            expect(tests.get_by_text(note, exact=True)).to_have_count(1)
    field = check_sheet_controls(picker)
    field.fill('Максим' if chats else 'PHQ-9')
    expect(field).to_be_focused()
    result = picker.locator('.send-sheet__recipients').first.get_by_role('checkbox').first
    expect(result).to_be_visible()
    name = result.locator('strong').inner_text()
    result.click()
    field.fill('')
    expect(picker.locator('.chip .badge')).to_have_css('outline-style', 'solid')
    picker.locator('.chip').last.click()
    picked = picker.locator('.send-sheet__recipients').last.get_by_role('checkbox')
    expect(picked).to_have_count(1)
    expect(picked).to_contain_text(name)
    page.locator('.filter-dock .tabbar__create').click()
    expect(picker).to_have_count(0)
    expect(page.locator('.collection-item')).to_contain_text(name)
    page.locator('.fp__actions button').click()
    expect(page.get_by_role('dialog', name='Удалить сборник?')).to_contain_text('Чаты из сборника' if chats else 'Тесты из сборника')
    page.get_by_role('dialog').get_by_role('button', name='Удалить', exact=True).click()
    expect(page.locator('.screen[data-layer=top] .collection-header')).to_have_text('Настройка сборников')
    expect(page.locator('.fs-row__name').filter(has_text='Проверка')).to_have_count(0)
    page.locator('.screen[data-layer=top] .tabbar__create').click()
    expect(row.locator('.chip').filter(has_text=title)).to_have_count(1)


def check_collection_settings(page):
    row = page.locator('.catalog-library .screen-header__chips')
    row.locator('.chip').filter(has_text='Все').first.click(button='right')
    page.get_by_role('menuitem', name='Настроить сборники', exact=True).click()
    screen = page.locator('.screen[data-layer=top]:has(.fs.collection-page)')
    done = screen.locator('.tabbar').get_by_role('button', name='Готово', exact=True)
    expect(done).to_be_visible()
    screen.locator('.fp__scroll').evaluate('el => el.scrollTop = el.scrollHeight')
    create = screen.locator('.fs-row--create')
    expect(create).to_be_in_viewport(ratio=1)
    box = create.bounding_box()
    assert box['y'] + box['height'] <= done.bounding_box()['y']
    screen.get_by_role('button', name='Меню сборника «Практика»').click()
    page.get_by_role('menuitem', name='Удалить', exact=True).click()
    page.get_by_role('dialog', name='Удалить сборник?').get_by_role('button', name='Отмена', exact=True).click()
    expect(page.get_by_role('dialog', name='Удалить сборник?')).to_have_count(0)
    done.click()
    expect(page.locator('.fs.collection-page')).to_have_count(0)
    page.wait_for_function("!document.documentElement.hasAttribute('data-transition')")
    expect(row).to_be_visible()


def check_picker_avatars(picker):
    # Дождаться обеих страниц, затем проверить, что при выборе аватарки не пересоздаются.
    tabs = picker.locator('.chip')
    tabs.last.click()
    selected = picker.locator('.send-sheet__recipients').last
    expect(selected.get_by_role('checkbox').first).to_be_visible()
    count = selected.get_by_role('checkbox').count()
    selected.get_by_role('checkbox').first.click()
    expect(selected.get_by_role('checkbox')).to_have_count(count - 1)
    tabs.first.click()
    all_tasks = picker.locator('.send-sheet__recipients').first
    all_tasks.get_by_role('checkbox').first.click()
    expect(tabs.last.locator('.badge')).to_have_text(str(count))
    assert picker.evaluate("""async root => {
        const icons = () => [...root.querySelectorAll('.fp-icon img')];
        const initial = icons();
        await Promise.all(initial.map(img => img.decode()));
        const buttons = root.querySelectorAll('.send-sheet__recipients .fp-pick__row');
        for (let i = 0; i < 50; i++) {
            buttons[i % 5].click();
            await new Promise(requestAnimationFrame);
            const current = icons();
            if (initial.length !== current.length || initial.some((img, j) =>
                img !== current[j] || !img.complete || !img.naturalWidth)) return false;
        }
        return true;
    }""")
    expect(tabs.last.locator('.badge')).to_have_text(str(count))


def check_picker(page):
    picker = page.locator('.folder-picker')
    for mode in ('empty', 'query', 'collapsed'):
        page.locator('.collection-add').click()
        expect(picker).to_be_visible()
        picker.evaluate('el => Promise.all(el.getAnimations({subtree:true}).map(a => a.finished))')
        tabs = picker.locator('.chip')
        expect(tabs).to_have_count(2)
        expect(tabs).to_contain_text(['Все материалы', 'Выбранные'])
        expect(tabs.first.locator('.badge')).to_have_count(0)
        badge = tabs.last.locator('.badge').bounding_box()
        segment = tabs.last.bounding_box()
        assert abs(badge['x'] - segment['x']) < 1 and badge['height'] == badge['width'] == segment['height']
        check_chip_fill(picker.locator('.send-sheet__folders'))
        expect(tabs.last.locator('.badge')).to_have_css('outline-style', 'solid')
        active = picker.locator('.swipe-pager__page:not([inert]) > .send-sheet__recipients')
        field = active.locator('input')
        if mode == 'empty':
            check_sheet_controls(picker)
        elif mode == 'query':
            # Экранная клавиатура уменьшает visualViewport, размер окна страницы прежний.
            field.focus()
            panels = page.locator('.folder-picker, .filter-dock')
            bounds = 'els => els.map(e => e.getBoundingClientRect().toJSON())'
            fixed = panels.evaluate_all(bounds)
            page.evaluate("""() => {
                Object.defineProperty(visualViewport, 'height', {value: innerHeight - 360, configurable: true});
                visualViewport.dispatchEvent(new Event('resize'));
            }""")
            field.fill('несуществующеезадание')
            empty = picker.locator('.send-sheet__recipients').first.locator('.chat-empty')
            expect(empty).to_have_text('Ничего не найдено')
            expect(empty).to_have_css('background-color', 'rgba(0, 0, 0, 0)')
            field.fill('пирог')
            assert panels.evaluate_all(bounds) == fixed
            expect(picker.locator('.send-sheet__recipients').first).to_have_css('padding-bottom', '376px')
            page.evaluate("""() => {
                delete visualViewport.height;
                visualViewport.dispatchEvent(new Event('resize'));
            }""")
            expect(picker.locator('.chip .badge')).to_have_count(0)
        elif mode == 'collapsed':
            active.evaluate('el => el.scrollTop = 300')
            expect(field).not_to_be_in_viewport()
            assert abs(picker.locator('.send-sheet__folders').bounding_box()['y'] - picker.bounding_box()['y'] + 4 - 16) < 1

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

    # В библиотеках счётчик есть в окне выбора материалов, но не на чипсах разделов.
    expect(page.locator('.folder-marker')).to_have_count(2)
    expect(page.locator('.collection-samples .badge')).to_have_count(0)
    page.get_by_role('button', name='Цвет текста').click()
    ink = page.get_by_role('radio', name='Чёрный', exact=True)
    color = ink.evaluate('el => getComputedStyle(el).backgroundColor')
    ink.click()
    samples = page.locator('.collection-samples .fp__preview')
    expect(samples).to_have_count(2)
    for sample in samples.all():
        expect(sample).to_have_css('color', color)
    page.locator('.fp__actions button').click()
    dialog = page.get_by_role('dialog', name='Удалить сборник?')
    expect(dialog).to_contain_text('Сборник «Практика» исчезнет без возможности восстановления.')
    dialog.get_by_role('button', name='Отмена', exact=True).click()
    expect(page.get_by_role('dialog', name='Удалить сборник?')).to_have_count(0)
    page.locator('.collection-header button').click()
    expect(item.locator('.badge')).to_have_count(0)
    # Браузер сериализует результат color-mix как color(srgb …).
    mixed = item.evaluate('''(el, ink) => {
        const sample = document.createElement('span');
        sample.style.color = 'color-mix(in srgb, ' + ink + ' 50%, ' + ink + ')';
        el.append(sample);
        const value = getComputedStyle(sample).color;
        sample.remove();
        return value;
    }''', color)
    expect(item).to_have_css('color', mixed)
    item.click()
    expect(item).to_have_css('color', mixed)
    item.click(button='right')
    page.get_by_role('menuitem', name='Удалить', exact=True).click()
    expect(dialog).to_contain_text('Задания из сборника остаются в списке «Все».')
    total = page.locator('.library-page__page').first.locator('.lib-card[data-item]').count()
    page.get_by_role('dialog').get_by_role('button', name='Удалить', exact=True).click()
    expect(item).to_have_count(0)
    expect(row.locator('.chip--active')).to_contain_text('Все')
    expect(listing.locator('.lib-card[data-item]')).to_have_count(total)


def check_collection_editor(page):
    chip = page.locator('.catalog-library .chip').filter(has_text='Практика')
    chip.click(button='right')
    page.get_by_role('menuitem', name='Настроить сборник', exact=True).click()
    expect(page.get_by_role('button', name='Цвет сборника')).to_be_visible()
    font = """el => {
        const s = getComputedStyle(el);
        return [s.fontFamily, s.fontSize, s.fontWeight, s.letterSpacing, s.lineHeight];
    }"""
    rows = page.locator('.collection-rows:has(.collection-item)')
    expect(rows).to_have_css('row-gap', '16px')
    expect(rows.locator('.collection-entry').last).to_have_css('column-gap', '12px')
    assert rows.locator('.collection-item').last.evaluate("el => getComputedStyle(el, '::before').content === 'none'")
    assert page.locator('.collection-add').evaluate(font) == page.locator('.collection-copy strong').first.evaluate(font)
    page.locator('.collection-add').click()
    tasks = page.locator('.folder-picker .send-sheet__recipients').first
    check_picker_avatars(page.locator('.folder-picker'))
    for note in ('Повседневный распорядок', 'Ведение дневника тревоги'):
        expect(tasks).to_contain_text(note)
    page.locator('.filter-dock').get_by_text('Отмена', exact=True).click()
    expect(page.locator('.folder-picker')).to_have_count(0)

    page.locator('.fp__emoji').click()
    emoji = page.locator('.emoji-panel__item').first
    symbol = emoji.text_content()
    emoji.click()
    field = page.locator('.fp__input')
    name = field.input_value()
    assert symbol in name
    # При закрытии анимируется только контейнер, без повторного появления его содержимого.
    animations = page.evaluate("""() => new Promise(resolve => {
        const panel = document.querySelector('.fp__emoji-panel');
        function sample() {
            const exit = document.querySelector('.fp__emoji-panel.is-leaving');
            if (exit) return resolve(exit.getAnimations({subtree:true}).map(a => a.effect.target === exit));
            if (!panel.isConnected) return resolve([]);
            requestAnimationFrame(sample);
        }
        history.back();
        requestAnimationFrame(sample);
    })""")
    assert animations == [True], animations
    expect(page.locator('.fp__emoji-panel')).to_have_count(0)
    expect(field).to_be_visible()
    expect(field).to_have_value(name)
    page.evaluate('history.back()')
    expect(chip).to_be_visible()
    chip.click(button='right')
    page.get_by_role('menuitem', name='Изменить порядок').click()
    cross = chip.locator('.chip__x')
    expect(cross).to_have_css('background-color', 'rgba(0, 0, 0, 0)')
    expect(cross.locator('svg')).to_have_css('width', '16px')
    # Во время перестановки чипс непрерывно покачивается.
    cross.evaluate("el => el.scrollIntoView({inline: 'center', behavior: 'instant'})")
    cross.tap(force=True)
    expect(page.get_by_role('dialog', name='Удалить сборник?')).to_contain_text(name)


def check_profile_actions(page, base):
    page.goto(base + 'profile/')
    top = page.locator('.screen[data-layer=top]')
    action = top.locator('.tabbar__create')
    tabs = top.locator('.profile-sections [role=tablist]')
    expect(action).to_have_accessible_name('Добавить информацию')
    page.evaluate('document.fonts.ready')
    for width, font in [(390, '14px'), (360, '14px'), (320, '13px')]:
        page.set_viewport_size(dict(width=width, height=720))
        expect(tabs.get_by_role('tab').first).to_have_css('font-size', font)
        assert tabs.evaluate('el => el.scrollWidth <= el.clientWidth'), width
    expect(top.locator('.profile__add')).to_have_count(0)
    action.click()
    expect(top.locator('.pe__add')).to_be_in_viewport()
    expect(top.locator('[data-edit-section] h2')).to_have_text(['Контактная информация', 'Общая информация'])
    expect(top.locator('.pe__group')).to_have_count(0)
    top.locator('[data-basic=name] textarea').focus()
    expect(top.locator('[data-basic=name]')).to_have_css('background-color', 'rgba(0, 0, 0, 0)')
    expect(action).to_have_accessible_name('Готово')
    action.click()

    for tab, label in [('Посты', 'Написать пост'), ('Статьи', 'Написать статью')]:
        tabs.get_by_role('tab', name=tab).click()
        expect(action).to_have_accessible_name(label)
        action.click()
        dialog = page.get_by_role('dialog', name=label)
        if tab == 'Статьи':
            dialog.get_by_role('textbox', name='Заголовок').fill('Заголовок статьи')
        dialog.get_by_role('textbox', name='Текст').fill('Новая запись — ' + tab)
        dialog.get_by_role('button', name='Сохранить').click()
        expect(top.get_by_text('Новая запись — ' + tab, exact=True)).to_be_visible()

    tabs.get_by_role('tab', name='Галерея').click()
    expect(action).to_have_accessible_name('Добавить фотографию')
    with page.expect_file_chooser() as picker:
        action.click()
    picker.value.set_files(Path(__file__).resolve().parents[1] / 'src/assets/bg-dawn.webp')
    expect(top.locator('.profile__tile img')).to_be_visible()
    tabs.get_by_role('tab', name='Информация').click()
    expect(action).to_have_accessible_name('Добавить информацию')
    expect(top.locator('.profile__add')).to_have_count(0)


def check_media_tabs(page, base):
    for path in ('profile/', 'profile/photos', 'chat/maxim/contact', 'chat/supervision/g'):
        page.goto('about:blank')
        page.goto(base + path)
        row = page.locator('.ptabs[role=tablist]').last
        row.scroll_into_view_if_needed()
        page.evaluate('document.fonts.ready')
        tabs = row.get_by_role('tab')
        for key, target in [('End', tabs.last), ('Home', tabs.first)]:
            row.locator('[aria-selected=true]').press(key)
            expect(target).to_have_attribute('aria-selected', 'true')
            expect(target).to_be_focused()
            page.wait_for_function("""row => {
                const active = row.querySelector('[aria-selected=true]').getBoundingClientRect();
                const pill = row.querySelector('.chips-pill').getBoundingClientRect();
                const frame = row.getBoundingClientRect();
                return active.left >= frame.left && active.right <= frame.right &&
                    Math.abs(active.left - pill.left) < 1 && Math.abs(active.width - pill.width) < 1;
            }""", arg=row.element_handle())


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
        page.add_init_script("localStorage.setItem('seans-bg-color', 'white')")
        page.goto(f'http://127.0.0.1:{server.server_port}/#/tasks/')
        check_reorder_exit(page)
        check_collection_settings(page)
        check_library(page)
        page.goto('about:blank')
        page.goto(f'http://127.0.0.1:{server.server_port}/#/tasks/')
        check_collection_editor(page)
        for route in ('tests/', ''):
            page = browser.new_page(viewport={'width': 320, 'height': 720}, has_touch=True,
                                    reduced_motion='no-preference')
            page.set_default_timeout(6000)
            page.add_init_script("localStorage.setItem('seans-bg-color', 'white')")
            page.goto(f'http://127.0.0.1:{server.server_port}/#/{route}')
            check_reorder_exit(page)
            check_folders(page, chats=not route)
            page.close()
        for route in ('tests/itt', 'tasks/evidence'):
            page = browser.new_page(viewport={'width': 390, 'height': 720}, has_touch=True, reduced_motion='no-preference')
            page.add_init_script("localStorage.setItem('seans-bg-color', 'white')")
            page.goto(f'http://127.0.0.1:{server.server_port}/#/{route}')
            page.get_by_role('button', name='Отправить', exact=True).last.click()
            delivery = page.locator('.send-sheet--delivery')
            field = check_sheet_controls(delivery, picker=False)
            field.fill('Максим')
            expect(field).to_be_focused()
            expect(delivery.locator('.swipe-pager__page:not([inert]) .send-row').first).to_contain_text('Максим')
            page.close()
        page = browser.new_page(viewport={'width': 320, 'height': 720}, reduced_motion='reduce')
        page.set_default_timeout(5000)
        page.add_init_script("if(location.protocol==='http:')localStorage.setItem('seans-bg-color', 'white')")
        check_profile_actions(page, f'http://127.0.0.1:{server.server_port}/#/')
        check_media_tabs(page, f'http://127.0.0.1:{server.server_port}/#/')
        page.close()
        browser.close()
        server.shutdown()
        print('Чипсы, настройки и выбор содержимого проверены в заданиях, тестах и чатах')
