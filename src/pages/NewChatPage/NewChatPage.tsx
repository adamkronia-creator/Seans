import { StoryComposer, StoryViewer } from '../../components/Stories/Stories';
import { useStoryAuthors } from '../../data/stories';
import { Avatar } from '../../components/Avatar/Avatar';
import { ChatItemCheck } from '../../components/ChatItem/ChatItem';
import { SwipePager } from '../../components/SwipePager/SwipePager';
import { useTabAction } from '../../components/TabBar/useTabAction';
import { StepButtons } from '../../components/TestSettings/SettingsActions';
import { Collapse } from '../../components/Collapse/Collapse';
import { useListMotion } from '../../utils/listMotion';
import { reducedMotion } from '../../utils/swipe';
import { transition } from '../../utils/transition';
import { Chip } from '../../components/Chip/Chip';
import { chipGreen } from '../../components/Chip/collectionPaint';
import { useChipPill } from '../../utils/useChipPill';
import { isWhiteBackground } from '../../utils/appearance';
import { TestWallpaper } from '../../components/TestSettings/TestWallpaper';
import '../../components/TestSettings/TestDocument.css';
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { LineInput } from '../../components/LineInput/LineInput';
import { Frame } from '../../components/Frame/Frame';
import { Card, ChosenChips, CONTACT_HINTS, ContactList, Field, groupContacts, matchContacts, PersonRow, PhotoField, RadioDot, Row, SubPage, SwitchRow } from '../../components/GroupUi/GroupUi';
import { IconDotsV, IconQr, IconShareLine } from '../../components/GroupUi/GroupIcons';
import { CopyIcon } from '../../components/CopyIcon/CopyIcon';
import '../../components/TestSettings/TestSettings.css';
import '../../components/TestSettings/TestSettings.pm.css';
import { SearchField } from '../../components/SearchField/SearchField';
import { useToast } from '../../components/Toast/useToast';
import { ensureContactChat } from '../../data/chatStore';
import { addContact, avatarOf, byName, nameOf, presenceLabel, useContacts, type Contact } from '../../data/contacts';
import { USERNAME_TEXT, createGroup, inviteUrl, newCode, shortUrl, usernameStatus, type GroupKind } from '../../data/groups';
import { copyText } from '../../utils/clipboard';
import { patchDraft, startDraft, toggleDraftMember, useDraft } from '../../data/newChat';
import { goBack, guardBack, navigate, navigateOver } from '../../router';
import './NewChatPage.css';

/*
 * Кнопка «+» на нижней панели открывает добавление контакта, создание общего чата или канала. Группа создаётся в три шага
 * (участники → название и фото → создана), канал в четыре (название, описание и фото → тип и адрес → подписчики → создан).
 * Адреса экранов: /new, /new/group, /new/group/info, /new/channel, /new/channel/type, /new/channel/members.
 * После создания группы или канала «назад» возвращает на экран, с которого открыли мастер.
 */

export type NewStep = 'start' | 'group' | 'group-info' | 'channel' | 'channel-type' | 'channel-members';

/** Сколько адресов мастер положил в историю поверх исходного экрана */
const DEPTH: Record<NewStep, number> = { start: 1, group: 2, 'group-info': 3, channel: 2, 'channel-type': 3, 'channel-members': 4 };

const NAME_MAX = 64;
const ABOUT_MAX = 255;
const USERNAME_MAX = 32;

export function NewChatPage({ step }: { step: NewStep }) {
  switch (step) {
    case 'start':
      return <StartScreen />;
    case 'group':
      return <GroupMembers />;
    case 'group-info':
      return <Details kind="group" />;
    case 'channel':
      return <Details kind="channel" />;
    case 'channel-type':
      return <ChannelType />;
    case 'channel-members':
      return <ChannelMembers />;
  }
}

type NewPageProps = ComponentProps<typeof SubPage> & { final?: boolean; onAddContact?: () => void };

function NewPage({ final, onAddContact, ...props }: NewPageProps) {
  if (!isWhiteBackground()) return <SubPage {...props} />;
  const { footer, ...page } = props;
  return (
    <>
      <SubPage {...page} className={`new-chat test-document${footer ? ' new-chat--step' : ''}`} backdrop={<TestWallpaper />} />
      {(footer || onAddContact) && <NewControls onAddContact={onAddContact} footer={footer} final={final} onBack={page.onBack} />}
    </>
  );
}

