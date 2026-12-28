"""Настройки трёх разделов. Запуск после npm run build с Python Playwright и Chromium."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import which
from threading import Thread

from playwright.sync_api import expect, sync_playwright


class StaticFiles(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def check(page, base, night):
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    top = page.locator('.screen[data-layer=top]')
    prefs = top.locator('.prefs')
    active = top.locator('.swipe-pager__page:not([inert])')
    slider = prefs.get_by_role('slider', name='Размер текста')
    reset = prefs.get_by_role('button', name='Сбросить')
    if night:
        page.add_init_script("if (location.protocol === 'http:') localStorage.setItem('seans-bg-color', 'white')")

    def visit(path):
        page.goto('about:blank')
        page.goto(base + path)

    def settings(scope):
        top.locator('.chats-header__settings').click()
        expect(page).to_have_url(base + 'settings/' + scope)
        expect(slider).to_be_visible()

    def back():
        prefs.get_by_role('button', name='Назад').click()
        expect(top.locator('.chats-header__settings')).to_be_visible()

    visit('tests/')
    settings('tests')
    expect(reset).to_be_disabled()
    if night:
        prefs.get_by_role('button', name='Ночная').click()
    start = slider.bounding_box()['y']
    slider.press('End')
    expect(prefs.locator('.prefs-sample')).to_have_css('font-size', '22px')
    assert slider.bounding_box()['y'] == start
    expect(prefs.get_by_role('button', name='Увеличить текст')).to_be_disabled()
    prefs.get_by_role('button', name='Список', exact=True).click()
    prefs.get_by_role('combobox').select_option('alpha')
    prefs.get_by_role('switch', name='Показывать описания').click()
    back()
    page.reload()
    listing = active.locator('.catalog-list')
    expect(listing.locator('.test-card__title').first).to_have_css('font-size', '22px')
    expect(listing.locator('.test-card__description')).to_have_count(0)
    titles = listing.locator('.test-card__title').all_text_contents()
    assert len(titles) > 1 and page.evaluate("a => a.every((t,i) => !i || a[i-1].localeCompare(t,'ru') <= 0)", titles)
    visit('tests/gad7')
    expect(top.locator('[data-feed-part] p').first).to_have_css('font-size', '22px')
    expect(top.locator('.test-feed__links')).to_be_visible()
    assert top.locator('.test-feed__links').evaluate('el => el.scrollWidth <= el.clientWidth')

    visit('tasks/')
    expect(active.locator('.catalog-cards').first).to_be_visible()
    settings('tasks')
    expect(slider).to_have_value('16')
    expect(reset).to_be_disabled()
    prefs.get_by_role('button', name='Плитки', exact=True).click()
    expect(prefs.get_by_role('switch')).to_have_count(0)
    slider.press('End')
    prefs.locator('[data-option=folders]').click()
    expect(top.get_by_role('heading', name='Настройка сборников')).to_be_visible()
    top.get_by_role('button', name='Назад').click()
    back()
    badges = active.locator('.test-tile__badge')
    expect(badges.first).to_be_visible()
    page.evaluate('document.fonts.ready')
    assert badges.evaluate_all('els => els.every(el => el.scrollWidth <= el.clientWidth)')
    visit('tasks/smer')
    expect(top.locator('.ts-row__label').first).to_have_css('font-size', '22px')
    assert top.locator('.ts-row__label').evaluate_all('els => els.every(el => el.scrollWidth <= el.clientWidth)')

    visit('')
    settings('chats')
    expect(slider).to_have_value('16')
    prefs.get_by_role('button', name='Увеличить текст').click()
    prefs.get_by_role('switch', name='Текст сообщений').click()
    prefs.get_by_role('switch', name='Сначала непрочитанные').click()
    back()
    chat_list = active.locator('.messages__rows')
    expect(chat_list.locator('.chat-item__name').first).to_have_css('font-size', '17px')
    expect(chat_list.locator('.chat-item__preview')).to_have_count(0)
    expect(chat_list.locator('.chat-item').first).to_contain_text('Избранное')
    expect(chat_list.locator('[data-chat]').first.locator('.badge')).to_be_visible()
    visit('chat/maxim')
    expect(top.locator('.bubble').first).to_have_css('font-size', '17px')
    expect(top.locator('.composer__input').first).to_have_css('font-size', '17px')

    # Изменения в другой вкладке применяются сразу. Сброс не затрагивает другие разделы и общую тему.
    other = page.context.new_page()
    other.goto(base + 'settings/chats')
    other.get_by_role('slider').press('Home')
    expect(top.locator('.bubble').first).to_have_css('font-size', '14px')
    other.close()
    visit('settings/tests')
    reset.click()
    page.get_by_role('dialog').get_by_role('button', name='Сбросить').click()
    expect(reset).to_be_disabled()
    expect(slider).to_have_value('16')
    expect(prefs.get_by_role('button', name='Карточки')).to_have_attribute('aria-pressed', 'true')
    expect(page.locator('html')).to_have_attribute('data-ink', 'light' if night else 'dark')
    back()
    expect(page).to_have_url(base + 'tests/')
    visit('tasks/')
    expect(active.locator('.test-tile').first).to_be_visible()
    visit('')
    expect(chat_list.locator('.chat-item__name').first).to_have_css('font-size', '14px')
    expect(chat_list.locator('.chat-item__preview')).to_have_count(0)
    assert not errors, errors


if __name__ == '__main__':
    handler = partial(StaticFiles, directory=str(Path(__file__).resolve().parents[1] / 'dist'))
    with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(executable_path=which('chromium'))
        for width, night in ((320, True), (390, False)):
            context = browser.new_context(viewport={'width': width, 'height': 720}, reduced_motion='reduce')
            page = context.new_page()
            page.set_default_timeout(5000)
            check(page, f'http://127.0.0.1:{server.server_port}/#/', night)
            context.close()
        browser.close()
        server.shutdown()
        print('OK — вид каталогов, размер текста, приватность чатов и независимый сброс настроек')
