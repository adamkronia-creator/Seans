import { ProseText } from '../../components/Prose/ProseText';
import { presenceLabel } from '../../data/contacts';
import { anchorToggle } from '../../utils/anchorToggle';
import { useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { Collapse } from '../../components/Collapse/Collapse';
import { ContactSheetsHost } from './ContactSheetsHost';
import { ChipMenu, type ChipMenuItem } from '../../components/FolderMenu/ChipMenu';
import { IconArchive, IconBellOff, IconBellOn, IconPinned, IconUnarchive } from '../../components/FolderMenu/FolderIcons';
import IconBackMk from '../../assets/icons/solar/arrow-left.svg?react';
import { Toast } from '../../components/Toast/Toast';
import { useToast } from '../../components/Toast/useToast';
import { linksIn, SHARED_FILES, SHARED_LINKS, SHARED_MEDIA } from '../../data/contactShared';
import { useStoryAuthors } from '../../data/stories';
import { setArchived, setBlockedMany, setMutedMany, setPinnedMany, setSubscribed, useChat, useMessages } from '../../data/chatStore';
import { countOf, useClientData } from '../../data/clientStore';
import { PERSON_PROFILES } from '../../data/contactProfiles';
import { roleOf } from '../../data/roles';
import { goBack, navigate } from '../../router';
import { heroAvatar } from '../../utils/initialsAvatar';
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
  IconTag,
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
import './ContactPage.css';

export type ContactSheet = 'edit' | 'role' | 'gift' | 'report' | 'delete' | 'clear' | 'block';

/**
 * Профиль собеседника (адрес /chat/<чат>/contact): фото во всю ширину, которое внизу растворяется в фоне (светлом или тёмном по цвету текста), имя, роль, кнопки «Чат», «Звук», «Роль», «Поделиться»,
 * данные контакта и итоги по материалам. В шапке «назад» и «⋯»: меню из четырёх групп (контакт; подписка, роль, подарок;
 * закрепить, архив, очистить; заблокировать, пожаловаться). Роль можно выбрать чипсом или написать свою.
 */
export function ContactPage({ chatId }: { chatId: string }) {
  const chat = useChat(chatId);
  const clientData = useClientData();
  const [toast, say] = useToast();
  const [menu, setMenu] = useState<{ rect: DOMRect; opener: HTMLElement } | null>(null);
  const [sheet, setSheet] = useState<ContactSheet | null>(null);
  const [readMore, setReadMore] = useState(false);
  const moreInfoId = useId();
  // Экран профиля: на нём лежит просмотр историй
  const [screen, setScreen] = useState<HTMLElement | null>(null);
  const groups = useMessages(chatId);
  const stories = useStoryAuthors().find((a) => a.id === chatId)?.stories ?? [];
  const links = useMemo(() => [...linksIn(groups), ...(SHARED_LINKS[chatId] ?? [])], [groups, chatId]);
  const back = () => goBack(`/chat/${chatId}`);
  useSwipeBack('.ct', menu === null && sheet === null, back);
  // Колокольчик в кнопке «Звук» звенит, когда звук включили, и сжимается, когда выключили
  const actionsRef = useRef<HTMLDivElement>(null);
  useChangePulse(actionsRef, chat?.muted, chat?.muted ? 'pop' : 'ring', '[data-tile="mute"] svg');

  const materials = useMemo(
    () => (chatId === 'maxim' ? [['Сеансы', countOf(clientData, 'session')], ['Тесты', countOf(clientData, 'test')], ['Задания', countOf(clientData, 'task')]] as const : null),
    [chatId, clientData],
  );

  if (!chat) return <section className="fp ct" />;
  const personal = PERSON_PROFILES[chatId]?.fields ?? [];

  const copy = (text: string, done: string) => {
    void copyText(text).then((ok) => say(ok ? done : 'Не удалось скопировать'));
  };
  const share = () => {
    const text = [chat.name, roleOf(chat), chat.phone, chat.username].filter(Boolean).join('\n');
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
    { key: 'c-role', label: 'Поменять роль', Icon: IconTag, run: () => setSheet('role') },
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
    <section ref={setScreen} className="fp ct ct--contact">
      {/* «Назад» и «⋯» справа, как в шапке открытого чата */}
      <header className="nav-row fp__header ct__bar">
        <button type="button" className="fp__back" aria-label="Назад" onClick={back}>
          <IconBackMk />
        </button>
        <span className="nav-caption">Контакт</span>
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
        <div className="ct__hero">
          <div className="ct__photo">
            {chat.avatar ? <img src={heroAvatar(chat.avatar)} alt="" /> : <span className="ct__photo-empty" />}
          </div>
          <div className="ct__id">
            <h1 className="ct__name">{chat.name}</h1>
            <p className="ct__status">
              {presenceLabel(chat)}
            </p>
          </div>
        </div>

        <div className="ct__body">
          <div ref={actionsRef} className="ct__actions" role="group" aria-label="Действия">
            <button type="button" className="ct__action" onClick={back}>
              <IconChatBubble />
              Чат
            </button>
            <button type="button" className="ct__action" onClick={() => navigate(`/chat/${chatId}/profile`)}>
              <IconUser />
              Профиль
            </button>
            <button type="button" className="ct__action" data-tile="mute" aria-pressed={!chat.muted} onClick={toggleMute}>
              {chat.muted ? <IconBellOff /> : <IconBellOn />}
              {chat.muted ? 'Без звука' : 'Звук'}
            </button>
            <button type="button" className="ct__action" onClick={() => setSheet('role')}>
              <IconTag />
              Роль
            </button>
          </div>

          <section className="fp__card ct__card" aria-label="Контакт">
            <ul className="ct__rows">
              {rows.map((row) => {
                const body = (
                  <>
                    <span className="ct__icon" aria-hidden="true">
                      {row.icon}
                    </span>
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
                      <button type="button" className="ct__row ct__row--tap" onClick={row.onClick}>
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

          {personal.length > 0 && (
            <div className="ts-desc-unit ct__personal">
              <section className="profile__card" aria-labelledby="contact-info">
                <header className="profile__card-head">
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
