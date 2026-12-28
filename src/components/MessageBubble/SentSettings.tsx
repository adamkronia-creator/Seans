import { Frame } from '../Frame/Frame';
import './SentTestSheet.css';

export interface SettingRow {
  label: string;
  value: string;
  on?: boolean;
}

export const onOff = (on: boolean) => ({ value: on ? 'Включено' : 'Выключено', on });

/** Параметры, с которыми материал отправили клиенту. */
export function SentSettings({ kind, subtitle, rows, onClose }: {
  kind: 'test' | 'task';
  subtitle?: string;
  rows: SettingRow[];
  onClose: () => void;
}) {
  const test = kind === 'test';
  return (
    <Frame title={test ? 'Настройки теста' : 'Настройки задания'} subtitle={subtitle} onClose={onClose} cancel="Закрыть">
      <ul className="sheet__card sent-sheet__rows">
        {rows.map(({ label, value, on }) => (
          <li key={label} className="sheet__row">
            <span className="sheet__row-label">{label}</span>
            <span className="sent-sheet__value" data-enabled={on}>{value}</span>
          </li>
        ))}
      </ul>
      <p className="sent-sheet__hint">
        {test ? 'Так тест ушёл' : 'Так задание ушло'} клиенту. Чтобы отправить с другими настройками, отправьте его заново.
      </p>
    </Frame>
  );
}
