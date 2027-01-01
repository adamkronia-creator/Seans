import type { ReactNode } from 'react';
import { Button } from '../Controls/Button';
import { Illustration, type Scene } from './Illustration';

interface EmptyStateProps {
  variant?: 'page' | 'chat' | 'results';
  scene: Scene;
  title: string;
  text?: string;
  onGreet?: () => void;
  children?: ReactNode;
}

const styles = { page: 'empty-state', chat: 'chat-empty', results: 'empty-results' };

export function EmptyState({ scene, title, text, children, onGreet, variant = 'page' }: EmptyStateProps) {
  const name = styles[variant];
  const Heading = variant === 'results' ? 'h3' : 'h2';
  const chat = variant === 'chat';
  const art = <Illustration scene={scene} />;
  return (
    <div className={name} data-search-empty={(chat && scene === 'search') || undefined} role="status">
      {!chat && art}
      <Heading className={`${name}__title`}>{title}</Heading>
      {text && <p className={`${name}__text`}>{text}</p>}
      {chat && (onGreet ? (
        <Button className="chat-empty__greet" aria-label="Вставить приветствие в поле сообщения" onClick={onGreet}>
          {art}
        </Button>
      ) : art)}
      {children}
    </div>
  );
}
