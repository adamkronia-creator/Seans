"""После npm run build запустить python scripts/test-message-input.py с Playwright и Chromium."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import which
from threading import Thread

from playwright.sync_api import expect, sync_playwright


class StaticFiles(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


# Два способа показа клавиатуры на телефоне. Высоты задаются в CSS-пикселях.
KEYBOARD = """
localStorage.setItem('seans-bg-color', 'white');
window.dictations = 0;
window.SpeechRecognition = class { start() { window.dictations++; } };
const vk = Object.assign(new EventTarget(), { overlaysContent: false, boundingRect: new DOMRect() });
Object.defineProperty(navigator, 'virtualKeyboard', {value: vk});
window.keyboard = (height, pan = 0, native = true) => {
  vk.boundingRect = native ? new DOMRect(0, innerHeight - height, innerWidth, height) : new DOMRect();
  if (native) vk.dispatchEvent(new Event('geometrychange'));
  else {
    Object.defineProperties(visualViewport, {
      height: {value: innerHeight - height, configurable: true},
      offsetTop: {value: pan, configurable: true},
    });
    visualViewport.dispatchEvent(new Event('resize'));
    visualViewport.dispatchEvent(new Event('scroll'));
  }
};
"""


def check_motion(page, native):
    # Фиксированный шаг времени позволяет выявить скачок даже при медленном рендеринге CI.
    frames = page.evaluate("""native => {
      const wrap = document.querySelector('.composer-wrap--dock');
      const panel = wrap.querySelector('.composer');
      const header = document.querySelector('.chat__header');
      const bottom = () => panel.getBoundingClientRect().bottom - visualViewport.offsetTop;
      function trace(size, correction) {
        const points = [bottom()];
        keyboard(size, size / 2, native);
        const animation = wrap.getAnimations()[0];
        if (!animation) throw new Error('Нет анимации клавиатуры');
        const duration = animation.effect.getComputedTiming().duration;
        for (let step = 0; step <= 20; step++) {
          animation.currentTime = duration * step / 20;
          if (step === 2) keyboard(correction, correction, native);
          if (Math.abs(header.getBoundingClientRect().top - visualViewport.offsetTop) > 1)
            throw new Error('Шапка съехала');
          points.push(Math.round(bottom()));
        }
        animation.finish();
        return points;
      }
      return [trace(342, 344), trace(3, 0)];
    }""", native)
    for points, end in zip(frames, [406, 750]):
        assert points[-1] == end, points
        changes = [b - a for a, b in zip(points, points[1:])]
        assert max(abs(delta) for delta in changes) < 60, points
        assert all(delta * (end - points[0]) >= 0 for delta in changes), points


def check_input(page):
    field = page.get_by_role('textbox', name='Сообщение')
    field.tap()
    assert page.evaluate('navigator.virtualKeyboard.overlaysContent')
    check_motion(page, True)
    check_motion(page, False)
    # Отмена посередине подъёма должна продолжить движение с текущей позиции.
    jump = page.evaluate("""() => {
      const wrap = document.querySelector('.composer-wrap--dock');
      const y = () => wrap.querySelector('.composer').getBoundingClientRect().bottom;
      keyboard(344);
      wrap.getAnimations()[0].currentTime = 110;
      const before = y();
      keyboard(0);
      return Math.abs(y() - before);
    }""")
    assert jump < 1, jump
    page.wait_for_timeout(350)
    field.fill('Проверка повтора')
    page.evaluate("""async () => {
      const tap = el => el.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
      tap(document.querySelector('.composer__round--send'));
      await Promise.resolve();
      tap(document.querySelector('.composer__mic'));
    }""")
    expect(field).to_be_empty()
    expect(field).to_be_focused()
    assert page.evaluate('dictations') == 0
    page.evaluate('keyboard(344)')
    field.fill('Длинный текст сообщения ' * 18)
    field.press('Control+End')
    page.wait_for_timeout(450)
    bounds = page.evaluate("""() => {
      const rect = name => document.querySelector(name).getBoundingClientRect();
      const f = rect('.composer__input'), a = rect('.composer__attach');
      const e = rect('.composer__emoji'), s = rect('.composer__round--send');
      const feed = document.querySelector('.chat__messages');
      return [rect('.chat__header').bottom <= f.top, f.bottom <= a.top,
              a.right <= e.left, e.right <= s.left, s.bottom <= 406,
              feed.scrollHeight - feed.clientHeight - feed.scrollTop <= 1];
    }""")
    assert all(bounds), bounds
    page.get_by_role('button', name='Эмодзи', exact=True).tap()
    page.evaluate('keyboard(0)')
    assert not page.evaluate('navigator.virtualKeyboard.overlaysContent')
    page.locator('.emoji-panel__item').first.tap()
    page.get_by_role('button', name='Отправить', exact=True).tap()
    expect(field).to_be_empty()
    expect(page.locator('.emoji-panel')).to_have_count(1)
    expect(field).not_to_be_focused()
    page.get_by_role('button', name='Прикрепить', exact=True).tap()
    expect(page.locator('.attach-sheet')).to_be_visible()
    expect(page.locator('.emoji-panel')).to_have_count(0)
    page.go_back()
    expect(page.locator('.attach-sheet')).to_have_count(0)
    page.emulate_media(reduced_motion='reduce')
    field.tap()
    page.evaluate('keyboard(344)')
    expect(page.locator('.composer-wrap--dock')).to_have_count(1)
    assert page.evaluate("""() => {
      const wrap = document.querySelector('.composer-wrap--dock');
      return !wrap.getAnimations().length && wrap.querySelector('.composer').getBoundingClientRect().bottom === 406;
    }""")

    # Читателя старых сообщений не должно перебрасывать к последней реплике.
    feed = page.locator('.chat__messages')
    feed.evaluate('el => el.scrollTop -= 800')
    expect(page.locator('.chat__down[data-shown]').first).to_be_visible()
    position = feed.evaluate('el => el.scrollTop')
    for height in (0, 344, 0):
        page.evaluate('height => keyboard(height)', height)
        assert abs(feed.evaluate('el => el.scrollTop') - position) < 2


if __name__ == '__main__':
    handler = partial(StaticFiles, directory=str(Path(__file__).resolve().parents[1] / 'dist'))
    with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(executable_path=which('chromium'))
        page = browser.new_page(viewport={'width': 360, 'height': 750}, has_touch=True, is_mobile=True)
        page.set_default_timeout(7000)
        page.add_init_script(KEYBOARD)
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(f'http://127.0.0.1:{server.server_port}/#/chat/maxim')
        check_input(page)
        assert not errors, errors
        browser.close()
        server.shutdown()
        print('Ввод, клавиатура, эмодзи и вложения проверены')
