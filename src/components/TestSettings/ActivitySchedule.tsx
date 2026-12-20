import { createContext, useContext, useEffect, useState } from 'react';
import { activityCalendar, activityDate, activityTime, REMINDER_LEAD } from '../../data/activityTime';
import { usePlannedTimes } from '../../data/selfTask';
import { Toast } from '../Toast/Toast';

// Только в прохождении. Бланк, пример и редактор показывают все поля сразу.
export const ActivityClock = createContext<number | null>(null);

export function useActivityClock(times: number[]) {
  const [, refresh] = useState(0);
  const now = Date.now();
  const next = Math.min(...times.filter(time => time > now));
  useEffect(() => {
    if (!Number.isFinite(next)) return;
    const update = () => refresh(n => n + 1);
    const timer = window.setTimeout(update, Math.min(2_147_483_647, Math.max(0, next - Date.now())));
    window.addEventListener('pageshow', update);
    document.addEventListener('visibilitychange', update);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pageshow', update);
      document.removeEventListener('visibilitychange', update);
    };
  }, [next, now]);
  return now;
}

export function ActivityReminder() {
  const times = usePlannedTimes();
  const now = useActivityClock(times.flatMap(time => [time - REMINDER_LEAD, time]));
  const due = times.find(time => now >= time - REMINDER_LEAD && now < time);
  const [dismissed, dismiss] = useState<number>();
  useEffect(() => {
    if (!due) return;
    const timeout = window.setTimeout(() => dismiss(due), 8000);
    return () => window.clearTimeout(timeout);
  }, [due]);
  if (!due || due === dismissed) return null;
  const at = new Date(due).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  return <Toast className="activity-reminder" text={'Напоминание о деле на ' + at + '. Не забудьте оценить настроение перед началом.'} />;
}

export function ActivitySchedule({ label, value, onChange }: {
  label: string; value: string; onChange?: (text: string) => void;
}) {
  const now = useContext(ActivityClock);
  const time = activityTime(value);
  const lock = <svg viewBox="0 0 24 24" className="activity-lock" data-open={now !== null && time !== undefined && time <= now}
    fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path d="M7 10V7a5 5 0 0 1 10 0v3" />
    <rect x="4" y="10" width="16" height="12" rx="3" /><path d="M12 14v4" />
  </svg>;
  if (!onChange) return <p className="task-answer">{time ? activityDate(time) : value || 'Не заполнено'}</p>;
  return (
    <div className="tf-activity">
      {value && !time && <p className="tf-hint">{value}</p>}
      <input type="datetime-local" aria-label={label} value={time ? value : ''}
        onChange={event => onChange(event.currentTarget.value)} />
      {now !== null && time !== undefined && time > now && <>
        <p className="tf-hint" role="status">{lock}Вторая часть откроется {activityDate(time)}. Напоминание появится в открытом приложении за 10 минут. Если закроете его, сохраните событие в календаре.</p>
        <a download="plan.ics" href={'data:text/calendar;charset=utf-8,' + encodeURIComponent(activityCalendar(time))}>
          Добавить в календарь
        </a>
      </>}
      {now !== null && time !== undefined && time <= now && <p className="tf-hint" role="status">{lock}Вторая часть открыта. Заполните её после дела.</p>}
    </div>
  );
}
