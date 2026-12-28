import Start from '../../assets/icons/solar/play-circle.svg?react';
import Notebook from '../../assets/icons/solar/notebook.svg?react';
import Finish from '../../assets/icons/solar/flag.svg?react';
import { isWhiteBackground } from '../../utils/appearance';
import { useRef } from 'react';
import { TestWallpaper } from './TestWallpaper';
import './TestDocument.css';
import { EmptyState } from '../EmptyState/EmptyState';
import { IconSearch } from '../icons';
import { ActivityHeader } from './ActivityHeader';
import { findClientTaskResult } from '../../data/clientTaskResults';
import { findLibraryTask, type LibraryTask } from '../../data/library';
import { useTaskResult, type TaskInfo } from '../../data/selfTask';
import { formText, JOURNAL_FORM, progressOf, taskSettings, type TaskFormOptions, type TaskSettingsData, type TaskValues } from '../../data/taskSettings';
import { Exercise } from './TaskMotion';
import { TaskForm } from './TaskForm';
import { SettingsPanel } from './SettingsPanels';
import { TestFeed, TestInfoRow } from './TestSettingsFeed';
import './TestSettings.css';
import './TestSettings.pm.css';
import './TestConclusion.css';

interface TaskResultProps {
  resultId: string;
  onBack: () => void;
}

/**
 * Результат задания: сведения о выполнении, заполненный клиентом бланк и подсказка для анализа материалов.
 * Открывается для собственного выполнения психолога и для задания, которое выполнил клиент
 * (кнопка «Посмотреть» под сообщением, карточка во вкладке «Задания», «События», «История взаимодействия»).
 * У постоянного задания так же открывается каждая запись: в общей информации у неё указан номер.
 */
export function TaskResult({ resultId, onBack }: TaskResultProps) {
  const own = useTaskResult(resultId);
  const result = own ?? findClientTaskResult(resultId);
  const task = result && findLibraryTask(result.taskId, own?.variant);
  const data = task && taskSettings(task, own?.variant);

  if (!result || !task || !data) {
    return (
      <section className="test-settings">
        <ActivityHeader subtitle="Практика" onBack={onBack} />
        <EmptyState scene="search" icon={<IconSearch />} title="Результат не найден" text="Запись недоступна на этом устройстве." />
      </section>
    );
  }

  const form = data.formCount && result.form === JOURNAL_FORM ? '1' : result.form;
  return (
    <section className="test-settings test-settings--compact test-document result-document task-document">
      <TestWallpaper testId={task.variantBaseId ?? task.id} />
      <TaskReport task={task} data={data} form={form} values={result.values} options={own?.options}
        info={result.info} record={result.record} onBack={onBack} />
    </section>
  );
}

interface TaskReportProps {
  task: LibraryTask;
  data: TaskSettingsData;
  form: string;
  values: TaskValues;
  options?: TaskFormOptions;
  info?: TaskInfo;
  record?: number;
  onBack: () => void;
}

/** Пример и сохранённая работа используют одну разметку. У примера нет времени прохождения. */
export function TaskReport({ task, data, form, values, options, info, record, onBack }: TaskReportProps) {
  const position = useRef(0);
  const example = !info;
  const phase = example ? 'Пример выполнения' : record ? `Запись ${info.date}` : 'Заключение';
  const meta = info ?? { date: '—', time: '—', duration: '—' };
  const display = {
    comment: options?.comment ?? (values.comment.trim() !== ''),
    state: options?.state ?? (values.state !== undefined),
    examples: false,
  };
  const progress = progressOf(data.blank.sections(form), values);
  const rows = [
    ...(record ? [{ label: 'Запись задания', value: `№${record}` }] : []),
    { icon: 'calendar' as const, label: 'Дата выполнения', value: meta.date },
    { icon: 'history' as const, label: 'Время выполнения', value: meta.time },
    { icon: 'stopwatch-play' as const, label: 'Длительность', value: meta.duration },
    ...(meta.age ? [{ icon: 'balloon' as const, label: 'Возраст', value: meta.age }] : []),
    ...(form && !(record && data.formCount) ? [{ label: data.formLabel ?? 'Форма бланка', value: formText(data, form) }] : []),
    { label: 'Заполнено полей', value: `${progress.done} из ${progress.total}` },
    ...(data.summary?.(values) ?? []),
  ];

  const introduction = (
    <SettingsPanel title={example ? 'Пример выполнения' : 'Общая информация'}>
      <ul className="ts-rows ts-info-rows">
        {rows.map(row => (
          <TestInfoRow key={row.label} icon={'icon' in row ? row.icon : 'clipboard'} label={row.label} value={row.value} />
        ))}
      </ul>
    </SettingsPanel>
  );
  const white = isWhiteBackground();
  const answers = (
    <Exercise.Provider value={white ? { id: task.variantBaseId ?? task.id, values } : null}>
      <TaskForm data={data} form={form} options={display} values={values} />
    </Exercise.Provider>
  );
  const notes = example && data.example.notes.length > 0 && (
    <SettingsPanel title="Что можно отметить">
      <div className="task-pad">
        <ul className="ts-scale__list task-notes">
          {data.example.notes.map((note) => (
            <li key={note}>
              <span className="ts-dot ts-dot--text" />
              {note}
            </li>
          ))}
        </ul>
        <p className="task-hint">Пример учебный: выводы по реальному заданию делайте вместе с клиентом</p>
      </div>
    </SettingsPanel>
  );

  return (
    <div className="test-report task-form-page">
      <TestFeed test={task} kind="task" phase={phase} position={position} onBack={onBack}
        endAnchor={taskEnding} sections={[
          ['Начало', Start, introduction], ['Задание', Notebook, answers], ['Окончание', Finish, notes],
        ]} />
    </div>
  );
}

// В дневниках несколько записей и блоков могут принадлежать одному разделу бланка.
function taskEnding(answers: HTMLElement) {
  const completion = answers.querySelector<HTMLElement>('.tf-completion');
  if (completion) return completion;
  const panels = answers.querySelectorAll<HTMLElement>('.tf-entry-panel, .blank-card');
  return panels[panels.length - 1];
}
