import { materialCover } from '../../utils/materialArt';
import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Badge } from '../Badge/Badge';
import { chipGreen } from '../Chip/collectionPaint';
import { Chip } from '../Chip/Chip';
import { ChatEmpty } from '../EmptyState/ChatEmpty';
import { SwipePager } from '../SwipePager/SwipePager';
import { ChatActivityCard } from './ChatActivityCard';
import { StatusRow } from './StatusRow';
import { findClientResult } from '../../data/clientResults';
import { findClientTaskResult } from '../../data/clientTaskResults';
import { CLIENT_CHAT, itemsWithStatus, useClientData } from '../../data/clientStore';
import { clientResultId } from '../../data/resultLinks';
import { findLibraryTask, LIBRARY } from '../../data/library';
import { taskApproachLabel } from '../../data/libraryMeta';
import { useTaskResult, useTaskResults } from '../../data/selfTask';
import { useMessages } from '../../data/chatStore';
import { assignmentMessages, journalDate, journalProgress, journalStatus, taskAssignments } from '../../data/taskJournal';
import { navigate } from '../../router';
import { useSelfResults } from '../../data/selfTest';
import { isWhiteBackground } from '../../utils/appearance';
import type { PsyTest, TestStatus } from '../../data/tests';
import { centerChips } from '../../utils/centerChips';
import { followChips, type PositionVia } from '../../utils/followChips';
import './ChatTests.css';

/** Что показать, когда во вкладке ничего нет: что именно пусто и что делать дальше */
interface EmptyConfig {
  kind: 'test' | 'task';
  title: string;
  text: string;
}

interface SectionConfig {
  status: TestStatus;
  title: string;
  empty: string;
}

const TEST_SECTIONS: SectionConfig[] = [
  { status: 'sent', title: 'Отправлены', empty: 'Нет тестов, ожидающих ответа' },
  { status: 'done', title: 'Завершены', empty: 'Нет завершённых тестов' },
];

const TASK_SECTIONS: SectionConfig[] = [
  { status: 'sent', title: 'Отправлены', empty: 'Нет заданий, ожидающих ответа' },
  { status: 'permanent', title: 'Активные', empty: 'Нет назначенных заданий' },
  { status: 'done', title: 'Завершены', empty: 'Нет завершённых заданий' },
];

/** Выполненное задание: дата берётся из результата (у записи постоянного задания добавлен её номер) */
function DoneTaskRow({ item, onOpen, catalog = isWhiteBackground() }: { item: PsyTest; onOpen: (id: string) => void; catalog?: boolean }) {
  const resultId = item.id;
  const own = useTaskResult(resultId);
  const result = own ?? findClientTaskResult(resultId);
  const date = result?.info.date ?? item.date;
  const task = findLibraryTask(result?.taskId, own?.variant);
  if (catalog) {
    return <ChatActivityCard item={item} kind="task" cover={materialCover(task)} date={date}
      badge={task && taskApproachLabel(task.id)} description={task?.catalogDescription ?? task?.description}
      details={result?.record ? `Запись № ${result.record}` : undefined} onOpen={() => onOpen(resultId)} />;
  }
  return (
    <StatusRow
      item={item}
      description={task?.description}
      facts={result?.record ? `Запись № ${result.record}` : 'Выполнено'} time={date}
      onOpen={() => onOpen(resultId)}
    />
  );
}

/** Собственные результаты в чате «Избранное». */
function CompletedList({ items, empty, renderCard }: {
  items: PsyTest[];
  empty: EmptyConfig;
  renderCard: (item: PsyTest) => ReactNode;
}) {
  if (items.length === 0) {
    return <div className="chat-empty-scroll"><ChatEmpty scene={empty.kind} title={empty.title} text={empty.text} /></div>;
  }
  return (
    <div className="chat-tests">
      <section className="chat-tests__section">
        <div className="chat-tests__heading">
          <h2 className="chat-tests__title">Завершённые</h2>
          <Badge count={items.length} variant="neutral" />
        </div>
        <ul className={isWhiteBackground() ? 'chat-tests__catalog catalog-cards' : 'chat-tests__list'}
          data-list-size={isWhiteBackground() ? undefined : 'medium'}>{items.map(renderCard)}</ul>
      </section>
    </div>
  );
}

