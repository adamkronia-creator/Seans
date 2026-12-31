import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { updatePacks, usePacks } from '../../data/emojiPacks';
import { emojiPacks, isEmojiPack, type EmojiPackId } from '../../data/customEmoji';
import { EMOJI_GROUPS } from '../../data/emojiSet';
import { stickerPacks, type StickerPackId } from '../../data/stickers';
import { plural } from '../../data/taskValues';
import Up from '../../assets/icons/solar/alt-arrow-up.svg?react';
import Remove from '../../assets/icons/solar/trash-bin-minimalistic.svg?react';
import Back from '../../assets/icons/solar/arrow-left.svg?react';
import Close from '../../assets/icons/solar/close.svg?react';
import { StickerArt } from './StickerArt';
import './PackManager.css';

type PackId = StickerPackId | EmojiPackId | 'system';
const system = EMOJI_GROUPS.flatMap(group => group.emojis);
const packs = { ...stickerPacks, ...emojiPacks };
const title = (id: PackId) => id === 'system' ? 'Системные' : packs[id].title;

function isStickerPack(id: PackId): id is StickerPackId {
  return Object.prototype.hasOwnProperty.call(stickerPacks, id);
}

function toggle<T>(list: T[], id: T) {
  return list.includes(id) ? list.filter(item => item !== id) : [...list, id];
}

function useDialog() {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const screen = ref.current!;
    screen.showModal();
    return () => screen.close();
  }, []);
  return ref;
}

function PackSheet({ id, sticker, count, installed, change, back }: {
  id: PackId;
  sticker: boolean;
  count: string;
  installed: boolean;
  change: () => void;
  back: () => void;
}) {
  const dialog = useDialog();
  const [expanded, setExpanded] = useState(false);
  const drag = useRef<{ y: number; height: number }>();
  const moved = useRef(false);
  useLayoutEffect(() => {
    const node = dialog.current!;
    const preventFling = (event: TouchEvent) => {
      if (drag.current && event.cancelable && event.touches.length === 1) event.preventDefault();
    };
    node.addEventListener('touchmove', preventFling, { passive: false });
    return () => node.removeEventListener('touchmove', preventFling);
  }, [dialog]);
  const toggle = () => setExpanded(value => !value);
  return (
    <dialog ref={dialog} className="pack-sheet" aria-label={title(id)} data-expanded={expanded || undefined}
      onCancel={event => { event.preventDefault(); back(); }}
      onClick={event => { if (event.target === event.currentTarget && !moved.current) back(); }}
      onPointerDownCapture={() => { moved.current = false; }}>
      <div className="pack-sheet__panel"
        onWheel={e => { if (e.deltaY > 0) setExpanded(true); }}
        onPointerDown={e => {
          const target = e.target as Element;
          if (!e.isPrimary || e.button !== 0) return;
          drag.current = undefined;
          if (target.closest('footer, .pack-icon')) return;
          if (expanded && !target.closest('header')) return;
          drag.current = { y: e.clientY, height: e.currentTarget.offsetHeight };
        }}
        onPointerMove={e => {
          const start = drag.current;
          if (!start || !e.isPrimary) return;
          const dy = e.clientY - start.y;
          if (Math.abs(dy) < 6 && !moved.current) return;
          if (!moved.current) e.currentTarget.setPointerCapture(e.pointerId);
          moved.current = true;
          e.currentTarget.style.height = Math.max(0, start.height - dy) + 'px';
        }}
        onPointerCancel={e => {
          drag.current = undefined;
          e.currentTarget.style.removeProperty('height');
        }}
        onPointerUp={e => {
          const start = drag.current;
          if (!start || !e.isPrimary) return;
          drag.current = undefined;
          e.currentTarget.style.removeProperty('height');
          const dy = e.clientY - start.y;
          if (dy < -32) setExpanded(true);
          if (dy > 48) {
            if (expanded) setExpanded(false);
            else back();
          }
        }}>
        <header>
          <button type="button" className="pack-sheet__handle" aria-expanded={expanded}
            aria-label={expanded ? 'Свернуть набор' : 'Развернуть набор'} onClick={() => { if (!moved.current) toggle(); }} />
          <button type="button" className="pack-icon" aria-label="Закрыть набор" onClick={back}><Close /></button>
          <h2>{title(id)}</h2>
          <p>{count}</p>
        </header>
        <div className="pack-sheet__grid" data-stickers={sticker || undefined} tabIndex={0}>
          {id === 'system' ? system.map(value => <span key={value}>{value}</span>)
            : packs[id].items.map(item => <StickerArt key={item.id} item={item} label={item.title} />)}
        </div>
        <footer>
          {id === 'system' ? <button type="button" onClick={back}>Готово</button> :
            <button type="button" data-remove={installed || undefined} onClick={() => { change(); back(); }}>
              {installed ? 'Удалить' : 'Добавить'} {count}
            </button>}
        </footer>
      </div>
    </dialog>
  );
}

