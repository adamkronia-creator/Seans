"""После npm run build запустить с Python Playwright и Chromium."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import which
from threading import Thread

from playwright.sync_api import expect, sync_playwright


class StaticFiles(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def check_panorama(image):
    expect(image).to_be_visible()
    assert image.evaluate("""async img => {
        await img.decode();
        const {width, height} = img.getBoundingClientRect();
        return img.naturalWidth === 960 && img.naturalHeight === 317 &&
            Math.abs(width * 317 / 960 - height) < 1;
    }""")


def check_cover(screen, scroller, reduced):
    header = screen.locator('.test-feed__bar')
    image = scroller.locator('.material-cover__image')
    transparent = 'rgba(0, 0, 0, 0)'
    check_panorama(image)
    expect(header).to_have_css('background-color', transparent)
    expect(image).to_have_css('border-radius', '0px')
    assert abs(image.bounding_box()['y'] - header.bounding_box()['y']) < 1
    for button in ['.test-feed__back', '.lib-card__favorite']:
        assert header.locator(button).evaluate("""el => {
            const disc = getComputedStyle(el, '::after');
            return disc.borderRadius === '50%' && parseFloat(disc.width) > 0 &&
                disc.backgroundColor !== 'rgba(0, 0, 0, 0)';
        }""")
    pill = header.locator('.material-heading').bounding_box()
    expect(header.locator('.avatar')).to_be_hidden()
    copy = header.locator('.material-heading__copy').bounding_box()
    assert pill['height'] == 48 and copy['x'] - pill['x'] == 16, (copy, pill)
    assert copy['y'] - pill['y'] == (pill['height'] - copy['height']) / 2
    # Считываем заливку на следующем кадре без ожидания таймера анимации.
    edge = round(image.bounding_box()['height'] - header.bounding_box()['height'])
    alpha = scroller.evaluate("""async (el, edge) => {
        const bar = el.parentElement.querySelector('.test-feed__bar');
        const ctx = document.createElement('canvas').getContext('2d');
        const samples = [];
        const fade = Math.min(bar.offsetHeight, edge / 2);
        for (const gap of [edge, Math.round(fade * .7), Math.round(fade * .3), 0, Math.round(fade * .7), edge]) {
            el.scrollTop = edge - gap;
            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
            ctx.clearRect(0, 0, 1, 1);
            ctx.fillStyle = getComputedStyle(bar).backgroundColor;
            ctx.fillRect(0, 0, 1, 1);
            samples.push(ctx.getImageData(0, 0, 1, 1).data[3]);
        }
        return samples;
    }""", edge)
    assert alpha[0] == alpha[-1] == 0 and alpha[3] == 255, alpha
    assert alpha[1] == alpha[4], alpha
    if reduced:
        assert alpha[1:3] == [0, 0], alpha
    else:
        assert 0 < alpha[1] < alpha[2] < 255, alpha


def check_chips(feed, labels):
    row = feed.locator('.test-feed__links .section-chips')
    expect(row.locator('button')).to_have_text(labels)
    expect(row.locator('button[aria-pressed=true]')).to_have_count(1)
    expect(row.locator('button > svg[aria-hidden=true]')).to_have_count(len(labels))
    assert row.evaluate("""el => el.clientHeight === 48 && el.scrollWidth <= el.clientWidth &&
        [...el.children].every(button => button.scrollWidth <= button.clientWidth)""")


def check_results(page, base):
    # Ночная тема с обоями. В заключении без шкал остаются два раздела.
    page.add_init_script("if(location.protocol==='http:')localStorage.setItem('seans-theme', 'night')")
    for result, labels in [('should', ['Обзор', 'Задание', 'Окончание']), ('phq9', ['Обзор', 'Заключение'])]:
        page.goto(base + 'chat/maxim/result/maxim-' + result)
        feed = page.locator('.screen[data-layer=top] .test-feed__page')
        check_chips(feed, labels)
        feed.locator('.section-chips button').last.click()
        expect(feed.locator('.section-chips [aria-pressed=true]')).to_have_text(labels[-1])


def check(page, base, task, reduced):
    page.goto(base + ('tasks/worry' if task else 'tests/itt'))
    screen = page.locator('.screen[data-layer=top]').last
    feed = screen.locator('.test-feed__page')
    tabs = feed.locator('.test-feed__links .chip')
    check_chips(feed, ['Настройки', 'Описание', 'Материалы'])
    heading = screen.locator('.material-heading')
    expect(heading.locator('.avatar')).to_be_hidden()
    expect(heading.locator('.material-heading__status')).to_have_text('Настройка')
    title = heading.locator('h1')
    full = title.get_attribute('title')
    expect(title).to_have_attribute('aria-label', full)
    if task:
        expect(title).to_have_text(full[:40].rstrip() + '…' if len(full) > 40 else full)
    else:
        expect(title).to_have_text('ИТТ')
        expect(feed.locator('[data-feed-part="1"]')).to_contain_text(full)
    expect(title).to_have_css('white-space', 'nowrap')
    expect(title).to_have_css('text-overflow', 'ellipsis')
    page.evaluate('document.fonts.ready')
    check_cover(screen, feed, reduced)
    switch = feed.locator('.settings-switch button').first
    initial = switch.get_attribute('aria-checked')
    switch.click()
    expect(switch).not_to_have_attribute('aria-checked', initial)
    switch.click()
    expect(switch).to_have_attribute('aria-checked', initial)
    # Смена раздела в середине перехода должна отменять прежнюю цель.
    tabs.nth(1).click()
    tabs.last.click()
    expect(feed.locator('.chip--active')).to_have_text('Материалы')
    page.wait_for_timeout(450)
    offset = feed.evaluate("""el => el.querySelector('[data-feed-part="2"]').offsetTop -
        el.scrollTop - parseFloat(getComputedStyle(el).scrollPaddingTop)""")
    assert abs(offset) <= 2, offset
    position = feed.evaluate('e => e.scrollTop')
    links = screen.locator('.test-materials').first.locator('button')
    links.first.click()
    blank = screen.locator('.test-settings__scroll:has(.regulation-panel)').first
    expect(blank).to_be_visible()
    expect(heading.locator('.material-heading__status')).to_have_text('Бланк задания' if task else 'Бланк тестирования')
    page.wait_for_timeout(460)
    check_cover(screen, blank, reduced)
    # При чтении следующая карточка появляется один раз. В режиме уменьшения
    # движения её содержимое доступно сразу, без анимации.
    card = blank.locator('.tf-entry-panel').nth(3)
    def enter_count():
        return card.evaluate("""async el => {
          const page = el.closest('.test-settings__scroll');
          page.scrollTop += el.getBoundingClientRect().top - page.getBoundingClientRect().bottom + 110;
          await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
          return el.getAnimations().filter(a => a.id === 'panel-enter').length;
        }""")
    assert enter_count() == (0 if reduced else 1)
    blank.evaluate('e => e.scrollTop = 0')
    page.wait_for_timeout(300)
    assert enter_count() == 0
    if not task:
        answer = card.locator('.blank-answer').first
        answer.click()
        expect(answer.locator('input')).to_be_checked()
    screen.locator('.test-feed__back').click()
    expect(links.first).to_be_visible()
    expect(screen.locator('.test-feed__bar')).to_have_css('background-color', 'rgb(255, 255, 255)')
    assert abs(feed.evaluate('e => e.scrollTop') - position) < 2
    # Пока поверх кнопки снимок уходящего бланка, Playwright при клике прокручивает ленту.
    page.wait_for_function("!document.documentElement.hasAttribute('data-transition')")
    links.nth(1).click()
    expect(screen.locator('.test-report')).to_be_visible()
    check_chips(feed, ['Обзор', 'Задание', 'Окончание'] if task else ['Обзор', 'Шкалы', 'Заключение'])
    check_cover(screen, feed, reduced)
    if not task:
        tabs.nth(1).click()
        page.wait_for_timeout(390)
        feed.locator('[aria-label^="К описанию шкалы"]').last.click()
        page.wait_for_timeout(390)
        expect(feed.locator('.chip--active')).to_have_text('Заключение')
        meter = feed.locator('.cc-score[role=button]').last
        expect(meter).to_be_in_viewport()
        # Прокручиваем кружок шкалы точно под строку навигации.
        dot = feed.locator('.cc-score[role=button] .cc-score__track i').first
        dot.evaluate('''n => {
            const page = n.closest('.test-feed__page');
            const links = page.querySelector('.test-feed__links').getBoundingClientRect();
            const r = n.getBoundingClientRect();
            page.scrollTop += r.top + r.height / 2 - links.bottom + 20;
        }''')
        page.wait_for_timeout(350)
        assert dot.evaluate('''n => {
            const r = n.getBoundingClientRect();
            return !!document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('.test-feed__links');
        }''')
        meter.evaluate("n => n.scrollIntoView({block: 'center'})")
        meter.click()
        page.wait_for_timeout(390)
        expect(feed.locator('.chip--active')).to_have_text('Шкалы')
    else:
        scores = feed.locator('.tf-slider')
        expect(scores).to_have_count(2)
        for score in scores.all():
            expect(score.locator('input')).to_be_disabled()
            expect(score.locator('.tf-slider__ends span')).to_have_text(['Совсем нет', 'Максимальная оценка'])
        for index, title in [(1, 'Время для беспокойства'), (2, 'Комментарий'), (0, 'Пример выполнения')]:
            tabs.nth(index).click()
            page.wait_for_timeout(430)
            expect(feed.locator('.chip--active')).to_have_text(tabs.nth(index).inner_text())
            block = feed.get_by_role('heading', name=title, exact=True).last
            expect(block).to_be_in_viewport()
            bar = feed.locator('.test-feed__links').bounding_box()
            assert bar['y'] + bar['height'] <= block.bounding_box()['y'] <= bar['y'] + bar['height'] + 64
    screen.locator('.test-feed__back').click()
    expect(feed.locator('.chip--active')).to_have_text('Материалы')
    assert abs(feed.evaluate('e => e.scrollTop') - position) < 2
    screen.locator('.settings-actions > button').first.click()
    preview = page.locator('.tp__phone').last
    if not task:
        # В слепом режиме и подписи для скринридера, и картинка скрывают методику.
        blind = preview.locator('.material-heading')
        expect(blind.locator('.avatar__icon')).to_be_visible()
        expect(blind.locator('img')).to_have_count(0)
        expect(preview.locator('.material-cover')).to_have_count(0)
        assert full not in blind.evaluate('el => el.outerHTML')
    else:
        check_panorama(preview.locator('.material-cover__image'))
    titles = preview.locator('.tf-entry-panel__title')
    expect(titles.first).to_contain_text('Сообщение для клиента')
    expect(titles.last).to_contain_text('Параметры')
    assert len(set(titles.evaluate_all("els => els.map(el => getComputedStyle(el).color)"))) == 1
    preview.locator('.tp__footer button').last.click()
    if not reduced:
        assert preview.evaluate('''el => {
            const old = el.querySelector('[data-pass-leaving]');
            if (!old || !old.inert) return false;
            const prev = old.getBoundingClientRect(), next = old.nextElementSibling.getBoundingClientRect();
            return Math.abs(prev.right - next.left) < 1 && getComputedStyle(old).opacity === '1';
        }''')
    expect(preview.locator('[data-pass-leaving]')).to_have_count(0)
    expect(preview.locator('.material-cover')).to_have_count(0)
    assert preview.locator('.task-pass-header__steps').evaluate('''button => {
        const bar = button.closest('header').getBoundingClientRect();
        const text = button.querySelector('span').getBoundingClientRect();
        return Math.abs(bar.right - button.getBoundingClientRect().right - 4) < 1 &&
            Math.abs(bar.right - text.right - 16) < 1;
    }''')
    if task:
        expect(preview.locator('input[type=datetime-local]')).to_be_visible()
        preview.locator('.tp__footer button').last.click()
        expect(preview.locator('.exercise-stage:not([inert])')).to_contain_text('Время разбора')
    else:
        preview.locator('.blank-answer').first.click()
        expect(preview.locator('.task-pass-header__steps')).to_have_attribute('aria-label', 'Все вопросы. 2 из 5')
        expect(preview.locator('[data-pass-leaving]')).to_have_count(0)
        preview.locator('.blank-answer input').first.press('Space')
        page.wait_for_timeout(400)
        expect(preview.locator('.task-pass-header__steps')).to_have_attribute('aria-label', 'Все вопросы. 2 из 5')
    assert page.evaluate('window.scrollY') == 0


def check_return(page, base):
    # После возврата высота описания меняется при окончательной раскладке текста.
    page.goto(base + 'tasks/evidence')
    screen = page.locator('.screen[data-layer=top]').last
    feed = screen.locator('.test-feed__page')
    feed.locator('.test-feed__links .chip').last.click()
    page.wait_for_timeout(450)
    position = feed.evaluate('e => e.scrollTop')
    for index in (0, 1):
        feed.locator('.test-materials').first.locator('button').nth(index).click()
        expect(screen.locator('.test-report' if index else '.task-form-page')).to_be_visible()
        screen.locator('.test-feed__back').click()
        expect(feed.locator('.chip--active')).to_have_text('Материалы')
        page.wait_for_timeout(450)
        assert abs(feed.evaluate('e => e.scrollTop') - position) < 2


def check_delivery(page, base, task):
    # Изолированная локальная сборка с демонстрационными чатами.
    page.goto('about:blank')
    page.goto(base + ('tasks/evidence' if task else 'tests/itt'))
    screen = page.locator('.screen[data-layer=top]').last
    screen.locator('.test-feed__links .chip').last.click()
    screen.locator('.test-materials').first.locator('button').first.click()
    blank = screen.locator('.test-settings__scroll:has(.regulation-panel)').first
    expect(blank).to_be_visible()
    page.evaluate('document.fonts.ready')
    blank.evaluate('n => n.scrollTop = n.scrollHeight')
    page.wait_for_timeout(450)
    offset = blank.evaluate('n => n.scrollTop')
    assert offset > 0
    screen.locator('.tabbar [aria-label="Отправить"]').click()
    rows = page.locator('.send-sheet--delivery .swipe-pager__page:not([inert]) .send-row')
    recipient = rows.nth(3)
    expect(recipient).to_be_in_viewport()
    names = rows.locator('.send-row__name').all_inner_texts()
    recipient.locator('button').click()
    expect(recipient.locator('button')).to_have_text('Открыть чат')
    assert rows.locator('.send-row__name').all_inner_texts() == names
    assert abs(blank.evaluate('n => n.scrollTop') - offset) < 1


if __name__ == '__main__':
    handler = partial(StaticFiles, directory=str(Path(__file__).resolve().parents[1] / 'dist'))
    with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(executable_path=which('chromium'))
        for reduced in (False, True):
            for task in (False, True):
                errors = []
                page = browser.new_page(viewport={'width': 320 if reduced else 390, 'height': 640 if reduced else 844},
                                        reduced_motion='reduce' if reduced else 'no-preference', locale='ru-RU')
                page.set_default_timeout(5000)
                page.add_init_script("if(location.protocol==='http:')localStorage.setItem('seans-bg-color', 'white')")
                page.on('pageerror', lambda error: errors.append(str(error)))
                base = f'http://127.0.0.1:{server.server_port}/#/'
                check(page, base, task, reduced)
                if task and not reduced:
                    page.goto('about:blank')
                    check_return(page, base)
                if not reduced:
                    check_delivery(page, base, task)
                assert not errors, errors
                page.close()
                print('OK', 'task' if task else 'test', 'reduced' if reduced else 'motion')
        check_results(browser.new_page(viewport={'width': 320, 'height': 640}, reduced_motion='reduce'), base)
        browser.close()
        server.shutdown()
