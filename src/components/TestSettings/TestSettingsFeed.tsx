import { useLayoutEffect, useRef, useState, type MutableRefObject, type ReactNode } from 'react';
import { type LibraryTest, toggleFavorite, useFavorites } from '../../data/library';
import { plural } from '../../data/taskValues';
import { reducedMotion } from '../../utils/swipe';
import { typo } from '../../utils/typography';
import IconBack from '../../assets/icons/solar/arrow-left.svg?react';
import { FavoriteButton } from '../LibraryCard/FavoriteButton';
import { Chip } from '../Chip/Chip';
import { useChipPill } from '../../utils/useChipPill';
import { IconClock } from '../ChatParts/ChatIcons';
import IconQuestions from '../../assets/icons/solar/checklist-minimalistic.svg?react';
import IconAge from '../../assets/icons/solar/user.svg?react';
import '../LibraryCard/LibraryCard.css';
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
  const { row: nav, onPosition } = useChipPill();
  const [active, setActive] = useState(0);
  const { questions, duration, age } = facts;

  useLayoutEffect(() => onPosition(active), [active, onPosition]);

  // Все координаты считаем от начала ленты. У последнего раздела
  // может не хватить высоты, чтобы подняться до строки навигации.
  useLayoutEffect(() => {
    const page = scroll.current!;
    const head = bar.current!;
    const links = page.querySelector<HTMLElement>('.test-feed__links')!;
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
          <h1>{typo(test.title)}{test.abbr && <span> {test.abbr}</span>}</h1>
          <div className="test-feed__facts lib-card__fact-list">
            {duration && <span><IconClock aria-hidden="true" />{duration}</span>}
            {questions !== undefined && (
              <span><IconQuestions aria-hidden="true" />{questions} {plural(questions, ['вопрос', 'вопроса', 'вопросов'])}</span>
            )}
            {age && <span><IconAge aria-hidden="true" />{age}</span>}
            {locked && <span>Отправленный тест</span>}
          </div>
        </div>
        <nav className="test-feed__links" aria-label="Разделы настройки теста">
          <div ref={nav} className="screen-header__chips ts-settings-chips" data-hscroll>
            <span className="chips-pill" aria-hidden="true" />
            {sections.map((name, i) => (
              <Chip key={name} tone="chat" follow active={active === i} onClick={() => jump(i)}>{name}</Chip>
            ))}
          </div>
        </nav>
        {[setup, description, materials].map((content, i) => (
          <section key={sections[i]} data-feed-part={i} aria-label={sections[i]}>{content}</section>
        ))}
      </div>
    </div>
  );
}
