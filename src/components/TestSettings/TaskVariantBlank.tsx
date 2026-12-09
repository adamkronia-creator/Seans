import { useState, type CSSProperties, type ReactNode } from 'react';
import { IconCaseEdit, IconPlus } from '../icons';
import IconTitle from '../../assets/icons/solar/document-text.svg?react';
import IconTime from '../../assets/icons/solar/clock-circle.svg?react';
import IconAge from '../../assets/icons/solar/user.svg?react';
import IconUp from '../../assets/icons/solar/alt-arrow-up.svg?react';
import IconDown from '../../assets/icons/solar/alt-arrow-down.svg?react';
import IconCopy from '../../assets/icons/solar/copy.svg?react';
import IconTrash from '../../assets/icons/solar/trash-bin-minimalistic.svg?react';
import { useLongPress } from '../../utils/useLongPress';
import { useDoubleActivate } from '../../utils/useDoubleActivate';
import type { TaskVariantBlock, TaskVariantDraft, TaskVariantPrompt } from '../../data/taskVariants';
import { emptyValues, type TaskFormOptions, type TaskSettingsData } from '../../data/taskValues';
import { FormPanel } from './FormPanel';
import { AutoTextarea } from '../EditSheet/AutoTextarea';
import { TaskForm, type TaskBlockDecorator } from './TaskForm';
import { TaskVariantEditor, type VariantEditorField } from './TaskVariantEditor';

type Target = { id: string; group?: number };
type Command = 'up' | 'down' | 'copy' | 'remove';

const NEW_BLOCKS = [
  { kind: 'info', label: 'Текст', title: 'Пояснение' },
  { kind: 'text', label: 'Вопрос', title: 'Открытый вопрос' },
  { kind: 'scale', label: 'Шкала', title: 'Оценка' },
] as const;

const interactive = (target: EventTarget | null) =>
  target instanceof Element && Boolean(target.closest('button, a, input, textarea, select, [contenteditable]'));

function EditablePanel({ title, renderPanel, onEdit, onSelect, tools, selected }: {
  title: string;
  renderPanel: (action: ReactNode) => ReactNode;
  onEdit: () => void;
  onSelect: () => void;
  tools: ReactNode;
  selected: boolean;
}) {
  const { handlers, swallow } = useLongPress(onSelect);
  const press = 'onPointerDown' in handlers ? handlers : undefined;
  const { onPointerUp: doubleTap } = useDoubleActivate(onEdit, !selected);
  const owns = (target: EventTarget | null, root: HTMLElement) =>
    target instanceof Element && target.closest('.task-variant__block') === root && !interactive(target);
  const action = (
    <div className="task-variant__controls" style={{ '--variant-control-count': selected ? 4 : 1 } as CSSProperties}>
      <div className={`task-variant__control-layer${selected ? '' : ' task-variant__control-layer--visible'}`} aria-hidden={selected || undefined}>
        <button type="button" className="composer__emoji" aria-label={`Редактировать: ${title}`}
          tabIndex={selected ? -1 : undefined} aria-keyshortcuts="Shift+F10" onClick={onEdit}
          onKeyDown={(event) => {
            if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
              event.preventDefault();
              onSelect();
            }
          }}>
          <IconCaseEdit aria-hidden="true" />
        </button>
      </div>
      <div className={`task-variant__control-layer task-variant__tools${selected ? ' task-variant__control-layer--visible' : ''}`}
        role="group" aria-label={`Действия блока «${title}»`} aria-hidden={!selected || undefined}>
        {tools}
      </div>
    </div>
  );
  return (
    <div className="task-variant__block" data-selected={selected || undefined}
      onPointerDown={(event) => {
        if (owns(event.target, event.currentTarget)) press?.onPointerDown(event);
      }}
      onPointerMove={press?.onPointerMove} onPointerCancel={press?.onPointerCancel} onPointerLeave={press?.onPointerLeave}
      onPointerUp={(event) => {
        press?.onPointerUp();
        if (owns(event.target, event.currentTarget)) doubleTap(event);
      }}
      onContextMenu={(event) => {
        if (owns(event.target, event.currentTarget)) press?.onContextMenu(event);
      }}
      onClick={(event) => {
        if (owns(event.target, event.currentTarget) && !swallow(event) && selected) onSelect();
      }}
      onKeyDown={(event) => { if (selected && event.key === 'Escape') onSelect(); }}>
      {renderPanel(action)}
    </div>
  );
}

