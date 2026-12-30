import type { CatalogLayout } from '../../data/sectionSettings';

const layouts = [
  ['list', 'Список'],
  ['tiles', 'Плитки'],
  ['feed', 'Лентой'],
] as const;

function LayoutSample({ layout, tileColumns }: { layout: CatalogLayout; tileColumns: 2 | 3 }) {
  const offset = (96 - tileColumns * 28) / 2 + 2;
  return (
    <svg viewBox="0 0 96 58" fill="currentColor" aria-hidden="true">
      {layout === 'list' && [5, 33].map(y => (
        <g key={y} transform={`translate(4 ${y})`}>
          <rect width="20" height="20" rx="10" />
          <rect x="27" y="3" width="43" height="5" rx="2.5" />
          <rect x="27" y="13" width="58" height="4" rx="2" opacity=".65" />
        </g>
      ))}
      {layout === 'tiles' && Array.from({ length: tileColumns * 2 }, (_, i) => (
        <rect key={i} x={offset + i % tileColumns * 28} y={3 + Math.floor(i / tileColumns) * 28} width="24" height="24" rx="5" />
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

export function CatalogLayoutSwitch({ layout, tileColumns, onLayout }: {
  tileColumns: 2 | 3;
  layout: CatalogLayout;
  onLayout: (layout: CatalogLayout) => void;
}) {
  return (
    <div className="prefs-layout" role="group" aria-label="Вид каталога">
      {layouts.map(([id, label]) => (
        <button key={id} type="button" aria-pressed={layout === id} onClick={() => onLayout(id)}>
          <span>
            <LayoutSample layout={id} tileColumns={tileColumns} />
            <i aria-hidden="true" />
          </span>
          {label}
        </button>
      ))}
    </div>
  );
}
