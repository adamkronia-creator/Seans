import { useSyncExternalStore } from 'react';
import type { TabId } from './components/TabBar/TabBar';
import { transition, type TransitionKind } from './utils/transition';
import { isWhiteBackground } from './utils/appearance';

/*
 * Мини-роутер на hash (#/events): работает на GitHub Pages без настройки сервера
 * и поддерживает кнопку «назад» в браузере и на телефоне.
 * Каждая запись истории помечена номером шага (history.state.i): по нему видно, куда идёт переход — вперёд или назад,
 * и от этого зависит, в какую сторону уезжает экран. Запись без номера (адрес вписали руками) открывается без анимации.
 * Ещё в записи лежит адрес экрана, с которого пришли (history.state.prev): им «назад» подсказывает, что под текущим экраном
 * (жест от левого края тянет экран и показывает под ним тот, куда вернёмся), и он переживает перезагрузку страницы.
 */

// Бланки и примеры сохраняют адрес методики. В историю попадает только
// положение в интерфейсе, без ответов и других данных формы.
export interface DocumentPanel {
  view?: 'blank' | 'conclusion' | 'example' | 'pass';
  resultId?: string;
  detail?: boolean;
}

interface Located {
  path: string;
  prev?: string;
  rootTab?: TabId;
  prevTab?: TabId;
  panel?: DocumentPanel;
  prevPanel?: DocumentPanel;
  tabChange?: boolean;
}

export function tabForPath(path: string): TabId | undefined {
  if (path === '/settings/chats') return 'messages';
  if (path === '/settings/tests') return 'tests';
  if (path === '/settings/tasks') return 'tasks';
  if (/^\/(chat|events|archive|new|join)(?:\/|$)/.test(path)) return 'messages';
  return /^\/(tests|tasks|profile)(?:\/|$)/.exec(path)?.[1] as TabId | undefined;
}

function readPath() {
  const path = location.hash.slice(1).replace(/\/+$/, '') || '/';
  return /^\/(tests|tasks|profile)$/.test(path) ? path + '/' : path;
}

type Entry = Omit<Located, 'path'> & { i?: number; temporary?: number };
const tabId = (v: unknown) => v === 'messages' || v === 'tests' || v === 'tasks' || v === 'profile' ? v : undefined;
function readState(): Entry {
  const state = window.history.state as Entry | null;
  return {
    i: typeof state?.i === 'number' ? state.i : undefined,
    prev: typeof state?.prev === 'string' ? state.prev : undefined,
    rootTab: tabId(state?.rootTab), prevTab: tabId(state?.prevTab),
    panel: state?.panel, prevPanel: state?.prevPanel, tabChange: state?.tabChange, temporary: state?.temporary,
  };
}

// Вложенные ленты восстанавливают позицию сами. Браузер не должен
// переносить прокрутку бланка на экран, который занял его место.
window.history.scrollRestoration = 'manual';
const initial = readState();
let shown: Located = { ...initial, path: readPath() };
// Обновляется сразу, даже пока браузер ещё готовит снимок для анимации.
let destination = shown;
let target = shown.path;
function samePanel(a?: DocumentPanel, b?: DocumentPanel) {
  return a?.view === b?.view && a?.resultId === b?.resultId && a?.detail === b?.detail;
}
let step = initial.i ?? 0;
if (initial.i === undefined) window.history.replaceState({ ...initial, i: step }, '');

const listeners = new Set<() => void>();
const subscribe = (callback: () => void) => {
  listeners.add(callback);
  return () => listeners.delete(callback);
};

/** Экраны, где нижней панели нет (папка, архив, правка профиля, создание группы, страницы группы и канала, вступление по ссылке) или она своя на каждой странице (сам чат): в переходе панель
 * нельзя выделять отдельным слоем — слой, который есть только «до» или «после», рисуется прямоугольником */
const isChatRoot = (path: string) => {
  if (isWhiteBackground() && /^\/(?:new|folder|profile\/edit)(?:\/|$)/.test(path)) return false;
  return /^\/(chat\/[^/]+(?:\/history|\/g(?:\/[^/]+)*)?|folder\/[^/]+|archive|new(?:\/[^/]+)*|join\/[^/]+|profile\/edit|profile\/photos(?:\/albums|\/stories(?:\/folder\/[^/]+)?|\/album\/[^/]+)?)\/?$/.test(path);
};

