import { createContext, useContext } from 'react';

/*
 * Экраны приложения лежат слоями (App.tsx). Компонент внутри экрана узнаёт отсюда, верхний ли это слой
 * и какой у него корневой элемент: оглавление теста, например, должно ездить вместе со своим экраном, а не торчать в каркасе.
 */

export interface TabAction {
  showLabel?: boolean;
  icon: 'send' | 'play' | 'next' | 'bowl' | 'done' | 'filter' | 'close' | 'add-contact'
    | 'add-info' | 'write-post' | 'write-article' | 'add-photo';
  /** В поиске и окнах отправки и фильтров вкладки переезжают в нижнюю часть активного окна. */
  host?: HTMLElement | null;
  /** Доля заполненного бланка от 0 до 1, без учёта номера открытой страницы. */
  progress?: number;
  /** Возвращает true, если сначала нужно подтвердить уход со страницы. */
  deferLeave?: (leave: () => void) => boolean;
  onLeave?: () => void;
  label: string;
  disabled: boolean;
  onClick?: () => void;
}

interface LayerInfo {
  panel?: import('../router').DocumentPanel;
  action?: TabAction;
  setAction?: (action?: TabAction) => void;
  /** Слой лежит сверху (true) или под другим, выглядывая при жесте «назад» (false) */
  top: boolean;
  /** Корневой элемент слоя. null — слой ещё не нарисован; undefined — компонент вне слоёв */
  element: HTMLElement | null | undefined;
}

export const LayerContext = createContext<LayerInfo>({ top: true, element: undefined });

export const useLayer = () => useContext(LayerContext);
