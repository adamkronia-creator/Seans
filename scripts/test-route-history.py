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
        // Фиксируем запуск через Web Animations, даже если анимация уже
        // завершилась к моменту следующего обращения из Playwright.
        window.rowStarts = new WeakMap();
        const animate = Element.prototype.animate;
        Element.prototype.animate = function(...args) {
            const result = animate.apply(this, args);
            if (this.dataset.symbol && result.id === 'row-' + this.dataset.symbol) {
                rowStarts.set(this, (rowStarts.get(this) || 0) + 1);
            }
            return result;
        };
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
                before = icon.evaluate('el => rowStarts.get(el) || 0')
                button.click()
                expect(button).not_to_have_attribute('aria-checked', previous)
                after = icon.evaluate('el => rowStarts.get(el) || 0')
                assert after - before == (0 if reduced else 1), (before, after, reduced)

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
    before = phone.evaluate('el => rowStarts.get(el) || 0')
    phone.locator('..').locator('input,textarea').first.focus()
    after = phone.evaluate('el => rowStarts.get(el) || 0')
    assert after - before == (0 if reduced else 1), (before, after, reduced)
    back()
    route('/')
    expect(top.locator('.tabbar__item[aria-current]')).to_have_attribute('aria-label','Профиль')
    visit('/new/channel/type')
    for path in ['/new/channel','/new','/']:
        back()
        route(path)
    assert not errors, errors



def check_tabbar(page, base, reduced):
    page.add_init_script("""window.dockMotion = [];
        document.addEventListener('animationstart', e => {
            if (['symbol-in', 'symbol-out', 'tab-select', 'tab-release'].includes(e.animationName)) {
                dockMotion.push(e.animationName);
            }
        }, true);""")
    top = page.locator('.screen[data-layer=top]')
    center = page.locator('.tabbar__create:visible').last

    def visit(path):
        page.goto('about:blank')
        page.goto(base + path)
        expect(center).to_be_visible()
        page.wait_for_function('!document.querySelector(".tabbar__outgoing")')

    def change(click, icon, section=False, swap=True):
        page.evaluate('dockMotion.length = 0')
        click()
        expect(center).to_have_attribute('data-action', icon)
        page.wait_for_function('!document.documentElement.dataset.transition && !document.querySelector(".tabbar__outgoing")')
        # Смотрим и снимки страниц, и смену рисунка внутри текущего экрана.
        events = page.evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(dockMotion))))')
        expected = []
        if not reduced:
            if swap:
                expected += ['symbol-out', 'symbol-in']
            if section:
                expected += ['tab-select', 'tab-release']
        assert sorted(events) == sorted(expected), (icon, events, expected)

    def tab(name):
        return top.locator('.tabbar__item[aria-label="' + name + '"]').click

    visit('/')
    change(tab('Диагностика'), 'plus', section=True, swap=False)
    change(tab('Профиль'), 'add-info', section=True)
    for name, icon in [('Посты', 'write-post'), ('Галерея', 'add-photo'),
                       ('Статьи', 'write-article'), ('Информация', 'add-info')]:
        change(top.get_by_role('tab', name=name, exact=True).click, icon)
    change(center.click, 'done')
    change(center.click, 'add-info')
    change(tab('Задания'), 'plus', section=True)
    change(tab('Чаты'), 'plus', section=True, swap=False)
    change(center.click, 'add-contact')
    change(top.get_by_text('Создать канал', exact=True).click, 'next')
    change(page.go_back, 'add-contact')

    visit('/tests/')
    change(top.locator('.catalog-search input').first.click, 'filter')
    change(top.locator('.search-field__back').click, 'plus')
    card = top.locator('.swipe-pager__page:not([inert]) [data-item="itt"] .test-card').first
    change(lambda: card.click(button='right'), 'send')
    change(center.click, 'close')
    change(center.click, 'send')
    for path, item in [('/tests/', 'itt'), ('/tasks/', 'evidence')]:
        visit(path)
        target = top.locator(f'.swipe-pager__page:not([inert]) [data-item="{item}"] .test-card').first
        change(target.click, 'send')
        change(center.click, 'play')
        change(page.go_back, 'send')
        change(center.click, 'play')
        change(center.click, 'next')
        change(center.click, 'bowl', swap=False)
        expect(center.locator('.pass-symbol')).to_have_attribute('data-phase', 'fill')


if __name__ == '__main__':
    files = partial(Files, directory=str(Path(__file__).resolve().parents[1] / 'dist'))
    with ThreadingHTTPServer(('127.0.0.1', 0), files) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(executable_path=which('chromium'))
        for reduced in (True, False):
            page = browser.new_page(viewport={'width': 390, 'height': 844},
                                    reduced_motion='reduce' if reduced else 'no-preference')
            check(page, f'http://127.0.0.1:{server.server_port}/#', reduced)
            check_tabbar(page, f'http://127.0.0.1:{server.server_port}/#', reduced)
            print('OK', 'reduced' if reduced else 'motion')
            page.close()
        browser.close()
        server.shutdown()
