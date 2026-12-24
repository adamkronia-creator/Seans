import type { TaskValues } from './taskValues';

export const REMINDER_LEAD = 10 * 60_000;

// Старые ответы на вопрос «Когда?» были произвольным текстом.
export function activityTime(value?: string) {
  if (!value || !/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value)) return undefined;
  const time = new Date(value).getTime();
  return Number.isFinite(time) ? time : undefined;
}

export function activityTimes(values: TaskValues) {
  const review = activityTime(values.text.when);
  const times = (values.entries.activities ?? []).flatMap(entry => {
    const time = activityTime(entry.text.when);
    return time === undefined ? [] : [time];
  });
  return review === undefined ? times : [...times, review];
}

export const activityDate = (time: number) => new Date(time).toLocaleString('ru-RU', {
  day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit',
});

// Без ответов клиента, названия задания и ссылки с данными назначения.
export function activityCalendar(time: number) {
  const utc = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Seans//Plan//RU', 'BEGIN:VEVENT',
    'UID:' + time + '@seans', 'DTSTAMP:' + utc(Date.now()), 'DTSTART:' + utc(time),
    'DURATION:PT15M', 'SUMMARY:Запланированное дело', 'CLASS:PRIVATE',
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:-PT10M', 'DESCRIPTION:Скоро запланированное дело',
    'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', '',
  ].join('\r\n');
}
