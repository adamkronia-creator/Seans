"""Экспорт параметров интерфейса из собранного приложения для плагина Figma."""
import argparse
import json
from pathlib import Path
from shutil import which

from playwright.sync_api import sync_playwright
from browser_server import serve_dist

OUTPUT = Path(__file__).resolve().parents[1] / 'design/figma/tokens.json'
COLORS = """bg-canvas bg-raised bg-subtle bg-field text-primary text-secondary text-icon text-link
action-primary action-primary-text picked-ink picked-fill accent-gradient-from accent-gradient-to
border-focus color-bg-fill-strong""".split()
SIZES = """radius-xs radius-sm radius-md bubble-radius radius-lg radius-sheet radius-pill
size-control-sm size-control size-touch size-bar size-avatar-sm size-avatar-md size-avatar-lg
size-icon-lg page-gutter block-gap controls-gap avatar-text-gap""".split() + [f'space-{i}' for i in range(1, 17) if i not in (11, 13, 15)]
TYPES = 'display title headline list-title body button label help meta'.split()


def read_theme(browser, url, theme):
    page = browser.new_page(viewport=dict(width=390, height=844), reduced_motion='reduce')
    page.add_init_script(f"localStorage.setItem('seans-theme', '{theme}')")
    page.goto(url)
    screen = page.locator('.screen[data-pm][data-layer=top]')
    screen.locator('.messages .chip').first.wait_for()
    data = screen.evaluate("""(screen, {colors, sizes, types}) => {
        const probe = document.createElement('span');
        probe.style.cssText = 'position: absolute; visibility: hidden';
        screen.append(probe);
        const style = getComputedStyle(probe);
        const canvas = document.createElement('canvas').getContext('2d');
        const read = key => {
            const value = style.getPropertyValue('--' + key).trim();
            if (!value) throw Error('Нет переменной --' + key);
            return value;
        };
        function color(key) {
            probe.style.color = read(key);
            canvas.clearRect(0, 0, 1, 1);
            canvas.fillStyle = style.color;
            canvas.fillRect(0, 0, 1, 1);
            const bytes = Array.from(canvas.getImageData(0, 0, 1, 1).data);
            if (bytes[3] === 255) bytes.pop();
            return bytes.map(x => x.toString(16).padStart(2, '0')).join('').toUpperCase();
        }
        function size(key) {
            probe.style.width = read(key);
            return parseFloat(style.width);
        }
        function font(key) {
            probe.style.font = read('type-' + key);
            const weight = {400:'Regular', 500:'Medium', 600:'Semi Bold', 700:'Bold'}[style.fontWeight];
            if (!weight) throw Error('Неизвестное начертание ' + key);
            return [parseFloat(style.fontSize), parseFloat(style.lineHeight), weight];
        }
        const map = (keys, fn) => Object.fromEntries(keys.map(k => [k, fn(k)]));
        return {colors:map(colors, color), sizes:map(sizes, size), ty:map(types, font)};
    }""", dict(colors=COLORS, sizes=SIZES, types=TYPES))
    page.close()
    return data


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true', help='Проверить без перезаписи')
    args = parser.parse_args()
    with serve_dist() as server, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=which('chromium'))
        url = f'http://127.0.0.1:{server.server_port}/#/'
        light, night = [read_theme(browser, url, theme) for theme in ('light', 'night')]
        browser.close()
    if any(light[k] != night[k] for k in ('ty', 'sizes')):
        raise SystemExit('Темы расходятся по размерам или шрифтам')
    # В макетах сетка непрерывная. В CSS пропущены три неиспользуемых шага.
    for i in (11, 13, 15):
        light['sizes'][f'space-{i}'] = i * light['sizes']['space-1']
    light['colors'] = {key: [light['colors'][key], night['colors'][key]] for key in COLORS}
    if args.check:
        previous = json.loads(OUTPUT.read_text(encoding='utf-8'))
        if light != previous:
            for group, values in light.items():
                for key, value in values.items():
                    old = previous.get(group, {}).get(key)
                    if old != value:
                        print(key, old, '→', value)
            raise SystemExit('Обновите стили Figma командой python scripts/export-design.py')
    else:
        OUTPUT.write_text(json.dumps(light, indent=2, allow_nan=False) + '\n', encoding='utf-8')
    print(f'Figma — {len(COLORS)} цветов в двух темах, {len(light["sizes"])} размеров, {len(TYPES)} стилей текста')


if __name__ == '__main__':
    main()
