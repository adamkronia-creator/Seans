import type { ReactNode } from 'react';
import { emojiPacks, type EmojiPackId } from '../../data/customEmoji';
import Heart from '../../assets/icons/solar/heart.svg?react';
import Book from '../../assets/icons/solar/book-bookmark.svg?react';
import Dream from '../../assets/icons/solar/eye-closed.svg?react';
import Eye from '../../assets/icons/solar/eye.svg?react';
import Shield from '../../assets/icons/solar/shield-keyhole.svg?react';
import People from '../../assets/icons/solar/users-group-rounded.svg?react';
import Smile from '../../assets/icons/solar/smile-circle.svg?react';
import Calm from '../../assets/icons/solar/meditation-round.svg?react';
import Support from '../../assets/icons/solar/shield-user.svg?react';
import Journal from '../../assets/icons/solar/notebook.svg?react';
import Calendar from '../../assets/icons/solar/calendar-date.svg?react';
import Welcome from '../../assets/icons/solar/chat-round-dots.svg?react';
import Pulse from '../../assets/icons/solar/pulse-2.svg?react';
import Flag from '../../assets/icons/solar/flag.svg?react';
import type { EmojiGroupId } from '../../data/emojiSet';

function CategoryIcon({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
  );
}

export const GROUPS: Record<EmojiGroupId, { tab: ReactNode; title: string }> = {
  smileys: { tab: <Smile />, title: 'Смайлики и эмоции' },
  people: {
    title: 'Люди и жесты',
    tab: <CategoryIcon>
      <path d="M7.5 13V5a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-5.5a1.5 1.5 0 0 1 3 0V11 7a1.5 1.5 0 0 1 3 0v8a7 7 0 0 1-12.6 4.2L3 13.5c-1.3-2 1-3.8 2.5-2.4L7.5 13Z" />
    </CategoryIcon>,
  },
  animals: {
    title: 'Животные и природа',
    tab: <CategoryIcon>
      <path d="M4 10Q3 6 4 3l5 3q3-1 6 0l5-3q1 3 0 7c5 14-21 14-16 0ZM2 13h3m-3 4 3-1m14-3h3m-3 3 3 1M9 11v1m6-1v1m-4 3 1 1 1-1" />
    </CategoryIcon>,
  },
  food: {
    title: 'Еда и напитки',
    tab: <CategoryIcon>
      <path d="M12 8c-5-3-10 0-8 7 1.5 5 3.5 8 8 6 4.5 2 6.5-1 8-6 2-7-3-10-8-7ZM12 8c0-3-1-4-2-5m3 3q0-4 5-4-1 4-5 4Z" />
    </CategoryIcon>,
  },
  travel: {
    title: 'Путешествия и места',
    tab: <CategoryIcon>
      <path d="m3 11 2.5-6a2 2 0 0 1 2-1h9a2 2 0 0 1 2 1l2.5 6M2 9l2 1h16l2-1M3 17h18v2a1 1 0 0 1-1 1h-2a1 1 0 0 1-1-1v-2H7v2a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-8m18 0v6M6 13.5h2m8 0h2" />
    </CategoryIcon>,
  },
  activities: {
    title: 'Занятия и спорт',
    tab: <CategoryIcon>
      <circle cx="12" cy="12" r="9.5" /><path d="M6 5q6 7 0 14M18 5q-6 7 0 14" />
    </CategoryIcon>,
  },
  objects: {
    title: 'Предметы',
    tab: <CategoryIcon>
      <path d="M9 17c0-4-4-4-4-8a7 7 0 1 1 14 0c0 4-4 4-4 8H9Zm0 0v2a3 3 0 0 0 6 0v-2m-3 0v-6l-2-2m2 2 2-2" />
    </CategoryIcon>,
  },
  symbols: {
    title: 'Символы',
    tab: <CategoryIcon>
      <rect x="3" y="3" width="7" height="7" rx="2" /><circle cx="17.5" cy="6.5" r="3.5" />
      <path d="M3 21h7l-3.5-7zM14 17.5h7M17.5 14v7" />
    </CategoryIcon>,
  },
  flags: { tab: <Flag />, title: 'Флаги' },
};

