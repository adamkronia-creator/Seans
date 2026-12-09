import { useId, type ReactNode } from 'react';
import { taskProse, typo } from '../../utils/typography';
import './FormPanel.css';

export const REGULATION_TITLE = 'Регламент выполнения';

export function FormPanel({ title, instructions, letter, diary = Boolean(letter), example, callout, beforeDivider, optional, action, children, footer, className, id, titleContent }: {
  title: string;
  titleContent?: ReactNode;
  instructions?: string[];
  letter?: string;
  diary?: boolean;
  example?: string;
  callout?: string;
  beforeDivider?: ReactNode;
  optional?: boolean;
  action?: ReactNode;
  children: (descriptionId?: string) => ReactNode;
  footer?: ReactNode;
  className?: string;
  id?: string;
}) {
  const headingId = useId();
  const descriptionId = instructions?.length || example || callout ? `${headingId}-hint` : undefined;
  return (
    <section id={id} className={className ? `tf-entry-panel ${className}` : 'tf-entry-panel'} data-diary={diary || undefined} aria-labelledby={headingId}>
      <header className="tf-entry-panel__head">
        <h2 className="tf-entry-panel__title" id={headingId}>
          {letter && <span className="tf-entry-panel__letter" aria-hidden="true">{letter}</span>}
          {titleContent ?? <span className="tf-entry-panel__title-text">{typo(title)}</span>}
        </h2>
        {action}
        {optional && <span className="blank-card__badge">Необязательно</span>}
      </header>
      <div className="tf-entry-panel__body ts-message">
        {(descriptionId || beforeDivider) && (
          <div className="tf-entry-panel__description" id={descriptionId}>
            {instructions?.map((paragraph) => <p className="tf-hint" key={paragraph}>{taskProse(paragraph)}</p>)}
            {example && <p className="tf-entry-panel__example"><strong>Пример:</strong> {taskProse(example)}</p>}
            {callout && (
              <div className="tf-entry-panel__example">
                {callout.split('\n\n').map((paragraph) => <p key={paragraph}>{taskProse(paragraph)}</p>)}
              </div>
            )}
            {beforeDivider}
          </div>
        )}
        {children(descriptionId)}
      </div>
      {footer}
    </section>
  );
}
