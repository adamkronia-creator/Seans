import { lazy, memo } from 'react';
import { type CaseKind, type StandardTab } from '../../data/chatTabs';
import type { PsyTest } from '../../data/tests';
import { findClientTaskResult } from '../../data/clientTaskResults';
import { clientResultId, clientResultPath } from '../../data/resultLinks';
import { hasTaskSettings } from '../../data/taskValues';
import { navigate } from '../../router';

// Переписка открывается без бланков, расчётов и шкал. Их подключают только вкладки с результатами.
const loadActivities = () => import('../../components/ChatTests/ChatTests');
const ChatTests = lazy(() => loadActivities().then(m => ({ default: m.ChatTests })));
const ChatTasks = lazy(() => loadActivities().then(m => ({ default: m.ChatTasks })));
const SelfTests = lazy(() => loadActivities().then(m => ({ default: m.SelfTests })));
const SelfTasks = lazy(() => loadActivities().then(m => ({ default: m.SelfTasks })));
const ChatHistory = lazy(() => import('../../components/ChatHistory/ChatHistory').then(m => ({ default: m.ChatHistory })));

interface SectionPageProps {
  id: Exclude<StandardTab, 'messages' | CaseKind>;
  chatId: string;
  /** Чат «Избранное»: вместо тестов клиента показываются свои */
  favorites: boolean;
  hasClientData: boolean;
  /** Выбранные карточки заметок или сведений (null — выбора нет) и отметка карточки */
  picked: string[] | null;
  onPick: (id: string) => void;
  onCardMenu: (id: string, opener: HTMLButtonElement) => void;
  /** Напомнить клиенту о тестах или заданиях, которые ждут ответа */
  onRemind: (kind: 'test' | 'task', items: PsyTest[]) => void;
}

export const SectionPage = memo(function SectionPage({ id, chatId, favorites, hasClientData, picked, onPick, onCardMenu, onRemind }: SectionPageProps) {
  return (
    <>
      {id === 'tests' &&
        (favorites ? (
          <SelfTests onOpen={(resultId) => navigate(`/chat/${chatId}/result/${resultId}`)} />
        ) : (
          <ChatTests
            selected={picked}
            onPick={onPick}
            onCardMenu={onCardMenu}
            onRemind={(items) => onRemind('test', items)}
            hasData={hasClientData}
            onOpenTest={(testId) => navigate(`/chat/${chatId}/tests/${testId}`)}
            onOpenResult={(resultId) => navigate(clientResultPath(chatId, resultId))}
          />
        ))}
      {id === 'tasks' &&
        (favorites ? (
          <SelfTasks chatId={chatId} onOpen={(resultId) => navigate(`/chat/${chatId}/result/${resultId}`)} />
        ) : (
          <ChatTasks
            chatId={chatId}
            selected={picked}
            onPick={onPick}
            onCardMenu={onCardMenu}
            onRemind={(items) => onRemind('task', items)}
            hasData={hasClientData}
            onOpenTask={(taskId) => hasTaskSettings(taskId) && navigate(`/chat/${chatId}/tasks/${taskId}`)}
            onOpenResult={(taskId) => findClientTaskResult(clientResultId(chatId, taskId)) && navigate(clientResultPath(chatId, taskId))}
          />
        ))}
      {id === 'library' && <ChatHistory chatId={chatId} hasData={hasClientData} />}
    </>
  );
});
