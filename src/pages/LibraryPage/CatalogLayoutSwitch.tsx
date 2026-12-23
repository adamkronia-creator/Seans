import Widget from '../../assets/icons/solar/widget.svg?react';
import Card from '../../assets/icons/solar/card.svg?react';

export type CatalogLayout = 'cards' | 'tiles';

export function CatalogLayoutSwitch({ layout, onLayout }: {
  layout: CatalogLayout;
  onLayout: (layout: CatalogLayout) => void;
}) {
  const next = layout === 'cards' ? 'tiles' : 'cards';
  const Icon = next === 'tiles' ? Widget : Card;
  return (
    <button className="chats-header__action catalog-layout" type="button"
      aria-label={next === 'tiles' ? 'Показать плитками' : 'Показать карточки'} onClick={() => onLayout(next)}>
      <Icon aria-hidden="true" />
    </button>
  );
}
