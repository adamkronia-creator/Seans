import { lazy, Suspense, useState } from 'react';
import { TabBar, type TabId } from '../../components/TabBar/TabBar';
import { TaskResult } from '../../components/TestSettings/TaskResultLazy';
import { TaskSettings } from '../../components/TestSettings/TaskSettingsLazy';
import { ScreenSkeleton } from '../../components/Skeleton/Skeleton';
import { TestSettings } from '../../components/TestSettings/TestSettingsLazy';
import type { LibraryTask, LibraryTest } from '../../data/library';
import { isTaskResultId, useAssignmentRecords } from '../../data/selfTask';
import { useMessages } from '../../data/chatStore';
import { findLibraryTask, LIBRARY } from '../../data/library';
import { goBack } from '../../router';
import { journalStatus } from '../../data/taskJournal';
import { ActivityHeader } from '../../components/TestSettings/ActivityHeader';
import { TaskJournal } from '../../components/TestSettings/TaskJournal';
import './ChatPage.css';

const TestResult = lazy(() => import('../../components/TestSettings/TestResult').then(m => ({ default: m.TestResult })));

/*
 * Экраны, которые открываются из чата поверх него (настройка теста или задания, результат). Это отдельные экраны-слои, как и сам чат:
 * жест «назад» тянет такой экран вправо, и под ним остаётся чат ровно в том месте, где его оставили.
 * Шапку и вкладки чата они заменяют своими; снизу нижняя панель приложения, как у вкладки «Тесты».
 */

interface ChatTestScreenProps {
  chatId: string;
  test: LibraryTest;
  onAppTabChange: (id: TabId) => void;
}

/** Настройка теста внутри чата: тест можно отправить собеседнику (адрес /chat/<чат>/tests/<тест>) */
export function ChatTestScreen({ chatId, test, onAppTabChange }: ChatTestScreenProps) {
  return (
    <section className="chat">
      <TestSettings test={test} chatId={chatId} onBack={() => goBack(`/chat/${chatId}`)} />
      <TabBar active="messages" onChange={onAppTabChange} />
    </section>
  );
}

interface ChatSentTestScreenProps {
  chatId: string;
  messageId: string;
  onAppTabChange: (id: TabId) => void;
  activeTab?: 'tasks' | 'messages';
}

/** Настройки отправленного клиенту теста или задания: тот же экран, только для просмотра, с водяным знаком (адрес /chat/<чат>/sent/<сообщение>) */
export function ChatSentTestScreen({ chatId, messageId, onAppTabChange, activeTab = 'messages' }: ChatSentTestScreenProps) {
  const groups = useMessages(chatId);
  const message = groups.flatMap((g) => g.messages).find((m) => m.id === messageId);
  const test = message?.test ? LIBRARY.find((t) => t.id === message.test) : undefined;
  const task = message?.task ? findLibraryTask(message.task) : undefined;
  const incomingTask = (message?.toSelf || (message?.from === 'them' && message.taskOptions)) && !message.taskOptions?.permanent;
  const onBack = () => goBack(activeTab === 'tasks' ? `/tasks/journal/${messageId}` : `/chat/${chatId}`);
  return (
    <section className="chat">
      {message && task ? (
        <TaskSettings task={task} chatId={chatId} sent={incomingTask ? undefined : message} incoming={incomingTask ? message : undefined} onBack={onBack} />
      ) : message && test ? (
        <TestSettings test={test} chatId={chatId} sent={message} onBack={onBack} />
      ) : (
        <>
          <ActivityHeader title="Сообщение" subtitle="Недоступно" onBack={onBack} />
          <p className="chat__empty">Сообщение удалено</p>
        </>
      )}
      <TabBar active={activeTab} onChange={onAppTabChange} />
    </section>
  );
}

export function ChatJournalScreen({ chatId, messageId, entry, onAppTabChange, activeTab = 'messages' }: ChatSentTestScreenProps & { entry: boolean }) {
  const groups = useMessages(chatId);
  const message = groups.flatMap((group) => group.messages).find((item) => item.id === messageId);
  const task = findLibraryTask(message?.task);
  const count = useAssignmentRecords(message?.toSelf ? messageId : '');
  const routeBase = activeTab === 'tasks' ? '/tasks' : `/chat/${chatId}`;
  const onBack = () => goBack(entry ? `${routeBase}/journal/${messageId}` : activeTab === 'tasks' ? '/tasks/' : routeBase);
  const [canEnter] = useState(() => Boolean(entry && message?.toSelf && !journalStatus(message, count)));
  return (
    <section className="chat">
      {task && message?.taskOptions?.permanent ? canEnter
        ? <TaskSettings task={task} chatId={chatId} incoming={message} onBack={onBack} />
        : <TaskJournal chatId={chatId} routeBase={routeBase} task={task} message={message} groups={groups} onBack={onBack} />
        : <>
          <ActivityHeader title="Назначение" subtitle="Недоступно" onBack={onBack} />
          <p className="chat__empty">Назначение недоступно</p>
        </>}
      <TabBar active={activeTab} onChange={onAppTabChange} />
    </section>
  );
}

interface ChatTaskScreenProps {
  chatId: string;
  task: LibraryTask;
  onAppTabChange: (id: TabId) => void;
}

/** Настройка задания внутри чата: задание можно отправить собеседнику (адрес /chat/<чат>/tasks/<задание>) */
export function ChatTaskScreen({ chatId, task, onAppTabChange }: ChatTaskScreenProps) {
  return (
    <section className="chat">
      <TaskSettings task={task} chatId={chatId} onBack={() => goBack(`/chat/${chatId}`)} />
      <TabBar active="messages" onChange={onAppTabChange} />
    </section>
  );
}

interface ChatResultScreenProps {
  chatId: string;
  resultId: string;
  onAppTabChange: (id: TabId) => void;
  activeTab?: 'tasks' | 'messages';
}

/** Результат теста или задания: своего прохождения или клиента (адрес /chat/<чат>/result/<результат>) */
export function ChatResultScreen({ chatId, resultId, onAppTabChange, activeTab = 'messages' }: ChatResultScreenProps) {
  const onBack = () => goBack(activeTab === 'tasks' ? '/tasks/' : `/chat/${chatId}`);
  return (
    <section className="chat">
      {isTaskResultId(resultId) ? (
        <TaskResult resultId={resultId} onBack={onBack} />
      ) : (
        <Suspense fallback={<ScreenSkeleton />}>
          <TestResult resultId={resultId} onBack={onBack} />
        </Suspense>
      )}
      <TabBar active={activeTab} onChange={onAppTabChange} />
    </section>
  );
}
