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

/** Какой экран показан и откуда на него пришли; prev нет, если экран открыт по прямой ссылке */
interface Located {
  path: string;
  prev: string | undefined;
  rootTab?: TabId;
}

const readPath = () => window.location.hash.replace(/^#/, '') || '/';
const readState = (): { i: number | undefined; prev: string | undefined; rootTab?: TabId } => {
  const state = window.history.state as { i?: unknown; prev?: unknown; rootTab?: unknown } | null;
  return {
    i: typeof state?.i === 'number' ? state.i : undefined,
    prev: typeof state?.prev === 'string' ? state.prev : undefined,
    rootTab: state?.rootTab === 'messages' || state?.rootTab === 'tests' || state?.rootTab === 'tasks' || state?.rootTab === 'profile'
      ? state.rootTab : undefined,
  };
};

const initial = readState();
/** Какой экран показан сейчас (объект меняется целиком, поэтому годится как снимок для React) */
let shown: Located = { path: readPath(), prev: initial.prev, rootTab: initial.rootTab };
/** Куда идём: экран меняется на кадр позже, когда браузер снял прежний, а повторные вызовы должны это видеть сразу */
let target = shown.path;
/** Номер текущей записи истории: 0 — та, с которой открыли приложение */
let step = initial.i ?? 0;
if (initial.i === undefined) window.history.replaceState({ i: step }, '');

const listeners = new Set<() => void>();
const subscribe = (callback: () => void) => {
  listeners.add(callback);
  return () => listeners.delete(callback);
};

/** Экраны, где нижней панели нет (папка, архив, правка профиля, создание группы, страницы группы и канала, вступление по ссылке) или она своя на каждой странице (сам чат): в переходе панель
 * нельзя выделять отдельным слоем — слой, который есть только «до» или «после», рисуется прямоугольником */
const isChatRoot = (path: string) => {
  if (isWhiteBackground() && /^\/new(?:\/|$)/.test(path)) return false;
  return /^\/(chat\/[^/]+(?:\/history|\/g(?:\/[^/]+)*)?|folder\/[^/]+|archive|new(?:\/[^/]+)*|join\/[^/]+|profile\/edit|profile\/photos(?:\/albums|\/album\/[^/]+)?)\/?$/.test(path);
};

/** Чат и его вложенные экраны (настройка теста, бланк, заключение) того же чата: на обоих внизу одна и та же панель, она остаётся на месте */
const chatSub = (path: string) => /^\/chat\/([^/]+)(?:\/history|\/(?:tests|tasks|result|journal|entry)\/[^/]+)?\/?$/.exec(path)?.[1];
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

function show(path: string, kind: TransitionKind, prev: string | undefined, rootTab?: TabId, origin?: HTMLElement) {
  const chatFlag = tabbarStays !== undefined ? !tabbarStays : (isChatRoot(target) || isChatRoot(path)) && !sameChat(target, path);
  tabbarStays = undefined;
  document.documentElement.toggleAttribute('data-vt-chat', chatFlag);
  if (kind === 'back' && path === shown.prev && contactAvatar?.isConnected && isWhiteBackground()) {
    // Если портрет ушёл за край, возвращаемся обычным движением экрана.
    const photo = document.querySelector('.screen[data-layer="top"] .ct--contact .ct__avatar');
    if (photo && photo.getBoundingClientRect().top >= 0) {
      kind = 'contact-close';
      origin = contactAvatar;
    }
  }
  contactAvatar = kind === 'contact-open' ? origin : undefined;
  target = path;
  transition(() => {
    shown = { path, prev, rootTab };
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
  silent: boolean;
  dead?: boolean;
  systemOnly?: boolean;
  afterBack?: () => void;
}
const guards: Guard[] = [];

/** Ставит запись-«заглушку»; вернёт функцию, снимающую её, когда режим закончился другим способом */
export function guardBack(onBack: () => void, options?: { systemOnly?: boolean }): () => void {
  if (pending) {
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
  window.history.pushState({ i: step, prev: target }, '', `#${target}`);
  const mine: Guard = { step, onBack, silent: false, systemOnly: options?.systemOnly };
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
    mine.silent = true;
    pending = mine;
    window.history.go(-drop);
  };
}
let pending: { silent: boolean } | undefined;
const queued: Array<() => void> = [];

/** Браузер сам перешёл по истории (кнопка «назад»/«вперёд», свайп) или поменяли адрес руками */
function onHistory(event: Event) {
  if (pending) {
    // Заглушку сняли сами: просто возвращаем счётчик шага
    pending = undefined;
    step = readState().i ?? step - 1;
    queued.splice(0).forEach((run) => run());
    return;
  }
  const top = guards[guards.length - 1];
  if (top && event.type === 'popstate' && (readState().i ?? -1) < top.step) {
    guards.pop();
    step = readState().i ?? step - 1;
    top.onBack();
    top.afterBack?.();
    return;
  }
  const path = readPath();
  const state = readState();
  let i = state.i;
  let prev = state.prev;
  let kind: TransitionKind;
  if (i === undefined) {
    // Запись создал сам браузер (вписали адрес): нумеруем её и показываем сразу; пришли мы с того экрана, что был
    i = step + 1;
    prev = target;
    window.history.replaceState({ i, prev }, '');
    kind = 'none';
  } else {
    kind = i < step ? 'back' : i > step ? 'forward' : 'fade';
  }
  step = i;
  // Свайп «назад» в Safari уже показал свою анимацию: вторую поверх не нужно
  if ((event as PopStateEvent & { hasUAVisualTransition?: boolean }).hasUAVisualTransition) kind = 'none';
  if (forced && forced.until > performance.now()) kind = forced.kind;
  forced = undefined;
  if (path !== target) {
    show(path, kind, prev, state.rootTab);
  }
}

window.addEventListener('popstate', onHistory);
window.addEventListener('hashchange', onHistory);

export function useRoute(): Located {
  return useSyncExternalStore(subscribe, () => shown);
}

/** Смена вкладки на общем корневом адресе обновляет запись без нового шага истории. */
export function rememberRootTab(rootTab: TabId) {
  if (shown.path !== '/' || target !== '/') return;
  window.history.replaceState({ ...window.history.state, rootTab }, '');
  if (shown.rootTab !== rootTab) {
    shown = { ...shown, rootTab };
    listeners.forEach((listener) => listener());
  }
}

/** Открыть экран по адресу; по умолчанию он выезжает справа, как при переходе вглубь */
export function navigate(path: string, kind: TransitionKind = 'forward', rootTab?: TabId, origin?: HTMLElement, restoredParent?: string) {
  if (target === path) return;
  const from = target;
  const prev = restoredParent ?? from;
  const pushRoute = () => {
    // При восстановлении вкладки кнопка и системный жест ведут к её предыдущему экрану.
    if (restoredParent && restoredParent !== from) {
      window.history.pushState({ i: ++step, prev: from }, '', `#${restoredParent}`);
    }
    window.history.pushState({ i: ++step, prev, rootTab }, '', `#${path}`);
  };
  if (guards.length) {
    // Окна и режимы ещё держат свои записи истории: сперва они уходят, и только потом новый экран ложится сверху,
    // иначе «назад» сначала вернёт на пустые записи того же экрана
    const drop = guards.length;
    guards.splice(0).forEach((g) => (g.silent = true));
    pending = { silent: true };
    // Экран показывается сразу (ниже), а запись для него ложится в историю, когда записи окон уйдут: повторный navigate здесь
    // увидел бы, что экран уже показан, и записи не добавил — «назад» с нового экрана перескакивала бы через тот, откуда его открыли
    queued.push(pushRoute);
    window.history.go(-drop);
  } else {
    pushRoute();
  }
  show(path, kind, prev, rootTab, origin);
}

/**
 * Открыть экран поверх начала цепочки: `depth` пройденных экранов (шаги создания группы, список контактов) уходят из истории,
 * и «назад» с нового экрана ведёт на тот, с которого цепочку начали (`start`), а не по шагам мастера, как в Telegram.
 */
export function navigateOver(path: string, depth: number, kind: TransitionKind = 'forward', start?: string) {
  if (pending) {
    // Прежняя заглушка ещё уходит: начинаем, когда history.back отработает
    queued.push(() => navigateOver(path, depth, kind, start));
    return;
  }
  const drop = Math.min(guards.length + depth, step);
  if (drop <= 0) {
    // Истории нет (экран открыт по прямой ссылке): запись меняется на месте
    window.history.replaceState({ i: step, prev: start ?? '/' }, '', `#${path}`);
    show(path, kind, start ?? '/');
    return;
  }
  guards.splice(0).forEach((g) => (g.silent = true));
  pending = { silent: true };
  queued.push(() => {
    // Переход считается от экрана, где цепочка началась
    target = start ?? readPath();
    navigate(path, kind, target === '/' ? readState().rootTab : undefined);
  });
  window.history.go(-drop);
}

/**
 * Вернуться на `depth` экранов разом, минуя промежуточные: выход из группы на экране «О группе» (чат уже удалён) ведёт сразу в список.
 * Записи истории позади остаются как были, браузер встаёт на нужную, и экран уезжает «назад» одной анимацией.
 */
export function goBackBy(depth: number, fallback = '/') {
  if (pending) {
    queued.push(() => goBackBy(depth, fallback));
    return;
  }
  const drop = Math.min(guards.length + depth, step);
  if (drop <= 0) {
    goBack(fallback);
    return;
  }
  guards.splice(0).forEach((g) => (g.silent = true));
  pending = { silent: true };
  queued.push(() => {
    show(readPath(), 'back', readState().prev);
  });
  window.history.go(-drop);
}

/** Сменить адрес на месте, без новой записи в истории (вкладки внутри экрана: «назад» уходит с экрана, а не по вкладкам) */
export function replace(path: string, kind: TransitionKind = 'none') {
  if (target === path) return;
  const prev = readState().prev;
  window.history.replaceState({ i: step, prev }, '', `#${path}`);
  show(path, kind, prev);
}

/**
 * Назад по истории; если экран открыт по прямой ссылке, ведёт на запасной путь.
 * `kind` — как показать переход: жест «назад» уже сам увёл экран за край, и второй анимации не нужно ('none').
 */
export function goBack(fallback = '/', kind?: TransitionKind) {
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
    forced = kind ? { kind, until: performance.now() + 1500 } : undefined;
    window.history.back();
  } else if (target !== fallback) {
    window.history.replaceState({ i: step }, '', `#${fallback}`);
    show(fallback, kind ?? 'back', undefined);
  }
}
