"""Проверки до загрузки стилей других разделов. Запуск после npm run build."""
from shutil import which

from playwright.sync_api import expect, sync_playwright
from browser_server import serve_dist


def check(browser, base, theme, width):
    page = browser.new_page(viewport={'width': width, 'height': 750}, reduced_motion='reduce', has_touch=True)
    page.set_default_timeout(12000)
    page.add_init_script(f"""if (location.protocol === 'http:') {{
        localStorage.setItem('seans-bg-color', 'white');
        localStorage.setItem('seans-theme', '{theme}');
    }}""")
    top = page.locator('.screen[data-layer=top]')

    def visit(path):
        # Обязательно новый документ, иначе уже подключённые стили скрывают сбой.
        page.goto('about:blank')
        page.goto(base + path)
        page.evaluate('document.fonts.ready')

    visit('profile/')
    expect(top.locator('.profile__scroll')).to_have_css('width', f'{width}px')
    tabs = top.locator('.profile-sections [role=tablist]')
    expect(tabs).to_have_css('width', f'{width - 32}px')
    assert tabs.evaluate('e => e.scrollWidth <= e.clientWidth')
    for button in tabs.get_by_role('tab').all():
        button.tap()
        expect(button).to_have_attribute('aria-selected', 'true')

    visit('profile/edit')
    expect(top.locator('.pe__scroll')).to_have_css('width', f'{width}px')
    for title in ('Контактная информация', 'Общая информация'):
        header = top.get_by_role('heading', name=title, exact=True)
        expect(header).to_be_visible()
        assert header.evaluate('el => el.getBoundingClientRect().left - el.closest("section").getBoundingClientRect().left') == 16

    visit('profile/photos')
    gallery = top.locator('.ptabs')
    expect(gallery).to_have_css('border-left-width', '4px')
    expect(gallery).to_have_css('border-right-width', '4px')
    expect(gallery.get_by_role('tab').first).to_be_visible()
    assert gallery.get_by_role('tab').first.bounding_box()['x'] == 20

    visit('')
    row = top.locator('.messages--dialogs .screen-header__chips')
    expect(row).to_have_css('height', '48px')
    badge = row.locator('.chip > .badge').first
    expect(badge).to_have_css('width', '24px')
    expect(badge).to_have_css('height', '24px')
    page.close()


if __name__ == '__main__':
    with serve_dist() as server, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=which('chromium'))
        for theme, width in [('light', 390), ('night', 320)]:
            check(browser, f'http://127.0.0.1:{server.server_port}/#/', theme, width)
            print('Профиль, редактор и чипсы', theme, width, flush=True)
        browser.close()
