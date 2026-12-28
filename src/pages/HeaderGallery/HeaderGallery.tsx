import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { IconBookmarkMk } from '../../components/ChatItem/ChatIcons';
import Back from '../../assets/icons/solar/arrow-left.svg?react';
import Left from '../../assets/icons/solar/alt-arrow-left.svg?react';
import Right from '../../assets/icons/solar/alt-arrow-right.svg?react';
import { guardBack } from '../../router';
import { useBackHandler } from '../../utils/backHandler';
import { useLayer } from '../../utils/layer';
import { designs, HeaderDrawing, sections, type Section, type Design } from './HeaderDrawing';
import './HeaderGallery.css';

const bookmarkKey = 'seans-header-bookmarks';
const numberOf = (design: Design) => String(designs.indexOf(design) + 1).padStart(2, '0');

function readBookmarks() {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(bookmarkKey) ?? '[]');
    if (Array.isArray(ids)) return designs.filter(item => ids.includes(item.id));
  } catch { /* Хранилище недоступно. */ }
  return [];
}

function ModeIcon({ dark }: { dark: boolean }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true">
      {dark ? <><circle cx="12" cy="12" r="4.5" /><path d="M12 1v2m0 18v2M1 12h2m18 0h2M4.2 4.2l1.5 1.5m12.6 12.6 1.5 1.5M4.2 19.8l1.5-1.5M18.3 5.7l1.5-1.5" /></> :
        <path d="M21.5 14.5A10 10 0 0 1 9.6 2.4a9.9 9.9 0 1 0 11.9 12.1Z" />}
    </svg>
  );
}

interface GalleryProps {
  initial: Section;
  onBack: () => void;
}

