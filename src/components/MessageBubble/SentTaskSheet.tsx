import type { Message, SentTaskOptions } from '../../data/messages';
import type { LibraryTask } from '../../data/library';
import { limitText, taskFormLabel, TASK_DEADLINES } from '../../data/taskValues';
import { SentSettings, onOff, type SettingRow } from './SentSettings';

interface SentTaskSheetProps {
  /** Карточка отправленного вами задания */
  message: Message;
  task?: LibraryTask;
  onClose: () => void;
}

/** Настройки по умолчанию: как на экране «Настройка задания» до того, как их тронули (у сообщений, отправленных до появления настроек) */
const DEFAULT_OPTIONS: SentTaskOptions = { comment: true, state: true, deadline: TASK_DEADLINES[0], remind: true, note: '' };

/**
 * Окно «Настройки задания» под карточкой отправленного клиенту задания: с какими настройками оно ушло.
 * Только просмотр: задание уже у клиента, поменять настройки нельзя (для другого набора отправляют задание заново).
 */
export function SentTaskSheet({ message, task, onClose }: SentTaskSheetProps) {
  const options = message.taskOptions ?? DEFAULT_OPTIONS;
  const hasDeadline = options.deadline !== TASK_DEADLINES[0];
  const { permanent } = options;

  // Порядок и подписи те же, что на экране «Настройка задания»
  const rows: SettingRow[] = [
    ...(options.form && !options.formLabel?.startsWith('Количество') ? [{ label: options.formLabel ?? 'Форма бланка', value: taskFormLabel(options.form) }] : []),
    { label: 'Показывать страницей', ...onOff(Boolean(options.singlePage)) },
    ...(options.examples !== undefined || message.task === 'evidence' ? [{ label: 'Примеры в бланке', ...onOff(options.examples ?? true) }] : []),
    { label: 'Комментарий клиента', ...onOff(options.comment) },
    { label: 'Оценка состояния', ...onOff(options.state) },
    { label: 'Постоянное задание', ...onOff(Boolean(permanent)) },
    // У постоянного задания вместо срока и напоминания — сколько записей всего
    ...(permanent
      ? [{ label: 'Всего записей', value: limitText(permanent.limit) }]
      : [
          { label: 'Срок выполнения', value: options.deadline },
          { label: 'Напоминание', ...onOff(options.remind && hasDeadline) },
        ]),
    { label: 'Сообщение для клиента', ...onOff(options.note !== '') },
  ];

  return <SentSettings kind="task" subtitle={task?.title} rows={rows} onClose={onClose} />;
}
