import { entriesOf, entryFields, progressOf, type TaskSection, type TaskValues } from './taskValues';

// Навигация считает шаги, а проверка перед отправкой — поля. Порядок задаётся бланком.
export function completedSteps(steps: string[], sections: TaskSection[], values: TaskValues, late: string[] = []) {
  const complete = (items: TaskSection[], answers = values) => {
    const { done, total } = progressOf(items, answers);
    return total > 0 && done === total;
  };
  function answered(part: string) {
    if (part === 'page' || part === 'form') return complete(sections);
    const [kind, id, index, group] = part.split(':');
    const section = sections.find(s => s.id === (id ?? part));
    if (part === 'comment' || section?.layout === 'comment') return Boolean(values.comment.trim());
    if (part === 'state' || section?.layout === 'state') return values.state !== undefined;
    if (!section) return false;
    if (kind !== 'each' && kind !== 'late') return complete([section]);
    const field = section.fields.find(f => f.kind === 'entries');
    if (!field || field.kind !== 'entries') return false;
    const entries = entriesOf(field, values);
    const fields = group === undefined ? entryFields(field) : field.groups[Number(group)]?.fields ?? [];
    const items = [{ ...section, fields: fields.filter(f => late.includes(f.id) === (kind === 'late')) }];
    if (kind === 'late') return entries.length > 0 && entries.every(entry => complete(items, entry));
    const entry = entries[Number(index)];
    return !!entry && complete(items, entry);
  }
  return new Set(steps.filter(step => step !== 'rules' && step.split('+').every(answered)));
}

/** Поля учитываются по одному даже на общей странице. Отдельные необязательные шаги
 * засчитываются после ответа или пропуска. Последний из них можно пропустить при завершении. */
export function taskFill(steps: string[], completed: ReadonlySet<string>, done: number, total: number, last: boolean) {
  if (last && done === total) return 1;
  if (!total) return completed.size / Math.max(1, steps.length - 1);
  const optional = steps.filter(step => step === 'comment' || step === 'state');
  return (done + optional.filter(step => completed.has(step)).length) / (total + optional.length);
}
