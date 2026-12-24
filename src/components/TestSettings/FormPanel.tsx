import { ProseText } from '../Prose/ProseText';
import { paragraphs, richParagraphs } from '../../utils/paragraphs';
import { useId, type ReactNode } from 'react';
import { taskProse, typo } from '../../utils/typography';
import './FormPanel.css';
import './PanelRows.css';

export interface PanelTextEditor {
  title: ReactNode;
  description: ReactNode;
  example: (callout: boolean) => ReactNode;
  fields?: ReactNode;
}

export const REGULATION_TITLE = 'Регламент выполнения';

export function FormPanel({ title, instructions, letter, diary = Boolean(letter), example, callout, beforeDivider, action, children, footer, className, id, textEditor }: {
  title: ReactNode;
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
  const descriptionId = textEditor || instructions?.length || example || callout ? `${headingId}-hint` : undefined;
  return (
    <section id={id} className={className ? `tf-entry-panel ${className}` : 'tf-entry-panel'} data-diary={diary || undefined} aria-labelledby={headingId}>
      <header className="tf-entry-panel__head">
        <h2 className="tf-entry-panel__title" id={headingId}>
          {letter && <span className="tf-entry-panel__letter" aria-hidden="true">{letter}</span>}
          {textEditor?.title ?? <span className="tf-entry-panel__title-text">{typeof title === 'string' ? typo(title) : title}</span>}
        </h2>
        {action}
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
                {instructions?.flatMap(paragraphs).map((paragraph, index) => <p className="tf-hint" key={index}>{paragraph ? <ProseText text={taskProse(paragraph)} /> : <br />}</p>)}
                {example && <p className="tf-entry-panel__example"><ProseText text={`Пример: ${taskProse(richParagraphs(example).join('\n'))}`} lead="Пример:" /></p>}
                {callout && (
                  <div className="tf-entry-panel__example">
                    {richParagraphs(callout).map((paragraph, index) => <p key={index}>{paragraph ? <ProseText text={taskProse(paragraph)} /> : <br />}</p>)}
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
