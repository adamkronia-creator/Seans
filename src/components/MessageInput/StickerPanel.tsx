import { useEffect, useRef, useState } from 'react';
import { stickerPacks, stickers, type Sticker } from '../../data/stickers';
import { updatePacks, usePacks } from '../../data/emojiPacks';
import Clock from '../../assets/icons/solar/clock-circle.svg?react';
import Heart from '../../assets/icons/solar/heart.svg?react';
import Close from '../../assets/icons/solar/close.svg?react';
import { StickerArt } from './StickerArt';

export function StickerPanel({ send, query, manage, preview, setPreview }: {
  send: (id: string) => boolean;
  query: string | null;
  manage: () => void;
  preview?: Sticker;
  setPreview: (item?: Sticker) => void;
}) {
  const { sticker, recent, favorites } = usePacks();
  const [selected, setSelected] = useState('');
  const [history] = useState(recent);
  const grid = useRef<HTMLDivElement>(null);
  const hold = useRef<number>();
  const start = useRef<{ x: number; y: number }>();
  const suppress = useRef(false);
  const cancel = () => window.clearTimeout(hold.current);
  useEffect(() => cancel, []);
  const packs = sticker.map(id => ({ id, ...stickerPacks[id] }));
  // Избранное остаётся доступным даже после удаления исходного набора.
  const starred = favorites.map(id => stickers.get(id)!);
  const used = history.map(id => stickers.get(id)!).filter(item => packs.some(pack => pack.items.includes(item)));
  const tabs = [
    ...(starred.length ? [{ id: 'favorites', title: 'Избранные стикеры', items: starred }] : []),
    ...(used.length ? [{ id: 'recent', title: 'Недавние стикеры', items: used }] : []),
    ...packs,
  ];
  const active = tabs.find(pack => pack.id === selected) ?? tabs[0];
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
    {!preview && query === null && <div className="emoji-panel__tabs" role="group" aria-label="Наборы стикеров">
      {tabs.map(({ id, title, items }) => (
        <button key={id} type="button" className={'emoji-panel__tab' + (id === active?.id ? ' emoji-panel__tab--on' : '')}
          aria-label={title} aria-pressed={id === active.id} onClick={() => setSelected(id)}>
          {id === 'recent' ? <Clock /> : id === 'favorites' ? <Heart /> : <StickerArt item={items[0]} thumb />}
        </button>
      ))}
      <button className="pack-link" type="button" onClick={manage}>+ Наборы</button>
    </div>}
    <div className="pack-list" ref={grid} aria-hidden={!!preview || undefined} {...(preview ? { inert: '' } : {})}>
      {items.length > 0 ? <>
        <h3 className="emoji-panel__title">{query ? 'Результаты поиска' : active.title}</h3>
        <div className="sticker-grid" key={active?.id}>
          {items.map(item => (
            <button type="button" key={item.id} aria-label={'Отправить стикер · ' + item.title}
              title={item.title + ' · удерживайте для просмотра'}
              onPointerDown={event => {
                cancel();
                suppress.current = false;
                if (!event.isPrimary || event.button !== 0) return;
                start.current = { x: event.clientX, y: event.clientY };
                hold.current = window.setTimeout(() => {
                  suppress.current = true;
                  setPreview(item);
                }, 440);
              }}
              onPointerMove={event => {
                const pos = start.current;
                if (pos && Math.hypot(event.clientX - pos.x, event.clientY - pos.y) > 10) {
                  cancel();
                  suppress.current = true;
                }
              }}
              onPointerLeave={cancel} onPointerCancel={cancel} onPointerUp={cancel}
              onContextMenu={event => {
                event.preventDefault();
                cancel();
                suppress.current = true;
                setPreview(item);
              }}
              onKeyDown={e => { if (e.key === ' ') { e.preventDefault(); setPreview(item); } }}
              onClick={event => { if (!preview && (!event.detail || !suppress.current)) pick(item); }}>
              <StickerArt item={item} />
            </button>
          ))}
        </div>
      </> : <div className="pack-empty">
        <p>{query ? 'Стикеры не найдены' : 'Выберите набор стикеров'}</p>
        <button type="button" className="pack-action" onClick={manage}>Открыть наборы</button>
      </div>}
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
