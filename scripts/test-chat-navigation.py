"""После npm run build запустить python scripts/test-chat-navigation.py [путь к dist]."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import which
import sys
from threading import Thread

from playwright.sync_api import expect, sync_playwright


class StaticFiles(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


HISTORY = """
localStorage.setItem('seans-bg-color', 'white');
sessionStorage.setItem('seans-dialog-v1:history:maxim', JSON.stringify([{
  label: 'Сегодня',
  messages: Array.from({length: 108}, (_, i) => ({
    id: String(i), text: 'Привет ' + i, from: 'them', time: '13:10'
  })),
}]));
"""


def check_history(page):
    # На планшете последние 24 реплики умещаются целиком. Старые сообщения
    # должны загружаться и до первого движения пальцем.
    feed = page.locator('.chat__messages')
    rows = feed.locator('[data-mid]')
    expect(rows.last).to_have_attribute('data-mid', '107')
    page.wait_for_function("""() => {
        const el = document.querySelector('.chat__messages');
        return el.scrollHeight > el.clientHeight && el.scrollHeight - el.clientHeight - el.scrollTop <= 1;
    }""")
    assert rows.count() > 24
    while rows.first.get_attribute('data-mid') != '0':
        before = rows.first.get_attribute('data-mid')
        feed.evaluate('el => el.scrollTop = 0')
        expect(rows.first).not_to_have_attribute('data-mid', before)
    down = page.get_by_role('button', name='К последним сообщениям')
    down.click()
    expect(rows.last).to_have_attribute('data-mid', '107')
    expect(down).to_be_hidden()


def check_tall_history(browser, url):
    # Высота больше трёх обычных страниц коротких реплик. Проходим всю
    # историю в обе стороны прокруткой, без кнопки перехода в конец.
    page = browser.new_page(viewport={'width': 1024, 'height': 3500}, reduced_motion='reduce')
    page.add_init_script(HISTORY.replace('length: 108', 'length: 200'))
    page.goto(url)
    feed = page.locator('.chat__messages')
    rows = feed.locator('[data-mid]')
    expect(rows.last).to_have_attribute('data-mid', '199')
    page.wait_for_function("""() => {
        const feed = document.querySelector('.chat__messages');
        return feed.scrollTop > 0;
    }""")
    for row, edge, target in [(rows.first, '0', '0'), (rows.last, 'el.scrollHeight', '199')]:
        for _ in range(12):
            before = row.get_attribute('data-mid')
            if before == target:
                break
            feed.evaluate(f'el => el.scrollTop = {edge}')
            expect(row).not_to_have_attribute('data-mid', before)
        expect(row).to_have_attribute('data-mid', target)
    page.close()


def check_messages(page):
    feed = page.locator('.chat__messages')
    row = feed.locator('[data-mid][tabindex="0"]')
    expect(row).to_have_count(1)
    expect(row).to_have_attribute('data-mid', '107')
    page.get_by_role('button', name='Прикрепить', exact=True).focus()
    press = page.keyboard.press
    press('Shift+Tab')
    expect(row).to_be_focused()
    press('ArrowUp')
    expect(row).to_have_attribute('data-mid', '106')
    expect(row).to_be_focused()
    press('Shift+F10')
    reply = page.get_by_role('menuitem', name='Ответить', exact=True)
    expect(reply).to_be_focused()
    press('ArrowDown')
    expect(page.get_by_role('menuitem', name='Переслать', exact=True)).to_be_focused()
    press('Escape')
    expect(row).to_be_focused()
    press('Space')
    expect(feed.locator('[data-selected]')).to_have_count(1)
    press('ArrowDown')
    press('Space')
    expect(feed.locator('[data-selected]')).to_have_count(2)
    press('Escape')
    expect(feed.locator('[data-selected]')).to_have_count(0)
    press('Enter')
    expect(reply).to_be_focused()
    press('Enter')
    expect(page.locator('.reply-bar__quote')).to_have_text('Привет 107')
    expect(page.get_by_role('textbox', name='Сообщение')).to_be_focused()


def check_emoji(page):
    press = page.keyboard.press
    toggle = page.locator('.composer__emoji')
    toggle.focus()
    press('Enter')
    panel = page.locator('.emoji-panel')
    tab = panel.get_by_role('tab', selected=True)
    expect(tab).to_be_focused()
    expect(panel.locator('button[tabindex="0"]')).to_have_count(2)
    press('ArrowRight')
    expect(tab).to_have_accessible_name('Люди и жесты')
    expect(tab).to_be_focused()
    press('End')
    expect(tab).to_have_accessible_name('Флаги')
    press('ArrowRight')
    expect(tab).to_have_accessible_name('Смайлики и эмоции')
    press('Tab')
    items = panel.get_by_role('tabpanel', name='Смайлики и эмоции').get_by_role('button')
    expect(items.first).to_be_focused()
    press('ArrowRight')
    press('ArrowDown')
    expect(items.nth(9)).to_be_focused()
    press('Enter')
    expect(page.get_by_role('textbox', name='Сообщение')).to_have_text(items.nth(9).inner_text())
    press('Shift+Tab')
    expect(tab).to_be_focused()
    press('Escape')
    expect(toggle).to_be_focused()
    expect(panel).to_have_count(0)


if __name__ == '__main__':
    dist = sys.argv[1] if len(sys.argv) > 1 else str(Path(__file__).resolve().parents[1] / 'dist')
    with ThreadingHTTPServer(('127.0.0.1', 0), partial(StaticFiles, directory=dist)) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(executable_path=which('chromium'))
        page = browser.new_page(viewport={'width': 1024, 'height': 1366}, reduced_motion='reduce')
        page.add_init_script(HISTORY)
        page.set_default_timeout(10000)
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(f'http://127.0.0.1:{server.server_port}/#/chat/maxim')
        check_history(page)
        check_tall_history(browser, page.url)
        check_messages(page)
        check_emoji(page)
        assert not errors, errors
        browser.close()
        server.shutdown()
        print('Подгрузка истории и навигация с клавиатуры проверены')