/** Нижняя панель остаётся на месте, меняются только центральное действие и кнопки шага. */
function NewControls({ footer, final, onBack, onAddContact }: Pick<NewPageProps, 'footer' | 'final' | 'onBack' | 'onAddContact'>) {
  useTabAction({
    icon: !footer ? 'add-contact' : final ? 'done' : 'next',
    label: footer?.label ?? 'Добавить контакт',
    disabled: Boolean(footer?.disabled),
    onClick: footer?.onClick ?? onAddContact,
  });
  return footer ? (
    <StepButtons label={footer.label} onNext={footer.onClick} onBack={onBack} disabled={footer.disabled} last={final} />
  ) : null;
}

/** Та же разметка и отметка выбора, что в «Диалогах». Вместо последнего сообщения — статус контакта. */
function ContactRows({ ids, label, chosen, onPick }: {
  ids: string[];
  label: string;
  chosen?: string[];
  onPick?: (id: string) => void;
}) {
  return (
    <ul className="chat-list nc-contacts" aria-label={label}>
      {ids.map(id => {
        const name = nameOf(id);
        const checked = chosen?.includes(id);
        const content = (
          <>
            <Avatar src={avatarOf(id)} />
            {chosen && <ChatItemCheck />}
            <span className="chat-item__body">
              <span className="chat-item__row chat-item__row--top">
                <span className="chat-item__name">{name}</span>
              </span>
              <span className="chat-item__row chat-item__row--bottom">
                <span className="chat-item__preview">{presenceLabel({ id })}</span>
              </span>
            </span>
          </>
        );
        return (
          <li key={id} className={`chat-item${checked ? ' chat-item--selected' : ''}`}>
            {onPick ? (
              <button type="button" className="chat-item__button" role={chosen ? 'checkbox' : undefined}
                aria-label={chosen ? name : undefined} aria-checked={checked} onClick={() => onPick(id)}>
                {content}
              </button>
            ) : <div className="chat-item__button">{content}</div>}
          </li>
        );
      })}
    </ul>
  );
}

/** При переносе чипсов на следующую строку список уступает им место.
 * Если верх панели уже прокручен, оставляем закреплённый поиск на месте. */
