"""После npm run build запустить python scripts/test-chat-navigation.py [путь к dist]."""
from datetime import datetime
from pathlib import Path
from shutil import which
import sys

from playwright.sync_api import expect, sync_playwright

from browser_server import serve_dist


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
    expect(tab).to_have_accessible_name('Мысли и убеждения')
    expect(tab).to_be_focused()
    press('ArrowLeft')
    expect(tab).to_have_accessible_name('Кабинет аналитика')
    expect(tab).to_be_focused()
    press('ArrowLeft')
    expect(tab).to_have_accessible_name('Реакции')
    expect(tab).to_be_focused()
    press('ArrowLeft')
    expect(tab).to_have_accessible_name('Поддержка')
    expect(tab).to_be_focused()
    press('ArrowLeft')
    expect(tab).to_have_accessible_name('Смайлики и эмоции')
    for _ in range(8):
        press('ArrowRight')
    expect(tab).to_have_accessible_name('Флаги')
    expect(tab).to_be_in_viewport()
    press('End')
    press('ArrowRight')
    expect(tab).to_have_accessible_name('Ловушки мышления')
    press('End')
    expect(tab).to_have_accessible_name('Навыки самопомощи')
    press('ArrowRight')
    expect(tab).to_have_accessible_name('Недавние')
    press('ArrowRight')
    expect(tab).to_have_accessible_name('Смайлики и эмоции')
    press('Tab')
    search = panel.get_by_role('searchbox')
    expect(search).to_be_focused()
    press('ArrowDown')
    items = panel.get_by_role('tabpanel', name='Смайлики и эмоции').get_by_role('button')
    expect(items.first).to_be_focused()
    press('ArrowRight')
    press('ArrowDown')
    expect(items.nth(9)).to_be_focused()
    press('Enter')
    expect(page.get_by_role('textbox', name='Сообщение')).to_have_text(items.nth(9).inner_text())
    press('Shift+Tab')
    expect(search).to_be_focused()
    press('Escape')
    press('Shift+Tab')
    expect(tab).to_be_focused()
    press('Escape')
    expect(toggle).to_be_focused()
    expect(panel).to_have_count(0)