/** Чат и его вложенные экраны (настройка теста, бланк, заключение) того же чата: на обоих внизу одна и та же панель, она остаётся на месте */
const chatSub = (path: string) => /^\/chat\/([^/]+)(?:\/history|\/(?:tests|tasks|result|sent|journal|entry)\/[^/]+)?\/?$/.exec(path)?.[1];
const sameChat = (a: string, b: string) => chatSub(a) !== undefined && chatSub(a) === chatSub(b);

/** Нажатие на вкладку панели ведёт на корень с той же панелью: если и на уходящем экране она есть, остаётся на месте */
let tabbarStays: boolean | undefined;
export function keepTabbarOnNextShow() {
  tabbarStays = !!document.querySelector('.screen[data-layer="top"] .tabbar');
  // Флаг нужен уже к снимку прежнего экрана, а show() вызывается позже, внутри перехода
  document.documentElement.toggleAttribute('data-vt-chat', !tabbarStays);
}

// Пока под карточкой лежит исходный чат, можно вернуть фото именно к нажатой реплике.
let contactAvatar: HTMLElement | undefined;
let card: HTMLElement | undefined;
function visibleCard(node?: HTMLElement) {
  if (!node?.isConnected) return false;
  const rect = node.getBoundingClientRect();
  return rect.width > 0 && rect.bottom > 0 && rect.top < window.innerHeight && rect.left < window.innerWidth && rect.right > 0;
}
let navigationId = 0;

function show(path: string, kind: TransitionKind, state: Entry, origin?: HTMLElement) {
  const chatFlag = tabbarStays !== undefined ? !tabbarStays : (isChatRoot(target) || isChatRoot(path)) && !sameChat(target, path);
  tabbarStays = undefined;
  document.documentElement.toggleAttribute('data-vt-chat', chatFlag);
  if (kind === 'back' && path !== target && path === shown.prev && contactAvatar?.isConnected && isWhiteBackground()) {
    // Если портрет ушёл за край, возвращаемся обычным движением экрана.
    const photo = document.querySelector('.screen[data-layer="top"] .ct--contact .ct__avatar');
    if (photo && photo.getBoundingClientRect().top >= 0) {
      kind = 'contact-close';
      origin = contactAvatar;
    }
  }
  if (kind === 'back' && path !== target && path === shown.prev && visibleCard(card) && isWhiteBackground()) {
    kind = 'collapse';
    origin = card;
  }
  // При возврате вперёд через браузер исходного события клика нет.
  if (kind === 'forward' && !origin && path !== target && state.prev === target && isWhiteBackground()) {
    const item = /^\/(?:tests|tasks)\/([^/]+)$/.exec(path)?.[1];
    if (item) {
      const cards = document.querySelectorAll<HTMLElement>('.screen[data-layer=top] .swipe-pager__page:not([inert]) .lib-card');
      origin = Array.from(cards).find(node => node.dataset.item === item && visibleCard(node));
    }
  }
  if (path !== target) {
    contactAvatar = kind === 'contact-open' ? origin : undefined;
    card = kind === 'forward' ? origin : undefined;
  }
  const id = ++navigationId;
  target = path;
  destination = { ...state, path };
  transition(() => {
    if (id !== navigationId) return;
    shown = destination;
    listeners.forEach((listener) => listener());
  }, kind, origin);
}

/** Как показать переход назад, который начали мы сами (кнопка «назад» браузера и свайп сообщают о нём только событием) */
let forced: { kind: TransitionKind; until: number } | undefined;

/** Временные записи истории: системная «назад» закрывает режим (выбор чатов, нижнее окно, просмотр фото), а не уводит с экрана.
 * Их может быть несколько, вложенных (просмотр фото, а поверх него окно): «назад» закрывает самое верхнее. Запись ставится только по
 * касанию человека: браузер пропускает записи, добавленные без него, и «назад» ушла бы с сайта */
interface Guard {
  step: number;
  onBack: () => void;
  dead?: boolean;
  systemOnly?: boolean;
  afterBack?: () => void;
}
const guards: Guard[] = [];

