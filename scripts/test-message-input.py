"""После npm run build запустить python scripts/test-message-input.py с Playwright и Chromium."""
from shutil import which

from playwright.sync_api import expect, sync_playwright

from browser_server import serve_dist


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


def check_first_open(page):
    field = page.get_by_role('textbox', name='Сообщение')
    field.tap()
    # Chrome на Android может прислать вторую высоту до первого кадра
    # либо после начала подъёма. Обе реплики и поле должны ехать вместе.
    for heights in ([318, 344], [16, 318, 344]):
        frames = page.evaluate("""async heights => {
          const wrap = document.querySelector('.composer-wrap');
          const panel = wrap.querySelector('.composer');
          const feed = document.querySelector('.chat__messages');
          const [prev, last] = [...feed.querySelectorAll('[data-mid]')].slice(-2);
          const points = [];
          const sample = () => points.push([panel, last, prev].map(el => el.getBoundingClientRect().bottom));
          const observer = new ResizeObserver(sample);
          observer.observe(feed);
          sample();
          for (const height of heights) {
            keyboard(height);
            await new Promise(requestAnimationFrame);
          }
          await Promise.all(wrap.getAnimations().map(a => a.finished));
          // После последнего кадра ResizeObserver ещё выравнивает ленту.
          await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
          observer.disconnect();
          sample();
          return points;
        }""", heights)
        edge = [row[0] for row in frames]
        assert edge[0] == 750 and edge[-1] == 406, frames
        assert any(430 < y < 710 for y in edge), frames
        assert all(a >= b for a, b in zip(edge, edge[1:])), frames
        for i in (1, 2):
            # scrollTop округляется до пикселя, высота панели дробная.
            gap = frames[0][0] - frames[0][i]
            assert all(abs(row[0] - row[i] - gap) <= 1 for row in frames), frames
        page.evaluate('keyboard(0)')
        controls(page)
        field.evaluate('el => el.blur()')
        field.tap()


def check_motion(page, native):
    # Измеряем границу на экране, включая уточнение высоты и смену
    # направления посередине жеста. Панель не должна догонять клавиатуру.
    # Шаг жеста — два кадра при 60 Гц. На загруженном компьютере между
    # кадрами может пройти больше 120 мс, и браузер имитирует уже два жеста.
    # Задаём время только при отправке события. Отрисовка идёт в реальном времени.
    frames = page.evaluate("""async native => {
      const panel = document.querySelector('.composer');
      const header = document.querySelector('.chat__header');
      const feed = document.querySelector('.chat__messages');
      const last = [...feed.querySelectorAll('[data-mid]')].at(-1);
      const points = [];
      let time = performance.now();
      for (const height of [0, 94, 210, 342, 344, 160, 260, 3, 0, 344, 0]) {
        performance.now = () => time;
        try {
          keyboard(height, height / 2, native);
        } finally {
          delete performance.now;
        }
        time += 2000 / 60;
        await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
        const edge = panel.getBoundingClientRect();
        points.push([
          edge.bottom - visualViewport.offsetTop - (innerHeight - height),
          header.getBoundingClientRect().top - visualViewport.offsetTop,
          feed.scrollHeight - feed.clientHeight - feed.scrollTop,
          edge.top - last.getBoundingClientRect().bottom
        ]);
      }
      return points;
    }""", native)
    assert all(max(abs(v) for v in point[:3]) <= 1 for point in frames), frames
    assert min(point[3] for point in frames) > 0, frames
    assert max(point[3] for point in frames) - min(point[3] for point in frames) <= 1, frames


MEASURE_CONTROLS = """expanded => {
      const rect = name => document.querySelector(name).getBoundingClientRect();
      const p = rect('.composer'), f = rect('.composer__input'), a = rect('.composer__attach');
      const e = rect('.composer__emoji'), s = rect('.composer__round--send, .composer__mic');
      const icon = rect('.composer__emoji :is(svg, .composer__keyboard)');
      if (Math.abs(s.left - icon.right - 16) > .5) throw new Error('От значка эмодзи до кнопки должно быть 16 px');
      if (f.top < rect('.chat__header').bottom || e.right > s.left || a.right > e.left)
        throw new Error('Элементы панели перекрываются');
      const clip = document.querySelector('.composer__attach svg path');
      const ink = clip.getBoundingClientRect().left - parseFloat(getComputedStyle(clip).strokeWidth) * clip.getScreenCTM().a / 2;
      if (Math.abs(ink - p.left - 16) > .5 || p.right - s.right !== 16 || a.y !== e.y ||
          ![a,e].every(b => b.height === 48 && b.width === 48))
        throw new Error('Изменились отступы или размер кнопок');
      if (expanded) {
        if (f.left - p.left !== 16 || f.right !== s.right || f.bottom > a.top ||
            s.y + s.height / 2 !== a.y + a.height / 2 || s.width !== 40 || s.height !== 40)
          throw new Error('Текст должен занять всю ширину над кнопками');
      } else if (p.height !== 72 || a.right > f.left || f.right > e.left || a.y !== f.y ||
                 s.width !== 56 || s.height !== 56 || s.top !== p.top) {
        throw new Error('Размеры не совпадают с нижней панелью');
      }
      return [f.left, f.right, f.bottom, ...[a,e,s].flatMap(b => [b.x,b.y,b.width,b.height])];
    }"""


