import { isWhiteBackground } from '../../utils/appearance';
import { Switch } from '../Switch/Switch';
import { useAnswerMotion, ripple } from './TestMotion';
import { DeferredThought, Exercise, PredictionReview, SmerTrail } from './TaskMotion';
import { ActivityClock, ActivitySchedule } from './ActivitySchedule';
import { activityTime } from '../../data/activityTime';
import { useContext, useId, type CSSProperties, type ReactNode } from 'react';
import { IconTestChevronDown } from '../icons';
import { Collapse } from '../Collapse/Collapse';
import { DiaryAnswer } from './DiaryAnswer';
import { IconTaskState } from './TaskIcons';
import { taskProse } from '../../utils/typography';
import { CollapseCard, RegulationPanel } from './TestBlank';
import { TaskVariantMotionList } from './TaskVariantMotionList';
import { FormPanel, type PanelTextEditor } from './FormPanel';
import {
  emptyValues,
  entriesOf,
  entryFields,
  entryFilled,
  filledEntries,
  listOf,
  starterOf,
  tenPointRating,
  textAnswerOf,
  withTextAnswer,
  TASK_SCALE_LOW,
  TASK_SCALE_HIGH,
  type ChoiceField,
  type EntriesField,
  type ListField,
  type TaskField,
  type TaskSection,
  type TaskSettingsData,
  type TaskFormOptions,
  type TaskValues,
} from '../../data/taskValues';
import {
  Ask,
  Answer,
  AnswerField,
  AddButton,
  RemoveButton,
  Slider,
  PercentSlider,
  Factors,
  PieSummary,
  MAX_TEXT,
  MAX_FACTORS,
  emptyFactor,
  factorRows,
  named,
  useDiaryRows,
} from './TaskFields';
import './TaskForm.css';

/*
 * Бланк задания: те же карточки видит специалист в «Бланке задания», «Примере выполнения» и результате,
 * а клиент (и специалист, который проходит задание сам) заполняет их. Без `onChange` бланк показан только для просмотра.
 *
 * Поля и элементы выбора используют одну визуальную сетку во всех режимах.
 */

/** Выбор из вариантов: один — плитки с кружком, несколько — чипсы; в просмотре показан только выбранный */
function Choice({ field, picked, onChange, scope, descriptionId }: {
  field: ChoiceField;
  picked: number[];
  onChange?: (next: number[]) => void;
  scope?: string;
  descriptionId?: string;
}) {
  const label = named(scope, field.label);
  if (!onChange) {
    if (picked.length === 0) return <p className="tf-empty">Не заполнено</p>;
    return field.multiple ? (
      <ul className="tf-chips" aria-label={label} aria-describedby={descriptionId}>
        {picked.map((i) => (
          <li key={i} className="tf-chip tf-chip--static">
            {field.options[i]}
          </li>
        ))}
      </ul>
    ) : (
      <p className="task-answer">{field.options[field.values?.indexOf(picked[0]) ?? picked[0]]}</p>
    );
  }
  if (field.multiple && field.descriptions) {
    return (
      <ul className="tf-verdict" aria-label={label} aria-describedby={descriptionId}>
        {field.options.map((option, i) => {
          const checked = picked.includes(i);
          return (
            <li key={option}>
              <label className="tf-verdict__row">
                <span className="tf-entry-panel__title">{option}</span>
                <Switch label={option} checked={checked}
                  onChange={(on) => onChange(on ? [...picked, i].sort((a, b) => a - b) : picked.filter(p => p !== i))} />
              </label>
              <p className="tf-hint">{taskProse(field.descriptions?.[i] ?? '')}</p>
            </li>
          );
        })}
      </ul>
    );
  }
  if (field.multiple) {
    return (
      <ul className="tf-chips" aria-label={label} aria-describedby={descriptionId}>
        {field.options.map((option, i) => {
          const on = picked.includes(i);
          return (
            <li key={option}>
              <button
                type="button"
                className={`tf-chip${on ? ' tf-chip--on' : ''}`}
                aria-pressed={on}
                onClick={() => onChange(on ? picked.filter((p) => p !== i) : [...picked, i].sort((a, b) => a - b))}
              >
                {option}
              </button>
            </li>
          );
        })}
      </ul>
    );
  }
  return (
    <AnswerTiles labels={field.options} groupLabel={label} descriptionId={descriptionId}
      value={field.values ? field.values.indexOf(picked[0]) : picked[0]}
      onChange={(i) => onChange([field.values?.[i] ?? i])} />
  );
}

