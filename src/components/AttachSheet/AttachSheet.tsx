import { materialAvatar } from '../../utils/materialArt';
import { ChatEmpty } from '../EmptyState/ChatEmpty';
import IconVoice from '../../assets/icons/solar/microphone.svg?react';
import IconReplies from '../../assets/icons/solar/chat-round-dots.svg?react';
import { guardBack } from '../../router';
import { isWhiteBackground } from '../../utils/appearance';
import { reducedMotion } from '../../utils/swipe';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { SheetOverlay } from '../EditSheet/SheetOverlay';
import { useSheet } from '../EditSheet/useSheet';
import '../TestSettings/SendSheet.css';
import { SearchField } from '../SearchField/SearchField';
import IconGallery from '../../assets/icons/solar/gallery.svg?react';
import IconFile from '../../assets/icons/solar/file.svg?react';
import IconTest from '../../assets/icons/solar/clipboard-list.svg?react';
import IconTask from '../../assets/icons/solar/checklist-minimalistic.svg?react';
import { LIBRARY, TASK_LIBRARY, type LibraryItem } from '../../data/library';
import { hasTaskSettings } from '../../data/taskValues';
import { useProfile } from '../../data/profile';
import { IconCamera } from '../Profile/ProfileIcons';
import './AttachSheet.css';

interface AttachSheetProps {
  /** Выбор фото: окно закрывается, системный выбор открывает само поле ввода */
  onVoice?: () => void;
  onReplies?: () => void;
  onGallery: () => void;
  onFile: () => void;
  /** Снимок камерой */
  onCamera: () => void;
  /** Готовое фото из галереи профиля (адрес картинки) */
  onPhoto: (url: string) => void;
  /** Тесты и задания есть только в переписке с клиентом: без этого поля плиток «Тест» и «Задание» нет */
  onTest?: (id: string) => void;
  onTask?: (id: string) => void;
  onClose: () => void;
}

/** Сколько готовых фото в верхней сетке (вместе с камерой — две строки по три) */
const PHOTO_TILES = 5;

type View = 'menu' | 'test' | 'task';

/**
 * «Прикрепить»: плитки «Фото», «Файл», «Тест», «Задание». Фото и файл открывают системный выбор (поле лежит в панели ввода, а не в окне:
 * закрытое окно не должно потерять выбор). Тест и задание ведут в список библиотеки с поиском, а выбранный — на экран его настройки в этом чате,
 * где задают параметры и отправляют; без настроек (слепое тестирование, срок, сообщение) тест клиенту не уходит.
 */
