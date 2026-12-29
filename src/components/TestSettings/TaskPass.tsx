import { MaterialCover } from './MaterialCover';
import { PassActions } from './SettingsActions';
import { journalFailure } from '../../data/journalStorage';
import { journalDate } from '../../data/taskJournal';
import { taskFill } from '../../data/taskProgress';
import { useTaskProgress } from './useTaskProgress';
import { baseExercise, Exercise, ExerciseFinish, useExerciseMotion } from './TaskMotion';
import { ActivityClock, useActivityClock } from './ActivitySchedule';
import { activityTime, activityTimes } from '../../data/activityTime';
import type { LibraryTask } from '../../data/library';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { assignmentRunKey, editTaskRun, finishTaskRun, resetTaskRun, setTaskRunStep, taskDraftError, useTaskRun } from '../../data/selfTask';
import { valuesFilled, JOURNAL_FORM, progressOf, TASK_DEADLINES, type PermanentRule, type TaskValues, type TaskFormOptions, type TaskSettingsData } from '../../data/taskValues';
import { Toast } from '../Toast/Toast';
import { ClientIntro, TaskDone, taskFacts } from './ClientParts';
import { ConfirmSheet } from '../Frame/Frame';
import { FillMeter, PassStrip, TaskPassHeader, TaskStepMenu, entryStep, taskSteps, unfilledText, type TaskStep } from './PassParts';
import { TaskForm } from './TaskForm';
import { REGULATION_TITLE } from './FormPanel';
import { feedback, usePassSwipe } from './usePassSwipe';
import './TestPass.css';

/** Экран клиента: задание, присланное специалистом (или отправленное себе). Прохождение то же, что у специалиста, только с его сообщением и «Спасибо» в конце */
interface TaskClient {
  toSelf?: boolean;
  /** Сообщение специалиста без строки про срок; пустое, если оно выключено */
  message: string;
  /** Срок выполнения из настроек («Без срока», «Сутки»…) */
  deadline: string;
  /** Постоянное задание: правило и карточка-назначение в чате, к которой добавляется запись */
  permanent?: PermanentRule;
  assignment?: string;
  draftKey?: string;
  /** «Завершить» на экране «Спасибо» */
  onExit: () => void;
}

interface TaskPassProps {
  taskId: string;
  data: TaskSettingsData;
  message: string;
  /** Форма бланка выбрана заранее в настройках задания: при выполнении её не спрашивают */
  form: string;
  /** Что включено в настройках: комментарий и оценка состояния */
  options: TaskFormOptions;
  /** Задание выполнено и сохранено: номер результата (у клиента не вызывается: он остаётся на экране «Спасибо») */
  onDone?: (resultId: string) => void;
  client?: TaskClient;
  /** Куда класть полосу шагов: место в шапке (null — шапка ещё не готова). Без значения полоса стоит под шапкой сама */
  stripHost?: HTMLElement | null;
  header?: { task: LibraryTask; onBack: () => void };
}

/**
 * Выполнение задания: сначала инструкция, затем бланк целиком. Написанное остаётся, если выйти и вернуться.
 * Внизу счётчик заполненных полей и кнопки; пустые поля можно пропустить, но не все сразу.
 * У клиента тот же экран: на первом шаге добавляются сообщение специалиста и сведения, после завершения — «Спасибо».
 */
