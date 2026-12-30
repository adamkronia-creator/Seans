import type React from 'react';
import { memo, useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ProseText } from '../Prose/ProseText';
import { Chip } from '../Chip/Chip';
import { chipGreen } from '../Chip/collectionPaint';
import { isWhiteBackground } from '../../utils/appearance';
import { ChatEmpty } from '../EmptyState/ChatEmpty';
import { EditSheet } from '../EditSheet/EditSheet';
import { QuickEdit } from '../QuickEdit/QuickEdit';
import { SwipePager } from '../SwipePager/SwipePager';
import {
  IconCaseEdit,
  IconChevron,
} from '../icons';
import markerPending from '../../assets/icons/history/pending.svg';
import markerTest from '../../assets/icons/history/test.svg';
import markerTask from '../../assets/icons/history/task.svg';
import markerNote from '../../assets/icons/history/note.svg';
import markerInvite from '../../assets/icons/history/invite.svg';
import { Avatar } from '../Avatar/Avatar';
import { tabOptions, useChatTabs } from '../../data/chatTabs';
import { useChat } from '../../data/chatStore';
import { useAvatarSrc } from '../../data/profile';
import { CHATS } from '../../data/chats';
import { parseBlocks, RichBlocks } from '../../utils/richText';
import { useDoubleActivate } from '../../utils/useDoubleActivate';
import { clientResultId, clientResultPath, recordRef } from '../../data/resultLinks';
import { findClientResult } from '../../data/clientResults';
import { findClientTaskResult } from '../../data/clientTaskResults';
import { ScaleList } from './ScaleList';
import { navigate } from '../../router';
import { centerChips } from '../../utils/centerChips';
import { useChipsDrag } from '../../utils/tabNav';
import { followChips, type PositionVia } from '../../utils/followChips';
import { ScrollHost } from '../ScrollHost/ScrollHost';
import { paragraphsToText, textToParagraphs } from '../../data/case';
import {
  countOf,
  doneCount,
  historyEvents,
  setComment,
  updateNote,
  updateSessionText,
  useClientData,
  type HistoryEvent,
  type HistoryFilter,
} from '../../data/clientStore';
import './ChatHistory.css';

const FILTERS: { id: HistoryFilter; label: string }[] = [
  { id: 'all', label: 'Все' },
  { id: 'session', label: 'Сеансы' },
  { id: 'test', label: 'Тесты' },
  { id: 'task', label: 'Задания' },
  { id: 'note', label: 'Заметки' },
];

const maxim = CHATS.find((c) => c.id === 'maxim')!;

/** Значок события на рейке. У сеанса сохраняется его номер. */
function Marker({ event }: { event: HistoryEvent }) {
  if (event.kind === 'session') {
    return (
      <div className="hist-marker hist-marker--session">
        <span className="hist-marker__number">
          <span className="hist-marker__digit">{event.number}</span>
        </span>
      </div>
    );
  }
  const src = event.kind === 'invite' ? markerInvite
    : event.kind === 'note' ? markerNote
      : event.state !== 'done' ? markerPending
        : event.kind === 'test' ? markerTest : markerTask;
  return <img className="hist-marker hist-marker--asset" src={src} alt="" />;
}

