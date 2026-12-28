"""Переходы по истории. Запуск после npm run build с Playwright и Chromium."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import which
from threading import Thread

from playwright.sync_api import sync_playwright, expect


class Files(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def check(page, base, reduced):
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.add_init_script("""if (location.protocol==='http:') {
        localStorage.setItem('seans-bg-color', 'white');
        window.transitions = [];
        new MutationObserver(() => {
            const kind = document.documentElement.dataset.transition;
            if (kind) transitions.push(kind);
        }).observe(document, {subtree:true,attributes:true,attributeFilter:['data-transition']});
    }""")
    page.set_default_timeout(6500)
    top = page.locator('.screen[data-layer=top]')
    def ready():
        page.wait_for_function('!document.documentElement.dataset.transition')
    def route(path):
        page.wait_for_function('p => location.hash === "#" + p', arg=path)
        ready()
        expect(top).to_have_count(1)
    def tab(name):
        top.locator('.tabbar__item[aria-label="' + name + '"]').click()
        expect(top.locator('.tabbar__item[aria-current]')).to_have_attribute('aria-label', name)
        ready()
    def back():
        top.locator('button[aria-label="Назад"]:visible').first.click()
    def visit(path):
        page.goto('about:blank')
        page.goto(base + path)
        expect(top).to_be_visible()

    visit('/')
    tab('Задания')
    tab('Диагностика')
    page.go_back()
    expect(top.locator('.tabbar__item[aria-current]')).to_have_attribute('aria-label', 'Задания')
    page.go_forward()
    expect(top.locator('.tabbar__item[aria-current]')).to_have_attribute('aria-label', 'Диагностика')
    ready()
    for section, title, item, panel in [('tests', 'Диагностика', 'itt', 'conclusion'), ('tasks', 'Задания', 'worry', 'example')]:
        tab(title)
        target = f'/{section}/{item}'
        top.locator('.swipe-pager__page:not([inert]) [data-item="'+item+'"] .test-card').first.click()
        route(target)
        header = top.locator('.material-heading__status')
        expect(header).to_have_text('Настройка')
        switches = top.locator('.settings-switch')
        assert switches.count() >= 3
        for row in switches.all():
            button = row.locator('[role=switch]')
            icon = row.locator('[data-icon]')
            if not button.is_visible() or button.is_disabled():
                continue
            assert 'drop-shadow' in icon.evaluate('el => getComputedStyle(el).filter')
            assert 'linear-gradient' in icon.evaluate("el => getComputedStyle(el,'::before').backgroundImage")
            for _ in range(2):
                previous = button.get_attribute('aria-checked')
                button.click()
                expect(button).not_to_have_attribute('aria-checked', previous)
                assert icon.evaluate("el => el.getAnimations().some(a=>a.id==='row-'+el.dataset.icon)") != reduced

        for index, name in [(0, 'blank'), (1, panel)]:
            top.locator('.test-feed__links .chip').last.click()
            top.locator('.test-materials').first.locator('button').nth(index).click()
            page.wait_for_function('v=>history.state.panel?.view===v', arg=name)
            ready()
            expect(header).not_to_have_text('Настройка')
            page.go_back()
            expect(header).to_have_text('Настройка')
            ready()
            page.go_forward()
            expect(header).not_to_have_text('Настройка')
            ready()
            back()
            expect(header).to_have_text('Настройка')
            ready()
        back()
        route('/')
        expect(top.locator('.tabbar__item[aria-current]')).to_have_attribute('aria-label', title)
        page.go_forward()
        route(target)
        expect(header).to_have_text('Настройка')
        page.go_back()
        route('/')
        expect(top.locator('.tabbar__item[aria-current]')).to_have_attribute('aria-label', title)
    transitions = page.evaluate('window.transitions')
    if reduced:
        assert not transitions
    else:
        assert {'expand','collapse','forward','back','fade'} <= set(transitions), transitions

    visit('/chat/maxim/profile')
    for path in ['/chat/maxim/contact', '/chat/maxim', '/']:
        back()
        route(path)
    # Одно нажатие закрывает только меню, в том числе при одинаковом URL.
    for path, label in [('/chat/maxim', 'Меню чата'), ('/chat/maxim/contact', 'Меню контакта')]:
        visit(path)
        menu = top.get_by_role('menu')
        opener = top.get_by_role('button', name=label, exact=True)
        opener.click()
        expect(menu).to_be_visible()
        page.go_back()
        expect(menu).to_have_count(0)
        route(path)
        opener.click()
        expect(menu).to_be_visible()
        page.reload()
        expect(top).to_be_visible()
        page.wait_for_function('!history.state.temporary')
        back()
        route('/' if path == '/chat/maxim' else '/chat/maxim')

    visit('/chat/maxim/sent/missing')
    back()
    route('/chat/maxim')
    visit('/profile/edit')
    phone = top.locator('.pe__input [data-symbol=phone]')
    phone.locator('..').locator('input,textarea').first.focus()
    assert phone.evaluate("el=>el.getAnimations().some(a=>a.id==='row-phone')") != reduced
    back()
    route('/')
    expect(top.locator('.tabbar__item[aria-current]')).to_have_attribute('aria-label','Профиль')
    visit('/new/channel/type')
    for path in ['/new/channel','/new','/']:
        back()
        route(path)
    assert not errors, errors


if __name__ == '__main__':
    files = partial(Files, directory=str(Path(__file__).resolve().parents[1] / 'dist'))
    with ThreadingHTTPServer(('127.0.0.1', 0), files) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(executable_path=which('chromium'))
        for reduced in (True, False):
            page = browser.new_page(viewport={'width': 390, 'height': 844},
                                    reduced_motion='reduce' if reduced else 'no-preference')
            check(page, f'http://127.0.0.1:{server.server_port}/#', reduced)
            print('OK', 'reduced' if reduced else 'motion')
            page.close()
        browser.close()
        server.shutdown()