/** Отправленные материалы клиента: отдельная прокручиваемая страница для каждого статуса. */
function ChatActivityList({ empty, items, renderCard }: {
  empty: EmptyConfig;
  items: PsyTest[];
  renderCard: (item: PsyTest) => ReactNode;
}) {
  const statuses = useRef<HTMLDivElement>(null);
  const [filter, setFilter] = useState<TestStatus | null>(null);
  const isTest = empty.kind === 'test';
  const sections = (isTest ? TEST_SECTIONS : TASK_SECTIONS)
    .map((section) => ({ ...section, items: items.filter((item) => item.status === section.status) }));
  const index = Math.max(0, sections.findIndex((section) => filter === null ? section.items.length > 0 : section.status === filter));
  const hasItems = items.length > 0;
  const chipPosition = useRef(index);
  const moveStatusPill = useCallback((position: number, via?: PositionVia) => {
    chipPosition.current = position;
    const row = statuses.current;
    if (!row) return;
    followChips(row.querySelectorAll<HTMLButtonElement>('.chip'), position, via);
    centerChips(row, position, '.chip', via);
  }, []);

  useLayoutEffect(() => {
    const row = statuses.current;
    if (!row) return;
    const place = () => moveStatusPill(chipPosition.current);
    place();
    const resize = new ResizeObserver(place);
    row.querySelectorAll('.chip').forEach((chip) => resize.observe(chip));
    resize.observe(row);
    return () => resize.disconnect();
  }, [hasItems, moveStatusPill]);

  if (!hasItems) {
    return <div className="chat-empty-scroll"><ChatEmpty scene={empty.kind} title={empty.title} text={empty.text} /></div>;
  }

  const pages = sections.map(({ status, items, empty }) => ({
    key: status,
    node: (
      <div className="chat-tests__status-page">
        {items.length === 0 ? <ChatEmpty scene={isTest ? 'test' : 'task'} title={empty} /> : (
          <ul className="chat-tests__catalog catalog-cards">{items.map(renderCard)}</ul>
        )}
      </div>
    ),
  }));

  return (
    <div className="chat-tests chat-tests--catalog">
      <div ref={statuses} className="screen-header__chips chat-tests__filters" role="group" aria-label={isTest ? 'Статусы опросников' : 'Статусы заданий'} data-hscroll>
        <span className="chips-pill" aria-hidden="true" />
        {sections.map(({ status, items, title }, position) => (
          <Chip key={status} follow paint={isWhiteBackground() ? chipGreen : undefined} active={index === position} count={items.length} onClick={() => setFilter(status)}>{title}</Chip>
        ))}
      </div>
      <SwipePager nested index={index} pages={pages} onIndexChange={(next) => setFilter(sections[next].status)} onPosition={moveStatusPill} />
    </div>
  );
}

interface TabProps {
  onCardMenu: (id: string, opener: HTMLButtonElement) => void;
  /** Отмеченные карточки (null — выбора нет) и отметка карточки */
  selected?: string[] | null;
  onPick?: (id: string) => void;
  /** Напомнить клиенту о том, что ждёт ответа */
  onRemind?: (items: PsyTest[]) => void;
}

