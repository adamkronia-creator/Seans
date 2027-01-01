"""После npm run build проверяем миграцию, публикации, ссылки и действия демоверсии."""
from pathlib import Path
from shutil import which

from playwright.sync_api import expect, sync_playwright
from browser_server import serve_dist


def check(browser, base, theme, width):
    context = browser.new_context(viewport=dict(width=width, height=800), reduced_motion='reduce',
                                  permissions=['clipboard-read', 'clipboard-write'])
    page = context.new_page()
    page.set_default_timeout(15000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.add_init_script("""if (location.protocol === 'http:' && !localStorage.getItem('seans.profile.v1')) {
        localStorage.setItem('seans-bg-color', 'white');
        localStorage.setItem('seans-blur', '12');
        localStorage.setItem('seans-theme', 'THEME');
        localStorage.setItem('seans.profile.v1', JSON.stringify({
            name: 'Проверка', username: '@audit_seans', status: 'Приём открыт'
        }));
    }""".replace("THEME", theme))
    page.goto(base + '#/profile/')
    root = page.locator('html')
    top = page.locator('.screen[data-layer=top]')
    panel = page.get_by_role('dialog', name='Тема и фон')

    def click(name, role='button'):
        page.get_by_role(role, name=name, exact=True).click()

    def backgrounds(saved):
        click('Настройки профиля')
        for label in ('Настройки', 'Помощь'):
            expect(page.get_by_role('menuitem', name=label, exact=True)).to_have_count(0)
        click('Тема и фон', 'menuitem')
        expect(panel).to_be_visible()
        expect(panel.locator('.at-photos button')).to_have_count(2 + saved)

    def close_panel():
        panel.get_by_role('button', name='Закрыть', exact=True).click()
        expect(panel).not_to_be_visible()

    expect(top.locator('.profile__status-edit')).to_contain_text('Приём открыт')
    expect(root).to_have_attribute('data-bg', '1')
    assert page.evaluate("localStorage.getItem('seans-bg-color') === null")
    click('Посты', 'tab')
    click('Написать пост')
    page.get_by_role('dialog').get_by_role('textbox').first.fill('Запись после смены фона')
    click('Сохранить')
    expect(top.get_by_text('Запись после смены фона', exact=True).first).to_be_visible()
    backgrounds(0)
    expect(panel.locator('#bg-blur')).to_have_value('12')
    chrome = page.locator('meta[name=theme-color]')
    bar = chrome.get_attribute('content')
    assert bar
    panel.locator('input[type=file]').set_input_files(Path(__file__).resolve().parents[1] / 'src/assets/avatars/vera.jpg')
    expect(panel.get_by_role('button', name='Мой фон 1')).to_have_attribute('aria-pressed', 'true')
    close_panel()
    if theme == 'night':
        # Старая версия хранила только выбранное фото, без списка.
        page.evaluate("localStorage.removeItem('seans-bg-list')")
    page.reload()
    expect(root).to_have_attribute('data-bg', 'custom')
    expect(chrome).to_have_attribute('content', bar)
    expect(top.locator('.profile__status-edit')).to_contain_text('Приём открыт')
    assert top.locator('.profile').evaluate("e => getComputedStyle(e, '::before').backgroundImage.includes('data:image/')")
    articles = top.get_by_role('tab', name='Статьи')
    articles.focus()
    page.keyboard.press('End')
    expect(articles).to_have_attribute('aria-selected', 'true')
    click('Посты', 'tab')
    expect(top.get_by_text('Запись после смены фона', exact=True).first).to_be_visible()
    backgrounds(1)
    click('Фон по умолчанию')
    expect(root).to_have_attribute('data-bg', '1')
    expect(panel.get_by_role('button', name='Мой фон 1')).to_have_attribute('aria-pressed', 'false')
    close_panel()
    assert page.evaluate("JSON.parse(localStorage.getItem('seans-bg-list')).length === 1")
    click('Настройки профиля')
    click('Ссылка профиля', 'menuitem')
    page.wait_for_function("async () => (await navigator.clipboard.readText()).includes('#/@audit_seans')")
    url = page.evaluate('navigator.clipboard.readText()')
    assert url == base + '#/@audit_seans'
    local = context.new_page()
    local.goto(url)
    expect(local.locator('.screen[data-layer=top] .profile h1')).to_contain_text('Проверка')
    local.close()
    foreign = browser.new_page(reduced_motion='reduce')
    foreign.goto(url)
    expect(foreign.get_by_role('heading', name='Профиль не найден')).to_be_visible()
    foreign.get_by_role('button', name='Мой профиль').click()
    expect(foreign.locator('.screen[data-layer=top] .profile__status-edit')).to_be_visible()
    foreign.close()
    page.goto(base + '#/new')
    click('Добавить контакт')
    contact = page.get_by_role('dialog', name='Новый контакт')
    expect(contact).to_be_visible()
    expect(contact.get_by_role('switch')).to_have_count(0)
    expect(contact.get_by_text('QR', exact=False)).to_have_count(0)
    page.goto('about:blank')
    page.goto(base + '#/chat/maxim/contact')
    click('Меню контакта')
    page.get_by_text('Пожаловаться', exact=True).first.click()
    report = page.get_by_role('dialog', name='Пожаловаться')
    expect(report).to_contain_text('Жалоба не отправляется')
    expect(report.get_by_role('button', name='Отправить')).to_have_count(0)
    page.keyboard.press('Escape')
    expect(report).not_to_be_visible()
    assert not errors, errors
    context.close()


if __name__ == '__main__':
    with serve_dist() as server, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=which('chromium'))
        for theme, width in [('light', 320), ('night', 390)]:
            check(browser, f'http://127.0.0.1:{server.server_port}/', theme, width)
            print('Обои, профиль и действия', theme, width, flush=True)
        browser.close()
