import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ThemePicker } from '../../components/BackgroundControls/ThemePicker';
import { ConfirmSheet } from '../../components/Frame/Frame';
import { OptionSwitch, OptionTitle } from '../../components/RowIcon/OptionRow';
import { LibraryCard, catalogClasses } from '../../components/LibraryCard/LibraryCard';
import { LIBRARY, TASK_LIBRARY } from '../../data/library';
import { materialAvatar } from '../../utils/materialArt';
import Back from '../../assets/icons/solar/arrow-left.svg?react';
import Next from '../../assets/icons/solar/alt-arrow-right.svg?react';
import Eye from '../../assets/icons/solar/eye.svg?react';
import Message from '../../assets/icons/solar/chat-round-dots.svg?react';
import Text from '../../assets/icons/solar/align-left.svg?react';
import Folder from '../../assets/icons/solar/folder-move.svg?react';
import { ChipMenu } from '../../components/FolderMenu/ChipMenu';
import More from '../../assets/icons/solar/menu-dots-vertical.svg?react';
import Restart from '../../assets/icons/solar/restart.svg?react';
import { ReadingSample, SampleWallpaper } from './ReadingSample';
import type { FolderScope } from '../../data/folders';
import { avatarSizes, type AvatarSize, type SectionSettings, defaults, maxSize, minSize, updateSectionSettings, useSectionSettings } from '../../data/sectionSettings';
import { navigate } from '../../router';
import { useLayer } from '../../utils/layer';
import { useSwipeBack } from '../../utils/swipeBack';
import { CatalogLayoutSwitch } from '../LibraryPage/CatalogLayoutSwitch';
import './SectionSettingsPage.css';

const names = { tests: 'Диагностика', tasks: 'Практика', chats: 'Чаты' };

const titles = { tests: 'Настройка диагностики', tasks: 'Настройка практики', chats: 'Настройка чатов' };

function SizePicker({ scope, size }: { scope: FolderScope; size: number }) {
  const change = (value: number) => updateSectionSettings(scope, { size: value });
  return (
    <section className="prefs-card prefs-reading" style={{ '--reading-size': size + 'px' } as CSSProperties}>
      <h2>{scope === 'chats' ? 'Размер текста сообщений' : 'Размер текста'} <output htmlFor="reading-size">{size} px</output></h2>
      <div className="prefs-slider" data-no-swipe-back style={{ '--progress': (size - minSize) * 100 / (maxSize - minSize) + '%' } as CSSProperties}>
        <button type="button" aria-label="Уменьшить текст" disabled={size === minSize} onClick={() => change(size - 1)}>А</button>
        <input id="reading-size" aria-label="Размер текста" aria-valuetext={size + ' пикс.'}
          type="range" min={minSize} max={maxSize} value={size} onChange={e => change(e.currentTarget.valueAsNumber)} />
        <button type="button" aria-label="Увеличить текст" disabled={size === maxSize} onClick={() => change(size + 1)}>А</button>
      </div>
      <ReadingSample scope={scope} />
    </section>
  );
}

type CatalogProps = { scope: 'tests' | 'tasks'; prefs: SectionSettings };

function CatalogSample({ scope, prefs }: CatalogProps) {
  const { layout, avatarSize, descriptions, tileColumns } = prefs;
  const items = scope === 'tests' ? LIBRARY : TASK_LIBRARY;
  const tiles = layout === 'tiles';
  const feed = layout === 'feed';
  return (
    <div className="prefs-catalog catalog-library" data-catalog={scope} data-material-feed={feed || undefined}>
      <SampleWallpaper scope={scope} />
      <ul ref={list => { if (list) list.inert = true; }}
        className={`library-page__list ${catalogClasses[layout]}${layout === 'list' ? ' prefs-list-sample' : ''}`}
        data-list-size={layout === 'list' ? avatarSize : undefined} data-columns={tiles ? tileColumns : undefined}>
        {items.slice(0, tiles ? tileColumns : 1).map(item => (
          <LibraryCard key={item.id} test={item} layout={layout} favorite={false} onFavoriteChange={() => {}}
            kind={scope === 'tests' ? 'test' : 'task'} descriptions={descriptions} />
        ))}
      </ul>
    </div>
  );
}

