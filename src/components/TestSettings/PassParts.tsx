import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { entriesOf, plural, type EntriesField, type TaskFormOptions, type TaskSection, type TaskValues } from '../../data/taskValues';
import IconSteps from '../../assets/icons/solar/list-ordered.svg?react';
import IconBack from '../../assets/icons/solar/arrow-left.svg?react';
import IconBackStep from '../../assets/icons/solar/alt-arrow-left.svg?react';
import IconNextStep from '../../assets/icons/solar/alt-arrow-right.svg?react';
import { Frame } from '../Frame/Frame';
import { SheetOverlay } from '../EditSheet/SheetOverlay';
import { useSheet } from '../EditSheet/useSheet';
import { REGULATION_TITLE } from './FormPanel';
import type { LibraryTask } from '../../data/library';
import { taskApproachName } from '../../data/libraryMeta';
import { getTaskVariant } from '../../data/taskVariants';
import '../EditSheet/EditSheet.css';
import './TestPass.css';
import './TaskHeader.css';

/** Окно с вопросом и двумя кнопками: подтвердить сброс или завершение с пустыми полями */
export function ConfirmSheet({
  title,
  text,
  confirm,
  cancel = 'Отмена',
  onConfirm,
  onClose,
}: {
  title: string;
  text: string;
  confirm: string;
  cancel?: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  useSheet(onClose);
  return (
    <SheetOverlay onClose={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title}>
        <div className="sheet__header">
          <h2 className="sheet__heading">{title}</h2>
        </div>
        <div className="sheet__body">
          <p className="test-pass__confirm">{text}</p>
        </div>
        <div className="sheet__footer">
          <button type="button" className="sheet__button" onClick={onClose}>
            {cancel}
          </button>
          <button type="button" className="sheet__button sheet__button--primary" onClick={onConfirm}>
            {confirm}
          </button>
        </div>
      </div>
    </SheetOverlay>
  );
}

/** «Заполнено: 3 из 10» (у теста «Отвечено») и полоса: сколько уже сделано; «Сбросить» стоит справа, когда есть что сбрасывать */
export function FillMeter({ label = 'Заполнено', done, total, onReset }: { label?: string; done: number; total: number; onReset?: () => void }) {
  return (
    <>
      <div className="test-pass__meta">
        <span>
          {label}: {done} из {total}
        </span>
        {onReset && (
          <button type="button" className="test-pass__reset" onClick={onReset}>
            Сбросить
          </button>
        )}
      </div>
      <div className="test-pass__bar" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
        <span style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
      </div>
    </>
  );
}

/**
 * Полоса шагов под шапкой задания: «Шаг 2 из 5» и сегменты по числу шагов (пройденные бледнее, текущий яркий).
 */
export function PassStrip({ at: step, total, onSteps }: { at: number; total: number; onSteps?: () => void }) {
  // Шага, которого уже нет (запись убрали), в счётчике не бывает: номер всегда в пределах полосы
  const at = Math.min(Math.max(step, 0), total);
  const intro = at === 0;
  return (
    <div className="pass-strip">
      <div className="pass-strip__row">
        <span className="pass-strip__step">{intro ? REGULATION_TITLE : `Шаг ${at} из ${total}`}</span>
        {onSteps ? (
          <button type="button" className="pass-strip__steps" onClick={onSteps} aria-haspopup="dialog">
            <IconSteps aria-hidden="true" />
            Все шаги
          </button>
        ) : (
          intro && (
            <span className="pass-strip__count">
              {total} {plural(total, ['шаг', 'шага', 'шагов'])}
            </span>
          )
        )}
      </div>
      <PassProgress at={at} total={total} />
    </div>
  );
}

function PassProgress({ at, total }: { at: number; total: number }) {
  return (
    <div className="pass-strip__bar" role="progressbar" aria-label="Шаги задания" aria-valuemin={0} aria-valuemax={total} aria-valuenow={at}>
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={`pass-strip__seg${i + 1 < at ? ' pass-strip__seg--done' : i + 1 === at ? ' pass-strip__seg--now' : ''}`} />
      ))}
    </div>
  );
}

export function TaskPassHeader({ task, onBack, progress, trailing, variantEditor }: {
  task: LibraryTask;
  onBack: () => void;
  progress?: { at: number; total: number; onSteps: () => void };
  trailing?: ReactNode;
  variantEditor?: boolean;
}) {
  const subtitle = variantEditor || getTaskVariant(task.id) ? 'Свой вариант' : taskApproachName(task.id) ?? 'Задание';
  return (
    <header className="test-settings__header task-pass-header">
      <div className="task-pass-header__row" data-variant-editor={variantEditor || undefined}>
        <button type="button" className="task-pass-header__action task-header-disc task-header-disc--start task-pass-header__back" aria-label="Назад" onClick={onBack}>
          <IconBack aria-hidden="true" />
        </button>
        <span className="task-pass-header__avatar" style={{ backgroundColor: task.tint }}>
          <img src={task.icon} alt="" />
        </span>
        <div className="task-pass-header__heading">
          <h1 className="task-pass-header__title" title={task.title}>{task.title}</h1>
          <span className="task-pass-header__subtitle" title={subtitle}>{subtitle}</span>
        </div>
        <div className="task-pass-header__trailing">
          {progress ? (
            <button type="button" className="task-pass-header__action task-pass-header__steps" aria-haspopup="dialog"
              aria-label={`Все шаги. ${progress.at === 0 ? `${REGULATION_TITLE}. Шагов: ${progress.total}` : `Шаг ${progress.at} из ${progress.total}`}`}
              onClick={progress.onSteps}>
              {progress.at} / {progress.total}
            </button>
          ) : trailing}
        </div>
      </div>
      {progress && <PassProgress at={progress.at} total={progress.total} />}
    </header>
  );
}

