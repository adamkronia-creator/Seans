import { useRef, useState } from 'react';
import { ActionSheet, Card, CheckMark, Empty, Field, Hint, PersonAvatar, PersonRow, PhotoField, Pill, RadioDot, Row, SubPage, SwitchRow } from '../../components/GroupUi/GroupUi';
import {
  IconCheckMark,
  IconCloseLine,
  IconCrosspost,
  IconDotsV,
  IconShareLine,
  IconGlobal,
  IconHistory,
  IconKey,
  IconLinkRound,
  IconPenNew,
  IconLock,
  IconShieldUser,
  IconSmile,
  IconTrashLine,
  IconUserBlock,
  IconUserCheck,
  IconUsersGroup,
} from '../../components/GroupUi/GroupIcons';
import IconComment from '../../assets/icons/solar/chat-round-dots.svg?react';
import { CopyIcon } from '../../components/CopyIcon/CopyIcon';
import { RemoveSheet } from '../../components/Profile/ProfileSheets';
import { LeaveSheet } from '../../components/GroupUi/GroupSheets';
import { targetOfLink, useLinkTools } from '../../components/GroupUi/LinkTools';
import { Badge } from '../../components/Badge/Badge';
import { NETWORK_META } from '../../data/crosspost';
import { useConnections } from '../../data/integrations';
import { useToast } from '../../components/Toast/useToast';
import { useChat } from '../../data/chatStore';
import { firstNameOf, gendered, nameOf } from '../../data/contacts';
import { whenText } from '../../data/groupFormat';
import {
  PERMISSION_LABELS,
  REACTION_CHOICES,
  SLOW_MODES,
  USERNAME_TEXT,
  approveAll,
  approveRequest,
  can,
  canChangeInfo,
  declineAll,
  declineRequest,
  isLinkAlive,
  leaveGroup,
  myRole,
  newCode,
  resetPrimaryLink,
  shortUrl,
  setPermissions,
  setSetting,
  setType,
  slowLabel,
  unban,
  updateInfo,
  usernameStatus,
  useGroup,
  type GroupInfo,
} from '../../data/groups';
import { goBack, goBackBy, navigate } from '../../router';
import { useListMotion } from '../../utils/listMotion';
import { gPath, useMemberActions } from './shared';

/*
 * Страницы управления группой и каналом, кроме людей и ссылок: общий экран «Управление», тип и адрес, разрешения и медленный режим,
 * реакции, заблокированные, заявки на вступление и журнал действий. Переключатели действуют сразу, поля с текстом — по кнопке «Сохранить».
 */

const NAME_MAX = 64;
const ABOUT_MAX = 255;
const USERNAME_MAX = 32;

/** Свою фотографию отличает от нарисованной аватарки с инициалами адрес: нарисованная — SVG */
const hasPhoto = (g: GroupInfo) => !g.avatar.startsWith('data:image/svg+xml');

/** Страница, которой нужны чат и группа: пока их нет (экран уезжает после выхода), рисуется пустая рамка */
function useGroupOf(chatId: string) {
  return { chat: useChat(chatId), info: useGroup(chatId) };
}

// ---------------------------------------------------------------- Управление

