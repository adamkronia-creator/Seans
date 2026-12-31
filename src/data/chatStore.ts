import { afterHistorySaved, saveDialogResult, session, savedHistory, persistDialogs, forgetDialog, forgetDialogResult } from './chatSession';
import { useSyncExternalStore } from 'react';
import { CHATS, type Chat } from './chats';
import { MESSAGES, type Message, type MessageGroup } from './messages';
import { firstNameOf, type Contact } from './contacts';
import { journalDate } from './taskJournal';
import { chatDayLabel } from './groupFormat';
import { journalId, restoredJournal, saveJournalMessage } from './journalStorage';
import { emojiById } from './customEmoji';
import { hasVisibleText } from '../utils/messageText';

// Для групп храним календарную дату. «Сегодня» и «Вчера» из прежних
// версий и демонстрационных данных привязываем к дню создания снимка.
function absoluteDay(label: string, snapshot?: string) {
  if (label !== 'Сегодня' && label !== 'Вчера') return label;
  const day = snapshot ? new Date(snapshot) : new Date();
  if (label === 'Вчера') day.setDate(day.getDate() - 1);
  return journalDate(day);
}

function datedHistory(history: MessageGroup[]) {
  return history.map(group => ({ ...group, label: absoluteDay(group.label) }));
}

let messages: Record<string, MessageGroup[]> = Object.fromEntries(
  Object.entries(MESSAGES).map(([id, groups]) => [id, datedHistory(groups)]),
);
const restored = session ? [...session.chats, ...CHATS.filter(c => c.kind)] : CHATS;
for (const chat of restored) {
  if (chat.kind) continue;
  const saved = savedHistory(chat.id);
  if (saved) {
    messages[chat.id] = saved.map(group => ({
      label: absoluteDay(group.label, session?.date),
      messages: group.messages.map(m => {
        const item = m.sticker && emojiById.get(m.sticker);
        const message = { ...m };
        if (item) {
          message.text = item.value;
          delete message.sticker;
        }
        if (message.status === 'sending') message.status = 'sent';
        return message;
      }),
    }));
  } else if (!session && !messages[chat.id] && !chat.favorites && chat.lastMessage) {
    const yesterday = chat.time === 'Вчера';
    const intro = chat.id === 'vera' ? 'Добрый день!' : 'Здравствуйте!';
    messages[chat.id] = [{
      label: absoluteDay(yesterday ? 'Вчера' : 'Сегодня'),
      messages: [
        ...(chat.unread > 1 ? [{ id: 'welcome', from: 'them' as const, text: intro, time: chat.time }] : []),
        { id: 'initial', from: chat.outgoing ? 'me' : 'them', text: chat.lastMessage, time: yesterday ? '18:00' : chat.time },
      ],
    }];
  }
}
let nextId = session?.nextId ?? 1000;

// Если запись индекса не удалась, переписка может быть новее счётчика.
// Повтор номера отредактировал бы или удалил сразу два сообщения.
function reserveId(id: string) {
  if (/^\d+$/.test(id)) nextId = Math.max(nextId, Number(id) + 1);
}
for (const groups of Object.values(messages)) {
  for (const group of groups) for (const message of group.messages) reserveId(message.id);
}

for (const [chatId, saved] of Object.entries(restoredJournal.messages)) {
  const groups = messages[chatId] ?? [];
  const original = new Set(groups.flatMap((group) => group.messages.map((message) => message.id)));
  messages = {
    ...messages,
    [chatId]: groups.map((group) => ({
      ...group,
      messages: group.messages.flatMap((message) => {
        const updated = saved[message.id];
        if (updated === null) return [];
        return updated ? [{ ...message, assignmentClosed: updated.assignmentClosed }] : [message];
      }),
    })).filter((group) => group.messages.length > 0),
  };
  const ordered = Object.entries(saved).sort(([, a], [, b]) => (a?.createdAt ?? 0) - (b?.createdAt ?? 0));
  for (const [id, message] of ordered) {
    reserveId(id);
    if (message && !original.has(id)) {
      appendMessage(chatId, { ...message, status: 'read' });
    }
  }
}

let typing: Record<string, boolean> = {};
const listeners = new Set<() => void>();

/**
 * Превью чата в списке берётся из последнего сообщения переписки. В группе перед текстом имя автора («Анна: …», у своих «Вы: …»);
 * у групп и каналов галочек доставки нет.
 */
