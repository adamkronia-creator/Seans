import { ExerciseFinish } from './TaskMotion';
import { QuestionSize } from './QuestionSize';
import { TestWallpaper } from './TestWallpaper';
import { getTaskVariant } from '../../data/taskVariants';
import './TestDocument.css';
import { EmptyState } from '../EmptyState/EmptyState';
import { IconBack, IconSearch } from '../icons';
import { findClientTaskResult } from '../../data/clientTaskResults';
import { findLibraryTask } from '../../data/library';
import { useTaskResult } from '../../data/selfTask';
import { formText, progressOf, taskSettings } from '../../data/taskSettings';
import { SmerResult } from './SmerResult';
import { TaskForm } from './TaskForm';
import { SettingsPanel } from './SettingsPanels';
import { TestInfoRow } from './TestSettingsFeed';
import { TestHeader } from './TestHeader';
import './TestSettings.css';
import './TestSettings.pm.css';
import './TestConclusion.css';

interface TaskResultProps {
  justFinished?: boolean;
  resultId: string;
  onBack: () => void;
}

/**
 * Результат задания: сведения о выполнении, заполненный клиентом бланк и подсказка для анализа материалов.
 * Открывается для собственного выполнения психолога и для задания, которое выполнил клиент
 * (кнопка «Посмотреть» под сообщением, карточка во вкладке «Задания», «События», «История взаимодействия»).
 * У постоянного задания так же открывается каждая запись: в общей информации у неё указан номер.
 */
export function TaskResult({ resultId, onBack, justFinished }: TaskResultProps) {
  const own = useTaskResult(resultId);
  const result = own ?? findClientTaskResult(resultId);
  const task = result && findLibraryTask(result.taskId);
  const data = task && taskSettings(task);

  if (!result || !task || !data) {
    return (
      <section className="test-settings">
        <header className="test-settings__header">
          <button type="button" className="test-settings__button" aria-label="Назад" onClick={onBack}>
            <IconBack />
          </button>
          <h1 className="test-settings__name">Результат задания</h1>
        </header>
        <EmptyState icon={<IconSearch />} title="Результат не найден" text="Запись недоступна на этом устройстве." />
      </section>
    );
  }

  const { info, form, values } = result;
  const isSmer = task.id === 'smer';
  const progress = isSmer ? undefined : progressOf(data.blank.sections(form), values);
  const rows = progress ? [
    ...(result.record ? [{ label: 'Запись задания', value: `№${result.record}` }] : []),
    { icon: 'calendar' as const, label: 'Дата выполнения', value: info.date },
    { icon: 'history' as const, label: 'Время выполнения', value: info.time },
    { icon: 'stopwatch-play' as const, label: 'Длительность', value: info.duration },
    ...(info.age ? [{ icon: 'balloon' as const, label: 'Возраст', value: info.age }] : []),
    ...(form ? [{ label: data.formLabel ?? 'Форма бланка', value: formText(data, form) }] : []),
    { label: 'Заполнено полей', value: `${progress.done} из ${progress.total}` },
    ...(data.summary?.(values) ?? []),
  ] : [];

  return (
    <section className="test-settings test-settings--compact test-document task-document">
      <TestWallpaper testId={getTaskVariant(task.id)?.baseId ?? task.id} />
      <QuestionSize />
      <TestHeader test={task} kind="task" status={own ? 'Результат задания' : 'Результат клиента'} onBack={onBack} />
      <div className="cc-wrap" key="result">
        <div className={`test-settings__scroll${isSmer ? ' task-form-page smer-result' : ''}`}>
          {justFinished && <ExerciseFinish id={task.id} values={values} />}
          {isSmer ? <SmerResult info={info} values={values} record={result.record} /> : (
            <SettingsPanel title="Общая информация:">
              <ul className="ts-rows ts-info-rows">
                {rows.map(row => (
                  <TestInfoRow key={row.label} icon={'icon' in row ? row.icon : 'clipboard'} label={row.label} value={row.value} />
                ))}
              </ul>
            </SettingsPanel>
          )}

          <TaskForm data={data} form={form} options={{ comment: values.comment.trim() !== '', state: values.state !== undefined }}
            values={values} only={isSmer ? 'comment+state' : undefined} />
        </div>
      </div>
    </section>
  );
}
