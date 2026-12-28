"""После npm run build запустить python scripts/test-smol-settings.py с Playwright и Chromium."""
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
    page.goto(base + 'tests/')
    screen = page.locator('.screen[data-layer=top]')
    link = screen.get_by_role('button', name='Прототип настроек СМОЛ').first
    expect(link).to_be_visible()
    screen.get_by_role('button', name='Показать плитками').click()
    expect(screen.locator('.catalog-test-tiles .smol-settings-link').first).to_be_visible()
    link.click()
    panel = page.locator('.smol-stage')
    expect(panel).to_be_visible()
    for width, height in [(320, 568), (390, 844), (1024, 800)]:
        page.set_viewport_size(dict(width=width, height=height))
        assert panel.locator('.smol-content').evaluate('el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight + 1')

    def button(name):
        return panel.get_by_role('button', name=name, exact=True)

    shuffle = panel.get_by_role('switch', name='Перемешать вопросы')
    shuffle.click()
    button('Отменить изменения').click()
    expect(shuffle).to_have_attribute('aria-checked', 'false')
    panel.get_by_role('slider').press('Home')
    panel.get_by_role('checkbox').uncheck()
    expect(panel.get_by_role('slider')).to_be_disabled()
    button('Форма бланка').click()
    panel.get_by_role('radio', name='Женская').check()
    button('Сообщение клиенту').click()
    panel.get_by_role('textbox').fill('Можно начинать')
    button('Завершение').click()
    panel.get_by_role('radio', name='Свой текст').check()
    button('Сохранить').click()
    expect(panel.get_by_text('Введите текст завершения')).to_be_visible()
    panel.get_by_role('textbox').fill('Спасибо за ваши ответы')
    button('Сохранить').click()
    expect(panel.get_by_text('Настройки прототипа сохранены')).to_be_visible()
    page.reload()
    expect(panel.get_by_role('slider')).to_have_value('1')
    expect(panel.get_by_role('checkbox')).not_to_be_checked()
    button('Форма бланка').click()
    expect(panel.get_by_role('radio', name='Женская')).to_be_checked()
    button('Прохождение').click()

    preview = page.locator('.tp__phone')
    for auto in [False, True]:
        panel.get_by_role('checkbox').set_checked(auto)
        button('Просмотр').click()
        expect(preview.get_by_text('Можно начинать')).to_be_visible()
        preview.get_by_role('button', name='Начать').click()
        answers = preview.locator('.blank-answer')
        first = preview.locator('.blank-question__prompt').inner_text()
        answers.first.click()
        if not auto:
            page.wait_for_timeout(500)
            expect(preview.locator('.blank-question__prompt')).to_have_text(first)
            preview.get_by_role('button', name='Далее').click()
        expect(preview.locator('.blank-question__prompt')).not_to_have_text(first)
        page.keyboard.press('Escape')
        expect(preview).not_to_be_visible()
    button('Вернуться в библиотеку').click()
    expect(link).to_be_visible()
    screen.locator('.lib-card[data-item="smol"] :is(.test-tile,.test-card)').first.click()
    expect(screen.locator('.test-feed__page')).to_be_visible()
    expect(panel).to_have_count(0)
    assert not errors, errors


if __name__ == '__main__':
    handler = partial(StaticFiles, directory=str(Path(__file__).resolve().parents[1] / 'dist'))
    with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(executable_path=which('chromium'))
        page = browser.new_page(reduced_motion='reduce')
        page.set_default_timeout(10000)
        page.add_init_script("localStorage.setItem('seans-bg-color','white')")
        check(page, f'http://127.0.0.1:{server.server_port}/#/')
        browser.close()
        server.shutdown()
        print('OK — настройки СМОЛ и предпросмотр')
