"""После npm run build запустить python scripts/test-emoji-motion.py."""
import json
from pathlib import Path
from shutil import which
from zipfile import ZipFile

from playwright.sync_api import expect, sync_playwright
from browser_server import serve_dist


def check_assets():
    packs = Path(__file__).resolve().parents[1] / 'dist' / 'packs'
    for name, count in [('session', 56), ('psychoanalysis', 60), ('cbt', 60)]:
        folder = packs / name
        animations = list(folder.glob('*.lottie'))
        assert len(animations) == count, name
        assert {file.stem for file in animations} == {file.stem for file in (folder / 'still').glob('*.svg')}
        for file in animations:
            assert file.stat().st_size <= 10 * 1024, file
            with ZipFile(file) as archive:
                manifest = json.loads(archive.read('manifest.json'))
                assert manifest['version'] == '2', file
                [entry] = manifest['animations']
                data = json.loads(archive.read(f"a/{entry['id']}.json"))
                assert (data['w'], data['h'], data['fr']) == (512, 512, 30), file
                assert 0 < data['op'] - data['ip'] <= 90, file
                assert data['layers'] and not any('p' in asset for asset in data.get('assets', [])), file


def check_motion(browser, url, theme, width):
    page = browser.new_page(viewport={'width': width, 'height': 750}, has_touch=True, is_mobile=True)
    page.set_default_timeout(15000)
    page.add_init_script(f"localStorage.setItem('seans-theme', '{theme}')")
    requests = []
    page.on('request', lambda request: requests.append(request.url))
    page.goto(url)
    page.locator('.composer__emoji').tap()
    panel = page.locator('.emoji-panel')
    tab = panel.get_by_role('tab', name='Psychoanalysis Collection')
    expect(tab).to_be_visible()
    expect(panel.locator('.emoji-panel__tabs canvas')).to_have_count(0)
    assert not any('.wasm' in src or src.endswith('.lottie') for src in requests)
    tab.tap()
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
    assert not any('.wasm' in src or src.endswith('.lottie') for src in requests)
    page.close()


def check_cbt(browser, url):
    page = browser.new_page(viewport={'width': 320, 'height': 650}, has_touch=True, is_mobile=True)
    page.set_default_timeout(12000)
    # Новый набор доступен автоматически. Отключённые остаются скрытыми.
    page.add_init_script("""if (!localStorage.getItem('seans-emoji-packs'))
        localStorage.setItem('seans-emoji-packs', JSON.stringify({
          catalog:['session','clovlets','psychoanalysis'], emoji:['session','psychoanalysis'], favorites:['😊']}))""")
    page.goto(url)
    panel = page.locator('.emoji-panel')
    toggle = page.locator('.composer__emoji')
    toggle.tap()
    tab = panel.get_by_role('tab', name='КПТ', exact=True)
    expect(panel.get_by_role('tab', name='Clovlets')).to_have_count(0)
    tab.tap()
    tile = panel.get_by_role('button', name='КПТ · Автоматическая мысль')
    expect(tile.locator('canvas[data-ready]')).to_be_visible()
    tile.tap()
    page.get_by_role('button', name='Отправить', exact=True).tap()
    sent = page.locator('.bubble img[src*="/cbt/"][src$="/auto.svg"]')
    expect(page.locator('.bubble canvas[data-ready]')).to_be_visible()
    page.emulate_media(reduced_motion='reduce')
    expect(sent).to_have_attribute('src', './packs/cbt/still/auto.svg')
    expect(page.locator('.bubble canvas')).to_have_count(0)
    sent.evaluate('image => image.decode()')
    # На узком экране плашка «Сегодня» исчезает поверх угла прозрачного эмодзи.
    # Скрываем только её на время снимков, сохраняя геометрию и анимации.
    hide_date = '.chat__day { visibility: hidden !important; }'
    still = sent.screenshot(style=hide_date)
    page.wait_for_timeout(450)
    expect(page.locator('.bubble canvas')).to_have_count(0)
    assert sent.screenshot(style=hide_date) == still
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
    check_assets()
    with serve_dist() as server, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=which('chromium'))
        for theme, width in [('light', 390), ('night', 320)]:
            check_motion(browser, f'http://127.0.0.1:{server.server_port}/#/chat/favorites', theme, width)
            print('Проверено воспроизведение и отключение анимации', theme, width, flush=True)
        check_cbt(browser, f'http://127.0.0.1:{server.server_port}/#/chat/favorites')
        browser.close()
