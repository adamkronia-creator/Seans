import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ThemePicker } from '../../components/BackgroundControls/ThemePicker';
import { ConfirmSheet } from '../../components/Frame/Frame';
import { Switch } from '../../components/Switch/Switch';
import Back from '../../assets/icons/solar/arrow-left.svg?react';
import Next from '../../assets/icons/solar/alt-arrow-right.svg?react';
import Sort from '../../assets/icons/solar/sort-vertical.svg?react';
import Eye from '../../assets/icons/solar/eye.svg?react';
import Message from '../../assets/icons/solar/chat-round-dots.svg?react';
import Text from '../../assets/icons/solar/align-left.svg?react';
import Folder from '../../assets/icons/solar/folder-move.svg?react';
import Panels from '../../assets/icons/solar/widget.svg?react';
import { ChipMenu } from '../../components/FolderMenu/ChipMenu';
import More from '../../assets/icons/solar/menu-dots-vertical.svg?react';
import Restart from '../../assets/icons/solar/restart.svg?react';
import { ReadingSample } from './ReadingSample';
import type { FolderScope } from '../../data/folders';
import { defaults, maxSize, minSize, sortLabels, updateSectionSettings, useSectionSettings } from '../../data/sectionSettings';
import type { SortId } from '../../data/libraryQuery';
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

function RowTitle({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <>
      <span className="prefs-icon" aria-hidden="true">{icon}</span>
      <span className="prefs-title">{children}</span>
    </>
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
      <label className="prefs-row" data-option={key}>
        <RowTitle icon={icon}>{label}{note && <small>{note}</small>}</RowTitle>
        <Switch label={label} checked={prefs[key]} onChange={value => updateSectionSettings(scope, { [key]: value })} />
      </label>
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
            <CatalogLayoutSwitch layout={prefs.layout} onLayout={layout => updateSectionSettings(scope, { layout })} />
            <label className="prefs-row" data-option="sort">
              <RowTitle icon={<Sort />}>Сортировка</RowTitle>
              <span className="prefs-value">{sortLabels[prefs.sort]}<Next aria-hidden="true" /></span>
              <select aria-label="Сортировка" value={prefs.sort}
                onChange={e => updateSectionSettings(scope, { sort: e.target.value as SortId })}>
                {Object.entries(sortLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </select>
            </label>
            {prefs.layout !== 'tiles' && toggle('descriptions', 'Показывать описания', <Text />)}
          </section>
        )}
        <section className="prefs-card prefs-theme">
          <h2>Тема приложения</h2>
          <ThemePicker />
        </section>
        <section className="prefs-card" aria-label="Организация раздела">
          <button type="button" className="prefs-row" data-option="folders" onClick={() => navigate('/folders')}>
            <RowTitle icon={<Folder />}>{scope === 'tasks' ? 'Сборники заданий' : scope === 'tests' ? 'Папки тестов' : 'Папки чатов'}</RowTitle>
            <Next aria-hidden="true" />
          </button>
          <button type="button" className="prefs-row" data-option="headers" onClick={() => navigate(`/headers/${scope}`)}>
            <RowTitle icon={<Panels />}>Варианты шапки</RowTitle>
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
