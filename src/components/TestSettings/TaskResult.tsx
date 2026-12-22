import { QuestionSize } from './QuestionSize';
import { ScrollHost } from '../ScrollHost/ScrollHost';
import { TestWallpaper } from './TestWallpaper';
import { getTaskVariant } from '../../data/taskVariants';
import './TestDocument.css';
import { EmptyState } from '../EmptyState/EmptyState';
import { IconBack, IconSearch } from '../icons';
import { findClientTaskResult } from '../../data/clientTaskResults';
import { findLibraryTask, type LibraryTask } from '../../data/library';
import { useTaskResult, type TaskInfo } from '../../data/selfTask';
import { formText, JOURNAL_FORM, progressOf, taskSettings, type TaskFormOptions, type TaskSettingsData, type TaskValues } from '../../data/taskSettings';
import { SmerResult } from './SmerResult';
import { TaskForm } from './TaskForm';
import { SettingsPanel } from './SettingsPanels';
import { TestInfoRow } from './TestSettingsFeed';
import { TestHeader } from './TestHeader';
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
        <header className="test-settings__header">
          <button type="button" className="test-settings__button" aria-label="Назад" onClick={onBack}>
            <IconBack />
          </button>
          <h1 className="test-settings__name">Заключение</h1>
        </header>
        <EmptyState icon={<IconSearch />} title="Результат не найден" text="Запись недоступна на этом устройстве." />
      </section>
    );
  }

  const form = data.formCount && result.form === JOURNAL_FORM ? '1' : result.form;
  return <TaskReport task={task} data={data} form={form} values={result.values} options={own?.options}
    info={result.info} record={result.record} onBack={onBack} />;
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
  const example = !info;
  const meta = info ?? { date: '—', time: '—', duration: '—' };
  const isSmer = task.id === 'smer';
  const display = {
    comment: options?.comment ?? (values.comment.trim() !== ''),
    state: options?.state ?? (values.state !== undefined),
    examples: false,
  };
  const progress = isSmer ? undefined : progressOf(data.blank.sections(form), values);
  const rows = progress ? [
    ...(record ? [{ label: 'Запись задания', value: `№${record}` }] : []),
    { icon: 'calendar' as const, label: 'Дата выполнения', value: meta.date },
    { icon: 'history' as const, label: 'Время выполнения', value: meta.time },
    { icon: 'stopwatch-play' as const, label: 'Длительность', value: meta.duration },
    ...(meta.age ? [{ icon: 'balloon' as const, label: 'Возраст', value: meta.age }] : []),
    ...(form ? [{ label: data.formLabel ?? 'Форма бланка', value: formText(data, form) }] : []),
    { label: 'Заполнено полей', value: `${progress.done} из ${progress.total}` },
    ...(data.summary?.(values) ?? []),
  ] : [];

  return (
    <section className="test-settings test-settings--compact test-document result-document task-document">
      <TestWallpaper testId={getTaskVariant(task.id)?.baseId ?? task.id} />
      <QuestionSize />
      <TestHeader test={task} kind="task" status={example ? 'Пример выполнения' : 'Заключение'} onBack={onBack} />
      <ScrollHost className={`test-settings__scroll task-form-page${isSmer ? ' smer-result' : ''}`}>
        {isSmer ? <SmerResult info={meta} values={values} record={record} /> : (
          <SettingsPanel title={example ? 'Пример выполнения' : 'Общая информация:'}>
            <ul className="ts-rows ts-info-rows">
              {rows.map(row => (
                <TestInfoRow key={row.label} icon={'icon' in row ? row.icon : 'clipboard'} label={row.label} value={row.value} />
              ))}
            </ul>
          </SettingsPanel>
        )}
        <TaskForm data={data} form={form} options={display}
          values={values} only={isSmer ? 'comment+state' : undefined} />
        {example && data.example.notes.length > 0 && (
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
        )}
      </ScrollHost>
    </section>
  );
}
