import { Button } from '../Controls/Button';
import type { AppEvent } from '../../data/events';
import { Avatar } from '../Avatar/Avatar';
import '../ChatItem/ChatItem.css';

interface EventItemProps {
  event: AppEvent;
  onClick?: (event: AppEvent) => void;
}

export function EventItem({ event, onClick }: EventItemProps) {
  const content = (
    <>
      <Avatar src={event.avatar} />
      <span className="chat-item__body">
        <span className="chat-item__row chat-item__row--top">
          <span className="chat-item__name">{event.name}</span>
          <span className="chat-item__time">{event.date}</span>
        </span>
        <span className="chat-item__row chat-item__row--bottom">
          <span className="chat-item__preview">{event.text}</span>
        </span>
      </span>
    </>
  );

  return (
    <li className="chat-item">
      {event.link ? (
        <Button className="chat-item__button" onClick={() => onClick?.(event)}>
          {content}
        </Button>
      ) : (
        <div className="chat-item__button">{content}</div>
      )}
    </li>
  );
}
