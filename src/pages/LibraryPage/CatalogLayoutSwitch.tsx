import { Button } from '../../components/Controls/Button';
import type { CatalogLayout } from '../../data/sectionSettings';

const layouts = [
  ['list', 'Список'],
  ['tiles', 'Плитка'],
  ['feed', 'Лента'],
] as const;

export function CatalogLayoutSwitch({ layout, onLayout }: {
  layout: CatalogLayout;
  onLayout: (layout: CatalogLayout) => void;
}) {
  return (
    <div className="prefs-layout prefs-choices" role="group" aria-label="Формат отображения">
      {layouts.map(([id, label]) => (
        <Button key={id} aria-pressed={layout === id} onClick={() => onLayout(id)}>
          {label}
        </Button>
      ))}
    </div>
  );
}
