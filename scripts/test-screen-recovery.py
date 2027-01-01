"""Медленная загрузка, смена сборки, обрыв сети. Нужен собранный dist."""
from http.server import ThreadingHTTPServer
from pathlib import Path
from shutil import which
from threading import Event, Thread

from playwright.sync_api import expect, sync_playwright
from browser_server import StaticFiles

ROOT = Path(__file__).resolve().parents[1] / 'dist'
TOP = '.screen[data-layer=top] '


class ReleaseServer(StaticFiles):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def do_GET(self):
        # В Playwright 1.56 фоновый загрузчик может обращаться к серверу
        # даже при navigator.onLine === false. Обрываем и эти соединения.
        if self.server.offline:
            self.close_connection = True
            return
        if self.path.startswith('/assets/ProfilePage-') and self.path.endswith('.js'):
            self.server.gate.wait(12)
            if self.server.missing:
                self.send_error(404)
                return
        if self.path in ('/', '/index.html') and self.server.updated:
            html = (ROOT / 'index.html').read_bytes().replace(b'<body>', b'<body data-updated>')
            self.send_response(200)
            self.send_header('Content-Type', 'text/html; charset=utf-8')
            self.send_header('Content-Length', str(len(html)))
            self.end_headers()
            self.wfile.write(html)
            return
        super().do_GET()


def check(browser, server):
    url = f'http://127.0.0.1:{server.server_port}/#/'
    # У прямой ссылки нет истории внутри приложения. Выйти можно даже без модуля.
    direct = browser.new_page(viewport={'width': 320, 'height': 700}, reduced_motion='reduce')
    direct.goto(url + 'profile/', wait_until='domcontentloaded')
    direct.locator(TOP + '.screen-loading').get_by_role('button', name='Назад').click()
    expect(direct.locator(TOP + '.messages--dialogs')).to_be_visible()

    page = browser.new_page(viewport={'width': 390, 'height': 750}, has_touch=True, reduced_motion='reduce')
    page.set_default_timeout(12000)
    page.goto(url)
    page.wait_for_function('!!navigator.serviceWorker.controller')
    page.locator(TOP + 'button[aria-label="Профиль"]').tap()
    loading = page.locator(TOP + '.screen-loading')
    expect(loading).to_contain_text('Загрузка профиля')
    expect(loading.get_by_role('button', name='Назад')).to_be_visible()
    server.gate.set()
    error = page.locator(TOP + '.screen-error')
    expect(error).to_be_visible()
    direct.close()
    # Меняем только метку документа. Из старого кэша она прийти не может.
    server.missing = False
    server.updated = True
    with page.expect_navigation():
        error.get_by_role('button', name='Обновить').tap()
    expect(page.locator(TOP + '.profile__scroll')).to_be_visible()
    expect(page.locator('body[data-updated]')).to_have_count(1)
    page.close()

    page = browser.new_page(viewport={'width': 320, 'height': 700}, reduced_motion='reduce')
    page.goto(url)
    page.wait_for_function('!!navigator.serviceWorker.controller')
    server.offline = True
    page.context.set_offline(True)
    page.locator(TOP + 'button[aria-label="Профиль"]').click()
    expect(page.locator(TOP + '.screen-error')).to_contain_text('нужен интернет')
    server.offline = False
    page.context.set_offline(False)
    with page.expect_navigation():
        page.get_by_role('button', name='Обновить').click()
    expect(page.locator(TOP + '.profile__scroll')).to_be_visible()
    server.offline = True
    page.context.set_offline(True)
    page.reload()
    expect(page.locator(TOP + '.profile__scroll')).to_be_visible()
    page.close()


if __name__ == '__main__':
    with ThreadingHTTPServer(('127.0.0.1', 0), ReleaseServer) as server, sync_playwright() as pw:
        server.gate = Event()
        server.missing = True
        server.offline = False
        server.updated = False
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(executable_path=which('chromium'))
        try:
            check(browser, server)
            print('Обновление после ошибки, восстановление сети и повторный вход без сети OK')
        finally:
            server.gate.set()
            browser.close()
            server.shutdown()
