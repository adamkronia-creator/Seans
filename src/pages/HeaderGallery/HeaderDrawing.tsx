import {
  IconArchiveMk as Archive, IconBellMk as Bell, IconGearMk as Settings, IconSearchMk as Search,
} from '../../components/ChatItem/ChatIcons';
import Grid from '../../assets/icons/solar/widget.svg?react';
import Tasks from '../../assets/icons/solar/notebook.svg?react';
import Tests from '../../assets/icons/solar/clipboard-list.svg?react';
import Chats from '../../assets/icons/solar/chat-round-dots.svg?react';
import Heart from '../../assets/icons/solar/heart.svg?react';
import Tune from '../../assets/icons/solar/tuning-2.svg?react';
import User from '../../assets/icons/solar/user-rounded.svg?react';
import Group from '../../assets/icons/solar/users-group-rounded.svg?react';
import Chart from '../../assets/icons/solar/chart-2.svg?react';
import Book from '../../assets/icons/solar/book-bookmark.svg?react';
import Down from '../../assets/icons/solar/alt-arrow-down.svg?react';
import testCover from '../../assets/light/covers/smol.webp';
import taskCover from '../../assets/light/covers/evidence.webp';
import chatCover from '../../assets/profile-landscape.svg';
import { LIBRARY, TASK_LIBRARY, TEST_CATEGORIES, TASK_CATEGORIES } from '../../data/library';
import { CHATS, CATEGORIES, CURRENT_USER } from '../../data/chats';
import { materialAvatar } from '../../utils/materialArt';
import { Sprig, Orbits, Sketch } from './Illustrations';
import './HeaderDrawing.css';

export const designs = [
  { id: 'horizon', name: 'Горизонт', description: 'Горный пейзаж с заголовком и счётчиком. Строка поиска на границе с вкладками.' },
  { id: 'folders', name: 'Цветные папки', description: 'Под строкой поиска расположены четыре цветные папки со значками.' },
  { id: 'line', name: 'Подчёркивание', description: 'Заголовок и значки в одну строку. Активная вкладка подчёркнута.' },
  { id: 'glass', name: 'Капсулы', description: 'Два ряда полупрозрачных овальных кнопок на градиентном фоне.' },
  { id: 'botanical', name: 'Гербарий', description: 'Заголовок с засечками, тонкие разделители и рисунок ветки у правого края.' },
  { id: 'orbit', name: 'Орбита', description: 'Синяя шапка с орбитами звёзд. Вкладки над поиском.' },
  { id: 'recent', name: 'Недавние', description: 'Под заголовком расположен ряд круглых миниатюр с подписями.' },
  { id: 'marker', name: 'Маркер', description: 'Рисунок бумажного самолёта. Название и активная вкладка выделены жёлтым.' },
  { id: 'rail', name: 'Боковая панель', description: 'Вертикальная полоса с кнопками слева от заголовка, поиска и вкладок.' },
  { id: 'cover', name: 'Обложка', description: 'Фоновая иллюстрация на всю шапку. Заголовок и вкладки у нижнего края.' },
] as const;

export type Design = typeof designs[number];

export const sections = [
  { id: 'tests', label: 'Тесты', Icon: Tests },
  { id: 'tasks', label: 'Задания', Icon: Tasks },
  { id: 'chats', label: 'Чаты', Icon: Chats },
] as const;
export type Section = typeof sections[number]['id'];

const people = CHATS.filter(chat => chat.avatar && !chat.archived && !chat.kind).slice(0, 5);
const shortTasks: Record<string, string> = {
  evidence: 'Факты', pie: 'Пирог', smer: 'СМЭР', activation: 'План', worry: 'Тревога',
};
const samples = {
  tests: {
    title: 'Диагностика', count: `${LIBRARY.length} тестов`, search: 'Поиск по тестам', cover: testCover,
    labels: ['Все', 'Избранное', ...TEST_CATEGORIES.map(c => c.label)], icons: [Tests, Heart, Chart, Book],
    recent: LIBRARY.slice(0, 5).map(t => ({ image: materialAvatar(t), label: t.abbr, name: t.title, text: t.description })),
  },
  tasks: {
    title: 'Практика', count: `${TASK_LIBRARY.length} заданий`, search: 'Поиск по заданиям', cover: taskCover,
    labels: ['Все', 'Избранное', ...TASK_CATEGORIES.map(c => c.label)], icons: [Tasks, Heart, Book, Chart],
    recent: TASK_LIBRARY.slice(0, 5).map(t => ({ image: materialAvatar(t), label: shortTasks[t.id] ?? t.title, name: t.title, text: t.description })),
  },
  chats: {
    title: 'Диалоги', count: '6 непрочитанных', search: 'Поиск по чатам', cover: chatCover,
    labels: ['Все', ...CATEGORIES.map(c => c.label)], icons: [Chats, User, Group, Book],
    recent: people.map(c => ({ image: c.avatar, label: c.name.split(' ')[0], name: c.name, text: c.lastMessage })),
  },
};

