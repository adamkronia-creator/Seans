"""Проверка прототипа СМОЛ в Chromium после npm run build."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import which
from threading import Thread

from playwright.sync_api import expect, sync_playwright


class Files(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def profile(screen, count):
    chart = screen.locator('.sm-chart')
    expect(chart.locator('button')).to_have_count(count)
    # Сравнение координат в пикселях экрана с учётом масштаба SVG.
    assert chart.evaluate("""el => {
        const line = el.querySelector('polyline');
        return [...el.querySelectorAll('i')].every((dot, i) => {
            const point = line.points[i].matrixTransform(line.getScreenCTM());
            const box = dot.getBoundingClientRect();
            return Math.abs(point.x - box.x - box.width / 2) < 1 &&
                   Math.abs(point.y - box.y - box.height / 2) < 1;
        });
    }""")


def check(page, base):
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.add_init_script("localStorage.setItem('seans-bg-color', 'white')")
    page.goto(base + '/tests/')
    page.locator('.smol-entry').first.click()
    screen = page.locator('.screen[data-layer=top] .sm')
    main = screen.locator('footer button')
    expect(main).to_have_text('Начать тест')
    screen.locator('.sm-docs button').last.click()
    profile(screen, 8)
    screen.locator('.sm-chart button').nth(1).click()
    expect(screen.locator('.sm-scale h2')).to_contain_text('Депрессия')
    screen.get_by_text('Контрольные', exact=True).click()
    profile(screen, 3)
    page.go_back()
    screen.get_by_text('Женская', exact=True).click()
    screen.get_by_role('switch', name='Перемешать вопросы').click()
    main.click()
    first = screen.locator('.sm-question h2').inner_text()
    screen.locator('.sm-flag').click()
    screen.get_by_text('Верно', exact=True).click()
    expect(screen.locator('.sm-question h2')).not_to_have_text(first)
    screen.get_by_text('Бланк', exact=True).click()
    sheet = screen.locator('.sm-sheet')
    expect(sheet.locator('section')).to_have_count(71)
    expect(sheet.locator('section').first.locator('p')).to_have_text(first)
    page.reload()
    screen.get_by_text('Закладки · 1').click()
    expect(sheet.locator('section:visible')).to_have_count(1)
    expect(sheet.locator('section:visible p')).to_have_text(first)
    screen.locator('.sm-map-open').click()
    screen.locator('.sm-grid button').last.click()
    expect(sheet.locator('section').last).to_be_in_viewport()
    screen.get_by_text('Без ответа · 70').click()
    expect(sheet.locator('section:visible')).to_have_count(70)
    # Ответить на оставшиеся пункты в одном кадре, проверить завершение и защиту от повторной правки.
    sheet.locator('section:visible .sm-choices button:first-child').evaluate_all('bs => bs.forEach(b => b.click())')
    expect(main).to_have_text('Завершить тест')
    main.click()
    expect(screen.locator('.sm-report-head')).to_contain_text('Женская форма')
    expect(screen.locator('tr')).to_have_count(11)
    expect(screen.locator('.sm-validity')).to_contain_text('осторожной интерпретации')
    profile(screen, 8)
    page.go_back()
    screen.locator('.sm-docs button').first.click()
    expect(sheet.locator('.sm-choices button:enabled')).to_have_count(0)
    page.go_back()
    screen.get_by_text('Начать заново', exact=True).click()
    screen.get_by_text('Удалить и начать заново').click()
    expect(main).to_have_text('Начать тест')
    page.go_back()
    expect(page.locator('.smol-entry').first).to_be_visible()
    assert not errors, errors


if __name__ == '__main__':
    files = partial(Files, directory=str(Path(__file__).resolve().parents[1] / 'dist'))
    with ThreadingHTTPServer(('127.0.0.1', 0), files) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(executable_path=which('chromium'))
        for width, height, motion in [(320, 640, 'reduce'), (1280, 900, 'no-preference')]:
            page = browser.new_page(viewport=dict(width=width, height=height), reduced_motion=motion)
            page.set_default_timeout(7000)
            check(page, f'http://127.0.0.1:{server.server_port}/#')
            print('OK', width, height)
            page.close()
        browser.close()
        server.shutdown()
