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

    def style(name):
        expect(page.locator('html')).to_have_attribute('data-emoji-style', name)

    def swipe(area, left):
        box = area.bounding_box()
        x1, x2 = (.8, .2) if left else (.2, .8)
        x = box['x'] + box['width'] * x1
        y = box['y'] + min(45, box['height'] / 2)
        session = page.context.new_cdp_session(page)
        for i in range(9):
            pt = {'x': x + box['width'] * (x2 - x1) * i / 8, 'y': y}
            session.send('Input.dispatchTouchEvent', {'type': 'touchMove' if i else 'touchStart', 'touchPoints': [pt]})
        session.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
        session.detach()

    def settings(kind):
        tap('Настроить ' + kind)
        screen = page.get_by_role('dialog', name='Наборы ' + ('стикеров' if kind == 'стикеры' else kind))
        expect(screen).to_be_visible()
        assert screen.bounding_box()['height'] == 750
        expect(screen.get_by_role('switch')).to_have_count(0)
        expect(screen.get_by_text('Анимация стикеров')).to_have_count(0)
        return screen

    page.goto(base + 'new/channel')
    name = page.get_by_role('textbox', name='Название канала', exact=True)
    name.fill('Мой канал')
    name.evaluate('el => el.setSelectionRange(0, 3)')
    page.locator('.fp__emoji').tap()
    expect(button('Стикеры')).to_have_count(0)
    settings('эмодзи')
    tap('Установить · OpenMoji')
    style('openmoji')
    tap('Установить · Twemoji')
    style('twemoji')
    tap('Выбрать · OpenMoji')
    style('openmoji')
    tap('Добавить · Поддержка')
    tap('Добавить · Планы и дела')
    tap('Выше · Планы и дела')
    tap('Назад к панели')
    expect(panel.get_by_role('tab').first).to_have_accessible_name('Планы и дела')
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
    style('openmoji')
    field = page.get_by_role('textbox', name='Сообщение')
    field.fill('Черновик')
    page.locator('.composer__emoji').tap()
    layout = panel.evaluate('''el => {
      const box = s => el.querySelector(s).getBoundingClientRect();
      return [el.getBoundingClientRect().bottom - box('.pack-switch').bottom,
        box('.emoji-panel__tabs').bottom <= box('.search-field').top,
        box('.search-field').bottom <= box('.emoji-panel__title').top];
    }''')
    assert layout == [16, True, True], layout
    tabs = panel.locator('.emoji-panel__tabs')
    swipe(tabs, True)
    page.wait_for_function("document.querySelector('.emoji-panel__tabs').scrollLeft > 0")
    expect(button('Эмодзи')).to_have_attribute('aria-pressed', 'true')
    expect(button('Настроить эмодзи')).to_be_in_viewport(ratio=1)
    settings('эмодзи')
    tap('Удалить · OpenMoji')
    style('system')
    tap('Удалить · Поддержка')
    tap('Назад к панели')
    expect(panel.get_by_role('tab', name='Поддержка')).to_have_count(0)
    swipe(panel.locator('.emoji-panel__scroll'), True)
    expect(button('Стикеры')).to_have_attribute('aria-pressed', 'true')
    swipe(panel.locator('.pack-list'), False)
    expect(button('Эмодзи')).to_have_attribute('aria-pressed', 'true')
    expect(field).to_have_text('Черновик')
    expect(page.locator('.bubble .sticker-art')).to_have_count(0)
    page.wait_for_function("document.querySelector('.emoji-panel__scroll').getAnimations().length === 0")
    tap('Стикеры')
    tap('Отправить стикер · Котик')
    sent = page.locator('.bubble img.sticker-art')
    expect(sent).to_have_count(1)
    expect(field).to_have_text('Черновик')
    screen = settings('стикеры')
    screen.get_by_text('Живые эмоции', exact=True).tap()
    expect(screen.locator('.pack-row__grid img')).to_have_count(12)
    tap('Добавить · Живые эмоции')
    tap('Добавить · Пиксельные друзья')
    page.go_back()
    expect(screen).to_have_count(0)
    tap('Живые эмоции')
    item = button('Отправить стикер · Объятие')
    item.click(delay=580)
    expect(panel.locator('.sticker-preview')).to_be_visible()
    expect(sent).to_have_count(1)
    tap('В избранное')
    tap('Отправить')
    expect(sent).to_have_count(2)
    expect(field).to_have_text('Черновик')
    page.wait_for_function("document.querySelectorAll('.bubble img.sticker-art')[1].currentSrc.endsWith('.webp')")
    page.emulate_media(reduced_motion='reduce')
    page.wait_for_function("document.querySelectorAll('.bubble img.sticker-art')[1].currentSrc.endsWith('.webp')")
    page.emulate_media(reduced_motion='no-preference')
    settings('стикеры')
    tap('Удалить · Живые эмоции')
    tap('Назад к панели')
    tap('Избранные стикеры')
    expect(button('Отправить стикер · Объятие')).to_have_count(1)
    panel.get_by_role('searchbox', name='Поиск стикеров').tap()
    panel.locator('input').fill('лиса')
    tap('Отправить стикер · Лиса · привет')
    expect(sent).to_have_count(3)
    expect(field).to_have_text('Черновик')
    page.reload()
    expect(sent).to_have_count(3)
    expect(field).to_have_text('Черновик')
    page.wait_for_function("document.querySelectorAll('.bubble img.sticker-art')[1].currentSrc.endsWith('.webp')")
    page.locator('.composer__emoji').tap()
    tap('Стикеры')
    expect(button('Живые эмоции')).to_have_count(0)
    expect(button('Избранные стикеры')).to_have_count(1)
    expect(button('Недавние стикеры')).to_have_count(1)
    page.wait_for_function("document.querySelector('.pack-list').getAnimations().length === 0")
    assert panel.evaluate('el => el.scrollWidth === el.clientWidth')
    assert not errors, errors
    page.close()


if __name__ == '__main__':
    handler = partial(StaticFiles, directory=Path(__file__).resolve().parents[1] / 'dist')
    with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(executable_path=which('chromium'))
        for theme, width in [('light', 390), ('night', 320)]:
            check_packs(browser, f'http://127.0.0.1:{server.server_port}/#/', theme, width)
            print('Проверены эмодзи и стикеры', theme, width, flush=True)
        browser.close()
        server.shutdown()