def check_contact(browser, url):
    page = browser.new_page(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True)
    page.add_init_script("localStorage.setItem('seans-bg-color', 'white')")
    page.add_init_script("""window.portraitMotion = [];
        document.addEventListener('animationstart', event => {
            if (event.pseudoElement === '::view-transition-image-pair(contact-photo)') {
                window.portraitMotion.push(event.animationName);
            }
        });
    """)
    page.goto(url)
    top = page.locator('[data-layer=top]')
    expect(top.locator('.chat__peer .avatar')).to_have_css('width', '40px')
    expect(top.locator('.chat__name')).to_have_css('font-size', '14px')
    expect(top.locator('.chat__status')).to_have_css('font-size', '12px')
    top.locator('.chat__peer .avatar').tap()
    photo = top.locator('.ct__avatar')
    scroll = top.locator('.ct__scroll')
    compact = top.locator('.ct__compact')
    expect(photo).to_have_css('width', '390px')
    expect(compact).to_be_hidden()
    page.evaluate('document.fonts.ready')
    controls = top.locator('.ct__controls')
    expect(controls).to_have_css('height', '56px')
    expect(controls).to_have_css('backdrop-filter', 'none')
    for button in controls.get_by_role('button').all():
        expect(button).to_have_css('width', '48px')
        expect(button).to_have_css('border-width', '0px')
        expect(button).to_have_css('backdrop-filter', 'none')
        expect(button.locator('svg')).to_have_css('width', '24px')
    assert photo.evaluate("""el => {
        const name = el.closest('.ct__hero').querySelector('.ct__name');
        return name.getBoundingClientRect().top > el.getBoundingClientRect().bottom;
    }""")

    # Проверяем ширину после остановки, включая возврат к тому же месту с другой стороны порога.
    def scroll_to(y):
        scroll.evaluate("""async (el, y) => {
            el.scrollTop = y;
            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
            await Promise.all(el.querySelector('.ct__avatar').getAnimations().map(a => a.finished));
        }""", y)

    scroll_to(40)
    expect(photo).to_have_css('width', '390px')
    # Переход завершается сам, даже если прокрутка остановилась сразу за порогом.
    photo.evaluate("""el => el.addEventListener('transitionrun', event => {
        if (event.propertyName === 'width') el.dataset.animated = 'true';
    })""")
    scroll_to(56)
    expect(photo).to_have_attribute('data-animated', 'true')
    expect(photo).to_have_css('width', '96px')
    expect(photo).to_have_css('height', '96px')
    expect(photo).to_have_css('border-radius', '50%')
    scroll_to(40)
    expect(photo).to_have_css('width', '96px')
    scroll_to(16)
    expect(photo).to_have_css('width', '390px')
    scroll_to(56)
    toggle = top.locator('.ts-desc__toggle')
    toggle.tap()
    expect(toggle).to_have_attribute('aria-expanded', 'true')
    page.wait_for_function("() => !document.querySelector('.ct__personal .collapse').getAnimations().length")
    assert toggle.evaluate("""el => el.getBoundingClientRect().bottom
        <= el.closest('.screen').querySelector('.tabbar').getBoundingClientRect().top + 1""")
    toggle.tap()
    expect(toggle).to_have_attribute('aria-expanded', 'false')
    page.wait_for_function("() => !document.querySelector('.ct__personal .collapse').getAnimations().length")
    scroll.evaluate('el => el.scrollTop = el.scrollHeight')
    expect(compact).to_be_visible()
    expect(controls).to_have_css('backdrop-filter', 'none')
    expect(compact.locator('strong')).to_have_text(top.locator('.ct__name').text_content())
    tiles = top.locator('.ct__story')
    expect(tiles).to_have_count(3)
    assert tiles.evaluate_all("""els => els.every(el => Math.abs(el.clientWidth - el.clientHeight) <= 1)
        && els[0].getBoundingClientRect().left === 0
        && Math.abs(els[2].getBoundingClientRect().right - innerWidth) <= 1""")
    background = tiles.first.evaluate('el => getComputedStyle(el).backgroundImage')
    tiles.first.tap()
    expect(page.locator('.story-view')).to_have_css('background-image', background)
    expect(page.locator('.story-view__head .avatar')).to_have_css('width', '40px')
    page.locator('.story-view__close').tap()
    scroll.evaluate('el => el.scrollTop = 0')
    expect(compact).to_be_hidden()
    expect(photo).to_have_css('width', '390px')
    controls.get_by_role('button', name='Назад').tap()
    expect(top.locator('.chat__peer')).to_be_visible()
    page.wait_for_function("() => !document.documentElement.dataset.transition")
    if page.evaluate("!!document.startViewTransition"):
        assert page.evaluate('window.portraitMotion') == ['contact-round', 'contact-return']
    page.emulate_media(reduced_motion='reduce')
    page.evaluate('window.portraitMotion = []')
    top.locator('.chat__peer .avatar').tap()
    expect(photo).to_be_visible()
    scroll_to(56)
    assert photo.evaluate("el => getComputedStyle(el).transitionDuration.split(', ').every(d => d === '0s')")
    assert page.evaluate('window.portraitMotion') == []
    page.goto('about:blank')
    page.goto(url.replace('/chat/maxim', '/chat/alisa/contact'))
    for label in ('Истории', 'Медиа', 'Файлы', 'Ссылки'):
        top.get_by_role('tab', name=label, exact=True).tap()
        panel = top.get_by_role('region', name=label, exact=True)
        expect(panel.locator('.empty-state .chat-empty__art')).to_be_visible()
        expect(panel.locator('.empty-state__icon')).to_have_count(0)
    page.close()


def check_profile_actions(browser, base):
    for theme in ['light', 'night']:
        page = browser.new_page(viewport={'width': 320, 'height': 720}, is_mobile=True,
                                has_touch=True, reduced_motion='reduce')
        page.add_init_script(f"localStorage.setItem('seans-theme', '{theme}')")
        page.goto(base + 'profile/')
        top = page.locator('.screen[data-layer=top]')
        expect(top.get_by_role('button', name='Добавить поле «Телефон»')).to_be_visible()
        top.get_by_role('button', name='Добавить обложку').tap()
        sheet = page.get_by_role('dialog', name='Обложка')
        expect(sheet.get_by_role('button', name='Загрузить фото')).to_be_visible()
        sheet.get_by_role('button', name='Закрыть', exact=True).tap()
        expect(sheet).to_be_hidden()

        page.goto(base + 'chat/maxim/contact')
        scroll = top.locator('.ct__scroll')
        photo = top.locator('.ct__avatar')
        compact = top.locator('.ct__compact')
        expect(photo).to_have_css('width', '320px')
        expect(top.locator('.ct__controls')).to_have_css('height', '56px')
        sound = top.get_by_role('button', name='Звук', exact=True)
        sound.tap()
        expect(sound).to_have_attribute('aria-pressed', 'false')
        expect(sound).to_have_text('Без звука')
        assert scroll.evaluate('el => el.scrollWidth === el.clientWidth')
        sound.tap()
        expect(sound).to_have_attribute('aria-pressed', 'true')

        scroll.evaluate('el => el.scrollTop = 64')
        expect(photo).to_have_css('width', '96px')
        scroll.evaluate('el => el.scrollTop = el.scrollHeight')
        expect(compact).to_be_visible()
        expect(compact.locator('strong')).to_have_text(top.locator('.ct__name').text_content())
        scroll.evaluate('el => el.scrollTop = 0')
        expect(compact).to_be_hidden()
        expect(photo).to_have_css('width', '320px')
        photo.tap()
        expect(top.locator('.person .profile__name')).to_be_visible()
        page.close()


