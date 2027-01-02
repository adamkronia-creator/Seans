import { moveToPanel } from './DocumentMotion';
import { isWhiteBackground } from '../../utils/appearance';
import { Exercise, tap } from './TaskMotion';
import { RollingValue } from './RollingValue';
import { useContext, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { IconPlus } from '../icons';
import IconTrash from '../../assets/icons/solar/trash-bin-minimalistic.svg?react';
import { ProseInput } from '../Prose/ProseInput';
import { ProseText } from '../Prose/ProseText';
import { DiaryAnswer } from './DiaryAnswer';
import { ConfirmSheet } from '../Frame/Frame';
import { taskProse } from '../../utils/typography';
import { ownShare, tenPointRating, TASK_SCALE_LOW, TASK_SCALE_HIGH, type PieFactor, type TaskField } from '../../data/taskValues';

export const MAX_TEXT = 3000;
export const MAX_FACTORS = 8;
/** Цвета долей «пирога»: спокойные, но различимые и на светлом, и на тёмном стекле; доля самого клиента — акцентным цветом */
const PIE_COLORS = [
  'var(--palette-orange)', 'var(--palette-slate)', 'var(--palette-mint)', 'var(--palette-pink)',
  'var(--palette-yellow)', 'var(--palette-cyan)', 'var(--palette-brown)', 'var(--palette-magenta)',
];
const colorOf = (i: number) => PIE_COLORS[i % PIE_COLORS.length];

// ——— Мелочи ———

/** Вопрос и пояснение под ним: сверху поля. Без вопроса остаётся одно пояснение */
export function Ask({ label, hint, hintId }: { label?: string; hint?: string; hintId?: string }) {
  if (!label && !hint) return null;
  return (
    <div className="tf-ask">
      {label && <p className="tf-prompt">{taskProse(label)}</p>}
      {hint && <p className="tf-hint" id={hintId}>{taskProse(hint)}</p>}
    </div>
  );
}

/** Ответы требуют подтверждения. После удаления список плавно освобождает место. */
export function RemoveButton({ label, onClick, filled }: { label: string; onClick: () => void; filled: boolean }) {
  const [confirm, setConfirm] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const remove = () => {
    const row = button.current?.closest('li');
    const list = row?.parentElement;
    if (!list || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      onClick();
      return;
    }
    const before = list.getBoundingClientRect().height;
    const positions = Array.from(list.children, (item) => [item, item.getBoundingClientRect().top] as const);
    list.getAnimations().find((animation) => animation.id === 'task-remove-row')?.cancel();
    flushSync(onClick);
    if (!list.isConnected) return;
    const after = list.getBoundingClientRect().height;
    const timing = { duration: 200, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' };
    if (before > after) {
      list.animate([{ height: `${before}px` }, { height: `${after}px` }], { ...timing, id: 'task-remove-row' });
    }
    for (const [item, top] of positions) {
      if (item === row || item.parentElement !== list) continue;
      const offset = top - item.getBoundingClientRect().top;
      if (offset > 0) item.animate([{ translate: `0 ${offset}px` }, { translate: 'none' }], timing);
    }
  };
  return (
    <>
      <button type="button" className="tf-remove" ref={button} aria-label={label} onClick={() => filled ? setConfirm(true) : remove()}>
        <IconTrash aria-hidden="true" />
      </button>
      {confirm && (
        <ConfirmSheet title="Удалить заполненный ответ?" text="Введённые в этом блоке данные будут удалены." confirm="Удалить" danger
          onClose={() => setConfirm(false)} onConfirm={() => { setConfirm(false); remove(); }} />
      )}
    </>
  );
}

export function AddButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" className="tf-add" onClick={onClick}>
      <IconPlus />
      {label}
    </button>
  );
}

// ——— Поля ———

interface AnswerFieldProps {
  value: string;
  onChange: (v: string) => void;
  label: string;
  example?: string;
  hint?: string;
  rows?: number;
  max?: number;
  /** Подпись с контекстом записи для скринридера. */
  aria?: string;
  end?: ReactNode;
}

/** Подпись и поле остаются на своих местах при фокусе и вводе. */
export function AnswerField({ value, onChange, label, example, hint, rows = 1, max = MAX_TEXT, aria, end }: AnswerFieldProps) {
  const id = useId();
  return (
    <div className="tf-answer-field">
      <div className="tf-ask">
        <span className="tf-prompt" onClick={() => document.getElementById(id)?.focus()}>{taskProse(label)}</span>
        {hint && <p className="tf-hint" id={`${id}-hint`}>{taskProse(hint)}</p>}
      </div>
      <div className={`tf-box${end ? ' tf-box--end' : ''}`}>
        <ProseInput id={id} className="tf-box__input" rows={rows} maxLength={max} value={value}
          placeholder={example} aria-label={aria ?? label} aria-describedby={hint ? `${id}-hint` : undefined} onChange={onChange} />
        {end}
      </div>
    </div>
  );
}

/** Ответ в просмотре: текст клиента акцентным цветом, пустой — тихой подписью */
export function Answer({ text }: { text?: string }) {
  return text?.trim() ? <p className="task-answer"><ProseText text={text} /></p> : <p className="tf-empty">Не заполнено</p>;
}

