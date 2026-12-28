import { LIBRARY } from '../../data/library';
import { testBlank } from '../../data/testBlank';
import { testSettings } from '../../data/testSettings';
import { scoreSmol } from '../../data/smolScoring';
import { smolResult } from '../../data/conclusions';

export const test = LIBRARY.find(item => item.id === 'smol')!;
export const settings = testSettings(test);
export const blank = testBlank(test.id)!;
export const total = blank.questions.length;
const indices = Array.from({ length: total }, (_, i) => i);

export function questionOrder(shuffle: boolean) {
  const order = indices.slice();
  if (shuffle) {
    for (let i = total - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
  }
  return order;
}

// Храним ответы и закладки по исходному номеру, позицию — в порядке показа.
export function newRun() {
  return {
    female: false, auto: true, large: false, shuffle: false,
    order: questionOrder(false), position: 0,
    answers: indices.map((): number | null => null),
    flags: indices.map(() => false),
    finished: 0, started: 0,
  };
}

export type Run = ReturnType<typeof newRun>;
export type Update = (changes: Partial<Run> | ((run: Run) => Partial<Run>)) => void;

// Отдельно от selfTest и журналов клиентов. При запрете хранилища работаем в памяти.
const key = 'seans.smol-prototype.v1';
export function restoreRun(): Run {
  try {
    const run: Run = JSON.parse(sessionStorage.getItem(key) ?? 'null');
    if (run && indices.includes(run.position) && run.order.length === total &&
      indices.every(i => run.order.includes(i)) && run.flags.length === total &&
      run.answers.length === total && run.answers.every(a => a === 0 || a === 1 || (a === null && !run.finished))) {
      return run;
    }
  } catch { /* Нет сохранённого черновика */ }
  return newRun();
}

export function saveRun(run: Run) {
  try {
    sessionStorage.setItem(key, JSON.stringify(run));
    return true;
  } catch {
    return false;
  }
}

export function resultFor(run: Run) {
  const { t, validity } = scoreSmol(run.answers.map(a => a ?? undefined), run.female);
  const end = new Date(run.finished);
  const time = (d: Date) => d.toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' });
  const seconds = Math.max(0, Math.round((run.finished - run.started) / 1000));
  return smolResult(t, {
    date: end.toLocaleDateString('ru'),
    time: time(new Date(run.started)) + '–' + time(end),
    duration: Math.floor(seconds / 60) + ' мин ' + seconds % 60 + ' с',
  }, validity);
}