export function AttachSheet({ onVoice, onReplies, onGallery, onFile, onCamera, onPhoto, onTest, onTask, onClose }: AttachSheetProps) {
  const [view, setView] = useState<View>('menu');
  const [query, setQuery] = useState('');
  const profile = useProfile();
  const photos = profile.photos.filter((p) => profile.thumbs[p.id]).slice(0, PHOTO_TILES);

  const sheetRef = useRef<HTMLDivElement>(null);
  const fromHeight = useRef(0);
  const switchView = (next: View) => {
    fromHeight.current = sheetRef.current?.offsetHeight ?? 0;
    setView(next);
    setQuery('');
  };
  useLayoutEffect(() => {
    const node = sheetRef.current;
    const from = fromHeight.current;
    if (!node || !from || !isWhiteBackground() || reducedMotion()) return;
    const to = node.offsetHeight;
    if (from === to) return;
    const animation = node.animate([{ blockSize: `${from}px` }, { blockSize: `${to}px` }],
      { duration: 240, easing: 'cubic-bezier(.25,.8,.25,1)' });
    return () => animation.cancel();
  }, [view]);

  const back = () => switchView('menu');
  useSheet(view === 'menu' ? onClose : back);
  useEffect(() => view !== 'menu' ? guardBack(back) : undefined, [view]);
  const sheet = (label: string, content: ReactNode) => (
    <SheetOverlay onClose={onClose}>
      <div ref={sheetRef} className={`sheet send-sheet attach-sheet${view === 'menu' ? ' attach-sheet--menu' : ''}`}
        role="dialog" aria-modal="true" aria-label={label}>
        {content}
      </div>
    </SheetOverlay>
  );

  if (view === 'menu') {
    const tiles = [
      { key: 'photo', label: 'Картинка', Icon: IconGallery, run: () => { onGallery(); onClose(); } },
      { key: 'file', label: 'Файл', Icon: IconFile, run: () => { onFile(); onClose(); } },
      ...(onVoice ? [{ key: 'voice', label: 'Голосовое', Icon: IconVoice, run: onVoice }] : []),
      ...(onReplies ? [{ key: 'replies', label: 'Шаблоны', Icon: IconReplies, run: onReplies }] : []),
      ...(onTest ? [{ key: 'test', label: 'Тест', Icon: IconTest, run: () => switchView('test') }] : []),
      ...(onTask ? [{ key: 'task', label: 'Задание', Icon: IconTask, run: () => switchView('task') }] : []),
    ];
    return sheet('Прикрепить',
      <div className="at-card" data-sheet-scroll>
        <ul className={`at-photos${photos.length ? '' : ' at-photos--empty'}`}>
          <li>
            <button type="button" className="at-photo at-photo--camera" aria-label="Сделать снимок" onClick={() => { onCamera(); onClose(); }}>
              <IconCamera />
            </button>
          </li>
          {photos.map((photo, i) => (
            <li key={photo.id}>
              <button type="button" className="at-photo" aria-label={`Фото ${i + 1}`} onClick={() => { onPhoto(profile.thumbs[photo.id]); onClose(); }}>
                <img src={profile.thumbs[photo.id]} alt="" />
              </button>
            </li>
          ))}
        </ul>
        <ul className="at-tiles">
          {tiles.map(({ key, label, Icon, run }) => (
            <li key={key}>
              <button type="button" className="at-tile" onClick={run}>
                <span className="send-tools__disc">
                  <Icon />
                </span>
                {label}
              </button>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  const isTest = view === 'test';
  const items: LibraryItem[] = isTest ? LIBRARY : TASK_LIBRARY.filter((t) => hasTaskSettings(t.id));
  const q = query.trim().toLowerCase();
  const shown = q ? items.filter((i) => `${i.title} ${i.abbr ?? ''}`.toLowerCase().includes(q)) : items;
  const pick = (id: string) => {
    onClose();
    (isTest ? onTest : onTask)?.(id);
  };

  return sheet(isTest ? 'Выберите тест' : 'Выберите задание',
    <>
      <div className="send-sheet__filters sheet-menu-search">
        <div className="send-sheet__search">
          <SearchField inline value={query} onChange={setQuery} placeholder={isWhiteBackground()
            ? (isTest ? 'Поиск по тестам' : 'Поиск по заданиям')
            : (isTest ? 'Поиск тестов' : 'Поиск заданий')} />
        </div>
      </div>
      <div className="send-sheet__recipients" data-sheet-scroll>
        <ul className="at-list">
          {shown.map((item) => (
            <li key={item.id}>
              <button type="button" className="at-row" onClick={() => pick(item.id)}>
                <img className="at-row__avatar" src={isWhiteBackground() ? materialAvatar(item) : item.catalogCover ?? item.icon} alt="" loading="lazy" decoding="async" />
                <span className="at-row__text">
                  <span className="at-row__title">{item.title}</span>
                  <span className="at-row__note">{item.catalogDescription ?? item.description}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
        {shown.length === 0 && <ChatEmpty scene="search" title="Ничего не найдено" />}
      </div>
      <div className="sheet__footer send-sheet__batch">
        <button type="button" className="sheet__button" onClick={back}>
          Назад
        </button>
      </div>
    </>
  );
}
