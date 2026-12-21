import { useLayoutEffect } from 'react';
import { useLayer } from '../../utils/layer';
import './Skeleton.css';

/** Серая заготовка на месте содержимого, которое ещё загружается: мягко мерцает (при «уменьшении движения» стоит) */
export function Skeleton({ width, height = 16, radius, className = '' }: { width?: number | string; height?: number | string; radius?: number | string; className?: string }) {
  return <span className={`skeleton ${className}`} style={{ width, height, borderRadius: radius }} aria-hidden="true" />;
}

export function ScreenSkeleton({ settings = false }: { settings?: boolean }) {
  // При первой загрузке модуля переход уже начался. Сохраняем кнопку на месте до готовности настроек.
  const { setAction } = useLayer();
  useLayoutEffect(() => {
    if (!settings) return;
    setAction?.({ icon: 'send', label: 'Отправить', disabled: true });
    return () => setAction?.(undefined);
  }, [setAction, settings]);

  return (
    <div className={settings ? 'skeleton-screen skeleton-screen--settings' : 'skeleton-screen'} role="status" aria-label="Загрузка">
      <div className="skeleton-screen__bar">
        <Skeleton width={24} height={24} radius={12} />
        <Skeleton width="44%" height={24} radius={12} />
        <Skeleton width={24} height={24} radius={12} />
      </div>
      <Skeleton width="100%" height={40} radius={20} />
      <div className="skeleton-screen__body">
        {[3, 2, 3].map((rows, i) => (
          <div className="skeleton-card" key={i}>
            <Skeleton width={i === 0 ? '48%' : '36%'} />
            {Array.from({ length: rows }, (_, j) => (
              <div className="skeleton-card__row" key={j}>
                <Skeleton width={20} height={20} radius={10} />
                <Skeleton width={j === 1 ? '40%' : '56%'} height={12} />
                <Skeleton width={40} height={20} radius={10} />
              </div>
            ))}
          </div>
        ))}
      </div>
      {settings && <div className="skeleton-screen__actions">
        <Skeleton height="var(--size-touch)" /><Skeleton height="var(--size-touch)" />
      </div>}
    </div>
  );
}