function Card({ event, onEdit }: { event: HistoryEvent; onEdit: () => void }) {
  const [quick, setQuick] = useState(false);
  const title = event.kind === 'session' ? `Сеанс №${event.number}` : event.kind === 'note'
    ? event.title.replace(/^Заметка:\s*/i, '').replace(/^«(.*)»$/, '$1')
    : event.kind === 'task' ? event.title.replace(/^«(.*)»$/, '$1') : event.title;
  // Сеанс без текста: только название и дата
  const bare = 'paragraphs' in event && event.paragraphs.length === 0 && !quick;
  // Тест или задание, которое отправили или назначили вы: клиент его ещё не выполнил, комментировать и открывать нечего
  const outgoing = (event.kind === 'test' || event.kind === 'task') && event.state !== 'done';
  // Править можно все, кроме приглашения и отправленного: двойной клик/касание — быстрая правка текста или комментария
  // на месте, полный редактор открывает карандаш
  const editable = event.kind !== 'invite' && !outgoing;
  const doubleTap = useDoubleActivate(() => setQuick(true), editable && !quick);
  const saveQuick = (text: string) => {
    setQuick(false);
    if (event.kind === 'session') {
      if (text !== paragraphsToText(event.paragraphs)) updateSessionText(event.ref, textToParagraphs(text));
    } else if (event.kind === 'note') {
      if (text !== paragraphsToText(event.paragraphs)) updateNote(event.ref, { paragraphs: textToParagraphs(text) });
    } else if (event.kind !== 'invite') {
      if (text !== (event.comment ?? '')) setComment(event.id, text);
    }
  };
  // Выполненный клиентом тест или задание открывает его результат (у заданий он есть не у всех); у записи постоянного задания результат свой
  const resultRef = event.kind === 'task' && event.record ? recordRef(event.ref, event.record) : event.kind === 'test' || event.kind === 'task' ? event.ref : '';
  const resultPath =
    (event.kind === 'test' || (event.kind === 'task' && findClientTaskResult(clientResultId('maxim', resultRef)))) && event.state === 'done'
      ? clientResultPath('maxim', resultRef)
      : undefined;
  const scaleData = resultPath && event.kind === 'test' ? findClientResult(clientResultId('maxim', event.ref))?.data : undefined;
  return (
    <div className={`hist-card${bare ? ' hist-card--bare' : ''}`} {...doubleTap}>
      <div className="hist-card__top">
        <h3 className={`hist-card__title${event.kind === 'test' || event.kind === 'task' ? ' hist-card__title--single' : ''}`}>{title}</h3>
        {editable && (
          <button
            type="button"
            className="hist-card__edit"
            aria-label={event.kind === 'test' || event.kind === 'task' ? 'Комментарий' : 'Изменить текст'}
            onClick={onEdit}
          >
            <IconCaseEdit />
          </button>
        )}
      </div>
      <p className="hist-card__date">
        {event.date.split(' ').map((part) => (
          <span key={part}>{part}</span>
        ))}
        {event.kind === 'invite' && <span>{maxim.name.split(' ')[0]}</span>}
      </p>
      {'text' in event ? (
        <>
          <div
            className={`hist-card__event${resultPath ? ' hist-card__event--link' : ''}`}
            {...(resultPath
              ? { role: 'link', tabIndex: 0, onClick: () => navigate(resultPath), onKeyDown: (e: React.KeyboardEvent) => e.key === 'Enter' && navigate(resultPath) }
              : {})}
          >
            <p className="hist-card__text"><ProseText text={event.text} /></p>
            {editable && event.kind === 'task' && <IconChevron className="hist-card__chevron" />}
          </div>
          {resultPath && scaleData && scaleData.scales.length > 0 && <ScaleList data={scaleData} grouping={resultRef === '5pfq' ? 'factors' : 'main-extra'} onOpen={() => navigate(resultPath)} />}
          {editable && (
            <QuickEdit
              editing={quick}
              onCancel={() => setQuick(false)}
              onCommit={saveQuick}
            >
              {event.comment ? (
                <RichBlocks
                  blocks={parseBlocks(event.comment)}
                  textClass="hist-card__text hist-card__comment"
                />
              ) : (
                quick && (
                  <p className="hist-card__text hist-card__comment">
                    <br />
                  </p>
                )
              )}
            </QuickEdit>
          )}
        </>
      ) : (
        <QuickEdit
          editing={quick}
          className="hist-flow"
          onCancel={() => setQuick(false)}
          onCommit={saveQuick}
        >
          <RichBlocks blocks={parseBlocks(paragraphsToText(event.paragraphs))} textClass="hist-card__text" />
          {quick && event.paragraphs.length === 0 && (
            <p className="hist-card__text">
              <br />
            </p>
          )}
        </QuickEdit>
      )}
    </div>
  );
}

