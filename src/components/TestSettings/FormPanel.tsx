import { TaskReadingContext } from './QuestionSize';
import { useContext, useId, type ReactNode } from 'react';
import { taskProse, typo } from '../../utils/typography';
import './FormPanel.css';

export interface PanelTextEditor {
  title: ReactNode;
  description: ReactNode;
  example: (callout: boolean) => ReactNode;
  fields?: ReactNode;
}

export const REGULATION_TITLE = 'Регламент выполнения';

export function FormPanel({ title, instructions, letter, diary = Boolean(letter), example, callout, beforeDivider, action, children, footer, className, id, textEditor }: {
  title: string;
  textEditor?: PanelTextEditor;
  instructions?: string[];
  letter?: string;
  diary?: boolean;
  example?: string;
  callout?: string;
  beforeDivider?: ReactNode;
  action?: ReactNode;
  children: (descriptionId?: string) => ReactNode;
  footer?: ReactNode;
  className?: string;
  id?: string;
}) {
  const headingId = useId();
  const reading = useContext(TaskReadingContext);
  const descriptionId = textEditor || instructions?.length || example || callout ? `${headingId}-hint` : undefined;
  return (
    <section id={id} style={reading?.style} data-readable={reading ? true : undefined} className={className ? `tf-entry-panel ${className}` : 'tf-entry-panel'} data-diary={diary || undefined} aria-labelledby={headingId}>
      <header className="tf-entry-panel__head">
        <h2 className="tf-entry-panel__title" id={headingId}>
          {letter && <span className="tf-entry-panel__letter" aria-hidden="true">{letter}</span>}
          {textEditor?.title ?? <span className="tf-entry-panel__title-text">{typo(title)}</span>}
        </h2>
        {action ?? reading?.controls}
      </header>
      <div className="tf-entry-panel__body ts-message">
        {(descriptionId || beforeDivider) && (
          <div className="tf-entry-panel__description" id={descriptionId}>
            {textEditor ? (
              <>
                {textEditor.description}
                {textEditor.example(Boolean(callout && !example))}
              </>
            ) : (
              <>
                {instructions?.map((paragraph, index) => <p className="tf-hint" key={index}>{taskProse(paragraph)}</p>)}
                {example && <p className="tf-entry-panel__example"><strong>Пример:</strong> {taskProse(example)}</p>}
                {callout && (
                  <div className="tf-entry-panel__example">
                    {callout.split('\n\n').map((paragraph, index) => <p key={index}>{taskProse(paragraph)}</p>)}
                  </div>
                )}
              </>
            )}
            {beforeDivider}
          </div>
        )}
        {children(descriptionId)}
        {textEditor?.fields}
      </div>
      {footer}
    </section>
  );
}
