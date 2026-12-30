"""После npm run build запустить python scripts/test-night-theme.py с Playwright и Chromium."""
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
    root = page.locator('html')
    panel = page.get_by_role('group', name='Тема приложения')
    gear = page.locator('.screen[data-layer=top] .chats-header__settings')

    def switch(label):
        choice = panel.get_by_role('button', name=label)
        choice.click()
        expect(choice).to_have_attribute('aria-pressed', 'true')
        expect(panel.locator('[aria-pressed=true]')).to_have_count(1)

    def verify(night):
        expect(root).to_have_attribute('data-ink', 'light' if night else 'dark')
        scheme = 'only dark' if night else 'only light'
        assert set(root.evaluate('el => getComputedStyle(el).colorScheme').split()) == set(scheme.split())
        expect(page.locator('meta[name=color-scheme]')).to_have_attribute('content', scheme)
        if night:
            expect(page.locator('meta[name=theme-color]')).to_have_attribute('content', '#182537')

    # Даже на устройстве с тёмной темой сначала действует светлая.
    page.goto(base)
    gear.click()
    verify(False)
    sheet = page.locator('.prefs')
    expect(sheet.locator('h1')).to_have_text('Настройка чатов')
    expect(panel).to_be_visible()
    height = sheet.bounding_box()['height']
    switch('Ночная')
    verify(True)
    assert sheet.bounding_box()['height'] == height
    expect(root).to_have_attribute('data-bg', '1')
    page.reload()
    expect(panel.get_by_role('button', name='Ночная')).to_have_attribute('aria-pressed', 'true')
    sheet.get_by_role('button', name='Назад').click()
    expect(gear).to_be_visible()
    verify(True)

    # Однотонный фон, сохранённый из профиля, не меняет тему.
    page.goto(base + 'profile/')
    page.get_by_role('button', name='Настройки профиля').click()
    page.get_by_text('Тема и фон', exact=True).click()
    page.get_by_role('button', name='Без обоев').click()
    expect(root).to_have_attribute('data-bg', 'white')
    verify(True)
    # На однотонном фоне цвет панели следует теме, расположение действий остаётся прежним.
    sheet = page.get_by_role('dialog', name='Тема и фон')
    close = sheet.get_by_role('button', name='Закрыть', exact=True)
    expect(close).to_have_css('height', '48px')
    night_fill = close.evaluate('el => getComputedStyle(el).backgroundColor')
    switch('Как в системе')
    page.emulate_media(color_scheme='light')
    verify(False)
    expect(close).not_to_have_css('background-color', night_fill)
    page.emulate_media(color_scheme='dark')
    verify(True)
    expect(close).to_have_css('background-color', night_fill)
    expect(root).to_have_attribute('data-bg', 'white')

    # Прямая ссылка при медленной загрузке приложения. Стили и HTML уже пришли.
    tab = page.context.new_page()
    tab.route('**/*.js', lambda route: route.abort())
    tab.goto(base + 'tests/')
    assert set(tab.evaluate('getComputedStyle(document.documentElement).colorScheme').split()) == {'dark', 'only'}
    expect(tab.locator('.startup')).to_have_css('background-color', 'rgb(24, 37, 55)')
    tab.unroute('**/*.js')
    tab.reload()
    tab.get_by_role('button', name='Настройки диагностики').click()
    tab.get_by_role('button', name='Светлая', exact=True).click()
    verify(False)
    expect(panel.get_by_role('button', name='Светлая')).to_have_attribute('aria-pressed', 'true')
    tab.close()
    switch('Ночная')
    page.goto(base + 'tests/smol')
    heading = page.locator('.screen[data-layer=top] .test-feed__bar .material-heading')
    expect(heading).to_be_visible()
    assert heading.evaluate("""el => {
        const ctx = document.createElement('canvas').getContext('2d');
        ctx.fillStyle = getComputedStyle(el).backgroundColor;
        ctx.fillRect(0, 0, 1, 1);
        const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
        return Math.max(r, g, b) < 80 && a > 220;
    }""")
    assert not errors, errors


if __name__ == '__main__':
    handler = partial(StaticFiles, directory=str(Path(__file__).resolve().parents[1] / 'dist'))
    with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(executable_path=which('chromium'))
        context = browser.new_context(viewport={'width': 360, 'height': 740}, color_scheme='dark', reduced_motion='reduce')
        check(context.new_page(), f'http://127.0.0.1:{server.server_port}/#/')
        browser.close()
        server.shutdown()
        print('OK — светлая, ночная и системная темы')