function ParameterRow({ label, value, icon, multiline, onSave }: {
  label: string;
  value: string;
  icon: ReactNode;
  multiline?: boolean;
  onSave: (value: string) => boolean;
}) {
  const [draft, setDraft] = useState<string>();
  const finish = (current: string) => {
    const next = current.trim();
    if (next !== value && (next || multiline) && !onSave(next)) return;
    setDraft(undefined);
  };
  return (
    <label className="task-variant__parameter">
      <span className="profile__field-icon" aria-hidden="true">{icon}</span>
      <span className="task-variant__parameter-text">
        {multiline ? (
          <AutoTextarea rows={1} aria-label={label} value={draft ?? value} onChange={setDraft}
            onBlur={(event) => finish(event.currentTarget.value)} />
        ) : (
          <input aria-label={label} value={draft ?? value} onChange={(event) => setDraft(event.currentTarget.value)}
            onBlur={(event) => finish(event.currentTarget.value)} onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                event.preventDefault();
                event.currentTarget.blur();
              }
              if (event.key === 'Escape') {
                event.currentTarget.value = value;
                event.currentTarget.blur();
              }
            }} />
        )}
        <span className="profile__field-label">{label}</span>
      </span>
    </label>
  );
}

function promptFields(prompt: TaskVariantPrompt): VariantEditorField[] {
  return [
    { key: 'title', label: 'Название блока', value: prompt.title },
    { key: 'description', label: 'Описание', value: prompt.description },
    { key: 'example', label: 'Пример', value: prompt.example },
  ];
}

function updatePrompt<T extends TaskVariantPrompt>(prompt: T, values: Record<string, string>): T {
  const edited = { ...prompt.edited };
  const out = { ...prompt };
  for (const key of ['title', 'description', 'example'] as const) {
    if (values[key] === prompt[key]) continue;
    edited[key] = true;
    out[key] = values[key];
  }
  return { ...out, edited };
}

function copyBlock(block: TaskVariantBlock): TaskVariantBlock {
  const id = `block-${crypto.randomUUID()}`;
  if (block.kind === 'rules') return { ...block, id, kind: 'info' };
  if (block.kind === 'comment') return { ...block, id, kind: 'text' };
  if (block.kind === 'state') return { ...block, id, kind: 'mood' };
  return { ...block, id, ...(block.kind === 'original' ? { sourceId: block.sourceId ?? block.id } : {}) };
}