function previewOf(groups: MessageGroup[] | undefined, kind?: Chat['kind']): Pick<Chat, 'lastMessage' | 'time' | 'outgoing' | 'lastAuthor'> | undefined {
  const lastGroup = groups?.[groups.length - 1];
  const last = lastGroup?.messages[lastGroup.messages.length - 1];
  if (!last) return undefined;
  const text = last.text.replace(/\s*\n\s*/g, ' ') || (last.image ? 'Фото' : last.file ? last.file.name : last.test ? 'Тест' : last.task ? 'Задание' : '');
  if (kind) {
    const lastAuthor = kind === 'group' && !last.service ? (last.from === 'me' ? 'Вы' : firstNameOf(last.author ?? '')) : undefined;
    return { lastMessage: text, time: last.time, outgoing: undefined, lastAuthor };
  }
  return { lastMessage: text, time: last.time, outgoing: last.from === 'me' ? (last.status === 'read' || !last.status ? 'read' : 'sent') : undefined, lastAuthor: undefined };
}

let chats: Chat[] = restored.map(c => {
  const preview = previewOf(messages[c.id], c.kind);
  if (!preview && session && !c.kind) return { ...c, ...emptyPreview(c) };
  return { ...c, ...preview, time: chatDayLabel(messages[c.id]?.slice(-1)[0]?.label ?? '') === 'Вчера' ? 'Вчера' : preview?.time ?? c.time };
});

const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};
const emit = () => {
  persistDialogs(chats, messages, nextId);
  listeners.forEach((cb) => cb());
};

/** Чаты, которые видны в списке: без только что созданных пустых (их показывает первое сообщение) */
let listedMemo: { chats: Chat[]; list: Chat[] } | null = null;
function listedOf(all: Chat[]): Chat[] {
  if (listedMemo?.chats !== all) listedMemo = { chats: all, list: all.some((c) => c.empty) ? all.filter((c) => !c.empty) : all };
  return listedMemo.list;
}

export function useChats(): Chat[] {
  return useSyncExternalStore(subscribe, () => listedOf(chats));
}

/** Один чат по номеру, в том числе ещё пустой (открыт из контактов, но без сообщений) */
export function useChat(id: string): Chat | undefined {
  return useSyncExternalStore(subscribe, () => chats.find((c) => c.id === id));
}

/** Все чаты без подписки: для адресов и проверок вне разметки (есть ли такой чат) */
export const getChats = (): Chat[] => chats;
export const getChat = (id: string): Chat | undefined => chats.find((c) => c.id === id);
/** Переписка чата без подписки: для проверок вне разметки */
export const getMessages = (chatId: string): MessageGroup[] => messages[chatId] ?? NO_MESSAGES;

const NO_MESSAGES: MessageGroup[] = [];

/** Показать совпадение в начале строки, захватив до 12 символов контекста с границы слова. */
export function latestMatchPreview(chatId: string, query: string): string | undefined {
  const search = query.trim().toLowerCase();
  if (!search) return;
  const history = getMessages(chatId);
  for (let i = history.length - 1; i >= 0; i--) {
    const { messages } = history[i];
    for (let j = messages.length - 1; j >= 0; j--) {
      const text = messages[j].text;
      const at = text.toLowerCase().indexOf(search);
      if (at < 0) continue;
      const left = Math.max(0, at - 12);
      const boundary = left ? text.slice(left - 1, at).search(/\s/u) : 0;
      const start = boundary < 0 ? at : left + boundary;
      const excerpt = text.slice(start).trimStart().replace(/\s+/g, ' ');
      return start ? '…' + excerpt : excerpt;
    }
  }
}

export function useMessages(chatId: string): MessageGroup[] {
  return useSyncExternalStore(subscribe, () => messages[chatId] ?? NO_MESSAGES);
}

/** Сколько чатов с непрочитанными: число на значке вкладки «Диалоги», в той же единице, что и на чипсах (архив и «Избранное» не считаются) */
export function useUnreadTotal(): number {
  return useSyncExternalStore(subscribe, () => unreadTotal(chats));
}
let unreadMemo: { chats: Chat[]; total: number } | null = null;
function unreadTotal(list: Chat[]) {
  if (unreadMemo?.chats !== list) unreadMemo = { chats: list, total: list.filter((c) => !c.archived && !c.favorites && c.unread > 0).length };
  return unreadMemo.total;
}

