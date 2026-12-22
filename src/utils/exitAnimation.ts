import { useLayoutEffect, type RefObject } from 'react';

/*
 * Окна, меню и подсказки при закрытии не исчезают рывком, а уходят с анимацией, хотя React убирает их из дерева сразу.
 * В момент размонтирования на их месте остаётся копия узла: она играет анимацию выхода (класс is-leaving,
 * стили в styles/motion.css) и удаляется. Копия не нажимается и живёт доли секунды; сам компонент размонтируется как обычно.
 */

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Копия не знает, что в полях ввода: значения лежат в свойствах, а не в разметке */
function copyFieldValues(from: HTMLElement, to: HTMLElement) {
  const source = from.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input, textarea');
  const copy = to.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input, textarea');
  source.forEach((field, i) => {
    const twin = copy[i];
    if (!twin) return;
    twin.value = field.value;
    if (field instanceof HTMLInputElement && twin instanceof HTMLInputElement) twin.checked = field.checked;
  });
}

/** Фиксирует геометрию окна перед сменой анимации и изменением видимой области экрана. */
export function pinSheetForExit(source: HTMLElement, target = source) {
  const sheet = source.querySelector<HTMLElement>('.sheet');
  const targetSheet = target.querySelector<HTMLElement>('.sheet');
  if (!sheet || !targetSheet) return;
  const { transform, height } = getComputedStyle(sheet);
  const { top, height: overlayHeight } = getComputedStyle(source);
  target.style.setProperty('--sheet-exit-start', transform);
  target.style.top = top;
  target.style.height = overlayHeight;
  target.style.bottom = 'auto';
  targetSheet.style.blockSize = height;
  targetSheet.style.maxHeight = height;
}

/**
 * Оставить после размонтирования копию узла, пока играет его анимация выхода.
 * @param where куда поставить копию: в body (окна поверх экрана) или туда же, где был узел (подсказки внутри экрана)
 */
export function useExitAnimation(ref: RefObject<HTMLElement>, where: 'body' | 'parent' = 'body') {
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    const parent = node.parentNode;
    return () => {
      if (reducedMotion() || node.hasAttribute('data-no-exit')) return;
      // Снимаем состояние до удаления узла: после этого вложенные порталы и прокрутка теряются.
      const ghost = node.cloneNode(true) as HTMLElement;
      copyFieldValues(node, ghost);
      if (node.matches('.sheet-overlay')) pinSheetForExit(node, ghost);
      // Быстрый «Назад» во время появления: начинаем выход с текущей позиции.
      if (node.hasAttribute('data-exit-transform')) {
        ghost.style.setProperty('--exit-transform', getComputedStyle(node).transform);
      }
      const scrollOffsets = [node, ...node.querySelectorAll<HTMLElement>('*')].flatMap((element, index) => {
        const { scrollLeft, scrollTop } = element;
        return scrollLeft || scrollTop ? [{ index, scrollLeft, scrollTop }] : [];
      });
      // Узел убирают из документа сразу после этой очистки; в режиме разработки React размонтирует «понарошку»,
      // и тогда узел остаётся на месте, копия не нужна
      queueMicrotask(() => {
        if (node.isConnected) return;
        const host = where === 'body' ? document.body : parent;
        if (!host?.isConnected) return;
        ghost.classList.add('is-leaving');
        ghost.setAttribute('aria-hidden', 'true');
        ghost.inert = true;
        const remove = () => ghost.remove();
        host.appendChild(ghost);
        if (scrollOffsets.length) {
          const elements = [ghost, ...ghost.querySelectorAll<HTMLElement>('*')];
          for (const { index, scrollLeft, scrollTop } of scrollOffsets) {
            elements[index].scrollTo({ left: scrollLeft, top: scrollTop, behavior: 'instant' });
          }
        }
        // Копия уходит, когда доиграла каждая анимация внутри неё (у окна двигаются и затемнение, и сама панель)
        const playing = ghost.getAnimations({ subtree: true });
        if (playing.length === 0) return remove();
        void Promise.allSettled(playing.map((animation) => animation.finished)).then(remove);
        // Если анимацию не проиграли (вкладка в фоне), копия всё равно уйдёт
        window.setTimeout(remove, 1000);
      });
    };
  }, [ref, where]);
}