/** Общий экран управления: профиль (фото, название, описание), настройки, люди, журнал и удаление */
export function GroupManagePage({ chatId }: { chatId: string }) {
  const { info } = useGroupOf(chatId);
  const [toast, say] = useToast();
  const [name, setName] = useState(info?.name ?? '');
  const [about, setAbout] = useState(info?.description ?? '');
  // undefined — фото не трогали, null — убрали, строка — новое
  const [photo, setPhoto] = useState<string | null | undefined>(undefined);
  const [deleting, setDeleting] = useState(false);
  const connections = useConnections(chatId);
  if (!info) return <SubPage title="Управление" onBack={() => goBack(gPath(chatId))}>{null}</SubPage>;

  const channel = info.kind === 'channel';
  const owner = myRole(info) === 'owner';
  const staff = myRole(info) !== 'member';
  // Профиль правят и участники, которым это разрешено; остальные настройки — владелец и администратор с нужным правом
  const editInfo = canChangeInfo(info);
  const adminInfo = can(info, 'changeInfo');
  const showLinks = can(info, 'inviteUsers');
  const showPerms = !channel && (owner || can(info, 'banUsers'));
  const hasSettings = owner || showLinks || adminInfo || showPerms;
  const hasToggles = owner || (channel && adminInfo);
  const shownPhoto = photo === undefined ? (hasPhoto(info) ? info.avatar : null) : photo;
  const dirty = name.trim() !== info.name || about.trim() !== info.description || photo !== undefined;
  const ready = name.trim() !== '' && dirty;
  const open = (sub: string) => navigate(gPath(chatId, sub));
  const alive = info.links.filter(isLinkAlive).length;
  const banned = info.banned.length;
  const admins = info.members.filter((m) => m.role !== 'member').length;
  const save = () => {
    updateInfo(chatId, { name, description: about, ...(photo !== undefined ? { photo } : {}) });
    goBack(gPath(chatId));
  };
  const reactionsText = info.reactions.length === 0 ? 'Выкл.' : info.reactions.length === REACTION_CHOICES.length ? 'Все' : String(info.reactions.length);

  return (
    <SubPage
      title={channel ? 'Настройки канала' : 'Настройки общего чата'}
      subtitle={info.name}
      onBack={() => goBack(gPath(chatId))}
      toast={toast}
      footer={editInfo ? { label: 'Сохранить', disabled: !ready, onClick: save } : null}
    >
      {editInfo && (
        <>
          <PhotoField value={shownPhoto} name={name} seed={chatId} onChange={setPhoto} say={say} />
          <Field label={channel ? 'Название канала' : 'Название общего чата'} value={name} onChange={setName} max={NAME_MAX} emoji />
          <Field label="Описание" value={about} onChange={setAbout} max={ABOUT_MAX} multiline placeholder="Необязательно" />
        </>
      )}

      {hasSettings && (
        <Card heading="Настройки">
          {owner && <Row icon={info.isPublic ? <IconGlobal /> : <IconLock />} title={channel ? 'Тип канала' : 'Формат общего чата'} value={info.isPublic ? 'Публичный' : 'Частный'} chevron onClick={() => open('type')} />}
          {showLinks && <Row icon={<IconLinkRound />} title="Ссылки-приглашения" value={<Badge count={alive} />} chevron onClick={() => open('links')} />}
          {channel && owner && (
            <Row
              icon={<IconCrosspost />}
              title="Подключения"
              value={connections.some((c) => c.status === 'error') ? <Pill tone="warn">Нужно внимание</Pill> : connections.length ? connections.map((c) => NETWORK_META[c.network].chip).join(', ') : undefined}
              chevron
              onClick={() => open('integrations')}
            />
          )}
          {adminInfo && <Row icon={<IconSmile />} title="Реакции" value={reactionsText} chevron onClick={() => open('reactions')} />}
          {showPerms && <Row icon={<IconKey />} title="Разрешения" value={info.slowMode ? `Пауза ${slowLabel(info.slowMode)}` : undefined} chevron onClick={() => open('perms')} />}
        </Card>
      )}

      {hasToggles && (
        <Card>
          {channel && adminInfo && (
            <SwitchRow
              symbol="signature" icon={<IconPenNew />}
              title="Подписи авторов"
              note="Под постами будет имя автора"
              checked={info.signatures}
              onChange={(v) => {
                setSetting(chatId, { signatures: v });
                say(v ? 'Подписи включены' : 'Подписи выключены');
              }}
            />
          )}
          {channel && adminInfo && (
            <SwitchRow
              symbol="comment" icon={<IconComment />}
              title="Комментарии"
              note="Под постами появится кнопка «Прокомментировать»"
              checked={info.comments}
              onChange={(v) => {
                setSetting(chatId, { comments: v });
                say(v ? 'Комментарии включены' : 'Комментарии выключены');
              }}
            />
          )}
          {owner && (
            <SwitchRow
              symbol="shield" icon={<IconShieldUser />}
              title="Защита содержимого"
              note="Запретить пересылать и копировать"
              checked={info.protectContent}
              onChange={(v) => {
                setSetting(chatId, { protectContent: v });
                say(v ? 'Защита включена' : 'Защита выключена');
              }}
            />
          )}
          {owner && !channel && (
            <SwitchRow
              symbol="history" icon={<IconHistory />}
              title="Показывать историю"
              note="Показывать приглашенным пользователям прошлые сообщения чата"
              checked={info.historyVisible}
              onChange={(v) => {
                setSetting(chatId, { historyVisible: v });
                say(v ? 'История открыта' : 'История скрыта');
              }}
            />
          )}
        </Card>
      )}

      {staff && (
        <>
          <Card heading="Люди">
            <Row icon={<IconShieldUser />} title="Администраторы" value={<Badge count={admins} />} chevron onClick={() => open('admins')} />
            <Row icon={<IconUsersGroup />} title={channel ? 'Подписчики' : 'Пользователи'} value={<Badge count={info.members.length} />} chevron onClick={() => open('members')} />
            {can(info, 'inviteUsers') && <Row icon={<IconUserCheck />} title="Заявки" value={info.requests.length ? <Badge count={info.requests.length} /> : undefined} chevron onClick={() => open('requests')} />}
            {can(info, 'banUsers') && <Row icon={<IconUserBlock />} title="Заблокированные" value={banned ? <Badge count={banned} /> : undefined} chevron onClick={() => open('banned')} />}
          </Card>

          <Card>
            <Row icon={<IconHistory />} title="Недавние действия" value={info.log.length ? <Badge count={info.log.length} /> : undefined} chevron onClick={() => open('log')} />
          </Card>
        </>
      )}

      {owner && (
        <Card>
          <Row tone="danger" icon={<IconTrashLine />} title={channel ? 'Удалить канал' : 'Удалить общий чат'} onClick={() => setDeleting(true)} />
        </Card>
      )}

      {deleting && (
        <LeaveSheet
          group={info}
          onClose={() => setDeleting(false)}
          onConfirm={() => {
            setDeleting(false);
            // Управление, страница группы и чат — за один шаг в список; из него группа исчезает, когда экран уже уехал
            goBackBy(3);
            window.setTimeout(() => leaveGroup(chatId), 450);
          }}
        />
      )}
    </SubPage>
  );
}