def controls(page, expanded=False):
    # Ждём только перемещения поля и кнопок. Значки могут ещё меняться,
    # когда клавиатура уже должна занять место панели эмодзи.
    page.wait_for_function("""() => !document.querySelector('.composer-wrap')
      .getAnimations({subtree: true}).some(a => a.playState === 'running' &&
        a.effect.target.matches('.composer-wrap, .composer, .composer__field, button'))""")
    return page.evaluate(MEASURE_CONTROLS, expanded)


def check_wrap(page):
    field = page.get_by_role('textbox', name='Сообщение')
    field.wait_for()
    initial = controls(page)
    # Под выступом синей кнопки лента доходит до самой белой подложки.
    assert page.evaluate("""() => {
      const panel = document.querySelector('.composer');
      const edge = panel.getBoundingClientRect().top + parseFloat(getComputedStyle(panel, '::before').top);
      return document.querySelector('.chat__messages').getBoundingClientRect().bottom >= edge;
    }""")
    # Текст не помещается между кнопками, но занимает одну широкую строку.
    field.fill('Проверка ширины строки')
    controls(page, True)
    # У круга 40 px четыре точки у края зоны 48 px всё ещё нажимаются.
    assert page.locator('.composer__round--send').evaluate("""button => {
      const r = button.getBoundingClientRect();
      return [[-23,0],[23,0],[0,-23],[0,23]].every(([dx,dy]) =>
        button.contains(document.elementFromPoint(r.x + r.width / 2 + dx, r.y + r.height / 2 + dy)));
    }""")
    assert field.evaluate('el => el.offsetHeight === 24')
    page.set_viewport_size({'width': 640, 'height': 750})
    controls(page)
    page.set_viewport_size({'width': 360, 'height': 750})
    controls(page, True)
    field.fill('я' * 500)
    controls(page, True)
    assert field.evaluate('el => el.clientHeight === 144 && el.scrollHeight > el.clientHeight')
    check_motion(page, True)
    field.fill('Да')
    assert controls(page) == initial
    field.press('Shift+Enter')
    controls(page, True)
    field.fill('')
    assert controls(page) == initial


def check_keyboard_return(page):
    field = page.get_by_role('textbox', name='Сообщение')
    toggle = page.locator('.composer__emoji')
    emojis = page.locator('.emoji-panel')
    field.fill('Длинный черновик ' * 35)
    field.press('Control+End')
    controls(page, True)
    toggle.tap()
    controls(page, True)
    # При возврате с эмодзи Chrome может показать полоску подсказок,
    # завысить высоту, обнулить её и лишь затем дать конечный размер.
    page.evaluate("""() => {
      const panel = document.querySelector('.composer');
      const feed = document.querySelector('.chat__messages');
      const last = [...feed.querySelectorAll('[data-mid]')].at(-1);
      const points = [];
      const sample = () => {
        const {top, bottom} = panel.getBoundingClientRect();
        points.push([top, bottom, top - last.getBoundingClientRect().bottom]);
      };
      const observer = new ResizeObserver(sample);
      observer.observe(feed);
      sample();
      window.finishTracking = () => { observer.disconnect(); sample(); return points; };
    }""")
    # Отсчитываем события от одного касания. Если добавлять интервалы после
    # каждого чтения offsetHeight, время раскладки попадает в длительность жеста.
    sizes = page.evaluate("""() => {
      document.querySelector('.composer__emoji').click();
      const steps = [[0, 16], [170, 410], [345, 0], [385, 368]];
      return Promise.all(steps.map(([time, height]) =>
        new Promise(resolve => setTimeout(() => {
          keyboard(height);
          const picker = document.querySelector('.composer-picker[inert] .emoji-panel');
          resolve(picker?.offsetHeight);
        }, time))
      ));
    }""")
    assert sizes == [315, 410, 410, 410], sizes
    expect(field).to_be_focused()
    expect(emojis).to_have_count(0)
    controls(page, True)
    points = page.evaluate('finishTracking()')
    # При 410 px надо сразу освободить всё место под клавиши. Промежуточный
    # ноль не сдвигает границу. После стабилизации допускаем одну плавную
    # поправку до 368 px с одновременным возвратом пятой строки.
    assert points[0][1] == 435 and points[-1][1] == 382, points
    peak = next(i for i, point in enumerate(points) if point[1] == 340)
    assert any(340 < point[1] < 382 for point in points), points
    for before, after in zip(points[:peak], points[1:]):
        assert all(after[i] <= before[i] + 1 for i in (0, 1)), points
    for before, after in zip(points[peak:], points[peak + 1:]):
        assert all(after[i] >= before[i] - 1 for i in (0, 1)), points
    assert all(abs(gap - 16) <= 1 for _, _, gap in points), points
    expect(field).to_be_focused()

    # При повторном вызове сохраняем размер даже при медленном запуске клавиатуры.
    toggle.tap()
    page.evaluate('keyboard(0)')
    previous = controls(page, True)
    # Сдвиг видимой области может прийти раньше изменения её высоты.
    edges = page.evaluate("""async () => {
      document.querySelector('.composer__emoji').click();
      await new Promise(done => setTimeout(done, 580));
      if (!document.querySelector('.composer-picker[inert] .emoji-panel')?.offsetHeight) return [];
      const panel = document.querySelector('.composer');
      const edges = [];
      for (const [height, pan] of [[392, 110], [0, 100], [368, 120], [368, 0]]) {
        keyboard(height, pan, false);
        await new Promise(requestAnimationFrame);
        edges.push(panel.getBoundingClientRect().bottom - visualViewport.offsetTop);
      }
      return edges;
    }""")
    # Краткий пик 392 не должен сдвигать уже известную границу 750 − 368.
    assert edges == [382] * 4, edges
    expect(emojis).to_have_count(0)
    assert controls(page, True) == previous
    page.evaluate('keyboard(0, 0, false)')
    field.fill('')
    controls(page)


