import { useLayoutEffect } from 'react';
import { useLayer } from '../../utils/layer';
import { isWhiteBackground } from '../../utils/appearance';
import { TestWallpaper } from '../TestSettings/TestWallpaper';
import './Skeleton.css';

/** Серая заготовка на месте содержимого, которое ещё загружается: мягко мерцает (при «уменьшении движения» стоит) */
export function Skeleton({ width, height = 16, radius, className = '' }: { width?: number | string; height?: number | string; radius?: number | string; className?: string }) {
  return <span className={`skeleton ${className}`} style={{ width, height, borderRadius: radius }} aria-hidden="true" />;
}

type Material = { kind: 'test'; id: string; forms: number } | { kind: 'task'; id: string; diary: boolean };

function SettingsSkeleton({ material }: { material: Material }) {
  // Число строк в блоке. Варианты ответа и переключатели имеют разную высоту.
  const panels = material.kind === 'test'
    ? [material.forms > 1 ? material.forms : 0, 3, 4]
    : [material.diary ? 3 : 1, 2, 2, 2];
  return (
    <div className="settings-skeleton" data-kind={material.kind} role="status" aria-label="Загрузка настроек">
      <TestWallpaper testId={material.id} />
      <div className="skeleton-screen__bar">
        <Skeleton width={24} height={24} radius={12} />
        <Skeleton width="32%" />
        <Skeleton width={24} height={24} radius={12} />
      </div>
      <Skeleton className="settings-skeleton__tabs" height="var(--size-touch)" />
      <div className="skeleton-screen__body">
        {panels.map((count, i) => {
          if (!count) return null;
          const choices = material.kind === 'test' ? i !== 1 : i === 3;
          return (
            <div className="skeleton-card" key={i} data-choices={choices || undefined}
              data-diary={(material.kind === 'task' && material.diary && i === 0) || undefined}>
              <div><Skeleton width="42%" /></div>
              {Array.from({ length: count }, (_, j) => choices
                ? <Skeleton key={j} height="var(--space-12)" />
                : <div key={j} className="skeleton-card__row">
                    <Skeleton width={24} height={24} radius={12} />
                    <Skeleton width={j === 1 ? '48%' : '56%'} height={12} />
                    <Skeleton width="var(--size-touch)" height="var(--space-8)" radius={16} />
                  </div>)}
            </div>
          );
        })}
      </div>
      <div className="skeleton-screen__actions">
        <Skeleton height="var(--size-touch)" /><Skeleton height="var(--size-touch)" />
      </div>
    </div>
  );
}

export function ScreenSkeleton({ settings = false, material }: { settings?: boolean; material?: Material }) {
  // При первой загрузке модуля переход уже начался. Сохраняем кнопку на месте до готовности настроек.
  const { setAction } = useLayer();
  useLayoutEffect(() => {
    if (!settings) return;
    setAction?.({ icon: 'send', label: 'Отправить', disabled: true });
    return () => setAction?.(undefined);
  }, [setAction, settings]);

  if (settings && material && isWhiteBackground()) return <SettingsSkeleton material={material} />;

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
                <Skeleton width={24} height={24} radius={12} />
                <Skeleton width={j === 1 ? '40%' : '56%'} height={12} />
                <Skeleton width={48} height={32} radius={16} />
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
