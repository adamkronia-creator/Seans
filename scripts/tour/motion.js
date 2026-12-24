// Coordinates in the film are 1920 × 1080. Touches use the app's 390 × 816 viewport.
const W = 1920,
  H = 1080,
  end = 43.5
const ink = '#122941',
  blue = '#0077e5',
  slate = '#425e79',
  jade = '#007660'
const images = {},
  backgrounds = [],
  frames = new Map()
const canvas = document.createElement('canvas')
canvas.width = W
canvas.height = H
let ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true })
const clamp = (x) => Math.max(0, Math.min(1, x))
const mix = (a, b, f) => a + (b - a) * f
function ease(t, start = 0, len = 1) {
  const x = clamp((t - start) / len)
  return x * x * x * (10 + x * (6 * x - 15))
}
const arrive = (t, len = 0.85) => 1 - (1 - clamp(t / len)) ** 4

function layer(w, h, paint) {
  const sheet = document.createElement('canvas')
  sheet.width = w
  sheet.height = h
  const prev = ctx
  ctx = sheet.getContext('2d')
  paint()
  ctx = prev
  return sheet
}
function group(x, y, paint, opacity = 1, scale = 1, angle = 0) {
  if (opacity <= 0) return
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(scale, scale)
  ctx.rotate(angle)
  ctx.globalAlpha *= opacity
  paint()
  ctx.restore()
}
function rect(x, y, w, h, r, fill) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
  if (fill) {
    ctx.fillStyle = fill
    ctx.fill()
  }
}
function dot(x, y, r, fill) {
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fillStyle = fill
  ctx.fill()
}
function type(str, x, y, size, weight = 500, color = ink, align = 'left', spacing = -0.035) {
  ctx.font = weight + ' ' + size + 'px Inter'
  ctx.letterSpacing = spacing * size + 'px'
  ctx.fillStyle = color
  ctx.textAlign = align
  ctx.fillText(str, x, y)
  return ctx.measureText(str).width
}
function textLines(lines, x, y, size, lead, weight, color) {
  lines.forEach((s, i) => type(s, x, y + i * lead, size, weight, color))
}
function light(x, y, r, color) {
  const grad = ctx.createRadialGradient(x, y, 0, x, y, r)
  grad.addColorStop(0, color)
  grad.addColorStop(1, color + '00')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, W, H)
}
function backdrop(theme) {
  const warm = theme === 2
  ctx.fillStyle = warm ? '#fffbf6' : '#f7fbff'
  ctx.fillRect(0, 0, W, H)
  light(115, -150, 820, warm ? '#ffebda' : '#deefff')
  light(1690, 750, 970, warm ? '#a1dfd4' : '#afd9ff')
  light(1380, 0, 670, warm ? '#fff0c8' : '#d6f5f2')
  light(220, 1200, 680, warm ? '#e1f4e9' : '#e0e6ff')
  if (theme === 0) light(880, 450, 900, '#ffffff')
  ctx.strokeStyle = '#ffffffab'
  ctx.lineWidth = 2
  for (let r of [590, 660, 780, 950]) {
    ctx.beginPath()
    ctx.ellipse(theme ? 1450 : 960, 545, r * 1.16, r * 0.92, -0.55, 0, Math.PI * 2)
    ctx.stroke()
  }
}
function elevated(x, y, w, h, r, fill = '#fff', blur = 45) {
  ctx.save()
  ctx.shadowColor = '#16385829'
  ctx.shadowBlur = blur
  ctx.shadowOffsetY = blur * 0.5
  rect(x, y, w, h, r, fill)
  ctx.restore()
}
async function prepare(files) {
  await Promise.all(
    Object.entries(files).map(async ([name, src]) => {
      if (['cyrillic', 'latin'].includes(name)) {
        const unicodeRange =
          name === 'cyrillic' ? 'U+0400-052F,U+2116' : 'U+0000-03FF,U+2000-2100,U+2190-21FF'
        const face = new FontFace('Inter', 'url(' + src + ')', { weight: '100 900', unicodeRange })
        document.fonts.add(await face.load())
      } else {
        const img = new Image()
        img.src = src
        await img.decode()
        images[name] = img
      }
    }),
  )
  for (let i = 0; i < 3; i++) backgrounds.push(layer(W, H, () => backdrop(i)))
  images.mark = layer(440, 440, () => {
    elevated(64, 55, 312, 312, 84)
    rect(64, 55, 312, 312, 84)
    ctx.clip()
    ctx.drawImage(images.logo, 64, 55, 312, 312)
  })
  return end
}
function brand() {
  ctx.drawImage(images.mark, 112, 54, 112, 112)
  type('Сеанс', 228, 125, 49, 670)
}
function postcard(id, title) {
  if (!frames.has(id))
    frames.set(
      id,
      layer(740, 470, () => {
        elevated(70, 55, 600, 300, 40)
        ctx.save()
        rect(70, 55, 600, 198, 40)
        ctx.clip()
        ctx.drawImage(images[id], 70, 55, 600, 198)
        ctx.restore()
        type(title, 102, 317, 33, 600)
      }),
    )
  ctx.drawImage(frames.get(id), -370, -205)
}
function bookend(t, closing) {
  ctx.drawImage(backgrounds[0], 0, 0)
  const cards = [
    ['smol', 'Опросник личности', 330, 208, -0.13],
    ['evidence', 'Поиск доказательств', 1588, 206, 0.105],
    ['smer', 'Дневник СМЭР', 332, 876, 0.09],
    ['gad7', 'Шкала тревожности', 1588, 876, -0.11],
  ]
  cards.forEach(([id, title, x, y, angle], i) => {
    const a = arrive(t + 0.29 - i * 0.05, 1.55)
    const phase = t * 0.94 + i * 1.72 + (closing ? 2 : 0)
    const drift = (1 - a) * 0.31 + 0.018 * Math.sin(phase)
    group(
      x + (x - 960) * drift,
      y + (y - 540) * drift + 13 * Math.cos(phase),
      () => postcard(id, title),
      1,
      0.86 + 0.04 * a,
      angle + 0.022 * Math.sin(phase),
    )
  })
  const easeIn = arrive(t + 0.27)
  group(
    960,
    362 + 48 * (1 - easeIn),
    () => {
      ctx.drawImage(images.mark, -158, -158, 316, 316)
    },
    easeIn,
    0.82 + 0.18 * easeIn + 0.015 * Math.sin(t * 1.8),
  )
  type('Сеанс', 960, 635, 170, 690, ink, 'center', -0.065)
  const reveal = arrive(t + 0.17)
  group(
    960,
    730 + (1 - reveal) * 34,
    () => {
      type(
        closing ? 'От теста к практике между встречами' : 'Тесты и задания для работы с клиентами',
        0,
        0,
        46,
        480,
        slate,
        'center',
      )
    },
    reveal,
  )
}