function CatalogOptions({ scope, prefs }: CatalogProps) {
  if (prefs.layout === 'feed') return null;
  const tiles = prefs.layout === 'tiles';
  const title = tiles ? 'Количество рядов' : 'Размер иконки';
  const example = scope === 'tests' ? LIBRARY[0] : TASK_LIBRARY[0];
  return (
    <section className="prefs-card">
      <h2>{title}</h2>
      <div className="prefs-options" role="group" aria-label={title}>
        {tiles ? ([2, 3] as const).map(tileColumns => (
          <button key={tileColumns} type="button" aria-label={`${tileColumns} плитки в ряду`} aria-pressed={prefs.tileColumns === tileColumns}
            onClick={() => updateSectionSettings(scope, { tileColumns })}>
            <span className="prefs-grid" style={{ gridTemplateColumns: `repeat(${tileColumns}, 1fr)` }} aria-hidden="true">
              {Array.from({ length: tileColumns ** 2 }, (_, i) => <i key={i} />)}
            </span>
          </button>
        )) : (Object.keys(avatarSizes) as AvatarSize[]).map(avatarSize => (
          <button className="prefs-avatar-tile" key={avatarSize} type="button" aria-pressed={prefs.avatarSize === avatarSize}
            onClick={() => updateSectionSettings(scope, { avatarSize })}>
            <img src={materialAvatar(example)} width={avatarSizes[avatarSize]} height={avatarSizes[avatarSize]} alt="" />
            <span>{avatarSizes[avatarSize]} px</span>
          </button>
        ))}
      </div>
    </section>
  );
}

export default function SectionSettingsPage({ scope, onBack }: { scope: FolderScope; onBack: () => void }) {
  const prefs = useSectionSettings(scope);
  const [menu, setMenu] = useState<{ rect: DOMRect; opener: HTMLButtonElement } | null>(null);
  const [reset, setReset] = useState(false);
  const { top } = useLayer();
  const back = useRef<HTMLButtonElement>(null);
  const chats = scope === 'chats';
  useSwipeBack('.prefs', !reset && !menu, onBack);
  useEffect(() => {
    if (top) back.current?.focus({ preventScroll: true });
  }, [top]);
  useEffect(() => {
    if (!top || reset || menu) return;
    const close = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) onBack();
    };
    document.addEventListener('keydown', close);
    return () => document.removeEventListener('keydown', close);
  }, [top, reset, menu, onBack]);

  function toggle(key: 'descriptions' | 'previews' | 'unreadFirst', label: string, icon: ReactNode, note?: string) {
    return (
      <OptionSwitch name={key} icon={icon} label={label} note={note} checked={prefs[key]}
        onChange={value => updateSectionSettings(scope, { [key]: value })} />
    );
  }

  return (
    <main className="prefs">
      <header className="prefs-header">
        <button type="button" aria-label="Назад" ref={back} onClick={onBack}><Back aria-hidden="true" /></button>
        <h1>{titles[scope]}</h1>
        <button type="button" aria-label="Меню настроек" aria-haspopup="menu" aria-expanded={!!menu}
          onClick={e => setMenu({ rect: e.currentTarget.getBoundingClientRect(), opener: e.currentTarget })}>
          <More aria-hidden="true" />
        </button>
      </header>
      <div className="prefs-body">
        <SizePicker scope={scope} size={prefs.size} />
        {chats ? (
          <section className="prefs-card">
            <h2>Список чатов</h2>
            {toggle('previews', 'Текст сообщений', <Eye />, 'Показывать последние сообщения и черновики в списке и архиве')}
            {toggle('unreadFirst', 'Сначала непрочитанные', <Message />, 'Закреплённые чаты останутся наверху')}
          </section>
        ) : (
          <>
            <section className="prefs-card prefs-format">
              <h2>Формат отображения {scope === 'tests' ? 'диагностики' : 'практики'}</h2>
              <CatalogLayoutSwitch layout={prefs.layout} onLayout={layout => updateSectionSettings(scope, { layout })} />
              <CatalogSample scope={scope} prefs={prefs} />
            </section>
            <CatalogOptions scope={scope} prefs={prefs} />
            {prefs.layout !== 'tiles' && (
              <section className="prefs-card">
                <h2>Дополнительно</h2>
                {toggle('descriptions', 'Показывать описания', <Text />)}
              </section>
            )}
          </>
        )}
        <section className="prefs-card prefs-theme">
          <h2>Тема приложения</h2>
          <ThemePicker />
        </section>
        <section className="prefs-card" aria-label="Организация раздела">
          <button type="button" className="option-row" data-option="folders" onClick={() => navigate('/folders')}>
            <OptionTitle name="folders" icon={<Folder />} label={scope === 'tasks' ? 'Сборники заданий' : scope === 'tests' ? 'Сборники тестов' : 'Сборники чатов'} />
            <Next aria-hidden="true" />
          </button>
        </section>
      </div>
      {menu && (
        <ChipMenu label="Меню настроек" className="chip-menu--chat" anchor={menu.rect} opener={menu.opener}
          onClose={() => setMenu(null)}
          items={[{ key: 'reset', label: 'Сбросить', Icon: Restart, run: () => setReset(true) }]} />
      )}
      {reset && <ConfirmSheet title="Сбросить настройки?" confirm="Сбросить"
        text={`Вернутся исходные настройки раздела «${names[scope]}». Тема приложения и ваши материалы сохранятся.`}
        onClose={() => setReset(false)} onConfirm={() => { updateSectionSettings(scope, defaults); setReset(false); }} />}
    </main>
  );
}
