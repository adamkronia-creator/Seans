import { Button } from '../Controls/Button';
import { EmptyState } from '../EmptyState/EmptyState';
import './LibraryFilters.css';

export interface EmptyAction {
  key: string;
  label: string;
  /** Сколько появится материалов */
  count: number;
  onClick: () => void;
}

interface EmptyResultsProps {
  title: string;
  text: string;
  actions: EmptyAction[];
  /** «тест», «теста», «тестов» уже склонены под число в подписях кнопок */
  describe: (count: number) => string;
}

/** Пустая выдача: говорит, что именно не нашлось, и предлагает ослабить условие с понятным итогом («Без фильтра — 3 теста») */
export function EmptyResults({ title, text, actions, describe }: EmptyResultsProps) {
  return (
    <EmptyState variant="results" scene="search" title={title} text={text}>
      {actions.length > 0 && (
        <ul className="empty-results__actions">
          {actions.map((a) => (
            <li key={a.key}>
              <Button className="empty-results__action" onClick={a.onClick}>
                <span className="empty-results__action-label">{a.label}</span>
                <span className="empty-results__action-count">{describe(a.count)}</span>
              </Button>
            </li>
          ))}
        </ul>
      )}
    </EmptyState>
  );
}
