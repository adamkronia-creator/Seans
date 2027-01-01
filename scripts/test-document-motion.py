"""После npm run build запустить с Python Playwright и Chromium."""
from shutil import which

from playwright.sync_api import expect, sync_playwright

from browser_server import serve_dist


def check_header(screen, scroller):
    header = screen.locator('.test-feed__bar')
    expect(header).to_be_visible()
    expect(scroller.locator('.material-cover')).to_have_count(0)
    expect(header.locator('.avatar img')).to_have_count(0)
    avatar = header.locator('.avatar').bounding_box()
    assert avatar['width'] == avatar['height'] == 40
    copy = header.locator('.material-heading__copy')
    expect(copy).to_have_css('row-gap', '2px')
    assert copy.bounding_box()['x'] - avatar['x'] == 52
    title = copy.locator('h1').bounding_box()
    assert copy.locator('.material-heading__status').bounding_box()['y'] - title['y'] - title['height'] == 2


def check_sections(feed, labels):
    expect(feed.locator('[data-feed-part]')).to_have_count(len(labels), timeout=15000)
    expect(feed.locator('.test-feed__links, .section-chips')).to_have_count(0)
    for i, label in enumerate(labels):
        expect(feed.locator('[data-feed-part]').nth(i)).to_have_attribute('aria-label', label)


def scroll_to(section):
    section.evaluate("n => n.scrollIntoView({block:'start', behavior:'instant'})")
    expect(section).to_be_in_viewport()


def check_settings(page, base):
    page.add_init_script("""if (location.protocol === 'http:') {
        localStorage.setItem('seans-theme', 'night');
        localStorage.setItem('seans-bg-color', 'white');
    }""")
    page.goto(base + 'tasks/evidence')
    screen = page.locator('.screen[data-layer=top]')
    feed = screen.locator('.test-feed__page')
    check_sections(feed, ['Настройки', 'Описание', 'Материалы'])
    check_header(screen, feed)
    setup = feed.locator('[data-feed-part="0"]')
    setup.get_by_role('switch', name='Постоянное задание').click()
    expect(setup.get_by_role('button', name='Количество записей: Без лимита')).to_be_visible()
    setup.get_by_role('button', name='Длительность: Без срока').click()
    setup.locator('.ts-choice-menu:popover-open').get_by_text('7 дней', exact=True).click()
    expect(setup.get_by_role('button', name='Длительность: 7 дней')).to_be_visible()
    page.evaluate('document.fonts.ready')
    panels = setup.locator('.task-settings__panel')
    expect(panels.locator('.tf-entry-panel__title')).to_have_text([
        'Параметры отправки', 'Параметры прохождения', 'Дополнительные опции', 'Сообщение после окончания'])
    expect(panels.locator('.ts-row__label')).to_have_text([
        'Постоянное задание', 'Количество записей', 'Длительность', 'Показывать страницей',
        'Показывать примеры', 'Комментарий', 'Настроение'])
    for panel in panels.all():
        title = panel.locator('.tf-entry-panel__title')
        expect(title).to_have_css('font-size', '14px')
        expect(title).to_have_css('line-height', '20px')
        expect(title).to_have_css('color', 'rgb(127, 195, 255)')
        assert panel.evaluate("""panel => {
            const rows = [...panel.querySelectorAll('.ts-row')];
            return rows.every((row, i) => {
                const r = row.getBoundingClientRect();
                if (r.height !== 32) return false;
                if (!i) return true;
                const prev = rows[i-1].getBoundingClientRect();
                const rule = getComputedStyle(row.closest('li'), '::before');
                const y = r.top + parseFloat(rule.top);
                return y - prev.bottom === 12 && r.top - y - parseFloat(rule.height) === 12 &&
                    r.left + parseFloat(rule.left) === row.querySelector('.ts-row__label').getBoundingClientRect().left &&
                    r.right - parseFloat(rule.right) === panel.getBoundingClientRect().right;
            });
        }""")
    options = setup.locator('.completion .blank-answers')
    expect(options).to_have_css('row-gap', '8px')
    expect(options.locator('.blank-answer')).to_have_text(['Благодарность', 'Свой текст'])
    options.get_by_text('Свой текст', exact=True).click()
    expect(setup.locator('.completion .completion__editor')).to_be_visible()
    page.close()


def check_results(page, base):
    # Ночная тема с обоями. В заключении без шкал остаются два раздела.
    page.add_init_script("if(location.protocol==='http:')localStorage.setItem('seans-theme', 'night')")
    for result, labels in [('should', ['Обзор', 'Задание', 'Окончание']), ('phq9', ['Обзор', 'Заключение'])]:
        page.goto(base + 'chat/maxim/result/maxim-' + result)
        feed = page.locator('.screen[data-layer=top] .test-feed__page')
        check_sections(feed, labels)
        scroll_to(feed.locator('[data-feed-part]').last)


