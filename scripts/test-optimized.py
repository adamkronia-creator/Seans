"""Проверки production-сборки. Нужны Playwright и Chromium."""
import re
from base64 import b64decode
from pathlib import Path
from shutil import which
from gzip import compress
from urllib.parse import unquote, urlsplit

from playwright.sync_api import expect, sync_playwright
from browser_server import serve_dist

ROOT = Path(__file__).resolve().parents[1] / 'dist'


def check_profile(browser, url):
    page = browser.new_page(viewport={'width': 390, 'height': 820}, reduced_motion='reduce')
    page.set_default_timeout(12000)
    page.goto(url + '#/profile')
    for kind, expected in [('png', 'webp'), ('jpeg', 'webp'), ('png', 'png')]:
        if expected == 'png':
            # Поведение Canvas в браузере без кодировщика WebP.
            page.evaluate('() => { const canvas = HTMLCanvasElement.prototype; const encode = canvas.toBlob; '
                          'canvas.toBlob = function(cb, type, q) { encode.call(this, cb, type === "image/webp" ? "image/png" : type, q); }; }')
        page.get_by_role('button', name='Изменить фото профиля').click()
        data = page.evaluate("""type => {
          const canvas = document.createElement('canvas');
          canvas.width = canvas.height = 600;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ac3512';
          ctx.fillRect(150, 150, 300, 300);
          return canvas.toDataURL('image/' + type).split(',')[1];
        }""", kind)
        page.locator('input[accept="image/*"]:not([multiple])').last.set_input_files({
            'name': 'portrait.' + kind, 'mimeType': 'image/' + kind, 'buffer': b64decode(data)})
        page.get_by_role('button', name='Готово', exact=True).last.click()
        expect(page.get_by_text('Фото профиля обновлено', exact=True)).to_be_visible(timeout=12000)
        page.reload()
        avatar = page.locator(':is(.profile__avatar-hit, .profile-portrait__avatar) img').first
        expect(avatar).to_have_attribute('src', re.compile('^blob:'))
        mime, alpha = avatar.evaluate("""async img => {
          await img.decode();
          const canvas = document.createElement('canvas');
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0);
          return [(await fetch(img.src)).headers.get('Content-Type'), ctx.getImageData(1,1,1,1).data[3]];
        }""")
        assert mime == 'image/' + expected and alpha == (0 if kind == 'png' else 255), (kind, mime, alpha)
        print(kind, mime, alpha, flush=True)
    page.close()


def weight(paths):
    size = 0
    for name in set(paths):
        file = ROOT / name
        data = file.read_bytes()
        size += len(compress(data, 6)) if file.suffix in ('.js', '.css', '.svg', '.wasm', '.html') else len(data)
    return size


def check_cache(browser, url):
    page = browser.new_page(viewport={'width': 390, 'height': 750}, device_scale_factor=2)
    page.set_default_timeout(15000)
    page.add_init_script('''{
        window.shift = 0;
        new PerformanceObserver(list => {
          for (const e of list.getEntries()) if (!e.hadRecentInput) window.shift += e.value;
        }).observe({type:'layout-shift', buffered:true});
    }''')
    page.goto(url)
    page.wait_for_function('!!navigator.serviceWorker.controller')
    page.wait_for_load_state('networkidle')
    def paths():
        return {unquote(urlsplit(s).path).lstrip('/') for s in page.evaluate(
            "performance.getEntriesByType('resource').map(e => e.name)") if s.startswith(url)}
    home = paths()
    size = weight(home | {'index.html'})
    shift = page.evaluate('window.shift')
    print('Старт, байт', size, 'Сдвиг элементов', shift, flush=True)
    assert shift < 0.1, shift
    assert size < 700000 and not any(p.endswith(('.lottie', '.wasm')) for p in home)
    page.goto(url + '#/chat/favorites')
    page.locator('.composer__emoji').first.click()
    panel = page.locator('.emoji-panel:visible').first
    tab = panel.get_by_role('tab', name='Clovlets', exact=True)
    expect(tab).to_be_visible()
    assert not any('search.worker' in path for path in paths())
    tab.click()
    expect(panel.locator('[data-group="clovlets"] img').first).to_be_visible()
    page.wait_for_load_state('networkidle')
    page.wait_for_timeout(450)
    pictures = [p for p in paths() if 'clovlets/' in p]
    print('Clovlets, байт', weight(pictures), flush=True)
    assert pictures and weight(pictures) < 150000 and all('media/' in path for path in pictures)
    panel.get_by_role('searchbox').fill('катастрофизация')
    expect(panel.get_by_role('button', name='КПТ · Катастрофизация')).to_be_visible()
    page.wait_for_function("document.querySelector('.emoji-panel__results canvas[data-ready]') !== null")
    keys = page.evaluate("""async () => (await Promise.all((await caches.keys()).map(async n =>
      (await (await caches.open(n)).keys()).map(r=>r.url)))).flat()""")
    assert keys and all('revision=' in key and key.startswith(url) for key in keys)
    page.context.set_offline(True)
    page.reload()
    page.locator('.composer__emoji').first.click()
    panel.get_by_role('searchbox').fill('катастрофизация')
    page.wait_for_function("document.querySelector('.emoji-panel__results canvas[data-ready]') !== null")
    page.context.set_offline(False)
    page.close()
    print('Проверены поиск и повторный запуск без сети', flush=True)


def check_storage(browser, url):
    context = browser.new_context(viewport={'width': 390, 'height': 820}, reduced_motion='reduce')
    page = context.new_page()
    page.set_default_timeout(15000)
    page.goto(url + '#/chat/vera')
    field = page.get_by_role('textbox', name='Сообщение', exact=True).first
    draft = 'тест сохранения ' * 2200 + 'конец'
    field.fill(draft)
    page.wait_for_function("sessionStorage.getItem('seans-dialog-v1:draft:vera')?.startsWith('@idb:')")
    page.reload()
    expect(field).to_have_text(draft)
    composer = page.locator('.composer').filter(has=page.get_by_role('textbox', name='Сообщение', exact=True)).first
    expect(composer.locator('.composer__measure')).to_have_text('')
    assert composer.evaluate("el => el.hasAttribute('data-expanded')")
    other = context.new_page()
    other.goto(page.url)
    expect(other.get_by_role('textbox', name='Сообщение', exact=True).first).to_have_text('')
    other.close()
    field.fill('Короткий')
    expect(composer.locator('.composer__measure')).to_have_text('Короткий')
    assert not composer.evaluate("el => el.hasAttribute('data-expanded')")
    field.fill('')
    data = b'attachment' * 480000
    page.locator('.composer input[type=file]').first.set_input_files(
        {'name': 'big.txt', 'mimeType': 'text/plain', 'buffer': data})
    page.get_by_role('button', name='Отправить', exact=True).last.click()
    page.wait_for_function("""Object.keys(sessionStorage).some(k =>
        k.startsWith('seans-dialog-v1:media:') && sessionStorage.getItem(k).startsWith('@idb:'))""")
    page.reload()
    with page.expect_download() as downloaded:
        page.get_by_role('button', name='Скачать big.txt').click()
    assert downloaded.value.path().read_bytes() == data
    context.close()
    print('Проверены черновик, изоляция вкладок и вложение 4,8 МБ', flush=True)


if __name__ == '__main__':
    with serve_dist() as server, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=which('chromium'))
        url = f'http://127.0.0.1:{server.server_port}/'
        check_profile(browser, url)
        check_cache(browser, url)
        check_storage(browser, url)
        browser.close()