def check_repeated_switch(page, expanded=False):
    field = page.get_by_role('textbox', name='Сообщение')
    toggle = page.locator('.composer__emoji')
    emojis = page.locator('.emoji-panel')
    initial = controls(page, expanded)
    # Отслеживаем и промежуточные кадры. Если лента оторвалась от низа,
    # поле может вернуться на место, а последнее сообщение останется за ним.
    page.evaluate("""() => {
      const feed = document.querySelector('.chat__messages');
      const nodes = ['.chat__header', '.composer', '.composer__input', '.composer__emoji']
        .map(s => document.querySelector(s));
      nodes.push([...feed.querySelectorAll('[data-mid]')].at(-1));
      const input = document.querySelector('.composer__input');
      const positions = () => [input.getBoundingClientRect().top, ...nodes.map(n => n.getBoundingClientRect().bottom)]
        .map(y => y - visualViewport.offsetTop);
      const start = positions(), jumps = [];
      let frame;
      function record() {
        const now = positions();
        if (now.some((y, i) => Math.abs(y - start[i]) > 1)) jumps.push(now);
        frame = requestAnimationFrame(record);
      }
      record();
      window.endCycles = () => { cancelAnimationFrame(frame); return jumps; };
    }""")
    for mode in ('normal', 'pan', 'peak', 'late', 'field', 'dip', 'slow-dip', 'zero', 'normal'):
        toggle.tap()
        page.evaluate('keyboard(0)')
        expect(emojis).to_be_visible()
        assert page.evaluate('navigator.virtualKeyboard.overlaysContent')
        if mode == 'pan':
            page.evaluate("""async () => {
              for (const [h, pan] of [[344, 120], [225, 90], [0, 70], [0, 35], [0, 0]]) {
                keyboard(h, pan, false);
                await new Promise(requestAnimationFrame);
              }
            }""")
        (field if mode == 'field' else toggle).tap()
        if mode == 'peak':
            # Пик приходит уже после нескольких кадров подъёма. Сразу
            # возвращаемся на эмодзи, пока переход ещё не завершён.
            page.evaluate("""async () => {
              for (const h of [208, 247, 315, 344, 410]) {
                keyboard(h);
                await new Promise(done => setTimeout(done, 35));
              }
              keyboard(344);
              document.querySelector('.composer__emoji').click();
              await Promise.resolve();
              keyboard(0);
            }""")
            expect(emojis).to_be_visible()
            toggle.tap()
        if mode in ('dip', 'slow-dip', 'zero'):
            # Одиночный промежуточный размер и запоздалый ноль после
            # возврата. Проверяем каждый кадр, включая длинный черновик.
            page.evaluate("""async ([delay, height, hold]) => {
              const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
              keyboard(344);
              await wait(delay);
              keyboard(height);
              await wait(hold);
              keyboard(344);
              await wait(150);
            }""", [850, 0, 70] if mode == 'zero' else [330, 90, 150 if mode == 'slow-dip' else 70])
        else:
            page.evaluate('keyboard(344)')
        expect(field).to_be_focused()
        expect(emojis).to_have_count(0)
        if mode == 'late':
            page.evaluate("""async () => {
              for (const h of [0, 344, 410, 344]) {
                keyboard(h);
                await new Promise(done => setTimeout(done, 50));
              }
            }""")
        assert controls(page, expanded) == initial
    jumps = page.evaluate('endCycles()')
    assert not jumps, jumps[:5]

    # Дождаться полного закрытия панели до первого события от клавиатуры.
    # После позднего подъёма одиночная полоса подсказок не сдвигает редактор.
    toggle.tap()
    page.evaluate('keyboard(0)')
    expect(emojis).to_be_visible()
    toggle.tap()
    expect(emojis).to_have_count(0)
    page.evaluate('keyboard(344)')
    assert controls(page, expanded) == initial
    edges = page.evaluate('''async () => {
        const panel = document.querySelector('.composer');
        const edges = [];
        let frame;
        function sample() {
            edges.push(panel.getBoundingClientRect().bottom);
            frame = requestAnimationFrame(sample);
        }
        sample();
        keyboard(90);
        await new Promise(resolve => setTimeout(resolve, 150));
        keyboard(344);
        await new Promise(resolve => setTimeout(resolve, 300));
        cancelAnimationFrame(frame);
        return edges;
    }''')
    assert len(edges) > 1 and max(edges) - min(edges) <= 1, edges


