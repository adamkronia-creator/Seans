import { ProseText } from '../../components/Prose/ProseText';
import { presenceLabel } from '../../data/contacts';
import { anchorToggle } from '../../utils/anchorToggle';
import { useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Collapse } from '../../components/Collapse/Collapse';
import { ContactSheetsHost } from './ContactSheetsHost';
import { ChipMenu, type ChipMenuItem } from '../../components/FolderMenu/ChipMenu';
import { IconArchive, IconBellOff, IconBellOn, IconPinned, IconUnarchive } from '../../components/FolderMenu/FolderIcons';
import IconDown from '../../assets/icons/solar/alt-arrow-down.svg?react';
import IconBackMk from '../../assets/icons/solar/arrow-left.svg?react';
import { Toast } from '../../components/Toast/Toast';
import { useToast } from '../../components/Toast/useToast';
import { linksIn, SHARED_FILES, SHARED_LINKS, SHARED_MEDIA } from '../../data/contactShared';
import { useStoryAuthors } from '../../data/stories';
import { setArchived, setBlockedMany, setMutedMany, setPinnedMany, setSubscribed, useChat, useMessages } from '../../data/chatStore';
import { countOf, useClientData } from '../../data/clientStore';
import { PERSON_PROFILES } from '../../data/contactProfiles';
import { LoadingImage } from '../../components/Skeleton/LoadingImage';
import { useContactPortrait } from './useContactPortrait';
import { TestWallpaper } from '../../components/TestSettings/TestWallpaper';
import { isWhiteBackground } from '../../utils/appearance';
import { goBack, navigate, useRoute } from '../../router';
import { heroAvatar, initialsAvatar } from '../../utils/initialsAvatar';
import { copyText } from '../../utils/clipboard';
import { useChangePulse } from '../../utils/pulse';
import { useSwipeBack } from '../../utils/swipeBack';
import {
  IconBlock,
  IconChatBubble,
  IconDotsV,
  IconEraser,
  IconFlag,
  IconGift,
  IconPencilLine,
  IconShare,
  IconTrashLine,
  IconUser,
  IconUserCheck,
  IconUserPlus,
} from './ContactIcons';
import { FieldIcon } from '../../components/Profile/FieldIcons';
import { ContactTabs } from './ContactTabs';
import { CopyIcon } from '../../components/CopyIcon/CopyIcon';
import '../FolderPage/FolderPage.css';
import '../ProfilePage/ProfilePage.css';
import '../../components/TestSettings/TestSettings.css';
import '../../components/TestSettings/TestSettings.pm.css';
import '../../components/TestSettings/TestDocument.css';
import './ContactPage.css';

export type ContactSheet = 'edit' | 'gift' | 'report' | 'delete' | 'clear' | 'block';

/** Сохраняем исходные контуры Solar. Цвета линии и свечения задаёт само поле. */
function ContactIcon({ field, children }: { field: string; children: ReactNode }) {
  const gradient = useId();
  return (
    <span className="ct__icon" data-field={field} aria-hidden="true" style={{ '--field-stroke': `url(#${gradient})` } as CSSProperties}>
      <svg width="0" height="0">
        <defs>
          <linearGradient id={gradient} gradientUnits="userSpaceOnUse" x1="2" y1="2" x2="22" y2="22">
            <stop stopColor="var(--icon-from)" />
            <stop offset="1" stopColor="var(--icon-to)" />
          </linearGradient>
        </defs>
      </svg>
      {children}
    </span>
  );
}

