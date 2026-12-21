import IconTaskDiary from '../../assets/icons/solar/notebook.svg?react';
import IconTaskSteps from '../../assets/icons/solar/routing-3.svg?react';
import IconTaskShort from '../../assets/icons/solar/chat-round-dots.svg?react';
import IconQuestionCount from '../../assets/icons/solar/clipboard-list.svg?react';
import { IconClock } from '../ChatParts/ChatIcons';
import IconTable from '../../assets/icons/solar/chat-square-2.svg?react';
import IconScale from '../../assets/icons/solar/pulse-2.svg?react';
import type { LibraryItem } from '../../data/library';
import { describe, TASK_META, type Kind, type Described } from '../../data/libraryMeta';
import { getTaskVariant } from '../../data/taskVariants';
import { plural } from '../../data/taskValues';
import { testSettings } from '../../data/testSettings';
import './LibraryCard.css';

const TASK_FORMAT_ICONS = { diary: IconTaskDiary, steps: IconTaskSteps, short: IconTaskShort };

export function MaterialFacts({ kind, item, details = describe(kind, item) }: { kind: Kind; item: LibraryItem; details?: Described }) {
  const [min, max] = details.minutes ?? [];
  const variant = kind === 'task' ? getTaskVariant(item.id) : undefined;
  const task = kind === 'task' ? TASK_META[variant?.baseId ?? item.id] : undefined;
  const duration = kind === 'task'
    ? variant?.duration || task?.duration
    : min === undefined ? undefined : `${min === max ? min : `${min}–${max}`} мин.`;
  const questions = kind === 'test' ? testSettings(item).questions : undefined;
  const ResultIcon = details.facets.result?.includes('profile') ? IconTable : IconScale;
  const FormatIcon = task ? TASK_FORMAT_ICONS[task.shape] : ResultIcon;
  if (!duration && questions === undefined && !details.format) return null;
  return (
    <span className="lib-card__fact-list">
      {duration && <span><IconClock aria-hidden="true" />{duration}</span>}
      {questions !== undefined && (
        <span>
          <IconQuestionCount aria-hidden="true" />
          {questions} {plural(questions, ['вопрос', 'вопроса', 'вопросов'])}
        </span>
      )}
      {details.format && <span><FormatIcon aria-hidden="true" />{details.format}</span>}
    </span>
  );
}