/**
 * Ползунок оценки на плитке: дорожка, справа число. `top` — верхний край шкалы, `cap` — выше чего поднять бегунок нельзя;
 * пока оценку не выбрали, бегунок пустое кольцо, а вместо числа тире. `ends` — подписи краёв под дорожкой.
 */
export function Slider({
  value,
  onChange,
  label,
  min = 0,
  top,
  step,
  cap = top,
  initial,
  text,
  ends = [TASK_SCALE_LOW, TASK_SCALE_HIGH],
  tone,
  descriptionId,
}: {
  value: number | undefined;
  onChange?: (v: number) => void;
  label: string;
  min?: number;
  top: number;
  step: number;
  cap?: number;
  initial?: number;
  text: (v: number) => string;
  ends?: [string, string];
  /** Цвет заливки дорожки, если не акцентный: у доли «пирога» — цвет её куска */
  tone?: string;
  descriptionId?: string;
}) {
  const endsId = useId();
  const exercise = useContext(Exercise);
  const shown = Math.max(min, Math.min(value ?? min, cap));
  return (
    <div className={`tf-slider${value === undefined ? ' tf-slider--unset' : ''}`} style={tone ? ({ '--tone': tone } as CSSProperties) : undefined}>
      <input
        type="range"
        disabled={!onChange}
        className="tf-slider__range"
        onPointerDown={(event) => {
          // На сенсорном экране range сам не снимает фокус с параметра варианта.
          if (document.activeElement?.closest('.task-variant__parameter')) {
            event.currentTarget.focus({ preventScroll: true });
          }
        }}
        min={min}
        max={top}
        step={step}
        value={shown}
        aria-label={label}
        aria-describedby={descriptionId ? `${descriptionId} ${endsId}` : endsId}
        aria-valuetext={value === undefined ? 'Не выбрано' : text(shown)}
        style={{ '--fill': ((shown - min) / (top - min)) * 100 } as CSSProperties}
        onChange={(e) => {
          const number = Math.min(Number(e.target.value), cap);
          if (exercise && number !== value && (number === min || number === cap)) tap();
          onChange?.(number);
        }}
        // Нажатие на начальную позицию не меняет значение input, но считается выбором.
        onPointerUp={(e) => value === undefined && onChange?.(Math.min(Number(e.currentTarget.value), cap))}
        onKeyDown={(e) => {
          if (e.key === 'Home' && value === undefined) onChange?.(min);
        }}
      />
      {initial !== undefined && <span className="prior-track" aria-hidden="true">
        <i style={{ left: (tenPointRating(initial) - min) / (top - min) * 100 + '%' }} />
      </span>}
      <output className="tf-slider__value"><RollingValue value={value === undefined ? undefined : shown} format={text} /></output>
      <div className="tf-slider__ends" id={endsId}>
        <span>{ends[0]}</span>
        <span>{ends[1]}</span>
      </div>
      {initial !== undefined && <small className="prior-score">Первичная оценка · {tenPointRating(initial)}/10</small>}
    </div>
  );
}

/** Ползунок процентов (0–100, шаг 5) */
export function PercentSlider({ value, onChange, label, max = 100, tone, descriptionId }: {
  value: number | undefined;
  onChange?: (v: number) => void;
  label: string;
  max?: number;
  tone?: string;
  descriptionId?: string;
}) {
  return <Slider value={value} onChange={onChange} label={label} descriptionId={descriptionId}
    top={100} step={5} cap={max} text={(v) => `${v}%`} tone={tone} />;
}

/** Кольцо долей: доли факторов своими цветами, остаток — доля самого клиента акцентным */
function PieChart({ factors, ownLabel }: { factors: PieFactor[]; ownLabel: string }) {
  const R = 46;
  const C = 2 * Math.PI * R;
  const own = ownShare(factors);
  const slices = [...factors.map((f, i) => ({ key: i, percent: f.percent, color: colorOf(i) })), { key: 'own', percent: own, color: 'var(--action-primary)' }];
  const gap = slices.filter(s => s.percent > 0).length > 1 ? 1.2 : 0;
  let offset = 0;
  return (
    <figure className="tf-pie">
      <div className="tf-pie__ring">
        <svg className="tf-pie__svg" viewBox="0 0 120 120" role="img" aria-label={`${ownLabel}: ${own}%`}>
          <circle className="tf-pie__track" cx="60" cy="60" r={R} fill="none" strokeWidth="20" />
          {slices.map((s) => {
            const len = (C * s.percent) / 100;
            const circle = (
              <circle
                key={s.key}
                className="pie-slice"
                data-filled={s.percent > 0}
                cx="60"
                cy="60"
                r={R}
                fill="none"
                stroke={s.color}
                strokeWidth="20"
                strokeDasharray={`${Math.max(len - gap, 0)} ${C}`}
                strokeDashoffset={-offset}
                transform="rotate(-90 60 60)"
              />
            );
            offset += len;
            return circle;
          })}
        </svg>
        <div className="tf-pie__center" aria-hidden="true">
          <strong><RollingValue value={own} format={(value) => `${value}%`} /></strong>
          <span>{ownLabel}</span>
        </div>
      </div>
    </figure>
  );
}

