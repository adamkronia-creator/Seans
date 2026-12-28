import { DEFAULT_SENT_OPTIONS, type Message } from '../../data/messages';
import type { LibraryTest } from '../../data/library';
import { RESULT_MODES } from '../../data/resultMode';
import { testSettings } from '../../data/testSettings';
import { SAVE_BLANK_LABEL } from '../../data/optionHelp';
import { SentSettings, onOff, type SettingRow } from './SentSettings';

interface SentTestSheetProps {
  /** Карточка отправленного вами теста */
  message: Message;
  test?: LibraryTest;
  onClose: () => void;
}

/**
 * Окно «Настройки теста» под карточкой отправленного клиенту теста: с какими настройками он ушёл.
 * Только просмотр: тест уже у клиента, поменять настройки нельзя (для другого набора отправляют тест заново).
 */
export function SentTestSheet({ message, test, onClose }: SentTestSheetProps) {
  const options = message.testOptions ?? DEFAULT_SENT_OPTIONS;
  const forms = test ? testSettings(test).forms : undefined;
  const form = options.form ?? forms?.[0];

  // Порядок и подписи те же, что на экране «Настройка теста»
  const rows: SettingRow[] = [
    ...(forms && forms.length > 1 && form ? [{ label: 'Форма бланка', value: form }] : []),
    { label: 'Слепое тестирование', ...onOff(options.blind) },
    { label: 'Завершение', value: RESULT_MODES.find((m) => m.id === options.result)?.title ?? '' },
    { label: 'Перемешать вопросы', ...onOff(Boolean(options.shuffle)) },
    { label: SAVE_BLANK_LABEL, ...onOff(options.saveBlank) },
    { label: 'Сообщение для клиента', ...onOff(message.text.trim() !== '') },
  ];

  return <SentSettings kind="test" subtitle={test?.title} rows={rows} onClose={onClose} />;
}
