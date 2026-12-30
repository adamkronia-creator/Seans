"""После npm run build запустить python scripts/test-search-fields.py с Playwright и Chromium."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import which
from threading import Thread

from playwright.sync_api import expect, sync_playwright


class StaticFiles(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def appearance(field):
    return field.evaluate("""async input => {
        const box = input.closest('.search-field');
        await Promise.allSettled(box.getAnimations({subtree:true}).map(a => a.finished));
        const s = getComputedStyle(box), text = getComputedStyle(input);
        return [s.height, s.borderRadius, s.backgroundColor, s.outline, s.gap, s.padding,
                text.font, text.color, getComputedStyle(input, '::placeholder').color,
                input.offsetLeft - (input.offsetParent === box ? 0 : box.offsetLeft)];
    }""")


def check_controls(field):
    box = field.locator('..')
    field.fill('Тревога')
    field.press('Enter')
    expect(field).not_to_be_focused()
    expect(field).to_have_value('Тревога')
    box.get_by_role('button', name='Очистить запрос').tap()
    expect(field).to_be_focused()
    expect(field).to_have_value('')
    field.fill('тест')
    field.press('Escape')
    expect(field).to_have_value('')
    expect(field).to_be_focused()
    field.press('Escape')


def check_inline(field, idle, active):
    expect(field).to_be_visible()
    assert appearance(field) == idle
    field.tap()
    expect(field).to_be_focused()
    assert appearance(field) == active
    check_controls(field)
    expect(field).not_to_be_focused()
    assert appearance(field) == idle
    field.fill('тест')
    field.locator('..').get_by_role('button', name='Закрыть поиск').tap()
    expect(field).to_have_value('')
    expect(field).not_to_be_focused()
    assert appearance(field) == idle


def check_transition(page):
    # Начинаем с частично прокрученной строки. Снимаем промежуточные кадры
    # по шкале анимации, чтобы проверка не зависела от частоты кадров Chromium.
    frames = page.locator('.messages[data-collections]').evaluate("""async root => {
        const input = root.querySelector('.swipe-pager__page:not([inert]) .list-search input');
        const list = input.closest('.library-page__page, .messages__list');
        const body = root.querySelector(':scope > :is(.library-page__body, .swipe-pager)');
        await Promise.allSettled(body.getAnimations().map(a => a.finished));
        list.scrollTop = 21;
        const sample = () => {
            const rects = selector => [...root.querySelectorAll(selector)]
                .filter(el => !el.closest('[inert]') && getComputedStyle(el).visibility === 'visible')
                .map(el => el.getBoundingClientRect());
            const fields = rects('.search-field'), tabs = rects('.screen-header__chips');
            if (fields.length !== 1 || tabs.length !== 1) throw Error([fields.length, tabs.length]);
            return [fields[0].y, tabs[0].top + (tabs[0].height - 40) / 2 - fields[0].bottom, list.scrollTop];
        };
        async function measure() {
            await new Promise(requestAnimationFrame);
            const animations = root.getAnimations({subtree:true})
                .filter(a => a.effect.getKeyframes().some(k => k.translate));
            const positions = [0, .25, .6, 1].map(t => {
                animations.forEach(a => { a.currentTime = t * a.effect.getTiming().duration });
                return sample();
            });
            animations.forEach(a => a.finish());
            return positions;
        }
        const start = sample();
        input.focus({preventScroll:true});
        const opening = await measure();
        const field = root.querySelector('.floating-search input');
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(field, 'ыыытест');
        field.dispatchEvent(new Event('input', {bubbles:true}));
        await new Promise(requestAnimationFrame);
        root.querySelector('.floating-search .search-field__back').click();
        const closing = await measure();
        return [start, opening, closing, sample()];
    }""")
    start, opening, closing, end = frames
    assert start == end and start[2] == 21, frames
    for _, gap, offset in opening + closing:
        assert abs(gap - 8) < 1 and offset == 21, frames
    entering, leaving = ([y for y, _, _ in rows] for rows in (opening, closing))
    # В библиотеке поле раскрывается под шапкой, в чатах занимает её место.
    library = page.locator('.catalog-library').count() > 0
    assert entering == sorted(entering, reverse=not library) and leaving == sorted(leaving, reverse=library), frames
    if page.evaluate("matchMedia('(prefers-reduced-motion: reduce)').matches"):
        assert len(set(entering)) == len(set(leaving)) == 1, frames
    else:
        assert entering[0] == leaving[-1] == start[0] and entering[-1] == leaving[0], frames
        assert len(set(entering)) > 2 and len(set(leaving)) > 2, frames


def check_page(page, url):
    def visit(path):
        page.goto('about:blank')
        page.goto(url + path)

    visit('tests/')
    start = page.get_by_role('searchbox').first
    idle = appearance(start)
    start.tap()
    search = page.locator('.floating-search input')
    expect(search).to_be_focused()
    active = appearance(search)
    assert idle != active and idle[-1] == active[-1]
    check_controls(search)
    expect(search).to_have_count(0)
    check_transition(page)

    visit('')
    assert appearance(start) == idle
    start.tap()
    expect(search).to_be_focused()
    assert appearance(search) == active
    # Список прокручивается под фильтрами, целиком внутри видимой части экрана.
    search.fill('а')
    results = page.locator('.swipe-pager__page:not([inert]) > .hub-results')
    tabs = page.locator('.hub-tabs')
    results.evaluate('el => el.scrollTop = 119')
    assert results.evaluate('el => el.scrollTop') > 0
    assert results.bounding_box()['y'] == tabs.bounding_box()['y'] - 4
    page.evaluate("""() => {
        Object.defineProperty(visualViewport, 'height', {value: 340, configurable: true});
        visualViewport.dispatchEvent(new Event('resize'));
    }""")
    box = results.bounding_box()
    assert abs(box['y'] + box['height'] - 340) < 1
    assert box['y'] == tabs.bounding_box()['y'] - 4
    page.evaluate("""() => {
        delete visualViewport.height;
        visualViewport.dispatchEvent(new Event('resize'));
    }""")
    check_controls(search)
    expect(search).to_have_count(0)
    check_transition(page)

    for path in ('new', 'archive', 'events'):
        visit(path)
        check_inline(start, idle, active)

    visit('chat/maxim')
    page.get_by_role('button', name='Меню чата').tap()
    page.get_by_text('Поиск', exact=True).last.tap()
    field = page.get_by_role('searchbox', name='Поиск по чату')
    expect(field).to_be_focused()
    assert appearance(field) == active
    bounds = field.locator('..').bounding_box()
    field.fill('а')
    assert field.locator('..').bounding_box() == bounds
    typed = field.bounding_box()
    count = page.locator('.chat__search-count')
    initial = count.inner_text()
    field.press('Enter')
    expect(count).not_to_have_text(initial)
    field.press('Shift+Enter')
    expect(count).to_have_text(initial)
    field.fill('очень длинный поисковый запрос' * 3)
    expect(count).to_have_text('Нет')
    assert abs(field.bounding_box()['width'] - typed['width']) < 1 and typed['width'] > 40
    assert field.locator('..').bounding_box() == bounds
    assert page.locator('.chat__search').evaluate('el => el.scrollWidth <= el.clientWidth')
    field.press('Escape')
    expect(page.get_by_role('button', name='Выбрать дату')).to_be_visible()
    field.press('Escape')
    expect(field).to_have_count(0)

    page.locator('li.bubble').last.click(button='right')
    page.get_by_text('Переслать', exact=True).last.tap()
    forward = page.get_by_role('dialog', name='Переслать')
    recipient = forward.get_by_role('searchbox')
    expect(recipient).to_be_focused()
    assert appearance(recipient) == active
    forward.get_by_text('Избранное', exact=True).tap()
    recipient.fill('Максим')
    forward.get_by_role('button', name='Закрыть поиск').tap()
    expect(recipient).to_have_value('')
    expect(forward.locator('.fwd-page__send .badge')).to_have_text('1')
    forward.get_by_role('button', name='Отмена').tap()
    expect(forward).to_have_count(0)

    page.get_by_role('button', name='Прикрепить', exact=True).tap()
    page.get_by_role('button', name='Тест', exact=True).tap()
    sheet = page.get_by_role('dialog', name='Выберите тест')
    check_inline(sheet.get_by_role('searchbox'), idle, active)
    page.evaluate('history.back()')
    expect(page.get_by_role('button', name='Тест', exact=True)).to_be_visible()


if __name__ == '__main__':
    dist = Path(__file__).resolve().parents[1] / 'dist'
    handler = partial(StaticFiles, directory=str(dist))
    with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(executable_path=which('chromium'))
        for width, motion in [(320, 'reduce'), (390, 'no-preference')]:
            page = browser.new_page(viewport={'width': width, 'height': 740}, has_touch=True,
                                    is_mobile=True, reduced_motion=motion)
            page.set_default_timeout(6000)
            page.add_init_script("localStorage.setItem('seans-bg-color', 'white')")
            check_page(page, f'http://127.0.0.1:{server.server_port}/#/')
            page.close()
        browser.close()
        server.shutdown()
        print('Строки поиска проверены с анимациями и без них')
