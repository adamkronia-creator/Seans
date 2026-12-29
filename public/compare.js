'use strict';

const main = document.querySelector('main');
const statusLine = main.querySelector('[role=status]');
const picker = document.querySelector('#screen');
const theme = document.querySelector('#theme');
const wallpaper = document.querySelector('#wall');
const modes = document.querySelectorAll('button[data-mode]');
const wide = matchMedia('(min-width: 840px)');
const scope = new URLSearchParams(location.search).get('from');
const sections = { chats: '', tests: 'tests/', tasks: 'tasks/' };
if (Object.hasOwn(sections, scope)) picker.value = sections[scope];
const path = () => picker.value === 'delivery' ? 'tests/smol' : picker.value;

document.querySelector('#back').onclick = () => {
  if (Object.hasOwn(sections, scope) && document.referrer.startsWith(new URL('./', location.href).href)) {
    history.back();
  } else {
    location.replace('./#/' + path());
  }
};

function setMode(mode) {
  main.dataset.mode = mode;
  for (const button of modes) button.setAttribute('aria-pressed', String(mode === button.dataset.mode));
}
for (const button of modes) button.onclick = () => setMode(button.dataset.mode);
wide.onchange = () => setMode(wide.matches ? 'both' : 'now');
setMode(wide.matches ? 'both' : 'now');

let night = false;
try {
  const saved = localStorage.getItem('seans-theme');
  night = saved === 'night' || (saved === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
} catch { /* Для просмотра не нужно хранилище браузера. */ }

function setTheme() {
  document.documentElement.classList.toggle('night', night);
  theme.setAttribute('aria-pressed', String(night));
  for (const frame of main.querySelectorAll('iframe')) {
    const win = frame.contentWindow;
    if (!win?.document.documentElement.hasAttribute('data-preview')) continue;
    win.localStorage.setItem('seans-theme', night ? 'night' : 'light');
    win.dispatchEvent(new win.StorageEvent('storage', { key: 'seans-theme' }));
  }
}
setTheme();
theme.onclick = () => { night = !night; setTheme(); };

// В каждом окне своя чистая сессия. Обе версии получают одни демоданные.
function memoryStorage() {
  const entries = new Map();
  return {
    get length() { return entries.size; },
    key: i => Array.from(entries.keys())[i] ?? null,
    getItem: key => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, String(value)),
    removeItem: key => entries.delete(key),
    clear: () => entries.clear(),
  };
}

let active;
// Вызывается до запуска React и чтения сохранённого состояния в обоих index.html.
window.preparePreview = win => {
  Object.defineProperties(win, {
    localStorage: { value: memoryStorage() },
    sessionStorage: { value: memoryStorage() },
    indexedDB: { value: undefined },
  });
  // Окно отправки не должно добавлять шаги в историю основной вкладки.
  win.history.pushState = win.history.replaceState.bind(win.history);
  win.document.documentElement.setAttribute('data-preview', '');
  win.localStorage.setItem('seans-theme', night ? 'night' : 'light');
  if (wallpaper.getAttribute('aria-pressed') !== 'true') win.localStorage.setItem('seans-bg-color', 'white');
  win.addEventListener('storage', e => { if (e.isTrusted) e.stopImmediatePropagation(); });

  // Браузер прокручивает списки, но нажатия не запускают действия в копиях.
  for (const type of ['pointerdown', 'touchstart', 'wheel', 'keydown']) {
    win.addEventListener(type, () => { active = win; }, { capture: true, passive: true });
  }
  for (const type of ['pointerdown', 'touchstart', 'touchmove', 'click', 'contextmenu', 'submit']) {
    win.addEventListener(type, e => {
      if (type === 'click' && !e.isTrusted) return; // Открытие окна отправки для просмотра.
      e.stopImmediatePropagation();
      if (['click', 'contextmenu', 'submit'].includes(type)) e.preventDefault();
    }, { capture: true, passive: type.startsWith('touch') });
  }
  win.document.addEventListener('scroll', ({ target }) => {
    if (active !== win || !target.classList?.length) return;
    const peer = [...main.querySelectorAll('iframe')].find(frame => frame.contentWindow !== win);
    if (!peer) return;
    const name = target.classList[0];
    const index = [...win.document.getElementsByClassName(name)].indexOf(target);
    const other = peer.contentDocument.getElementsByClassName(name)[index];
    if (!other) return;
    const bottom = target.scrollHeight - target.clientHeight;
    other.scrollTop = bottom > 0 && target.scrollTop >= bottom - 1 ? other.scrollHeight : target.scrollTop;
    other.scrollLeft = target.scrollLeft;
  }, true);
};

function preview(id) {
  const section = document.getElementById(id);
  const frame = document.createElement('iframe');
  frame.title = section.querySelector('h2').textContent + ' · ' + picker.selectedOptions[0].text;
  frame.setAttribute('data-preview', '');
  frame.src = (id === 'before' ? './before/index.html' : './') + '#/' + path();
  section.querySelector('iframe')?.remove();
  section.append(frame);
  return frame;
}

// Оба окна остаются смонтированными при переключении версии. При смене
// экрана перестаём ждать предыдущую пару, даже если сеть недоступна.
let loading;
function render() {
  clearInterval(loading);
  active = undefined;
  statusLine.hidden = false;
  statusLine.textContent = 'Загружаем обе версии…';
  const frames = [preview('before'), preview('now')];
  const deadline = Date.now() + 15000;
  loading = setInterval(() => {
    if (Date.now() > deadline) {
      clearInterval(loading);
      statusLine.textContent = 'Не удалось загрузить сравнение. ';
      const retry = document.createElement('button');
      retry.textContent = 'Повторить';
      retry.onclick = render;
      statusLine.append(retry);
      return;
    }
    const docs = frames.map(frame => frame.contentDocument);
    if (!docs.every(doc => doc?.querySelector('.screen[data-layer=top]'))) return;
    if (picker.value === 'delivery') {
      for (const doc of docs) {
        if (!doc.querySelector('.send-sheet--delivery')) {
          doc.querySelector('.screen[data-layer=top] .tabbar__create[data-action=send]')?.click();
        }
      }
      if (!docs.every(doc => doc.querySelector('.send-sheet--delivery'))) return;
    }
    clearInterval(loading);
    for (const doc of docs) {
      const style = doc.createElement('style');
      style.textContent = 'button, input, textarea, a, [role=button], [contenteditable] { pointer-events:none !important }';
      doc.head.append(style);
      for (const e of doc.querySelectorAll('button, input, textarea, a, [contenteditable], [tabindex]')) e.tabIndex = -1;
      doc.activeElement?.blur();
    }
    statusLine.hidden = true;
  }, 50);
}
picker.onchange = render;
wallpaper.onclick = () => {
  wallpaper.setAttribute('aria-pressed', String(wallpaper.getAttribute('aria-pressed') !== 'true'));
  render();
};
render();
