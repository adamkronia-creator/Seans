import type { CatalogLayout } from '../../data/sectionSettings';
import { IconCheck } from '../../components/Profile/ProfileIcons';

const layouts = [
  ['cards', 'Карточки'],
  ['list', 'Список'],
  ['tiles', 'Плитки'],
] as const;

function LayoutSample({ layout }: { layout: CatalogLayout }) {
  return (
    <svg viewBox="0 0 84 54" fill="currentColor" aria-hidden="true">
      {layout === 'cards' && <>
        <rect x="10" y="5" width="64" height="25" rx="5" />
        <rect x="10" y="35" width="55" height="5" rx="2.5" />
        <rect x="10" y="44" width="38" height="4" rx="2" opacity=".55" />
      </>}
      {layout === 'list' && [5, 21, 37].map(y => (
        <g key={y} transform={`translate(10 ${y})`}>
          <rect width="12" height="12" rx="4" />
          <rect x="17" y="1" width="46" height="4" rx="2" />
          <rect x="17" y="8" width="30" height="3" rx="1.5" opacity=".55" />
        </g>
      ))}
      {layout === 'tiles' && [0,1,2,3,4,5].map(i => (
        <rect key={i} x={10 + i % 3 * 22} y={6 + Math.floor(i / 3) * 22} width="19" height="19" rx="4" />
      ))}
    </svg>
  );
}

export function CatalogLayoutSwitch({ layout, onLayout }: {
  layout: CatalogLayout;
  onLayout: (layout: CatalogLayout) => void;
}) {
  return (
    <div className="theme-picker prefs-layout" role="group" aria-label="Вид каталога">
      {layouts.map(([id, label]) => (
        <button key={id} type="button" aria-pressed={layout === id} onClick={() => onLayout(id)}>
          <span>
            <LayoutSample layout={id} />
            {layout === id && <i aria-hidden="true"><IconCheck /></i>}
          </span>
          {label}
        </button>
      ))}
    </div>
  );
}