/** Список строк: доказательства «за» или «против». Строки можно добавлять и убирать (одна остаётся всегда) */
function List({ field, rows, onChange, scope, ratings }: { field: ListField; rows: string[]; onChange?: (next: string[]) => void; scope?: string; ratings?: (number | null)[] }) {
  const { listRef, keys } = useDiaryRows(rows.length);
  if (!onChange) {
    const filled = rows.map((line, index) => ({ line: line.trim(), score: ratings?.[index], number: index + 1 }))
      .filter(({ line, score }) => line || score != null);
    if (field.rating && filled.length && isWhiteBackground()) return (
      <ul className="tf-rating-list">
        {filled.map(({ line, score, number }) => (
          <li className="tf-diary-rating" key={number}>
            <Answer text={line || `${field.item ?? field.label} ${number}`} />
            {score != null && <Slider min={1} top={10} step={1} value={score} text={(v) => `${v}/10`}
              label={named(scope, line ? `Оценка: ${line}` : `Оценка эмоции ${number}`)} />}
          </li>
        ))}
      </ul>
    );
    return filled.length > 0 ? (
      <ul className="tf-bullets">
        {filled.map(({ line, score, number }) => (
          <li key={number}>{line || `${field.item ?? field.label} ${number}`}{score != null && ` · ${score}/10`}</li>
        ))}
      </ul>
    ) : (
      <p className="tf-empty">Не заполнено</p>
    );
  }
  const noun = field.item ?? field.label;
  return (
    <div className="tf-list">
      <ul ref={listRef} className="tf-list__rows">
        {rows.map((line, i) => {
          const label = rows.length > 1 ? `${noun} ${i + 1}` : noun;
          return (
            <li key={keys.rows[i]}>
              <AnswerField
                value={line}
                label={label}
                example={field.placeholder}
                hint={!field.item && rows.length === 1 ? field.hint : undefined}
                aria={named(scope, label)}
                onChange={(value) => onChange(rows.map((r, j) => (j === i ? value : r)))}
                end={rows.length > 1 ? <RemoveButton label={`Удалить: ${label}`} filled={Boolean(line.trim())} onClick={() => {
                  keys.rows.splice(i, 1);
                  onChange(rows.filter((_, j) => j !== i));
                }} /> : undefined}
              />
            </li>
          );
        })}
      </ul>
      {rows.length < field.max && <AddButton label={field.addLabel} onClick={() => onChange([...rows, ''])} />}
    </div>
  );
}

/**
 * Записи: страницы дневника, дела плана, беспокойства. У каждой те же поля, разложенные по группам («До дела», «После дела»), запись — плитка.
 * Лишнюю запись можно убрать (одна остаётся), добавить — до предела. В просмотре пустые записи не показаны.
 */
export type RenderTaskPanel = (action?: ReactNode, textEditor?: PanelTextEditor) => ReactNode;
function isQuestion(fields: TaskField[]): boolean {
  const [field] = fields;
  return fields.length === 1 && ((field.kind === 'text' && !field.schedule) || (field.kind === 'list' && Boolean(field.response)));
}

export type TaskBlockDecorator = (id: string, title: string, renderPanel: RenderTaskPanel, group?: number, question?: boolean) => ReactNode;
type DecorateGroup = (index: number, title: string, renderPanel: RenderTaskPanel, question?: boolean) => ReactNode;

function Entries({ field, values, onChange, showExamples, decorateGroup }: { field: EntriesField; values: TaskValues; onChange?: (next: TaskValues) => void; showExamples?: boolean; decorateGroup?: DecorateGroup }) {
  const list = entriesOf(field, values);
  const shown = onChange ? list : filledEntries(field, values);
  const { listRef, keys } = useDiaryRows<HTMLOListElement>(shown.length);
  const panels = field.layout === 'panels';
  const set = (next: TaskValues[]) => onChange?.({ ...values, entries: { ...values.entries, [field.id]: next } });
  if (shown.length === 0) return <p className="tf-empty">Не заполнено</p>;
  return (
    <>
      <ol ref={listRef} className="tf-entries">
        {shown.map((entry, i) => {
          const title = `${field.title} ${i + 1}`;
          const groups = (
            <EntryGroups field={field} entry={entry} title={title} panels={panels} showExamples={showExamples} decorateGroup={decorateGroup}
              onChange={onChange && ((next) => set(list.map((e, j) => (j === i ? next : e))))} />
          );
          return (
            <li key={keys.rows[i]} className={panels ? 'tf-entry-flow' : 'tf-entry'}>
              {(onChange || shown.length > 1 || field.id !== 'records') && (
                <div className={panels ? 'tf-entry-flow__header' : 'tf-entry__head'}>
                  <h5 className="tf-entry__title">{title}</h5>
                  {onChange && list.length > 1 && <RemoveButton label={`Удалить: ${title}`} filled={entryFilled(field, entry)} onClick={() => {
                    keys.rows.splice(i, 1);
                    set(list.filter((_, j) => j !== i));
                  }} />}
                </div>
              )}
              {decorateGroup ? <TaskVariantMotionList>{groups}</TaskVariantMotionList> : groups}
            </li>
          );
        })}
      </ol>
      {onChange && list.length < field.max && <AddButton label={field.addLabel} onClick={() => set([...list, emptyValues()])} />}
    </>
  );
}