/** Отправить чат в архив или вернуть его в список. «Избранное» закреплено навсегда и в архив не уходит */
export function setArchived(id: string, archived: boolean) {
  const chat = chats.find((c) => c.id === id);
  if (!chat || chat.favorites || !!chat.archived === archived) return;
  chats = chats.map((c) => (c.id === id ? { ...c, archived } : c));
  emit();
}

const rank = (c: Chat) => (c.favorites ? 0 : c.pinned ? 1 : 2);
/** Порядок списка: «Избранное», затем закреплённые, затем остальные (внутри групп порядок прежний) */
const sorted = (list: Chat[]) => list.map((c, i) => [c, i] as const).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(([c]) => c);

/** Действия над несколькими чатами сразу (выбор в списке): «Избранное» в них не участвует, у него нет ни архива, ни удаления */
const ordinary = (ids: string[]) => new Set(ids.filter((id) => !chats.find((c) => c.id === id)?.favorites));

export function setArchivedMany(ids: string[], archived: boolean) {
  const set = ordinary(ids);
  chats = chats.map((c) => (set.has(c.id) ? { ...c, archived } : c));
  emit();
}

export function setMutedMany(ids: string[], muted: boolean) {
  const set = ordinary(ids);
  chats = chats.map((c) => (set.has(c.id) ? { ...c, muted } : c));
  emit();
}

export function setPinnedMany(ids: string[], pinned: boolean) {
  const set = ordinary(ids);
  chats = sorted(chats.map((c) => (set.has(c.id) ? { ...c, pinned } : c)));
  emit();
}

export function movePinned(id: string, direction: -1 | 1) {
  const pinned = chats.filter(c => c.pinned && !c.archived && !c.favorites);
  const position = pinned.findIndex(c => c.id === id);
  const other = pinned[position + direction];
  if (position < 0 || !other) return;
  chats = chats.map(c => c.id === id ? other : c === other ? pinned[position] : c);
  emit();
}

export function setBlockedMany(ids: string[], blocked: boolean) {
  const set = ordinary(ids);
  if (blocked) set.forEach(id => { typing[id] = false; });
  chats = chats.map((c) => (set.has(c.id) ? { ...c, blocked } : c));
  emit();
}

function clearSavedDialogs(set: Set<string>) {
  for (const id of set) {
    for (const group of messages[id] ?? []) for (const m of group.messages) {
      if (m.assignment || m.taskOptions?.permanent) saveJournalMessage(id, m.id, null);
    }
    forgetDialog(id);
  }
}

/** Удалить чаты вместе с перепиской */
export function deleteChats(ids: string[]) {
  const set = ordinary(ids);
  clearSavedDialogs(set);
  const gone = chats.filter((c) => set.has(c.id));
  chats = chats.filter((c) => !set.has(c.id));
  messages = Object.fromEntries(Object.entries(messages).filter(([id]) => !set.has(id)));
  emit();
  // Группы и каналы при этом покидаются: об этом знает хранилище групп
  if (gone.length) removedListeners.forEach((cb) => cb(gone));
}

const removedListeners = new Set<(gone: Chat[]) => void>();
/** Подписка на удаление чатов из списка (хранилище групп выходит из удалённых групп и каналов) */
export function onChatsRemoved(cb: (gone: Chat[]) => void) {
  removedListeners.add(cb);
  return () => removedListeners.delete(cb);
}

/** Очистить историю: переписка пустая, в списке остаётся сам чат */
export function clearHistory(ids: string[]) {
  const set = ordinary(ids);
  clearSavedDialogs(set);
  messages = { ...messages, ...Object.fromEntries([...set].map((id) => [id, [] as MessageGroup[]])) };
  chats = chats.map((c) => (set.has(c.id) ? { ...c, ...emptyPreview(c) } : c));
  emit();
}

/** Изменить контакт: имя (пустое не принимается) и телефон */
export function updateContact(id: string, patch: { name: string; phone: string }) {
  const name = patch.name.trim();
  if (!name) return;
  chats = chats.map((c) => (c.id === id ? { ...c, name, phone: patch.phone.trim() || undefined } : c));
  emit();
}

export function setSubscribed(id: string, subscribed: boolean) {
  chats = chats.map((c) => (c.id === id ? { ...c, subscribed } : c));
  emit();
}

/** Собеседник «печатает» */
export function useTyping(chatId: string): boolean {
  return useSyncExternalStore(subscribe, () => !!typing[chatId]);
}

