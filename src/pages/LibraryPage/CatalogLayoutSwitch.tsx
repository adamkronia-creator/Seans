import type { CatalogLayout } from '../../data/sectionSettings';

const layouts = [
  ['cards', 'Карточки'],
  ['list', 'Список'],
  ['tiles', 'Плитки'],
  ['feed', 'Лентой'],
] as const;

function LayoutSample({ layout }: { layout: CatalogLayout }) {
  return (
    <svg viewBox="0 0 96 58" fill="currentColor" aria-hidden="true">
      {layout === 'cards' && <>
        <rect x="7" y="3" width="82" height="31" rx="6" opacity=".65" />
        <path d="M7 28 24 15Q28 12 32 15L46 24 59 12Q62 9 66 12L89 28Q89 34 83 34H13Q7 34 7 28Z" />
        <circle cx="42" cy="12" r="4" />
        <rect x="7" y="40" width="60" height="5" rx="2.5" />
        <rect x="7" y="50" width="75" height="4" rx="2" opacity=".6" />
      </>}
      {layout === 'list' && [5, 33].map(y => (
        <g key={y} transform={`translate(4 ${y})`}>
          <rect width="20" height="20" rx="7" />
          <rect x="27" y="3" width="43" height="5" rx="2.5" />
          <rect x="27" y="13" width="58" height="4" rx="2" opacity=".65" />
        </g>
      ))}
      {layout === 'tiles' && [0, 1, 2, 3, 4, 5].map(i => (
        <rect key={i} x={7 + i % 3 * 28} y={3 + Math.floor(i / 3) * 28} width="24" height="24" rx="5" />
      ))}
      {layout === 'feed' && [2, 33].map(y => (
        <g key={y} transform={`translate(4 ${y})`}>
          <rect width="88" height="13" rx="3" />
          <rect x="5" y="18" width="57" height="4" rx="2" opacity=".65" />
        </g>
      ))}
    </svg>
  );
}

export function CatalogLayoutSwitch({ layout, onLayout }: {
  layout: CatalogLayout;
  onLayout: (layout: CatalogLayout) => void;
}) {
  return (
    <div className="prefs-layout" role="group" aria-label="Вид каталога">
      {layouts.map(([id, label]) => (
        <button key={id} type="button" aria-pressed={layout === id} onClick={() => onLayout(id)}>
          <span>
            <LayoutSample layout={id} />
            <i aria-hidden="true" />
          </span>
          {label}
        </button>
      ))}
    </div>
  );
}