def check_client_activity(browser, base):
    page = browser.new_page(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True,
                            reduced_motion='reduce')
    page.add_init_script("localStorage.setItem('seans-bg-color', 'white')")
    top = page.locator('.screen[data-layer=top]')
    page.goto(base + 'chat/maxim')
    expect(top.locator('.chat__messages')).to_be_visible()
    for label, region in [('Задания', 'Статусы заданий'), ('История', 'Фильтр событий'),
                          ('Опросники', 'Статусы опросников')]:
        top.get_by_role('button', name='Меню чата', exact=True).tap()
        top.get_by_role('menu').get_by_text(label, exact=True).tap()
        expect(top.get_by_role('group', name=region)).to_be_visible()
    top.get_by_role('group', name='Статусы опросников').get_by_text('Завершены', exact=True).tap()
    card = top.locator('.chat-activity-card[data-kind=test]').filter(has_text='21.09.2026').first
    expect(card.locator('.chat-activity-card__scales')).to_be_visible()
    card.locator('.test-card').tap()
    page.wait_for_url('**/#/chat/maxim/result/maxim-smol')
    expect(top.locator('.result-document .test-feed__page').first).to_be_visible()
    page.close()


def check_chat_themes(browser, url):
    # Проверяем реальную заливку и текст, в том числе время на исходящих сообщениях.
    for theme in ('light', 'night'):
        page = browser.new_page(viewport={'width': 320, 'height': 670}, reduced_motion='reduce')
        page.add_init_script(f"localStorage.setItem('seans-theme', '{theme}')")
        page.add_init_script("localStorage.setItem('seans-settings-chats', JSON.stringify({size: 22}))")
        page.goto(url)
        feed = page.locator('.chat__messages')
        expect(feed.locator('.bubble').last).to_have_css('font-size', '22px')
        assert feed.evaluate('el => el.scrollWidth <= el.clientWidth')
        for side in ('in', 'out'):
            message = feed.locator('.bubble--' + side).last
            expect(message).to_be_visible()
            assert message.evaluate("""bubble => {
                const ctx = document.createElement('canvas').getContext('2d', {willReadFrequently: true});
                const luminance = color => {
                    ctx.fillStyle = color;
                    ctx.fillRect(0, 0, 1, 1);
                    const rgb = Array.from(ctx.getImageData(0, 0, 1, 1).data).slice(0, 3).map(n => n / 255);
                    const [r,g,b] = rgb.map(c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4);
                    return .2126 * r + .7152 * g + .0722 * b;
                };
                const bg = luminance(getComputedStyle(bubble).backgroundColor);
                const time = bubble.querySelector('.bubble__meta:not(.bubble__meta--ghost)');
                return [bubble, time].every(el => {
                    const fg = luminance(getComputedStyle(el).color);
                    return (Math.max(fg, bg) + .05) / (Math.min(fg, bg) + .05) >= 4.5;
                });
            }"""), (theme, side)
        page.close()


def check_midnight(browser, base):
    page = browser.new_page(viewport={'width': 390, 'height': 844}, timezone_id='UTC',
                            is_mobile=True, has_touch=True, reduced_motion='reduce')
    page.clock.set_fixed_time(datetime.fromisoformat('2026-12-31T23:59:00+00:00'))
    page.goto(base + 'chat/vera')
    for text in ['До полуночи', 'После полуночи']:
        page.get_by_role('textbox', name='Сообщение').fill(text)
        page.locator('.composer__round--send').tap()
        expect(page.locator('.chat__messages [data-mid]').last).to_contain_text(text)
        if text == 'До полуночи':
            page.clock.set_fixed_time(datetime.fromisoformat('2027-01-01T00:01:00+00:00'))
    days = page.locator('.chat__messages .chat__day')
    expect(days).to_have_text(['Вчера', 'Сегодня'])
    page.reload()
    expect(days).to_have_text(['Вчера', 'Сегодня'])
    page.close()


if __name__ == '__main__':
    dist = sys.argv[1] if len(sys.argv) > 1 else str(Path(__file__).resolve().parents[1] / 'dist')
    with serve_dist(dist) as server, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=which('chromium'))
        page = browser.new_page(viewport={'width': 1024, 'height': 1366}, reduced_motion='reduce')
        page.add_init_script(HISTORY)
        page.set_default_timeout(10000)
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(f'http://127.0.0.1:{server.server_port}/#/chat/maxim')
        check_chat_themes(browser, page.url)
        check_history(page)
        check_tall_history(browser, page.url)
        check_messages(page)
        check_emoji(page)
        check_contact(browser, f'http://127.0.0.1:{server.server_port}/#/chat/maxim')
        check_profile_actions(browser, f'http://127.0.0.1:{server.server_port}/#/')
        check_client_activity(browser, f'http://127.0.0.1:{server.server_port}/#/')
        check_midnight(browser, f'http://127.0.0.1:{server.server_port}/#/')
        assert not errors, errors
        browser.close()
        print('Подгрузка истории, навигация с клавиатуры и карточка собеседника проверены')
