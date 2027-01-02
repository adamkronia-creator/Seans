import { Button } from '../components/Controls/Button';
import { useState } from 'react';
import { Frame } from '../components/Frame/Frame';
import { getChat } from '../data/chatStore';
import { discardUnreadable, unreadableKeys } from '../shared/storage/sessionVault';
import { goBack } from '../router';
import './DemoNotice.css';

const missing = unreadableKeys();
document.documentElement.toggleAttribute('data-recovery', missing.length > 0);

function recordName(key: string) {
  const [, id, ...parts] = key.split(':');
  const chat = getChat(id) ?? parts.map(getChat).find(Boolean);
  const section = key.includes(':notes:') ? 'Заметки' : key.includes(':info:') ? 'Информация' : '';
  const label = key.startsWith('history:') ? 'История' : 'Черновик';
  return [label, chat?.name ?? id, section, key.endsWith(':title') && 'Заголовок'].filter(Boolean).join(' · ');
}

export function UnavailableChat() {
  return (
    <section className="app__content screen-error">
      <p>История недоступна. Откройте предупреждение сверху для восстановления.</p>
      <Button onClick={() => goBack('/')}>Назад</Button>
    </section>
  );
}

export function DemoNotice() {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState(false);
  const reload = () => {
    if (window.confirm('Перезагрузить страницу? Сначала скопируйте несохранённые изменения.')) location.reload();
  };
  const discard = (key: string) => {
    if (!window.confirm(`Сбросить «${recordName(key)}» и перезагрузить страницу? Эту запись нельзя будет восстановить. Сначала скопируйте несохранённые изменения.`)) return;
    try {
      if (discardUnreadable(key)) return location.reload();
    } catch { /* Хранилище закрыто. */ }
    setError(true);
  };
  return (
    <>
      <Button className="demo-notice" onClick={() => setOpen(true)} aria-haspopup="dialog">
        <strong>Демо</strong>
        <span>Не вводите личные данные</span>
        <span aria-hidden="true">ⓘ</span>
        {missing.length > 0 && <span className="demo-notice__error" role="alert">Часть данных недоступна · Подробнее</span>}
      </Button>
      {open && (
        <Frame title="Демоверсия «Сеанса»" onClose={() => setOpen(false)} cancel="Закрыть">
          <div className="demo-details">
            {missing.length > 0 && <>
              <strong>Не удалось открыть часть записей</strong>
              <p>Ссылки на записи сохранены. Повторите загрузку или сбросьте только недоступную запись.</p>
              <Button onClick={reload}>Повторить загрузку</Button>
              {missing.map(key => <Button key={key} onClick={() => discard(key)}>Сбросить · {recordName(key)}</Button>)}
              {error && <p role="alert">Сброс не выполнен. Проверьте доступ к хранилищу.</p>}
            </>}
            <p>Все собеседники вымышлены. Сообщения и ответы остаются в браузере. Специалист их не получит.</p>
            <p>Личные чаты и разовые результаты доступны в этой вкладке. Сообщения в группах и каналах исчезнут при обновлении страницы.</p>
            <p>Профиль, фото и постоянные дневники могут остаться на устройстве после закрытия вкладки. Используйте только вымышленные данные.</p>
          </div>
        </Frame>
      )}
    </>
  );
}
