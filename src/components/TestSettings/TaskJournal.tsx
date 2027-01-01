import { Button } from '../Controls/Button';
import { MaterialCover } from './MaterialCover';
import { usePanelMotion } from './DocumentMotion';
import { DockHandle } from '../TabBar/DockHandle';
import { TestWallpaper } from './TestWallpaper';
import './TestDocument.css';
import { useEffect, useState } from 'react';
import IconRepeat from '../../assets/icons/solar/restart.svg?react';
import IconInfo from '../../assets/icons/solar/info-circle.svg?react';
import IconCalendar from '../../assets/icons/solar/calendar.svg?react';
import IconAdd from '../../assets/icons/solar/add-circle.svg?react';
import IconRecord from '../../assets/icons/solar/clipboard-text.svg?react';
import IconDraft from '../../assets/icons/solar/pen-new-round.svg?react';
import IconStop from '../../assets/icons/solar/close-circle.svg?react';
import IconSettings from '../../assets/icons/solar/settings.svg?react';
import { Toast } from '../Toast/Toast';
import { useToast } from '../Toast/useToast';
import { ConfirmSheet } from '../Frame/Frame';
import { SettingsLinkRow } from './SettingsMaterials';
import { SettingsPanel } from './SettingsPanels';
import { TestHeader } from './TestHeader';
import { setAssignmentClosed } from '../../data/chatStore';
import type { LibraryTask } from '../../data/library';
import type { Message, MessageGroup } from '../../data/messages';
import { useAssignmentDraft, useTaskResults } from '../../data/selfTask';
import { assignmentEnd, assignmentMessages, journalDate, journalProgress, journalStatus } from '../../data/taskJournal';
import { navigate } from '../../router';
import './TestSettings.pm.css';
import './TaskJournal.css';

export function TaskJournal({ chatId, routeBase, task, message, groups, onBack }: {
  chatId: string;
  routeBase: string;
  task: LibraryTask;
  message: Message;
  groups: MessageGroup[];
  onBack: () => void;
}) {
  const journal = usePanelMotion<HTMLDivElement>();
  const allResults = useTaskResults();
  const draft = useAssignmentDraft(message.id);
  const [confirm, setConfirm] = useState(false);
  const [checkedAt, setCheckedAt] = useState(Date.now);
  const base = routeBase;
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

  const openSettings = () => navigate(`${base}/sent/${message.id}`);
  const [notice, notify] = useToast();
  const changeStatus = (closed: boolean) => {
    if (!setAssignmentClosed(chatId, message.id, closed)) notify('Не удалось сохранить статус журнала');
  };

  let primary;
  if (message.toSelf && !status) {
    primary = {
      Icon: draft ? IconDraft : IconAdd,
      label: draft ? 'Продолжить черновик' : 'Новая запись',
      run: () => navigate(`${base}/entry/${message.id}`),
    };
  } else if (canResume) {
    primary = { Icon: IconRepeat, label: 'Возобновить приём записей', run: () => changeStatus(false) };
  } else if (!message.toSelf) {
    primary = { Icon: IconSettings, label: 'Настройки назначения', run: openSettings };
  }

  return (
    <section className="test-settings test-settings--compact test-document task-document">
      <TestWallpaper testId={task.variantBaseId ?? task.id} />
      <TestHeader test={task} kind="task" client={{}} status="Журнал задания" onBack={onBack} />
      <div ref={journal} className="test-settings__scroll task-journal">
        <MaterialCover item={task} />
        <SettingsPanel title="Сведения о журнале">
          <ul className="ts-rows ts-info-rows">
            <li className="ts-row ts-row--info">
              <IconInfo className="ts-row__icon" aria-hidden="true" />
              <span className="ts-row__label">Статус</span>
              <span className="ts-row__value">{status || 'Активно'}</span>
            </li>
            <li className="ts-row">
              <IconRecord className="ts-row__icon" aria-hidden="true" />
              <span className="ts-row__text task-journal__progress-row">
                <span className="ts-row__label">{progress}</span>
                {rule?.limit && <progress className="task-journal__progress" aria-label={progress} value={records.length} max={rule.limit} />}
              </span>
            </li>
            {end && (
              <li className="ts-row ts-row--info">
                <IconCalendar className="ts-row__icon" aria-hidden="true" />
                <span className="ts-row__label">Записи до</span>
                <span className="ts-row__value">{journalDate(end)}, {end.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}</span>
              </li>
            )}
          </ul>
        </SettingsPanel>

        {(!status || (!message.toSelf && canResume)) && (
          <ul className="tf-entry-panel ts-materials task-settings__materials" data-diary>
            {!status && <SettingsLinkRow Icon={IconStop} label="Завершить приём записей" onOpen={() => setConfirm(true)} />}
            {!message.toSelf && canResume && <SettingsLinkRow Icon={IconSettings} label="Настройки назначения" onOpen={openSettings} />}
          </ul>
        )}

        <SettingsPanel title="Записи">
          {records.length ? (
            <ul className="ts-materials task-journal__records">
              {records.map(({ number, date, href }) => (
                <SettingsLinkRow key={number} Icon={IconRecord} label={`Запись №${number}`} hint={date} onOpen={href ? () => navigate(href) : undefined} />
              ))}
            </ul>
          ) : (
            <div className="ts-row task-journal__empty" role="status">
              <IconRecord className="ts-row__icon" aria-hidden="true" />
              <span className="ts-row__label">Записей пока нет</span>
            </div>
          )}
        </SettingsPanel>
      </div>
      {primary && (
        <div className="test-settings__cta test-settings__cta--capsule">
          <DockHandle />
          <Button className="test-settings__cta-button task-journal__cta" onClick={primary.run}>
            <primary.Icon aria-hidden="true" />
            {primary.label}
          </Button>
        </div>
      )}
      {notice && <Toast text={notice} />}
      {confirm && (
        <ConfirmSheet title="Завершить приём записей?" text="Сохранённые записи останутся в журнале."
          confirm="Завершить" cancel="Назад" onClose={() => setConfirm(false)} onConfirm={() => {
            changeStatus(true);
            setConfirm(false);
          }} />
      )}
    </section>
  );
}
