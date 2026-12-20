import type { LibraryItem } from './library';
import { TASKS } from './taskContent';
import { getTaskVariant, hasRepeatAnswers, type TaskVariantBlock, type TaskVariantDraft, type TaskVariantPrompt } from './taskVariants';
import type { EntryGroup, TaskField, TaskSection, TaskSettingsData } from './taskValues';

/*
 * Поиск настроек задания: описание, бланк, пример выполнения. Подключает тексты заданий (taskContent.ts),
 * поэтому нужен только экранам настройки, выполнения и результата; всем остальным хватает taskValues.ts.
 */

export * from './taskValues';

function sectionText(section: TaskSection) {
  const field = section.fields.length === 1 ? section.fields[0] : undefined;
  const text = field?.kind === 'text' ? field : undefined;

  return {
    description: (section.instructions ?? text?.instructions)?.join('\n\n') ?? section.hint ?? text?.hint ?? '',
    example: section.example ?? text?.example ?? section.callout ?? '',
  };
}

function groupText(group: EntryGroup): TaskVariantPrompt {
  const field = group.fields[0];
  return {
    title: group.title ?? (field && 'label' in field ? field.label : undefined) ?? 'Запись',
    description: group.instructions?.join('\n\n') ?? (field && 'hint' in field ? field.hint : undefined) ?? '',
    example: group.example ?? (field?.kind === 'text' ? field.example : undefined) ?? group.callout ?? '',
  };
}

const paragraphs = (value: string) => value ? value.split(/\n\s*\n/) : [];

const specialBlocks = (draft: TaskVariantDraft, base: TaskSettingsData, form: string): TaskVariantBlock[] => [
  { id: 'variant-rules', kind: 'rules', title: 'Регламент выполнения', description: draft.rulesEdited ? draft.rules : base.blank.rules(form).join('\n\n'), example: '', edited: draft.rulesEdited ? { description: true } : undefined },
  ...draft.blocks,
  { id: 'comment', kind: 'comment', title: 'Комментарий', description: base.blank.commentHint, example: '' },
  { id: 'state', kind: 'state', title: base.blank.stateTitle ?? 'Как вы себя чувствуете?', description: base.blank.stateHint ?? 'Оцените свои эмоции и переживания после задания.', example: '' },
];

// В прежних вариантах несколько полей редактировались как одна группа.
// Разворачиваем её в том же месте, сохраняя собственный текст у первого поля.
export function currentTaskDraft(draft: TaskVariantDraft, base: TaskSettingsData): TaskVariantDraft {
  if (draft.structureVersion === 2) return draft;
  const sections = base.blank.sections(base.defaultForm ?? '');
  const blocks = draft.blocks.flatMap((block): TaskVariantBlock[] => {
    if (block.kind !== 'original') return [block];
    const id = block.sourceId ?? block.id;
    const extra = draft.baseId === 'should' && id === 'sentences' ? 'selection'
      : draft.baseId === 'worry' && id === 'plan' ? 'minutes' : undefined;
    if (extra) {
      const section = sections.find(item => item.id === extra);
      if (!section) return [block];
      return [block, {
        kind: 'original', title: section.title, ...sectionText(section),
        id: block.sourceId ? block.id + '-' + extra : extra, sourceId: block.sourceId ? extra : undefined,
      }];
    }
    const split = draft.baseId === 'activation' && id === 'plan' ? [[0, 1, 2], [3, 4, 5]]
      : draft.baseId === 'worry' && id === 'worries' ? [[0, 1], [2, 3, 4]] : undefined;
    const entry = sections.find(section => section.id === id)?.fields[0];
    if (!split || !block.groups || entry?.kind !== 'entries') return [block];
    const groups = block.groups.flatMap((group, i) =>
      (split[group.sourceIndex ?? i] ?? []).map((sourceIndex, index) => ({
        ...(index ? groupText(entry.groups[sourceIndex]) : group), sourceIndex, copyId: group.copyId,
      })));
    return [{ ...block, groups }];
  });
  return { ...draft, structureVersion: 2, blocks };
}

