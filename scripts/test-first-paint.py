"""После npm run build запустить python scripts/test-first-paint.py с Playwright и Chromium."""
import asyncio
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import which
from threading import Thread
from urllib.parse import urlparse

from playwright.async_api import async_playwright, expect


class StaticFiles(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


async def hold(page, pattern):
    gate = asyncio.Event()

    async def pause(route):
        await gate.wait()
        await route.continue_()

    await page.route(pattern, pause)
    return gate


async def boxes(page, selector, count):
    items = page.locator(selector)
    await expect(items.first).to_be_visible()
    return await items.evaluate_all("""(items, count) => items.slice(0, count).map(item => {
        const {x, y, width, height} = item.getBoundingClientRect();
        return [x, y, width, height];
    })""", count)


def compare(before, after):
    assert len(before) == len(after) > 0, (before, after)
    for a, b in zip(before, after):
        assert all(abs(x - y) <= 1 for x, y in zip(a, b)), (a, b)


async def cold_start(browser, url, tab, width, motion):
    page = await browser.new_page(viewport={'width': width, 'height': 740}, has_touch=True,
                                  is_mobile=True, reduced_motion=motion)
    scripts = set()
    page.on('request', lambda req: scripts.add(Path(urlparse(req.url).path).name) if req.resource_type == 'script' else None)
    page.set_default_timeout(12000)
    await page.add_init_script("localStorage.setItem('seans-bg-color', 'white')")
    app = await hold(page, '**/assets/index-*.js')
    settings = await hold(page, '**/assets/*Settings-*.js')
    chats = tab == 'messages'
    images = await hold(page, '**/assets/*.jpg' if chats else '**/assets/*.webp')
    if width == 390:
        await page.add_init_script(f"history.replaceState({{rootTab: '{tab}'}}, '')")
    await page.goto(url if chats or width == 390 else url + tab + '/', wait_until='commit')
    first = await boxes(page, '.startup__row', 1)
    search = await boxes(page, '.startup__search', 1)
    preloads = page.locator('link[rel=preload]')
    names = await preloads.evaluate_all('links => links.map(link => link.dataset.start)')
    assert names == ['font', 'font', tab] + ([tab] if chats else []), names
    animated = await page.locator('.startup').evaluate('el => el.getAnimations({subtree:true}).length > 0')
    assert animated == (motion != 'reduce')
    app.set()
    await expect(page.locator('.startup')).to_have_count(0)
    await expect(page.locator('img[data-image=pending]').first).to_be_visible()
    assert await page.evaluate("""document.fonts.check('16px "Inter Variable"', 'Я0')""")
    images.set()
    await expect(page.locator('img[data-image=ready]').first).to_be_visible()
    await page.wait_for_function("""() => [...document.querySelectorAll('link[rel=preload]')]
        .every(link => performance.getEntriesByName(link.href).length)""")
    requests = await preloads.evaluate_all('links => links.map(link => performance.getEntriesByName(link.href).length)')
    assert all(n == 1 for n in requests), requests
    compare(search, await boxes(page, '.screen .search-field', 1))
    compare(first, await boxes(page, '.messages__rows .chat-item' if chats else '.test-card', 1))
    if not chats:
        assert await page.locator('.lib-card__cover').first.evaluate(
            "img => img.currentSrc === document.querySelector('link[rel=preload][as=image]').href")
        await page.locator('.test-card').first.tap()
        await expect(page.locator('.settings-skeleton')).to_be_visible()
        await page.wait_for_timeout(450)  # завершается переход между экранами
        panels = await boxes(page, '.settings-skeleton .skeleton-card', 3)
        settings.set()
        # При короткой обложке «Завершение» уже в зоне видимости и появляется со сдвигом.
        # Сравниваем с заглушкой после завершения анимации входа.
        selector = '[data-layer=top] .tf-entry-panel'
        await expect(page.locator(selector).nth(2)).to_be_visible()
        await page.locator(selector).evaluate_all('''async items => {
            await new Promise(requestAnimationFrame);
            await Promise.allSettled(items.slice(0, 3).flatMap(el => el.getAnimations().map(a => a.finished)));
        }''')
        compare(panels, await boxes(page, selector, 3))
    # Библиотека заданий не должна запрашивать бланки и заключения тестов через общие элементы.
    forbidden = ['pdfmake-', 'vfs_fonts-']
    if tab != 'tests':
        forbidden.extend(['TestSettings-', 'testBlank-', 'conclusions-', 'clientResults-'])
    if tab != 'tasks':
        forbidden.append('TaskSettings-')
    assert not any(name.startswith(tuple(forbidden)) for name in scripts), (tab, scripts)
    await page.close()
    print(tab, width, motion, 'OK')


async def check_fallback(browser, url):
    page = await browser.new_page()
    await page.add_init_script("""localStorage.setItem('seans-bg-color', 'white');
        Object.defineProperty(navigator, 'connection', {value: {saveData: true}});""")
    fonts = await hold(page, '**/*.woff2')
    await page.goto(url, wait_until='domcontentloaded')
    # Пока шрифт в пути, первый кадр остаётся видимым. Затем срабатывает запасной таймер.
    await page.wait_for_timeout(70)
    assert await page.locator('.startup').is_visible()
    await expect(page.locator('.messages__rows .chat-item').first).to_be_visible(timeout=3000)
    await expect(page.locator('link[rel=preload][as=image]')).to_have_count(0)
    assert not await page.evaluate("""document.fonts.check('16px "Inter Variable"', 'Я0')""")
    fonts.set()
    await page.evaluate('document.fonts.ready')
    await expect(page.locator('.app')).to_have_count(1)
    await page.close()

    page = await browser.new_page()
    await page.goto(url)
    await expect(page.locator('.messages__rows .chat-item').first).to_be_visible()
    await expect(page.locator('link[rel=preload], .startup, img[data-image]')).to_have_count(0)
    await page.close()
    print('Задержка шрифта, экономия трафика и другой фон OK')


async def check_save_data(browser, url):
    page = await browser.new_page(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
    await page.add_init_script("Object.defineProperty(navigator, 'connection', {value: {saveData: true}})")
    for tab in ['tests', 'tasks']:
        await page.goto(url + tab + '/')
        card = page.locator('.screen[data-layer=top] .test-card').first
        await expect(card).to_be_visible()
        await page.evaluate('new Promise(resolve => requestIdleCallback(() => resolve(true)))')
        await page.wait_for_load_state('networkidle')
        assert not await page.evaluate(r"""performance.getEntriesByType('resource').some(
            e => /\/(Task|Test)Settings-.*[.]js$/.test(e.name))"""), tab
        await card.tap()
        await expect(page.locator('.screen[data-layer=top] .tf-entry-panel').first).to_be_visible()
        await page.goto('about:blank')
    await page.close()
    print('При экономии трафика настройки загружаются только после нажатия')


async def main(url):
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(executable_path=which('chromium'))
        for width, motion in [(320, 'reduce'), (360, 'no-preference'), (390, 'reduce')]:
            for tab in ['messages', 'tests', 'tasks']:
                await cold_start(browser, url, tab, width, motion)
        await check_fallback(browser, url)
        await check_save_data(browser, url)
        await browser.close()


if __name__ == '__main__':
    dist = Path(__file__).resolve().parents[1] / 'dist'
    handler = partial(StaticFiles, directory=str(dist))
    with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        asyncio.run(main(f'http://127.0.0.1:{server.server_port}/#/'))
        server.shutdown()
