import { useEffect, useLayoutEffect, useRef, useState } from 'react';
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
    setPreview({ value: tile.dataset.emoji!, holding: true }, tile);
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

// Верхний слой не обрезается контейнером клавиатуры или прокруткой чата.
// Пока палец на сетке, оставляем её доступной для elementFromPoint.
function usePreviewPosition(holding: boolean) {
  const peek = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const node = holding ? peek.current! : sheet.current!;
    const panel = node.closest<HTMLElement>('.emoji-panel')!;
    const composer = panel.closest('.composer-wrap')?.querySelector<HTMLElement>('.composer') ?? panel;
    const dialog = sheet.current;
    if (dialog) dialog.showModal();
    else node.showPopover?.();

    const viewport = window.visualViewport;
    let frame = 0;
    const place = () => {
      const field = composer.getBoundingClientRect();
      const bounds = panel.getBoundingClientRect();
      const top = viewport?.offsetTop ?? 0;
      // В альбомном режиме поле сообщения может уйти за край экрана.
      // Тогда показываем миниатюру над строкой поиска.
      const edge = holding && field.top - top < 96
        ? panel.querySelector('.emoji-panel__tabs')!.getBoundingClientRect().bottom
        : field.top;
      node.style.setProperty('--anchor-y', edge + 'px');
      node.style.setProperty('--anchor-x', (bounds.left + bounds.width / 2) + 'px');
      node.style.setProperty('--room-above', Math.max(0, edge - top) + 'px');
      node.style.setProperty('--panel-width', bounds.width + 'px');
      node.toggleAttribute('data-compact', edge - top < 260);
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(place);
    };
    const observer = new ResizeObserver(schedule);
    observer.observe(composer);
    observer.observe(panel);
    viewport?.addEventListener('resize', schedule);
    viewport?.addEventListener('scroll', schedule);
    window.addEventListener('resize', schedule);
    place();
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      viewport?.removeEventListener('resize', schedule);
      viewport?.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      dialog?.close();
      if (holding && node.isConnected) node.hidePopover?.();
    };
  }, [holding]);
  return { peek, sheet };
}

export function StickerPreview({ preview, title, close, pick }: {
  preview: Preview;
  title: string;
  close: () => void;
  pick: (value: string) => void;
}) {
  const { peek, sheet } = usePreviewPosition(preview.holding);
  const drag = useRef<number>();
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
  if (preview.holding) return (
    <div ref={peek} {...{ popover: 'manual' }} className="sticker-peek">{art}<strong>{title}</strong></div>
  );
  return (
    <dialog ref={sheet} className="sticker-preview" aria-label="Просмотр эмодзи"
      onCancel={e => { e.preventDefault(); close(); }}
      onClick={e => {
        if (e.target !== e.currentTarget) return;
        const rect = e.currentTarget.getBoundingClientRect();
        if (e.clientY < rect.top || e.clientY > rect.bottom || e.clientX < rect.left || e.clientX > rect.right) close();
      }}>
      <div className="sticker-preview__handle" aria-hidden
        onPointerDown={e => {
          if (!e.isPrimary || e.button !== 0) return;
          drag.current = e.clientY;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={e => {
          if (drag.current === undefined || !e.isPrimary) return;
          sheet.current!.style.translate = '0 ' + Math.max(0, e.clientY - drag.current) + 'px';
        }}
        onPointerUp={e => {
          if (drag.current !== undefined && e.clientY - drag.current > 40) close();
        }}
        onLostPointerCapture={() => {
          drag.current = undefined;
          sheet.current?.style.removeProperty('translate');
        }} />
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
        <button type="button" className="pack-action" onClick={() => {
          // Перед вставкой редактор должен снова получить фокус.
          sheet.current?.close();
          close();
          pick(value);
        }}>Вставить</button>
      </div>
    </dialog>
  );
}
