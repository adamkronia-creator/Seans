import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ThemePicker } from '../../components/BackgroundControls/ThemePicker';
import { ConfirmSheet } from '../../components/Frame/Frame';
import { OptionSwitch, OptionTitle } from '../../components/RowIcon/OptionRow';
import { MaterialRowContent } from '../../components/LibraryCard/LibraryCard';
import { LIBRARY, TASK_LIBRARY } from '../../data/library';
import Avatar from '../../assets/icons/solar/user-rounded.svg?react';
import Back from '../../assets/icons/solar/arrow-left.svg?react';
import Next from '../../assets/icons/solar/alt-arrow-right.svg?react';
import Eye from '../../assets/icons/solar/eye.svg?react';
import Message from '../../assets/icons/solar/chat-round-dots.svg?react';
import Text from '../../assets/icons/solar/align-left.svg?react';
import Folder from '../../assets/icons/solar/folder-move.svg?react';
import { ChipMenu } from '../../components/FolderMenu/ChipMenu';
import More from '../../assets/icons/solar/menu-dots-vertical.svg?react';
import Restart from '../../assets/icons/solar/restart.svg?react';
import { ReadingSample } from './ReadingSample';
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

function CatalogOptions({ scope, prefs }: { scope: 'tests' | 'tasks'; prefs: SectionSettings }) {
  if (prefs.layout === 'feed') return null;
  if (prefs.layout === 'tiles') return (
    <div className="option-row prefs-columns">
      <OptionTitle name="tileColumns" label="Плиток в ряду" icon={
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
          {[2, 13].map(x => [2, 13].map(y => <rect key={x + '-' + y} x={x} y={y} width="9" height="9" rx="2.5" />))}
        </svg>
      } />
      <div className="prefs-choices" role="group" aria-label="Плиток в ряду">
        {([2, 3] as const).map(tileColumns => (
          <button key={tileColumns} type="button" aria-pressed={prefs.tileColumns === tileColumns}
            onClick={() => updateSectionSettings(scope, { tileColumns })}>{tileColumns}</button>
        ))}
      </div>
    </div>
  );

  const example = scope === 'tests' ? LIBRARY[0] : TASK_LIBRARY[0];
  return (
    <div className="prefs-avatar">
      <div className="option-row">
        <OptionTitle name="avatarSize" label="Размер аватарок" icon={<Avatar />} />
      </div>
      <div className="prefs-choices" role="group" aria-label="Размер аватарок">
        {(Object.keys(avatarSizes) as AvatarSize[]).map(avatarSize => (
          <button key={avatarSize} type="button" aria-pressed={prefs.avatarSize === avatarSize}
            onClick={() => updateSectionSettings(scope, { avatarSize })}>{avatarSizes[avatarSize]} px</button>
        ))}
      </div>
      <div className="prefs-list-sample" data-catalog={scope} aria-label="Пример строки" role="group">
        <ul className="library-page__list catalog-list chat-list" data-list-size={prefs.avatarSize}>
          <li className={`lib-card chat-item${prefs.descriptions ? '' : ' chat-item--private'}`}>
            <MaterialRowContent test={example} preview={prefs.descriptions && (example.catalogDescription ?? example.description)} />
          </li>
        </ul>
      </div>
    </div>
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
          <section className="prefs-card">
            <h2>{scope === 'tests' ? 'Вид тестов' : 'Вид заданий'}</h2>
            <CatalogLayoutSwitch layout={prefs.layout} tileColumns={prefs.tileColumns} onLayout={layout => updateSectionSettings(scope, { layout })} />
            <CatalogOptions scope={scope} prefs={prefs} />
            {prefs.layout !== 'tiles' && toggle('descriptions', 'Показывать описания', <Text />)}
          </section>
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