// ---------------------------------------------------------------- Тип и адрес

/** Тип: публичный (адрес @имя, находится поиском) или частный (только по ссылке); у публичной группы ещё вступление по заявкам */
export function GroupTypePage({ chatId }: { chatId: string }) {
  const { info } = useGroupOf(chatId);
  const [toast, say] = useToast();
  const [isPublic, setPublic] = useState(info?.isPublic ?? false);
  const [username, setUsername] = useState(info?.username ?? '');
  const [approval, setApproval] = useState(info?.joinApproval ?? false);
  const [resetting, setResetting] = useState(false);
  const tools = useLinkTools(info, say);
  if (!info) return <SubPage title="Тип" onBack={() => goBack(gPath(chatId, 'edit'))}>{null}</SubPage>;

  const channel = info.kind === 'channel';
  const status = usernameStatus(username, chatId);
  const valid = !isPublic || status === 'free';
  const dirty = isPublic !== info.isPublic || (isPublic && username.trim() !== info.username) || (isPublic && !channel && approval !== info.joinApproval);
  const primary = info.links.find((l) => l.primary && !l.revoked);
  const save = () => {
    setType(chatId, isPublic, username);
    if (!channel) setSetting(chatId, { joinApproval: isPublic ? approval : false });
    goBack(gPath(chatId, 'edit'));
  };

  return (
    <SubPage
      title={channel ? 'Настройки канала' : 'Настройки общего чата'}
      subtitle="Выбор формата"
      onBack={() => goBack(gPath(chatId, 'edit'))}
      toast={toast}
      swipe={!tools.open && !resetting}
      footer={{ label: 'Сохранить', disabled: !dirty || !valid, onClick: save }}
    >
      <Card heading={channel ? 'Тип канала' : 'Формат общего чата'}>
        <Row
          top
          lead={<RadioDot on={isPublic} />}
          title={channel ? 'Открытый канал' : 'Открытый общий чат'}
          note={channel ? 'Открытый канал можно найти с помощью поиска и подписаться может любой человек' : 'Открытый общий чат можно найти с помощью поиска и вступить может любой человек'}
          role="radio"
          checked={isPublic}
          onClick={() => {
            setPublic(true);
            // Пустой адрес держал бы «Сохранить» неактивной: сразу подставляем свободный, его можно поменять
            if (!username.trim()) setUsername(`${channel ? 'channel' : 'group'}_${newCode().slice(0, 6).toLowerCase().replace(/[^a-z0-9]/g, 'x')}`);
          }}
        />
        <Row
          top
          lead={<RadioDot on={!isPublic} />}
          title={channel ? 'Частный канал' : 'Частный общий чат'}
          note={channel ? 'Частный канал является закрытым, подписаться можно только с помощью приглашения' : 'Частный общий чат является закрытым, вступить можно только с помощью приглашения'}
          role="radio"
          checked={!isPublic}
          onClick={() => setPublic(false)}
        />
      </Card>
      {isPublic ? (
        <>
          <Field
            label={channel ? 'Адрес канала' : 'Адрес общего чата'}
            prefix="@"
            value={username}
            onChange={(v) => setUsername(v.replace(/[\s@]/g, ''))}
            max={USERNAME_MAX}
            inputMode="url"
            placeholder="psy_group"
            status={status === 'empty' ? null : { tone: status === 'free' ? 'ok' : 'error', text: USERNAME_TEXT[status] }}
            hint={status === 'empty' ? USERNAME_TEXT.empty : undefined}
          />
          {!channel && (
            <Card hint="Приглашенные пользователи добавляются в общий чат после вашего одобрения.">
              <SwitchRow icon={<IconUserCheck />} title="Вступление по заявкам" checked={approval} onChange={setApproval} />
            </Card>
          )}
        </>
      ) : (
        primary && (
          <Card heading="Ссылка-приглашение" inset={false}>
            <div className="gu-invite">
              <div className="gu-invite__box">
                <span className="gu-invite__url">{shortUrl(targetOfLink(primary).url)}</span>
                <button type="button" className="gu-invite__more" aria-label="Сбросить ссылку" onClick={() => setResetting(true)}>
                  <IconDotsV />
                </button>
              </div>
              <div className="gu-invite__btns">
                <button type="button" className="gu-invite__btn" onClick={() => tools.copy(targetOfLink(primary).url)}>
                  <CopyIcon />
                  Скопировать
                </button>
                <button type="button" className="gu-invite__btn" onClick={() => tools.share(targetOfLink(primary))}>
                  <IconShareLine />
                  Поделиться
                </button>
              </div>
            </div>
          </Card>
        )
      )}
      {resetting && (
        <RemoveSheet
          title="Сбросить ссылку?"
          text={`Прежняя ссылка перестанет работать, а вместо неё появится новая. Те, кто уже ${channel ? 'подписан' : 'в общем чате'}, останутся.`}
          confirm="Сбросить"
          onClose={() => setResetting(false)}
          onConfirm={() => {
            setResetting(false);
            resetPrimaryLink(chatId);
            say('Ссылка сброшена, создана новая');
          }}
        />
      )}
      {tools.node}
    </SubPage>
  );
}

