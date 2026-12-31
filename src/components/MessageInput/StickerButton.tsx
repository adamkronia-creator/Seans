import { useEffect, useRef, useState } from 'react';
import { stickerByValue } from '../../data/stickers';
import { customEmoji } from '../../data/customEmoji';
import { baseEmoji, supportsTone, tones, withTone } from '../../data/emojiVariants';
import { updatePacks, usePacks } from '../../data/emojiPacks';
import Heart from '../../assets/icons/solar/heart.svg?react';
import Close from '../../assets/icons/solar/close.svg?react';
import { StickerArt } from './StickerArt';

const PREVIEW_DELAY = 430;
export interface Preview {
  value: string;
  holding: boolean;
  below?: boolean;
}
export type ShowPreview = (preview?: Preview, origin?: HTMLButtonElement) => void;

function tileAt(origin: HTMLElement, x: number, y: number) {
  const tile = document.elementFromPoint(x, y)?.closest<HTMLButtonElement>('[data-emoji]');
  if (tile && origin.closest('.emoji-panel')?.contains(tile)) return tile;
}

export function StickerButton({ value, tabIndex, onFocus, onPick, setPreview }: {
  value: string;
  tabIndex?: number;
  onFocus?: () => void;
  onPick: () => void;
  setPreview: ShowPreview;
}) {
  const item = customEmoji.get(value);
  const label = item && (stickerByValue.has(value) ? 'Вставить стикер' : item.pack) + ' · ' + item.title;
  const timer = useRef<number>();
  const start = useRef<{ x: number; y: number; time: number; holding: boolean }>();
  const suppress = useRef(false);
  const cancel = () => {
    window.clearTimeout(timer.current);
    start.current = undefined;
  };
  useEffect(() => cancel, []);
  const peek = (tile: HTMLButtonElement) => {
    const panel = tile.closest('.emoji-panel')!.getBoundingClientRect();
    const below = tile.getBoundingClientRect().top < panel.top + panel.height / 2;
    setPreview({ value: tile.dataset.emoji!, holding: true, below }, tile);
  };
  const show = (button: HTMLButtonElement) => {
    cancel();
    suppress.current = true;
    setPreview({ value, holding: false }, button);
  };
  return (
    <button type="button" className="emoji-panel__item" data-emoji={value}
      tabIndex={tabIndex} onFocus={onFocus} aria-label={label}
      title={(item?.title ?? value) + ' · удерживайте для просмотра'}
      onPointerDown={event => {
        if (!event.isPrimary || event.button !== 0) return;
        cancel();
        suppress.current = false;
        const button = event.currentTarget;
        button.setPointerCapture(event.pointerId);
        start.current = { x: event.clientX, y: event.clientY, time: event.timeStamp, holding: false };
        timer.current = window.setTimeout(() => {
          if (!start.current) return;
          start.current.holding = true;
          suppress.current = true;
          peek(button);
        }, PREVIEW_DELAY);
      }}
      onPointerMove={event => {
        const pos = start.current;
        if (!pos || !event.isPrimary) return;
        if (pos.holding) {
          const tile = tileAt(event.currentTarget, event.clientX, event.clientY);
          if (tile) peek(tile);
        } else if (Math.hypot(event.clientX - pos.x, event.clientY - pos.y) > 10) {
          cancel();
          suppress.current = true;
        }
      }}
      onLostPointerCapture={() => {
        if (start.current?.holding) setPreview();
        cancel();
      }}
      onPointerUp={event => {
        if (!event.isPrimary) return;
        if (start.current && (start.current.holding || event.timeStamp - start.current.time >= PREVIEW_DELAY)) {
          suppress.current = true;
          const tile = tileAt(event.currentTarget, event.clientX, event.clientY);
          if (tile) setPreview({ value: tile.dataset.emoji!, holding: false }, tile);
          else setPreview();
        }
        cancel();
      }}
      onContextMenu={event => {
        event.preventDefault();
        if (!start.current) show(event.currentTarget);
      }}
      onKeyDown={e => { if (e.key === ' ') { e.preventDefault(); show(e.currentTarget); } }}
      onClick={event => { if (!event.detail || !suppress.current) onPick(); }}>
      {item ? <StickerArt item={item} /> : value}
    </button>
  );
}

export function StickerPreview({ preview, title, close, pick }: {
  preview: Preview;
  title: string;
  close: () => void;
  pick: (value: string) => void;
}) {
  const { favorites } = usePacks();
  const [value, setValue] = useState(preview.value);
  const item = customEmoji.get(value);
  const base = baseEmoji(value);
  const index = favorites.indexOf(value);
  const saved = index >= 0;
  const move = (delta: number) => {
    const next = [...favorites];
    next.splice(index, 1);
    next.splice(index + delta, 0, value);
    updatePacks({ favorites: next });
  };
  const art = item ? <StickerArt item={item} /> : <span className="sticker-preview__glyph">{value}</span>;
  if (preview.holding) return <div className={preview.below ? 'sticker-peek sticker-peek--below' : 'sticker-peek'}>{art}<strong>{title}</strong></div>;
  return (
    <div className="sticker-preview" role="group" aria-label="Просмотр эмодзи">
      <button type="button" className="pack-icon" autoFocus aria-label="Закрыть просмотр" onClick={close}><Close /></button>
      {art}
      <strong>{title}</strong>
      {!item && supportsTone(base) && <div role="group" aria-label="Оттенок кожи">
        {tones.map((tone, i) => {
          const variant = withTone(base, tone);
          return <button key={tone} type="button" className="pack-icon" aria-pressed={variant === value}
            aria-label={['По умолчанию', 'Светлый', 'Умеренно светлый', 'Средний', 'Умеренно тёмный', 'Тёмный'][i]}
            onClick={() => { setValue(variant); updatePacks({ tone }); }}>{variant}</button>;
        })}
      </div>}
      <div>
        {saved && favorites.length > 1 && <button className="pack-icon" type="button" disabled={!index}
          aria-label="Переместить влево" onClick={() => move(-1)}>←</button>}
        <button type="button" className="pack-link" aria-pressed={saved} onClick={() => {
          updatePacks({ favorites: saved ? favorites.filter(id => id !== value) : [value, ...favorites] });
        }}><Heart /> {saved ? 'В избранном' : 'В избранное'}</button>
        {saved && favorites.length > 1 && <button className="pack-icon" type="button" disabled={index === favorites.length - 1}
          aria-label="Переместить вправо" onClick={() => move(1)}>→</button>}
        <button type="button" className="pack-action" onClick={() => pick(value)}>Вставить</button>
      </div>
    </div>
  );
}