/** Вкладка «Опросники» в открытом чате: отправленный тест открывает его настройку, пройденный — результат клиента */
export function ChatTests({
  hasData,
  onCardMenu,
  onOpenTest,
  onOpenResult,
  selected,
  onPick,
  onRemind,
}: TabProps & {
  hasData: boolean;
  onOpenTest?: (id: string) => void;
  onOpenResult?: (id: string) => void;
}) {
  const data = useClientData();
  return (
    <ChatActivityList
      items={hasData ? itemsWithStatus(data, 'test') : []}
      empty={{ kind: 'test', title: 'Тесты ещё не отправлялись', text: 'Отправьте тест из раздела «Диагностика» — он появится здесь.' }}
      renderCard={(item) => {
        const test = LIBRARY.find((entry) => entry.id === item.id);
        const done = item.status === 'done';
        const result = done ? findClientResult(clientResultId(CLIENT_CHAT, item.id))?.data : undefined;
        return (
          <ChatActivityCard
            key={item.id}
            kind="test"
            item={item}
            cover={materialCover(test)}
            badge={test?.abbr}
            date={item.fullDate || result?.info.date || item.date}
            result={result}
            description={test?.catalogDescription ?? test?.description}
            onOpen={() => done ? onOpenResult?.(item.id) : onOpenTest?.(item.id)}
            onMenu={onCardMenu}
            onRemind={!done && onRemind ? () => onRemind([item]) : undefined}
            selecting={Boolean(selected)}
            selected={selected?.includes(item.id)}
            onPick={onPick}
          />
        );
      }}
    />
  );
}

/** Вкладка «Опросники» в чате «Избранное»: тесты, которые психолог прошёл сам, новые сверху */
export function SelfTests({ onOpen }: { onOpen: (resultId: string) => void }) {
  const results = useSelfResults();
  const items = results.flatMap<PsyTest>((r) => {
    const test = LIBRARY.find((t) => t.id === r.testId);
    // id карточки — id результата: по нему открывается заключение
    return test ? [{ id: r.id, title: test.title, description: test.description, date: r.date, status: 'done', icon: test.icon, tint: test.tint }] : [];
  });
  return (
    <CompletedList
      items={items}
      empty={{ kind: 'test', title: 'Пройденных тестов пока нет', text: 'Тесты, которые вы пройдёте сами, будут храниться здесь.' }}
      renderCard={(item) => {
        const result = results.find((r) => r.id === item.id);
        const date = result?.data?.info.date ?? item.date;
        const test = LIBRARY.find((entry) => entry.id === result?.testId);
        return isWhiteBackground()
          ? <ChatActivityCard key={item.id} item={item} kind="test" cover={materialCover(test)} badge={test?.abbr}
              description={test?.catalogDescription} date={date} dateLabel="Пройден" onOpen={() => onOpen(item.id)} />
          : <StatusRow key={item.id} item={item} facts="Пройден" time={date} badgeLabel="Пройден" onOpen={(t) => onOpen(t.id)} />;
      }}
    />
  );
}

function useTaskAssignments(chatId: string) {
  const groups = useMessages(chatId);
  const ownResults = useTaskResults();
  return taskAssignments(groups).flatMap((message) => {
    const task = findLibraryTask(message.task);
    if (!task) return [];
    const count = message.toSelf ? ownResults.filter((item) => item.assignment === message.id).length : assignmentMessages(groups, message.id).length;
    const status = journalStatus(message, count);
    const item: PsyTest = {
      id: `journal-${message.id}`,
      title: task.title,
      description: task.catalogDescription ?? task.description,
      status: status ? 'done' : 'permanent',
      date: message.createdAt ? journalDate(new Date(message.createdAt)) : '',
      icon: task.icon,
      tint: task.tint,
    };
    return [{ item, task, message, details: status ? `${journalProgress(message, count)} · ${status}` : journalProgress(message, count) }];
  });
}

function AssignmentCard({ entry, chatId }: { entry: ReturnType<typeof useTaskAssignments>[number]; chatId: string }) {
  const { item, task, message, details } = entry;
  return <ChatActivityCard item={item} kind="task" cover={materialCover(task)} badge={taskApproachLabel(task.id)} dateLabel="Назначено" details={details}
    onOpen={() => navigate(`/chat/${chatId}/journal/${message.id}`)} />;
}

