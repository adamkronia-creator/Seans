"""После npm run build запустить python3 scripts/test-result-storage.py с Playwright и Chromium."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from os import getenv
from pathlib import Path
from shutil import which
from threading import Thread

from playwright.sync_api import expect, sync_playwright


class StaticFiles(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def action(page, label):
    page.locator(f'.tabbar [aria-label="{label}"]:visible').last.click()


def check_retry(context, base):
    page = context.new_page()
    page.goto(base + 'tests/gad7')
    action(page, 'Отправить')
    action(page, 'Пройти')
    action(page, 'Начать')
    for number in range(7):
        question = page.locator('.test-run .pass-q__body .blank-question').last
        current = question.element_handle()
        question.locator('.blank-answer, .blank-scale__item').nth(1).click()
        if number != 6:
            current.wait_for_element_state('hidden')
    # Отказывает только одна часть сохранения. Остальные записи по-прежнему доступны.
    page.evaluate("""() => {
        const original = Storage.prototype.setItem;
        window.failKey = ':result:';
        Storage.prototype.setItem = function(key, value) {
            if (this === sessionStorage && window.failKey && key.includes(window.failKey))
                throw new DOMException('Test quota', 'QuotaExceededError');
            original.call(this, key, value);
        };
        window.cards = () => JSON.parse(sessionStorage.getItem('seans-dialog-v1:history:favorites') || '[]')
            .flatMap(g => g.messages).filter(m => m.testKind === 'passed' && m.test === 'gad7');
    }""")
    action(page, 'Завершить тест')
    retry = page.get_by_role('button', name='Повторить', exact=True)
    expect(retry).to_be_visible()
    for failure in [':history:favorites', None]:
        assert page.evaluate('cards().length') == 0
        assert page.evaluate("Object.keys(JSON.parse(sessionStorage.getItem('seans-dialog-v1:pass:test:gad7')).answers).length") == 7
        assert page.evaluate("Object.keys(sessionStorage).filter(k=>k.includes(':result:')).length") == 0
        page.evaluate('value => window.failKey = value', failure)
        retry.click()
    expect(page.get_by_text('Заключение сохранено в избранном', exact=True).first).to_be_visible()
    assert page.evaluate('cards().length') == 1
    assert not page.evaluate("sessionStorage.getItem('seans-dialog-v1:pass:test:gad7')")
    link = page.evaluate('cards()[0].buttons[0].href')
    page.goto('about:blank')
    page.goto(base + link.lstrip('/'))
    expect(page.locator('.screen[data-layer=top] .test-feed__page')).to_be_visible()
    page.close()


def check_delivery(context, base):
    page = context.new_page()
    page.set_viewport_size({'width': 320, 'height': 640})
    page.goto(base + 'tests/gad7')
    page.locator('.settings-switch').filter(has_text='Перемешать вопросы').locator('button').first.click()
    action(page, 'Отправить')
    note = page.locator('.swipe-pager__page:not([inert]) .send-tools__note')
    expect(note).to_contain_text('без настроек')
    expect(note).to_be_in_viewport()
    assert note.evaluate("""el => {
        const box = el.getBoundingClientRect();
        const buttons = document.querySelector('.send-sheet__dock .settings-actions').getBoundingClientRect();
        return box.bottom <= buttons.top + 1 && el.contains(document.elementFromPoint(
            box.x + box.width / 2, box.y + box.height / 2));
    }"""), 'Пояснение к ссылке перекрыто панелью действий'
    row = page.locator('.send-sheet--delivery .swipe-pager__page:not([inert]) .send-row').filter(has_text='Максим').first
    page.evaluate('document.fonts.ready')
    assert row.locator('.send-row__name').evaluate("""el =>
        el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight
    """), 'На узком экране обрезается фамилия получателя'
    confirm = page.get_by_role('dialog', name='Отменить отправку?')
    page.evaluate("""() => {
        window.deliveries = () => JSON.parse(sessionStorage.getItem('seans-dialog-v1:history:maxim') || '[]')
            .flatMap(g => g.messages).filter(m => m.test === 'gad7' && m.testOptions?.shuffle);
    }""")
    # Отсчёт должен остановиться до решения пользователя, даже если исходные три секунды уже прошли.
    row.locator('button').click()
    page.keyboard.press('Escape')
    expect(confirm).to_contain_text('Максим')
    page.wait_for_timeout(3200)
    assert page.evaluate('deliveries().length') == 0
    confirm.get_by_role('button', name='Продолжить', exact=True).click()
    expect(row.locator('.send-row__button--open')).to_be_visible(timeout=9000)
    assert row.locator('.send-row__button--open').evaluate('el => el.scrollWidth <= el.clientWidth'), \
        'Подпись «Открыть чат» выходит за границы кнопки'
    assert page.evaluate('deliveries().length') == 1

    other = page.locator('.send-sheet--delivery .swipe-pager__page:not([inert]) .send-row').filter(has_text='Себе').first
    other.locator('button').click()
    page.get_by_role('button', name='Закрыть окно', exact=True).last.click()
    expect(confirm).to_be_visible()
    confirm.get_by_role('button', name='Отменить', exact=True).click()
    expect(page.locator('.send-sheet--delivery')).to_have_count(0)
    assert not page.evaluate("""JSON.parse(sessionStorage.getItem('seans-dialog-v1:history:favorites') || '[]')
        .some(g=>g.messages.some(m=>m.test==='gad7' && m.toSelf))""")
    page.close()


def check_tabs(context, base):
    first, second = context.new_page(), context.new_page()
    first.goto(base + 'tasks/smer')
    second.goto(base + 'tasks/worry')
    for page in [first, second]:
        page.bring_to_front()
        action(page, 'Отправить')
        row = page.locator('.send-sheet--delivery .swipe-pager__page:not([inert]) .send-row').filter(has_text='Себе').first
        row.locator('button').click()
        expect(row.locator('.send-row__button--open')).to_be_visible(timeout=9000)
    third = context.new_page()
    third.goto(base + 'chat/favorites')
    expect(third.locator('.chat__messages').last).to_be_visible()
    third.wait_for_function("sessionStorage.getItem('seans-dialog-v1:history:favorites')")
    cards = third.evaluate("""JSON.parse(sessionStorage.getItem('seans-dialog-v1:history:favorites'))
        .flatMap(g=>g.messages.filter(m=>m.taskOptions?.permanent).map(m=>[m.id,m.task]))""")
    assert sorted(task for _, task in cards) == ['smer', 'worry'], cards
    assert len({key for key, _ in cards}) == 2, cards


if __name__ == '__main__':
    files = partial(StaticFiles, directory=str(Path(__file__).resolve().parents[1] / 'dist'))
    with ThreadingHTTPServer(('127.0.0.1', 0), files) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(executable_path=None if getenv('GITHUB_ACTIONS') else which('chromium'))
        context = browser.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True,
                                      has_touch=True, reduced_motion='reduce')
        base = f'http://127.0.0.1:{server.server_port}/#/'
        check_retry(context, base)
        check_tabs(context, base)
        check_delivery(context, base)
        browser.close()
        server.shutdown()
        print('OK — повтор после отказа записи, назначения из двух вкладок и отмена отправки')