def check_growing_draft(page):
    field = page.get_by_role('textbox', name='Сообщение')
    toggle = page.locator('.composer__emoji')
    field.tap()
    page.evaluate('keyboard(344)')
    check_repeated_switch(page)
    # При переходе от одной строки к полю над кнопками и при дальнейшем
    # росте контейнер не должен обрезать строку с курсором.
    page.keyboard.insert_text('Привет')
    controls(page)
    for fragment in ('! Как дела сегодня?', ' Длинная строка для проверки переноса.', 'слово ' * 70):
        page.keyboard.insert_text(fragment)
        assert field.evaluate("""el => {
          const box = el.parentElement.getBoundingClientRect();
          const input = el.getBoundingClientRect();
          return box.height >= 24 && input.top >= box.top - 1 && input.bottom <= box.bottom + 1;
        }""")
        controls(page, True)
    field.press('Control+End')
    field.press('Enter')
    check_repeated_switch(page, True)
    field.press('Control+End')
    toggle.tap()
    page.evaluate('keyboard(0)')
    toggle.tap()
    page.evaluate('keyboard(445)')
    expect(page.locator('.emoji-panel')).to_have_count(0)
    controls(page, True)
    # После Enter на последней пустой строке ещё нет текста.
    assert field.evaluate("""el => {
      const line = el.lastElementChild.getBoundingClientRect();
      return line.bottom <= el.getBoundingClientRect().bottom + 3;
    }""")
    page.keyboard.insert_text('Конец')
    expect(field).to_contain_text('Конец')
    # Прокрутили сам черновик с открытыми эмодзи. У клавиатуры та же
    # высота, но при возврате к набору снова должен быть виден курсор.
    toggle.tap()
    page.evaluate('keyboard(0)')
    field.evaluate('el => el.scrollTop = 0')
    toggle.tap()
    page.evaluate('keyboard(445)')
    expect(page.locator('.emoji-panel')).to_have_count(0)
    assert field.evaluate("""el => {
      const caret = getSelection().getRangeAt(0).getBoundingClientRect();
      const box = el.getBoundingClientRect();
      return caret.height > 0 && caret.top >= box.top - 1 && caret.bottom <= box.bottom + 1;
    }""")
    # Настоящее закрытие сразу после возврата тоже должно сработать.
    page.evaluate('keyboard(0)')
    expect(page.locator('.composer-wrap[data-keyboard]')).to_have_count(0)
    controls(page, True)
    assert page.locator('.composer').evaluate('el => el.getBoundingClientRect().bottom') == 750
    page.evaluate('keyboard(445)')
    controls(page, True)
    # Увеличение окна при скрытии панели Chrome не меняет высоту клавиатуры.
    page.set_viewport_size({'width': 360, 'height': 798})
    page.evaluate('keyboard(445)')
    resized = controls(page, True)
    toggle.tap()
    page.evaluate('keyboard(0)')
    assert controls(page, True) == resized
    page.keyboard.press('Escape')
    expect(page.locator('.emoji-panel')).to_have_count(0)
    assert not page.evaluate('navigator.virtualKeyboard.overlaysContent')
    field.fill('')
    page.set_viewport_size({'width': 360, 'height': 750})
    page.reload()


def check_smaller_browser_window(page, update_keyboard):
    # Адресная строка Chrome отнимает 50 px, клавиатура остаётся прежней.
    field = page.get_by_role('textbox', name='Сообщение')
    field.tap()
    page.evaluate('keyboard(344)')
    controls(page)
    page.set_viewport_size({'width': 360, 'height': 700})
    # Иногда до открытия панели Chrome ещё показывает старый прямоугольник.
    if update_keyboard:
        page.evaluate('keyboard(344)')
    # set_viewport_size может завершиться до события resize.
    page.evaluate('new Promise(done => requestAnimationFrame(done))')
    resized = controls(page)
    assert page.locator('.composer').evaluate('el => el.getBoundingClientRect().bottom') == (356 if update_keyboard else 406)
    page.locator('.composer__emoji').tap()
    page.evaluate('keyboard(0)')
    assert controls(page) == resized
    page.get_by_role('tab', name='Флаги').tap()
    # При прокрутке список заменяет строки за краем экрана.
    # Прокручиваем весь раздел, затем выбираем последний флаг.
    flags = page.locator('[data-group="flags"]')
    flags.evaluate("el => el.scrollIntoView({block:'end'})")
    last = flags.locator('.emoji-panel__item').last
    expect(last).to_have_text('🏴󠁧󠁢󠁷󠁬󠁳󠁿')
    expect(last).to_be_in_viewport(ratio=1)
    emoji = last.inner_text()
    last.tap()
    expect(field).to_have_text(emoji)
    page.keyboard.press('Escape')
    expect(page.locator('.emoji-panel')).to_have_count(0)
    expect(page.locator('.composer-wrap[data-keyboard]')).to_have_count(0)
    assert page.locator('.composer').evaluate('el => el.getBoundingClientRect().bottom') == 700
    field.fill('')
    page.set_viewport_size({'width': 360, 'height': 750})
    page.reload()


