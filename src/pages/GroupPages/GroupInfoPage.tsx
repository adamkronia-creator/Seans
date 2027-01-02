import { ProseText } from '../../components/Prose/ProseText';
import { useMemo, useRef, useState, type CSSProperties } from 'react';
import IconBackMk from '../../assets/icons/solar/arrow-left.svg?react';
import { IconBellOff, IconBellOn } from '../../components/FolderMenu/FolderIcons';
import { HeaderButton, Card, PersonRow, Row } from '../../components/GroupUi/GroupUi';
import { IconLeave, IconLinkRound, IconPenNew, IconUserCheck } from '../../components/GroupUi/GroupIcons';
import { CopyIcon } from '../../components/CopyIcon/CopyIcon';
import { LeaveSheet } from '../../components/GroupUi/GroupSheets';
import { targetOfLink, targetOfPublic, useLinkTools } from '../../components/GroupUi/LinkTools';
import { IconChatBubble } from '../ContactPage/ContactIcons';
import { Toast } from '../../components/Toast/Toast';
import { useToast } from '../../components/Toast/useToast';
import { Badge } from '../../components/Badge/Badge';
import { IconTestChevron } from '../../components/icons';
import { IconPlusLine } from '../../components/Profile/ProfileIcons';
import { FieldIcon } from '../../components/Profile/FieldIcons';
import { linksIn, SHARED_FILES, SHARED_LINKS, SHARED_MEDIA } from '../../data/contactShared';
import { useStoryAuthors } from '../../data/stories';
import { ContactTabs } from '../ContactPage/ContactTabs';
import { setMutedMany, useChat, useMessages } from '../../data/chatStore';
import { canChangeInfo, canInvite, can, countWord, leaveGroup, myMember, shortUrl, sortedMembers, subtitleOf, useGroup } from '../../data/groups';
import { goBack, goBackBy, navigate } from '../../router';
import { heroAvatar } from '../../utils/initialsAvatar';
import { useListMotion } from '../../utils/listMotion';
import { useChangePulse } from '../../utils/pulse';
import { useSwipeBack } from '../../utils/swipeBack';
import '../FolderPage/FolderPage.css';
import '../ContactPage/ContactPage.css';
import './GroupPages.css';
import '../ProfilePage/ProfilePage.css';
import '../../components/TestSettings/TestSettings.css';
import '../../components/TestSettings/TestSettings.pm.css';
import { gPath, rolePills, useMemberActions } from './shared';

/** Сколько участников видно на самой странице; остальных открывает «Показать всех» */
const PREVIEW = 5;

/**
 * Страница группы или канала (адрес /chat/<чат>/g): фото во всю ширину, как в профиле собеседника, название и число участников,
 * кнопки «Чат», «Звук» и «Ссылка», описание и адрес с QR-кодом, участники, заявки на вступление и выход. Справа в шапке карандаш:
 * «Управление» (профиль, тип, ссылки, администраторы, права, журнал) — у владельца и администраторов.
 */
