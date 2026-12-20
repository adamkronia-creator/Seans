import { Collapse } from '../Collapse/Collapse';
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
      <Row Icon={IconRepeat} label={label}>
        <Switch checked={permanent} disabled={disabled} onChange={(value) => onChange({ permanent: value })} label={label} />
      </Row>
      <li className="task-schedule-options">
        <Collapse open={permanent}>
          <ul className="ts-rows">
            <SettingChoice checkmark Icon={IconList} label="Лимит записей" value={String(limit)} active={active && permanent} disabled={disabled || !permanent}
              options={PERMANENT_LIMITS.map((value) => ({ value: String(value), label: limitText(value) }))}
              onChange={(value) => onChange({ limit: Number(value) })} />
            <SettingChoice checkmark Icon={IconCalendar} label="Период ведения" value={String(days)} active={active && permanent} disabled={disabled || !permanent}
              options={JOURNAL_PERIODS.map((value) => ({ value: String(value), label: value ? journalDays(value) : 'Без срока' }))}
              onChange={(value) => onChange({ days: Number(value) })} />
          </ul>
        </Collapse>
      </li>
    </>
  );
}