def check_switch(page):
    field = page.get_by_role('textbox', name='Сообщение')
    toggle = page.locator('.composer__emoji')
    panel = page.locator('.composer')
    emojis = page.locator('.emoji-panel')
    field.fill('АБ')
    field.press('Home')
    field.press('ArrowRight')
    page.evaluate('keyboard(344)')
    controls(page)
    toggle.tap()
    page.evaluate('keyboard(0)')
    controls(page)
    item = page.locator('.emoji-panel__item').first
    emoji = item.inner_text()
    item.tap()
    toggle.tap()
    expect(field).to_be_focused()
    # Пока открывается клавиатура, список остаётся видимым, но не принимает нажатия.
    expect(page.locator('.composer-picker[inert] .emoji-panel')).to_be_visible()
    assert panel.evaluate('el => el.getBoundingClientRect().bottom') == 406
    for height in (92, 176, 295):
        page.evaluate('height => keyboard(height)', height)
    expect(emojis).to_have_count(0)
    assert panel.evaluate('el => el.getBoundingClientRect().bottom') == 455
    page.keyboard.insert_text('!')
    expect(field).to_have_text('А' + emoji + '!Б')

    # Снова открываем эмодзи во время ожидания. Старый таймер не должен убрать новую панель.
    toggle.tap()
    page.evaluate('keyboard(0)')
    toggle.tap()
    toggle.tap()
    expect(emojis).to_be_visible()
    assert page.locator('.composer-wrap[data-await-keyboard]').count() == 0
    assert page.locator('.composer-picker[inert]').count() == 0
    page.keyboard.press('Escape')
    expect(emojis).to_have_count(0)
    assert not page.evaluate('navigator.virtualKeyboard.overlaysContent')
    # У внешней клавиатуры нет геометрии. Первая клавиша завершает
    # ожидание сразу, без потери символа и без секундной паузы.
    toggle.tap()
    controls(page)
    toggle.tap()
    page.keyboard.press('k')
    assert page.locator('.composer-wrap[data-await-keyboard]').count() == 0
    expect(field).to_have_text('А' + emoji + '!kБ')
    expect(emojis).to_have_count(0)
    # Клавиатура не пришла и нажатий нет.
    toggle.tap()
    controls(page)
    toggle.tap()
    expect(emojis).to_have_count(0)
    assert panel.evaluate('el => el.getBoundingClientRect().bottom') == 750
    field.fill('')


def check_input(page):
    field = page.get_by_role('textbox', name='Сообщение')
    field.tap()
    assert page.evaluate('navigator.virtualKeyboard.overlaysContent')
    check_motion(page, True)
    check_motion(page, False)
    empty = controls(page)
    field.fill('Короткий текст')
    assert controls(page) == empty
    field.press('Enter')
    page.keyboard.insert_text('Ещё одна строка')
    controls(page, True)
    assert field.evaluate('el => el.clientHeight > 48')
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
    expect(page.locator('.chat__messages [data-mid]').filter(has_text='Проверка повтора')).to_have_count(1)
    page.evaluate('keyboard(344)')
    compact = controls(page)
    field.fill('Длинный текст сообщения ' * 18)
    field.press('Control+End')
    wide = controls(page, True)
    page.wait_for_function("""() => {
      const feed = document.querySelector('.chat__messages');
      return feed.scrollHeight - feed.clientHeight - feed.scrollTop <= 1;
    }""")
    page.get_by_role('button', name='Эмодзи', exact=True).tap()
    page.evaluate('keyboard(0)')
    assert controls(page, True) == wide
    assert page.evaluate('navigator.virtualKeyboard.overlaysContent')
    page.locator('.emoji-panel__item').first.tap()
    page.get_by_role('button', name='Отправить', exact=True).tap()
    expect(field).to_be_empty()
    expect(page.locator('.emoji-panel')).to_have_count(1)
    expect(field).not_to_be_focused()
    assert controls(page) == compact
    # Отслеживаем поле с первого кадра. Значок при нажатии уменьшается
    # до 88%, поэтому проверяем его отступ только после отпускания кнопки.
    field.evaluate("""field => {
      const measure = """ + MEASURE_CONTROLS + """;
      const button = document.querySelector('.composer__emoji');
      window.keyboardFrame = null;
      const edges = [];
      function sample() {
        edges.push(field.getBoundingClientRect().bottom);
        if (button.hasAttribute('data-pressed') || button.getAnimations({subtree: true})
            .some(a => a.playState === 'running')) {
          requestAnimationFrame(sample);
          return;
        }
        try {
          window.keyboardFrame = {edges, layout: measure(false)};
        } catch (error) {
          window.keyboardFrame = {error: error.message};
        }
        keyboard(344);
      }
      field.addEventListener('focus', () => requestAnimationFrame(sample), { once: true });
    }""")
    page.get_by_role('button', name='Показать клавиатуру').tap()
    expect(field).to_be_focused()
    frame = page.wait_for_function('() => window.keyboardFrame').json_value()
    assert frame.get('layout') == compact, frame
    assert all(edge == compact[2] for edge in frame['edges']), frame
    assert controls(page) == compact
    page.get_by_role('button', name='Эмодзи', exact=True).tap()
    page.evaluate('keyboard(0)')
    page.get_by_role('button', name='Прикрепить', exact=True).tap()
    expect(page.locator('.attach-sheet')).to_be_visible()
    expect(page.locator('.emoji-panel')).to_have_count(0)
    assert not page.evaluate('navigator.virtualKeyboard.overlaysContent')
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
    field.fill('Читаю историю и набираю ответ ' * 10)
    assert not page.locator('.composer').evaluate('el => el.getAnimations({subtree: true}).length')
    controls(page, True)
    assert abs(feed.evaluate('el => el.scrollTop') - position) < 2
    field.fill('')
    for height in (0, 344, 0):
        page.evaluate('height => keyboard(height)', height)
        assert abs(feed.evaluate('el => el.scrollTop') - position) < 2


