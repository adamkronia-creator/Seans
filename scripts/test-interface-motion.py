"""Проверка production-сборки в Chromium. Геометрия и объём работы важнее частоты кадров машины CI."""
from shutil import which
from statistics import median

from playwright.sync_api import expect, sync_playwright
from browser_server import serve_dist

TOP = '.screen[data-layer=top] '


def check_tab(page, url):
    # Держим модуль дольше снимка перехода. Во время ожидания можно уйти в чаты.
    held = []
    page.route('**/assets/TestsPage-*.js', lambda route: held.append(route))
    page.goto(url)
    tabs = page.locator(TOP + '.tabbar')
    diagnostics = tabs.get_by_role('button', name='Диагностика')
    diagnostics.click()
    loading = page.locator(TOP + '.screen-loading--catalog')
    expect(loading).to_be_visible()
    page.wait_for_function('!document.documentElement.dataset.transition')
    expect(loading.locator('.startup__row').first).to_be_visible()
    expect(diagnostics).to_have_attribute('aria-current', 'page')
    tabs.get_by_role('button', name='Чаты', exact=True).click()
    expect(page.locator(TOP + '.messages--dialogs')).to_be_visible()
    assert held
    for route in held:
        route.continue_()
    page.unroute('**/assets/TestsPage-*.js')
    diagnostics.click()
    expect(page.locator(TOP + '.test-card').first).to_be_visible()
    expect(loading).to_have_count(0)


def check_composer(page, url):
    page.goto(url + 'chat/maxim')
    field = page.locator('.composer__input')
    field.fill('Проверка')
    # Первый вызов панели после потери сети. В этой вкладке отключён service worker.
    page.context.set_offline(True)
    page.locator('.composer__emoji').tap()
    expect(page.locator('.emoji-panel__item').first).to_be_visible()
    expect(field).to_have_text('Проверка')
    page.context.set_offline(False)
    page.evaluate('document.fonts.ready')
    page.wait_for_function("""() => !document.querySelector('.composer-wrap')
        .getAnimations({subtree:true}).some(a => a.playState === 'running')""")
    session = page.context.new_cdp_session(page)
    session.send('Performance.enable')

    def recalculations():
        return next(m['value'] for m in session.send('Performance.getMetrics')['metrics']
                    if m['name'] == 'RecalcStyleCount')

    before = recalculations()
    samples = page.evaluate("""async () => {
        const button = document.querySelector('.emoji-panel__item');
        const field = document.querySelector('.composer__input');
        const frame = () => new Promise(resolve => requestAnimationFrame(() => resolve(performance.now())));
        const times = [];
        for (let i = 0; i < 10; i++) {
            const text = field.innerText;
            const start = await frame();
            button.click();
            await frame();
            times.push(Math.round(await frame() - start));
            if (field.innerText !== text + button.dataset.emoji) throw Error('Вставка в черновик');
        }
        return times;
    }""")
    count = recalculations() - before
    print('Ввод, медиана до второго кадра (мс)', median(samples), 'пересчёты стилей', count, flush=True)
    # При повторной раскладке всей сетки на каждую вставку было 120+ пересчётов.
    assert count < 90, (count, samples)
    session.detach()

    # Между двумя событиями scroll браузер может сдвинуть ленту сразу на
    # несколько экранов. Проверяем запас готовых кнопок в обоих направлениях.
    sample = page.evaluate("""async () => {
        const box = document.querySelector('.emoji-panel__scroll');
        const frame = () => new Promise(requestAnimationFrame);
        const counts = [];
        for (const y of [0, 750, 1500, 2250, 3000, 2250, 1500, 750, 0]) {
            box.scrollTop = y;
            const {top, bottom} = box.getBoundingClientRect();
            const visible = [...box.querySelectorAll('.emoji-panel__item')].filter(button => {
                const b = button.getBoundingClientRect();
                return b.top < bottom && b.bottom > top;
            });
            counts.push([box.scrollTop, visible.length]);
            await frame();
            await frame();
            await frame();
        }
        return counts;
    }""")
    assert max(y for y, _ in sample) >= 3000 and all(n for _, n in sample), sample
    expect(page.locator('.screen-error')).to_have_count(0)


if __name__ == '__main__':
    with serve_dist() as server, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=which('chromium'))
        for width, theme in [(390, 'light'), (320, 'night')]:
            page = browser.new_page(viewport={'width': width, 'height': 750}, has_touch=True,
                                    is_mobile=True, service_workers='block')
            page.set_default_timeout(12000)
            page.add_init_script(f"""if (location.protocol === 'http:') {{
                localStorage.setItem('seans-theme', '{theme}');
                localStorage.setItem('seans-bg-color', 'white');
            }}""")
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)))
            url = f'http://127.0.0.1:{server.server_port}/#/'
            check_tab(page, url)
            page.goto('about:blank')
            check_composer(page, url)
            assert not errors, errors
            print('Панель, прокрутка и навигация', theme, width, 'OK')
            page.close()
        browser.close()
