import { useState } from 'react';
import { saveTaskVariant, type TaskVariant, type TaskVariantDraft } from '../../data/taskVariants';

interface History {
  revision?: string;
  previous: TaskVariantDraft[];
  next: TaskVariantDraft[];
}

const empty: History = { previous: [], next: [] };

export function useVariantHistory(variant: TaskVariant | undefined, draft: TaskVariantDraft | undefined, onError: () => void) {
  const [history, setHistory] = useState(empty);
  const { previous, next } = history.revision === variant?.revision ? history : empty;

  function write(updated: TaskVariantDraft, previous: TaskVariantDraft[], next: TaskVariantDraft[]) {
    if (!variant) return false;
    try {
      const saved = saveTaskVariant(updated, variant.id);
      setHistory({ revision: saved.revision, previous, next });
      return true;
    } catch {
      onError();
      return false;
    }
  }

  return {
    commit(updated: TaskVariantDraft) {
      return Boolean(draft && write(updated, [...previous, draft], []));
    },
    canUndo: previous.length > 0,
    canRedo: next.length > 0,
    undo() {
      if (draft && previous.length) write(previous[previous.length - 1], previous.slice(0, -1), [draft, ...next]);
    },
    redo() {
      if (draft && next.length) write(next[0], [...previous, draft], next.slice(1));
    },
  };
}