def check_edit(page):
    field = page.get_by_role('textbox', name='Сообщение')
    feed = page.locator('.chat__messages')
    last = feed.locator('[data-mid]').last
    field.fill('Первый вариант')
    field.press('Control+Enter')
    expect(field).to_be_empty()
    expect(last).to_contain_text('Первый вариант')
    message_id = last.get_attribute('data-mid')
    field.fill('Черновик')
    last.tap()
    page.get_by_role('menuitem', name='Изменить', exact=True).tap()
    expect(field).to_have_text('Первый вариант')
    field.fill('После правки')
    page.get_by_role('button', name='Сохранить правку', exact=True).tap()
    expect(last).to_have_attribute('data-mid', message_id)
    expect(last).to_contain_text('После правки')
    expect(field).to_have_text('Черновик')
    page.keyboard.insert_text('!')
    expect(field).to_have_text('Черновик!')
    last.tap()
    page.get_by_role('menuitem', name='Ответить', exact=True).tap()
    expect(page.locator('.reply-bar__quote')).to_have_text('После правки')
    expect(field).to_be_focused()
    field.press('Home')
    field.press('ArrowRight')
    page.get_by_role('button', name='Эмодзи', exact=True).tap()
    item = page.locator('.emoji-panel__item').first
    emoji = item.inner_text()
    item.tap()
    expect(field).to_have_text('Ч' + emoji + 'ерновик!')
    page.keyboard.press('Escape')
    expect(page.locator('.emoji-panel')).to_have_count(0)
    page.get_by_role('button', name='Отменить ответ').tap()
    expect(page.locator('.reply-bar')).to_have_count(0)
    page.reload()
    expect(page.get_by_role('textbox', name='Сообщение')).to_have_text('Ч' + emoji + 'ерновик!')


def check_layout_resize(page):
    # В некоторых WebView меняется высота страницы целиком. При переходе
    # на эмодзи браузер возвращает её постепенно, без второго отступа.
    field = page.get_by_role('textbox', name='Сообщение')
    field.tap()
    page.set_viewport_size({'width': 360, 'height': 410})
    page.wait_for_function("document.querySelector('.composer-wrap').hasAttribute('data-keyboard')")
    compact = controls(page)
    # Повторный переход ещё до первого resize от закрытия клавиатуры.
    toggle = page.locator('.composer__emoji')
    toggle.tap()
    toggle.tap()
    expect(field).to_be_focused()
    toggle.tap()
    assert controls(page) == compact
    for height in (510, 650, 750):
        page.set_viewport_size({'width': 360, 'height': height})
        page.evaluate('new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))')
        assert controls(page) == compact
        assert page.locator('.chat__messages').evaluate('el => el.scrollHeight - el.clientHeight - el.scrollTop <= 1')
    page.keyboard.press('Escape')
    expect(page.locator('.emoji-panel')).to_have_count(0)


def check_high_keyboard(page):
    page.reload()
    field = page.get_by_role('textbox', name='Сообщение')
    field.fill('Проверка')
    page.locator('.composer__emoji').tap()
    controls(page)
    assert page.locator('.composer-picker').evaluate('el => el.offsetHeight') == 315
    bounds = page.evaluate("""async () => {
      document.querySelector('.composer__emoji').click();
      await Promise.resolve();
      keyboard(390);
      const positions = [];
      do {
        await new Promise(requestAnimationFrame);
        positions.push(['.composer__input', '.composer__round--send', '.composer']
          .map(selector => document.querySelector(selector).getBoundingClientRect().bottom));
      } while (document.querySelector('.emoji-panel') && positions.length < 60);
      return positions;
    }""")
    assert all(max(frame) <= 360 for frame in bounds), bounds
    expect(field).to_be_focused()
    expect(page.locator('.emoji-panel')).to_have_count(0)
    page.evaluate('keyboard(0)')
    controls(page)


