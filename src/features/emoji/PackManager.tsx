import { Fragment, useLayoutEffect, useRef, useState } from 'react';
import { packOrder, updatePacks, usePacks } from '../../data/emojiPacks';
import { packCategories } from './emojiCategories';
import { customEmoji, emojiPacks, type EmojiPackId } from '../../data/customEmoji';
import { Switch } from '../../components/Switch/Switch';
import Back from '../../assets/icons/solar/arrow-left.svg?react';
import Close from '../../assets/icons/solar/close.svg?react';
import { EmojiRenderer } from './EmojiRenderer';
import '../../pages/FolderPage/FolderPage.css';
import './PackManager.css';

function count(id: EmojiPackId) {
  return emojiPacks[id].items.length + ' эмодзи';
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

function PackSheet({ id, installed, change, back }: {
  id: EmojiPackId;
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
    <dialog ref={dialog} className="pack-sheet" aria-label={emojiPacks[id].title} data-expanded={expanded || undefined}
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
          <h2>{emojiPacks[id].title}</h2>
          <p>{count(id)}</p>
        </header>
        <div className="pack-sheet__grid" tabIndex={0}>
          {packCategories[id].map(group => (
            <Fragment key={group.id}>
              <h3>{group.title}</h3>
              {group.emojis.map(value => {
                const item = customEmoji.get(value)!;
                return <EmojiRenderer key={item.id} item={item} label={item.title} />;
              })}
            </Fragment>
          ))}
        </div>
        <footer>
          <button type="button" onClick={() => { change(); back(); }}>
            {installed ? 'Скрыть на панели' : 'Показать на панели'}
          </button>
        </footer>
      </div>
    </dialog>
  );
}

interface ManagerProps {
  back: () => void;
  detail?: EmojiPackId;
  open: (detail: EmojiPackId) => void;
}

export function PackManager({ back, detail, open }: ManagerProps) {
  const dialog = useDialog();
  const { emoji, animate } = usePacks();
  const toggle = (id: EmojiPackId) => {
    updatePacks({ emoji: packOrder.filter(key => key === id ? !emoji.includes(key) : emoji.includes(key)) });
  };
  return (
    <dialog ref={dialog} className="pack-settings" data-pm aria-label="Наборы эмодзи"
      onCancel={event => { event.preventDefault(); back(); }}>
      <header className="pack-settings__header">
        <button type="button" className="pack-icon" aria-label="Назад к панели" onClick={back}><Back /></button>
        <h1>Эмодзи</h1>
      </header>
      <div className="pack-settings__scroll">
        <section className="fp__card" aria-label="Мои наборы">
          <h2 className="fp__heading fp__heading--pad">Мои наборы</h2>
          {packOrder.map(id => {
            const pack = emojiPacks[id];
            return (
              <div className="pack-row" key={id}>
                <button type="button" className="pack-row__info" aria-haspopup="dialog" onClick={() => open(id)}>
                  <span className="pack-row__cover" aria-hidden><EmojiRenderer item={pack.items[0]} still /></span>
                  <span className="pack-row__label"><strong>{pack.title}</strong><span>{count(id)}</span></span>
                </button>
                <Switch checked={emoji.includes(id)} label={'Показывать ' + pack.title} onChange={() => toggle(id)} />
              </div>
            );
          })}
        </section>
        <div className="fp__card pack-motion">
          <div className="pack-row">
            <span className="pack-row__info">Анимация эмодзи</span>
            <Switch checked={animate} label="Анимация эмодзи" onChange={value => updatePacks({ animate: value })} />
          </div>
        </div>
      </div>
      {detail && <PackSheet id={detail} installed={emoji.includes(detail)} change={() => toggle(detail)} back={back} />}
    </dialog>
  );
}
