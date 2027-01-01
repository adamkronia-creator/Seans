"""Проверка геометрии и фона после npm run build. Реальную загрузку проверяет test-wallpapers.py."""
from shutil import which

from playwright.sync_api import expect, sync_playwright

from browser_server import serve_dist


ROUTES = {
    '': '.chats-header__settings',
    'chat/maxim': '.chat__messages',
    'tests/': '.swipe-pager__page:not([inert]) .test-card__title',
    'tasks/': '.swipe-pager__page:not([inert]) .test-card__title',
    'tests/smol': '.test-feed__bar',
    'new/group': '.nc-directory',
    'profile/': '.profile-bar',
    'settings/chats': '#reading-size',
}

# Снимаем четыре состояния за один кадр. Содержимое ленты за это время не меняется.
COMPARE = """screen => {
    const html = document.documentElement;
    const elements = [...screen.querySelectorAll(
        'button, input, textarea, h1, h2, header, nav, [role=tab], .sheet, .sheet__body, .sheet__header, .nav-row, .bubble, .composer, .chat__header'
    )];
    const rect = el => {
        const {x, y, width, height} = el.getBoundingClientRect();
        const style = getComputedStyle(el);
        return [x, y, width, height, style.display, style.visibility, style.font, style.borderRadius].join('|');
    };
    const paint = el => ['','::before','::after'].map(pseudo => {
        const style = getComputedStyle(el, pseudo || null);
        return [style.color, style.backgroundColor, style.backgroundImage, style.borderColor, style.boxShadow].join('|');
    }).join('|');
    const errors = [];
    const baseline = elements.map(rect);
    const colors = new Set();
    const scenes = new Set();
    const original = html.getAttribute('style');
    const {ink, bg} = html.dataset;
    try {
        html.style.setProperty('--user-bg', 'linear-gradient(tomato, teal)');
        for (const mode of ['dark','light']) {
            html.dataset.ink = mode;
            html.dataset.bg = '1';
            const foreground = elements.map(paint);
            for (const background of ['1','custom']) {
                html.dataset.bg = background;
                const style = getComputedStyle(screen);
                colors.add(style.getPropertyValue('--text-primary'));
                scenes.add(style.getPropertyValue('--scene'));
                elements.forEach((el, i) => {
                    const box = rect(el);
                    if (box !== baseline[i]) errors.push([mode, background, el.className, baseline[i], box]);
                    if (paint(el) !== foreground[i]) errors.push(['wallpaper', mode, el.className]);
                });
            }
        }
    } finally {
        Object.assign(html.dataset, {ink, bg});
        if (original === null) html.removeAttribute('style');
        else html.setAttribute('style', original);
    }
    return {errors: errors.slice(0, 3), colors: colors.size, scenes: scenes.size, count: elements.length};
}"""


def compare(container, path, width):
    result = container.evaluate(COMPARE)
    assert not result['errors'] and result['count'] > 0, (path, width, result)
    assert result['colors'] == result['scenes'] == 2, (path, width, result)


def check(browser, base, width):
    page = browser.new_page(viewport=dict(width=width, height=800), reduced_motion='reduce', service_workers='block')
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    for path, ready in ROUTES.items():
        page.goto('about:blank')
        page.goto(base + path)
        page.add_style_tag(content='*, *::before, *::after { animation: none !important; transition: none !important; }')
        screen = page.locator('.screen[data-layer=top][data-pm]')
        expect(screen.locator(ready).first).to_be_visible(timeout=12000)
        page.evaluate('document.fonts.ready')
        compare(screen, path, width)
        if path == 'profile/':
            screen.get_by_role('button', name='Настройки профиля').click()
            page.get_by_role('menuitem', name='Тема и фон').click()
            overlay = page.locator('.sheet-overlay[data-pm]').filter(has=page.locator('#bg-blur'))
            expect(overlay.locator('#bg-blur')).to_be_visible()
            compare(overlay, 'Тема и фон', width)
    assert not errors, errors
    page.close()


if __name__ == '__main__':
    with serve_dist() as server, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=which('chromium'))
        for width in (320, 390):
            check(browser, f'http://127.0.0.1:{server.server_port}/#/', width)
        browser.close()
        print(f'OK — {len(ROUTES)} экранов и панель, две ширины, две темы и два фона')
