import { useState } from 'react';
import { completedSteps } from '../../data/taskProgress';
import type { TaskSection, TaskValues } from '../../data/taskValues';

export function useTaskProgress(steps: string[], sections: TaskSection[], values: TaskValues,
  late: string[] | undefined, at: number, goTo: (step: string) => void) {
  const [passed, setPassed] = useState<string[]>([]);
  const completed = completedSteps(steps, sections, values, late);
  for (const id of passed) if (steps.includes(id)) completed.add(id);

  function advance() {
    const id = steps[at];
    const section = sections.find(item => item.id === id);
    // Переход через необязательный шаг засчитывается только при явном движении вперёд.
    if (id !== 'rules' && (id === 'comment' || id === 'state' || section?.layout === 'comment' ||
      section?.layout === 'state' || section?.fields.length === 0)) {
      setPassed(prev => prev.includes(id) ? prev : [...prev, id]);
    }
    if (at + 1 < steps.length) goTo(steps[at + 1]);
  }
  return { completed, advance, resetProgress: () => setPassed([]) };
}
