import { useEffect, useState } from 'react';
import { IconTabPractices } from '../icons';
import IconRepeat from '../../assets/icons/solar/restart.svg?react';
import IconCalendar from '../../assets/icons/solar/calendar.svg?react';
import { EmptyState } from '../EmptyState/EmptyState';
import { ConfirmSheet } from './PassParts';
import { TestHeader } from './TestHeader';
import { setAssignmentClosed } from '../../data/chatStore';
import type { LibraryTask } from '../../data/library';
import type { Message, MessageGroup } from '../../data/messages';
import { useAssignmentDraft, useTaskResults } from '../../data/selfTask';
import { assignmentEnd, assignmentMessages, journalDate, journalProgress, journalStatus } from '../../data/taskJournal';
import { navigate } from '../../router';
import './TaskJournal.css';

export function TaskJournal({ chatId, task, message, groups, onBack }: {
  chatId: string;
  task: LibraryTask;
  message: Message;
  groups: MessageGroup[];
  onBack: () => void;
}) {
  const allResults = useTaskResults();
  const draft = useAssignmentDraft(message.id);
  const [confirm, setConfirm] = useState(false);
  const [checkedAt, setCheckedAt] = useState(Date.now);
  const base = `/chat/${chatId}`;
  const records = message.toSelf
    ? allResults.filter((item) => item.assignment === message.id).map((item) => ({
        number: item.record, date: item.savedAt ? journalDate(new Date(item.savedAt)) : item.info.date, href: `${base}/result/${item.id}`,
      }))
    : assignmentMessages(groups, message.id).reverse().map((item) => ({
        number: item.record, date: item.createdAt ? journalDate(new Date(item.createdAt)) : item.time, href: item.buttons?.[0]?.href,
      }));
  const rule = message.taskOptions?.permanent;
  const end = assignmentEnd(message);
  const endAt = end?.getTime();
  useEffect(() => {
    if (!endAt) return;
    const remaining = endAt - Date.now();
    if (remaining <= 0) {
      if (checkedAt < endAt) setCheckedAt(Date.now());
    } else {
      const timer = window.setTimeout(() => setCheckedAt(Date.now()), Math.min(remaining, 60_000));
      return () => window.clearTimeout(timer);
    }
  }, [endAt, checkedAt]);
  const status = journalStatus(message, records.length, Math.max(checkedAt, Date.now()));
  const canResume = message.assignmentClosed && !journalStatus({ ...message, assignmentClosed: false }, records.length);
  const progress = journalProgress(message, records.length);

  return (
    <section className="test-settings">
      <TestHeader test={task} kind="task" client={{}} status="Журнал задания" onBack={onBack} />
      <div className="test-settings__scroll task-journal">
        <section className="ts-card task-journal__summary" aria-label="Сведения о задании">
          <div className="task-journal__stat">
            <IconRepeat aria-hidden="true" />
            <strong>{progress}</strong>
            <span className="task-journal__status">{status || 'Активно'}</span>
          </div>
          {rule?.limit && <progress className="task-journal__progress" aria-label={progress} value={records.length} max={rule.limit} />}
          {end && <span className="task-journal__date"><IconCalendar aria-hidden="true" />До {journalDate(end)}, {end.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}</span>}
          {message.toSelf && draft && (!status || canResume) && <p className="task-hint">У вас есть незавершённая запись</p>}
          {!message.toSelf && (
            <button type="button" className="task-journal__manage" onClick={() => navigate(`${base}/sent/${message.id}`)}>Настройки назначения</button>
          )}
          {canResume && (
            <button type="button" className="task-journal__manage" onClick={() => setAssignmentClosed(chatId, message.id, false)}>Возобновить приём записей</button>
          )}
          {!status && (
            <button type="button" className="task-journal__manage" onClick={() => setConfirm(true)}>Завершить приём записей</button>
          )}
        </section>

        <section aria-labelledby="task-journal-records">
          <h2 className="task-journal__heading" id="task-journal-records">Записи</h2>
          {records.length ? (
            <ul className="ts-card task-journal__records">
              {records.map(({ number, date, href }) => (
                <li key={number}>
                  <button type="button" disabled={!href} onClick={() => href && navigate(href)}>
                    <span>Запись №{number}</span><span>{date}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : <EmptyState icon={<IconTabPractices />} title="Записей пока нет" />}
        </section>
      </div>
      {message.toSelf && !status && (
        <div className="test-settings__cta">
          <button type="button" className="test-settings__cta-button" onClick={() => navigate(`${base}/entry/${message.id}`)}>
            {draft ? 'Продолжить черновик' : 'Новая запись'}
          </button>
        </div>
      )}
      {confirm && (
        <ConfirmSheet title="Завершить приём записей?" text="Сохранённые записи останутся в журнале."
          confirm="Завершить" cancel="Назад" onClose={() => setConfirm(false)} onConfirm={() => {
            setAssignmentClosed(chatId, message.id, true);
            setConfirm(false);
          }} />
      )}
    </section>
  );
}
