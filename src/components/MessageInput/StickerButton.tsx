import { useEffect, useRef } from 'react';
import type { InlineSticker } from '../../data/stickers';
import { updatePacks, usePacks } from '../../data/emojiPacks';
import Heart from '../../assets/icons/solar/heart.svg?react';
import Close from '../../assets/icons/solar/close.svg?react';
import { StickerArt } from './StickerArt';

const PREVIEW_DELAY = 440;

export function StickerButton({ item, emojiLabel, tabIndex, onFocus, onPick, setPreview }: {
  item: InlineSticker;
  emojiLabel?: string;
  tabIndex?: number;
  onFocus?: () => void;
  onPick: () => void;
  setPreview: (item: InlineSticker, origin: HTMLButtonElement) => void;
}) {
  const button = useRef<HTMLButtonElement>(null);
  const hold = useRef<number>();
  const start = useRef<{ x: number; y: number; time: number }>();
  const suppress = useRef(false);
  const cancel = () => {
    window.clearTimeout(hold.current);
    start.current = undefined;
  };
  const show = (item: InlineSticker) => {
    cancel();
    suppress.current = true;
    if (button.current) setPreview(item, button.current);
  };
  useEffect(() => cancel, []);
  return (
    <button ref={button} type="button" tabIndex={tabIndex} onFocus={onFocus}
      className={emojiLabel ? 'emoji-panel__item' : undefined} aria-label={emojiLabel ?? 'Вставить стикер · ' + item.title}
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
      onClick={event => { if (!event.detail || !suppress.current) onPick(); }}>
      <StickerArt item={item} />
    </button>
  );
}

export function StickerPreview({ preview, close, pick }: {
  preview: InlineSticker;
  close: () => void;
  pick: () => void;
}) {
  const { favorites } = usePacks();
  const saved = favorites.includes(preview.id);
  return (
    <div className="sticker-preview" role="group" aria-label="Просмотр стикера">
      <button type="button" className="pack-icon" autoFocus aria-label="Закрыть просмотр" onClick={close}><Close /></button>
      <StickerArt item={preview} label={preview.title} />
      <div>
        <button type="button" className="pack-link" aria-pressed={saved} onClick={() => {
          updatePacks({ favorites: saved ? favorites.filter(id => id !== preview.id) : [preview.id, ...favorites] });
        }}><Heart /> {saved ? 'В избранном' : 'В избранное'}</button>
        <button type="button" className="pack-action" onClick={pick}>Вставить</button>
      </div>
    </div>
  );
}
