import { emojiTopics } from '../../data/emojiTopics';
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
import Search from '../../assets/icons/solar/magnifier.svg?react';
import Tasks from '../../assets/icons/solar/checklist-minimalistic.svg?react';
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

const icons: Record<string, ReactNode> = {
  'session': <Support />,
  'session-calm': <Calm />,
  'session-feelings': <Pulse />,
  'session-empathy': <Heart />,
  'session-practice': <Journal />,
  'session-booking': <Calendar />,
  'session-greeting': <Welcome />,
  'clovlets': <Smile />,
  'clovlets-animals': GROUPS.animals.tab,
  'clovlets-tasks': <Journal />,
  'clovlets-food': GROUPS.food.tab,
  'clovlets-nature': <Calm />,
  'psychoanalysis': <Book />,
  'psychoanalysis-dreams': <Dream />,
  'psychoanalysis-mind': <Eye />,
  'psychoanalysis-defense': <Shield />,
  'psychoanalysis-feelings': <Heart />,
  'psychoanalysis-bonds': <People />,
  'cbt': <Welcome />,
  'cbt-traps': GROUPS.objects.tab,
  'cbt-feelings': <Pulse />,
  'cbt-evidence': <Search />,
  'cbt-actions': <Tasks />,
  'cbt-skills': <Calm />,
};

// Первая тема и свёрнутая вкладка используют один адрес в ленте.
function categories(pack: EmojiPackId) {
  const { title, items } = emojiPacks[pack];
  return emojiTopics[pack].map(group => ({
    id: group.id as PackGroupId,
    title: group.title,
    tab: icons[group.id],
    packTitle: group.id === pack ? title : undefined,
    emojis: items.filter(item => item.categoryId === group.id).map(item => item.value),
  }));
}

export const packCategories = {
  session: categories('session'),
  clovlets: categories('clovlets'),
  psychoanalysis: categories('psychoanalysis'),
  cbt: categories('cbt'),
};