export function GroupInfoPage({ chatId }: { chatId: string }) {
  const chat = useChat(chatId);
  const info = useGroup(chatId);
  const [toast, say] = useToast();
  const tools = useLinkTools(info, say);
  const people = useMemberActions(info, say);
  const [leaving, setLeaving] = useState(false);
  const [screen, setScreen] = useState<HTMLElement | null>(null);
  const groups = useMessages(chatId);
  const stories = useStoryAuthors().find((a) => a.id === chatId)?.stories ?? [];
  const sharedLinks = useMemo(() => [...linksIn(groups), ...(SHARED_LINKS[chatId] ?? [])], [groups, chatId]);
  const back = () => goBack(`/chat/${chatId}`);
  useSwipeBack('.ct', !leaving && !tools.open && !people.active, back);
  // Колокольчик в кнопке «Звук» звенит, когда звук включили, и сжимается, когда выключили
  const actionsRef = useRef<HTMLDivElement>(null);
  // Пользователей на странице пять: исключили или добавили — строки уходят, приходят и переезжают плавно
  const peopleRef = useRef<HTMLDivElement>(null);
  useListMotion(peopleRef, { leave: true });
  useChangePulse(actionsRef, chat?.muted, chat?.muted ? 'pop' : 'ring', '[data-tile="mute"] svg');
  if (!chat || !info) return <section className="fp ct" />;

  const channel = info.kind === 'channel';
  const me = myMember(info);
  const staff = me?.role === 'owner' || me?.role === 'admin';
  const manage = staff || canChangeInfo(info);
  const seeMembers = !channel || staff;
  const mayInvite = canInvite(info);
  const primary = info.links.find((l) => l.primary && !l.revoked);
  // Что показать как ссылку: публичный адрес, а у частной — основная ссылка-приглашение (тем, кому разрешено звать людей)
  const link = info.isPublic ? targetOfPublic(info) : mayInvite && primary ? targetOfLink(primary) : null;
  const members = sortedMembers(info);
  const shown = members.slice(0, PREVIEW);
  const word = channel ? 'подписчик' : 'пользователь';

  const tiles: Array<{ key: string; label: string; icon: JSX.Element; onClick: () => void; pressed?: boolean }> = [
    { key: 'chat', label: channel ? 'Канал' : 'Чат', icon: <IconChatBubble />, onClick: back },
    {
      key: 'mute',
      label: chat.muted ? 'Без звука' : 'Звук',
      icon: chat.muted ? <IconBellOff /> : <IconBellOn />,
      pressed: !chat.muted,
      onClick: () => {
        setMutedMany([chatId], !chat.muted);
        say(chat.muted ? 'Звук включён' : 'Звук отключён');
      },
    },
    ...(link ? [{ key: 'link', label: 'Ссылка', icon: <CopyIcon />, onClick: () => tools.copy(link.url) }] : []),
  ];
  const leave = () => {
    setLeaving(false);
    // Страницу и чат под ней нужно пройти разом; из списка группа исчезает, когда экран уже уехал
    goBackBy(2);
    window.setTimeout(() => leaveGroup(chatId), 450);
  };

  return (
    <section ref={setScreen} className="fp ct gu-info">
      <header className="nav-row fp__header ct__bar">
        <button type="button" className="fp__back" aria-label="Назад" onClick={back}>
          <IconBackMk />
        </button>
        <span className="nav-caption">{info.kind === 'channel' ? 'Канал' : 'Общий чат'}</span>
        {manage && (
          <HeaderButton label="Управление" onClick={() => navigate(gPath(chatId, 'edit'))}>
            <IconPenNew />
          </HeaderButton>
        )}
      </header>

      <div className="fp__scroll ct__scroll">
        <div className="ct__hero">
          <div className="ct__photo">
            <img src={heroAvatar(info.avatar)} alt="" />
          </div>
          <div className="ct__id">
            <h1 className="ct__name">{info.name}</h1>
            <p className="ct__status">{subtitleOf(info)}</p>
          </div>
        </div>

        <div className="ct__body">
          <div ref={actionsRef} className="ct__actions" role="group" aria-label="Действия" style={{ '--tiles': tiles.length } as CSSProperties}>
            {tiles.map((t) => (
              <button key={t.key} type="button" className="ct__action" data-tile={t.key} aria-pressed={t.pressed} onClick={t.onClick}>
                <span className="ct__action-icon" aria-hidden="true">{t.icon}</span>
                {t.label}
              </button>
            ))}
          </div>

          {(link || info.createdAt) && (
            <section className="fp__card ct__card" aria-label="О канале">
              <ul className="ct__rows">
                {link && (
                  <li>
                    <button type="button" className="ct__row ct__row--tap" onClick={() => tools.copy(link.url)}>
                      <span className="ct__icon" aria-hidden="true">
                        <IconLinkRound />
                      </span>
                      <span className="ct__text">
                        <span className="ct__label">Ссылка-приглашение</span>
                        <span className="ct__value">{shortUrl(link.url)}</span>
                      </span>
                      <span className="ct__row-icon">
                        <CopyIcon />
                      </span>
                    </button>
                  </li>
                )}
                <li>
                  <div className="ct__row">
                    <span className="ct__icon" aria-hidden="true">
                      {FieldIcon.cake}
                    </span>
                    <span className="ct__text">
                      <span className="ct__label">Дата создания</span>
                      <span className="ct__value">{new Date(info.createdAt).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' })}</span>
                    </span>
                  </div>
                </li>
              </ul>
            </section>
          )}

          {info.description && (
            <div className="ts-desc-unit ct__personal">
              <section className="profile__card" aria-labelledby="group-about">
                <header className="profile__card-head">
                  <h2 id="group-about" className="profile__card-title">
                    Описание
                  </h2>
                </header>
                <ul className="profile__fields">
                  <li>
                    <div className="profile__field person__field">
                      <span className="profile__field-value"><ProseText text={info.description} /></span>
                    </div>
                  </li>
                </ul>
              </section>
            </div>
          )}

          {can(info, 'inviteUsers') && info.requests.length > 0 && (
            <ul className="ts-card nc-create">
              <li
                className="ts-row ts-row--link"
                role="button"
                tabIndex={0}
                onClick={() => navigate(gPath(chatId, 'requests'))}
                onKeyDown={(e) => e.key === 'Enter' && navigate(gPath(chatId, 'requests'))}
              >
                <IconUserCheck className="ts-row__icon" />
                <span className="ts-row__link">Заявки</span>
                <Badge count={info.requests.length} />
                <IconTestChevron className="ts-row__chevron" />
              </li>
            </ul>
          )}

          {seeMembers && (
            <div className="ts-desc-unit">
              <section className="fp__card" aria-label={channel ? 'Подписчики' : 'Пользователи'}>
                <h2 className="fp__heading fp__heading--pad">{`${channel ? 'Подписчики' : 'Пользователи'}: ${info.members.length}`}</h2>
                <div ref={peopleRef} className="gu-rows gu-rows--inset">
                  {mayInvite && (
                    <button type="button" className="fp__add" onClick={() => navigate(gPath(chatId, 'add'))}>
                      <span className="fp__add-icon" aria-hidden="true">
                        <IconPlusLine />
                      </span>
                      {channel ? 'Добавить подписчиков' : 'Добавить пользователей'}
                    </button>
                  )}
                  {shown.map((m) => (
                    <PersonRow key={m.id} id={m.id} pills={rolePills(m)} onClick={m.id === me?.id ? undefined : () => people.open(m.id)} />
                  ))}
                </div>
              </section>
              {members.length > shown.length && (
                <button type="button" className="ts-desc__toggle gu-more" onClick={() => navigate(gPath(chatId, 'members'))}>
                  Показать полностью
                  <Badge count={members.length} />
                  <IconTestChevron className="gu-more__chevron" />
                </button>
              )}
            </div>
          )}
          {!seeMembers && me && <p className="gu-hint gu-hint--alone">В канале {info.members.length} {countWord(info.kind, info.members.length)}. Список {word}ов видят только администраторы.</p>}

          <ContactTabs author={{ id: chatId, name: info.name, avatar: info.avatar }} root={screen} stories={stories} media={SHARED_MEDIA[chatId] ?? []} files={SHARED_FILES[chatId] ?? []} links={sharedLinks} onCopy={(text) => tools.copy(text)} whose={channel ? 'канала' : 'общего чата'} />

          {me && me.role !== 'owner' && (
            <Card>
              <Row tone="danger" icon={<IconLeave />} title={channel ? 'Отписаться от канала' : 'Покинуть общий чат'} onClick={() => setLeaving(true)} />
            </Card>
          )}
        </div>
      </div>

      {leaving && <LeaveSheet group={info} onClose={() => setLeaving(false)} onConfirm={leave} />}
      {tools.node}
      {people.node}
      {toast && <Toast text={toast} />}
    </section>
  );
}
