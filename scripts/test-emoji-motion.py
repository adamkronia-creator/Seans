"""После npm run build запустить python scripts/test-emoji-motion.py."""
from shutil import which

from playwright.sync_api import expect, sync_playwright
from browser_server import serve_dist


def check_motion(browser, url, theme, width):
    page = browser.new_page(viewport={'width': width, 'height': 750}, has_touch=True, is_mobile=True)
    page.set_default_timeout(15000)
    page.add_init_script(f"localStorage.setItem('seans-theme', '{theme}')")
    requests = []
    page.on('request', lambda request: requests.append(request.url))
    page.goto(url)
    page.locator('.composer__emoji').tap()
    panel = page.locator('.emoji-panel')
    panel.get_by_role('tab', name='Psychoanalysis Collection').tap()
    assert not any('.wasm' in src for src in requests)
    panel.get_by_role('tab', name='Отношения и привязанность').tap()
    tile = panel.get_by_role('button', name='Psychoanalysis Collection · Проговаривание')
    expect(tile.locator('canvas[data-ready]')).to_have_count(1)
    tile.tap()
    page.get_by_role('button', name='Отправить', exact=True).tap()
    canvas = page.locator('.bubble canvas[data-ready]')
    expect(canvas).to_be_visible()
    frame = canvas.evaluate('el => el.toDataURL()')
    page.wait_for_function("frame => document.querySelector('.bubble canvas').toDataURL() !== frame", arg=frame)
    panel.get_by_role('button', name='Настроить эмодзи').tap()
    page.get_by_role('switch', name='Анимация эмодзи').tap()
    page.get_by_role('button', name='Назад к панели').tap()
    expect(page.locator('.bubble canvas')).to_have_count(0)
    expect(page.locator('.bubble img[src*="talk.svg"]')).to_be_visible()
    requests.clear()
    page.reload()
    expect(page.locator('.bubble img[src*="talk.svg"]')).to_be_visible()
    expect(page.locator('html')).to_have_attribute('data-static-emoji', '')
    assert not any('.wasm' in src or src.endswith('.lottie') for src in requests)
    page.close()


def check_cbt(browser, url):
    page = browser.new_page(viewport={'width': 320, 'height': 650}, has_touch=True, is_mobile=True)
    page.set_default_timeout(12000)
    # Настройки до появления КПТ. Собственный выбор для старых паков сохраняется.
    page.add_init_script("""if (!localStorage.getItem('seans-emoji-packs'))
        localStorage.setItem('seans-emoji-packs', JSON.stringify({
          emoji:['session','psychoanalysis'], favorites:['😊']}))""")
    page.goto(url)
    panel = page.locator('.emoji-panel')
    toggle = page.locator('.composer__emoji')
    toggle.tap()
    tab = panel.get_by_role('tab', name='КПТ', exact=True)
    expect(panel.get_by_role('tab', name='Clovlets')).to_have_count(0)
    tab.tap()
    tile = panel.get_by_role('button', name='КПТ · Автоматическая мысль')
    expect(tile.locator('img')).to_have_attribute('src', './packs/cbt/auto.svg')
    tile.tap()
    page.get_by_role('button', name='Отправить', exact=True).tap()
    sent = page.locator('.bubble img[src*="/cbt/"][src$="/auto.svg"]')
    expect(sent).to_have_attribute('src', './packs/cbt/auto.svg')
    page.emulate_media(reduced_motion='reduce')
    expect(sent).to_have_attribute('src', './packs/cbt/still/auto.svg')
    sent.evaluate('image => image.decode()')
    still = sent.screenshot()
    page.wait_for_timeout(450)
    assert sent.screenshot() == still
    panel.get_by_role('button', name='Настроить эмодзи').tap()
    page.get_by_role('switch', name='Показывать КПТ').tap()
    page.get_by_role('button', name='Назад к панели').tap()
    page.reload()
    expect(sent).to_be_visible()
    toggle.tap()
    expect(panel.get_by_role('tab', name='На приёме')).to_be_visible()
    expect(tab).to_have_count(0)
    page.close()


if __name__ == '__main__':
    with serve_dist() as server, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=which('chromium'))
        for theme, width in [('light', 390), ('night', 320)]:
            check_motion(browser, f'http://127.0.0.1:{server.server_port}/#/chat/favorites', theme, width)
            print('Проверено воспроизведение и отключение анимации', theme, width, flush=True)
        check_cbt(browser, f'http://127.0.0.1:{server.server_port}/#/chat/favorites')
        browser.close()