export function TaskVariantBlank({ draft, data, form, options, commit }: {
  draft: TaskVariantDraft;
  data: TaskSettingsData;
  form: string;
  options: TaskFormOptions;
  commit: (draft: TaskVariantDraft) => boolean;
}) {
  const [values, setValues] = useState(emptyValues);
  const [selected, setSelected] = useState<Target>();
  const [editing, setEditing] = useState<Target>();
  const [pendingBlock, setPendingBlock] = useState<TaskVariantBlock>();

  const locate = (target: Target) => draft.blocks.find((block) => block.id === target.id);
  const matches = (target: Target) => selected?.id === target.id && selected.group === target.group;
  function startEdit(target: Target) {
    setSelected(undefined);
    setPendingBlock(undefined);
    setEditing(target);
  }

  function changeOrder<T>(items: T[], index: number, command: Command, copy: (item: T) => T): T[] {
    const next = [...items];
    if (command === 'copy') next.splice(index + 1, 0, copy(next[index]));
    else if (command === 'remove') next.splice(index, 1);
    else {
      const other = index + (command === 'up' ? -1 : 1);
      [next[index], next[other]] = [next[other], next[index]];
    }
    return next;
  }

  function runCommand(target: Target, command: Command) {
    const blockIndex = draft.blocks.findIndex(({ id }) => id === target.id);
    if (blockIndex < 0) return;
    const block = draft.blocks[blockIndex];
    const group = target.group;
    let blocks: TaskVariantBlock[];
    if (group === undefined) {
      blocks = changeOrder(draft.blocks, blockIndex, command, copyBlock);
    } else if (block.groups) {
      const groups = changeOrder(block.groups, group, command, (prompt) => ({ ...prompt, copyId: `group-${crypto.randomUUID()}` }));
      blocks = draft.blocks.map((item) => item === block ? { ...block, groups } : item);
    } else {
      return;
    }
    if (commit({ ...draft, blocks })) {
      if (command === 'remove') setSelected(undefined);
      else if (group !== undefined && (command === 'up' || command === 'down')) {
        setSelected({ ...target, group: group + (command === 'up' ? -1 : 1) });
      }
    }
  }

  const decorate: TaskBlockDecorator = (id, title, renderPanel, group) => {
    const block = locate({ id });
    const target = { id, group };
    const index = group ?? draft.blocks.findIndex((item) => item.id === id);
    const count = group === undefined ? draft.blocks.length : block?.groups?.length ?? 0;
    const active = matches(target);
    const key = group === undefined ? id : block?.groups?.[group]?.copyId ?? block?.groups?.[group]?.sourceIndex ?? group;
    if (editing?.id === id && editing.group === group && blockEditor) {
      return <div key={key}>{blockEditor}</div>;
    }
    const tabIndex = active ? undefined : -1;
    return (
      <EditablePanel key={key} renderPanel={renderPanel} title={title} onEdit={() => startEdit(target)}
        onSelect={() => setSelected(active ? undefined : target)} selected={active}
        tools={
          <>
            <button type="button" className="composer__emoji" tabIndex={tabIndex} aria-label="Поместить выше" disabled={index <= 0} onClick={() => runCommand(target, 'up')}><IconUp aria-hidden="true" /></button>
            <button type="button" className="composer__emoji" tabIndex={tabIndex} aria-label="Поместить ниже" disabled={index >= count - 1} onClick={() => runCommand(target, 'down')}><IconDown aria-hidden="true" /></button>
            <button type="button" className="composer__emoji" tabIndex={tabIndex} aria-label="Скопировать блок" onClick={() => runCommand(target, 'copy')}><IconCopy aria-hidden="true" /></button>
            <button type="button" className="composer__emoji" tabIndex={tabIndex} aria-label="Удалить блок" disabled={count <= 1} onClick={() => runCommand(target, 'remove')}><IconTrash aria-hidden="true" /></button>
          </>
        } />
    );
  };

  function addBlock({ kind, title }: (typeof NEW_BLOCKS)[number]) {
    const block: TaskVariantBlock = {
      id: `block-${crypto.randomUUID()}`, kind, title, description: '', example: '',
      ...(kind === 'scale' ? { low: 'Совсем нет', high: 'Максимальная оценка' } : {}),
    };
    startEdit({ id: block.id });
    setPendingBlock(block);
  }

  const details = [
    { key: 'title', label: 'Название задания', value: draft.title, icon: <IconTitle /> },
    { key: 'duration', label: 'Время выполнения', value: draft.duration ?? data.duration, icon: <IconTime /> },
    { key: 'age', label: 'Возраст', value: draft.age ?? data.age, icon: <IconAge /> },
  ] as const;
  const extraDetails = [
    { key: 'cardDescription', label: 'Описание для карточки в чате', value: draft.cardDescription },
    { key: 'description', label: 'Описание задания', value: draft.description },
    { key: 'goal', label: 'Цель задания', value: draft.goal },
  ] as const;
  const block = editing ? pendingBlock ?? locate(editing) : undefined;
  const group = editing?.group;
  const prompt = group === undefined ? block : block?.groups?.[group];
  const closeEditor = () => { setEditing(undefined); setPendingBlock(undefined); };

  function saveBlock(fields: Record<string, string>) {
    if (!block || !prompt) return false;
    const updated = group === undefined
      ? { ...updatePrompt(block, fields), ...(block.kind === 'scale' ? { low: fields.low, high: fields.high } : {}) }
      : { ...block, groups: block.groups?.map((item, index) => index === group ? updatePrompt(item, fields) : item) };
    return commit({ ...draft, blocks: pendingBlock ? [...draft.blocks, updated] : draft.blocks.map((item) => item === block ? updated : item) });
  }

  const blockEditor = prompt && (
    <TaskVariantEditor title={pendingBlock ? 'Новый блок' : 'Редактирование блока'} onClose={closeEditor}
      fields={[
        ...promptFields(prompt),
        ...(block?.kind === 'scale' ? [
          { key: 'low', label: 'Подпись к 0', value: block.low ?? '' },
          { key: 'high', label: 'Подпись к 10', value: block.high ?? '' },
        ] : []),
      ]} onSave={saveBlock} />
  );

  return (
    <>
      <FormPanel title="Параметры задания" diary className="task-variant__parameters">
        {() => (
          <>
            <div className="task-variant__details">
              {details.map(({ key, ...row }) =>
                <ParameterRow key={key} {...row} onSave={(value) => commit({ ...draft, [key]: value })} />)}
            </div>
            <details className="task-variant__extra">
              <summary>Описание и цель</summary>
              <div className="task-variant__details">
                {extraDetails.map(({ key, ...row }) =>
                  <ParameterRow key={key} {...row} icon={<IconTitle />} multiline onSave={(value) => commit({ ...draft, [key]: value })} />)}
              </div>
            </details>
          </>
        )}
      </FormPanel>
      <TaskForm data={data} form={form} options={options} values={values} onChange={setValues} rules decorate={decorate} />
      <div className="task-variant__add" role="group" aria-label="Добавить блок">
        {NEW_BLOCKS.map((type) => (
          <button key={type.kind} type="button" onClick={() => addBlock(type)}><IconPlus aria-hidden="true" />{type.label}</button>
        ))}
      </div>
      {pendingBlock && blockEditor}
    </>
  );
}
