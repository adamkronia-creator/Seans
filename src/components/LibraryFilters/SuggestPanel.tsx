import { useExitAnimation } from '../../utils/exitAnimation';
import { useRef, useState } from 'react';
import { Badge } from '../Badge/Badge';
import { IconClose } from '../ChatParts/ChatIcons';
import { IconHistory } from './FilterIcons';
import './LibraryFilters.css';

export interface QuickPick {
  facet: string;
  option: string;
  label: string;
  count: number;
}

interface SuggestPanelProps {
  grouped?: boolean;
  history: string[];
  picks: QuickPick[];
  onHistory: (query: string) => void;
  onForget: (query: string) => void;
  onCancel: () => void;
  onClearHistory: () => void;
  onPick: (pick: QuickPick) => void;
}

/**
 * Под полем поиска, пока оно в фокусе и пусто: прошлые запросы и быстрый выбор самых частых областей и подходов.
 * Касание по кнопке панели не отнимает у поля фокус (клавиатура остаётся, пока человек выбирает), а касание пустого места
 * закрывает панель: поле теряет фокус, и под ней снова виден список.
 */
export function SuggestPanel({ grouped, history, picks, onHistory, onForget, onClearHistory, onCancel, onPick }: SuggestPanelProps) {
  const panel = useRef<HTMLDivElement>(null);
  useExitAnimation(panel, 'parent');
  const [expanded, setExpanded] = useState(false);
  const recent = grouped && !expanded ? history.slice(0, 3) : history;
  const historyTitle = grouped ? 'Недавние запросы' : 'Прошлые запросы';
  const groups = (grouped ? [
    { title: 'С чем работаем', items: picks.filter((p) => p.facet === 'domain') },
    { title: 'Быстрые фильтры', items: picks.filter((p) => p.facet !== 'domain') },
  ] : [{ title: 'Быстрый выбор', items: picks }]).filter((g) => g.items.length);
  const clear = <button type="button" className="suggest__clear suggest__history-clear" onClick={onClearHistory}>Очистить</button>;
  const cancel = <button type="button" className="suggest__clear" onClick={onCancel}>Отмена</button>;
  return (
    <div
      ref={panel} className="suggest" data-grouped={grouped || undefined}
      onMouseDown={(e) => {
        if ((e.target as HTMLElement).closest('button')) e.preventDefault();
      }}
    >
      {history.length > 0 && (
        <section className="suggest__section" aria-label={historyTitle}>
          <div className="suggest__head">
            <h3 className="suggest__title">{historyTitle}:</h3>
            {!grouped && clear}
            {cancel}
          </div>
          <ul className="suggest__list">
            {recent.map((q) => (
              <li key={q} className="suggest__item">
                <button type="button" className="suggest__row" onClick={() => onHistory(q)}>
                  <IconHistory className="suggest__icon" />
                  <span className="suggest__text">{q}</span>
                </button>
                <button type="button" className="suggest__forget" aria-label={`Убрать запрос «${q}»`} onClick={() => onForget(q)}>
                  <IconClose />
                </button>
              </li>
            ))}
          </ul>
          {grouped && <div className="suggest__head">
            {recent.length < history.length && (
              <button type="button" className="suggest__clear" onClick={() => setExpanded(true)}>Показать все запросы</button>
            )}
            {clear}
          </div>}
        </section>
      )}
      {groups.map(({ title, items }, index) => (
        <section className="suggest__section" key={title} aria-label={title}>
          <div className="suggest__head">
            <h3 className="suggest__title">{title}:</h3>
            {!history.length && index === 0 && cancel}
          </div>
          <div className="suggest__chips">
            {items.map((p) => (
              <button key={`${p.facet}:${p.option}`} type="button" className="filter-chip filter-chip--card" aria-label={`${p.label}: ${p.count}`} onClick={() => onPick(p)}>
                {p.label}
                <Badge count={p.count} variant="neutral" showZero />
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