/** Группы полей одной записи; поля из `skip` не показаны (их вынесли на последнюю страницу) */
function EntryGroups({ field, entry, title, skip = [], onChange, panels = false, groupIndex, showExamples, decorateGroup }: {
  field: EntriesField;
  entry: TaskValues;
  title: string;
  skip?: string[];
  onChange?: (next: TaskValues) => void;
  panels?: boolean;
  showExamples?: boolean;
  groupIndex?: number;
  decorateGroup?: DecorateGroup;
}) {
  const now = useContext(ActivityClock);
  const scheduled = field.groups.some(group => group.fields.some(f => f.kind === 'text' && f.schedule));
  const exercise = useContext(Exercise);
  const worry = exercise?.reviewScheduled && field.id === 'items';
  const when = activityTime(worry ? exercise.values.text.when : entry.text.when);
  const waiting = now !== null && (scheduled || worry) && (when === undefined || when > now);
  return (
    <>
      {exercise?.id === 'smer' && groupIndex !== undefined && <SmerTrail index={groupIndex} />}
      {field.groups.map((group, g) => {
        if (waiting && group.afterSchedule) return null;
        if (groupIndex !== undefined && groupIndex !== g) return null;
        const fields = group.fields.filter((inner) => !skip.includes(inner.id));
        const [first, ...rest] = fields;
        const groupTitle = group.title ?? (first && 'label' in first ? first.label : undefined) ?? 'Запись';
        if (!first) return null;
        if (panels) {
          const panel: RenderTaskPanel = (action, textEditor) => (
            <EntryPanel key={first.id} action={action} textEditor={textEditor} field={first} outlined
              section={{ ...group, id: first.id, title: groupTitle, fields }}
              letter={group.letter} showExamples={showExamples} rest={rest} entry={entry} scope={title} onChange={onChange} />
          );
          return decorateGroup ? decorateGroup(g, groupTitle, panel, isQuestion(fields)) : panel();
        }
        const body = (
          <div key={g} className="tf-group">
            {group.title && !decorateGroup && <p className="tf-group__title">{group.title}</p>}
            {!decorateGroup && (Boolean(group.instructions?.length) || (group.example && showExamples !== false)) && (
              <div className="tf-entry-panel__description">
                {group.instructions?.map((paragraph, index) => <p className="tf-hint" key={index}>{taskProse(paragraph)}</p>)}
                {group.example && showExamples !== false && (
                  <p className="tf-entry-panel__example"><strong>Пример:</strong> {taskProse(group.example)}</p>
                )}
              </div>
            )}
            {fields.map((inner) => (
              <FieldBody key={inner.id} field={inner} number={0} values={entry} scope={title} onChange={onChange} />
            ))}
          </div>
        );
        return decorateGroup ? decorateGroup(g, groupTitle,
          (action, textEditor) => <FormPanel title={groupTitle} diary action={action} textEditor={textEditor}
            instructions={group.instructions} example={showExamples === false ? undefined : group.example}>{() => body}</FormPanel>,
          isQuestion(fields)) : body;
      })}
    </>
  );
}