/** Текст окна «Завершить задание?», когда заполнены не все поля */
export const unfilledText = (done: number, total: number) => `Заполнено ${done} из ${total}. Пустые поля в результате будут отмечены как «Не заполнено»: их можно пропустить.`;

/** Страницы выполнения задания: инструкция, поля, затем комментарий и «Как вы себя чувствуете?», если они включены в настройках */
export type TaskStep = string;
export const entryStep = (sectionId: string, index: number, group?: number): TaskStep =>
  group === undefined ? `each:${sectionId}:${index}` : `each:${sectionId}:${index}:${group}`;
/**
 * Страницы: 'rules', затем 'form' (всё сразу, комментарий отдельно) или группы из `pages` (через «+»), затем 'state'.
 * 'each:<раздел>' — по странице на каждую запись раздела ('each:worries:2'), поэтому страниц столько, сколько записей.
 */
export const taskSteps = (options: TaskFormOptions, pages: string[][] | undefined, sections: TaskSection[], values: TaskValues, variantLayout?: boolean): TaskStep[] => options.singlePage ? ['rules', 'page'] : [
  'rules',
  ...(pages
    ? pages.flatMap((group) => {
        const each = /^each:(.+)$/.exec(group[0]);
        if (each) {
          const field = sections.find((section) => section.id === each[1])?.fields.find((f): f is EntriesField => f.kind === 'entries');
          return Array.from({ length: field ? entriesOf(field, values).length : 1 }, (_, i) => i)
            .flatMap((i) => field?.stepByGroup
              ? field.groups.map((_, g) => entryStep(each[1], i, g))
              : [entryStep(each[1], i)]);
        }
        const ids = group.filter((id) => (id !== 'comment' || options.comment) && (id !== 'state' || options.state)).join('+');
        return ids ? [ids] : [];
      })
    : ['form', ...(options.comment ? ['comment'] : [])]),
  ...(!variantLayout && options.state ? ['state'] : []),
];

function stepTitle(step: TaskStep, sections: TaskSection[], stateTitle?: string) {
  if (step === 'rules') return REGULATION_TITLE;
  if (step === 'page') return 'Задание целиком';
  if (step === 'form') return sections.length === 1 ? sections[0].title : 'Основные вопросы';
  const [first, sectionId, index, group] = step.split(':');
  if (first === 'each') {
    const field = sections.find(({ id }) => id === sectionId)?.fields.find((item): item is EntriesField => item.kind === 'entries');
    const record = `${field?.title ?? 'Запись'} ${Number(index) + 1}`;
    const item = field?.groups[Number(group)];
    const start = item?.fields[0];
    const title = item?.title ?? (start && 'label' in start ? start.label : undefined);
    return title ? `${record} · ${title}` : record;
  }
  if (first === 'late') return 'После разбора';
  if (first === 'comment') return sections.find(({ layout }) => layout === 'comment')?.title ?? 'Комментарий';
  if (first === 'state') return stateTitle ?? 'Самочувствие';
  return sections.find(({ id }) => id === first)?.title ?? 'Вопросы задания';
}

export function TaskStepMenu({ steps, sections, active, stateTitle, onSelect, onClose, onReset }: {
  steps: TaskStep[];
  sections: TaskSection[];
  active: TaskStep;
  stateTitle?: string;
  onSelect: (step: TaskStep) => void;
  onClose: () => void;
  onReset?: () => void;
}) {
  const trigger = useRef(document.activeElement);
  const current = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    current.current?.focus();
    return () => {
      if (trigger.current instanceof HTMLElement && trigger.current.isConnected) trigger.current.focus({ preventScroll: true });
    };
  }, []);

  return (
    <Frame title="Шаги задания" onClose={onClose} footer={onReset && (
      <button type="button" className="sheet__button sheet__button--danger" onClick={onReset}>Сбросить ответы</button>
    )}>
      <ol className="sheet__card task-step-menu">
        {steps.map((step, index) => {
          const [main, ...rest] = step.split('+');
          const detail = rest.map((part) => stepTitle(part, sections, stateTitle)).join(' · ');
          return (
            <li key={step}>
              <button type="button" className="sheet__row task-step-menu__button" ref={active === step ? current : undefined}
                aria-current={active === step ? 'step' : undefined} onClick={() => onSelect(step)}>
                <span className="task-step-menu__number" aria-hidden="true">{index || '–'}</span>
                <span>
                  {stepTitle(main, sections, stateTitle)}
                  {detail && <span className="task-step-menu__detail">{detail}</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </Frame>
  );
}

export function TaskPassButtons({ label, onNext, onBack, advance = false, capsule = false }: {
  label: string;
  onNext: () => void;
  onBack?: () => void;
  advance?: boolean;
  capsule?: boolean;
}) {
  return (
    <div className={`test-pass__buttons task-pass__buttons${capsule ? ' task-pass__buttons--capsule' : ''}`}>
      {onBack && (
        <button type="button" className="test-pass__back" onClick={onBack}>
          <IconBackStep aria-hidden="true" />Назад
        </button>
      )}
      <button type="button" className="test-settings__cta-button" onClick={onNext}>
        {label}{advance && <IconNextStep aria-hidden="true" />}
      </button>
    </div>
  );
}