// The device shell and its shadow can be reused across camera moves.
function deviceFrame() {
  if (!frames.has('shell'))
    frames.set(
      'shell',
      layer(1120, 1990, () => {
        ctx.translate(170, 170)
        const rim = ctx.createLinearGradient(-24, 0, 804, 0)
        ;['#78879a', '#fafcff', '#aebccd', '#fafcff', '#737f91'].forEach((col, i) =>
          rim.addColorStop(i / 4, col),
        )
        elevated(-24, -24, 828, 1680, 107, rim, 107)
        rect(-29, 274, 7, 88, 3, '#7f8e9d')
        rect(-29, 401, 7, 137, 3, '#7f8e9d')
        rect(802, 405, 7, 182, 3, '#8596a7')
        rect(-18, -18, 816, 1668, 102, '#17202b')
        rect(-11, -11, 802, 1654, 95, '#080c11')
        rect(-1, -1, 782, 1634, 84, 'white')
      }),
    )
  return frames.get('shell')
}
function phone(center, top, width, paint, rotation = 0, opacity = 1) {
  group(
    center,
    top,
    () => {
      ctx.translate(-195, 0)
      ctx.drawImage(deviceFrame(), -85, -85, 560, 995)
      rect(0, 0, 390, 816, 42)
      ctx.clip()
      paint()
    },
    opacity,
    width / 390,
    rotation,
  )
}
function screen(name, x = 0, opacity = 1) {
  group(x, 0, () => ctx.drawImage(images[name], 0, 0, 390, 816), opacity)
}
function tap(x, y, t) {
  if (t < 0 || t > 0.65) return
  const a = arrive(t, 0.7)
  group(
    x,
    y,
    () => {
      dot(0, 0, 10 + 19 * a, '#008aff46')
      ctx.strokeStyle = '#087df2'
      ctx.lineWidth = 1.5
      ctx.stroke()
      dot(0, 0, 6, '#ffffffdc')
    },
    1 - ease(t, 0.17, 0.48),
  )
}
function label(title, color = blue) {
  dot(0, -10, 8, color)
  type(title, 24, 0, 28, 680, color, 'left', 0.07)
}
function reveal(t, y, paint) {
  const a = arrive(t, 0.75)
  group(143, y + 35 * (1 - a), paint, a)
}
function tracker(t, names, bounds, color = blue) {
  names.forEach((name, i) => {
    const active = t >= bounds[i] && t < bounds[i + 1]
    const step = 732 / names.length
    const x = 143 + i * step
    type(name, x, 973, 27, active ? 660 : 500, active ? color : slate)
    rect(x, 913, step - 19, 6, 3, '#1832531c')
    const width = (step - 19) * clamp((t - bounds[i]) / (bounds[i + 1] - bounds[i]))
    if (width > 0) rect(x, 913, width, 6, 3, color)
  })
}
function searchBar(t) {
  elevated(0, 0, 702, 108, 54, '#ffffff', 25)
  ctx.lineWidth = 5
  ctx.strokeStyle = blue
  ctx.beginPath()
  ctx.arc(55, 49, 17, 0, Math.PI * 2)
  ctx.moveTo(67, 62)
  ctx.lineTo(82, 77)
  ctx.stroke()
  const n = Math.floor(clamp((t - 0.18) / 1.08) * 11)
  const width = type('тревожность'.slice(0, n), 110, 68, 42, 480)
  if (t < 1.6 || Math.sin(t * 7) > 0) rect(113 + width, 31, 3, 49, 1, blue)
}
function libraries(t) {
  reveal(t, 323, () => label('БИБЛИОТЕКИ'))
  reveal(t - 0.08, 456, () => {
    type('12 тестов', 0, 0, 112, 660)
    type('и 12 заданий', 0, 116, 112, 660, blue)
  })
  reveal(t - 0.19, 682, () =>
    textLines(['Выберите опросник или упражнение', 'для работы между встречами.'], 0, 0, 40, 56, 460, slate),
  )
}
function search(t) {
  reveal(t, 316, () => label('ПОИСК'))
  reveal(t - 0.05, 447, () => {
    type('Что беспокоит', 0, 0, 97, 650)
    type('клиента?', 0, 107, 97, 650, blue)
  })
  reveal(t - 0.14, 644, () => searchBar(t))
}
function questions(t) {
  reveal(t, 306, () => label('ОПРОСНИК GAD-7'))
  reveal(t - 0.06, 439, () => {
    type('Семь вопросов', 0, 0, 95, 660)
    type('о тревоге', 0, 105, 95, 660, blue)
  })
  reveal(t - 0.16, 654, () =>
    textLines(
      ['Клиент отмечает, как часто', 'испытывал эти чувства', 'за последние две недели.'],
      0,
      0,
      41,
      55,
      460,
      slate,
    ),
  )
}
function result(t) {
  reveal(t, 295, () => label('GAD-7  /  ПРИМЕР РЕЗУЛЬТАТА'))
  const n = Math.round(7 * ease(t, 0.1, 0.91))
  reveal(t - 0.05, 479, () => {
    const w = type(String(n), 0, 0, 176, 670, blue)
    type('баллов из 21', w + 30, 0, 67, 580)
  })
  reveal(t - 0.12, 603, () => type('Лёгкая тревожность', 0, 0, 74, 650))
  reveal(t - 0.25, 702, () =>
    textLines(['В заключении есть шкала', 'и пояснение к результату.'], 0, 0, 42, 57, 460, slate),
  )
}
function quizScreen(t) {
  const index = t < 2.34 ? 0 : t < 4.52 ? 1 : 6
  const dt = t - (index === 0 ? 0 : index === 1 ? 2.34 : 4.52)
  const dy = index === 0 ? 241 : 265
  const at = index === 0 ? 1.55 : 1.32
  if (index !== 0 && dt < 0.38) screen(index === 1 ? 'a0' : 'a1')
  group(
    0,
    0,
    () => {
      screen(dt < at ? 'q' + index : 'a' + index)
      tap(52, dy, dt - at + 0.1)
    },
    index === 0 ? 1 : ease(dt, 0, 0.32),
  )
}
function diagnostics(t) {
  ctx.drawImage(backgrounds[1], 0, 0)
  brand()
  const wide = ease(t, 3.98, 1.1),
    zoom = ease(t, 8.04, 0.98),
    report = ease(t, 14.68, 0.74)
  const out = ease(t, 3.95, 0.42)
  group(-60 * out, 0, () => libraries(t), 1 - out)
  const searchOut = ease(t, 8.05, 0.38)
  group(-60 * searchOut, 0, () => search(t - 4.34), 1 - searchOut)
  const quizOut = ease(t, 14.6, 0.38)
  group(-60 * quizOut, 0, () => questions(t - 8.37), 1 - quizOut)
  result(t - 14.94)
  tracker(t, ['Библиотеки', 'GAD-7', 'Результат'], [0, 4.5, 15, 19])
  const bob = 6 * Math.sin(t * 1.35)
  phone(1643 + 500 * wide, 126 + bob, 405, () => screen('tasks'), 0.028, 1 - wide)
  const width = 438 + 136 * wide + 173 * zoom - 131 * report
  phone(
    1116 + 285 * wide + 32 * zoom,
    72 - bob + 33 * wide - 20 * zoom - 2 * report,
    width,
    () => {
      if (t < 5.08) screen('tests')
      tap(113, 85, t - 4.27)
      if (t > 4.65 && t < 8.58) screen('search', 0, ease(t, 4.65, 0.42))
      tap(212, 273, t - 7.92)
      if (t > 8.15 && t < 15.22) group(0, 0, () => quizScreen(t - 8.5), ease(t, 8.15, 0.42))
      if (t > 14.83) screen('score', 0, ease(t, 14.83, 0.38))
    },
    -0.021 * (1 - wide),
  )
}
const answers = [
  ['Событие', 'Завтра я выступаю', 'перед командой.'],
  ['Мысли', 'А если я всё', 'забуду?'],
  ['Эмоции', 'Тревога'],
  ['Реакции', 'Сердце забилось быстрее.', 'Я ещё раз просмотрела', 'слайды.'],
]
function taskIntro(t) {
  reveal(t, 290, () => label('БИБЛИОТЕКА ЗАДАНИЙ', jade))
  reveal(t - 0.06, 410, () => {
    type('Дневник СМЭР', 0, 0, 96, 650)
    textLines(['Разберём одну ситуацию', 'за четыре шага.'], 0, 86, 44, 59, 455, slate)
  })
  reveal(t - 0.24, 594, () => {
    elevated(0, 0, 682, 225, 34)
    rect(0, 0, 682, 225, 34)
    ctx.clip()
    ctx.drawImage(images.smer, 0, 0, 682, 225)
  })
}
function diaryCopy(t, i) {
  const [name, ...lines] = answers[i]
  reveal(t, 304, () => label('ДНЕВНИК СМЭР', jade))
  reveal(t - 0.02, 435, () => type(name, 0, 0, 103, 655))
  reveal(t - 0.25, 576, () => {
    rect(0, -54, 7, lines.length * 77, 4, jade)
    textLines(lines, 37, 0, 61, 77, 500, jade)
    if (i === 2) {
      const n = emotionScore(t)
      for (let j = 0; j < 10; j++) rect(39 + j * 55, 60, 44, 17, 9, j < n ? jade : '#12313319')
      type(n + ' / 10', 616, 82, 40, 630, jade)
    }
  })
}
const emotionScore = (t) => Math.round(1 + 6 * ease(t, 0.98, 1.14))
function diaryScreen(t, i) {
  const a = ease(t, 0.46, i === 2 ? 0.35 : 1.04)
  if (a === 0) return screen('d' + i)
  const n = emotionScore(t)
  screen(i === 2 && n > 1 ? 'r' + n : 'w' + i)
  // Reveal the actual glyphs of the captured answer in reading order.
  if (a < 1) {
    const y = [407, 431, 414, 451][i]
    const widths = [[290], [165], [65], [295, 175]][i]
    const count = answers[i].slice(1).join(' ').length
    const base = [481, 505, 465, 525][i]
    rect(26, base - 17, 94, 23, 0, '#fff')
    type(Math.max(1, Math.round(a * count)) + ' / 3000', 29, base, 12, 440, slate, 'left', 0)
    widths.forEach((w, j) => {
      const x = 28 + clamp(a * widths.length - j) * (w + 5)
      rect(x, y - 13 + j * 24, 359 - x, 25, 0, '#fff')
      if (Math.floor(a * widths.length) === j) rect(x, y - 11 + j * 24, 1.5, 21, 0, blue)
    })
  }
  if (i === 2 && t > 0.79) {
    const x = 39 + (n - 1) * 32.8
    group(x, 496, () => dot(0, 0, 22, '#1685ff39'), ease(t, 0.79, 0.2) * (1 - ease(t, 2.14, 0.42)))
  }
}
function practice(t) {
  ctx.drawImage(backgrounds[2], 0, 0)
  brand()
  const entering = ease(t, 4.06, 0.96)
  const introOut = ease(t, 4.04, 0.42)
  group(-65 * introOut, 0, () => taskIntro(t), 1 - introOut)
  const elapsed = t - 4.5
  const i = Math.max(0, Math.min(3, Math.floor(elapsed / 3)))
  const dt = elapsed - i * 3
  const next = i < 3 ? ease(dt, 2.68, 0.32) : 0
  group(-40 * next, 0, () => diaryCopy(dt, i), 1 - next)
  tracker(
    t,
    answers.map((a) => a[0]),
    [4.5, 7.5, 10.5, 13.5, 16.5],
    jade,
  )
  const pan = ease(t, 1.2, 0.9)
  phone(
    1390 + 36 * entering,
    64 + 22 * entering + 7 * Math.sin(t * 1.14),
    483 + 159 * entering + 46 * pan,
    () => {
      if (entering < 1) {
        screen('tasks')
        screen('tasks2', 0, pan)
        tap(167, 247, t - 3.84)
      }
      if (t > 4.18) {
        if (i > 0 && dt < 0.4) diaryScreen(3, i - 1)
        group(0, 0, () => diaryScreen(dt, i), i ? ease(dt, 0, 0.33) : ease(t, 4.18, 0.45))
      }
    },
  )
}
function transition(t, at, draw) {
  const f = ease(t, at - 0.39, 0.78)
  if (f === 0) return
  ctx.save()
  if (f < 1) {
    const x = mix(W + 10, -240, f)
    ctx.beginPath()
    ctx.moveTo(x + 200, 0)
    ctx.quadraticCurveTo(x - 180, 540, x + 200, H)
    ctx.lineTo(W, H)
    ctx.lineTo(W, 0)
    ctx.clip()
  }
  draw(t - at)
  ctx.restore()
}
function frame(t) {
  if (t < 4.39) bookend(t, false)
  if (t < 23.39) transition(t, 4, diagnostics)
  if (t < 39.89) transition(t, 23, practice)
  transition(t, 39.5, (u) => bookend(u, true))
  return canvas.toDataURL('image/jpeg', 0.97).split(',')[1]
}
