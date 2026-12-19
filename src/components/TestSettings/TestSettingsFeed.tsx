import { useLayoutEffect, useRef, useState, type MutableRefObject, type ReactNode } from 'react';
import { type LibraryTest, toggleFavorite, useFavorites } from '../../data/library';
import { plural } from '../../data/taskValues';
import { reducedMotion } from '../../utils/swipe';
import { typo } from '../../utils/typography';
import IconBack from '../../assets/icons/solar/arrow-left.svg?react';
import { FavoriteButton } from '../LibraryCard/FavoriteButton';
import '@fontsource/pt-serif/cyrillic-400.css';
import '@fontsource/pt-serif/latin-400.css';
import './TestSettingsFeed.css';

interface FeedProps {
  test: LibraryTest;
  facts: { questions?: number; duration?: string; age?: string };
  locked: boolean;
  position: MutableRefObject<number>;
  onBack: () => void;
  setup: ReactNode;
  description: ReactNode;
  materials: ReactNode;
}

const sections = ['Настройки', 'Описание', 'Материалы'];

export function TestSettingsFeed({ test, facts, locked, position, onBack, setup, description, materials }: FeedProps) {
  const favorite = useFavorites().has(test.id);
  const scroll = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLElement>(null);
  const nav = useRef<HTMLElement>(null);
  const [active, setActive] = useState(0);
  const { questions, duration, age } = facts;

  // Все координаты считаем от начала ленты. У последнего раздела
  // может не хватить высоты, чтобы подняться до строки навигации.
  useLayoutEffect(() => {
    const page = scroll.current!;
    const head = bar.current!;
    const links = nav.current!;
    const intro = page.querySelector<HTMLElement>('.test-feed__intro')!;
    const parts = Array.from(page.querySelectorAll<HTMLElement>('[data-feed-part]'));
    const sync = () => {
      const y = page.scrollTop;
      position.current = y;
      head.toggleAttribute('data-solid', y > head.offsetHeight);
      head.toggleAttribute('data-compact', y + head.offsetHeight >= intro.offsetHeight);
      const edge = y + head.offsetHeight + links.offsetHeight + 1;
      const end = y + page.clientHeight >= page.scrollHeight - 1;
      setActive(end || edge >= parts[2].offsetTop ? 2 : edge >= parts[1].offsetTop ? 1 : 0);
    };
    page.scrollTop = position.current;
    sync();
    const observer = new ResizeObserver(sync);
    [page, head, intro, links, ...parts].forEach(part => observer.observe(part));
    page.addEventListener('scroll', sync, { passive: true });
    return () => {
      page.removeEventListener('scroll', sync);
      observer.disconnect();
    };
  }, [position]);

  function jump(index: number) {
    const part = scroll.current?.querySelector<HTMLElement>(`[data-feed-part="${index}"]`);
    part?.scrollIntoView({ block: 'start', behavior: reducedMotion() ? 'instant' : 'smooth' });
  }

  return (
    <div className="test-feed">
      <header ref={bar} className="test-feed__bar">
        <button type="button" className="test-feed__back" aria-label="Назад" onClick={onBack}>
          <IconBack aria-hidden="true" />
        </button>
        <span>{locked ? 'Отправленный тест' : 'Настройка теста'} · {test.abbr || test.title}</span>
        <FavoriteButton plain title={test.title} favorite={favorite} onToggle={() => toggleFavorite(test.id)} />
      </header>
      <div className="test-settings__scroll test-feed__page" ref={scroll}>
        <div className="test-feed__intro">
          {test.catalogCover && <img className="test-feed__cover" src={test.catalogCover} alt="" />}
          <div className="test-feed__kicker">{test.abbr}{locked && ' · Отправленный тест'}</div>
          <h1>{typo(test.title)}</h1>
          <div className="test-feed__facts">
            {questions !== undefined && <span>{questions} {plural(questions, ['вопрос', 'вопроса', 'вопросов'])}</span>}
            {duration && <span>{duration}</span>}
            {age && <span>{age}</span>}
          </div>
        </div>
        <nav ref={nav} className="test-feed__links" aria-label="Разделы настройки теста">
          {sections.map((name, i) => <button key={name} type="button" aria-current={active === i ? 'location' : undefined}
            onClick={() => jump(i)}>{name}</button>)}
        </nav>
        {[setup, description, materials].map((content, i) => (
          <section key={sections[i]} data-feed-part={i} aria-label={sections[i]}>{content}</section>
        ))}
      </div>
    </div>
  );
}