// ---------------------------------------------------------------- Разрешения и медленный режим

/** Что можно обычным участникам группы и медленный режим; ограниченные участники ниже, нажатие на них возвращает право писать */
export function GroupPermsPage({ chatId }: { chatId: string }) {
  const { info } = useGroupOf(chatId);
  const [toast, say] = useToast();
  const people = useMemberActions(info, say);
  if (!info) return <SubPage title="Разрешения" onBack={() => goBack(gPath(chatId, 'edit'))}>{null}</SubPage>;
  const silenced = info.members.filter((m) => m.silenced);
  return (
    <SubPage title="Разрешения" subtitle="Что можно пользователям" onBack={() => goBack(gPath(chatId, 'edit'))} toast={toast} swipe={!people.active}>
      <Card heading="Пользователям разрешено">
        {PERMISSION_LABELS.map(({ key, label }) => (
          <SwitchRow key={key} title={label} checked={info.permissions[key]} onChange={(v) => setPermissions(chatId, { [key]: v })} />
        ))}
      </Card>
      <Card heading="Медленный режим" hint="Пользователи смогут отправлять одно сообщение за выбранное время. Администраторов это не касается.">
        {SLOW_MODES.map((s) => (
          <Row key={s} title={s === 0 ? 'Выключен' : `Пауза ${slowLabel(s)}`} role="radio" checked={info.slowMode === s} end={<RadioDot on={info.slowMode === s} />} onClick={() => setSetting(chatId, { slowMode: s })} />
        ))}
      </Card>
      {silenced.length > 0 && (
        <Card heading={`Нельзя писать: ${silenced.length}`} hint="Нажмите на человека, чтобы вернуть ему право писать.">
          {silenced.map((m) => (
            <PersonRow key={m.id} id={m.id} onClick={() => people.open(m.id)} />
          ))}
        </Card>
      )}
      {people.node}
    </SubPage>
  );
}