function DiaryList({ field, entry, scope, descriptionId, onChange }: {
  field: ListField;
  entry: TaskValues;
  scope?: string;
  descriptionId?: string;
  onChange: (next: TaskValues) => void;
}) {
  const fieldId = useId();
  const rows = listOf(field, entry).map((text, index) => ({ text, score: entry.listRatings?.[field.id]?.[index] ?? null }));
  const { listRef, keys } = useDiaryRows(rows.length);
  const update = (next: typeof rows) => onChange({
    ...entry,
    list: { ...entry.list, [field.id]: next.map(({ text }) => text) },
    ...(field.rating && { listRatings: { ...entry.listRatings, [field.id]: next.map(({ score }) => score) } }),
  });
  const change = (index: number, row: typeof rows[number]) => update(rows.map((item, i) => i === index ? row : item));
  return (
    <ul className="tf-diary-emotions" ref={listRef}>
      {rows.map((row, index) => {
        const label = `${field.item ?? 'Эмоция'} ${index + 1}`;
        const key = keys.rows[index];
        const id = `${fieldId}-${key}`;
        const emotion = row.text.trim();
        const remove = rows.length > 1 && (
          <RemoveButton label={`Удалить: ${label}`} filled={Boolean(emotion) || row.score !== null}
            onClick={() => {
              keys.rows.splice(index, 1);
              update(rows.filter((_, i) => i !== index));
            }} />
        );
        return (
          <li key={key}>
            <div className="tf-diary-emotions__row">
              <DiaryAnswer id={id} label={named(scope, label)} value={row.text} limit={MAX_TEXT}
                placeholder={field.placeholder} descriptionId={descriptionId} rows={field.rating ? 1 : 2}
                onChange={(text) => change(index, { ...row, text })}
                startAction={remove}
                rating={field.rating && (
                  <div className="tf-diary-emotions__rating">
                    <Slider value={row.score !== null && row.score >= 1 ? row.score : undefined}
                      onChange={(score) => change(index, { ...row, score })}
                      label={named(scope, emotion ? `Оценка: ${emotion}` : `Оценка эмоции ${index + 1}`)}
                      min={1} top={10} step={1} text={(score) => `${score}/10`} />
                  </div>
                )} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function EntryPanel({ title, field, section, instructions, letter, example, showExamples = true, outlined = Boolean(letter), rest = [], entry, scope, onChange, action, textEditor }: {
  textEditor?: PanelTextEditor;
  action?: ReactNode;
  title?: string;
  field: TaskField;
  section?: TaskSection;
  instructions?: string[];
  letter?: string;
  example?: string;
  showExamples?: boolean;
  outlined?: boolean;
  rest?: TaskField[];
  entry: TaskValues;
  scope?: string;
  onChange?: (next: TaskValues) => void;
}) {
  const inputId = useId();
  const exercise = useContext(Exercise);
  const paragraphs = section?.instructions ?? instructions ?? (field.kind === 'text' ? field.instructions : undefined)
    ?? ('hint' in field ? field.hint?.split('\n\n') : undefined);
  const label = 'label' in field ? field.label ?? 'Ваш ответ' : 'Ваш ответ';
  const list = field.kind === 'list' && (field.rating || field.response || section) && onChange ? listOf(field, entry) : undefined;
  const factors = field.kind === 'factors' && onChange ? factorRows(entry.factors[field.id] ?? []) : undefined;
  const addRow = field.kind === 'list' && list && onChange ? {
    open: list.length < field.max,
    label: field.addLabel,
    add: () => onChange({ ...entry, list: { ...entry.list, [field.id]: [...list, ''] } }),
  } : field.kind === 'factors' && factors && onChange ? {
    open: factors.length < MAX_FACTORS,
    label: field.addLabel,
    add: () => onChange({ ...entry, factors: { ...entry.factors, [field.id]: [...factors, emptyFactor()] } }),
  } : undefined;
  return (
    <FormPanel title={section?.title ?? title ?? label}
      className={field.kind === 'choice' && !field.multiple ? 'tf-entry-panel--state' : undefined} instructions={paragraphs} diary={outlined} letter={letter} callout={section?.callout} action={action} textEditor={textEditor}
      example={showExamples ? section?.example ?? example ?? (field.kind === 'text' ? field.example : undefined) : undefined}
      beforeDivider={field.kind === 'factors' && <PieSummary list={entry.factors[field.id] ?? []} ownLabel={field.ownLabel} />}
      footer={addRow && (
      <Collapse className="tf-entry-panel__footer" open={addRow.open}>
        <button type="button" className="profile__add" disabled={!addRow.open} onClick={addRow.add}>{addRow.label}</button>
      </Collapse>
    )}>
      {(descriptionId) => <>
        {onChange && exercise?.id === 'good-enough' && field.id === 'takeaway' && <PredictionReview values={entry} />}
        {field.kind === 'text' && field.schedule ? (
          <ActivitySchedule label={named(scope, label)} value={textAnswerOf(field, entry)}
            onChange={onChange && ((text) => onChange(withTextAnswer(field, entry, text)))} />
        ) : field.kind === 'text' ? (
          onChange ? (
            <DeferredThought value={textAnswerOf(field, entry)} enabled={exercise?.id === 'worry' && field.id === 'worry'}>
              <DiaryAnswer id={inputId} label={named(scope, label)} value={textAnswerOf(field, entry)} limit={MAX_TEXT}
                placeholder="Ваш ответ" descriptionId={descriptionId} rows={outlined ? 2 : 1}
                onChange={(text) => onChange(withTextAnswer(field, entry, text))} />
            </DeferredThought>
          ) : <Answer text={textAnswerOf(field, entry)} />
        ) : field.kind === 'list' && list && onChange ? (
          <DiaryList field={field} entry={entry} scope={scope} descriptionId={descriptionId} onChange={onChange} />
        ) : <FieldBody field={field} number={0} values={entry} scope={scope} onChange={onChange} panel={Boolean(section)} descriptionId={descriptionId} />}
        {rest.map((inner) => (
          <FieldBody key={inner.id} field={inner} number={0} values={entry} scope={scope} onChange={onChange} />
        ))}
      </>}
    </FormPanel>
  );
}

const DIARY_STATE_EMOJI = ['😣', '🙁', '😐', '🙂', '😄'];

/** Общие плитки для одиночного выбора и оценки состояния. */
function AnswerTiles({ labels, value, onChange, descriptionId, groupLabel, mood = false }: {
  groupLabel: string; mood?: boolean;
  labels: string[]; value?: number; onChange?: (i: number) => void; descriptionId?: string;
}) {
  const name = useId();
  const motion = useAnswerMotion<HTMLUListElement>(0, onChange ? value : undefined);
  const icon = (level: number) => descriptionId
    ? <span className="tf-option__emoji" data-mood={level} aria-hidden="true">{DIARY_STATE_EMOJI[level]}</span>
    : <IconTaskState level={level} className="tf-option__icon" />;
  return (
    <ul ref={motion} className="blank-answers" role="radiogroup"
      onPointerDown={onChange && (e => ripple(e.target as HTMLElement, e.clientX, e.clientY))}
      aria-label={groupLabel} aria-describedby={descriptionId}>
      {labels.map((label, i) => !onChange && value !== undefined && value !== i ? null : (
        <li key={label}>
          <label className={onChange ? "blank-answer" : "blank-answer blank-answer--locked"}>
            <input type="radio" className="blank-answer__input" name={name} checked={value === i} disabled={!onChange} onChange={() => onChange?.(i)} />
            <span className="blank-answer__radio" aria-hidden="true" />
            {mood && icon(i)}
            <span className="blank-answer__text">{label}</span>
          </label>
        </li>
      ))}
    </ul>
  );
}

// ——— Бланк ———

interface FieldProps {
  field: TaskField;
  /** Номер поля среди предложений: стоит перед началом */
  number: number;
  values: TaskValues;
  onChange?: (next: TaskValues) => void;
  /** Запись, в которой лежит поле («Запись 2»): входит в подпись поля для программы чтения */
  scope?: string;
  outlined?: boolean;
  panel?: boolean;
  descriptionId?: string;
}

function FieldBody({ field, number, values, onChange, scope, outlined, panel, descriptionId }: FieldProps) {
  const inputId = useId();
  const exercise = useContext(Exercise);
  const showSlider = (value?: number) => onChange || (isWhiteBackground() && value !== undefined);
  const text = field.kind === 'text' ? textAnswerOf(field, values) : values.text[field.id] ?? '';
  const setText = (value: string) => onChange?.(field.kind === 'text'
    ? withTextAnswer(field, values, value)
    : { ...values, text: { ...values.text, [field.id]: value } });

  switch (field.kind) {
    case 'sentence': {
      const picked = starterOf(field, values);
      if (!onChange) {
        return (
          <div className="tf-q">
            <p className="tf-prompt">
              <strong>{number}.</strong> {field.starters[picked]}
            </p>
            <Answer text={text} />
          </div>
        );
      }
      return (
        <div className="tf-q tf-sentence">
          <div className="tf-sentence__head">
            <span className="tf-sentence__number" aria-hidden="true">
              {number}
            </span>
            {/* Начало предложения: выбранное показано сразу, остальные — в списке */}
            <label className="tf-starter">
              <span className="tf-starter__value">{field.starters[picked]}</span>
              {!field.fixed && <IconTestChevronDown className="tf-starter__chevron" />}
              <select
                disabled={field.fixed} className="tf-starter__native"
                aria-label={`Начало предложения ${number}`}
                value={picked}
                onChange={(e) => onChange({ ...values, starter: { ...values.starter, [field.id]: Number(e.target.value) } })}
              >
                {field.starters.map((starter, i) => (
                  <option key={starter} value={i}>
                    {starter}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <AnswerField value={text} onChange={setText} label="Продолжите предложение" aria={named(scope, `Предложение ${number}`)} />
        </div>
      );
    }
    case 'text': {
      if (outlined) {
        const label = field.label ?? 'Ваш ответ';
        const hintId = field.hint ? `${inputId}-hint` : undefined;
        return (
          <div className="tf-q">
            <div className="tf-entry-panel__description">
              <Ask label={label} hint={field.hint} hintId={hintId} />
            </div>
            {onChange ? (
              <DiaryAnswer id={inputId} label={named(scope, label)} descriptionId={hintId}
                value={text} limit={MAX_TEXT} placeholder={field.placeholder ?? 'Ваш ответ'} rows={2} onChange={setText} />
            ) : <Answer text={text} />}
          </div>
        );
      }
      if (!onChange) {
        return (
          <div className="tf-q">
            <Ask label={field.label} hint={field.hint} />
            <Answer text={text} />
          </div>
        );
      }
      const label = field.label ?? 'Ваш ответ';
      return <AnswerField value={text} onChange={setText} label={label} hint={field.hint}
        example={field.placeholder} rows={field.rows} aria={named(scope, label)} />;
    }
    case 'percent': {
      const value = values.percent[field.id];
      const setPercent = (percent: number) => onChange?.({ ...values, percent: { ...values.percent, [field.id]: percent } });
      if (field.display) {
        const min = field.display === 'ten-point' ? 1 : 0;
        const score = value === undefined ? undefined : min ? tenPointRating(value) : Math.round(value / 10);
        const format = (rating: number) => `${rating}/10`;
        return showSlider(score) ? (
          <div className="tf-diary-rating">
            <Slider min={min} top={10} step={1} value={score} label={named(scope, field.label)} descriptionId={descriptionId}
              initial={exercise?.id === 'evidence' && field.id === 'after' ? values.percent.before : undefined}
              text={format} onChange={onChange && ((next) => setPercent(next * 10))} />
          </div>
        ) : score === undefined ? <p className="tf-empty">Не заполнено</p> : <p className="task-answer">{format(score)}</p>;
      }
      return (
        <div className={panel || outlined ? 'tf-q tf-diary-rating' : 'tf-q'}>
          {!panel && <Ask label={field.label} hint={field.hint} />}
          {showSlider(value) ? (
            <PercentSlider value={value} label={named(scope, field.label)} descriptionId={descriptionId} onChange={onChange && setPercent} />
          ) : value === undefined ? (
            <p className="tf-empty">Не заполнено</p>
          ) : (
            <p className="task-answer">{value}%</p>
          )}
        </div>
      );
    }
    case 'factors': {
      const list = values.factors[field.id] ?? [];
      return (
        <div className={panel ? 'tf-q tf-q--panel' : 'tf-q'}>
          {!panel && <Ask label={field.label} hint={field.hint} />}
          <Factors field={field} list={list} descriptionId={descriptionId} onChange={onChange && ((next) => onChange({ ...values, factors: { ...values.factors, [field.id]: next } }))} />
        </div>
      );
    }
    case 'scale': {
      const value = values.scale[field.id];
      return (
        <div className={panel || outlined ? 'tf-q tf-diary-rating' : 'tf-q'}>
          {!panel && <Ask label={field.label} hint={field.hint} />}
          {showSlider(value) ? (
            <Slider
              value={value}
              min={field.min}
              top={10}
              step={1}
              text={(score) => `${score}/10`}
              ends={[field.low || TASK_SCALE_LOW, field.high || TASK_SCALE_HIGH]}
              label={named(scope, field.label)}
              descriptionId={descriptionId}
              onChange={onChange && ((v) => onChange({ ...values, scale: { ...values.scale, [field.id]: v } }))}
            />
          ) : value === undefined ? (
            <p className="tf-empty">Не заполнено</p>
          ) : (
            <p className="task-answer">{value} из 10</p>
          )}
        </div>
      );
    }
    case 'choice':
      return (
        <div className="tf-q">
          {!panel && <Ask label={field.label} hint={field.hint} />}
          <Choice field={field} picked={values.choice[field.id] ?? []} scope={scope} descriptionId={descriptionId}
            onChange={onChange && ((next) => onChange({ ...values, choice: { ...values.choice, [field.id]: next } }))} />
        </div>
      );
    case 'list': {
      const rows = listOf(field, values);
      const legacyRating = field.rating && values.percent[field.rating.legacyPercentId];
      return (
        <div className="tf-q">
          {!panel && (!onChange || field.item || rows.length > 1) && <Ask label={field.label} hint={field.hint} />}
          <List field={field} rows={rows} scope={scope} ratings={values.listRatings?.[field.id]}
            onChange={onChange && ((next) => onChange({ ...values, list: { ...values.list, [field.id]: next } }))} />
          {!onChange && legacyRating !== undefined && (isWhiteBackground() ? (
            <div className="tf-diary-rating">
              <PercentSlider value={legacyRating} label="Сила эмоции" />
            </div>
          ) : (
            <div className="task-answer tf-intensity">
              Сила эмоции: {legacyRating}%
              <span role="meter" aria-label="Сила эмоции" aria-valuenow={legacyRating} aria-valuetext={`${legacyRating}%`}
                aria-valuemin={0} aria-valuemax={100} style={{ '--pos': `${legacyRating}%` } as CSSProperties} />
            </div>
          ))}
        </div>
      );
    }
    case 'entries':
      return <Entries field={field} values={values} onChange={onChange} />;
  }
}

/** Раздел бланка: карточка с заголовком, пояснением и полями. Если в нём записи, поля лежат на плитках, с общим полем карточки */
function TaskSectionCard({ section, values, onChange, outlined, showExamples, decorate, action, textEditor }: {
  textEditor?: PanelTextEditor;
  action?: ReactNode;
  section: TaskSection;
  values: TaskValues;
  onChange?: (next: TaskValues) => void;
  outlined?: boolean;
  showExamples?: boolean;
  decorate?: TaskBlockDecorator;
}) {
  const [first] = section.fields;
  if (!decorate && section.fields.length === 1 && first.kind === 'entries' && first.layout === 'panels') {
    return <div className="tf-entry-flow">
      {section.hint && <FormPanel title={section.title} diary className="tf-entry-panel--information"
        instructions={[section.hint]}>{() => null}</FormPanel>}
      <Entries field={first} values={values} onChange={onChange} showExamples={showExamples} /></div>;
  }
  let sentence = section.id === 'selection' ? 3 : 0;
  const fields = section.fields.map((field) => field.kind === 'entries' && decorate ? (
    <Entries key={field.id} field={field} values={values} onChange={onChange} showExamples={showExamples}
      decorateGroup={(index, title, panel, question) => decorate(section.id, title, panel, index, question)} />
  ) : (
    <FieldBody key={field.id} field={field} number={field.kind === 'sentence' ? ++sentence : 0}
      values={values} onChange={onChange} outlined={outlined} />
  ));
  if (outlined || action) {
    return (
      <FormPanel title={section.title} diary={outlined} action={action} textEditor={textEditor} instructions={section.instructions ?? section.hint?.split('\n\n')}
        example={showExamples === false ? undefined : section.example}>
        {() => <div className="tf-body tf-body--outlined">{fields}</div>}
      </FormPanel>
    );
  }
  const tiles = section.fields.some((f) => f.kind === 'entries');
  return (
    <CollapseCard title={section.title}>
      <div className={`tf-body${tiles ? ' tf-body--tiles' : ''}`}>
        {section.hint && <p className="tf-hint tf-intro">{taskProse(section.hint)}</p>}
        {fields}
      </div>
    </CollapseCard>
  );
}

/** Страница одной записи при выполнении («Беспокойство 2»): её поля без вынесенных на последнюю страницу; запись можно убрать, а новая открывается следующей страницей */
function EntryPage({
  section,
  field,
  late,
  index,
  groupIndex,
  values,
  onChange,
  onStep,
  showExamples,
}: {
  section: TaskSection;
  field: EntriesField;
  late: string[];
  index: number;
  groupIndex?: number;
  values: TaskValues;
  onChange: (next: TaskValues) => void;
  showExamples?: boolean;
  onStep?: (sectionId: string, index: number, groupIndex?: number) => void;
}) {
  const list = entriesOf(field, values);
  const entry = list[Math.min(index, list.length - 1)];
  const at = list.indexOf(entry);
  const title = `${field.title} ${at + 1}`;
  const set = (next: TaskValues[]) => onChange({ ...values, entries: { ...values.entries, [field.id]: next } });
  const panels = field.layout === 'panels';
  const remove = list.length > 1 && (
    <RemoveButton
      label={`Удалить: ${title}`}
      filled={entryFilled(field, entry)}
      onClick={() => {
        set(list.filter((_, j) => j !== at));
        onStep?.(section.id, Math.min(at, list.length - 2), field.stepByGroup ? 0 : undefined);
      }}
    />
  );
  const groups = (
    <EntryGroups field={field} entry={entry} title={title} skip={late} panels={panels} groupIndex={groupIndex} showExamples={showExamples}
      onChange={(next) => set(list.map((e, j) => (j === at ? next : e)))} />
  );
  const add = list.length < field.max && (groupIndex === undefined || groupIndex === field.groups.length - 1) && (
    <AddButton
      label={field.addLabel}
      onClick={() => {
        set([...list, emptyValues()]);
        onStep?.(section.id, list.length, field.stepByGroup ? 0 : undefined);
      }}
    />
  );

  if (panels) {
    return (
      <div className="tf-entry-flow">
        {field.max > 1 && (
          <div className="tf-entry-flow__header">
            <p>{title} из {list.length}</p>
            {remove}
          </div>
        )}
        {section.hint && <FormPanel title={section.title} diary className="tf-entry-panel--information"
          instructions={[section.hint]}>{() => null}</FormPanel>}
        {groups}
        {add}
      </div>
    );
  }

  return (
    <FormPanel title={title} diary action={remove} instructions={section.hint?.split('\n\n')}>
      {() => <div className="tf-body tf-body--outlined">{groups}{add}</div>}
    </FormPanel>
  );
}

/** Последняя страница записей: поля, вынесенные из записей («Насколько оно тревожит теперь?»), по одной плитке на запись */
function LateCard({ field, late, values, onChange }: { field: EntriesField; late: string[]; values: TaskValues; onChange?: (next: TaskValues) => void }) {
  const list = entriesOf(field, values);
  const set = (next: TaskValues[]) => onChange?.({ ...values, entries: { ...values.entries, [field.id]: next } });
  const lateFields = entryFields(field).filter((inner) => late.includes(inner.id));
  const first = entryFields(field).find((inner) => inner.kind === 'text');
  return (
    <div className="tf-entry-flow">
      {list.map((entry, i) => {
        const title = `${field.title} ${i + 1}`;
        const said = first ? (entry.text[first.id] ?? '').trim() : '';
        return (
          <FormPanel key={i} title={`После разбора · ${title}`} diary instructions={said ? [said] : undefined}>
            {() => <div className="tf-body tf-body--outlined">
              {lateFields.map(inner => (
                <FieldBody key={inner.id} field={inner} number={0} values={entry} scope={title} outlined
                  onChange={onChange && (next => set(list.map((e, j) => j === i ? next : e)))} />
              ))}
            </div>}
          </FormPanel>
        );
      })}
    </div>
  );
}

interface TaskFormProps {
  data: TaskSettingsData;
  form: string;
  /** Что включено в настройках: от этого зависит, что есть в бланке */
  options: TaskFormOptions;
  values: TaskValues;
  /** Без обработчика бланк показан только для просмотра */
  onChange?: (next: TaskValues) => void;
  /** Первой карточкой идёт инструкция (в бланке задания; при выполнении она на отдельном экране) */
  rules?: boolean;
  /** При выполнении бланк идёт страницами: сами поля, комментарий и состояние по отдельности. Без значения показано всё сразу */
  only?: string;
  /** Страница записи добавила или убрала запись: открыть запись с этим номером */
  onEntryStep?: (sectionId: string, index: number, groupIndex?: number) => void;
  decorate?: TaskBlockDecorator;
}

/** Бланк задания целиком: инструкция (по желанию), разделы с полями, комментарий и шкала состояния, если они включены */
export function TaskForm({ data, form, options, values, onChange, rules = false, only, onEntryStep, decorate }: TaskFormProps) {
  const sections = data.blank.sections(form);
  const wholePage = only === 'page';
  const ids = (only ?? '').split('+');
  const panelLayout = Boolean(data.blank.layout);
  const outlined = data.blank.layout === 'outlined';
  const separateTextPanels = panelLayout && sections.every((section) => section.fields.every((field) => field.kind === 'text'));
  const commentId = useId();
  const stateScale = (descriptionId?: string) => (
    <AnswerTiles mood groupLabel="Оценка состояния" labels={data.blank.state} value={values.state} descriptionId={descriptionId}
      onChange={onChange && ((state) => onChange({ ...values, state }))} />
  );
  return (
    <>
      {rules && !data.blank.variantLayout && <RegulationPanel task rules={data.blank.rules(form)} />}
      {sections.map((section) => {
        const entries = section.fields.find((f): f is EntriesField => f.kind === 'entries');
        const each = entries && ids.map((id) => new RegExp(`^each:${section.id}:(\\d+)(?::(\\d+))?$`).exec(id)).find(Boolean);
        if (entries && each && onChange) {
          return <EntryPage key={section.id} section={section} field={entries} late={data.blank.late ?? []} index={Number(each[1])}
            groupIndex={each[2] === undefined ? undefined : Number(each[2])} values={values} onChange={onChange} onStep={onEntryStep} showExamples={options.examples} />;
        }
        if (entries && ids.includes(`late:${section.id}`)) {
          return <LateCard key={section.id} field={entries} late={data.blank.late ?? []} values={values} onChange={onChange} />;
        }
        if (wholePage && section.layout === 'rules' && section === sections[0]) return null;
        if (!wholePage && only && only !== 'form' && !ids.includes(section.id)) return null;
        if (section.layout === 'rules' && !rules && !only) return null;
        let panel: RenderTaskPanel;
        if (section.layout === 'comment') {
          if (!options.comment) return null;
          panel = (action, textEditor) => (
            <FormPanel key={section.id} action={action} textEditor={textEditor} className="tf-completion" title={section.title} diary={outlined} instructions={section.instructions}
              example={options.examples === false ? undefined : section.example}>
              {(descriptionId) => onChange ? (
                <DiaryAnswer id={commentId} label="Ваш комментарий" placeholder="Ваш ответ" descriptionId={descriptionId}
                  rows={outlined ? 2 : 1} limit={MAX_TEXT} value={values.comment} onChange={(comment) => onChange({ ...values, comment })} />
              ) : <Answer text={values.comment} />}
            </FormPanel>
          );
        } else if (section.layout === 'state' || section.layout === 'mood') {
          if (section.layout === 'state' && !options.state) return null;
          panel = (action, textEditor) => (
            <FormPanel key={section.id} action={action} textEditor={textEditor}
              className={section.layout === 'state' ? 'tf-entry-panel--state tf-completion' : 'tf-entry-panel--state'} title={section.title} diary={outlined} instructions={section.instructions}
              example={options.examples === false ? undefined : section.example}>
              {(descriptionId) => section.layout === 'state' ? stateScale(descriptionId) : (
                <AnswerTiles mood groupLabel="Оценка состояния" labels={data.blank.state} value={values.choice[section.id]?.[0]} descriptionId={descriptionId}
                  onChange={onChange && ((value) => onChange({ ...values, choice: { ...values.choice, [section.id]: [value] } }))} />
              )}
            </FormPanel>
          );
        } else if (section.fields.length === 0) {
          panel = (action, textEditor) => (
            <FormPanel key={section.id} action={action} textEditor={textEditor} title={section.title} diary className="tf-entry-panel--information"
              instructions={section.instructions} example={options.examples === false ? undefined : section.example}>
              {() => null}
            </FormPanel>
          );
        } else if (section.layout === 'entry') {
          panel = (action, textEditor) => <EntryPanel textEditor={textEditor} key={section.id} action={action} section={section} field={section.fields[0]}
            entry={values} outlined={outlined} showExamples={options.examples} onChange={onChange} />;
        } else if (!decorate && separateTextPanels && section.fields.every((field) => field.kind === 'text')) {
          return section.fields.map((field) => (
            <EntryPanel key={field.id} field={field} entry={values} outlined={outlined} showExamples={options.examples} onChange={onChange} />
          ));
        } else {
          panel = (action, textEditor) => <TaskSectionCard textEditor={textEditor} key={section.id} action={action} section={section} values={values} onChange={onChange} outlined={outlined}
            showExamples={options.examples} decorate={decorate} />;
        }
        return decorate ? decorate(section.id, section.title, panel, undefined, isQuestion(section.fields)) : panel();
      })}
      {!data.blank.variantLayout && options.comment && (!only || wholePage || ids.includes('comment')) && (panelLayout ? (
        <FormPanel className="tf-completion" title="Комментарий" diary={outlined}
          instructions={[data.blank.commentHint.replace(/[^.!?…]$/, '$&.')]}>
          {(descriptionId) => onChange ? (
            <DiaryAnswer id={commentId} label="Ваш комментарий" placeholder="Ваш ответ" descriptionId={descriptionId}
              rows={outlined ? 2 : 1} limit={MAX_TEXT} value={values.comment} onChange={(comment) => onChange({ ...values, comment })} />
          ) : <Answer text={values.comment} />}
        </FormPanel>
      ) : (
        <CollapseCard title="Комментарий">
          <div className="tf-body">
            {onChange ? (
              <AnswerField value={values.comment} onChange={(comment) => onChange({ ...values, comment })} label="Ваш комментарий"
                hint={data.blank.commentHint} rows={3} />
            ) : (
              <Answer text={values.comment} />
            )}
          </div>
        </CollapseCard>
      ))}
      {!data.blank.variantLayout && options.state && (!only || wholePage || ids.includes('state')) && (panelLayout ? (
        <FormPanel className="tf-entry-panel--state tf-completion" title={data.blank.stateTitle ?? 'Как вы себя чувствуете?'} diary={outlined}
          instructions={[data.blank.stateHint ?? 'Оцените свои эмоции и переживания после задания.']}>{stateScale}</FormPanel>
      ) : (
        <CollapseCard title={data.blank.stateTitle ?? 'Как вы себя чувствуете?'}>
          <div className="tf-body">
            {data.blank.stateHint && <p className="tf-hint">{taskProse(data.blank.stateHint)}</p>}
            {stateScale()}
          </div>
        </CollapseCard>
      ))}
    </>
  );
}
