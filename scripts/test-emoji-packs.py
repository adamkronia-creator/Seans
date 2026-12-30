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
    page.set_default_timeout(7000)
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

    page.goto(base + 'new/channel')
    name = page.get_by_role('textbox', name='Название канала', exact=True)
    name.fill('Мой канал')
    name.evaluate('el => el.setSelectionRange(0, 3)')
    page.locator('.fp__emoji').tap()
    expect(button('Стикеры')).to_have_count(0)
    tap('Наборы эмодзи')
    tap('Установить · OpenMoji')
    style('openmoji')
    tap('Установить · Twemoji')
    style('twemoji')
    tap('Выбрать · OpenMoji')
    style('openmoji')
    tap('Добавить · Поддержка')
    tap('Добавить · Планы и дела')
    tap('Выше · Планы и дела')
    tap('Готово')
    expect(panel.get_by_role('tab').first).to_have_accessible_name('Планы и дела')
    tap('Поиск эмодзи')
    page.evaluate('keyboard(315)')
    page.wait_for_function("document.querySelector('.emoji-panel').getBoundingClientRect().bottom <= 436")
    panel.locator('input').fill('лиса')
    button('🦊').tap()
    expect(name).to_have_value('🦊 канал')
    page.evaluate('keyboard(0)')
    page.keyboard.press('Escape')
    expect(panel.locator('input')).to_have_count(0)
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
    tap('Настроить эмодзи')
    tap('Удалить · OpenMoji')
    style('system')
    tap('Удалить · Поддержка')
    tap('Готово')
    expect(panel.get_by_role('tab', name='Поддержка')).to_have_count(0)
    tap('Стикеры')
    tap('Отправить стикер · Котик')
    sent = page.locator('.bubble .sticker-art img')
    expect(sent).to_have_count(1)
    expect(field).to_have_text('Черновик')
    tap('Настроить стикеры')
    tap('Добавить · Живые эмоции')
    tap('Добавить · Пиксельные друзья')
    tap('Готово')
    tap('Живые эмоции')
    item = button('Отправить стикер · Объятие')
    item.click(delay=580)
    expect(sent).to_have_count(1)
    tap('В избранное')
    tap('Отправить')
    expect(sent).to_have_count(2)
    expect(field).to_have_text('Черновик')
    page.wait_for_function("document.querySelectorAll('.bubble .sticker-art img')[1].currentSrc.endsWith('.webp')")
    page.emulate_media(reduced_motion='reduce')
    page.wait_for_function("document.querySelectorAll('.bubble .sticker-art img')[1].currentSrc.endsWith('.svg')")
    page.emulate_media(reduced_motion='no-preference')
    tap('Настроить стикеры')
    panel.get_by_role('switch').tap()
    tap('Удалить · Живые эмоции')
    tap('Готово')
    tap('Избранные стикеры')
    expect(button('Отправить стикер · Объятие')).to_have_count(1)
    tap('Поиск стикеров')
    panel.locator('input').fill('лиса')
    tap('Отправить стикер · Лиса · привет')
    expect(sent).to_have_count(3)
    expect(field).to_have_text('Черновик')
    page.reload()
    expect(sent).to_have_count(3)
    expect(field).to_have_text('Черновик')
    page.wait_for_function("document.querySelectorAll('.bubble .sticker-art img')[1].currentSrc.endsWith('.svg')")
    page.locator('.composer__emoji').tap()
    tap('Стикеры')
    expect(button('Живые эмоции')).to_have_count(0)
    expect(button('Избранные стикеры')).to_have_count(1)
    expect(button('Недавние стикеры')).to_have_count(1)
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
