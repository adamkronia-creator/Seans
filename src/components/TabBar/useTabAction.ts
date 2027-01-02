import { useLayoutEffect, useRef } from 'react';
import { type TabAction, useLayer } from '../../utils/layer';

// Обработчики меняются вместе с содержимым экрана, а саму панель обновляем только при смене состояния.
export function useTabAction(action: TabAction) {
  const { setAction } = useLayer();
  const latest = useRef(action);
  useLayoutEffect(() => { latest.current = action; });
  const { icon, label, disabled, host, progress, showLabel } = action;
  useLayoutEffect(() => {
    setAction?.({ icon, label, disabled, host, progress, showLabel,
      onClick: () => latest.current.onClick?.(),
      deferLeave: leave => latest.current.deferLeave?.(leave) ?? false,
      onLeave: () => latest.current.onLeave?.(),
    });
    return () => setAction?.(undefined);
  }, [setAction, icon, label, disabled, host, progress, showLabel]);
}

// Только активная вкладка пейджера управляет кнопкой, соседние остаются смонтированными.
export function TabBarAction(action: TabAction) {
  useTabAction(action);
  return null;
}
