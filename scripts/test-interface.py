"""Проверка одинаковой вёрстки со старыми настройками, с обоями и без них."""
from shutil import which

from playwright.sync_api import expect, sync_playwright

from browser_server import serve_dist


def check(page, base):
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    top = page.locator('.screen[data-layer=top]')
    profile = top.locator('.profile-portrait')
    wallpaper = top.locator('.profile > .test-wallpaper')

    def layout():
        expect(profile).to_be_visible()
        expect(top.locator('.profile-seal')).to_be_visible()
        expect(top.locator('.profile__card').first).to_be_visible()
        expect(top.locator('.profile__status-edit')).to_be_visible()
        page.evaluate('document.fonts.ready')
        return top.evaluate("""screen => ['.profile-portrait', '.profile__name', '.profile__card',
            '.profile__status-edit'].map(sel => {
                const {x,y,width,height} = screen.querySelector(sel).getBoundingClientRect();
                return [x,y,width,height];
            })""")

    def open_background():
        profile.get_by_role('button', name='Изменить фон приложения').click()
        expect(page.get_by_role('button', name='Рассвет')).to_be_visible()

    page.goto(base)
    top.locator('.tabbar__item[aria-label="Профиль"]').click()
    original = layout()
    pattern = wallpaper.evaluate('el => getComputedStyle(el).backgroundImage')
    assert 'gradient' in pattern and 'url(' not in pattern
    open_background()
    page.get_by_role('button', name='Рассвет').click()
    expect(page.locator('html')).to_have_attribute('data-wallpaper', 'dawn')
    assert 'url(' in wallpaper.evaluate('el => getComputedStyle(el).backgroundImage')
    assert layout() == original
    page.reload()
    assert layout() == original
    expect(page.locator('html')).to_have_attribute('data-wallpaper', 'dawn')
    open_background()
    page.get_by_role('button', name='Стандартный фон').click()
    assert layout() == original
    assert wallpaper.evaluate('el => getComputedStyle(el).backgroundImage') == pattern
    page.evaluate("""() => {
        localStorage.setItem('seans-bg-image', document.createElement('canvas').toDataURL());
        localStorage.setItem('seans-theme', 'night');
    }""")
    page.reload()
    assert layout() == original
    expect(page.locator('html')).to_have_attribute('data-wallpaper', 'custom')
    expect(page.locator('.theme-picker')).to_have_count(0)
    open_background()
    page.get_by_role('button', name='Стандартный фон').click()
    expect(page.get_by_role('button', name='Мой фон 1')).to_be_visible()
    page.get_by_role('button', name='Мой фон 1').click()
    page.get_by_role('button', name='Удалить выбранный фон').click()
    expect(page.get_by_role('button', name='Мой фон 1')).to_have_count(0)
    assert layout() == original
    assert not errors, errors


if __name__ == '__main__':
    with serve_dist() as server, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=which('chromium'))
        for width in (320, 474):
            page = browser.new_page(viewport={'width': width, 'height': 850},
                                    color_scheme='dark', reduced_motion='reduce')
            page.set_default_timeout(7000)
            check(page, f'http://127.0.0.1:{server.server_port}/#/')
            print('OK', width)
            page.close()
        browser.close()
