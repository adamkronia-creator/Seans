import List from '../../assets/icons/solar/list.svg?react';
import Cards from '../../assets/icons/solar/gallery-wide.svg?react';

export type CatalogLayout = 'cards' | 'list';

export function CatalogLayoutSwitch({ layout, onLayout }: {
  layout: CatalogLayout;
  onLayout: (layout: CatalogLayout) => void;
}) {
  const next = layout === 'cards' ? 'list' : 'cards';
  const Icon = next === 'list' ? List : Cards;
  return (
    <button className="chats-header__action catalog-layout" type="button"
      aria-label={next === 'list' ? 'Показать списком' : 'Показать карточки'} onClick={() => onLayout(next)}>
      <Icon aria-hidden="true" />
    </button>
  );
}
