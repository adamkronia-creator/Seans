"""Проверка шапок, действий и редактирования группы после npm run build."""
from shutil import which

from playwright.sync_api import expect, sync_playwright

from browser_server import serve_dist


def check(page, base):
    top = page.locator('.screen[data-layer=top]')
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))

    def visit(path):
        page.goto('about:blank')
        page.goto(base + path)
        expect(top).to_be_visible()
        page.evaluate('document.fonts.ready')

    def button(label):
        return top.get_by_role('button', name=label, exact=True)

    for path in ('profile/photos', 'folders', 'profile/edit', 'new', 'settings/chats', 'chat/supervision/g/edit'):
        visit(path)
        heading = top.locator('h1').first
        expect(heading).to_be_visible()
        assert heading.evaluate('e => e.scrollWidth <= e.clientWidth'), path

    details = top.get_by_text('Название, фото и описание', exact=True)
    details.click()
    field = top.get_by_role('textbox', name='Название общего чата')
    expect(field).to_be_visible()
    original = field.input_value()
    name = 'Пример названия'
    field.fill(name)
    button('Назад').click()
    dialog = page.get_by_role('dialog')
    dialog.get_by_role('button', name='Продолжить редактирование').click()
    expect(field).to_have_value(name)
    expect(dialog).to_have_count(0)
    page.go_back()
    dialog.get_by_role('button', name='Отменить изменения', exact=True).click()
    details.click()
    expect(field).to_have_value(original)
    field.fill(name)
    button('Сохранить').click()
    details.click()
    expect(field).to_have_value(name)
    button('Назад').click()
    expect(details).to_be_visible()

    visit('new/channel')
    expect(button('Назад')).to_have_count(1)
    expect(button('Далее')).to_be_disabled()
    top.get_by_role('textbox', name='Название канала').fill('Новый канал')
    expect(button('Далее')).to_have_text('Далее')
    button('Далее').click()
    expect(top.get_by_text('Выбор формата')).to_be_visible()

    visit('profile/photos')
    expect(button('Загрузить фото')).to_be_visible()
    expect(top.locator('.ph__fab')).to_have_count(0)
    visit('chat/supervision/g/members')
    search = top.locator('.search-field input')
    search.fill('Щщщщщ')
    expect(top.get_by_text('Попробуйте другое имя.')).to_be_visible()
    hint = top.get_by_text('Нажмите на пользователя', exact=False)
    expect(hint).to_have_count(0)
    search.fill('')
    expect(hint).to_be_visible()
    assert not errors, errors


if __name__ == '__main__':
    with serve_dist() as server, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=which('chromium'))
        for width in (320, 360, 390):
            page = browser.new_page(viewport={'width': width, 'height': 720}, reduced_motion='reduce', has_touch=True)
            page.set_default_timeout(6000)
            check(page, f'http://127.0.0.1:{server.server_port}/#/')
            page.close()
            print('OK', width)
        browser.close()
