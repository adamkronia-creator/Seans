import { Fragment, type ReactNode } from 'react';
import { paragraphs, softBreak } from '../../utils/paragraphs';

/** Последняя строка остаётся в потоке, чтобы рядом помещалось время сообщения. */
export function ProseText({ text, lead, render }: { text: string; lead?: string; render?: (part: string) => ReactNode }) {
  if (!text) return null;
  const parts = paragraphs(text);
  return <>{parts.map((part, i) => {
    const lines = !part ? <br /> : part.split(softBreak).map((line, j) => (
      <Fragment key={j}>
        {j > 0 && <br />}
        {i === 0 && j === 0 && lead && line.startsWith(lead)
          ? <><strong>{lead}</strong>{line.slice(lead.length)}</>
          : render ? render(line) : line}
      </Fragment>
    ));
    return i === parts.length - 1 ? <Fragment key={i}>{lines}</Fragment> :
      <span className="prose-paragraph" key={i}>{lines}</span>;
  })}</>;
}
