import IconRepeat from '../../assets/icons/solar/restart.svg?react';
import IconCalendar from '../../assets/icons/solar/calendar.svg?react';
import IconList from '../../assets/icons/solar/list-ordered.svg?react';
import { Switch } from '../Switch/Switch';
import { JOURNAL_PERIODS, journalDays, limitText, PERMANENT_LIMITS } from '../../data/taskValues';
import { Row, SettingChoice } from './TestSettings';

export interface TaskSchedule {
  permanent: boolean;
  limit: number;
  days: number;
}

export function TaskScheduleFields({ schedule, diary, onChange, disabled = false, active = true }: {
  schedule: TaskSchedule;
  diary: boolean;
  onChange: (patch: Partial<TaskSchedule>) => void;
  disabled?: boolean;
  active?: boolean;
}) {
  const { permanent, limit, days } = schedule;
  const label = diary ? 'Вести дневник' : 'Назначить постоянным';
  return (
    <>
      <Row Icon={IconRepeat} label={label} hint={diary ? 'Отдельный бланк для каждой записи' : 'Клиент сможет выполнять задание повторно'}>
        <Switch checked={permanent} disabled={disabled} onChange={(value) => onChange({ permanent: value })} label={label} />
      </Row>
      {permanent && (
        <>
          {diary && <SettingChoice Icon={IconCalendar} label="Период ведения" value={String(days)} active={active} disabled={disabled}
            options={JOURNAL_PERIODS.map((value) => ({ value: String(value), label: value ? journalDays(value) : 'Без срока' }))}
            onChange={(value) => onChange({ days: Number(value) })} />}
          <SettingChoice Icon={IconList} label="Лимит записей" value={String(limit)} active={active} disabled={disabled}
            options={PERMANENT_LIMITS.map((value) => ({ value: String(value), label: limitText(value) }))}
            onChange={(value) => onChange({ limit: Number(value) })} />
        </>
      )}
    </>
  );
}
