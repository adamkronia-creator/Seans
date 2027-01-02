import type { ReactNode } from 'react';
import { isWhiteBackground } from '../../utils/appearance';
import { Illustration, type Scene } from './ChatEmpty';
import './EmptyState.css';

interface EmptyStateProps {
  scene: Scene;
  /** Значок для цветных фонов */
  icon: ReactNode;
  /** Что именно пусто или не найдено */
  title: string;
  /** Что с этим делать или почему так */
  text?: string;
  /** Кнопки под текстом (например, ослабить условие поиска) */
  children?: ReactNode;
}

export function EmptyArt({ scene, icon, className }: Pick<EmptyStateProps, 'scene' | 'icon'> & { className: string }) {
  return isWhiteBackground() ? <Illustration scene={scene} /> : <span className={className} aria-hidden="true">{icon}</span>;
}

export function EmptyState({ scene, icon, title, text, children }: EmptyStateProps) {
  return (
    <div className="empty-state" role="status">
      <EmptyArt scene={scene} icon={icon} className="empty-state__icon" />
      <h2 className="empty-state__title">{title}</h2>
      {text && <p className="empty-state__text">{text}</p>}
      {children}
    </div>
  );
}