// ---------------------------------------------------------------- Реакции

const REACTION_NAMES: Record<string, string> = { '❤️': 'Сердце', '👍': 'Нравится', '👎': 'Не нравится', '🔥': 'Огонь', '🥰': 'Влюблённость', '👏': 'Аплодисменты', '😁': 'Смех' };

/** Какие реакции можно ставить на сообщения: все, выбранные или никакие */
export function GroupReactionsPage({ chatId }: { chatId: string }) {
  const { info } = useGroupOf(chatId);
  const [toast, say] = useToast();
  if (!info) return <SubPage title="Реакции" onBack={() => goBack(gPath(chatId, 'edit'))}>{null}</SubPage>;
  const on = info.reactions.length > 0;
  const toggle = (emoji: string) => {
    const has = info.reactions.includes(emoji);
    if (has && info.reactions.length === 1) {
      say('Оставьте хотя бы одну реакцию или выключите реакции');
      return;
    }
    setSetting(chatId, { reactions: REACTION_CHOICES.filter((e) => (e === emoji ? !has : info.reactions.includes(e))) });
  };
  return (
    <SubPage title="Реакции" subtitle={info.kind === 'channel' ? 'Под постами канала' : 'Под сообщениями общего чата'} onBack={() => goBack(gPath(chatId, 'edit'))} toast={toast}>
      <Card hint="Реакции можно ставить на сообщения. Пользователи выбирают только из разрешённых.">
        <SwitchRow symbol="state" icon={<IconSmile />} title="Реакции" checked={on} onChange={(v) => setSetting(chatId, { reactions: v ? [...REACTION_CHOICES] : [] })} />
      </Card>
      {on && (
        <Card heading="Разрешённые реакции">
          {REACTION_CHOICES.map((emoji) => {
            const checked = info.reactions.includes(emoji);
            return (
              <Row
                key={emoji}
                tall
                role="checkbox"
                checked={checked}
                ariaLabel={`${REACTION_NAMES[emoji] ?? emoji}: ${checked ? 'разрешена' : 'запрещена'}`}
                lead={
                  <>
                    <CheckMark on={checked} />
                    <span className="gu-emoji" aria-hidden="true">
                      {emoji}
                    </span>
                  </>
                }
                title={REACTION_NAMES[emoji] ?? emoji}
                onClick={() => toggle(emoji)}
              />
            );
          })}
        </Card>
      )}
    </SubPage>
  );
}

// ---------------------------------------------------------------- Заблокированные

/** Заблокированные: вернуться по ссылке не могут; нажатие на человека разблокирует его */
export function GroupBannedPage({ chatId }: { chatId: string }) {
  const { info } = useGroupOf(chatId);
  const [toast, say] = useToast();
  const [who, setWho] = useState<string | null>(null);
  const rows = useRef<HTMLDivElement>(null);
  useListMotion(rows, { leave: true });
  if (!info) return <SubPage title="Заблокированные" onBack={() => goBack(gPath(chatId, 'edit'))}>{null}</SubPage>;
  return (
    <SubPage title="Заблокированные" subtitle={info.banned.length ? `Заблокировано: ${info.banned.length}` : undefined} onBack={() => goBack(gPath(chatId, 'edit'))} toast={toast} swipe={who === null}>
      {info.banned.length === 0 ? (
        <Card>
          <Empty>Заблокированных нет</Empty>
        </Card>
      ) : (
        <Card listRef={rows} heading={`Заблокировано: ${info.banned.length}`} hint="Нажмите на человека, чтобы разблокировать.">
          {info.banned.map((id) => (
            <PersonRow key={id} id={id} note="Заблокирован" onClick={() => setWho(id)} />
          ))}
        </Card>
      )}
      {who && (
        <ActionSheet
          title={nameOf(who)}
          subtitle="Заблокирован"
          onClose={() => setWho(null)}
          actions={[
            {
              key: 'unban',
              label: 'Разблокировать',
              note: 'Сможет вернуться по ссылке',
              Icon: IconUserCheck,
              run: () => {
                unban(chatId, who);
                say(`${firstNameOf(who)} ${gendered(who, 'разблокирован', 'разблокирована')}`);
              },
            },
          ]}
        />
      )}
    </SubPage>
  );
}