function useChosenMotion(chosen?: string[]) {
  const ref = useRef<HTMLDivElement>(null);
  const height = useRef<number>();
  useListMotion(ref, { grid: true, leave: true, enter: false });
  useLayoutEffect(() => {
    const list = ref.current;
    if (!list) return;
    const before = height.current;
    height.current = list.offsetHeight;
    if (!before || before === height.current || reducedMotion()) return;
    const scroller = list.closest('.fp__scroll');
    if (!scroller || scroller.scrollTop > 0) return;
    const delta = before - height.current + parseFloat(getComputedStyle(list).marginBottom);
    list.getAnimations().find(a => a.id === 'chosen-resize')?.cancel();
    list.animate([{ marginBottom: delta + 'px' }, { marginBottom: '0px' }],
      { id: 'chosen-resize', duration: 220, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }, [chosen]);
  return ref;
}

/** Поиск всегда охватывает все папки. При очистке запроса возвращаемся к выбранной. */
function Directory({ contacts, chosen, onPick, empty, children }: {
  contacts: Contact[];
  chosen?: string[];
  onPick: (id: string) => void;
  empty?: string;
  children?: ReactNode;
}) {
  const [query, setQuery] = useState('');
  const [folder, setFolder] = useState('all');
  const searching = query.trim() !== '';
  const white = isWhiteBackground();
  const folders = white && !searching ? groupContacts(contacts) : [];
  const all = white ? [...matchContacts(contacts, query)].sort(byName) : [];
  const tabs = [{ key: 'all', label: 'Все', items: all }, ...folders];
  const order = tabs.map(t => t.key).join('|');
  const { row, onPosition } = useChipPill(order);
  const index = Math.max(0, tabs.findIndex(t => t.key === folder));
  const rows = (items: Contact[], label: string) => (
    <ContactRows ids={items.map(c => c.id)} label={label} chosen={chosen} onPick={onPick} />
  );

  const selected = useChosenMotion(chosen);
  const directory = useRef<HTMLDivElement>(null);
  const previousHeight = useRef<number>();
  const changeQuery = (text: string) => {
    previousHeight.current = directory.current?.offsetHeight;
    setQuery(text);
  };
  useLayoutEffect(() => {
    // При вводе после прокрутки показываем начало выдачи, сохраняя фокус в поиске.
    const panel = directory.current;
    const scroller = panel?.closest('.fp__scroll');
    if (!panel || !scroller) return;
    // При быстром вводе продолжаем с текущей высоты, а за пределами экрана не растягиваем переход.
    panel.getAnimations().find(a => a.id === 'search-resize')?.cancel();
    if (previousHeight.current && !reducedMotion()) {
      const from = Math.min(previousHeight.current, scroller.clientHeight);
      const to = Math.min(panel.offsetHeight, scroller.clientHeight);
      if (from !== to) panel.animate([{ height: from + 'px' }, { height: to + 'px' }],
        { id: 'search-resize', duration: 230, easing: 'cubic-bezier(.32,.72,0,1)' });
    }
    // Пункты за верхним краем уже не видны. Их сворачивание не должно увести первые результаты за поиск.
    if (scroller.scrollTop && searching) {
      scroller.querySelector('.nc-menu')?.getAnimations().forEach(animation => animation.finish());
    }
    const offset = panel.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
    if (offset < 0) scroller.scrollTop += offset;
  }, [query, searching]);

  const search = (
    <div className={white ? 'nc-search' : 'gu-search'}>
      <SearchField inline value={query} onChange={changeQuery} placeholder="Поиск контактов" hints={CONTACT_HINTS} />
    </div>
  );
  const fallback = <ContactList contacts={contacts} query={query} chosen={chosen} onPick={c => onPick(c.id)} />;
  return (
    <>
      {!white && search}
      {white && children ? (
        <Collapse className="nc-menu" open={!searching} gap="var(--block-gap)">{children}</Collapse>
      ) : !searching && children}
      {chosen && <ChosenChips listRef={white ? selected : undefined} ids={chosen} onRemove={onPick} none={empty} />}
      {white ? (
        <div ref={directory} className="nc-directory" data-no-swipe-back={folders.length > 1 ? '' : undefined}>
          {search}
          {folders.length > 1 ? (
            <SwipePager key={order} index={index} autoHeight animateHeight boundedSwipe
              onIndexChange={i => setFolder(tabs[i].key)} onPosition={onPosition}
              header={
                <div className="screen-header__chips nc-folders" ref={row} role="group" aria-label="Папки контактов">
                  <span className="chips-pill" aria-hidden="true" />
                  {tabs.map(({ key, label, items }, i) => (
                    <Chip key={key} count={items.length} paint={chipGreen} follow active={i === index} onClick={() => setFolder(key)}>{label}</Chip>
                  ))}
                </div>
              }
              pages={tabs.map(({ key, label, items }) => ({ key, node: rows(items, label) }))}
            />
          ) : all.length ? rows(all, 'Контакты') : fallback}
        </div>
      ) : fallback}
    </>
  );
}

/** Контакты и действия; нажатие на контакт открывает личный чат с ним */
function StartScreen() {
  const contacts = useContacts();
  const [toast, say] = useToast();
  const [adding, setAdding] = useState(false);
  const white = isWhiteBackground();
  const own = useStoryAuthors().find(author => author.id === 'me' && author.stories.length);
  const [story, setStory] = useState<'compose' | 'view' | null>(null);
  const closeStory = useCallback(() => {
    transition(() => setStory(null), white ? 'back' : 'none');
  }, [white]);
  useEffect(() => {
    if (story) return guardBack(closeStory);
  }, [story, closeStory]);
  const open = (id: string) => {
    const contact = contacts.find((c) => c.id === id);
    if (!contact) return;
    ensureContactChat(contact);
    navigateOver(`/chat/${id}`, DEPTH.start);
  };
  const begin = (kind: GroupKind) => {
    startDraft(kind);
    navigate(kind === 'group' ? '/new/group' : '/new/channel');
  };
  if (story === 'compose') {
    return (
      <StoryComposer onClose={closeStory} onDone={() => { closeStory(); say('История опубликована'); }}
        renderPanel={white ? (editor, colors, publish, ready) => (
          <NewPage final title="Новая история" onBack={closeStory} footer={{ label: 'Опубликовать', onClick: publish, disabled: !ready }}>
            {editor}
            <Card heading="Фон истории" inset={false}>{colors}</Card>
          </NewPage>
        ) : undefined}
      />
    );
  }
  if (story === 'view' && own) {
    return <StoryViewer queue={[own]} startId={own.id} origin={{ x: window.innerWidth / 2, y: window.innerHeight / 2 }} onClose={closeStory} />;
  }
  return (
    <NewPage onAddContact={adding ? undefined : () => setAdding(true)} title="Добавить или создать" onBack={() => goBack('/')} swipe={!adding} toast={toast}>
      <Directory contacts={contacts} onPick={open}>
        <Card label="Действия">
          <div className="gu-rows gu-rows--inset nc-actions">
            {!white && <Row icon={<span className="nc-icon nc-icon--contact" />} title="Добавить контакт" chevron onClick={() => setAdding(true)} />}
            <Row icon={<span className="nc-icon nc-icon--group" />} title="Создать общий чат" chevron onClick={() => begin('group')} />
            <Row icon={<span className="nc-icon nc-icon--channel" />} title="Создать канал" chevron onClick={() => begin('channel')} />
            <Row icon={<span className="nc-icon nc-icon--story" />} title="Создать историю" chevron onClick={() => transition(() => setStory('compose'), white ? 'forward' : 'none')} />
            {!white && own && <Row icon={<span className="nc-icon nc-icon--play" />} title="Мои истории" chevron onClick={() => setStory('view')} />}
          </div>
        </Card>
      </Directory>
      {adding && (
        <NewContactSheet
          onClose={() => setAdding(false)}
          onQr={() => say('Сканирование QR-кода появится позже')}
          onCreate={(name, surname, phone) => {
            addContact(name, surname, phone);
            setAdding(false);
            say('Контакт создан');
          }}
        />
      )}
    </NewPage>
  );
}

/** Окно «Новый контакт»: имя (обязательно), фамилия, телефон с кодом +7, синхронизация, добавление по QR */
function NewContactSheet({ onClose, onCreate, onQr }: { onClose: () => void; onCreate: (name: string, surname: string, phone: string) => void; onQr: () => void }) {
  const [name, setName] = useState('');
  const [surname, setSurname] = useState('');
  const [phone, setPhone] = useState('');
  const [sync, setSync] = useState(false);
  const digits = phone.replace(/\D/g, '').slice(0, 10);
  const shown = [digits.slice(0, 3), digits.slice(3, 6), digits.slice(6)].filter(Boolean).join(' ');
  const white = isWhiteBackground();
  const dockId = useId();
  const create = () => onCreate(name, surname, digits);
  const ready = name.trim() !== '';
  return (
    <Frame
      title="Новый контакт"
      onClose={onClose}
      dock={white ? { id: dockId, node: <ContactDock id={dockId} onClose={onClose} onCreate={create} ready={ready} /> } : undefined}
      footer={!white && (
        <button type="button" className="sheet__button sheet__button--primary" disabled={!ready} onClick={create}>
          Создать контакт
        </button>
      )}
    >
      <div className="nc-fields">
        <fieldset className={white && name ? 'nc-field nc-field--always' : 'nc-field'}>
          <legend>Имя (обязательно)</legend>
          <span className="nc-field__label" aria-hidden="true">
            Имя (обязательно)
          </span>
          <LineInput aria-label="Имя" placeholder="Имя (обязательно)" value={name} maxLength={64} autoFocus name="nc-x" autoComplete="nope" autoCorrect="off" spellCheck={false} data-form-type="other" data-lpignore="true" onChange={(e) => setName(e.target.value)} />
        </fieldset>
        <fieldset className={white && surname ? 'nc-field nc-field--always' : 'nc-field'}>
          <legend>Фамилия</legend>
          <span className="nc-field__label" aria-hidden="true">
            Фамилия<span className="nc-field__opt"> (необязательно)</span>
          </span>
          <LineInput aria-label="Фамилия" placeholder="Фамилия (необязательно)" value={surname} maxLength={64} name="nc-x" autoComplete="nope" autoCorrect="off" spellCheck={false} data-form-type="other" data-lpignore="true" onChange={(e) => setSurname(e.target.value)} />
        </fieldset>
        <fieldset className="nc-field nc-field--always">
          <legend>Номер телефона</legend>
          <span className="nc-field__label" aria-hidden="true">
            Номер телефона
          </span>
          <span className="nc-field__code">+7</span>
          <LineInput aria-label="Номер телефона" type="tel" inputMode="tel" placeholder="000 000 0000" value={shown} name="nc-x" autoComplete="nope" autoCorrect="off" spellCheck={false} data-form-type="other" data-lpignore="true" onChange={(e) => setPhone(e.target.value)} />
        </fieldset>
      </div>
      {white ? (
        <div className="sheet__card nc-actions">
          <SwitchRow symbol="phone" icon={<span className="nc-icon nc-icon--phone" />} title="Синхронизировать с телефоном" checked={sync} onChange={setSync} />
          <Row icon={<span className="nc-icon nc-icon--qr" />} title="Добавить по QR-коду" chevron onClick={onQr} />
        </div>
      ) : (
        <>
          <button type="button" className="nc-row" role="checkbox" aria-checked={sync} onClick={() => setSync(!sync)}>
            <RadioDot on={sync} />
            <span>Синхронизировать с телефоном</span>
          </button>
          <button type="button" className="nc-row nc-row--qr" onClick={onQr}>
            <IconQr />
            <span>Добавить по QR-коду</span>
          </button>
        </>
      )}
    </Frame>
  );
}

function ContactDock({ id, onClose, onCreate, ready }: {
  id: string;
  onClose: () => void;
  onCreate: () => void;
  ready: boolean;
}) {
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  useTabAction({ icon: 'done', label: 'Создать контакт', host, disabled: !ready, onClick: onCreate, onLeave: onClose });
  return (
    <div id={id} ref={setHost} className="action-dock nc-contact-dock" data-no-swipe="">
      <div className="settings-actions">
        <button type="button" onClick={onClose}>Отмена</button>
        <button type="button" disabled={!ready} onClick={onCreate}>Создать</button>
      </div>
    </div>
  );
}

/** Шаг 1 группы. Выбор участников можно пропустить */
function GroupMembers() {
  const contacts = useContacts();
  const draft = useDraft();
  const n = draft.members.length;
  return (
    <NewPage
      title="Создание общего чата"
      subtitle={n ? `Выбрано: ${n}` : 'Приглашение пользователей'}
      onBack={() => goBack('/new')}
      footer={{ label: 'Далее', onClick: () => navigate('/new/group/info') }}
    >
      <Directory contacts={contacts} chosen={draft.members} onPick={toggleDraftMember} empty="Выберите контакты в списке ниже" />
    </NewPage>
  );
}

/** Название, описание и фото: шаг 2 группы и шаг 1 канала */
function Details({ kind }: { kind: GroupKind }) {
  const draft = useDraft();
  const [toast, say] = useToast();
  const busy = useRef(false);
  const group = kind === 'group';
  const white = isWhiteBackground();
  const ready = draft.name.trim() !== '';
  const next = () => {
    if (!ready || busy.current) return;
    if (!group) {
      navigate('/new/channel/type');
      return;
    }
    busy.current = true;
    const id = createGroup({ ...draft, kind: 'group' });
    navigateOver(`/chat/${id}`, DEPTH['group-info']);
  };
  return (
    <NewPage
      final={group}
      title={group ? 'Создание общего чата' : 'Новый канал'}
      subtitle={group ? (draft.members.length === 0 ? 'Пока только вы' : `Приглашено: ${draft.members.length}`) : 'Название и описание'}
      onBack={() => goBack(group ? '/new/group' : '/new')}
      toast={toast}
      footer={{ label: group ? 'Создать' : 'Далее', disabled: !ready, onClick: next }}
    >
      <PhotoField value={draft.photo} name={draft.name} seed="new" onChange={(photo) => patchDraft({ photo })} say={say} />
      <Field label={group ? 'Название общего чата' : 'Название канала'} value={draft.name} onChange={(name) => patchDraft({ name })} max={NAME_MAX} placeholder={white ? 'Введите название' : group ? 'Например, команда имени А.П. Чехова' : 'Например, Психология без мифов'} autoFocus emoji />
      <Field
        label="Описание"
        value={draft.description}
        onChange={(description) => patchDraft({ description })}
        max={ABOUT_MAX}
        multiline
        placeholder="Необязательно"
      />
      {group && draft.members.length > 0 && (
        <Card heading={`Пользователи: ${draft.members.length}`} inset={!white}>
          {white ? <ContactRows ids={draft.members} label="Приглашённые" /> : draft.members.map((id) => (
            <PersonRow key={id} id={id} />
          ))}
        </Card>
      )}
    </NewPage>
  );
}

/** Шаг 2 канала: публичный (с адресом) или частный (только по ссылке) */
function ChannelType() {
  const draft = useDraft();
  const [toast, say] = useToast();
  const link = inviteUrl(draft.inviteCode);
  const copy = () => void copyText(link).then((ok) => say(ok ? 'Ссылка скопирована' : 'Не удалось скопировать'));
  const share = () => {
    if (typeof navigator.share === 'function') navigator.share({ url: link }).catch(() => undefined);
    else copy();
  };
  const white = isWhiteBackground();
  const status = usernameStatus(draft.username);
  const ok = !draft.isPublic || status === 'free';
  return (
    <NewPage title="Настройки канала" subtitle="Выбор формата" onBack={() => goBack('/new/channel')} toast={toast} footer={{ label: 'Далее', disabled: !ok, onClick: () => navigate('/new/channel/members') }}>
      <Card heading="Тип канала">
        <Row
          top
          lead={<RadioDot on={draft.isPublic} />}
          title="Открытый канал"
          note={white ? 'Канал виден в поиске. Подписаться может каждый.' : 'Открытый канал можно найти с помощью поиска и подписаться может любой человек'}
          role="radio"
          checked={draft.isPublic}
          onClick={() => patchDraft({ isPublic: true })}
        />
        <Row
          top
          lead={<RadioDot on={!draft.isPublic} />}
          title="Частный канал"
          note={white ? 'Подписаться можно только по приглашению.' : 'Частный канал является закрытым, подписаться можно только с помощью приглашения'}
          role="radio"
          checked={!draft.isPublic}
          onClick={() => patchDraft({ isPublic: false })}
        />
      </Card>
      {!draft.isPublic && (
        <Card heading="Ссылка-приглашение" inset={false}>
          <div className="gu-invite">
            <div className="gu-invite__box">
              <span className="gu-invite__url">{shortUrl(link)}</span>
              <button type="button" className="gu-invite__more" aria-label="Сбросить ссылку" onClick={() => { patchDraft({ inviteCode: newCode() }); say('Ссылка сброшена'); }}>
                <IconDotsV />
              </button>
            </div>
            <div className="gu-invite__btns">
              <button type="button" className="gu-invite__btn" onClick={copy}>
                <CopyIcon />
                Скопировать
              </button>
              <button type="button" className="gu-invite__btn" onClick={share}>
                <IconShareLine />
                Поделиться
              </button>
            </div>
          </div>
        </Card>
      )}
      {draft.isPublic && (
        <Field
          label="Ссылка на канал"
          prefix="@"
          value={draft.username}
          onChange={(v) => patchDraft({ username: v.replace(/[\s@]/g, '') })}
          max={USERNAME_MAX}
          inputMode="url"
          placeholder="psy_channel"
          status={status === 'empty' ? null : { tone: status === 'free' ? 'ok' : 'error', text: USERNAME_TEXT[status] }}
          hint={status === 'empty' ? USERNAME_TEXT.empty : 'По этой ссылке канал можно найти и открыть.'}
        />
      )}
    </NewPage>
  );
}

/** Шаг 3 канала: добавить подписчиков (можно пропустить) и создать */
function ChannelMembers() {
  const contacts = useContacts();
  const draft = useDraft();
  const busy = useRef(false);
  const n = draft.members.length;
  const create = () => {
    if (busy.current) return;
    busy.current = true;
    const id = createGroup({ ...draft, kind: 'channel' });
    navigateOver(`/chat/${id}`, DEPTH['channel-members']);
  };
  return (
    <NewPage final title="Подписчики" subtitle={n ? `Выбрано: ${n}` : 'Можно добавить позже'} onBack={() => goBack('/new/channel/type')} footer={{ label: n ? 'Создать' : 'Пропустить', onClick: create }}>
      <Directory contacts={contacts} chosen={draft.members} onPick={toggleDraftMember} empty="Подписчиков можно добавить и позже" />
    </NewPage>
  );
}