/** Подпись для программы чтения: у полей записи впереди номер записи, иначе у трёх записей были бы три одинаковых «Ситуация» */
export const named = (scope: string | undefined, label: string) => (scope ? `${scope}: ${label}` : label);

export function useDiaryRows<T extends HTMLUListElement | HTMLOListElement = HTMLUListElement>(count: number) {
  const listRef = useRef<T>(null);
  const previousCount = useRef(count);
  useLayoutEffect(() => {
    const added = count > previousCount.current;
    previousCount.current = count;
    if (!added) return;
    const list = listRef.current;
    const row = list?.lastElementChild;
    if (!list || !(row instanceof HTMLElement)) return;
    const page = list.closest<HTMLElement>('.test-settings__scroll');
    if (page && isWhiteBackground()) moveToPanel(page, row, 'nearest');
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (!list.classList.contains('tf-diary-emotions')) {
      if (!isWhiteBackground()) return;
      // У записи может быть несколько экранов полей. Открываем её начало без растяжения всей страницы.
      const head = row.querySelector('.tf-entry-flow__header') ?? row;
      head.animate([{ opacity: .4, translate: '0 8px' }, { opacity: 1, translate: 'none' }],
        { duration: 205, easing: 'cubic-bezier(.2,.8,.25,1)' });
      return;
    }
    row.animate([
      { gridTemplateRows: '0fr', opacity: 0, overflow: 'clip' },
      { gridTemplateRows: '1fr', opacity: 1, overflow: 'clip' },
    ], { duration: 220, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' });
  }, [count]);
  const keys = useRef({ next: 0, rows: [] as number[] }).current;
  while (keys.rows.length < count) keys.rows.push(keys.next++);
  return { listRef, keys };
}

export const emptyFactor = (): PieFactor => ({ name: '', percent: 0 });
export const factorRows = (list: PieFactor[]) => list.length ? list : [emptyFactor()];

export function PieSummary({ list, ownLabel }: { list: PieFactor[]; ownLabel: string }) {
  return (
    <div className="tf-pie-summary">
      <PieChart factors={list} ownLabel={ownLabel} />
      <div className="tf-own">
        <span className="tf-dot tf-dot--own" />
        <span className="tf-own__label">{ownLabel}</span>
        <strong className="tf-own__value"><RollingValue value={ownShare(list)} format={(value) => `${value}%`} /></strong>
      </div>
    </div>
  );
}

/** Кольцо долей и поля в стиле дневника, с ползунком цвета соответствующего сегмента. */
export function Factors({ field, list, onChange, descriptionId }: {
  field: Extract<TaskField, { kind: 'factors' }>;
  list: PieFactor[];
  onChange?: (next: PieFactor[]) => void;
  descriptionId?: string;
}) {
  const fieldId = useId();
  const rows = factorRows(list);
  const { listRef, keys } = useDiaryRows(rows.length);

  if (!onChange) {
    if (isWhiteBackground() && list.length) return (
      <ul className="tf-rating-list">
        {list.map((factor, i) => (
          <li className="tf-diary-rating" key={i}>
            <Answer text={factor.name} />
            <PercentSlider value={factor.percent} label={`Доля фактора ${i + 1}`} tone={colorOf(i)} />
          </li>
        ))}
      </ul>
    );
    return list.length ? (
      <ul className="tf-legend">
        {list.map((factor, i) => (
          <li key={i}>
            <span className="tf-dot" style={{ background: colorOf(i) }} />
            <span className="tf-legend__name">{factor.name}</span>
            <span className="tf-legend__value">{factor.percent}%</span>
          </li>
        ))}
      </ul>
    ) : null;
  }

  const patch = (index: number, change: Partial<PieFactor>) => onChange(rows.map((factor, i) => (i === index ? { ...factor, ...change } : factor)));
  return (
    <ul className="tf-diary-emotions" ref={listRef}>
      {rows.map((factor, i) => {
        const key = keys.rows[i];
        const others = rows.reduce((sum, item, j) => (j === i ? sum : sum + item.percent), 0);
        return (
          <li key={key}>
            <div className="tf-diary-emotions__row">
              <DiaryAnswer id={`${fieldId}-${key}`} label={`Фактор ${i + 1}`} value={factor.name} limit={400}
                placeholder={field.namePlaceholder} descriptionId={descriptionId}
                startAction={rows.length > 1 && (
                  <RemoveButton label={`Удалить фактор ${i + 1}`} filled={Boolean(factor.name.trim() || factor.percent > 0)}
                    onClick={() => {
                      keys.rows.splice(i, 1);
                      onChange(rows.filter((_, j) => j !== i));
                    }} />
                )}
                onChange={(name) => patch(i, { name })}
                rating={
                  <div className="tf-diary-emotions__rating">
                    <PercentSlider value={factor.percent} max={100 - others} label={`Доля фактора ${i + 1}`}
                      tone={colorOf(i)} onChange={(percent) => patch(i, { percent })} />
                  </div>
                } />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