export function taskVariantDraft(task: Pick<LibraryItem, 'title' | 'id' | 'description' | 'catalogDescription'>, data: TaskSettingsData, form: string): TaskVariantDraft {
  const saved = getTaskVariant(task.id);
  const base = (saved && TASKS[saved.baseId]) ?? data;
  const original = base.blank.sections(form);
  const draft: TaskVariantDraft = saved ? currentTaskDraft(saved, base) : {
    structureVersion: 2,
    baseId: task.id,
    title: `${task.title} — мой вариант`,
    cardDescription: task.catalogDescription ?? task.description,
    description: data.intro,
    goal: data.goal,
    rules: data.blank.rules(form).join('\n\n'),
    blocks: original.map((section) => ({ id: section.id, kind: 'original', title: section.title, ...sectionText(section) })),
  };

  return {
    ...draft,
    ordered: true,
    duration: draft.duration ?? base.duration,
    age: draft.age ?? base.age,
    blocks: (draft.ordered ? draft.blocks : specialBlocks(draft, base, form)).map((block) => {
      const section = original.find(({ id }) => id === (block.sourceId ?? block.id));
      if (!section || block.kind !== 'original') return block;
      const entries = section.fields.find((field) => field.kind === 'entries');
      const text = sectionText(section);
      const groups = block.groups ?? entries?.groups.map(groupText);
      return {
        ...block,
        title: block.edited?.title ? block.title : section.title,
        description: block.edited?.description ? block.description : text.description,
        example: block.edited?.example ? block.example : text.example,
        groups: groups?.map((group, index) => {
          const sourceIndex = group.sourceIndex ?? index;
          const source = entries?.groups[sourceIndex];
          if (!source) return { ...group, sourceIndex };
          const prompt = groupText(source);
          return {
            ...group,
            sourceIndex,
            title: group.edited?.title ? group.title : prompt.title,
            description: group.edited?.description ? group.description : prompt.description,
            example: group.edited?.example ? group.example : prompt.example,
          };
        }),
      };
    }),
  };
}

function copyField(field: TaskField, prefix: string): TaskField {
  const id = `${prefix}-${field.id}`;
  if (field.kind === 'entries') {
    // Поля записи уже изолированы по ID записи.
    return { ...field, id };
  }
  if (field.kind === 'list' && field.rating) {
    return { ...field, id, rating: { legacyPercentId: `${prefix}-${field.rating.legacyPercentId}` } };
  }
  return { ...field, id };
}

function questionField(field: Extract<TaskField, { kind: 'text' }>, prompt: TaskVariantPrompt): TaskField {
  if (prompt.repeatAnswers === undefined && !prompt.answers?.length) return field;
  const response = { legacyChoices: prompt.answers };
  if (!hasRepeatAnswers(prompt)) return { ...field, response };
  return {
    kind: 'list',
    id: field.id,
    label: field.label ?? 'Ответ',
    item: 'Ответ',
    placeholder: field.placeholder ?? 'Ваш ответ',
    addLabel: 'Добавить ответ',
    count: 1,
    max: Infinity,
    response,
  };
}

export function variantSection(block: TaskVariantBlock, state: string[], original?: TaskSection): TaskSection {
  const instructions = paragraphs(block.description);
  const example = block.example || undefined;
  if (original) {
    if (!block.sourceId && !block.edited && !block.groups && !block.answers && block.repeatAnswers === undefined) return original;
    const [field] = original.fields;
    const singleText = original.fields.length === 1 && field.kind === 'text';
    const fields = original.fields.map((entry) => {
      if (entry.kind === 'entries' && block.groups) {
        return {
          ...entry,
          groups: block.groups.flatMap((prompt, index) => {
            const group = entry.groups[prompt.sourceIndex ?? index];
            if (!group) return [];
            const edited = prompt.edited;
            const fields = prompt.copyId ? group.fields.map((item) => copyField(item, prompt.copyId!)) : group.fields;
            const [first] = group.fields;
            const sourceField = first?.kind === 'text' ? first : undefined;
            const repeat = fields.length === 1 && sourceField && hasRepeatAnswers(prompt);
            return {
              ...group,
              ...(edited?.title ? { title: prompt.title } : {}),
              ...(edited?.description ? { instructions: paragraphs(prompt.description) } :
                repeat ? { instructions: group.instructions ?? sourceField?.instructions ?? sourceField?.hint?.split('\n\n') } : {}),
              ...(edited?.example ? (group.callout && !group.example ? { callout: prompt.example } : { example: prompt.example }) : repeat ? { example: group.example ?? sourceField?.example } : {}),
              fields: fields.map((item) => {
                if (item.kind !== 'text') return item;
                const text = {
                  ...item,
                  ...(edited?.description ? { hint: undefined, instructions: undefined } : {}),
                  ...(edited?.example ? { example: undefined } : {}),
                };
                return fields.length === 1 ? questionField(text, prompt) : text;
              }),
            };
          }),
        };
      }
      if (!singleText || entry.kind !== 'text') return entry;
      return questionField({
        ...entry,
        label: block.edited?.title ? block.title : entry.label,
        instructions: block.edited?.description ? undefined : entry.instructions,
        hint: block.edited?.description ? undefined : entry.hint,
        example: block.edited?.example ? undefined : entry.example,
      }, block);
    });
    return {
      ...original,
      id: block.id,
      ...(block.edited?.title ? { title: block.title } : {}),
      ...(block.edited?.description ? { instructions, hint: undefined } :
        singleText && hasRepeatAnswers(block) ? { instructions: original.instructions ?? field.instructions ?? (original.hint ?? field.hint)?.split('\n\n') } : {}),
      ...(block.edited?.example ? (original.callout && !original.example ? { callout: block.example } : { example: block.example }) :
        singleText && hasRepeatAnswers(block) ? { example: original.example ?? field.example } : {}),
      layout: singleText && (block.edited || hasRepeatAnswers(block)) ? 'entry' : original.layout,
      fields: block.sourceId ? fields.map((item) => copyField(item, block.id)) : fields,
    };
  }

  const kind = block.kind;
  const layout = kind === 'rules' || kind === 'comment' || kind === 'state' || kind === 'mood' ? kind : undefined;
  const fields: TaskField[] = [];
  if (block.kind === 'scale') fields.push({ kind: 'scale', id: block.id, label: block.title, min: block.min, low: block.low, high: block.high });
  if (block.kind === 'text') fields.push(questionField({ kind: 'text', id: block.id, label: block.title }, block));
  if (block.kind === 'mood') fields.push({ kind: 'choice', id: block.id, label: block.title, options: state });
  return { id: block.id, title: block.title, instructions, example, layout: layout ?? (fields.length ? 'entry' : undefined), fields };
}