export function markUnread(ids: string[]) {
  const picked = ordinary(ids);
  chats = chats.map(c => picked.has(c.id) && !c.unread ? { ...c, unread: 1 } : c);
  emit();
}

export function markRead(id: string) {
  if (!chats.some((c) => c.id === id && c.unread > 0)) return;
  chats = chats.map((c) => (c.id === id ? { ...c, unread: 0 } : c));
  emit();
}

function emptyPreview(chat: Chat) {
  return {
    lastMessage: chat.favorites ? CHATS.find(c => c.favorites)?.lastMessage ?? '' : 'Пока нет сообщений',
    time: '', lastAuthor: undefined, outgoing: undefined, unread: 0,
  };
}

function setPreview(chatId: string) {
  const chat = chats.find(c => c.id === chatId);
  if (!chat) return;
  const preview = previewOf(messages[chatId], chat.kind) ?? emptyPreview(chat);
  chats = chats.map(c => c.id === chatId ? { ...c, ...preview } : c);
}

/** Новая активность поднимает диалог под закреплёнными, не меняя их порядка */
function reveal(chatId: string) {
  const chat = getChat(chatId);
  if (!chat) return;
  if (chat.pinned || chat.favorites) {
    if (chat.empty) chats = chats.map(c => c === chat ? { ...c, empty: undefined } : c);
    return;
  }
  chats = sorted([{ ...chat, empty: undefined }, ...chats.filter(c => c !== chat)]);
}

/** Личный чат с контактом из записной книжки: если переписки ещё нет, создаётся пустой чат (в списке его не видно, пока не появится первое сообщение) */
export function ensureContactChat(contact: Contact) {
  if (chats.some((c) => c.id === contact.id)) return;
  chats = [
    ...chats,
    { id: contact.id, name: contact.name, avatar: contact.avatar, category: contact.category, online: contact.online, username: contact.username, lastMessage: '', time: '', unread: 0, empty: true },
  ];
  messages = { ...messages, [contact.id]: [] };
  emit();
}

/** Чат, который открыт на экране: входящие в нём сразу прочитаны */
let openChat: string | null = null;
export function setOpenChat(id: string | null) {
  openChat = id;
}

function patchMessage(chatId: string, id: string, patch: Partial<Message>) {
  const history = getMessages(chatId).slice();
  const index = history.findIndex(g => g.messages.some(m => m.id === id));
  if (index < 0) return; // Статус доставки может прийти уже после удаления.
  const group = history[index];
  history[index] = {
    ...group,
    messages: group.messages.map(m => m.id === id ? { ...m, ...patch } : m),
  };
  messages = { ...messages, [chatId]: history };
  const last = history[history.length - 1]?.messages;
  if (last?.[last.length - 1]?.id === id && ('status' in patch || 'text' in patch)) setPreview(chatId);
  emit();
}