def check_short_window(page):
    page.set_viewport_size({'width': 750, 'height': 360})
    field = page.get_by_role('textbox', name='Сообщение')
    field.fill('Сообщение для ответа')
    field.press('Control+Enter')
    last = page.locator('.chat__messages [data-mid]').last
    expect(last).to_contain_text('Сообщение для ответа')
    for pinned in (False, True):
        if pinned:
            last.tap()
            page.get_by_role('menuitem', name='Закрепить', exact=True).tap()
            expect(page.locator('.chat__pin')).to_be_visible()
        last.tap()
        page.get_by_role('menuitem', name='Ответить', exact=True).tap()
        field.fill('Длинный текст ' * 10 + 'конец')
        field.press('Control+End')
        for height in (200, 230):
            page.evaluate('height => keyboard(height)', height)
            page.wait_for_function("""() => document.querySelector('.chat[data-short-input]') &&
              !document.querySelector('.composer-wrap').getAnimations({subtree: true}).length""")
            assert page.evaluate("""height => {
              const edge = innerHeight - height, top = document.querySelector('.chat__header').getBoundingClientRect().bottom;
              const buttons = ['.composer__input', '.composer__round--send', '.composer__emoji'];
              if (height === 200) buttons.push('.reply-bar__name', '.reply-bar__close');
              return buttons.every(selector => {
                const el = document.querySelector(selector), rect = el.getBoundingClientRect();
                return rect.top >= top && rect.bottom <= edge && rect.height > 0 &&
                  el.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
              });
            }""", height)
            if height == 200:
                page.get_by_role('button', name='Отменить ответ').tap()
                expect(page.locator('.reply-bar')).to_have_count(0)
        page.evaluate('keyboard(0)')
        field.fill('')
        controls(page)


def check_safe_areas(browser, url):
    page = browser.new_page(viewport={'width': 390, 'height': 844}, has_touch=True,
                            is_mobile=True, reduced_motion='reduce')
    page.add_init_script(KEYBOARD + "localStorage.setItem('seans-theme', 'night');")
    page.goto(url)
    field = page.get_by_role('textbox', name='Сообщение')
    composer = page.locator('.composer')
    field.wait_for()
    # При повороте камеры и индикатора жестов меняются и поля, и высота панели.
    for width, height, top, right, bottom, left, keyboard in (
        (390, 844, 47, 0, 34, 0, 344),
        (568, 360, 0, 40, 21, 52, 144),
    ):
        page.set_viewport_size({'width': width, 'height': height})
        page.evaluate("""insets => Object.entries(insets).forEach(([edge, value]) =>
          document.documentElement.style.setProperty('--safe-' + edge, value + 'px'))""",
          dict(top=top, right=right, bottom=bottom, left=left))
        expect(page.locator('.chat__top')).to_have_css('height', '56px')
        assert page.locator('.chat__top').bounding_box()['y'] == top
        assert composer.bounding_box() == dict(x=left, y=height - bottom - 72,
                                                width=width - left - right, height=72 + bottom)
        # Клавиатура уже закрывает нижнюю системную область. При переходе
        # к эмодзи её отступ остаётся только под последним рядом знаков.
        field.tap()
        page.evaluate('h => keyboard(h)', keyboard)
        positions = controls(page)
        assert composer.bounding_box()['y'] == height - keyboard - 72
        page.locator('.composer__emoji').tap()
        page.evaluate('keyboard(0)')
        assert controls(page) == positions
        expect(page.locator('.emoji-panel')).to_have_css('padding-bottom', f'{bottom}px')
        page.keyboard.press('Escape')
        expect(page.locator('.emoji-panel')).to_have_count(0)
        expect(composer).to_have_css('padding-bottom', f'{bottom}px')
    page.close()


def check_desktop_resize(browser, url):
    page = browser.new_page(viewport={'width': 390, 'height': 844})
    page.add_init_script("localStorage.setItem('seans-bg-color', 'white')")
    page.goto(url)
    page.get_by_role('textbox', name='Сообщение').click()
    page.set_viewport_size({'width': 390, 'height': 540})
    for _ in range(2):
        page.locator('.composer__emoji').click()
        controls(page)
        assert page.locator('.composer-wrap[data-keyboard]').count() == 0
        expect(page.locator('.emoji-panel__item').first).to_be_in_viewport(ratio=1)
        page.keyboard.press('Escape')
        expect(page.locator('.emoji-panel')).to_have_count(0)
    page.close()


def check_send_safety(page):
    field = page.get_by_role('textbox', name='Сообщение')
    feed = page.locator('.chat__messages [data-mid]')
    field.fill('Исходное сообщение')
    field.press('Control+Enter')
    expect(feed.last).to_contain_text('Исходное сообщение')
    original = feed.last.get_attribute('data-mid')
    field.fill('Не отправлять')
    for index in range(3):
        feed.last.tap()
        page.get_by_role('menuitem', name='Изменить', exact=True).tap()
        field.fill(f'Правка {index}')
        save = page.get_by_role('button', name='Сохранить правку')
        if index == 0:
            # Две активации одной и той же области после смены назначения кнопки.
            save.evaluate("""async el => {
              el.click();
              await new Promise(requestAnimationFrame);
              document.querySelector('.composer__round--send').click();
            }""")
        elif index == 1:
            save.focus()
            page.keyboard.down('Enter')
            page.keyboard.down('Enter')
            page.keyboard.up('Enter')
        else:
            field.press('Control+Enter')
            field.press('Control+Enter')
        expect(feed.last).to_have_attribute('data-mid', original)
        expect(feed.last).to_contain_text(f'Правка {index}')
        expect(field).to_have_text('Не отправлять')
        expect(feed.filter(has_text='Не отправлять')).to_have_count(0)
    field.fill('Новое сообщение')
    page.locator('.composer__round--send').focus()
    page.keyboard.down('Enter')
    page.wait_for_timeout(450)  # после защиты от двойного касания
    page.keyboard.down('Enter')
    page.keyboard.up('Enter')
    expect(feed.filter(has_text='Новое сообщение')).to_have_count(1)
    assert page.evaluate('dictations') == 0

    # Во время выбора иероглифа не отправляем промежуточную запись.
    field.focus()
    cdp = page.context.new_cdp_session(page)
    cdp.send('Input.imeSetComposition', {'text': 'にち', 'selectionStart': 2, 'selectionEnd': 2})
    page.locator('.composer__round--send').tap()
    expect(feed.filter(has_text='にち')).to_have_count(0)
    cdp.send('Input.insertText', {'text': '日'})
    expect(field).to_have_text('日')
    page.locator('.composer__round--send').tap()
    expect(feed.last).to_contain_text('日')
    expect(field).to_be_empty()
    cdp.detach()


