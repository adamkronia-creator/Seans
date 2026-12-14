import { useEffect, type ReactNode } from 'react';
import { guardBack } from '../../router';
import IconBack from '../../assets/icons/solar/arrow-left.svg?react';
import { SearchField } from '../../components/SearchField/SearchField';
import './ArchivePage.css';

interface ChatListLayoutProps {
  title: string;
  subtitle: string;
  placeholder: string;
  query: string;
  onChange: (value: string) => void;
  onBack: () => void;
  children: ReactNode;
}

export function ChatListLayout({ title, subtitle, placeholder, query, onChange, onBack, children }: ChatListLayoutProps) {
  const searching = query !== '';
  useEffect(() => searching ? guardBack(() => onChange('')) : undefined, [searching, onChange]);

  return (
    <>
      <header className="archive__bar task-pass-header">
        <button type="button" className="archive__back" aria-label="Назад" onClick={onBack}>
          <IconBack />
        </button>
        <div className="archive__who">
          <h1 className="archive__title task-pass-header__title">{title}</h1>
          <p className="archive__subtitle">{subtitle}</p>
        </div>
      </header>
      <div className="archive__scroll">
        <div className="archive__search sheet-menu-search">
          <SearchField
            value={query}
            onChange={onChange}
            placeholder={placeholder}
            onClear={() => onChange('')}
            onKeyDown={(e) => e.key === 'Escape' && onChange('')}
          />
        </div>
        {children}
      </div>
    </>
  );
}
