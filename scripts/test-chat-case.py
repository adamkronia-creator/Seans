"""После npm run build запустить python scripts/test-chat-case.py."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import which
from threading import Thread

from playwright.sync_api import expect, sync_playwright


class StaticFiles(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def check(page, base, theme):
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.add_init_script(f"localStorage.setItem('seans-theme', '{theme}')")
    page.goto(base + 'maxim')
    page.set_default_timeout(5000)

    def button(name):
        return page.get_by_role('button', name=name, exact=True).and_(page.locator('button:not([inert] *)'))

    def menu(name):
        button('Меню чата').click()
        page.locator('.chip-menu__item').filter(has_text=name).click()

    def switch(name):
        return page.get_by_role('switch', name=name, exact=True)

    def show_notes():
        switch('Показывать вкладку «Заметки»').click()

    feed = page.locator('.swipe-pager__page:not([inert]) .cf')
    rows = feed.locator('.cf-row')
    editor = page.locator('.sheet--edit')
    dialog = page.get_by_role('dialog')
    menu('Заметки')
    expect(rows).to_have_count(7)
    button('Новая заметка').click()
    editor.get_by_label('Заголовок').fill('После встречи')
    editor.get_by_label('Метки через запятую').fill('Планы, #шаг, планы')
    editor.locator('[contenteditable=true]').first.fill('Проверить упражнение')
    button('Цвет').click()
    editor.get_by_role('radio', name='Мятный', exact=True).click()
    button('Сохранить').click()
    expect(feed.locator('article')).to_contain_text('Проверить упражнение')
    button('Закрепить').click()
    button('К списку').click()
    expect(rows.first).to_contain_text('Закреплено')
    button('Планы').click()
    expect(rows).to_have_count(1)
    button('Все').click()
    search = feed.locator('input[type=search]')
    search.fill('упражнение')
    expect(rows).to_have_count(1)
    search.fill('')
    button('Оглавление').click()
    dialog.locator('input[type=search]').fill('После встречи')
    dialog.locator('.cf-option').click()
    button('Изменить').click()
    editor.get_by_label('Заголовок').fill('Следующая встреча')
    button('Сохранить').click()
    button('К списку').click()
    expect(rows.first).to_contain_text('Следующая встреча')
    # Долгое нажатие, затем ещё один выбор и групповой перенос.
    rows.first.hover()
    page.mouse.down()
    page.wait_for_timeout(550)
    page.mouse.up()
    expect(button('В папку')).to_be_enabled()
    rows.nth(1).click()
    expect(feed.locator('.cf-row[aria-pressed=true]')).to_have_count(2)
    button('В папку').click()
    dialog.get_by_label('Название папки').fill('Важное')
    button('Переместить').click()
    expect(rows).to_have_count(2)
    button('Все папки').click()
    expect(rows).to_have_count(8)
    menu('Настройки')
    show_notes()
    button('Добавить раздел').click()
    dialog.get_by_label('Название раздела').fill('Контекст')
    dialog.get_by_role('button', name='Сведения').click()
    switch('Начало текста').click()
    button('Добавить').click()
    expect(switch('Показывать вкладку «Контекст»')).to_be_checked()
    page.locator('.ctabs .fp__back').click()
    button('Меню чата').click()
    expect(page.locator('.chip-menu__item').filter(has_text='Заметки')).to_have_count(0)
    page.locator('.chip-menu__item').filter(has_text='Контекст').click()
    expect(rows).to_have_count(0)
    button('Добавить сведения').click()
    editor.get_by_label('Заголовок').fill('Расписание')
    button('Добавить поле').click()
    editor.get_by_label('Название поля 1').fill('День недели')
    editor.get_by_label('Значение поля 1').fill('Пятница')
    button('Отмена').click()
    button('Продолжить').click()
    expect(editor.get_by_label('Значение поля 1')).to_have_value('Пятница')
    button('Сохранить').click()
    expect(feed.locator('dd')).to_have_text('Пятница')
    button('К списку').click()
    expect(rows.locator('.cf-preview')).to_have_count(0)
    menu('История')
    expect(page.locator('.hist-chips')).to_be_visible()
    expect(page.locator('.hist-chips')).not_to_contain_text('Заметки')
    expect(page.locator('.hist-host')).not_to_contain_text('Следующая встреча')
    menu('Сведения')
    expect(rows).to_have_count(8)
    menu('Настройки')
    show_notes()
    button('Настроить раздел «Контекст»').click()
    dialog.get_by_label('Название раздела').fill('График')
    switch('Начало текста').click()
    button('Сохранить').click()
    page.goto(base + 'vera')
    page.reload()
    button('Меню чата').click()
    expect(page.locator('.chip-menu__item').filter(has_text='График')).to_have_count(0)
    page.locator('.chip-menu__item').filter(has_text='Заметки').click()
    expect(rows).to_have_count(0)
    page.goto(base + 'maxim')
    page.reload()
    menu('График')
    expect(rows.first).to_contain_text('Пятница')
    menu('Заметки')
    expect(rows.first).to_contain_text('Закреплено')
    button('Важное').click()
    button('Выбрать').click()
    button('Выбрать всё').click()
    button('Удалить').click()
    dialog.get_by_role('button', name='Удалить').click()
    expect(rows).to_have_count(6)
    page.reload()
    menu('Заметки')
    expect(rows).to_have_count(6)
    assert not errors, errors


if __name__ == '__main__':
    root = Path(__file__).resolve().parents[1] / 'dist'
    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(StaticFiles, directory=str(root)))
    Thread(target=server.serve_forever, daemon=True).start()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=which('chromium'))
        for theme, width in [('light', 390), ('night', 320)]:
            p = browser.new_page(viewport={'width': width, 'height': 780}, reduced_motion='reduce', is_mobile=True, has_touch=True)
            check(p, f'http://127.0.0.1:{server.server_port}/#/chat/', theme)
            p.close()
            print(theme, 'OK')
        browser.close()
    server.shutdown()