def check_emoji_undo(page):
    field = page.get_by_role('textbox', name='Сообщение')
    toggle = page.locator('.composer__emoji')
    field.tap()
    page.keyboard.type('abc\ndef')
    field.press('Control+Home')
    field.press('ArrowRight')
    for _ in range(5):
        field.press('Shift+ArrowRight')
    toggle.tap()
    item = page.locator('.emoji-panel__item').first
    emoji = item.inner_text()
    item.tap()
    expect(field).not_to_be_focused()
    expect(field).to_have_text(f'a{emoji}f')
    expect(item).to_be_visible()
    assert page.evaluate('navigator.virtualKeyboard.overlaysContent')
    toggle.tap()
    field.press('Control+z')
    assert field.inner_text() == 'abc\ndef'
    field.press('Control+y')
    expect(field).to_have_text(f'a{emoji}f')
    field.press('Control+Enter')
    expect(page.locator('.chat__messages [data-mid]').last).to_contain_text(f'a{emoji}f')


def check_dialog_save(page):
    field = page.get_by_role('textbox', name='Сообщение')
    page.evaluate("""() => {
      const write = Storage.prototype.setItem;
      Storage.prototype.setItem = function(key, value) {
        if (key.endsWith(':history:vera')) throw new DOMException('Full', 'QuotaExceededError');
        return write.call(this, key, value);
      };
      window.allowWrites = () => { Storage.prototype.setItem = write; };
    }""")
    field.fill('Сохранить один раз')
    field.press('Control+Enter')
    alert = page.locator('.chat__save-error')
    expect(alert).to_be_visible()
    # Разрешаем запись в момент нажатия. Иначе фоновое сохранение может
    # убрать кнопку раньше, чем Playwright успеет до неё дотронуться.
    retry = alert.get_by_role('button', name='Повторить')
    retry.evaluate("el => el.addEventListener('click', allowWrites, {once: true})")
    retry.tap()
    expect(alert).to_have_count(0)
    page.reload()
    feed = page.locator('.chat__messages [data-mid]')
    expect(feed.filter(has_text='Сохранить один раз')).to_have_count(1)

    # После перезагрузки файл должен скачиваться, а подпись и цитата — сохраниться.
    data = b'test attachment'
    page.locator('.composer input[type=file]').first.set_input_files(
        {'name': 'example.txt', 'mimeType': 'text/plain', 'buffer': data})
    page.get_by_role('textbox', name='Подпись').fill('Подпись файла')
    page.get_by_role('button', name='Отправить', exact=True).tap()
    expect(feed.last).to_contain_text('Подпись файла')
    page.wait_for_function("Object.keys(sessionStorage).some(k => k.startsWith('seans-dialog-v1:media:'))")
    feed.last.tap()
    page.get_by_role('menuitem', name='Ответить', exact=True).tap()
    field.fill('Ответ на файл')
    field.press('Control+Enter')
    page.reload()
    expect(feed.last.locator('.bubble__quote-text')).to_have_text('Подпись файла')
    with page.expect_download() as downloaded:
        page.get_by_role('button', name='Скачать example.txt').tap()
    assert downloaded.value.path().read_bytes() == data


def check_send_and_storage(browser, url):
    page = browser.new_page(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True, reduced_motion='reduce')
    page.set_default_timeout(10000)
    page.add_init_script(KEYBOARD)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(url.split('#')[0] + '#/chat/vera')
    check_send_safety(page)
    check_emoji_undo(page)
    check_dialog_save(page)
    assert not errors, errors
    page.close()


if __name__ == '__main__':
    with serve_dist() as server, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=which('chromium'))
        page = browser.new_page(viewport={'width': 360, 'height': 750}, has_touch=True, is_mobile=True)
        page.set_default_timeout(7000)
        page.add_init_script(KEYBOARD)
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(f'http://127.0.0.1:{server.server_port}/#/chat/maxim')
        check_growing_draft(page)
        check_smaller_browser_window(page, update_keyboard=True)
        check_smaller_browser_window(page, update_keyboard=False)
        check_first_open(page)
        check_wrap(page)
        check_keyboard_return(page)
        check_switch(page)
        check_input(page)
        page.emulate_media(reduced_motion='no-preference')
        page.reload()
        check_edit(page)
        check_layout_resize(page)
        check_high_keyboard(page)
        check_short_window(page)
        check_safe_areas(browser, page.url)
        check_desktop_resize(browser, page.url)
        check_send_and_storage(browser, page.url)
        assert not errors, errors
        browser.close()
        print('Ввод, клавиатура, эмодзи и вложения проверены')
