"""Проверка заглушек, медиавкладок и предпросмотра после npm run build."""
from shutil import which

from playwright.sync_api import expect, sync_playwright

from browser_server import serve_dist


def check(page, base):
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    top = page.locator('.screen[data-layer=top]')

    def visit(path):
        page.goto('about:blank')
        page.goto(base + path)
        expect(top).to_be_visible()

    def soon(scope):
        expect(scope.get_by_role('status').filter(has_text='Скоро')).to_be_visible()

    for action in ('Помощь', 'Настройки'):
        visit('profile')
        top.get_by_role('button', name='Настройки профиля').click()
        page.get_by_role('menuitem', name=action, exact=True).click()
        soon(top)

    visit('chat/maxim/contact')
    top.get_by_role('button', name='Меню контакта').click()
    page.get_by_role('menuitem', name='Пожаловаться').click()
    soon(top)
    expect(page.get_by_role('dialog')).to_have_count(0)

    visit('new')
    page.get_by_role('button', name='Добавить контакт', exact=True).click()
    contact = page.get_by_role('dialog', name='Новый контакт')
    name = contact.get_by_placeholder('Обязательно', exact=True)
    name.fill('Тест')
    for action in ('Синхронизировать с телефоном', 'Добавить по QR-коду'):
        contact.get_by_role('button', name=action).click()
        soon(contact)
        expect(name).to_have_value('Тест')
        expect(contact.get_by_role('status').filter(has_text='Скоро')).to_be_hidden()
    contact.get_by_role('button', name='Создать', exact=True).click()
    expect(top.get_by_role('status').filter(has_text='Контакт создан')).to_be_visible()

    visit('chat/psy-myths/comments/pm-1')
    reaction = top.locator('.bubble__reaction').first
    before = reaction.get_attribute('aria-label')
    reaction.click()
    soon(top)
    expect(reaction).to_have_attribute('aria-label', before)

    top.get_by_role('textbox').fill('Проверка комментария')
    top.get_by_role('button', name='Отправить', exact=True).click()
    expect(top.locator('.ccm__comment').last).to_contain_text('Проверка комментария')

    visit('profile/photos')
    tabs = top.get_by_role('tablist', name='Раздел фото')
    photos = tabs.get_by_role('tab')
    expect(photos).to_have_count(3)
    photos.first.press('ArrowRight')
    expect(photos.nth(1)).to_have_attribute('aria-selected', 'true')
    expect(photos.nth(1)).to_be_focused()
    expect(photos.nth(1).locator('.badge')).to_be_visible()

    visit('tests/smol')
    top.get_by_role('button', name='Просмотр', exact=True).click()
    preview = page.locator('#preview')
    steps = preview.get_by_role('button', name='Все вопросы. 0 из 5')
    steps.click()
    questions = page.get_by_role('dialog', name='Все вопросы')
    expect(questions.locator('.pass-jump__cell')).to_have_count(5)
    questions.locator('.pass-jump__cell').last.click()
    expect(preview.get_by_role('button', name='Все вопросы. 5 из 5')).to_be_visible()
    preview.get_by_role('button', name='Завершить тест').click()
    expect(preview.locator('[data-finished=true]')).to_be_visible()

    visit('tasks/evidence')
    top.get_by_role('button', name='Просмотр', exact=True).click()
    preview.get_by_role('button', name='Начать').click()
    preview.get_by_role('button', name='Все шаги').click()
    expect(page.locator('.task-step-menu')).to_be_visible()
    assert not errors, errors


if __name__ == '__main__':
    with serve_dist() as server, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=which('chromium'))
        for width in (320, 390):
            page = browser.new_page(viewport={'width': width, 'height': 720}, reduced_motion='reduce')
            page.set_default_timeout(6000)
            check(page, f'http://127.0.0.1:{server.server_port}/#/')
            page.close()
            print('OK', width)
        browser.close()