/**
 * Вкладка «Задания» в открытом чате: отправленное задание открывает его настройку, выполненное — результат клиента.
 * Постоянное задание стоит в своём разделе с числом записей, а каждая новая запись клиента появляется среди завершённых
 * отдельной карточкой: её можно открыть и посмотреть.
 */
export function ChatTasks({
  chatId,
  hasData,
  onCardMenu,
  onOpenTask,
  onOpenResult,
  selected,
  onPick,
  onRemind,
}: TabProps & {
  chatId: string;
  hasData: boolean;
  onOpenTask?: (id: string) => void;
  onOpenResult?: (id: string) => void;
}) {
  const data = useClientData();
  const assignments = useTaskAssignments(chatId);
  const backed = new Set(assignments.map(({ task }) => task.id));
  const legacy = hasData ? itemsWithStatus(data, 'task').filter((item) => item.status !== 'permanent' || !backed.has(item.id)) : [];
  return (
    <ChatActivityList
      items={[...assignments.map(({ item }) => item), ...legacy]}
      empty={{ kind: 'task', title: 'Заданий пока нет', text: 'Отправьте задание из раздела «Задания» — оно появится здесь.' }}
      renderCard={(item) => {
        const assignment = assignments.find((entry) => entry.item.id === item.id);
        if (assignment) return <AssignmentCard key={item.id} entry={assignment} chatId={chatId} />;
        const done = item.status === 'done';
        const result = done ? findClientTaskResult(clientResultId(CLIENT_CHAT, item.id)) : undefined;
        const taskId = item.record?.taskId ?? item.id;
        const task = findLibraryTask(taskId);
        const details = item.record ? `Запись № ${item.record.number}` : item.records && item.description;
        return (
          <ChatActivityCard
            key={item.id}
            kind="task"
            item={item}
            cover={materialCover(task)}
            badge={taskApproachLabel(taskId)}
            date={result?.info.date ?? item.records?.since ?? item.fullDate ?? item.date}
            description={task?.catalogDescription ?? task?.description}
            details={details}
            onOpen={() => done ? onOpenResult?.(item.id) : onOpenTask?.(item.id)}
            onMenu={onCardMenu}
            onRemind={item.status === 'sent' && onRemind ? () => onRemind([item]) : undefined}
            selecting={Boolean(selected)}
            selected={selected?.includes(item.id)}
            onPick={onPick}
          />
        );
      }}
    />
  );
}

/** Вкладка «Задания» в чате «Избранное»: задания, которые психолог выполнил сам, новые сверху */
export function SelfTasks({ chatId, onOpen }: { chatId: string; onOpen: (resultId: string) => void }) {
  const results = useTaskResults();
  const assignments = useTaskAssignments(chatId);
  const items = results.flatMap<PsyTest>((r) => {
    const task = findLibraryTask(r.taskId, r.variant);
    // id карточки — id результата: по нему открывается экран результата
    return task
      ? [{ id: r.id, title: task.title, description: r.record ? `Запись ${r.record}` : task.description, date: r.date, status: 'done', icon: task.icon, tint: task.tint }]
      : [];
  });
  if (assignments.length) {
    return (
      <ChatActivityList items={[...assignments.map(({ item }) => item), ...items]}
        empty={{ kind: 'task', title: 'Нет заданий', text: 'Отправьте задание себе, чтобы начать.' }}
        renderCard={(item) => {
          const assignment = assignments.find((entry) => entry.item.id === item.id);
          if (assignment) return <AssignmentCard key={item.id} entry={assignment} chatId={chatId} />;
          return <DoneTaskRow catalog key={item.id} item={item} onOpen={onOpen} />;
        }} />
    );
  }
  return (
    <CompletedList
      items={items}
      empty={{ kind: 'task', title: 'Выполненных заданий пока нет', text: 'Задания, которые вы выполните сами, будут храниться здесь.' }}
      renderCard={(item) => <DoneTaskRow key={item.id} item={item} onOpen={onOpen} />}
    />
  );
}