export interface PackDetail {
  id: PackId;
  sticker: boolean;
}

interface ManagerProps {
  back: () => void;
  detail?: PackDetail;
  open: (detail: PackDetail) => void;
}

export function PackManager({ withStickers, ...props }: ManagerProps & { withStickers?: boolean }) {
  const dialog = useDialog();
  return (
    <dialog ref={dialog} className="pack-settings" data-pm aria-label={withStickers ? 'Эмодзи и стикеры' : 'Наборы эмодзи'}
      onCancel={event => { event.preventDefault(); props.back(); }}>
      <header className="pack-settings__header">
        <button type="button" className="pack-icon" aria-label="Назад к панели" onClick={props.back}><Back /></button>
        <h1>{withStickers ? 'Эмодзи и стикеры' : 'Эмодзи'}</h1>
      </header>
      <div className="pack-settings__scroll">
        <PackRows {...props} sticker={false} />
        {withStickers && <PackRows {...props} sticker />}
      </div>
    </dialog>
  );
}

function PackRows({ sticker, back, detail: selected, open }: ManagerProps & { sticker: boolean }) {
  const detail = selected?.sticker === sticker ? selected.id : undefined;
  const prefs = usePacks();
  const mine: PackId[] = sticker ? prefs.sticker : ['system', ...prefs.emoji];
  const options = Object.keys(sticker ? stickerPacks : emojiPacks) as (StickerPackId | EmojiPackId)[];
  const available = options.filter(id => !mine.includes(id));
  const kind = sticker ? 'стикеров' : 'эмодзи';
  const count = (id: PackId) => {
    const n = id === 'system' ? system.length : packs[id].items.length;
    return n + ' ' + (sticker ? plural(n, ['стикер', 'стикера', 'стикеров']) : 'эмодзи');
  };
  const change = (id: PackId) => {
    if (id === 'system') return;
    if (sticker && isStickerPack(id)) {
      updatePacks({ sticker: toggle(prefs.sticker, id) });
    } else if (!sticker && isEmojiPack(id)) {
      updatePacks({ emoji: toggle(prefs.emoji, id) });
    }
  };
  const moveUp = (index: number) => {
    const ids = prefs.sticker.slice();
    [ids[index - 1], ids[index]] = [ids[index], ids[index - 1]];
    updatePacks({ sticker: ids });
  };
  const row = (id: PackId, index: number): ReactNode => (
    <div className="pack-row" key={id}>
      <button type="button" className="pack-row__info" aria-haspopup="dialog" onClick={() => open({ id, sticker })}>
        <span className="pack-row__cover" aria-hidden>{id === 'system' ? '😊' : <StickerArt item={packs[id].items[0]} />}</span>
        <span className="pack-row__label"><strong>{title(id)}</strong><span>{count(id)}</span></span>
      </button>
      {id !== 'system' && (mine.includes(id) ? <>
        {sticker && index > 0 && <button type="button" className="pack-icon" aria-label={'Выше · ' + title(id) + ' · стикеры'}
          onClick={() => moveUp(index)}><Up /></button>}
        <button type="button" className="pack-icon" aria-label={'Удалить · ' + title(id) + (sticker ? ' · стикеры' : '')}
          onClick={() => change(id)}><Remove /></button>
      </> : <button type="button" className="pack-action" aria-label={'Добавить · ' + title(id) + (sticker ? ' · стикеры' : '')}
        onClick={() => change(id)}>Добавить</button>)}
    </div>
  );
  return (
    <>
      <section className="pack-card">
        <h2>Мои наборы {kind}</h2>
        {mine.length ? mine.map(row) : <p>Добавьте набор из списка ниже, чтобы открыть его в панели.</p>}
      </section>
      {!!available.length && <section className="pack-card">
        <h2>Доступные наборы {kind}</h2>
        {available.map(row)}
      </section>}
      <p>{sticker ? 'В чате удерживайте стикер, чтобы рассмотреть его или добавить в избранное.'
        : 'Отправьте один эмодзи или стикер, чтобы он отобразился крупно.'}</p>
      {detail && <PackSheet id={detail} sticker={sticker} count={count(detail)} installed={mine.includes(detail)}
        change={() => change(detail)} back={back} />}
    </>
  );
}
