import { TabBarSearch } from '../../components/TabBar/TabBar';
import { useEffect, type ReactNode } from 'react';
import { guardBack } from '../../router';
import IconBack from '../../assets/icons/solar/arrow-left.svg?react';
import { SearchField } from '../../components/SearchField/SearchField';
import { ChatsHeader } from '../MessagesPage/ChatsHeader';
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

  const field = (
    <SearchField
      value={query}
      onChange={onChange}
      placeholder={placeholder}
      onClear={() => onChange('')}
      onKeyDown={(e) => e.key === 'Escape' && onChange('')}
    />
  );
  return (
    <>
      <ChatsHeader
        heading={title}
        status={subtitle}
        leading={
          <button type="button" className="chats-header__action" aria-label="Назад" onClick={onBack}>
            <IconBack />
          </button>
        }
        aside={false}
      />
      <div className="archive__scroll">
        <TabBarSearch>
          <div className="archive__search sheet-menu-search">{field}</div>
        </TabBarSearch>
        {children}
      </div>
    </>
  );
}