export function TaskPass({ taskId, data, message, form, options, onDone, client, stripHost, header }: TaskPassProps) {
  const runKey = client?.assignment ? assignmentRunKey(client.assignment) : client?.draftKey ?? taskId;
  const run = useTaskRun(runKey);
  const blankForm = client?.assignment && data.formCount ? JOURNAL_FORM : form;
  const sections = data.blank.sections(blankForm);
  const { done, total } = progressOf(sections, run.values);
  const now = useActivityClock(activityTimes(run.values));
  const started = run.startedAt !== undefined;
  // Если что-то уже написано (вышли и вернулись), открываем бланк, а не инструкцию
  const steps = taskSteps(options, data.blank.pages, sections, run.values, data.blank.variantLayout);
  const [current, setStep] = useState<TaskStep>(() => {
    if (!run.step) return started ? steps[1] : 'rules';
    const savedStep = run.step;
    return steps.includes(savedStep) ? savedStep : steps.find((step) => step.split('+')[0] === savedStep.split('+')[0] || step.startsWith(`${savedStep}:`)) ?? steps[1];
  });
  const step = steps.includes(current) ? current : steps[1];
  const at = steps.indexOf(step);
  const { completed: doneSteps, advance, resetProgress } = useTaskProgress(steps, sections, run.values, data.blank.late, at, goTo, run.passed);
  const lastStep = at === steps.length - 1;
  const [sheet, setSheet] = useState<'steps' | 'reset' | 'finish' | 'retry' | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  // Клиент выполнил задание: вместо результата экран «Спасибо»; у постоянного задания в нём номер записи
  const [finished, setFinished] = useState(false);
  const [record, setRecord] = useState<number>();
  const scrollRef = useRef<HTMLDivElement>(null);
  const timer = useRef<number>();
  const panel = useExerciseMotion(scrollRef, finished ? 'thanks' : step, at, started ? run.panel ?? 0 : undefined);
  const [saved, setSaved] = useState(true);
  const [completed, setCompleted] = useState<TaskValues>();
  const base = baseExercise(taskId);
  // В собственной версии задания шаг выбора времени может быть удалён.
  const review = base === 'worry' && sections.find(section => section.fields.some(field =>
    field.kind === 'text' && field.id === 'when' && field.schedule));
  function goTo(target: TaskStep, passed?: string[]) {
    const to = steps.indexOf(target);
    if (to === at) return;
    setStep(target);
    setTaskRunStep(runKey, target, passed);
  }
  // Свайп листает шаги, как кнопки «Далее» и «Назад»: влево — дальше, вправо — назад (на последнем шаге «Завершить» свайпом не нажимается)
  const swipe = usePassSwipe(scrollRef, at, !finished && sheet === null, (direction) => {
    if (direction > 0 && !lastStep) advance();
    else if (direction < 0 && step !== 'rules') goTo(steps[at - 1]);
  });

  useEffect(() => () => window.clearTimeout(timer.current), []);
  useEffect(() => {
    if (document.activeElement === document.body) scrollRef.current?.focus({ preventScroll: true });
  }, [step, finished]);

  const finish = () => {
    setSheet(null);
    const result = finishTaskRun(taskId, form, client?.assignment, client?.draftKey, options);
    if ('error' in result) {
      if (result.error === journalFailure) setSheet('retry');
      else notify(result.error);
      return;
    }
    feedback([10, 55, 10]);
    if (client && !client.toSelf) {
      setCompleted(result.values);
      setRecord(result.record);
      setFinished(true);
    } else onDone?.(result.id);
  };

  const notify = (text: string) => {
    setToast(text);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setToast(null), 3000);
  };
  const tryFinish = () => {
    const reviewTime = activityTime(run.values.text.when);
    if (review && (reviewTime === undefined || reviewTime > Date.now())) {
      const target = steps.find(id => id.split('+').includes(review.id));
      if (target && reviewTime === undefined) goTo(target);
      notify(reviewTime === undefined ? 'Укажите дату и время разбора беспокойств.'
        : 'Записи сохранены. Завершите задание после разбора беспокойств.');
      return;
    }
    const pending = run.values.entries.activities?.findIndex(entry =>
      valuesFilled(entry) && (activityTime(entry.text.when) ?? Infinity) > Date.now());
    if (pending !== undefined && pending >= 0 && sections.some(section =>
      section.fields.some(field => field.kind === 'entries' && field.id === 'activities' &&
        field.groups.some(group => group.fields.some(f => f.kind === 'text' && f.schedule))))) {
      const target = entryStep('plan', pending);
      if (steps.includes(target)) goTo(target);
      notify(activityTime(run.values.entries.activities[pending].text.when)
        ? 'План сохранён. Завершите задание после запланированного дела.'
        : 'Укажите дату и время выполнения дела.');
      return;
    }
    if (total > 0 && done === 0) {
      notify('Заполните хотя бы одно поле');
      return;
    }
    if (total === 0 && client?.assignment && !started) editTaskRun(runKey, (values) => values, step);
    if (done < total) setSheet('finish');
    else finish();
  };

  const rules = data.blank.rules(blankForm);
  const progress = { at, total: steps.length - 1, answered: doneSteps.size, onSteps: () => setSheet('steps') };
  const fill = step === 'rules' ? undefined : taskFill(steps, doneSteps, done, total, lastStep);
  const stripEl = <PassStrip {...progress} />;
  const continueLabel = client?.assignment ? 'Сохранить запись' : 'Завершить задание';
  const nextLabel = step === 'rules' ? (started ? 'Продолжить' : 'Начать') : lastStep ? continueLabel : 'Далее';
  const subtitle = client?.assignment
    ? `Запись ${journalDate(new Date(run.startedAt ?? Date.now()))}`
    : finished ? 'Завершение' : 'Прохождение';
  const strip = stripHost === undefined ? stripEl : stripHost ? createPortal(stripEl, stripHost) : null;

  return (
    <>
      {header ? <TaskPassHeader {...header} subtitle={subtitle} progress={finished ? undefined : progress} /> : !finished && strip}
      <div
        className="test-settings__scroll task-form-page task-pass__content exercise-stage"
        key={finished ? 'thanks' : step}
        ref={scrollRef}
        tabIndex={-1}
        aria-label={finished ? 'Завершение задания' : step === 'rules' ? REGULATION_TITLE : `Шаг ${at} из ${steps.length - 1}`}
        {...swipe}
      >
        {!finished && header && <MaterialCover item={header.task} compact={step !== 'rules'} />}
        {finished ? (
          <TaskDone material={header?.task} art={completed && <ExerciseFinish id={taskId} values={completed} />} text={options.completionText} record={record} limit={client?.permanent?.limit} />
        ) : step === 'rules' ? (
          <ClientIntro task message={client?.message ?? message} rules={rules} rulesTitle={data.blank.rulesTitle}
            facts={taskFacts(data, client?.deadline ?? TASK_DEADLINES[0], client?.permanent)} />
        ) : (
          <Exercise.Provider value={{ id: base, values: run.values, saved, reviewScheduled: Boolean(review) }}>
            <ActivityClock.Provider value={now}>
              <TaskForm data={data} form={blankForm} options={options} only={step} onEntryStep={(sectionId, index, group) => goTo(entryStep(sectionId, index, group))} values={run.values} onChange={(next) => {
                const { singlePage, comment, state, examples } = options;
                const ok = editTaskRun(runKey, () => next, step, panel.current, { form, singlePage, comment, state, examples });
                setSaved(ok);
                if (!ok) notify(taskDraftError(runKey) ?? 'Не удалось сохранить черновик на устройстве');
              }} />
            </ActivityClock.Provider>
          </Exercise.Provider>
        )}
      </div>

      <div className="test-settings__cta test-pass__cta">
        {!header && !finished && lastStep && <FillMeter done={done} total={total} />}
        {finished && client ? (
          <PassActions label={client.assignment ? 'К журналу' : 'Завершить'} progress={1} last onNext={client.onExit} />
        ) : (
          <PassActions label={nextLabel} last={lastStep}
            progress={fill} finish={fill === 1 ? { label: continueLabel, onClick: tryFinish } : undefined}
            onBack={at > 0 ? () => goTo(steps[at - 1]) : undefined}
            onNext={lastStep ? tryFinish : () => advance()} />
        )}

        {toast && <Toast text={toast} className="test-pass__toast" />}
      </div>

      {sheet === 'steps' && (
        <TaskStepMenu completed={doneSteps} steps={steps} sections={sections} active={step} stateTitle={data.blank.stateTitle} onClose={() => setSheet(null)}
          onReset={started ? () => setSheet('reset') : undefined}
          onSelect={(next) => {
            setSheet(null);
            goTo(next);
          }} />
      )}
      {sheet === 'retry' && (
        <ConfirmSheet title="Запись не сохранена" text="Ответы остались в открытом бланке. Проверьте доступ к хранилищу и свободное место."
          confirm="Повторить" cancel="К ответам" onConfirm={finish} onClose={() => setSheet(null)} />
      )}
      {sheet === 'finish' && (
        <ConfirmSheet title={client?.assignment ? 'Сохранить запись?' : 'Завершить задание?'} text={unfilledText(done, total)} confirm={client?.assignment ? 'Сохранить' : 'Завершить'} cancel="Вернуться" onConfirm={finish} onClose={() => setSheet(null)} />
      )}
      {sheet === 'reset' && (
        <ConfirmSheet
          title="Сбросить написанное?"
          text="Всё, что вы написали, будет удалено, и задание придётся начать сначала."
          confirm="Сбросить" danger
          onClose={() => setSheet(null)}
          onConfirm={() => {
            const error = resetTaskRun(runKey);
            setSheet(null);
            if (error) return notify(error);
            resetProgress();
            setStep('rules');
          }}
        />
      )}
    </>
  );
}
