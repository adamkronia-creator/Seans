"""После npm run build запустить python scripts/test-archive-pull.py с Playwright и Chromium."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import which
from threading import Thread

from playwright.sync_api import expect, sync_playwright


class StaticFiles(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def check(page, base, compact=False):
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    # Настоящий жест браузера. dispatchEvent не проверит конкуренцию с прокруткой и pointercancel.
    session = page.context.new_cdp_session(page)

    def touch(phase, x=160, y=405):
        points = [{'x': x, 'y': y}] if phase in ('Start', 'Move') else []
        session.send('Input.dispatchTouchEvent', {'type': 'touch' + phase, 'touchPoints': points})

    def drag(dy, dx=0, release=True, y=405):
        page.wait_for_function("!document.documentElement.hasAttribute('data-transition') && !document.body.classList.contains('is-paging')")
        touch('Start', y=y)
        for step in range(1, 11):
            touch('Move', 160 + dx * step / 10, y + dy * step / 10)
        if release:
            touch('End')

    if compact:
        page.add_init_script("""localStorage.setItem('seans-bg-default-2','1');
            localStorage.setItem('seans-bg-color','white');localStorage.setItem('seans-theme','night')""")
    page.goto(base)
    top = page.locator('.screen[data-layer=top]')
    listing = top.locator('.swipe-pager__page:not([inert]) > .messages__list')
    row = listing.locator('.pull-archive')
    strip = top.locator('.story-strip')
    toggle = top.get_by_role('button', name='Истории', exact=True)
    expect(toggle).to_have_attribute('aria-expanded', 'false')
    expect(strip).to_have_css('height', '0px')
    expect(row).to_have_css('height', '0px')
    expect(top.locator('.chats-header__archive')).to_have_count(0)
    page.evaluate('document.fonts.ready')
    title = top.locator('[data-section-header] h1').bounding_box()
    button = toggle.bounding_box()
    assert title['x'] == 16 and title['x'] + title['width'] + 8 == button['x']
    face = strip.locator('.story-portrait[data-stack]').first.bounding_box()
    assert abs(face['x'] - button['x']) < 1, (face, button)
    height = row.locator('.chat-item').evaluate('el => el.offsetHeight')
    opened = f'{height}px'
    stories = strip.locator('.story-rail').evaluate('el => el.offsetHeight')
    expanded = f'{stories}px'
    first = listing.locator('.messages__rows')
    initial = first.bounding_box()['y']

    drag(48, release=False)
    partial_height = strip.bounding_box()['height']
    assert 0 < partial_height < stories
    expect(row).to_have_css('height', '0px')
    assert abs(first.bounding_box()['y'] - initial - partial_height) < 1
    touch('End')
    expect(strip).to_have_css('height', '0px')
    expect(row).to_have_css('height', '0px')

    # Оба порога за один жест. При отмене возвращаемся к исходному положению.
    drag(242, release=False)
    expect(strip).to_have_css('height', expanded)
    expect(row).to_have_attribute('data-ready', '')
    touch('Cancel')
    expect(strip).to_have_css('height', '0px')
    expect(row).to_have_css('height', '0px')

    drag(94)
    expect(strip).to_have_css('height', expanded)
    expect(toggle).to_have_attribute('aria-expanded', 'true')
    expect(row).to_have_css('height', '0px')
    assert abs(first.bounding_box()['y'] - initial - stories) < 1
    # Нет таймера сворачивания, даже если ждать дольше показа одной истории.
    if not compact:
        page.wait_for_timeout(5200)
        expect(strip).to_have_css('height', expanded)
    assert top.locator('[data-section-header] h1').bounding_box() == title
    maxim = strip.locator('.story-link').filter(has_text='Максим')
    maxim.tap()
    expect(top.locator('.story-view')).to_contain_text('Сегодня впервые за месяц выспался.')
    top.locator('.story-view__close').tap()
    expect(top.locator('.story-view')).to_have_count(0)
    expect(maxim).to_have_attribute('aria-label', 'Истории: Максим Мартынов, непросмотренных 2')
    strip.get_by_role('button', name='Добавить историю', exact=True).tap()
    top.locator('.story-compose__field').fill('Доброе утро!')
    top.get_by_role('button', name='Опубликовать', exact=True).tap()
    strip.get_by_text('Моя история', exact=True).tap()
    expect(top.locator('.story-view')).to_contain_text('Доброе утро!')
    top.locator('.story-view__close').tap()
    expect(top.locator('.story-view')).to_have_count(0)

    # Скрываем истории отдельно от чата. Удержание не запускает просмотр.
    if not compact:
        face = maxim.bounding_box()
        touch('Start', face['x'] + face['width'] / 2, face['y'] + 30)
        hide = top.get_by_role('menuitem', name='Скрыть истории')
        expect(hide).to_be_visible()
        touch('End')
        hide.tap()
        expect(maxim).to_have_count(0)
        expect(top.locator('.story-view')).to_have_count(0)
        expect(listing.locator('[data-chat=maxim]')).to_have_count(1)

    # Второй жест начинает раскрывать архив сразу за историями.
    drag(128)
    expect(row).to_have_css('height', opened)
    expect(row).to_contain_text('Богдан Ермолаев')
    assert abs(first.bounding_box()['y'] - initial - stories - height) < 1

    # При обратной протяжке уже под пальцем сначала закрывается архив.
    drag(-54, release=False)
    expect(strip).to_have_css('height', expanded)
    remaining = row.bounding_box()['height']
    assert 0 < remaining < height
    assert listing.evaluate('el => el.scrollTop') == 0
    touch('End')
    expect(row).to_have_css('height', '0px')
    expect(strip).to_have_css('height', expanded)
    drag(-72, release=False)
    middle = strip.bounding_box()['height']
    assert 0 < middle < stories
    page.wait_for_timeout(420)
    assert strip.bounding_box()['height'] == middle
    touch('Cancel')
    expect(strip).to_have_css('height', expanded)

    # Свайп влево на архиве не переключает папку. Небольшой сдвиг отменяется.
    drag(125)
    expect(row).to_have_css('height', opened)
    mid = row.bounding_box()['y'] + height / 2
    drag(0, -44, y=mid)
    expect(row).to_have_css('height', opened)
    drag(0, -125, y=mid)
    expect(row).to_have_css('height', '0px')
    expect(strip).to_have_css('height', expanded)
    expect(top.locator('.swipe-pager')).to_have_attribute('data-page', '0')
    drag(126)
    expect(row).to_have_css('height', opened)
    if compact:
        expect(page.locator('html')).to_have_attribute('data-ink', 'light')
        expect(page.locator('html')).to_have_attribute('data-bg', 'white')
        # На высоком экране все чаты помещаются без прокрутки.
        assert listing.evaluate('el => el.scrollHeight === el.clientHeight')
        drag(-110)
        expect(row).to_have_css('height', '0px')
        expect(strip).to_have_css('height', expanded)
        drag(-110)
        expect(strip).to_have_css('height', '0px')
        page.keyboard.press('Tab')
        row.focus()
        expect(strip).to_have_css('height', expanded)
        expect(row).to_have_css('height', opened)
        page.keyboard.press('Enter')
        expect(page).to_have_url(base + 'archive')
        top.locator('[data-chat=bogdan] .chat-item__button').click(button='right')
        page.get_by_text('Вернуть из архива', exact=True).click()
        expect(top.get_by_text('В архиве пусто', exact=True)).to_be_visible()
        top.get_by_role('button', name='Назад', exact=True).tap()
        expect(row).to_contain_text('В архиве пока нет чатов')
        expect(listing.locator('[data-chat=bogdan]')).to_have_count(1)
    else:
        row.tap()
        expect(page).to_have_url(base + 'archive')
        expect(top.locator('.archive__list')).to_contain_text('Богдан Ермолаев')
        expect(maxim).to_be_visible()
        maxim.tap()
        expect(top.locator('.story-view')).to_contain_text('Прогулка помогает')
        top.locator('.story-view__close').tap()
        expect(top.locator('.story-view')).to_have_count(0)
        maxim.click(button='right')
        top.get_by_role('menuitem', name='Вернуть в ленту').click()
        expect(strip).to_have_count(0)
        top.get_by_role('button', name='Назад', exact=True).tap()
        expect(row).to_have_css('height', opened)
        expect(maxim).to_be_visible()
        drag(-295)
        expect(row).to_have_css('height', '0px')
        expect(strip).to_have_css('height', '0px')
        assert listing.evaluate('el => el.scrollTop > 0')
        drag(130)
        expect(strip).to_have_css('height', '0px')
        expect(row).to_have_css('height', '0px')
        listing.evaluate('el => { el.scrollTop = 0 }')
        page.wait_for_function("document.querySelector('.pull-archive').parentElement.scrollTop === 0")
        drag(0, -154)
        expect(top.locator('.swipe-pager')).to_have_attribute('data-page', '1')
        expect(row).to_have_count(0)
        drag(115)
        expect(strip).to_have_css('height', expanded)
        expect(page).to_have_url(base)
        drag(0, 154)
        expect(top.locator('.swipe-pager')).to_have_attribute('data-page', '0')
        # При горизонтальном переходе история остаётся в шапке. Потянуть
        # обратно можно и за саму ленту, без случайного открытия просмотра.
        expect(strip).to_have_css('height', expanded)
        drag(-90, y=115)
        expect(top.locator('.story-view')).to_have_count(0)
        expect(strip).to_have_css('height', '0px')
        expect(row).to_have_css('height', '0px')
        drag(242)
        expect(row).to_have_css('height', opened)
        toggle.tap()
        expect(strip).to_have_css('height', '0px')
        expect(row).to_have_css('height', '0px')

        # Архивирование обновляет имена и считает диалоги, даже если сообщений несколько.
        listing.locator('[data-chat=vera] .chat-item__button').click(button='right')
        expect(row).to_have_count(0)
        top.get_by_role('button', name='В архив', exact=True).click()
        expect(row).to_have_css('height', '0px')
        page.mouse.move(160, 300)
        page.mouse.down()
        page.mouse.move(160, 550, steps=10)
        page.mouse.up()
        expect(row).to_have_css('height', opened)
        expect(row).to_contain_text('Вера Филиппова')
        expect(row.locator('.badge')).to_have_text('1')
        page.mouse.wheel(0, 240)
        expect(row).to_have_css('height', '0px')
        expect(strip).to_have_css('height', '0px')
        listing.evaluate('el => { el.scrollTop = 0 }')
        page.mouse.wheel(0, -120)
        expect(strip).to_have_css('height', expanded)
        expect(row).to_have_css('height', '0px')
        page.mouse.wheel(0, -120)
        expect(row).to_have_css('height', opened)
    assert not errors, errors


def check_story_contact(browser, base):
    page = browser.new_page(viewport={'width': 390, 'height': 844}, is_mobile=True,
                            has_touch=True, reduced_motion='reduce')
    page.goto(base + 'chat/maxim/contact')
    top = page.locator('.screen[data-layer=top]')
    top.get_by_role('button', name='Меню контакта').click()
    page.get_by_text('Изменить контакт', exact=True).first.click()
    page.get_by_placeholder('Имя и фамилия').fill('Контакт Аудит')
    page.get_by_role('button', name='Сохранить', exact=True).last.click()
    expect(top.get_by_text('Контакт Аудит', exact=True).first).to_be_visible()
    page.goto(base)
    page.reload()
    top.get_by_role('button', name='Истории', exact=True).click()
    author = top.locator('.story-strip .story-link').filter(has_text='Контакт')
    expect(author).to_have_attribute('aria-label', 'Истории: Контакт Аудит, непросмотренных 3')
    author.focus()
    page.keyboard.press('Enter')
    expect(top.locator('.story-view__name')).to_have_text('Контакт Аудит')
    expect(top.locator('.story-view__close')).to_be_focused()
    for key in ['Shift+Tab', 'Tab', 'Tab', 'Tab', 'Tab', 'Tab']:
        page.keyboard.press(key)
        assert page.evaluate("!!document.activeElement.closest('.story-view')")
    page.keyboard.press('Escape')
    expect(author).to_be_focused()
    page.close()


if __name__ == '__main__':
    handler = partial(StaticFiles, directory=str(Path(__file__).resolve().parents[1] / 'dist'))
    with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(executable_path=which('chromium'))
        for small in (False, True):
            page = browser.new_page(viewport={'width': 320, 'height': 1600} if small else {'width': 390, 'height': 844},
                                    is_mobile=True, has_touch=True, reduced_motion='reduce' if small else 'no-preference')
            page.set_default_timeout(10000)
            check(page, f'http://127.0.0.1:{server.server_port}/#/', small)
            page.close()
        check_story_contact(browser, f'http://127.0.0.1:{server.server_port}/#/')
        browser.close()
        server.shutdown()
        print('OK — истории, архив, сенсорные жесты, мышь, клавиатура и уменьшение движения')
