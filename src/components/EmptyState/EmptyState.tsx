import type { ReactNode } from 'react';
import { Illustration, type Scene } from './ChatEmpty';
import './EmptyState.css';

interface EmptyStateProps {
  scene: Scene;
  /** Что именно пусто или не найдено */
  title: string;
  /** Что с этим делать или почему так */
  text?: string;
  /** Кнопки под текстом (например, ослабить условие поиска) */
  children?: ReactNode;
}

export function EmptyState({ scene, title, text, children }: EmptyStateProps) {
  return (
    <div className="empty-state" role="status">
      <Illustration scene={scene} />
      <h2 className="empty-state__title">{title}</h2>
      {text && <p className="empty-state__text">{text}</p>}
      {children}
    </div>
  );
}