/** Ставит запись-«заглушку»; вернёт функцию, снимающую её, когда режим закончился другим способом */
export function guardBack(onBack: () => void, options?: { systemOnly?: boolean }): () => void {
  if (pending || returning) {
    // Прежняя заглушка ещё уходит (history.back не отработал): новую ставим после того, как он завершится, иначе «назад» съест не ту запись
    let released = false;
    let real: (() => void) | undefined;
    queued.push(() => {
      if (!released) real = guardBack(onBack, options);
    });
    return () => {
      released = true;
      real?.();
    };
  }
  step += 1;
  window.history.pushState({ ...readState(), i: step, temporary: guards.length + 1 }, '', `#${target}`);
  const mine: Guard = { step, onBack, systemOnly: options?.systemOnly };
  guards.push(mine);
  return () => {
    const at = guards.indexOf(mine);
    if (at < 0) return;
    if (at !== guards.length - 1) {
      // Снимают ту, что лежит под другими: запись остаётся, пока до неё не дойдут, и тогда уйдёт молча
      mine.dead = true;
      mine.onBack = () => undefined;
      return;
    }
    guards.pop();
    let drop = 1;
    while (guards.length && guards[guards.length - 1].dead) {
      guards.pop();
      drop += 1;
    }
    pending = true;
    window.history.go(-drop);
  };
}
let pending = false;
let returning = false;
const queued: Array<() => void> = [];

/** Браузер сам перешёл по истории (кнопка «назад»/«вперёд», свайп) или поменяли адрес руками */
function onHistory(event: Event) {
  // При смене hash браузер посылает оба события для одного шага.
  if (event.type === 'hashchange' && readPath() === target && readState().i === step) return;
  if (returning) {
    returning = false;
    queueMicrotask(() => queued.splice(0).forEach(run => run()));
  }
  if (pending) {
    // Заглушку сняли сами: просто возвращаем счётчик шага
    pending = false;
    step = readState().i ?? step - 1;
    queued.splice(0).forEach((run) => run());
    return;
  }
  const path = readPath();
  const state = readState();
  const oldStep = step;
  let kind: TransitionKind;
  if (state.i === undefined) {
    state.i = step + 1;
    state.prev = target;
    state.prevTab = tabForPath(target) ?? shown.rootTab ?? 'messages';
    state.prevPanel = destination.panel;
    window.history.replaceState(state, '');
    kind = 'none';
  } else {
    kind = state.i < step ? 'back' : state.i > step ? 'forward' : 'fade';
  }
  step = state.i;
  // Переход на несколько шагов может закрыть несколько вложенных окон.
  while (guards.length && guards[guards.length - 1].step > step) {
    const guard = guards.pop()!;
    guard.onBack();
    guard.afterBack?.();
  }
  // Закрытое меню не нужно восстанавливать при прокрутке истории.
  if (state.temporary && !guards.some(g => g.step === step && !g.dead)) {
    window.history.back();
    return;
  }
  if (path === target && (step === oldStep || (state.rootTab === destination.rootTab &&
      samePanel(state.panel, destination.panel)))) return;
  if ((kind === 'back' && destination.tabChange) || (kind === 'forward' && state.tabChange)) kind = 'fade';
  // Свайп «назад» в Safari уже показал свою анимацию: вторую поверх не нужно
  if ((event as PopStateEvent & { hasUAVisualTransition?: boolean }).hasUAVisualTransition) kind = 'none';
  if (forced && forced.until > performance.now()) kind = forced.kind;
  forced = undefined;
  show(path, kind, state);
}

window.addEventListener('popstate', onHistory);
window.addEventListener('hashchange', onHistory);

// После перезагрузки меню и окна закрыты. Сразу возвращаемся к записи экрана.
if (initial.temporary && step > 0 && window.history.length > 1) {
  pending = true;
  window.history.go(-Math.min(initial.temporary, step));
}

export function useRoute(): Located {
  return useSyncExternalStore(subscribe, () => shown);
}

// Реальная запись экрана всегда следует за предыдущей, без промежуточных
// записей закрытых окон. history.go асинхронен, поэтому запросы идут по очереди.
function afterGuards(run: () => void) {
  if (pending || returning) {
    queued.push(() => afterGuards(run));
    return;
  }
  if (!guards.length) return run();
  const drop = guards.length;
  guards.length = 0;
  pending = true;
  queued.push(run);
  window.history.go(-drop);
}

export function navigate(path: string, kind: TransitionKind = 'forward', rootTab?: TabId, origin?: HTMLElement) {
  afterGuards(() => {
    const from = readState();
    const prevTab = tabForPath(target) ?? from.rootTab ?? 'messages';
    const tab = tabForPath(path) ?? rootTab ?? prevTab;
    if (path === target && tab === prevTab) return;
    const state: Entry = { i: ++step, prev: target, rootTab: tab, prevTab, prevPanel: from.panel, tabChange: kind === 'fade' || kind.startsWith('slide-') };
    window.history.pushState(state, '', '#' + path);
    show(path, kind, state, origin);
  });
}

