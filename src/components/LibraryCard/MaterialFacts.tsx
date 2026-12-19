import IconTaskDiary from '../../assets/icons/solar/notebook.svg?react';
import IconTaskSteps from '../../assets/icons/solar/list-ordered.svg?react';
import IconTaskShort from '../../assets/icons/solar/pen-new-round.svg?react';
import IconQuestionCount from '../../assets/icons/solar/checklist-minimalistic.svg?react';
import { IconClock } from '../ChatParts/ChatIcons';
import { IconScaleProfile, IconTotalScore } from '../icons';
import type { LibraryItem } from '../../data/library';
import { describe, TASK_META, type Kind, type Described } from '../../data/libraryMeta';
import { getTaskVariant } from '../../data/taskVariants';
import { plural } from '../../data/taskValues';
import { testSettings } from '../../data/testSettings';
import './LibraryCard.css';

const TASK_FORMAT_ICONS = { diary: IconTaskDiary, steps: IconTaskSteps, short: IconTaskShort };

export function MaterialFacts({ kind, item, details = describe(kind, item), compact = false }: { kind: Kind; item: LibraryItem; details?: Described; compact?: boolean }) {
  const [min, max] = details.minutes ?? [];
  const variant = kind === 'task' ? getTaskVariant(item.id) : undefined;
  const task = kind === 'task' ? TASK_META[variant?.baseId ?? item.id] : undefined;
  const duration = kind === 'task'
    ? variant?.duration || task?.duration
    : min === undefined ? undefined : `${min === max ? min : `${min}–${max}`} мин`;
  const questions = kind === 'test' ? testSettings(item).questions : undefined;
  const ResultIcon = details.facets.result?.includes('profile') ? IconScaleProfile : IconTotalScore;
  const FormatIcon = task ? TASK_FORMAT_ICONS[task.shape] : ResultIcon;
  const format = !compact && details.format;
  if (!duration && questions === undefined && !format) return null;
  return (
    <span className="lib-card__fact-list">
      {duration && <span><IconClock aria-hidden="true" />{duration}</span>}
      {questions !== undefined && (
        <span>
          <IconQuestionCount aria-hidden="true" />
          {questions} {plural(questions, ['вопрос', 'вопроса', 'вопросов'])}
        </span>
      )}
      {format && <span><FormatIcon aria-hidden="true" />{format}</span>}
    </span>
  );
}