/** Карточка собеседника в личном чате или по нажатию на автора сообщения в группе. */
export function ContactPage({ chatId }: { chatId: string }) {
  const chat = useChat(chatId);
  const white = isWhiteBackground();
  const { prev } = useRoute();
  const clientData = useClientData();
  const [toast, say] = useToast();
  const [menu, setMenu] = useState<{ rect: DOMRect; opener: HTMLElement } | null>(null);
  const [sheet, setSheet] = useState<ContactSheet | null>(null);
  const [readMore, setReadMore] = useState(false);
  const moreInfoId = useId();
  // Экран профиля: на нём лежит просмотр историй
  const [screen, setScreen] = useState<HTMLElement | null>(null);
  useContactPortrait(white ? screen : null);
  const groups = useMessages(chatId);
  const stories = useStoryAuthors().find((a) => a.id === chatId)?.stories ?? [];
  const links = useMemo(() => [...linksIn(groups), ...(SHARED_LINKS[chatId] ?? [])], [groups, chatId]);
  const chatPath = `/chat/${chatId}`;
  const back = () => goBack(chatPath);
  const openChat = () => prev && prev !== chatPath ? navigate(chatPath) : back();
  const openProfile = () => navigate(`${chatPath}/profile`);
  useSwipeBack('.ct', menu === null && sheet === null, back);
  // Колокольчик в кнопке «Звук» звенит, когда звук включили, и сжимается, когда выключили
  const actionsRef = useRef<HTMLDivElement>(null);
  useChangePulse(actionsRef, chat?.muted, chat?.muted ? 'pop' : 'ring', '[data-tile="mute"] svg');

  const materials = useMemo(
    () => (chatId === 'maxim' ? [['Сеансы', countOf(clientData, 'session')], ['Тесты', countOf(clientData, 'test')], ['Задания', countOf(clientData, 'task')]] as const : null),
    [chatId, clientData],
  );

  if (!chat) return <section className="fp ct" />;
  const status = presenceLabel(chat);
  const personal = PERSON_PROFILES[chatId]?.fields ?? [];

  const copy = (text: string, done: string) => {
    void copyText(text).then((ok) => say(ok ? done : 'Не удалось скопировать'));
  };
  const share = () => {
    const text = [chat.name, chat.phone, chat.username].filter(Boolean).join('\n');
    if (navigator.share) void navigator.share({ title: chat.name, text }).catch(() => undefined);
    else copy(text, 'Контакт скопирован');
  };
  const toggleMute = () => {
    setMutedMany([chat.id], !chat.muted);
    say(chat.muted ? 'Уведомления включены' : 'Уведомления выключены');
  };

  const items: ChipMenuItem[] = [
    { key: 'c-edit', label: 'Изменить контакт', Icon: IconPencilLine, run: () => setSheet('edit') },
    { key: 'c-share', label: 'Поделиться контактом', Icon: IconShare, run: share },
    { key: 'c-delete', label: 'Удалить контакт', Icon: IconTrashLine, danger: true, run: () => setSheet('delete') },
    {
      key: 'c-sub',
      label: chat.subscribed ? 'Отписаться' : 'Подписаться',
      Icon: chat.subscribed ? IconUserCheck : IconUserPlus,
      gap: true,
      run: () => {
        setSubscribed(chat.id, !chat.subscribed);
        say(chat.subscribed ? 'Вы отписались от событий контакта' : 'Вы подписаны на события контакта');
      },
    },
    { key: 'c-gift', label: 'Отправить подарок', Icon: IconGift, run: () => setSheet('gift') },
    {
      key: 'c-pin',
      label: chat.pinned ? 'Открепить' : 'Закрепить',
      Icon: IconPinned,
      gap: true,
      run: () => {
        setPinnedMany([chat.id], !chat.pinned);
        say(chat.pinned ? 'Чат откреплён' : 'Чат закреплён');
      },
    },
    {
      key: 'c-archive',
      label: chat.archived ? 'Вернуть из архива' : 'Архивировать',
      Icon: chat.archived ? IconUnarchive : IconArchive,
      run: () => {
        setArchived(chat.id, !chat.archived);
        say(chat.archived ? 'Чат возвращён из архива' : 'Чат в архиве');
      },
    },
    { key: 'c-clear', label: 'Очистить историю', Icon: IconEraser, run: () => setSheet('clear') },
    {
      key: 'c-block',
      label: chat.blocked ? 'Разблокировать' : 'Заблокировать',
      Icon: IconBlock,
      gap: true,
      danger: true,
      run: () => {
        if (chat.blocked) {
          setBlockedMany([chat.id], false);
          say('Собеседник разблокирован');
        } else setSheet('block');
      },
    },
    { key: 'c-report', label: 'Пожаловаться', Icon: IconFlag, danger: true, run: () => setSheet('report') },
  ];

  const rows: { key: string; value: string; label: string; onClick?: () => void; icon: ReactNode; action?: JSX.Element }[] = [
    chat.phone ? { key: 'phone', value: chat.phone, label: 'Телефон', icon: FieldIcon.phone, onClick: () => copy(chat.phone!, 'Номер скопирован'), action: <CopyIcon /> } : null,
    chat.username ? { key: 'user', value: chat.username, label: 'Никнейм', icon: FieldIcon.at, onClick: () => copy(chat.username!, 'Никнейм скопирован'), action: <CopyIcon /> } : null,
    chat.birthday ? { key: 'birth', value: chat.birthday, label: 'День рождения', icon: FieldIcon.cake } : null,
  ].filter((r): r is NonNullable<typeof r> => r !== null);

  return (
    <section ref={setScreen} className={`fp ct ct--contact${white ? ' test-document' : ''}`}>
      {white && <TestWallpaper />}
      <header className={white ? 'ct__controls' : 'fp__header ct__bar'}>
        <button type="button" className="fp__back" aria-label="Назад" onClick={back}>
          <IconBackMk />
        </button>
        {white && (
          <div className="ct__compact" aria-hidden="true">
            <strong>{chat.name}</strong>
            <span>{status}</span>
          </div>
        )}
        <button
          type="button"
          className="fp__back"
          aria-label="Меню контакта"
          aria-haspopup="menu"
          aria-expanded={menu !== null}
          onClick={(e) => setMenu({ rect: e.currentTarget.getBoundingClientRect(), opener: e.currentTarget })}
        >
          <IconDotsV className="nav-dots" />
        </button>
      </header>

      <div className="fp__scroll ct__scroll">
        <div className="ct__summary">
          <div className="ct__hero">
            {white ? (
              <div className="ct__portrait">
                <button type="button" className="ct__avatar" aria-label={`Открыть профиль: ${chat.name}`} onClick={openProfile}>
                  <LoadingImage src={chat.avatar || initialsAvatar(chat.name, chat.id)} alt="" />
                </button>
              </div>
            ) : (
              <div className="ct__photo">
                {chat.avatar ? <img src={heroAvatar(chat.avatar)} alt="" /> : <span className="ct__photo-empty" />}
              </div>
            )}
            <div className="ct__id">
              <h1 className="ct__name">{chat.name}</h1>
              <p className="ct__status">{status}</p>
            </div>
          </div>
          <div ref={actionsRef} className="ct__actions" role="group" aria-label="Действия">
            <button type="button" className="ct__action" data-tile="chat" onClick={openChat}>
              <span className="ct__action-icon" aria-hidden="true"><IconChatBubble /></span>
              Чат
            </button>
            <button type="button" className="ct__action" data-tile="profile" onClick={openProfile}>
              <span className="ct__action-icon" aria-hidden="true"><IconUser /></span>
              Профиль
            </button>
            <button type="button" className="ct__action" data-tile="mute" aria-label="Звук" aria-pressed={!chat.muted} onClick={toggleMute}>
              <span className="ct__action-icon" aria-hidden="true">{chat.muted ? <IconBellOff /> : <IconBellOn />}</span>
              {chat.muted ? 'Без звука' : 'Звук'}
            </button>
          </div>
        </div>

        <div className="ct__body">
          {rows.length > 0 && (
            <section className="fp__card ct__card" aria-label="Контакт">
              <ul className="ct__rows">
                {rows.map((row) => {
                  const body = (
                    <>
                      <ContactIcon field={row.key}>{row.icon}</ContactIcon>
                      <span className="ct__text">
                        <span className="ct__label">{row.label}</span>
                        <span className="ct__value">{row.value}</span>
                      </span>
                      {row.action && <span className="ct__row-icon">{row.action}</span>}
                    </>
                  );
                  return (
                    <li key={row.key}>
                      {row.onClick ? (
                        <button type="button" className="ct__row ct__row--tap" aria-label={`Скопировать: ${row.label}, ${row.value}`} onClick={row.onClick}>
                          {body}
                        </button>
                      ) : (
                        <div className="ct__row">{body}</div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {personal.length > 0 && (
            <div className="ts-desc-unit ct__personal">
              <section className="profile__card" aria-labelledby="contact-info">
                <header className={white ? 'visually-hidden' : 'profile__card-head'}>
                  <h2 id="contact-info" className="profile__card-title">Личная информация</h2>
                </header>
                <ul className="profile__fields">
                  <li>
                    <div className="profile__field person__field">
                      <span className="profile__field-label">{personal[0].label}</span>
                      <span className="profile__field-value"><ProseText text={personal[0].value} /></span>
                    </div>
                  </li>
                  {personal.length > 1 && (
                    <li aria-hidden={!readMore}>
                      <Collapse open={readMore}>
                        <ul id={moreInfoId} className="profile__fields">
                          {personal.slice(1).map((field) => (
                            <li key={field.label}>
                              <div className="profile__field person__field">
                                <span className="profile__field-label">{field.label}</span>
                                <span className="profile__field-value"><ProseText text={field.value} /></span>
                              </div>
                            </li>
                          ))}
                        </ul>
                      </Collapse>
                    </li>
                  )}
                </ul>
              </section>
              {personal.length > 1 && (
                <button
                  type="button"
                  className={`ts-desc__toggle${readMore ? ' ts-desc__toggle--open' : ''}`}
                  aria-controls={moreInfoId}
                  aria-expanded={readMore}
                  onClick={(event) => {
                    const details = document.getElementById(moreInfoId);
                    anchorToggle(
                      event.currentTarget,
                      details?.closest<HTMLElement>('.collapse') ?? null,
                      () => setReadMore(!readMore),
                      { keepVisible: true, reveal: !readMore ? details ?? undefined : undefined },
                    );
                  }}
                >
                  {readMore ? 'Скрыть' : 'Читать далее'}
                  {white && <IconDown aria-hidden="true" />}
                </button>
              )}
            </div>
          )}

          {materials && (
            <section className="fp__card ct__card" aria-label="Материалы">
              <ul className="ct__stats">
                {materials.map(([label, n]) => (
                  <li key={label} className="ct__stat">
                    <strong>{n}</strong>
                    <span>{label}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <ContactTabs compactTabs author={{ id: chat.id, name: chat.name, avatar: chat.avatar }} root={screen} stories={stories} media={SHARED_MEDIA[chatId] ?? []} files={SHARED_FILES[chatId] ?? []} links={links} onCopy={copy} />
        </div>
      </div>

      {menu && <ChipMenu anchor={menu.rect} opener={menu.opener} items={items} label="Меню контакта" width={272} onClose={() => setMenu(null)} />}
      <ContactSheetsHost chat={chat} sheet={sheet} onClose={() => setSheet(null)} say={say} />
      {toast && <Toast text={toast} />}
    </section>
  );
}
