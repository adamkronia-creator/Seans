import { SELF_ID } from './chats';
import { sendMessage } from './chatStore';
import { logStep } from './clientStore';
import type { LibraryItem } from './library';
import { DEFAULT_SENT_OPTIONS, type SentTaskOptions, type SentTestOptions } from './messages';
import { blindTitle } from './resultMode';
import { permanentNote, TASK_DEADLINES, taskSettings } from './taskSettings';
import { testSettings } from './testSettings';

export function sendTest(chatId: string, test: string, message: string, options: SentTestOptions) {
  const id = sendMessage(chatId, message, undefined, {
    test, testKind: 'sent',
    ...(chatId === SELF_ID ? { toSelf: true } : {}),
    testOptions: options.blind ? { ...options, blindTitle: blindTitle() } : options,
  });
  if (id && chatId === 'maxim') logStep('test', test, 'sent');
  return id;
}

export function sendTask(chatId: string, task: string, options: SentTaskOptions) {
  const { permanent, deadline, note } = options;
  const rule = permanent ? permanentNote(permanent) : deadline !== TASK_DEADLINES[0] ? `Срок выполнения: ${deadline.toLowerCase()}.` : '';
  const id = sendMessage(chatId, [note, rule].filter(Boolean).join('\n\n'), undefined, {
    task, taskOptions: options,
    ...(chatId === SELF_ID ? { toSelf: true } : {}),
  });
  if (id && chatId === 'maxim') logStep('task', task, 'sent', permanent ? { permanent, assignment: id } : undefined);
  return id;
}

/** При отправке прямо из библиотеки у каждого материала свои исходные параметры. */
export function sendLibraryItem(chatId: string, kind: 'test' | 'task', item: LibraryItem) {
  if (kind === 'test') {
    const { message, forms } = testSettings(item);
    return sendTest(chatId, item.id, message, { ...DEFAULT_SENT_OPTIONS, shuffle: false, form: forms?.[0] });
  }
  const data = taskSettings(item);
  if (!data) return;
  return sendTask(chatId, item.id, {
    form: data.formCount ? '1' : data.defaultForm ?? data.forms?.[0],
    formLabel: data.formLabel,
    comment: true, state: true, singlePage: false, examples: true,
    note: data.message.trim(), deadline: TASK_DEADLINES[0], remind: false,
    ...(data.formCount ? { permanent: { days: 7 } } : {}),
  });
}