/** Вложенный экран использует тот же адрес. Завершение заменяет прохождение,
 * чтобы возврат из результата не запускал уже отправленный бланк. */
export function openPanel(panel: DocumentPanel, finish = false) {
  afterGuards(() => {
    const state = readState();
    if (samePanel(state.panel, panel)) return;
    const next = { ...state, i: finish ? step : ++step, panel, tabChange: false };
    if (finish) window.history.replaceState(next, '');
    else window.history.pushState(next, '');
    show(target, 'forward', next);
  });
}

/**
 * Открыть экран поверх начала цепочки: `depth` пройденных экранов (шаги создания группы, список контактов) уходят из истории,
 * и «назад» с нового экрана ведёт на тот, с которого цепочку начали (`start`), а не по шагам мастера, как в Telegram.
 */
export function navigateOver(path: string, depth: number, kind: TransitionKind = 'forward', start?: string) {
  if (pending || returning) {
    // Прежняя заглушка ещё уходит: начинаем, когда history.back отработает
    queued.push(() => navigateOver(path, depth, kind, start));
    return;
  }
  if (guards.length && step === guards.length) return afterGuards(() => navigateOver(path, depth, kind, start));
  const drop = Math.min(guards.length + depth, step);
  if (drop <= 0) {
    // Истории нет (экран открыт по прямой ссылке): запись меняется на месте
    window.history.replaceState({ i: step, prev: start ?? '/' }, '', `#${path}`);
    show(path, kind, readState());
    return;
  }
  guards.length = 0;
  pending = true;
  queued.push(() => {
    // Переход считается от экрана, где цепочка началась
    target = start ?? readPath();
    if (path === readPath()) show(path, kind, readState());
    else navigate(path, kind, target === '/' ? readState().rootTab : undefined);
  });
  window.history.go(-drop);
}

/**
 * Вернуться на `depth` экранов разом, минуя промежуточные: выход из группы на экране «О группе» (чат уже удалён) ведёт сразу в список.
 * Записи истории позади остаются как были, браузер встаёт на нужную, и экран уезжает «назад» одной анимацией.
 */
export function goBackBy(depth: number, fallback = '/') {
  if (pending || returning) {
    queued.push(() => goBackBy(depth, fallback));
    return;
  }
  if (step === guards.length || depth < 1) return afterGuards(() => goBack(fallback));
  const drop = Math.min(guards.length + depth, step);
  guards.length = 0;
  pending = true;
  queued.push(() => {
    show(readPath(), 'back', readState());
  });
  window.history.go(-drop);
}

/** Сменить адрес на месте, без новой записи в истории (вкладки внутри экрана: «назад» уходит с экрана, а не по вкладкам) */
export function replace(path: string, kind: TransitionKind = 'none') {
  afterGuards(() => {
    if (target === path) return;
    const state = { ...readState(), i: step, panel: undefined };
    window.history.replaceState(state, '', '#' + path);
    show(path, kind, state);
  });
}

// У прямой ссылки нет предыдущей записи. Обычный goBack сохранил бы вкладку
// профиля и снова показал тот же недоступный модуль по адресу #/.
export function leaveUnavailableScreen() {
  if (step > 0) return goBack();
  const state: Entry = { i: 0, rootTab: 'messages' };
  window.history.replaceState(state, '', '#/');
  show('/', 'back', state);
}

/**
 * Назад по истории; если экран открыт по прямой ссылке, ведёт на запасной путь.
 * `kind` — как показать переход: жест «назад» уже сам увёл экран за край, и второй анимации не нужно ('none').
 */
export function goBack(fallback = '/', kind?: TransitionKind) {
  if (returning) return;
  if (pending) {
    queued.push(() => goBack(fallback, kind));
    return;
  }
  // Системный «назад» сворачивает навигацию. Явные «Готово» и стрелка
  // продолжают переход после снятия её записи из истории.
  const current = guards[guards.length - 1];
  if (current?.systemOnly) {
    if (!current.afterBack) {
      current.afterBack = () => goBack(fallback, kind);
      window.history.back();
    }
    return;
  }
  if (step > 0) {
    returning = true;
    forced = kind ? { kind, until: performance.now() + 1500 } : undefined;
    window.history.back();
  } else if (target !== fallback) {
    const state = { i: step, rootTab: tabForPath(fallback) ?? tabForPath(target) ?? shown.rootTab };
    window.history.replaceState(state, '', '#' + fallback);
    show(fallback, kind ?? 'back', state);
  }
}