export default function HeaderGallery({ initial, onBack }: GalleryProps) {
  const { top } = useLayer();
  const [section, setSection] = useState(initial);
  const [dark, setDark] = useState(() => document.documentElement.dataset.ink === 'light');
  const [marks, setMarks] = useState(readBookmarks);
  const [filtered, setFiltered] = useState(false);
  const [detail, setDetail] = useState<Design | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const back = useRef<HTMLButtonElement>(null);
  const visible = filtered ? designs.filter(design => marks.includes(design)) : designs;
  const comparison = sections.filter(s => s.id === section).concat(sections.filter(s => s.id !== section));
  const close = () => setDetail(null);
  const comparing = detail !== null;

  // Переключение между эскизами не создаёт лишних шагов в истории.
  useBackHandler(comparing, close);
  useEffect(() => comparing ? guardBack(close) : undefined, [comparing]);
  useLayoutEffect(() => {
    if (comparing) back.current?.focus({ preventScroll: true });
    else if (opener.current) {
      const target = opener.current.isConnected ? opener.current : back.current;
      target?.focus({ preventScroll: true });
      opener.current = null;
    }
  }, [comparing]);

  function step(delta: number) {
    if (!detail) return;
    const i = visible.indexOf(detail);
    setDetail(visible[(i + delta + visible.length) % visible.length]);
  }

  useEffect(() => {
    if (!top) return;
    function keys(event: KeyboardEvent) {
      if (event.defaultPrevented || event.metaKey || event.altKey || event.ctrlKey) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        if (detail) close();
        else onBack();
      }
      if (event.key === 'ArrowRight') step(1);
      if (event.key === 'ArrowLeft') step(-1);
    }
    document.addEventListener('keydown', keys);
    return () => document.removeEventListener('keydown', keys);
  });

  function bookmark(design: Design) {
    const active = marks.includes(design);
    const label = active ? 'Убрать из закладок' : 'В закладки';
    return (
      <button className="hg-icon hg-bookmark" type="button" aria-label={`${label} — ${design.name}`}
        title={label} aria-pressed={active} onClick={() => {
          const next = active ? marks.filter(mark => mark !== design) : [...marks, design];
          setMarks(next);
          if (filtered && active && detail) {
            if (next.length) step(1);
            else close();
          }
          try { localStorage.setItem(bookmarkKey, JSON.stringify(next.map(mark => mark.id))); }
          catch { /* В этой вкладке отметки работают и без доступа к localStorage. */ }
        }}>
        <IconBookmarkMk aria-hidden="true" />
      </button>
    );
  }

  const themeLabel = dark ? 'Показать светлые шапки' : 'Показать ночные шапки';
  return (
    <main className="hg" data-dark={dark || undefined} data-comparing={comparing || undefined}>
      <div className="hg-toolbar">
        <div className="hg-bar">
          <button type="button" className="hg-icon" aria-label={detail ? 'К вариантам' : 'Назад'} ref={back}
            onClick={detail ? close : onBack}><Back aria-hidden="true" /></button>
          <h1 aria-live="polite">{detail ? <><span>{numberOf(detail)}</span>{detail.name}</> : 'Варианты шапки'}</h1>
          <button type="button" className="hg-icon" aria-label={themeLabel} title={themeLabel}
            onClick={() => setDark(!dark)}><ModeIcon dark={dark} /></button>
          {detail ? bookmark(detail) :
            <button type="button" className="hg-icon hg-bookmark hg-filter" aria-pressed={filtered}
              aria-label={filtered ? 'Показать все варианты' : 'Показать закладки'} title={filtered ? 'Все варианты' : 'Закладки'}
              onClick={() => { setFiltered(!filtered); list.current?.scrollTo(0, 0); }}>
              <IconBookmarkMk aria-hidden="true" /><span>{marks.length}</span>
            </button>}
        </div>
        {!detail &&
          <div className="hg-sections section-chips" role="group" aria-label="Раздел для просмотра">
            {sections.map(({ id, label, Icon }) => (
              <button type="button" key={id} aria-pressed={section === id} onClick={() => setSection(id)}>
                <Icon aria-hidden="true" />{label}
              </button>
            ))}
          </div>}
      </div>
      <div className="hg-scroll" ref={list} hidden={comparing}>
        {visible.length === 0 && (
          <div className="hg-empty">
            <IconBookmarkMk aria-hidden="true" />
            <h2>Пока нет закладок</h2>
            <p>Отметьте варианты, которые хотите сравнить.</p>
            <button type="button" onClick={() => setFiltered(false)}>Все варианты</button>
          </div>
        )}
        <div className="hg-grid">
          {visible.map(design => (
            <article key={design.id}>
              <div className="hg-label">
                <h2><span>{numberOf(design)}</span>{design.name}<Right aria-hidden="true" /></h2>
                {bookmark(design)}
              </div>
              <button type="button" className="hg-open" aria-label={`Сравнить в трёх разделах — ${design.name}`}
                aria-description={design.description} title="Показать во всех трёх разделах" onClick={event => {
                  opener.current = event.currentTarget;
                  setDetail(design);
                }}>
                <HeaderDrawing design={design.id} section={section} />
              </button>
            </article>
          ))}
        </div>
      </div>
      {detail && <>
        <div className="hg-scroll" key={detail.id}>
          <div className="hg-grid hg-trio">
            {comparison.map(({ id, label, Icon }) => (
              <article key={id}>
                <div className="hg-label"><h2><Icon aria-hidden="true" />{label}</h2></div>
                <div role="img" aria-label={`${detail.name}. ${detail.description}`}>
                  <HeaderDrawing design={detail.id} section={id} context />
                </div>
              </article>
            ))}
          </div>
        </div>
        <div className="hg-pager">
          <button type="button" className="hg-icon" disabled={visible.length < 2}
            onClick={() => step(-1)} aria-label="Предыдущий вариант"><Left /></button>
          <span>{visible.indexOf(detail) + 1} из {visible.length}</span>
          <button type="button" className="hg-icon" disabled={visible.length < 2}
            onClick={() => step(1)} aria-label="Следующий вариант"><Right /></button>
        </div>
      </>}
    </main>
  );
}