function timestamp(createdAt = Date.now()) {
  const time = new Date(createdAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  return { createdAt, time };
}

/** Добавляет сообщение к последней группе, если дата совпадает. */
function withMessage(chatId: string, message: Message): MessageGroup[] {
  const label = journalDate(new Date(message.createdAt ?? Date.now()));
  const groups = messages[chatId] ?? [];
  const last = groups[groups.length - 1];
  return last?.label === label
    ? [...groups.slice(0, -1), { ...last, messages: [...last.messages, message] }]
    : [...groups, { label, messages: [message] }];
}

function appendMessage(chatId: string, message: Message) {
  messages = { ...messages, [chatId]: withMessage(chatId, message) };
}

type ResultCard = Pick<Message, 'text' | 'test' | 'task' | 'record' | 'assignment' | 'createdAt'>;

export function receiveResult(chatId: string, result: { id: string }, content: ResultCard, saveEntry?: (card: Message) => boolean) {
  return receiveMessage(chatId, {
    ...content, testKind: 'passed', buttons: [{ label: 'Посмотреть', href: `/chat/${chatId}/result/${result.id}` }],
  }, saveEntry ?? ((_, groups) => saveDialogResult(chatId, result, groups)), saveEntry && 'entry-' + result.id);
}

export function receiveMessage(
  chatId: string, content: ResultCard & Pick<Message, 'testKind' | 'buttons'>,
  save?: (card: Message, groups: MessageGroup[]) => boolean, id?: string,
) {
  if (getChat(chatId)?.blocked) return false;
  const message: Message = { id: id ?? String(nextId), from: 'them', ...timestamp(content.createdAt), ...content };
  const groups = withMessage(chatId, message);
  if (save && !save(message, groups)) return false;
  if (!id) nextId++;
  messages = { ...messages, [chatId]: groups };
  reveal(chatId);
  if (openChat !== chatId) chats = chats.map((c) => (c.id === chatId ? { ...c, unread: c.unread + 1 } : c));
  setPreview(chatId);
  emit();
  return true;
}

/** Что хранилище групп добавляет к отправляемому сообщению (просмотры и подпись поста) и что делает после отправки (ответы участников) */
interface SendHooks {
  canSend: (chatId: string, media: boolean) => boolean;
  decorate: (chatId: string) => Partial<Message>;
  after: (chatId: string, id: string, text: string) => void;
}
let sendHooks: SendHooks | null = null;
export function registerSendHooks(hooks: SendHooks) {
  sendHooks = hooks;
}

/** Служебная запись в переписке группы («Вы добавили Анну»): по центру, без пузыря */
export function postService(chatId: string, text: string) {
  appendMessage(chatId, { id: String(nextId++), from: 'me', service: true, text, ...timestamp() });
  reveal(chatId);
  setPreview(chatId);
  emit();
}

/** Сообщение участника группы или пост канала от другого человека. Если чат открыт, оно сразу прочитано */
export function postIncoming(chatId: string, content: Pick<Message, 'text' | 'author' | 'views' | 'signature' | 'counts'>) {
  appendMessage(chatId, { id: String(nextId++), from: 'them', ...timestamp(), ...content });
  reveal(chatId);
  if (openChat !== chatId) chats = chats.map((c) => (c.id === chatId ? { ...c, unread: c.unread + 1 } : c));
  setPreview(chatId);
  emit();
}

/** Изменить поля сообщения (правка текста, счётчики реакций и просмотров) */
export function updateMessage(chatId: string, id: string, patch: Partial<Message>) {
  patchMessage(chatId, id, patch);
}

/** Изменить сведения о чате (название, фото) */
export function patchChat(id: string, patch: Partial<Chat>) {
  chats = chats.map((c) => (c.id === id ? { ...c, ...patch } : c));
  emit();
}

/** Новый чат: встаёт в начало списка (после «Избранного» и закреплённых), с готовой перепиской */
export function addChat(chat: Chat, history: MessageGroup[] = []) {
  messages = { ...messages, [chat.id]: datedHistory(history) };
  chats = sorted([{ ...chat, ...previewOf(history, chat.kind) }, ...chats.filter((c) => c.id !== chat.id)]);
  emit();
}

/** Показывать ли «печатает…» после отправки (демонстрация: ответа за этим не следует) */
const SIMULATE_TYPING = true;

/**
 * Отправка сообщения: попадает в переписку и в превью чата; статус идёт «отправляется → отправлено → прочитано».
 * С `test` уходит карточка теста: текст в ней необязателен. Возвращает номер нового сообщения.
 */
export function sendMessage(chatId: string, rawText: string, replyTo?: string, test?: Pick<Message, 'test' | 'testKind' | 'testOptions' | 'toSelf' | 'task' | 'taskOptions' | 'buttons' | 'forwarded' | 'image' | 'file' | 'sticker'>): string | undefined {
  if (getChat(chatId)?.blocked || sendHooks?.canSend(chatId, Boolean(test?.sticker || test?.image || test?.file)) === false) return;
  const sticker = test?.sticker && emojiById.get(test.sticker);
  if (test?.sticker !== undefined && (!sticker || test.image || test.file || test.test || test.task)) return;
  const text = sticker ? sticker.value : rawText.trim();
  if (sticker) {
    test = { ...test };
    delete test.sticker;
  }
  if (!hasVisibleText(text) && !test?.test && !test?.task && !test?.image && !test?.file && !test?.buttons?.length) return;

  const recurring = test?.taskOptions?.permanent;
  const id = recurring ? 'assignment-' + journalId() : String(nextId++);
  const message: Message = { id, from: 'me', text, ...timestamp(), status: 'sending', ...sendHooks?.decorate(chatId), ...(replyTo ? { replyTo } : {}), ...test };
  if (recurring && !saveJournalMessage(chatId, id, message)) return;
  appendMessage(chatId, message);
  reveal(chatId);
  // Тест или задание, отправленные себе («Избранное»), приходят как входящие: в чате счётчик, на вкладке «Диалоги» значок
  if (test?.toSelf && (test.test || test.task) && chats.find((c) => c.id === chatId)?.favorites) {
    chats = chats.map((c) => (c.id === chatId ? { ...c, unread: c.unread + 1 } : c));
  }
  setPreview(chatId);
  emit();

  afterHistorySaved(chatId, () => {
    setTimeout(() => patchMessage(chatId, id, { status: 'sent' }), 500);
    setTimeout(() => patchMessage(chatId, id, { status: 'read' }), 1400);
  });
  sendHooks?.after(chatId, id, text);
  // Собеседник иногда отвечает реакцией на ваше сообщение (в «Избранном» собеседника нет)
  const peer = chats.find((c) => c.id === chatId);
  if (peer && !peer.favorites && peer.online && !test?.toSelf && Math.random() < 0.6) {
    const pool = ['❤️', '👍', '🔥', '🥰', '👏', '😁'];
    setTimeout(() => patchMessage(chatId, id, { theirReaction: pool[Math.floor(Math.random() * pool.length)] }), 3000 + Math.random() * 2500);
  }
  if (chats.find((c) => c.id === chatId)?.online) {
    if (SIMULATE_TYPING) {
      setTimeout(() => {
        if (getChat(chatId)?.blocked) return;
        typing = { ...typing, [chatId]: true };
        emit();
      }, 2200);
      setTimeout(() => {
        typing = { ...typing, [chatId]: false };
        emit();
      }, 5200);
    }
  }
  return id;
}

/** Поставить реакцию на сообщение; та же реакция второй раз снимает её, null — снять */
export function setMessageReaction(chatId: string, id: string, emoji: string | null) {
  messages = {
    ...messages,
    [chatId]: (messages[chatId] ?? []).map((g) => ({
      ...g,
      messages: g.messages.map((m) => (m.id === id ? { ...m, reaction: emoji && m.reaction !== emoji ? emoji : undefined } : m)),
    })),
  };
  emit();
}

/** Переслать сообщение в другие чаты: уходит копия текста с пометкой «Переслано от …»; у карточки теста или задания текст — её название */
export function forwardMessage(toIds: string[], message: Message, from: string, title?: string) {
  const text = message.text || title || '';
  if (!text && !message.sticker && !message.image && !message.file) return;
  toIds.forEach((id) => sendMessage(id, text, undefined, {
    forwarded: from,
    ...(message.sticker ? { sticker: message.sticker } : {}),
    ...(message.image ? { image: message.image } : {}),
    ...(message.file ? { file: message.file } : {}),
  }));
}

/** Удаление сообщения; пустые дни убираются, превью списка обновляется */
export function setAssignmentClosed(chatId: string, id: string, closed: boolean) {
  const message = getMessages(chatId).flatMap((group) => group.messages).find((item) => item.id === id);
  if (!message?.taskOptions?.permanent || !saveJournalMessage(chatId, id, { ...message, assignmentClosed: closed })) return false;
  patchMessage(chatId, id, { assignmentClosed: closed });
  return true;
}

/** Один пересчёт превью и одна запись переписки для всего выделения. */
export function deleteMessages(chatId: string, ids: string[]) {
  const remove = new Set(ids);
  if (!remove.size) return;
  const removed: Message[] = [];
  const groups = getMessages(chatId).flatMap(group => {
    const kept = group.messages.filter(message => {
      if (!remove.has(message.id)) return true;
      if (message.testKind === 'passed' && !message.assignment) removed.push(message);
      if (message.taskOptions?.permanent || message.assignment) saveJournalMessage(chatId, message.id, null);
      return false;
    });
    if (kept.length === group.messages.length) return [group];
    return kept.length ? [{ ...group, messages: kept }] : [];
  });
  messages = { ...messages, [chatId]: groups };
  setPreview(chatId);
  emit();
  for (const message of removed) forgetDialogResult(chatId, message.buttons?.[0]?.href);
}

export function deleteMessage(chatId: string, id: string) {
  deleteMessages(chatId, [id]);
}

/** Закрепить сообщение в чате или открепить; закреплённых может быть несколько */
export function setMessagePinned(chatId: string, id: string, pinned: boolean) {
  messages = {
    ...messages,
    [chatId]: (messages[chatId] ?? []).map((g) => ({ ...g, messages: g.messages.map((m) => (m.id === id ? { ...m, pinned: pinned || undefined } : m)) })),
  };
  emit();
}
