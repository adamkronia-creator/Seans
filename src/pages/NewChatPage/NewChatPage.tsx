import { StoryComposer, StoryViewer } from '../../components/Stories/Stories';
import { useStoryAuthors } from '../../data/stories';
import { Chip } from '../../components/Chip/Chip';
import { chipGreen } from '../../components/Chip/collectionPaint';
import { useChipPill } from '../../utils/useChipPill';
import { isWhiteBackground } from '../../utils/appearance';
import { TestWallpaper } from '../../components/TestSettings/TestWallpaper';
import '../../components/TestSettings/TestDocument.css';
import { useEffect, useLayoutEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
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
import { addContact, byName, useContacts, type Contact } from '../../data/contacts';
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

function NewPage(props: ComponentProps<typeof SubPage>) {
  if (!isWhiteBackground()) return <SubPage {...props} />;
  return <SubPage {...props} className="new-chat test-document" backdrop={<TestWallpaper />} />;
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
  const active = folders.find((section) => section.key === folder);
  const items = white ? active?.items ?? [...matchContacts(contacts, query)].sort(byName) : [];
  const tabs = [{ key: 'all', label: 'Все', items: contacts }, ...folders];
  const { row, onPosition } = useChipPill(tabs.map(t => t.key).join());
  const index = active ? tabs.indexOf(active) : 0;
  useLayoutEffect(() => onPosition(index), [index, onPosition, tabs.length]);

  return (
    <>
      <div className="gu-search">
        <SearchField inline value={query} onChange={setQuery} placeholder="Поиск контактов" hints={CONTACT_HINTS} />
      </div>
      {!searching && children}
      {chosen && <ChosenChips ids={chosen} onRemove={onPick} none={empty} />}
      {folders.length > 1 && (
        <div className="screen-header__chips nc-folders" ref={row} role="group" aria-label="Папки контактов" data-hscroll="">
          <span className="chips-pill" aria-hidden="true" />
          {tabs.map(({ key, label, items }, i) => (
            <Chip key={key} count={items.length} paint={chipGreen} follow active={i === index} onClick={() => setFolder(key)}>{label}</Chip>
          ))}
        </div>
      )}
      {items.length ? (
        <section className="fp__card nc-contacts" aria-label={active?.label ?? 'Контакты'}>
          {items.map(({ id }) => (
            <PersonRow key={id} id={id} check={chosen?.includes(id)} onClick={() => onPick(id)} />
          ))}
        </section>
      ) : (
        <ContactList contacts={contacts} query={query} chosen={chosen} onPick={(c) => onPick(c.id)} />
      )}
    </>
  );
}

/** Контакты и действия; нажатие на контакт открывает личный чат с ним */
function StartScreen() {
  const contacts = useContacts();
  const [toast, say] = useToast();
  const [adding, setAdding] = useState(false);
  const own = useStoryAuthors().find(author => author.id === 'me' && author.stories.length);
  const [story, setStory] = useState<'compose' | 'view' | null>(null);
  const closeStory = () => setStory(null);
  useEffect(() => {
    if (story) return guardBack(() => setStory(null));
  }, [story]);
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
        renderPanel={isWhiteBackground() ? (editor, colors, publish, ready) => (
          <NewPage title="Новая история" onBack={closeStory} footer={{ label: 'Опубликовать', onClick: publish, disabled: !ready }}>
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
    <NewPage title="Добавить или создать" onBack={() => goBack('/')} swipe={!adding} toast={toast}>
      <Directory contacts={contacts} onPick={open}>
        <Card label="Действия">
          <div className="gu-rows gu-rows--inset nc-actions">
            <Row icon={<span className="nc-icon nc-icon--contact" />} title="Добавить контакт" chevron onClick={() => setAdding(true)} />
            <Row icon={<span className="nc-icon nc-icon--group" />} title="Создать общий чат" chevron onClick={() => begin('group')} />
            <Row icon={<span className="nc-icon nc-icon--channel" />} title="Создать канал" chevron onClick={() => begin('channel')} />
            <Row icon={<span className="nc-icon nc-icon--story" />} title="Создать историю" chevron onClick={() => setStory('compose')} />
            {own && <Row icon={<span className="nc-icon nc-icon--play" />} title="Мои истории" chevron onClick={() => setStory('view')} />}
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
  const ready = name.trim() !== '';
  return (
    <Frame
      title="Новый контакт"
      onClose={onClose}
      footer={
        <button type="button" className="sheet__button sheet__button--primary" disabled={!ready} onClick={() => onCreate(name, surname, digits)}>
          Создать контакт
        </button>
      }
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
          <SwitchRow icon={<span className="nc-icon nc-icon--phone" />} title="Синхронизировать с телефоном" checked={sync} onChange={setSync} />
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
        <Card heading={`Пользователи: ${draft.members.length}`}>
          {draft.members.map((id) => (
            <PersonRow key={id} id={id} presence={false} />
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
    <NewPage title="Подписчики" subtitle={n ? `Выбрано: ${n}` : 'Можно добавить позже'} onBack={() => goBack('/new/channel/type')} footer={{ label: n ? 'Создать' : 'Пропустить', onClick: create }}>
      <Directory contacts={contacts} chosen={draft.members} onPick={toggleDraftMember} empty="Подписчиков можно добавить и позже" />
    </NewPage>
  );
}
