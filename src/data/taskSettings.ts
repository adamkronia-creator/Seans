import type { LibraryItem } from './library';
import { TASKS } from './taskContent';
import { getTaskVariant, type TaskVariantBlock, type TaskVariantDraft } from './taskVariants';
import type { EntryGroup, TaskSection, TaskSettingsData } from './taskValues';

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

function groupText(group: EntryGroup) {
  const field = group.fields[0];
  return {
    title: group.title ?? (field && 'label' in field ? field.label : undefined) ?? 'Запись',
    description: group.instructions?.join('\n\n') ?? (field && 'hint' in field ? field.hint : undefined) ?? '',
    example: group.example ?? (field?.kind === 'text' ? field.example : undefined) ?? '',
  };
}

const paragraphs = (value: string) => value ? value.split(/\n\s*\n/) : [];

export function createTaskVariantDraft(task: Pick<LibraryItem, 'title' | 'id' | 'description' | 'catalogDescription'>, data: TaskSettingsData, form: string): TaskVariantDraft {
  const original = getTaskVariant(task.id);
  const sections = data.blank.sections(form);
  const rules = data.blank.rules(form).join('\n\n');
  if (original) {
    return {
      baseId: original.baseId,
      title: `${original.title} — копия`,
      cardDescription: original.cardDescription,
      description: original.description,
      goal: original.goal,
      rules,
      rulesEdited: original.rulesEdited,
      blocks: original.blocks.map((block) => {
        const section = sections.find(({ id }) => id === block.id);
        if (!section || block.kind !== 'original') return block;
        const entries = section.fields.find((field) => field.kind === 'entries');
        return {
          ...block,
          title: section.title,
          ...sectionText(section),
          groups: entries?.groups.map((group, index) => ({ ...groupText(group), edited: block.groups?.[index]?.edited })),
        };
      }),
    };
  }
  return {
    baseId: task.id,
    title: `${task.title} — мой вариант`,
    cardDescription: task.catalogDescription ?? task.description,
    description: data.intro,
    goal: data.goal,
    rules,
    blocks: sections.map((section) => ({
      id: section.id,
      kind: 'original',
      title: section.title,
      ...sectionText(section),
      groups: section.fields.find((field) => field.kind === 'entries')?.groups.map(groupText),
    })),
  };
}

function variantSection(block: TaskVariantBlock, original?: TaskSection): TaskSection {
  const instructions = paragraphs(block.description);
  const example = block.example || undefined;
  if (original) {
    if (!block.edited && !block.groups?.some((group) => group.edited)) return original;
    const [field] = original.fields;
    const singleText = original.fields.length === 1 && field.kind === 'text';
    const fields = original.fields.map((entry) => {
      if (entry.kind === 'entries' && block.groups) {
        return {
          ...entry,
          groups: entry.groups.map((group, index) => {
            const prompt = block.groups?.[index];
            if (!prompt?.edited) return group;
            return {
              ...group,
              ...(prompt.edited.title ? { title: prompt.title } : {}),
              ...(prompt.edited.description ? { instructions: paragraphs(prompt.description) } : {}),
              ...(prompt.edited.example ? { example: prompt.example } : {}),
              fields: group.fields.map((item) => item.kind === 'text' && prompt.edited?.example ? { ...item, example: undefined } : item),
            };
          }),
        };
      }
      if (!singleText || entry.kind !== 'text') return entry;
      return {
        ...entry,
        label: block.edited?.title ? block.title : entry.label,
        instructions: block.edited?.description ? undefined : entry.instructions,
        hint: block.edited?.description ? undefined : entry.hint,
        example: block.edited?.example ? undefined : entry.example,
      };
    });
    return {
      ...original,
      ...(block.edited?.title ? { title: block.title } : {}),
      ...(block.edited?.description ? { instructions, hint: undefined } : {}),
      ...(block.edited?.example ? { example: block.example, callout: undefined } : {}),
      layout: singleText ? 'entry' : original.layout,
      fields,
    };
  }

  return {
    id: block.id,
    title: block.title,
    instructions,
    example,
    layout: block.kind === 'info' ? undefined : 'entry',
    fields: block.kind === 'info' ? [] : block.kind === 'scale'
      ? [{ kind: 'scale', id: block.id, label: block.title, low: block.low || '0', high: block.high || '10' }]
      : [{ kind: 'text', id: block.id, label: block.title }],
  };
}

/** Настройки исходного задания или сохранённой копии. */
export function taskSettings(task: Pick<LibraryItem, 'id'>): TaskSettingsData | undefined {
  const variant = getTaskVariant(task.id);
  if (!variant) return TASKS[task.id];
  const base = TASKS[variant.baseId];
  if (!base) return undefined;
  const retained = new Set(variant.blocks.filter((block) => block.kind === 'original').map((block) => block.id));
  const tailPages = (base.blank.pages ?? [])
    .filter((page) => page.some((step) => step === 'comment' || step.startsWith('late:')))
    .map((page) => page.filter((step) => step === 'comment' || retained.has(step.slice('late:'.length))))
    .filter((page) => page.length);
  if (!tailPages.some((page) => page.includes('comment'))) tailPages.push(['comment']);

  return {
    ...base,
    lead: undefined,
    intro: variant.description,
    goal: variant.goal,
    volume: base.formCount ? base.volume : { label: 'Количество блоков', value: String(variant.blocks.length), unit: ['блок', 'блока', 'блоков'] },
    blank: {
      ...base.blank,
      rules: variant.rulesEdited ? () => paragraphs(variant.rules) : base.blank.rules,
      sections: (form, medium) => {
        const original = base.blank.sections(form, medium);
        return variant.blocks.flatMap((block) => {
          const section = original.find((entry) => entry.id === block.id);
          return block.kind !== 'original' || section ? [variantSection(block, section)] : [];
        });
      },
      pages: [
        ...variant.blocks.map((block) => [
          base.blank.pages?.some(([step]) => step === `each:${block.id}`) ? `each:${block.id}` : block.id,
        ]),
        ...tailPages,
      ],
    },
  };
}
