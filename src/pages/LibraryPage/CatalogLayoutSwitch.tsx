export type CatalogLayout = 'cards' | 'tiles';

export function CatalogLayoutSwitch({ layout, onLayout }: {
  layout: CatalogLayout;
  onLayout: (layout: CatalogLayout) => void;
}) {
  const next = layout === 'cards' ? 'tiles' : 'cards';
  return (
    <button className="chats-header__action catalog-layout" type="button"
      aria-label={next === 'tiles' ? 'Показать плитками' : 'Показать карточки'} onClick={() => onLayout(next)}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
        {next === 'tiles' ? (
          <>
            <rect x="4" y="4" width="6.5" height="6.5" rx="1.5" />
            <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5" />
            <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" />
            <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5" />
          </>
        ) : (
          <>
            <rect x="4" y="5" width="16" height="14" rx="3" />
            <path d="M4 14h16" />
          </>
        )}
      </svg>
    </button>
  );
}
