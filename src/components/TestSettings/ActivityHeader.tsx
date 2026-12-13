import type { ReactNode } from 'react';
import IconBack from '../../assets/icons/solar/arrow-left.svg?react';
import type { LibraryItem } from '../../data/library';
import './TaskHeader.css';

export function ActivityHeader({ item, title, subtitle, onBack, trailing, variantEditor, children }: {
  item?: LibraryItem;
  title: string;
  subtitle: string;
  onBack?: () => void;
  trailing?: ReactNode;
  variantEditor?: boolean;
  children?: ReactNode;
}) {
  return (
    <header className="test-settings__header task-pass-header">
      <div className="task-pass-header__row" data-variant-editor={variantEditor || undefined}>
        <button type="button" className="task-pass-header__action task-header-disc task-header-disc--start task-pass-header__back" aria-label="Назад" disabled={!onBack} onClick={onBack}>
          <IconBack aria-hidden="true" />
        </button>
        {item && (
          <span className="task-pass-header__avatar" style={{ backgroundColor: item.tint }}>
            <img src={item.icon} alt="" />
          </span>
        )}
        <div className="task-pass-header__heading">
          <h1 className="task-pass-header__title" title={title}>{title}</h1>
          <span className="task-pass-header__subtitle" title={subtitle}>{subtitle}</span>
        </div>
        <div className="task-pass-header__trailing">{trailing}</div>
      </div>
      {children}
    </header>
  );
}
