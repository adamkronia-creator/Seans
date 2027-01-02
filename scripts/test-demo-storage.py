"""Демочат, независимые вкладки и восстановление после потери записи в IndexedDB."""
from shutil import which

from playwright.sync_api import expect, sync_playwright

from browser_server import serve_dist


def check_demo(browser, base):
    context = browser.new_context(viewport={'width': 320, 'height': 640}, is_mobile=True,
                                  has_touch=True, reduced_motion='reduce')
    page = context.new_page()
    page.goto(base)
    banner = page.locator('.demo-notice')
    expect(banner).to_contain_text('Не вводите личные данные')
    banner.tap()
    expect(page.get_by_role('dialog')).to_contain_text('Специалист их не получит')
    page.get_by_role('button', name='Закрыть', exact=True).last.tap()
    expect(page.get_by_role('dialog')).to_have_count(0)
    page.goto('about:blank')
    page.goto(base + 'chat/maxim')
    field = page.locator('.screen[data-layer=top] .composer__input').first
    expect(field).to_be_visible()
    expect(banner).to_be_in_viewport()
    context.set_offline(True)
    field.fill('Проверка без сети')
    page.locator('.composer__round--send').first.tap()
    expect(page.locator('.chat__messages')).to_contain_text('Проверка без сети')
    page.wait_for_timeout(2400)
    assert page.evaluate("""() => {
      const history = JSON.parse(sessionStorage.getItem('seans-dialog-v1:history:maxim'));
      const last = history.at(-1).messages.at(-1);
      return last.status === 'local' && !last.theirReaction;
    }""")
    expect(page.locator('.bubble__ticks, .chat__group--typing')).to_have_count(0)
    context.set_offline(False)
    page.goto(base + 'tests/gad7')
    expect(page.locator('.screen[data-layer=top] .test-feed__badge').first).to_contain_text('GAD-7')
    page.locator('.tabbar [aria-label="Отправить"]:visible').last.tap()
    expect(page.get_by_role('dialog')).to_contain_text('Собеседники ничего не получат')
    context.close()


def check_profile(browser, base):
    context = browser.new_context(viewport={'width': 390, 'height': 785}, reduced_motion='reduce')
    context.add_init_script("""if (location.protocol === 'http:') {
      localStorage.setItem('seans-theme', 'night');
      localStorage.setItem('seans-bg-color', 'white');
    }""")
    page, other = context.new_page(), context.new_page()
    other.add_init_script("""window.addEventListener('storage', e => {
        if (window.holdSync && e.key === 'seans.profile.v1') e.stopImmediatePropagation();
    });""")
    selector = '[data-basic=name] textarea'
    name = page.locator(selector)
    for tab in (page, other):
        tab.goto(base + 'profile/edit')
        expect(tab.locator(selector)).to_be_visible()
    name.fill('Первое имя')
    expect(other.locator(selector)).to_have_value('Первое имя')
    # Даже до получения storage старая вкладка не должна писать свою копию при выходе.
    other.evaluate('window.holdSync = true')
    name.fill('Первое имя после правки')
    expect(page.locator('.pe__subtitle')).to_have_text('Сохранено в браузере')
    expect(other.locator(selector)).to_have_value('Первое имя')
    other.goto('about:blank')
    page.reload()
    expect(name).to_have_value('Первое имя после правки')
    page.evaluate("""() => {
      const set = Storage.prototype.setItem;
      window.noRoom = true;
      Storage.prototype.setItem = function(k, v) {
        if (k === 'seans.profile.v1' && window.noRoom) throw new DOMException('Test quota', 'QuotaExceededError');
        set.call(this, k, v);
      };
    }""")
    name.fill('Второе имя')
    expect(page.locator('.pe__save-error')).to_contain_text('не сохранён')
    page.evaluate('window.noRoom = false')
    page.locator('.pe__save-error button').click()
    expect(page.locator('.pe__save-error')).to_have_count(0)
    page.reload()
    expect(name).to_have_value('Второе имя')
    other.goto(base + 'profile/edit')
    expect(other.locator(selector)).to_have_value('Второе имя')
    # Проверяем сравнение версий при записи даже без события из соседней вкладки.
    other.evaluate('window.holdSync = true')
    name.fill('Третье имя')
    expect(page.locator('.pe__subtitle')).to_have_text('Сохранено в браузере')
    other.locator(selector).fill('Локальные правки')
    expect(other.locator('.pe__save-error')).to_contain_text('другой вкладке')
    expect(other.locator(selector)).to_have_value('Локальные правки')
    other.goto('about:blank')
    page.reload()
    expect(name).to_have_value('Третье имя')
    context.close()


def check_recovery(browser, base):
    page = browser.new_page(viewport={'width': 320, 'height': 640}, reduced_motion='reduce')
    page.goto(base + 'chat/vera')
    field = page.locator('.screen[data-layer=top] .composer__input').first
    field.fill('Большой черновик ' * 2100)
    key = 'seans-dialog-v1:draft:vera'
    page.wait_for_function("key => sessionStorage.getItem(key)?.startsWith('@idb:')", arg=key)
    ref = page.evaluate('key => sessionStorage.getItem(key)', key)
    # Удаляем ровно одну запись в изолированном тестовом контексте.
    page.evaluate("""async ref => {
      const db = await new Promise(resolve => {
        indexedDB.open('seans-session-v1').onsuccess = e => resolve(e.target.result);
      });
      const tx = db.transaction('records', 'readwrite');
      tx.objectStore('records').delete(ref.split(':')[1]);
      await new Promise(resolve => tx.oncomplete = resolve);
      db.close();
    }""", ref)
    page.reload()
    expect(page.locator('.demo-notice__error')).to_be_visible()
    field.fill('Новая правка')
    expect(page.locator('.chat__save-error')).to_be_visible()
    assert page.evaluate('key => sessionStorage.getItem(key)', key) == ref
    page.goto(base + 'chat/maxim')
    field.fill('Другой черновик')
    page.reload()
    expect(field).to_have_text('Другой черновик')
    assert page.evaluate('key => sessionStorage.getItem(key)', key) == ref
    page.locator('.demo-notice').click()
    reset = page.get_by_role('button', name='Сбросить · Черновик', exact=False)
    page.once('dialog', lambda d: d.dismiss())
    reset.click()
    assert page.evaluate('key => sessionStorage.getItem(key)', key) == ref
    page.once('dialog', lambda d: d.accept())
    with page.expect_navigation():
        reset.click()
    expect(field).to_have_text('Другой черновик')
    expect(page.locator('.demo-notice__error')).to_have_count(0)
    assert not page.evaluate('key => sessionStorage.getItem(key)', key)
    # Та же ошибка в истории блокирует только этот чат и не подменяет его примерами.
    history = 'seans-dialog-v1:history:vera'
    page.evaluate('([key, ref]) => sessionStorage.setItem(key, ref)', [history, ref])
    page.reload()
    expect(field).to_have_text('Другой черновик')
    page.goto(base + 'chat/vera')
    expect(page.locator('.screen[data-layer=top] .screen-error')).to_contain_text('История недоступна')
    expect(field).to_have_count(0)
    page.goto(base + 'profile/edit')
    expect(page.locator('[data-basic=name] textarea')).to_be_visible()
    assert page.evaluate('key => sessionStorage.getItem(key)', history) == ref
    page.close()


if __name__ == '__main__':
    with serve_dist() as server, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=which('chromium'))
        for check in (check_demo, check_profile, check_recovery):
            check(browser, f'http://127.0.0.1:{server.server_port}/#/')
            print(check.__name__, 'OK', flush=True)
        browser.close()