/** Настройки исходного задания или сохранённой копии. */
export function taskSettings(task: Pick<LibraryItem, 'id'>): TaskSettingsData | undefined {
  const variant = getTaskVariant(task.id);
  if (!variant) return TASKS[task.id];
  const base = TASKS[variant.baseId];
  if (!base) return undefined;
  const draft = currentTaskDraft(variant, base);
  const blocks = draft.ordered ? draft.blocks : specialBlocks(draft, base, base.defaultForm ?? '');
  const firstRules = blocks[0]?.kind === 'rules' ? blocks[0] : undefined;
  const entrySteps = new Set(base.blank.pages?.flat().filter((step) => step.startsWith('each:')).map((step) => step.slice(5)));
  const lateSteps = new Set(base.blank.pages?.flat().filter((step) => step.startsWith('late:')).map((step) => step.slice(5)));
  const stateBlock = blocks.find((block) => block.kind === 'state');

  return {
    ...base,
    lead: undefined,
    intro: variant.description,
    goal: variant.goal,
    duration: variant.duration ?? base.duration,
    age: variant.age ?? base.age,
    volume: base.formCount ? base.volume : { label: 'Количество блоков', value: String(blocks.length), unit: ['блок', 'блока', 'блоков'] },
    blank: {
      ...base.blank,
      variantLayout: true,
      rulesTitle: firstRules?.title,
      stateTitle: stateBlock?.title ?? base.blank.stateTitle,
      rules: (form, medium) => {
        if (!firstRules) return [];
        const rules = firstRules.edited?.description ? paragraphs(firstRules.description) : base.blank.rules(form, medium);
        return firstRules.example ? [...rules, `Пример: ${firstRules.example}`] : rules;
      },
      sections: (form, medium) => {
        const original = base.blank.sections(form, medium);
        const ordered = draft.ordered ? blocks : specialBlocks(draft, base, form);
        return ordered.flatMap((block) => {
          const source = original.find((entry) => entry.id === (block.sourceId ?? block.id));
          const current = block.kind === 'rules' && !block.edited?.description
            ? { ...block, description: variant.rulesEdited ? variant.rules : base.blank.rules(form, medium).join('\n\n') }
            : block;
          return block.kind !== 'original' || source ? [variantSection(current, base.blank.state, source)] : [];
        });
      },
      pages: [
        ...blocks.filter((block) => block !== firstRules).map((block) => [
          entrySteps.has(block.sourceId ?? block.id) ? `each:${block.id}` : block.id,
        ]),
        ...blocks.filter((block) => lateSteps.has(block.sourceId ?? block.id)).map(({ id }) => [`late:${id}`]),
      ],
    },
  };
}