export type PackGroupId = EmojiPackId | `${EmojiPackId}-${string}`;

interface Category {
  id: PackGroupId;
  title: string;
  tab: ReactNode;
  keys: string;
}

// Первая тема и свёрнутая вкладка используют один адрес в ленте.
// Порядок внутри темы задаёт исходный набор, коды в сообщениях не меняются.
function categories(pack: EmojiPackId, groups: Category[]) {
  const { title, items, emojis } = emojiPacks[pack];
  return groups.map(({ keys, ...group }) => {
    const members = new Set(keys.split(' ').map(key => pack + '/' + key));
    const values = emojis.filter((_, i) => members.has(items[i].id));
    return { ...group, emojis: values, packTitle: group.id === pack ? title : undefined };
  });
}

export const packCategories = {
  session: categories('session', [
    { id: 'session', title: 'Поддержка', tab: <Support />,
      keys: 'support growth anchor light rainbow summit progress' },
    { id: 'session-calm', title: 'Спокойствие', tab: <Calm />,
      keys: 'pause relief sleep water candle music charge home balance' },
    { id: 'session-feelings', title: 'Эмоции', tab: <Pulse />,
      keys: 'thoughts joy anger anxiety doubt shy tired proud release' },
    { id: 'session-empathy', title: 'Сопереживание', tab: <Heart />,
      keys: 'listen privacy tears tissue hug healing umbrella' },
    { id: 'session-practice', title: 'Практики', tab: <Journal />,
      keys: 'journal breath insight lotus stones shield stop key compass puzzle letter goal checklist explore mind change' },
    { id: 'session-booking', title: 'Организация приёма', tab: <Calendar />,
      keys: 'booking time bell hourglass' },
    { id: 'session-greeting', title: 'Приветствие и завершение', tab: <Welcome />,
      keys: 'chair talk video thanks' },
  ]),
  clovlets: categories('clovlets', [
    { id: 'clovlets', title: 'Реакции', tab: <Smile />,
      keys: 'love laugh thanks thumbs-up celebrate thinking wow happy sad cool fire 100' },
    { id: 'clovlets-animals', title: 'Зверята и персонажи', tab: GROUPS.animals.tab,
      keys: 'cat bunny bear frog panda fox dog duck ghost octopus capybara penguin butterfly' },
    { id: 'clovlets-tasks', title: 'Дела и цели', tab: <Journal />,
      keys: 'done yes no review idea question important reminder focus rocket progress flag book' },
    { id: 'clovlets-food', title: 'Еда и напитки', tab: GROUPS.food.tab,
      keys: 'tea coffee cookie croissant toast avocado cherry peach cupcake pizza' },
    { id: 'clovlets-nature', title: 'Природа и отдых', tab: <Calm />,
      keys: 'sprout sun moon sleep cloud rainbow sparkle flower mushroom planet tulip lucky' },
  ]),
  psychoanalysis: categories('psychoanalysis', [
    { id: 'psychoanalysis', title: 'Кабинет аналитика', tab: <Book />,
      keys: 'couch glasses cigar red-book mirror bear clock key journal chair' },
    { id: 'psychoanalysis-dreams', title: 'Сны и фантазии', tab: <Dream />,
      keys: 'dream fantasy gaze butterfly wish door spiral pillow wave uncanny' },
    { id: 'psychoanalysis-mind', title: 'Психика и бессознательное', tab: <Eye />,
      keys: 'iceberg mind persona shadow mandala insight association meaning loop knot' },
    { id: 'psychoanalysis-defense', title: 'Защитные механизмы', tab: <Shield />,
      keys: 'defense secret wall umbrella shell spines denial projection sublimation memory' },
    { id: 'psychoanalysis-feelings', title: 'Чувства и переживания', tab: <Heart />,
      keys: 'loss grief desire anger anxiety fear shame eruption relief hope' },
    { id: 'psychoanalysis-bonds', title: 'Отношения и привязанность', tab: <People />,
      keys: 'attraction counter talk listen regression child bond balance letter healing' },
  ]),
};