def check(page, base, task, reduced):
    page.goto(base + ('tasks/worry' if task else 'tests/itt'))
    screen = page.locator('.screen[data-layer=top]').last
    feed = screen.locator('.test-feed__page')
    check_sections(feed, ['Настройки', 'Описание', 'Материалы'])
    heading = screen.locator('.material-heading')
    expect(heading.locator('.avatar')).to_be_visible()
    expect(heading.locator('.material-heading__status')).to_have_text('Настройка задания' if task else 'Настройка опросника')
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
    check_header(screen, feed)
    switch = feed.locator('.settings-switch button').first
    initial = switch.get_attribute('aria-checked')
    switch.click()
    expect(switch).not_to_have_attribute('aria-checked', initial)
    switch.click()
    expect(switch).to_have_attribute('aria-checked', initial)
    feed.evaluate('''async el => {
        await new Promise(requestAnimationFrame);
        await Promise.allSettled([...el.querySelectorAll('.collapse')].flatMap(n => n.getAnimations().map(a => a.finished)));
    }''')
    scroll_to(feed.locator('[data-feed-part]').last)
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
    check_header(screen, blank)
    # При чтении следующая карточка появляется один раз. В режиме уменьшения
    # движения её содержимое доступно сразу, без анимации.
    cards = blank.locator('.tf-entry-panel')
    # После удаления обложки четвёртая карточка уже может быть видна.
    index = cards.evaluate_all('''items => items.findIndex(el =>
        el.getBoundingClientRect().top > el.closest('.test-settings__scroll').getBoundingClientRect().bottom)''')
    assert index >= 0
    card = cards.nth(index)
    # Считаем запуски, чтобы проверка не зависела от скорости двух кадров браузера.
    card.evaluate("""el => {
        const animate = el.animate.bind(el);
        el.entries = 0;
        el.animate = (frames, options) => {
            if (options?.id === 'panel-enter') el.entries++;
            return animate(frames, options);
        };
    }""")
    for attempt in range(2):
        blank.evaluate('e => e.scrollTop = 0')
        page.wait_for_timeout(300)
        card.evaluate("""el => {
          const page = el.closest('.test-settings__scroll');
          page.scrollTop += el.getBoundingClientRect().top - page.getBoundingClientRect().bottom + 110;
        }""")
        if not reduced and not attempt:
            page.wait_for_function('el => el.entries > 0', arg=card.element_handle())
        page.wait_for_timeout(300)
        assert card.evaluate('el => el.entries') == (0 if reduced else 1)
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
    check_sections(feed, ['Обзор', 'Задание', 'Окончание'] if task else ['Обзор', 'Шкалы', 'Заключение'])
    check_header(screen, feed)
    if not task:
        scroll_to(feed.locator('[data-feed-part]').nth(1))
        page.wait_for_timeout(390)
        feed.locator('[aria-label^="К описанию шкалы"]').last.click()
        page.wait_for_timeout(390)
        meter = feed.locator('.cc-score[role=button]').last
        expect(meter).to_be_in_viewport()
        # Прокручиваем кружок шкалы точно под строку навигации.
        dot = feed.locator('.cc-score[role=button] .cc-score__track i').first
        dot.evaluate('''n => {
            const page = n.closest('.test-feed__page');
            const links = page.parentElement.querySelector('.test-feed__bar').getBoundingClientRect();
            const r = n.getBoundingClientRect();
            page.scrollTop += r.top + r.height / 2 - links.bottom + 20;
        }''')
        page.wait_for_timeout(350)
        assert dot.evaluate('''n => {
            const r = n.getBoundingClientRect();
            return !!document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('.test-feed__bar');
        }''')
        meter.evaluate("n => n.scrollIntoView({block: 'center'})")
        meter.click()
        page.wait_for_timeout(390)
        expect(feed.locator('[data-feed-part]').nth(1)).to_be_in_viewport()
    else:
        scores = feed.locator('.tf-slider')
        expect(scores).to_have_count(2)
        for score in scores.all():
            expect(score.locator('input')).to_be_disabled()
            expect(score.locator('.tf-slider__ends span')).to_have_text(['Совсем нет', 'Максимальная оценка'])
        for title in ['Время для беспокойства', 'Комментарий', 'Пример выполнения']:
            block = feed.get_by_role('heading', name=title, exact=True).last
            scroll_to(block)
            bar = screen.locator('.test-feed__bar').bounding_box()
            assert bar['y'] + bar['height'] <= block.bounding_box()['y'] + 1
    screen.locator('.test-feed__back').click()
    expect(feed.locator('.test-materials').first).to_be_in_viewport()
    assert abs(feed.evaluate('e => e.scrollTop') - position) < 2
    screen.locator('.settings-actions > button').first.click()
    preview = page.locator('.tp__phone').last
    if not task:
        # В слепом режиме и подписи для скринридера, и картинка скрывают методику.
        blind = preview.locator('.material-heading')
        expect(blind.locator('.avatar')).to_be_visible()
        expect(blind.locator('img')).to_have_count(0)
        expect(preview.locator('.material-cover')).to_have_count(0)
        assert full not in blind.evaluate('el => el.outerHTML')
    else:
        expect(preview.locator('.material-cover')).to_have_count(0)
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
    scroll_to(feed.locator('[data-feed-part]').last)
    page.wait_for_timeout(450)
    position = feed.evaluate('e => e.scrollTop')
    for index in (0, 1):
        feed.locator('.test-materials').first.locator('button').nth(index).click()
        expect(screen.locator('.test-report' if index else '.task-form-page')).to_be_visible()
        screen.locator('.test-feed__back').click()
        expect(feed.locator('.test-materials').first).to_be_in_viewport()
        page.wait_for_timeout(450)
        assert abs(feed.evaluate('e => e.scrollTop') - position) < 2


def check_delivery(page, base, task):
    # Изолированная локальная сборка с демонстрационными чатами.
    page.goto('about:blank')
    page.goto(base + ('tasks/evidence' if task else 'tests/itt'))
    screen = page.locator('.screen[data-layer=top]').last
    scroll_to(screen.locator('[data-feed-part]').last)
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
    with serve_dist() as server, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=which('chromium'))
        check_settings(browser.new_page(viewport={'width': 390, 'height': 844}, reduced_motion='reduce'),
                       f'http://127.0.0.1:{server.server_port}/#/')
        print('OK', 'settings geometry')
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
