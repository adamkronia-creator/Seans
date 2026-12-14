import { EventItem } from '../../components/EventItem/EventItem';
import { useState } from 'react';
import { ChatListLayout } from '../ArchivePage/ChatListLayout';
import { EmptyState } from '../../components/EmptyState/EmptyState';
import { IconSearchMk } from '../../components/ChatItem/ChatIcons';
import { appEvents, useClientData } from '../../data/clientStore';
import { goBack, navigate } from '../../router';
import { useSwipeBack } from '../../utils/swipeBack';

export function EventsPage() {
  const events = appEvents(useClientData());
  // Свайп вправо — назад, как стрелка в шапке (жест от самого края остаётся)
  useSwipeBack('.events', true, () => goBack());
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const shown = events.filter((event) => `${event.name} ${event.text} ${event.date}`.toLowerCase().includes(q));

  return (
    <section className="events archive messages messages--dialogs">
      <ChatListLayout
        title="События"
        subtitle="Последние обновления"
        placeholder="Поиск событий"
        query={query}
        onChange={setQuery}
        onBack={() => goBack()}
      >
        {shown.length ? (
          <ul className="chat-list archive__list">
            {shown.map((event) => (
              <EventItem key={event.id} event={event} onClick={(e) => e.href && navigate(e.href)} />
            ))}
          </ul>
        ) : (
          <div className="archive__empty">
            <EmptyState icon={<IconSearchMk />} title={q ? 'Ничего не найдено' : 'Пока нет событий'}
              text={q ? 'Попробуйте другое имя или слово из события.' : 'Здесь появятся последние обновления.'} />
          </div>
        )}
      </ChatListLayout>
    </section>
  );
}
