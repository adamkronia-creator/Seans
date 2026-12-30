import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { activateStyle, emojiPacks, styles, updatePacks, usePacks, type Style } from '../../data/emojiPacks';
import { stickerPacks } from '../../data/stickers';
import { plural } from '../../data/taskValues';
import Up from '../../assets/icons/solar/alt-arrow-up.svg?react';
import Remove from '../../assets/icons/solar/trash-bin-minimalistic.svg?react';
import Back from '../../assets/icons/solar/arrow-left.svg?react';
import Check from '../../assets/icons/solar/check.svg?react';
import { StickerArt } from './StickerArt';
import './PackManager.css';

function PackRows<T extends string>({ options, installed, change, content, kind }: {
  options: Record<T, { title: string }>;
  installed: T[];
  change: (ids: T[]) => void;
  content: (id: T) => ReactNode[];
  kind: 'эмодзи' | 'стикеров';
}) {
  const available = (Object.keys(options) as T[]).filter(id => !installed.includes(id));
  const [expanded, setExpanded] = useState<T>();
  const row = (id: T) => {
    const { title } = options[id];
    const index = installed.indexOf(id);
    const rest = installed.filter(key => key !== id);
    const items = content(id);
    const open = expanded === id;
    return (
      <div className="pack-row" key={id}>
        <button type="button" className="pack-row__info" aria-expanded={open} onClick={() => setExpanded(open ? undefined : id)}>
          <span className="pack-row__cover" aria-hidden>{items[0]}</span>
          <span className="pack-row__label">
            <strong>{title}</strong>
            <span>{items.length} {kind === 'эмодзи' ? kind : plural(items.length, ['стикер', 'стикера', 'стикеров'])}</span>
          </span>
        </button>
        {index >= 0 ? <>
          {index > 0 && <button type="button" className="pack-icon" aria-label={'Выше · ' + title}
            onClick={() => change([...rest.slice(0, index - 1), id, ...rest.slice(index - 1)])}><Up /></button>}
          <button type="button" className="pack-icon" aria-label={'Удалить · ' + title}
            onClick={() => { setExpanded(undefined); change(rest); }}><Remove /></button>
        </> : (
          <button type="button" className="pack-action" aria-label={'Добавить · ' + title}
            onClick={() => { setExpanded(undefined); change([...installed, id]); }}>Добавить</button>
        )}
        {open && <div className="pack-row__grid" data-stickers={kind === 'стикеров' || undefined}>{items}</div>}
      </div>
    );
  };
  return <>
    <section className="pack-card">
      <h2>Мои наборы {kind}</h2>
      {installed.length ? installed.map(row) : <p>Добавьте набор из списка ниже, чтобы открыть его в панели.</p>}
    </section>
    {!!available.length && <section className="pack-card">
      <h2>Доступные наборы {kind}</h2>
      {available.map(row)}
    </section>}
  </>;
}

function FontRows() {
  const { fonts, style } = usePacks();
  const [busy, setBusy] = useState<Style>();
  const [failed, setFailed] = useState(false);
  const select = async (id: Style | 'system') => {
    setFailed(false);
    if (id === 'system') return updatePacks({ style: id });
    setBusy(id);
    try { await activateStyle(id); } catch { setFailed(true); } finally { setBusy(undefined); }
  };
  return <section className="pack-card pack-card--fonts">
    <h2>Оформление на этом устройстве</h2>
    {(['system', 'twemoji', 'openmoji'] as const).map(id => {
      const title = id === 'system' ? 'Системные' : styles[id];
      const installed = id === 'system' || fonts.includes(id);
      const action = installed ? 'Выбрать' : 'Установить';
      return (
        <div className="pack-row" key={id}>
          <div className="pack-row__info">
            <span className="pack-row__cover" aria-hidden>
              {id === 'system' ? '😊' : <img alt="" src={'./packs/' + id + '/1f60a.svg'} />}
            </span>
            <span className="pack-row__label"><strong>{title}</strong></span>
          </div>
          {style === id
            ? <span className="pack-selected" role="status"><Check /> Выбрано</span>
            : <button type="button" className="pack-action" disabled={!!busy}
                aria-label={action + ' · ' + title} onClick={() => void select(id)}>{busy === id ? 'Загрузка…' : action}</button>}
          {id !== 'system' && installed && (
            <button type="button" className="pack-icon" aria-label={'Удалить · ' + title} disabled={!!busy}
              onClick={() => updatePacks({ fonts: fonts.filter(f => f !== id), style: style === id ? 'system' : style })}>
              <Remove />
            </button>
          )}
        </div>
      );
    })}
    {failed && <p role="alert">Не удалось загрузить шрифт. Повторите попытку.</p>}
  </section>;
}

/** Отдельный полноэкранный раздел поверх текущего поля. Нативный диалог
 * изолирует фокус и сохраняет положение панели и черновика под ним. */
export function PackManager({ sticker, back }: { sticker: boolean; back: () => void }) {
  const prefs = usePacks();
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const screen = dialog.current!;
    screen.showModal();
    return () => screen.close();
  }, []);
  return (
    <dialog ref={dialog} className="pack-settings" data-pm aria-label={sticker ? 'Наборы стикеров' : 'Наборы эмодзи'}
      onCancel={event => { event.preventDefault(); back(); }}>
      <header className="pack-settings__header">
        <button type="button" className="pack-icon" aria-label="Назад к панели" onClick={back}><Back /></button>
        <h1>{sticker ? 'Стикеры' : 'Эмодзи'}</h1>
      </header>
      <div className="pack-settings__scroll">
        {sticker ? <>
          <PackRows options={stickerPacks} installed={prefs.sticker} kind="стикеров" change={ids => updatePacks({ sticker: ids })}
            content={id => stickerPacks[id].items.map(item => <StickerArt key={item.id} item={item} label={item.title} />)} />
          <p>В чате удерживайте стикер, чтобы рассмотреть его или добавить в избранное.</p>
        </> : <>
          <PackRows options={emojiPacks} installed={prefs.emoji} kind="эмодзи" change={ids => updatePacks({ emoji: ids })}
            content={id => emojiPacks[id].emojis.map(emoji => <span key={emoji}>{emoji}</span>)} />
          <FontRows />
        </>}
      </div>
    </dialog>
  );
}