/**
 * События одного фильтра: страница пейджера со своей прокруткой. Как в переписке, свежее внизу и лента открывается на конце;
 * пока событий мало, они лежат у нижней панели. У каждого фильтра свой конец и своя прокрутка, поэтому при смене фильтра
 * ничего не сдвигается по вертикали: страницы только скользят вбок.
 */
const HistoryList = memo(function HistoryList({ events, onEdit }: { events: HistoryEvent[]; onEdit: (id: string) => void }) {
  const ownAvatar = useAvatarSrc();
  const clientAvatar = useChat(maxim.id)?.avatar ?? maxim.avatar;
  return (
    <ScrollHost className="chat-history" anchorEnd>
      <div className="hist-page">
        {events.length > 0 ? (
          <ol className="hist-timeline">
            {events.map((event, i) => {
              const hasNext = i < events.length - 1;
              const byClient = event.kind === 'invite' || ('state' in event && event.state === 'done');
              return (
                <li key={event.id} className={`hist-item hist-item--${event.kind}`}>
                  <div className="hist-rail">
                    <Marker event={event} />
                    <div className="hist-rail__avatars">
                      {event.kind === 'session' ? (
                        <>
                          <Avatar src={ownAvatar} alt="Вы" />
                          <Avatar src={clientAvatar} alt={maxim.name} />
                        </>
                      ) : (
                        <Avatar
                          src={byClient ? clientAvatar : ownAvatar}
                          alt={byClient ? maxim.name : 'Вы'}
                        />
                      )}
                    </div>
                    {hasNext && <span className="hist-item__line" aria-hidden="true" />}
                  </div>
                  <Card event={event} onEdit={() => onEdit(event.id)} />
                </li>
              );
            })}
          </ol>
        ) : (
          <ChatEmpty scene="history" title="Событий пока нет" text="Попробуйте выбрать другой раздел истории." />
        )}
      </div>
    </ScrollHost>
  );
});

/**
 * Вкладка «История взаимодействия»: чипсы под шапкой, лента событий с новыми записями внизу.
 * Ленты разных фильтров — страницы пейджера: их можно листать пальцем, как разделы чата, а чипсы идут следом.
 * Пейджер вложенный: с последней ленты (и с первой, если листать назад) тот же жест листает уже разделы чата.
 */
