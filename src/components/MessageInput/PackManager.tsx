import { useState, type ReactNode } from 'react';
import { activateStyle, emojiPacks, styles, updatePacks, usePacks, type Style } from '../../data/emojiPacks';
import { stickerPacks } from '../../data/stickers';
import Up from '../../assets/icons/solar/alt-arrow-up.svg?react';
import Remove from '../../assets/icons/solar/trash-bin-minimalistic.svg?react';
import Back from '../../assets/icons/solar/arrow-left.svg?react';
import Check from '../../assets/icons/solar/check.svg?react';
import { StickerArt } from './StickerArt';

function PackRows<T extends string>({ options, installed, change, preview }: {
  options: Record<T, { title: string }>;
  installed: T[];
  change: (ids: T[]) => void;
  preview: (id: T) => ReactNode;
}) {
  const available = (Object.keys(options) as T[]).filter(id => !installed.includes(id));
  return [...installed, ...available].map((id, i) => {
    const { title } = options[id];
    const rest = installed.filter(key => key !== id);
    return (
      <div className="pack-row" key={id}>
        <div className="pack-row__info">
          <strong>{title}</strong>
          <div className="pack-row__preview" aria-hidden>{preview(id)}</div>
        </div>
        {i < installed.length ? <>
          {i > 0 && <button type="button" className="pack-icon" aria-label={'Выше · ' + title}
            onClick={() => change([...rest.slice(0, i - 1), id, ...rest.slice(i - 1)])}><Up /></button>}
          <button type="button" className="pack-icon" aria-label={'Удалить · ' + title}
            onClick={() => change(rest)}><Remove /></button>
        </> : (
          <button type="button" className="pack-action" aria-label={'Добавить · ' + title}
            onClick={() => change([...installed, id])}>Добавить</button>
        )}
      </div>
    );
  });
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
  return <>
    <h3 className="emoji-panel__title">Оформление на этом устройстве</h3>
    {(['system', 'twemoji', 'openmoji'] as const).map(id => {
      const title = id === 'system' ? 'Системные' : styles[id];
      const installed = id === 'system' || fonts.includes(id);
      const action = installed ? 'Выбрать' : 'Установить';
      return (
        <div className="pack-row" key={id}>
          <div className="pack-row__info">
            <strong>{title}</strong>
            <div className="pack-row__preview" aria-hidden>
              {id === 'system' ? '😊 🥰 🤗' : ['1f60a', '1f970', '1f917'].map(code =>
                <img alt="" key={code} src={'./packs/' + id + '/' + code + '.svg'} />)}
            </div>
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
  </>;
}

export function PackManager({ sticker, back }: { sticker: boolean; back: () => void }) {
  const prefs = usePacks();
  return <>
    <div className="pack-head">
      <button type="button" className="pack-icon" aria-label="Назад к панели" onClick={back}><Back /></button>
      <strong>{sticker ? 'Наборы стикеров' : 'Наборы эмодзи'}</strong>
      <button type="button" className="pack-link" onClick={back}>Готово</button>
    </div>
    <div className="pack-list">
      {sticker ? <>
        <label className="pack-motion">
          Анимация стикеров
          <input type="checkbox" role="switch" checked={prefs.animated}
            onChange={event => updatePacks({ animated: event.target.checked })} />
        </label>
        <PackRows options={stickerPacks} installed={prefs.sticker} change={ids => updatePacks({ sticker: ids })}
          preview={id => stickerPacks[id].items.slice(0, 4).map(item => <StickerArt key={item.id} item={item} thumb />)} />
        <p>Удерживайте стикер, чтобы рассмотреть его или добавить в избранное.</p>
      </> : <>
        <FontRows />
        <h3 className="emoji-panel__title">Тематические вкладки</h3>
        <PackRows options={emojiPacks} installed={prefs.emoji} change={ids => updatePacks({ emoji: ids })}
          preview={id => emojiPacks[id].emojis.slice(0, 5).join(' ')} />
      </>}
    </div>
  </>;
}