// Эскизы изолированы от настоящих кнопок поиска, смены папки и перехода в чат.
export function HeaderDrawing({ section, design, context }: { section: Section; design: Design['id']; context?: boolean }) {
  const { title, search, labels, icons, count, recent, cover } = samples[section];
  const chat = section === 'chats';
  const actions = chat ? <><i><Archive /></i><i><Bell /></i></> : <i><Grid /></i>;
  const gear = <i><Settings /></i>;
  const lens = <i><Search /></i>;
  const heading = <strong>{title}</strong>;
  const field = <span className="hd-search"><Search />{search}<Tune /></span>;
  const tabs = (
    <span className="hd-tabs">
      {labels.map((label, index) => {
        const Icon = icons[index];
        return (
          <span key={label}>
            {design === 'folders' && Icon && <Icon />}
            {label}
            {chat && index === 0 && design !== 'folders' && <em>6</em>}
          </span>
        );
      })}
    </span>
  );

  function draw() {
    switch (design) {
      case 'horizon':
        return <>
          <span className="hd-row"><span>{heading}<small>{count}</small></span>{gear}{actions}</span>
          {field}{tabs}
        </>;
      case 'folders':
        return <>
          <span className="hd-row">{gear}{heading}{actions}</span>
          {field}{tabs}
        </>;
      case 'line':
        return <>
          <span className="hd-row">{heading}{lens}{actions}{gear}</span>
          {tabs}
        </>;
      case 'glass':
        return <>
          <span className="hd-row">{gear}<span className="hd-search"><Search />{title}<Down /></span>{actions}</span>
          {tabs}
        </>;
      case 'botanical':
        return <>
          <Sprig />
          <span className="hd-row">{heading}<sup>{chat ? '06' : count.split(' ')[0]}</sup>{gear}{actions}</span>
          {field}{tabs}
        </>;
      case 'orbit':
        return <>
          <Orbits />
          <span className="hd-row">{gear}<span>{heading}<small>{count}</small></span>{actions}</span>
          {tabs}{field}
        </>;
      case 'recent':
        return <>
          <span className="hd-row">
            <span className="hd-me"><img src={CURRENT_USER.avatar} alt="" />{gear}</span>{heading}{lens}{actions}
          </span>
          <span className="hd-recents">
            {recent.map(item => (
              <span key={item.name}><img src={item.image} alt="" /><small>{item.label}</small></span>
            ))}
          </span>
          {tabs}
        </>;
      case 'marker':
        return <>
          <span className="hd-row"><span>{heading}<Sketch /></span>{gear}{actions}</span>
          {field}{tabs}
        </>;
      case 'rail':
        return <>
          <span className="hd-rail">{gear}{!chat && <i><Heart /></i>}{actions}</span>
          <span className="hd-row">{heading}<small>{count}</small></span>
          {field}{tabs}
        </>;
      case 'cover':
        return <>
          <img className="hd-cover" src={cover} alt="" />
          <span className="hd-row">{gear}{lens}{actions}</span>
          {heading}{tabs}
        </>;
    }
  }

  return (
    <span className="hd-sample" data-design={design} data-section={section} aria-hidden="true">
      <span className="hd-drawing">{draw()}</span>
      {context && (
        <span className="hd-examples">
          {recent.slice(0, 3).map(item => (
            <span key={item.name}>
              <img src={item.image} alt="" />
              <span><b>{item.name}</b><small>{item.text}</small></span>
            </span>
          ))}
        </span>
      )}
    </span>
  );
}
