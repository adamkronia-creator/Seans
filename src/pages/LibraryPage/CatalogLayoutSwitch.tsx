import Widget from '../../assets/icons/solar/widget.svg?react';
import Card from '../../assets/icons/solar/card.svg?react';

export type CatalogLayout = 'cards' | 'tiles';

export function CatalogLayoutSwitch({ layout, onLayout }: {
  layout: CatalogLayout;
  onLayout: (layout: CatalogLayout) => void;
}) {
  const next = layout === 'cards' ? 'tiles' : 'cards';
  return (
    <button className="chats-header__action catalog-layout" type="button"
      aria-label={next === 'tiles' ? 'Показать плитками' : 'Показать карточки'} onClick={() => onLayout(next)}>
      <Widget aria-hidden="true" data-current={next === 'tiles' || undefined} />
      <Card aria-hidden="true" data-current={next === 'cards' || undefined} />
    </button>
  );
}
