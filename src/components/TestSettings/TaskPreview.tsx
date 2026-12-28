import { MaterialCover } from './MaterialCover';
import { isWhiteBackground } from '../../utils/appearance';
import { useTaskProgress } from './useTaskProgress';
import { baseExercise, Exercise, ExerciseFinish, useExerciseMotion } from './TaskMotion';
import { TestWallpaper } from './TestWallpaper';
import './TestDocument.css';
import { useRef, useState } from 'react';
import type { LibraryTask } from '../../data/library';
import { JOURNAL_FORM, emptyValues, progressOf, type PermanentRule, type TaskFormOptions, type TaskSettingsData, type TaskValues } from '../../data/taskValues';
import { ClientIntro, TaskDone, taskFacts } from './ClientParts';
import { FillMeter, PassStrip, TaskPassButtons, TaskPassHeader, TaskStepMenu, entryStep, taskSteps } from './PassParts';
import { TaskForm } from './TaskForm';
import { TestHeader } from './TestHeader';
import { feedback, usePassSwipe } from './usePassSwipe';
import './TestPreview.css';

interface TaskPreviewProps {
  task: LibraryTask;
  data: TaskSettingsData;
  form: string;
  options: TaskFormOptions;
  deadline: string;
  message: string;
  permanent?: PermanentRule;
  onClose: () => void;
}

/** Предпросмотр повторяет шаги и навигацию прохождения. Введённые ответы остаются в окне. */
export function TaskPreview({ task, data, form, options, deadline, message, permanent, onClose }: TaskPreviewProps) {
  const blankForm = permanent && data.formCount ? JOURNAL_FORM : form;
  const [current, setStep] = useState('rules');
  const [values, setValues] = useState<TaskValues>(emptyValues);
  const [choosing, setChoosing] = useState(false);
  const sections = data.blank.sections(blankForm);
  const steps = taskSteps(options, data.blank.pages, sections, values, data.blank.variantLayout);
  const step = steps.includes(current) ? current : steps[1];
  const at = steps.indexOf(step);
  const { completed: doneSteps, advance, resetProgress } = useTaskProgress(steps, sections, values, data.blank.late, at, next => setStep(next));
  const [finished, setFinished] = useState(false);
  const scroll = useRef<HTMLDivElement>(null);
  useExerciseMotion(scroll, finished ? 'thanks' : step, at);
  const last = at === steps.length - 1;
  const compact = data.blank.layout === 'outlined';
  const progress = !compact && last && !finished ? progressOf(sections, values) : null;
  const swipe = usePassSwipe(scroll, finished && isWhiteBackground() ? -2 : at, !choosing, (direction) => {
    if (finished && direction < 0) setFinished(false);
    else if (!finished && direction < 0 && at > 0) setStep(steps[at - 1]);
    else if (!finished && direction > 0 && !last) advance();
  });
  const label = step === 'rules' ? 'Начать' : last ? (permanent ? 'Сохранить запись' : 'Завершить задание') : 'Далее';
  const stepProgress = { at, total: steps.length - 1, answered: doneSteps.size, onSteps: () => setChoosing(true) };

  return (
    <div id="preview" className="tp tp--inline">
      <div className="tp__phone test-document task-document" data-hscroll>
        <TestWallpaper testId={task.variantBaseId ?? task.id} />
        {compact || isWhiteBackground() ? (
          <TaskPassHeader task={task} subtitle={finished ? 'Завершение' : 'Прохождение'} onBack={onClose} progress={finished ? undefined : stepProgress} />
        ) : (
          <>
            <TestHeader test={task} kind="task" client={{}} status="Просмотр задания" />
            {!finished && <PassStrip {...stepProgress} />}
          </>
        )}
        <div ref={scroll} className="test-settings__scroll task-form-page tp__screen exercise-stage" key={finished ? 'thanks' : step} {...swipe}>
          {!finished && <MaterialCover item={task} compact={step !== 'rules'} />}
          {finished ? (
            <TaskDone material={task} art={<ExerciseFinish id={task.id} values={values} />} text={options.completionText} record={permanent ? 1 : undefined} limit={permanent?.limit} />
          ) : step === 'rules' ? (
            <ClientIntro task message={message} rules={data.blank.rules(blankForm)} rulesTitle={data.blank.rulesTitle} facts={taskFacts(data, deadline, permanent)} />
          ) : (
            <Exercise.Provider value={{ id: baseExercise(task.id), values }}>
              <TaskForm data={data} form={blankForm} options={options} only={step} values={values} onChange={setValues}
                onEntryStep={(sectionId, index, group) => setStep(entryStep(sectionId, index, group))} />
            </Exercise.Provider>
          )}
        </div>
        <div className="test-settings__cta test-pass__cta tp__footer">
          {progress && <FillMeter {...progress} />}
          {finished ? (
            <TaskPassButtons capsule={compact} label="К регламенту" onNext={() => { setFinished(false); resetProgress(); setValues(emptyValues()); setStep('rules'); }} />
          ) : (
            <TaskPassButtons capsule={compact} label={label} advance={!last}
              onBack={at > 0 ? () => setStep(steps[at - 1]) : undefined}
              onNext={last ? () => { feedback([10, 55, 10]); setFinished(true); } : () => advance()} />
          )}
        </div>
      </div>
      {choosing && (
        <TaskStepMenu completed={doneSteps} steps={steps} sections={sections} active={step} stateTitle={data.blank.stateTitle} onClose={() => setChoosing(false)}
          onSelect={(next) => { setChoosing(false); setStep(next); }} />
      )}
    </div>
  );
}