export function ChatHistory({ hasData, chatId }: { hasData: boolean; chatId: string }) {
  const [filter, setFilter] = useState<HistoryFilter>('all');
  // Пока страницы ведёт палец, чипс подсвечивает ту, что ближе к положению; отпустили — выбранный фильтр
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const row = useRef<HTMLDivElement>(null);
  const chipPosition = useRef(0);
  useChipsDrag(root);
  const data = useClientData();
  const tabs = useChatTabs(chatId);
  const noteTabs = useMemo(() => new Set<string>(tabs.order.filter(id =>
    tabOptions(tabs, id).kind === 'notes' && !tabs.hidden.includes(id))), [tabs]);
  const filters = useMemo(() => noteTabs.size ? FILTERS : FILTERS.filter(f => f.id !== 'note'), [noteTabs]);
  const events = useMemo(() => {
    if (!hasData) return [];
    const visible = new Set(data.notes.filter(note => noteTabs.has(note.tabId ?? 'notes')).map(note => note.id));
    return historyEvents(data).filter(event => event.kind !== 'note' || visible.has(event.ref));
  }, [hasData, data, noteTabs]);
  const editing = events.find((e) => e.id === editingId);

  // Число у каждого вида — прямо на чипсе: сеансы и заметки считаются, у тестов и заданий «выполнено / всего»
  const n = (value: number) => (hasData ? value : 0);
  const counts: Partial<Record<HistoryFilter, { value: number; total?: number }>> = {
    session: { value: n(countOf(data, 'session')) },
    test: { value: n(doneCount(data, 'test')), total: n(countOf(data, 'test')) },
    task: { value: n(doneCount(data, 'task')), total: n(countOf(data, 'task')) },
    note: { value: events.filter(event => event.kind === 'note').length },
  };

  const pages = useMemo(
    () =>
      filters.map(({ id }) => ({
        key: id,
        node: <HistoryList events={id === 'all' ? events : events.filter((e) => e.kind === id)} onEdit={setEditingId} />,
      })),
    [events, filters],
  );

  const index = Math.max(0, filters.findIndex(item => item.id === filter));
  const shown = dragIndex ?? index;

  const onDrag = useCallback((position: number | null) => {
    setDragIndex(position === null ? null : Math.round(Math.min(filters.length - 1, Math.max(0, position))));
  }, [filters]);

  const onPosition = useCallback((position: number, via?: PositionVia) => {
    chipPosition.current = position;
    const list = row.current;
    if (!list) return;
    followChips(list.querySelectorAll<HTMLElement>(':scope > .chip'), position, via);
    centerChips(list, position, '.chip', via);
  }, []);

  const hasEvents = events.length > 0;
  useLayoutEffect(() => {
    const list = row.current;
    if (!list) return;
    const place = () => onPosition(chipPosition.current);
    place();
    const resize = new ResizeObserver(place);
    resize.observe(list);
    list.querySelectorAll('.chip').forEach((chip) => resize.observe(chip));
    return () => resize.disconnect();
  }, [hasEvents, onPosition]);

  const chips = (
    <div ref={row} className="screen-header__chips hist-chips" role="group" aria-label="Фильтр событий" data-hscroll>
      <span className="chips-pill" aria-hidden="true" />
      {filters.map(({ id, label }, i) => {
        const c = counts[id];
        return (
          <Chip
            key={id}
            follow
            tone="chat"
            paint={isWhiteBackground() ? chipGreen : undefined}
            active={shown === i}
            count={c ? (c.total ?? c.value) : undefined}
            onClick={() => setFilter(id)}
            ariaLabel={c && c.total !== undefined ? `${label}: выполнено ${c.value} из ${c.total}` : c ? `${label}: ${c.value}` : label}
          >
            {label}
          </Chip>
        );
      })}
    </div>
  );

  return (
    <div ref={root} className="hist-host">
      {!hasEvents ? (
        // Событий нет совсем: подсказка вместо пустых лент и чипсов с нулями
        <div className="chat-empty-scroll"><ChatEmpty scene="history" title="История пока пуста" text="Здесь появятся сеансы, тесты, задания и заметки по этому клиенту." /></div>
      ) : (
        <>
          {chips}
          <SwipePager
            className="chat-history__pager"
            nested
            index={index}
            pages={pages}
            onIndexChange={(i) => setFilter(filters[i].id)}
            onPosition={onPosition}
            onDrag={onDrag}
          />
        </>
      )}

      {editing && (
        <EditSheet
          key={editing.id}
          heading={
            editing.kind === 'session'
              ? `Текст сеанса №${editing.number}`
              : editing.kind === 'note'
                ? 'Текст заметки'
                : 'Комментарий'
          }
          initial={{
            text:
              editing.kind === 'session' || editing.kind === 'note'
                ? paragraphsToText(editing.paragraphs)
                : editing.kind === 'invite'
                  ? ''
                  : (editing.comment ?? ''),
          }}
          textPlaceholder={
            editing.kind === 'session'
              ? 'Что произошло на сеансе'
              : 'Добавьте комментарий'
          }
          onClose={() => setEditingId(null)}
          onSave={({ text = '' }) => {
            if (editing.kind === 'session') updateSessionText(editing.ref, textToParagraphs(text));
            else if (editing.kind === 'note') updateNote(editing.ref, { paragraphs: textToParagraphs(text) });
            else if (editing.kind !== 'invite') setComment(editing.id, text);
            setEditingId(null);
          }}
        />
      )}
    </div>
  );
}