// ---------------------------------------------------------------- Заявки

/** Заявки: принять или отклонить каждую, а при нескольких — сразу все */
export function GroupRequestsPage({ chatId }: { chatId: string }) {
  const { info } = useGroupOf(chatId);
  const [toast, say] = useToast();
  // Заявку приняли или отклонили: строка сворачивается, а те, что ниже, подъезжают
  const rows = useRef<HTMLDivElement>(null);
  useListMotion(rows, { leave: true });
  if (!info) return <SubPage title="Заявки" onBack={() => goBack(gPath(chatId, 'edit'))}>{null}</SubPage>;
  const channel = info.kind === 'channel';
  const noteOf = (r: GroupInfo['requests'][number]) => {
    const via = r.linkId ? info.links.find((l) => l.id === r.linkId) : undefined;
    return `${whenText(r.at)}${via ? `, по ссылке${via.name ? ` «${via.name}»` : ''}` : ''}`;
  };
  return (
    <SubPage title="Заявки" subtitle={info.requests.length ? `Заявок: ${info.requests.length}` : undefined} onBack={() => goBack(gPath(chatId, 'edit'))} toast={toast}>
      {info.requests.length === 0 ? (
        <Card hint={`Когда в ${channel ? 'канале' : 'общем чате'} включено вступление по заявкам (у публичного адреса или у ссылки-приглашения), заявки появятся здесь.`}>
          <Empty>Заявок нет</Empty>
        </Card>
      ) : (
        <>
          {info.requests.length > 1 && (
            <Card>
              <Row
                tone="link"
                icon={<IconCheckMark />}
                title="Принять всех"
                onClick={() => {
                  const n = info.requests.length;
                  approveAll(chatId);
                  say(`Принято: ${n}`);
                }}
              />
              <Row
                tone="danger"
                icon={<IconCloseLine />}
                title="Отклонить всех"
                onClick={() => {
                  const n = info.requests.length;
                  declineAll(chatId);
                  say(`Отклонено: ${n}`);
                }}
              />
            </Card>
          )}
          <Card listRef={rows} heading={`Заявки: ${info.requests.length}`}>
            {info.requests.map((r) => (
              <PersonRow
                key={r.id}
                id={r.contactId}
                note={noteOf(r)}
                end={
                  <span className="gu-ibtns">
                    <button
                      type="button"
                      className="gu-ibtn gu-ibtn--no"
                      aria-label={`Отклонить: ${nameOf(r.contactId)}`}
                      onClick={() => {
                        declineRequest(chatId, r.id);
                        say(`Заявка отклонена: ${firstNameOf(r.contactId)}`);
                      }}
                    >
                      <IconCloseLine />
                    </button>
                    <button
                      type="button"
                      className="gu-ibtn gu-ibtn--ok"
                      aria-label={`Принять: ${nameOf(r.contactId)}`}
                      onClick={() => {
                        approveRequest(chatId, r.id);
                        say(`${firstNameOf(r.contactId)} ${gendered(r.contactId, 'принят', 'принята')} в ${channel ? 'канал' : 'общий чат'}`);
                      }}
                    >
                      <IconCheckMark />
                    </button>
                  </span>
                }
              />
            ))}
          </Card>
        </>
      )}
    </SubPage>
  );
}

// ---------------------------------------------------------------- Журнал действий

/** Журнал: кто и что менял в группе или канале, свежее выше (хранится последние 200 записей) */
export function GroupLogPage({ chatId }: { chatId: string }) {
  const { info } = useGroupOf(chatId);
  if (!info) return <SubPage title="Недавние действия" onBack={() => goBack(gPath(chatId, 'edit'))}>{null}</SubPage>;
  return (
    <SubPage title="Недавние действия" subtitle={info.name} onBack={() => goBack(gPath(chatId, 'edit'))}>
      {info.log.length === 0 ? (
        <Card>
          <Empty>Действий пока нет</Empty>
        </Card>
      ) : (
        <Card heading={`Записей: ${info.log.length}`}>
          {info.log.map((e) => (
            <Row key={e.id} top lead={<PersonAvatar id={e.actor} size={40} />} title={e.text} note={whenText(e.at)} />
          ))}
        </Card>
      )}
      <Hint>В истории {info.kind === 'channel' ? 'канала' : 'общего чата'} хранятся последние 200 действий администраторов.</Hint>
    </SubPage>
  );
}
