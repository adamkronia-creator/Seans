"""После npm run build запустить python scripts/test-emoji-packs.py с Playwright и Chromium."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import which
from threading import Thread

from playwright.sync_api import expect, sync_playwright


class StaticFiles(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def check_packs(browser, base, theme, width):
    page = browser.new_page(viewport={'width': width, 'height': 750}, has_touch=True, is_mobile=True)
    page.set_default_timeout(15000)
    page.add_init_script(f"localStorage.setItem('seans-theme', '{theme}'); localStorage.setItem('seans-bg-color', 'white');")
    page.add_init_script("""
        const vk = Object.assign(new EventTarget(), { overlaysContent: false, boundingRect: new DOMRect() });
        Object.defineProperty(navigator, 'virtualKeyboard', {value: vk});
        window.keyboard = height => {
          vk.boundingRect = new DOMRect(0, innerHeight - height, innerWidth, height);
          vk.dispatchEvent(new Event('geometrychange'));
        };
    """)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('response', lambda r: errors.append(r.url) if r.status >= 400 and '/packs/' in r.url else None)
    panel = page.locator('.emoji-panel')

    def button(name):
        return panel.get_by_role('button', name=name, exact=True)

    def tap(name):
        button(name).tap()

    def swipe(area, left):
        box = area.bounding_box()
        x1, x2 = (.8, .2) if left else (.2, .8)
        x = box['x'] + box['width'] * x1
        y = box['y'] + min(92, box['height'] / 2)
        session = page.context.new_cdp_session(page)
        for i in range(9):
            pt = {'x': x + box['width'] * (x2 - x1) * i / 8, 'y': y}
            session.send('Input.dispatchTouchEvent', {'type': 'touchMove' if i else 'touchStart', 'touchPoints': [pt]})
        session.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
        session.detach()

    def settings(kind='эмодзи и стикеры'):
        tap('Настроить ' + kind)
        screen = page.get_by_role('dialog', name='Наборы эмодзи' if kind == 'эмодзи' else 'Эмодзи и стикеры')
        expect(screen).to_be_visible()
        assert screen.bounding_box()['height'] == 750
        expect(screen.get_by_role('switch')).to_have_count(2)
        expect(screen.locator('section h2')).to_have_text(['Мои наборы'])
        expect(screen.locator('.pack-row strong')).to_have_text(['На приёме', 'Clovlets'])
        expect(screen.locator('.pack-row__label > span')).to_have_text(['56 эмодзи', '60 эмодзи'])
        assert screen.evaluate('el => el.scrollWidth === el.clientWidth')
        expect(screen.get_by_text('Анимация стикеров')).to_have_count(0)
        return screen

    page.goto(base + 'new/channel')
    name = page.get_by_role('textbox', name='Название канала', exact=True)
    name.fill('Мой канал')
    name.evaluate('el => el.setSelectionRange(0, 3)')
    page.locator('.fp__emoji').tap()
    expect(button('Стикеры')).to_have_count(0)
    screen = settings('эмодзи')
    screen.get_by_text('На приёме', exact=True).tap()
    art = panel.locator('.pack-sheet__grid img')
    expect(art).to_have_count(56)
    page.wait_for_function("Array.from(document.querySelectorAll('.pack-sheet__grid img')).every(i => i.naturalWidth)")
    tap('Скрыть на панели')
    toggle = screen.get_by_role('switch', name='Показывать На приёме')
    expect(toggle).not_to_be_checked()
    toggle.tap()
    expect(toggle).to_be_checked()
    screen.get_by_text('Clovlets', exact=True).tap()
    sheet = panel.locator('.pack-sheet')
    expect(sheet.locator('.pack-sheet__grid img')).to_have_count(60)
    surface = sheet.locator('.pack-sheet__panel')
    box = surface.bounding_box()
    session = page.context.new_cdp_session(page)
    for i in range(9):
        pt = {'x': width / 2, 'y': box['y'] + 120 - i * 36}
        session.send('Input.dispatchTouchEvent', {'type': 'touchMove' if i else 'touchStart', 'touchPoints': [pt]})
    session.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
    session.detach()
    expect(sheet).to_have_attribute('data-expanded', 'true')
    page.wait_for_function("document.querySelector('.pack-sheet__panel').offsetHeight > 600")
    tap('Скрыть на панели')
    expect(sheet).to_have_count(0)
    screen.get_by_text('Clovlets', exact=True).tap()
    tap('Показать на панели')
    expect(screen.get_by_role('switch', name='Показывать Clovlets')).to_be_checked()
    screen.get_by_text('На приёме', exact=True).tap()
    expect(art).to_have_count(56)
    page.go_back()
    expect(sheet).to_have_count(0)
    expect(screen).to_be_visible()
    tap('Назад к панели')
    expect(panel.get_by_role('tab').first).to_have_accessible_name('Недавние')
    search = panel.get_by_role('searchbox', name='Поиск эмодзи')
    expect(search).to_be_visible()
    search.tap()
    page.evaluate('keyboard(315)')
    page.wait_for_function("document.querySelector('.emoji-panel').getBoundingClientRect().bottom <= 436")
    panel.locator('input').fill('лиса')
    button('🦊').tap()
    expect(name).to_have_value('🦊 канал')
    page.evaluate('keyboard(0)')
    page.keyboard.press('Escape')
    expect(search).to_have_value('')
    tap('Готово')
    expect(panel).to_have_count(0)
    name.fill('А' * 63)
    page.locator('.fp__emoji').tap()
    panel.get_by_role('tab', name='Флаги').tap()
    panel.locator('[data-group="flags"] .emoji-panel__item').filter(has_text='🇦🇲').tap()
    expect(panel.get_by_role('status')).to_have_text('Недостаточно места в названии')
    expect(name).to_have_value('А' * 63)
    tap('Готово')
    expect(panel).to_have_count(0)
    page.goto(base + 'chat/favorites')
    page.reload()
    field = page.get_by_role('textbox', name='Сообщение')
    field.fill('Черновик')
    page.locator('.composer__emoji').tap()
    expect(panel.locator('.pack-switch')).to_have_count(0)
    search = panel.get_by_role('searchbox', name='Поиск эмодзи и стикеров')
    expect(search).to_be_visible()
    layout = panel.evaluate('''el => {
      const box = s => el.querySelector(s).getBoundingClientRect();
      return [
        box('.emoji-panel__categories').top - document.querySelector('.composer__input').getBoundingClientRect().bottom,
        box('.picker-wallpaper').top - box('.emoji-panel__categories').bottom,
        getComputedStyle(el.querySelector('.emoji-panel__scroll')).paddingBottom,
        box('.search-field').top - box('.emoji-panel__tabs').bottom,
        box('.search-field__icon svg').width, box('.search-field__icon svg').height,
        box('.search-field__input').left - box('.search-field__icon svg').right,
        getComputedStyle(el.querySelector('.search-field')).padding,
        box('.emoji-panel__settings').right <= box('.emoji-panel__tabs').left,
        box('.search-field').bottom <= box('.emoji-panel__title').top];
    }''')
    assert layout == [4, 4, '4px', 8, 20, 20, 12, '12px', True, True], layout
    tabs = panel.locator('.emoji-panel__tabs')
    capsule = tabs.locator('.emoji-panel__categories')
    expect(capsule.get_by_role('tab')).to_have_count(9)
    expect(capsule.locator('img')).to_have_count(0)
    expect(tabs.locator(':scope > button img')).to_have_count(2)
    expect(tabs.locator('.emoji-panel__sticker-tab')).to_have_count(0)
    def check_tab_gaps():
        tabs.evaluate("el => Promise.allSettled(el.getAnimations({subtree:true}).map(a => a.finished))")
        gaps = panel.evaluate("""panel => {
          const strip = panel.querySelector('.emoji-panel__categories');
          const bounds = strip.getBoundingClientRect();
          const boxes = [...panel.querySelectorAll('.emoji-panel__settings, .emoji-panel__tab, .emoji-panel__erase')]
            .filter(el => el.parentNode !== strip || (el.getBoundingClientRect().left >= bounds.left &&
                el.getBoundingClientRect().right <= bounds.right))
            .map(el => el.getBoundingClientRect()).sort((a, b) => a.left - b.left);
          return boxes.slice(1).map((box, i) => box.left - boxes[i].right);
        }""")
        assert gaps and all(abs(gap - 4) < .1 for gap in gaps), gaps

    check_tab_gaps()
    # Прокручиваем капсулу независимо от обложек наборов.
    capsule.evaluate("el => el.addEventListener('scrollend', () => window.tabsSettled = true, {once: true})")
    swipe(capsule, True)
    page.wait_for_function("window.tabsSettled && document.querySelector('.emoji-panel__categories').scrollLeft > 0")
    check_tab_gaps()
    assert tabs.evaluate('el => el.scrollLeft') == 0
    # Обе обложки и часы помещаются целиком даже на ширине 320 px.
    assert tabs.evaluate("el => el.scrollWidth === el.clientWidth")
    for tab in tabs.locator(':scope > button').all():
        expect(tab).to_be_in_viewport(ratio=1)
    expect(button('Настроить эмодзи и стикеры')).to_be_in_viewport(ratio=1)
    screen = settings()
    screen.get_by_role('switch', name='Показывать Clovlets').tap()
    tap('Назад к панели')
    expect(panel.get_by_role('tab', name='Clovlets', exact=True)).to_have_count(0)
    expect(panel.get_by_role('tab', name='Clovlets · стикеры')).to_have_count(0)
    screen = settings()
    screen.get_by_role('switch', name='Показывать Clovlets').tap()
    tap('Назад к панели')
    cats = panel.get_by_role('tab', name='Clovlets')
    expect(cats).to_have_count(1)
    expect(panel.get_by_role('tab', name='На приёме')).to_be_visible()
    panel.get_by_role('tab', name='Флаги').tap()
    expect(panel.locator('.search-field')).not_to_be_in_viewport()
    panel.get_by_role('tab', name='Недавние').tap()
    expect(panel.get_by_role('tab', name='Недавние')).to_have_css('outline-style', 'none')
    panel.locator('.emoji-panel__scroll').evaluate('el => el.scrollTop = 0')
    expect(panel.locator('.search-field')).to_be_in_viewport()
    swipe(panel.locator('.emoji-panel__scroll'), True)
    expect(field).to_have_text('Черновик')
    expect(page.locator('.bubble .sticker-art')).to_have_count(0)
    cats.tap()
    expect(cats).to_have_attribute('aria-selected', 'true')
    expect(cats).to_have_css('outline-style', 'none')
    grid = panel.locator('[data-group="clovlets"] .emoji-panel__grid')
    expect(grid.locator('button')).to_have_count(60)
    assert grid.evaluate("el => getComputedStyle(el).gridTemplateColumns.split(' ').length") == 8
    cat = grid.get_by_role('button', name='Clovlets · Котик')
    cat.tap()
    expect(field.locator('.composer__clovlet')).to_have_accessible_name('Котик')
    expect(field).to_contain_text('Черновик')
    send = page.get_by_role('button', name='Отправить', exact=True)
    sent = page.locator('.bubble img.sticker-art')
    expect(sent).to_have_count(0)
    send.tap()
    expect(page.locator('.bubble__inline-emoji[src$="/clovlets/cat.webp"]')).to_have_count(1)
    expect(page.locator('.bubble:has(.bubble__inline-emoji) .prose-paragraph')).to_have_count(0)
    expect(sent).to_have_count(0)
    cat.tap()
    send.tap()
    expect(sent).to_have_count(1)
    expect(field).to_have_text('')
    screen = settings()
    page.go_back()
    expect(screen).to_have_count(0)
    cats.tap()
    item = grid.get_by_role('button', name='Clovlets · Любовь')
    item.click(delay=580)
    expect(panel.locator('.sticker-preview')).to_be_visible()
    expect(sent).to_have_count(1)
    tap('В избранное')
    tap('Вставить')
    expect(field.locator('.composer__clovlet')).to_have_accessible_name('Любовь')
    send.tap()
    expect(sent).to_have_count(2)
    expect(field).to_have_text('')
    page.wait_for_function("document.querySelectorAll('.bubble img.sticker-art')[1].currentSrc.endsWith('.webp')")
    page.emulate_media(reduced_motion='reduce')
    page.wait_for_function("document.querySelectorAll('.bubble img.sticker-art')[1].currentSrc.endsWith('.webp')")
    page.emulate_media(reduced_motion='no-preference')
    panel.get_by_role('tab', name='Избранные стикеры').tap()
    expect(panel.locator('[data-group="favorites"] button')).to_have_accessible_name('Вставить стикер · Любовь')
    panel.get_by_role('tab', name='Недавние').tap()
    search.fill('лиса')
    expect(button('🦊')).to_be_visible()
    expect(panel.locator('.emoji-panel__results img[src$="/clovlets/fox.webp"]')).to_have_count(1)
    tap('Clovlets · Лиса')
    expect(field.locator('.composer__clovlet')).to_have_accessible_name('Лиса')
    page.reload()
    expect(field.locator('.composer__clovlet')).to_have_accessible_name('Лиса')
    send.tap()
    expect(sent).to_have_count(3)
    page.reload()
    expect(sent).to_have_count(3)
    page.wait_for_function("document.querySelectorAll('.bubble img.sticker-art')[1].currentSrc.endsWith('.webp')")
    page.locator('.composer__emoji').tap()
    expect(panel.get_by_role('tab', name='Живые эмоции · стикеры')).to_have_count(0)
    expect(panel.get_by_role('tab', name='Избранные стикеры')).to_have_count(1)
    expect(panel.locator('[data-group="recent"] img[src*="/clovlets/"]')).to_have_count(3)
    assert panel.evaluate('el => el.scrollWidth === el.clientWidth')
    page.keyboard.press('Escape')
    for text in ['👩🏽‍💻', '🇦🇲', '1️⃣', '👍👍', 'Привет 😊', '1']:
        field.fill(text)
        field.press('Control+Enter')
    expect(page.locator('.bubble--sticker .bubble__single-emoji')).to_have_text(['👩🏽‍💻', '🇦🇲', '1️⃣'])
    expect(page.locator('.bubble:not(.bubble--sticker)').last).to_contain_text('1')
    field.fill('Котик ')
    page.locator('.composer__emoji').tap()
    panel.get_by_role('tab', name='Clovlets', exact=True).tap()
    panel.locator('[data-group="clovlets"] button').nth(1).tap()
    expect(field.locator('.composer__clovlet')).to_have_count(1)
    page.reload()
    expect(field.locator('.composer__clovlet')).to_have_count(1)
    field.press('Control+Enter')
    expect(page.locator('.bubble__inline-emoji')).to_have_count(2)
    page.locator('.composer__emoji').tap()
    panel.get_by_role('tab', name='На приёме').tap()
    panel.locator('[data-group="session"]').get_by_role('button', name='На приёме · Я рядом').tap()
    icon = field.locator('.composer__clovlet')
    expect(icon).to_have_accessible_name('Я рядом')
    page.emulate_media(reduced_motion='reduce')
    assert '#still' in icon.evaluate('el => getComputedStyle(el).content')
    grid = panel.locator('[data-group="session"] .emoji-panel__grid')
    assert '#still' in grid.locator('img').first.evaluate('el => getComputedStyle(el).content')
    page.emulate_media(reduced_motion='no-preference')
    assert '#still' not in icon.evaluate('el => getComputedStyle(el).content')
    page.reload()
    expect(field.locator('.composer__clovlet')).to_have_count(1)
    field.press('Control+Enter')
    large = page.locator('.bubble--sticker img[src$="/session/support.svg"]')
    expect(large).to_have_accessible_name('Я рядом')
    field.fill('Я вас слышу ')
    page.locator('.composer__emoji').tap()
    search.fill('на приеме наушники')
    tap('На приёме · Я слушаю')
    field.press('Control+Enter')
    expect(page.locator('.bubble__inline-emoji[src$="/session/listen.svg"]')).to_have_count(1)
    expect(large).to_have_count(1)
    # Закрытие поиска и панели снимает две записи из истории браузера.
    # Перезагрузка до окончания history.go прерывает навигацию в Chromium.
    expect(panel).to_have_count(0)
    page.wait_for_function("!history.state?.temporary")
    page.reload()
    page.locator('.composer__emoji').tap()
    panel.get_by_role('tab', name='На приёме').tap()
    expect(grid.locator('button')).to_have_count(56)
    grid.get_by_role('button', name='На приёме · Вижу прогресс').tap()
    expect(icon).to_have_accessible_name('Вижу прогресс')
    page.get_by_role('button', name='Отправить', exact=True).tap()
    expect(page.locator('.bubble--sticker img[src$="/session/progress.svg"]')).to_have_count(1)
    assert not errors, errors
    page.close()


def check_editing(browser, base, white):
    page = browser.new_page(viewport={'width': 390, 'height': 750}, has_touch=True, is_mobile=True)
    page.set_default_timeout(7000)
    if white:
        page.add_init_script("localStorage.setItem('seans-bg-color', 'white')")
    page.goto(base + 'chat/favorites')
    field = page.get_by_role('textbox', name='Сообщение', exact=True)
    panel = page.locator('.emoji-panel')
    toggle = page.locator('.composer-wrap').filter(has=field).locator('.composer__emoji')
    field.fill('АБ')
    field.press('Home')
    field.press('ArrowRight')
    toggle.tap()
    panel.get_by_role('tab', name='На приёме').tap()
    items = panel.locator('[data-group="session"] button')
    items.nth(0).tap()
    items.nth(1).tap()
    icons = field.locator('.composer__clovlet')
    expect(icons).to_have_count(2)
    expect(icons.nth(0)).to_have_accessible_name('Я рядом')
    expect(icons.nth(1)).to_have_accessible_name('Приглашаю')
    expect(panel).to_be_visible()
    page.keyboard.press('Backspace')
    expect(icons).to_have_count(1)
    expect(icons).to_have_accessible_name('Я рядом')
    panel.get_by_role('button', name='Удалить символ').tap()
    expect(icons).to_have_count(0)
    expect(field).to_have_text('АБ')
    items.nth(1).tap()
    page.get_by_role('button', name='Показать клавиатуру').tap()
    expect(field).to_be_focused()
    field.press('Backspace')
    expect(icons).to_have_count(0)
    expect(field).to_have_text('АБ')
    field.press('Control+z')
    expect(icons).to_have_count(1)
    field.press('Home')
    field.press('ArrowRight')
    field.press('Delete')
    expect(icons).to_have_count(0)
    expect(field).to_have_text('АБ')
    field.fill('')
    toggle.tap()
    panel.get_by_role('tab', name='На приёме').tap()
    items.nth(0).tap()
    page.get_by_role('button', name='Показать клавиатуру').tap()
    # Экранная клавиатура без события keydown.
    field.evaluate("""el => el.dispatchEvent(new InputEvent('beforeinput',
        {bubbles: true, cancelable: true, inputType: 'deleteContentBackward'}))""")
    expect(icons).to_have_count(0)
    expect(field).to_have_text('')
    toggle.tap()
    panel.get_by_role('tab', name='На приёме').tap()
    # Нажимаем по координатам, чтобы автопрокрутка Playwright во время
    # анимации вкладки не сдвинула ленту к предыдущему набору.
    first = items.first
    first.evaluate('el => Promise.all(el.closest("section").getAnimations().map(a => a.finished))')
    expect(first).to_be_in_viewport(ratio=1)
    box = first.bounding_box()
    page.touchscreen.tap(box['x'] + box['width'] / 2, box['y'] + box['height'] / 2)
    expect(icons).to_have_count(1)
    page.get_by_role('button', name='Отправить', exact=True).tap()
    expect(icons).to_have_count(0)
    expect(field).to_have_text('')
    expect(panel).to_be_visible()
    expect(panel.get_by_role('tab', name='На приёме')).to_have_attribute('aria-selected', 'true')
    page.close()


def check_picker(browser, base):
    page = browser.new_page(viewport={'width': 320, 'height': 568}, has_touch=True, is_mobile=True)
    page.set_default_timeout(7000)
    page.add_init_script("""localStorage.setItem('seans-bg-color', 'white');
        localStorage.setItem('seans-theme', 'night');
        // До объединения у Clovlets были включены только стикеры.
        localStorage.setItem('seans-emoji-packs', JSON.stringify({emoji:['session'],
          sticker:['clovlets','noto','bananamoji'], favorites:['bananamoji/fox_hello','noto/1f917']}));
        const vk = Object.assign(new EventTarget(), {overlaysContent:false, boundingRect:new DOMRect()});
        Object.defineProperty(navigator, 'virtualKeyboard', {value:vk});""")
    page.goto(base + 'chat/favorites')
    page.locator('.composer__emoji').tap()
    panel = page.locator('.emoji-panel')
    search = panel.locator('input')

    def button(name):
        return panel.get_by_role('button', name=name, exact=True)

    def usable(target):
        expect(target).to_be_in_viewport(ratio=1)
        assert target.evaluate("""el => {
            const r = el.getBoundingClientRect();
            return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
        }""")

    expect(panel.get_by_role('tab', name='Clovlets')).to_have_count(1)
    expect(panel.get_by_role('tab', name='Живые эмоции')).to_have_count(0)
    expect(panel.get_by_role('tab', name='Пиксельные друзья')).to_have_count(0)
    panel.get_by_role('tab', name='Недавние').tap()
    expect(panel.get_by_text('Пока нет недавних эмодзи и стикеров')).to_be_visible()
    search.fill('а')
    expect(panel.get_by_role('status')).to_have_text('Результаты поиска')
    assert 0 < panel.locator('.emoji-panel__item').count() <= 96
    assert panel.evaluate("""el => [...el.querySelectorAll('[aria-controls]')].every(
        t => document.getElementById(t.getAttribute('aria-controls')))""")
    search.press('ArrowDown')
    items = panel.locator('.emoji-panel__item')
    expect(items.first).to_be_focused()
    page.keyboard.press('End')
    expect(items.last).to_be_focused()
    page.keyboard.press('Home')
    expect(items.first).to_be_focused()
    page.keyboard.press('ArrowUp')
    expect(search).to_be_focused()
    search.fill('поддержка')
    button('На приёме · Я рядом').tap()
    expect(panel).to_be_visible()
    panel.get_by_role('tab', name='Недавние').tap()
    expect(panel.locator('[data-group="recent"] img')).to_have_count(1)
    button('Настроить эмодзи и стикеры').tap()
    panel.get_by_role('switch', name='Показывать На приёме').tap()
    button('Назад к панели').tap()
    expect(panel.locator('[data-group="recent"] img')).to_have_count(0)
    search.fill('ужжж')
    expect(panel.get_by_role('status')).to_have_text('Ничего не найдено')
    search.fill('привет лиса')
    fox = button('Вставить стикер · Лиса · привет')
    expect(fox).to_have_count(1)
    fox.focus()
    page.keyboard.press('Space')
    expect(button('Закрыть просмотр')).to_be_visible()
    page.keyboard.press('Escape')
    expect(fox).to_be_focused()
    fox.tap()
    button('Очистить запрос').tap()
    recent = panel.locator('[data-group="recent"]')
    expect(recent.get_by_role('button', name='Вставить стикер · Лиса · привет')).to_be_visible()
    button('Удалить символ').tap()
    expect(page.locator('.composer__clovlet')).to_have_count(1)
    panel.get_by_role('tab', name='Избранные стикеры').tap()
    page.emulate_media(reduced_motion='reduce')
    expect(panel.locator('[data-group="favorites"] .sticker-grid img[src*="/still/"]')).to_have_count(1)
    page.emulate_media(reduced_motion='no-preference')
    expect(panel.locator('[data-group="favorites"] .sticker-grid img[src*="/still/"]')).to_have_count(0)
    page.set_viewport_size({'width': 568, 'height': 320})
    panel.get_by_role('tab', name='Избранные стикеры').tap()
    usable(panel.locator('[data-group="favorites"] .sticker-grid button').first)
    panel.get_by_role('tab', name='Смайлики и эмоции').tap()
    usable(panel.locator('[data-group="smileys"] button').first)
    panel.get_by_role('tab', name='Недавние').tap()
    page.set_viewport_size({'width': 844, 'height': 390})
    search.fill('лиса')
    page.evaluate("""() => {
        const vk = navigator.virtualKeyboard;
        vk.boundingRect = new DOMRect(0, 170, innerWidth, 220);
        vk.dispatchEvent(new Event('geometrychange'));
    }""")
    page.wait_for_function("document.querySelector('.emoji-panel').getBoundingClientRect().bottom <= 170")
    usable(button('Настроить эмодзи и стикеры'))
    usable(items.first)
    assert items.first.evaluate('el => el.getBoundingClientRect().bottom <= 170')
    page.close()


if __name__ == '__main__':
    handler = partial(StaticFiles, directory=Path(__file__).resolve().parents[1] / 'dist')
    with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(executable_path=which('chromium'))
        for theme, width in [('light', 390), ('night', 320)]:
            check_packs(browser, f'http://127.0.0.1:{server.server_port}/#/', theme, width)
            print('Проверены эмодзи и стикеры', theme, width, flush=True)
        base = f'http://127.0.0.1:{server.server_port}/#/'
        check_editing(browser, base, True)
        check_editing(browser, base, False)
        check_picker(browser, base)
        print('Проверены удаление, поиск, история, фокус и компактная панель', flush=True)
        browser.close()
        server.shutdown()
