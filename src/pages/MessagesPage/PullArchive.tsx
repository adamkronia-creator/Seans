import { Button } from '../../components/Controls/Button';
import EyeClosed from '../../assets/icons/solar/eye-closed.svg?react';
import { Badge } from '../../components/Badge/Badge';
import { useStoryAuthors } from '../../data/stories';
import { useChats } from '../../data/chatStore';
import { navigate } from '../../router';
import './PullArchive.css';

/** Стрелка опускается в коробку, крышка закрывается при переходе через порог. */
function ArchiveIcon() {
  return (
    <span className="archive-disc" aria-hidden="true">
      <svg className="archive-disc__ring" viewBox="0 0 56 56" fill="none">
        <circle cx="28" cy="28" r="26" pathLength="1" stroke="currentColor" strokeDasharray="1" />
      </svg>
      <svg className="archive-disc__box" viewBox="0 0 32 32" fill="currentColor">
        <path fillRule="evenodd" d="M5 13h22v11a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3zm7 4a1 1 0 0 0 1 1h6a1 1 0 0 0 0-2h-6a1 1 0 0 0-1 1Z" />
        <path className="archive-disc__arrow" d="M16 1v9m-4-4 4 4 4-4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        <rect className="archive-disc__lid" x="3" y="6" width="26" height="5" rx="1.8" />
      </svg>
    </span>
  );
}

export function PullArchive() {
  const hasHiddenStories = useStoryAuthors().some(author => author.hidden);
  const archived = useChats().filter(chat => chat.archived);
  const unread = archived.filter(chat => chat.unread > 0).length;

  return (
    <Button className="pull-archive chat-list" data-list-size="large" data-no-page-swipe onClick={() => navigate('/archive')}>
      <span className="chat-item chat-item__button">
        <ArchiveIcon />
        <span className="chat-item__body">
          <span className="chat-item__row chat-item__row--top">
            <span className="chat-item__name">Архив</span>
          </span>
          <span className="chat-item__row chat-item__row--bottom">
            <span className="chat-item__preview">
              {archived.length ? archived.slice(0, 5).map((chat, i) => (
                <span key={chat.id}>{i > 0 && ', '}<span className={chat.unread ? 'pull-archive__unread' : undefined}>{chat.name}</span></span>
              )) : hasHiddenStories ? 'Скрытые истории' : 'В архиве пока нет чатов'}
              {archived.length > 5 && '…'}
            </span>
            <Badge count={unread} ariaLabel={`Чатов с непрочитанными в архиве — ${unread}`} />
          </span>
        </span>
      </span>
      <span className="pull-archive__hide" aria-hidden="true"><EyeClosed />Скрыть</span>
    </Button>
  );
}
