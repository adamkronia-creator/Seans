import { useEffect, useRef, useState, type ReactNode } from 'react';
import { stickerPacks, stickers, type Sticker } from '../../data/stickers';
import { updatePacks, usePacks } from '../../data/emojiPacks';
import Clock from '../../assets/icons/solar/clock-circle.svg?react';
import Heart from '../../assets/icons/solar/heart.svg?react';
import Close from '../../assets/icons/solar/close.svg?react';
import { StickerArt } from './StickerArt';

const PREVIEW_DELAY = 440;

export function StickerPanel({ send, query, clear, manage, preview, setPreview, children }: {
  children: ReactNode;
  send: (id: string) => boolean;
  query: string;
  clear: () => void;
  manage: () => void;
  preview?: Sticker;
  setPreview: (item?: Sticker) => void;
}) {
  const { sticker, recent, favorites } = usePacks();
  const [selected, setSelected] = useState('');
  const [history, setHistory] = useState(recent);
  const grid = useRef<HTMLDivElement>(null);
  const hold = useRef<number>();
  const start = useRef<{ x: number; y: number; time: number }>();
  const suppress = useRef(false);
  const cancel = () => {
    window.clearTimeout(hold.current);
    start.current = undefined;
  };
  const show = (item: Sticker) => {
    cancel();
    suppress.current = true;
    setPreview(item);
  };
  useEffect(() => cancel, []);
  const packs = sticker.map(id => ({ id, ...stickerPacks[id] }));
  // Избранное остаётся доступным даже после удаления исходного набора.
  const starred = favorites.map(id => stickers.get(id)!);
  const used = history.map(id => stickers.get(id)!).filter(item => packs.some(pack => pack.items.includes(item)));
  const tabs = [
    { id: 'recent', title: 'Недавние стикеры', items: used },
    ...(starred.length ? [{ id: 'favorites', title: 'Избранные стикеры', items: starred }] : []),
    ...packs,
  ];
  const active = tabs.find(pack => pack.id === selected) ?? tabs.find(tab => tab.items.length) ?? tabs[0];
  const items = query ? [...new Set([...starred, ...packs.flatMap(pack => pack.items)])]
    .filter(item => item.title.toLowerCase().replace(/ё/g, 'е').includes(query)) : active?.items ?? [];
  useEffect(() => { if (grid.current) grid.current.scrollTop = 0; }, [query, active?.id]);
  const pick = (item: Sticker) => {
    if (!send(item.id)) return;
    updatePacks({ recent: [item.id, ...recent.filter(id => id !== item.id)].slice(0, 16) });
    setPreview();
  };
  const saved = preview && favorites.includes(preview.id);
  return <>
    {!preview && <div className="emoji-panel__tabs" role="group" aria-label="Наборы стикеров">
      {tabs.map(({ id, title, items }) => (
        <button key={id} type="button" className={'emoji-panel__tab' + (id === active?.id ? ' emoji-panel__tab--on' : '')}
          aria-label={title} aria-pressed={id === active.id} onClick={() => {
            clear();
            if (id === 'recent') setHistory(recent);
            setSelected(id);
            grid.current?.scrollTo({ top: 0 });
          }}>
          {id === 'recent' ? <Clock /> : id === 'favorites' ? <Heart /> : <StickerArt item={items[0]} />}
        </button>
      ))}
    </div>}
    <div className="pack-list" ref={grid} aria-hidden={!!preview || undefined} {...(preview ? { inert: '' } : {})}>
      {items.length > 0 ? <>
        <h3 className="emoji-panel__title">{query ? 'Результаты поиска' : active.title}</h3>
        <div className="sticker-grid" key={active?.id}>
          {items.map(item => (
            <button type="button" key={item.id} aria-label={'Отправить стикер · ' + item.title}
              title={item.title + ' · удерживайте для просмотра'}
              onPointerDown={event => {
                if (!event.isPrimary || event.button !== 0) return;
                cancel();
                suppress.current = false;
                event.currentTarget.setPointerCapture(event.pointerId);
                start.current = { x: event.clientX, y: event.clientY, time: event.timeStamp };
                hold.current = window.setTimeout(() => show(item), PREVIEW_DELAY);
              }}
              onPointerMove={event => {
                const pos = start.current;
                if (pos && Math.hypot(event.clientX - pos.x, event.clientY - pos.y) > 10) {
                  cancel();
                  suppress.current = true;
                }
              }}
              onPointerCancel={cancel} onLostPointerCapture={cancel}
              onPointerUp={event => {
                // На занятом устройстве отпускание может прийти до срабатывания таймера.
                if (start.current && event.timeStamp - start.current.time >= PREVIEW_DELAY) show(item);
                else cancel();
              }}
              onContextMenu={event => { event.preventDefault(); show(item); }}
              onKeyDown={e => { if (e.key === ' ') { e.preventDefault(); show(item); } }}
              onClick={event => { if (!preview && (!event.detail || !suppress.current)) pick(item); }}>
              <StickerArt item={item} />
            </button>
          ))}
        </div>
      </> : <div className="pack-empty">
        <p>{query ? 'Стикеры не найдены' : active.id === 'recent' ? 'Пока нет недавних стикеров' : 'Выберите набор стикеров'}</p>
        <button type="button" className="pack-action" onClick={manage}>Открыть наборы</button>
      </div>}
      {children}
    </div>
    {preview && <div className="sticker-preview" role="group" aria-label="Просмотр стикера">
      <button type="button" className="pack-icon" autoFocus aria-label="Закрыть просмотр" onClick={() => setPreview()}><Close /></button>
      <StickerArt item={preview} label={preview.title} />
      <div>
        <button type="button" className="pack-link" aria-pressed={saved} onClick={() => {
          updatePacks({ favorites: saved ? favorites.filter(id => id !== preview.id) : [preview.id, ...favorites] });
        }}><Heart /> {saved ? 'В избранном' : 'В избранное'}</button>
        <button type="button" className="pack-action" onClick={() => pick(preview)}>Отправить</button>
      </div>
    </div>}
  </>;
}
