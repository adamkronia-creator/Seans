import { ProseText } from '../../components/Prose/ProseText';
import { useOwnStories } from '../../data/stories';
import { StoryTile, useOwnStoryMedia } from '../../components/Profile/StoryMedia';
import { useRef, useState, useLayoutEffect, type ChangeEvent, type MouseEvent } from 'react';
import { Avatar } from '../../components/Avatar/Avatar';
import { ProfileFieldIcon } from '../../components/Profile/FieldIcons';
import { PhotoViewer } from '../../components/Profile/PhotoViewer';
import { SwipePager } from '../../components/SwipePager/SwipePager';
import { CollectionCaption } from '../../components/Profile/CollectionCaption';
import { AlbumCover } from '../../components/Profile/AlbumCover';
import { AlbumNameSheet } from '../../components/Profile/AlbumSheets';
import { PhotoTabs, useMediaChips, PHOTO_PATHS, PHOTO_VIEWS, type PhotoView } from '../../components/Profile/PhotoTabs';
import { IconAlbum, IconCamera, IconCover, IconPlusLine, IconImage, IconPencil, IconStories, IconWallpaper } from '../../components/Profile/ProfileIcons';
import { BackgroundSheet, PhotoPickSheet } from '../../components/Profile/ProfileSheets';
import { filesOf, uploadPhotos } from '../../components/Profile/upload';
import { ChipMenu, type ChipMenuItem } from '../../components/FolderMenu/ChipMenu';
import { IconGearMk, IconHelpMk } from '../../components/ChatItem/ChatIcons';
import { IconArchive } from '../../components/FolderMenu/FolderIcons';
import { IconCopyLine, IconDotsV, IconShare, IconUser } from '../ContactPage/ContactIcons';
import { QrSheet } from '../../components/GroupUi/LinkTools';
import { IconQr } from '../../components/GroupUi/GroupIcons';
import { LoadingImage } from '../../components/Skeleton/LoadingImage';
import { Skeleton } from '../../components/Skeleton/Skeleton';
import { Toast } from '../../components/Toast/Toast';
import { useToast } from '../../components/Toast/useToast';
import { useChats } from '../../data/chatStore';
import { avatarSrcOf, coverSrcOf, useProfile } from '../../data/profile';
import { wantEdit } from '../../data/profileIntent';
import { navigate } from '../../router';
import { useTabSwipe } from '../../utils/tabNav';
import { isWhiteBackground } from '../../utils/appearance';
import { copyText } from '../../utils/clipboard';
import { anchorToggle } from '../../utils/anchorToggle';
import { Collapse } from '../../components/Collapse/Collapse';
import { TestWallpaper } from '../../components/TestSettings/TestWallpaper';
import IconDown from '../../assets/icons/solar/alt-arrow-down.svg?react';
import { basicFields, type BasicField } from './basicFields';
import { ProfilePortrait } from './ProfilePortrait';
import '../FolderPage/FolderPage.css';
import './ProfilePage.css';

/** Сколько видно на панели профиля: фото двумя рядами по три, альбомов один ряд; остальное на экране «Посмотреть» */
const PHOTOS_SHOWN = 6;
const ALBUMS_SHOWN = 3;

/** Карточка с основными сведениями: строки как у личной информации, нажатие открывает редактирование */
function InfoCard({ id, title, rows, onEdit }: {
  id: string;
  title: string;
  rows: BasicField[];
  onEdit: (event: MouseEvent<HTMLButtonElement>, field?: BasicField) => void;
}) {
  const values = useProfile();
  const white = isWhiteBackground();
  return (
    <section className="profile__card" aria-labelledby={id}>
      <header className="profile__card-head">
        <h2 id={id} className="profile__card-title">
          {title}
        </h2>
        <button type="button" className="profile__card-button" aria-label={`Редактировать: ${title.toLowerCase()}`} onClick={onEdit}>
          <IconPencil />
        </button>
      </header>
      <ul className="profile__fields">
        {rows.map((field) => {
          const { icon, label } = basicFields[field];
          const value = values[field].trim();
          return (
            <li key={field}>
              <button type="button" className="profile__field profile__field--icon"
                aria-label={white && !value ? `Добавить поле «${label}»` : undefined}
                onClick={(event) => onEdit(event, field)}>
                <ProfileFieldIcon icon={icon} />
                {white && !value ? (
                  <span className="profile__missing">{label}<IconPlusLine aria-hidden="true" /></span>
                ) : (
                  <span className="profile__field-text">
                    <span className="profile__field-label">{label}</span>
                    <span className={`profile__field-value${value ? '' : ' profile__field-value--empty'}`}>
                      <ProseText text={value || 'Не заполнено'} />
                    </span>
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/**
 * Раздел «Профиль» (последняя вкладка нижней панели): обложка, аватар, имя и специализация, сводка, личная информация и фото.
 * Всё, кроме имени, необязательное: поля личной информации человек заводит и убирает сам (экран «Редактирование профиля»).
 * Нажатие на поле открывает редактирование прямо на нём, на аватар или обложку — просмотр, на значок камеры — выбор нового фото.
 */
export function ProfilePage() {
  const profile = useProfile();
  const white = isWhiteBackground();
  const [expanded, setExpanded] = useState(false);
  const controls = useRef<HTMLElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const more = useRef<HTMLUListElement>(null);
  const chats = useChats();
  const [viewing, setViewing] = useState<string | null>(null);
  const [picking, setPicking] = useState<'avatar' | 'cover' | null>(null);
  const [pickingBackground, setPickingBackground] = useState(false);
  const stories = useOwnStories();
  const recentStories = stories.slice(-PHOTOS_SHOWN).reverse();
  const storyMedia = useOwnStoryMedia(recentStories);
  const { chipRow, onPosition } = useMediaChips();
  const [tab, setTab] = useState<PhotoView>('photos');
  const [newAlbum, setNewAlbum] = useState(false);
  const [qr, setQr] = useState(false);
  const [menu, setMenu] = useState<{ rect: DOMRect; opener: HTMLElement } | null>(null);
  const [toast, show] = useToast();
  const input = useRef<HTMLInputElement>(null);
  const root = useRef<HTMLElement>(null);
  // Свайп вправо ведёт в чаты (предыдущий раздел нижней панели)
  useTabSwipe(root, 'right', 'messages', (origin) => !origin.closest('.profile__photos'));

  // После прокрутки имя остаётся между QR-кодом и меню, как в карточке собеседника.
  useLayoutEffect(() => {
    const bar = controls.current;
    const name = title.current;
    if (!white || !bar || !name) return;
    const observer = new IntersectionObserver(([entry]) => {
      bar.toggleAttribute('data-compact', entry.boundingClientRect.bottom <= bar.getBoundingClientRect().bottom);
    }, { root: name.closest('.profile__scroll'), rootMargin: `-${bar.offsetHeight}px 0px 0px` });
    observer.observe(name);
    return () => observer.disconnect();
  }, [white]);

  const { photos, albums, thumbs, uploading, name, headline, username, fields } = profile;
  const cover = coverSrcOf(profile);
  const clients = chats.filter((chat) => chat.category === 'clients').length;
  const colleagues = chats.filter((chat) => chat.category === 'colleagues').length;
  const shown = photos.slice(0, PHOTOS_SHOWN);
  const mediaCount = { photos: photos.length + uploading, albums: albums.length, stories: stories.length }[tab];

  const edit = (target?: string, trigger?: HTMLElement) => {
    wantEdit(target);
    navigate('/profile/edit', 'forward', undefined, trigger?.closest<HTMLElement>('.profile__card') ?? trigger);
  };

  const onFiles = async (event: ChangeEvent<HTMLInputElement>) => {
    await uploadPhotos(filesOf(event), show);
  };

  const link = () => {
    const nick = username.replace(/^@/, '').trim();
    return nick ? `${window.location.origin}${window.location.pathname}#/@${nick}` : '';
  };
  const copyLink = () => {
    const url = link();
    if (!url) return show('Укажите никнейм в профиле');
    void copyText(url).then((ok) => show(ok ? 'Ссылка скопирована' : 'Не удалось скопировать'));
  };
  const shareProfile = () => {
    const url = link();
    if (!url) return show('Укажите никнейм в профиле');
    if (navigator.share) void navigator.share({ title: name.trim() || 'Профиль', url }).catch(() => undefined);
    else copyLink();
  };
  const soon = (what: string) => show(`${what}: скоро`);
  const items: ChipMenuItem[] = [
    { key: 'p-edit', label: 'Редактировать профиль', Icon: IconUser, run: () => edit() },
    { key: 'p-cover', label: 'Настройки обложки', Icon: IconImage, run: () => setPicking('cover') },
    { key: 'p-bg', label: 'Фон приложения', Icon: IconWallpaper, run: () => setPickingBackground(true) },
    { key: 'p-link', label: 'Ссылка профиля', Icon: IconCopyLine, gap: true, run: copyLink },
    { key: 'p-share', label: 'Поделиться профилем', Icon: IconShare, run: shareProfile },
    { key: 'p-archive', label: 'Архив историй', Icon: IconArchive, gap: true, run: () => navigate(PHOTO_PATHS.stories) },
    { key: 'p-settings', label: 'Настройки', Icon: IconGearMk, gap: true, run: () => soon('Настройки') },
    { key: 'p-help', label: 'Помощь', Icon: IconHelpMk, run: () => soon('Помощь') },
  ];

  const headerButtons = (
    <>
      <button
        type="button"
        className="fp__back profile__qr-btn"
        aria-label="QR-код профиля"
        onClick={() => (link() ? setQr(true) : show('Укажите никнейм в профиле'))}
      >
        <IconQr />
      </button>
      {white && <div className="profile-bar__name" aria-hidden="true"><strong>{name.trim() || 'Ваше имя'}</strong>В сети</div>}
      <button
        type="button"
        className="fp__back profile__menu-btn"
        aria-label="Настройки профиля"
        aria-haspopup="menu"
        aria-expanded={menu !== null}
        onClick={(e) => setMenu({ rect: e.currentTarget.getBoundingClientRect(), opener: e.currentTarget })}
      >
        <IconDotsV />
      </button>
    </>
  );

  const personalRow = (field: typeof fields[number]) => (
    <li key={field.id}>
      <button type="button" className="profile__field" onClick={(e) => edit(field.id, e.currentTarget)}>
        <span className="profile__field-label">{field.label.trim() || 'Без названия'}</span>
        <span className={`profile__field-value${field.value.trim() ? '' : ' profile__field-value--empty'}`}>
          <ProseText text={field.value.trim() || 'Не заполнено'} />
        </span>
      </button>
    </li>
  );

  return (
    <section ref={root} className={white ? 'profile profile-light test-document' : 'profile'}>
      {white && <TestWallpaper />}
      {white && <header ref={controls} className="nav-row profile-bar">{headerButtons}</header>}
      <div className="profile__scroll">
        <div className="profile__top">
          {white ? <ProfilePortrait onPick={setPicking} onView={setViewing} /> : (
            <div className="profile__cover">
              <button
                type="button"
                className="profile__cover-hit"
                aria-label={profile.coverId ? 'Открыть обложку' : 'Добавить обложку'}
                onClick={() => (profile.coverId ? setViewing(profile.coverId) : setPicking('cover'))}
              >
                {cover ? (
                  <img className="profile__cover-img" src={cover} alt="" />
                ) : (
                  <span className="profile__cover-empty">
                    <IconImage />
                    Добавить обложку
                  </span>
                )}
              </button>
              {headerButtons}
            </div>
          )}

          <div className="profile__head">
            {!white && (
              <div className="profile__row">
                <button type="button" className="profile__side-btn" aria-label={profile.coverId ? 'Изменить обложку' : 'Добавить обложку'} onClick={() => setPicking('cover')}>
                  <IconCamera />
                </button>
                <div className="profile__avatar">
                  <button
                    type="button"
                    className="profile__avatar-hit"
                    aria-label={profile.avatarId ? 'Открыть фото профиля' : 'Выбрать фото профиля'}
                    onClick={() => (profile.avatarId ? setViewing(profile.avatarId) : setPicking('avatar'))}
                  >
                    <Avatar src={avatarSrcOf(profile)} size={88} />
                  </button>
                  <button type="button" className="profile__badge profile__badge--avatar" aria-label="Изменить фото профиля" onClick={() => setPicking('avatar')}>
                    <IconCamera />
                  </button>
                </div>
                <button type="button" className="profile__side-btn" aria-label="Изменить фон приложения" onClick={() => setPickingBackground(true)}>
                  <IconWallpaper />
                </button>
              </div>
            )}

            <h1 ref={title} className={`profile__name${name.trim() ? '' : ' profile__name--empty'}`}>{name.trim() || 'Ваше имя'}</h1>
            <p className="profile__status">{white ? headline.trim() || 'В сети' : 'в сети'}</p>

            {white && (
              <div className="profile-shortcuts" role="group" aria-label="Действия профиля">
                <button type="button" className="profile-shortcut" data-action="edit" onClick={() => edit()}>
                  <span className="profile-shortcut__icon"><IconPencil /></span>Изменить
                </button>
                <button type="button" className="profile-shortcut" data-action="cover" onClick={() => setPicking('cover')}>
                  <span className="profile-shortcut__icon"><IconCover /></span>Обложка
                </button>
                <button type="button" className="profile-shortcut" data-action="background" onClick={() => setPickingBackground(true)}>
                  <span className="profile-shortcut__icon"><IconWallpaper /></span>Фон
                </button>
                <button type="button" className="profile-shortcut" data-action="gallery" onClick={() => navigate(PHOTO_PATHS[tab])}>
                  <span className="profile-shortcut__icon"><IconAlbum /></span>Галерея
                </button>
              </div>
            )}

            <ul className="profile__stats" aria-label="Сводка">
              <li className="profile__stat">
                <strong>{clients}</strong>
                <span>Клиенты</span>
              </li>
              <li className="profile__stat">
                <strong>{colleagues}</strong>
                <span>Коллеги</span>
              </li>
              <li className="profile__stat">
                <strong>{photos.length}</strong>
                <span>Фото</span>
              </li>
            </ul>
          </div>
        </div>

        <InfoCard
          id="profile-contacts"
          title="Контактная информация"
          rows={['username', 'phone']}
          onEdit={(e, field) => edit(white && field ? `basic-${field}` : 'contacts', e.currentTarget)}
        />
        <InfoCard
          id="profile-general"
          title="Общая информация"
          rows={['birthday', 'headline', 'city', 'family', 'gender']}
          onEdit={(e, field) => edit(white && field ? `basic-${field}` : 'general', e.currentTarget)}
        />

        <section className="profile__card" aria-labelledby="profile-info">
          <header className="profile__card-head">
            <h2 id="profile-info" className="profile__card-title">
              Личная информация
            </h2>
            <button type="button" className="profile__card-button" aria-label="Редактировать личную информацию" onClick={(e) => edit(fields[0]?.id ?? 'add', e.currentTarget)}>
              <IconPencil />
            </button>
          </header>
          {fields.length > 0 ? (
            <ul className="profile__fields">
              {white ? personalRow(fields[0]) : fields.map(personalRow)}
              {white && fields.length > 1 && (
                <li>
                  <Collapse open={expanded}>
                    <ul ref={more} id="profile-more" className="profile__fields">{fields.slice(1).map(personalRow)}</ul>
                  </Collapse>
                  <button type="button" className="profile__more" aria-controls="profile-more" aria-expanded={expanded}
                    onClick={(event) => anchorToggle(event.currentTarget, more.current?.closest('.collapse') ?? null,
                      () => setExpanded(!expanded), { keepVisible: true, reveal: expanded ? undefined : more.current ?? undefined })}>
                    {expanded ? 'Скрыть' : 'Читать далее'}<IconDown />
                  </button>
                </li>
              )}
            </ul>
          ) : (
            <p className="profile__empty">Здесь может быть всё, что вы хотите о себе рассказать: образование, подход, опыт, личный анализ.</p>
          )}
          <button type="button" className="profile__add" onClick={(e) => edit('add', e.currentTarget)}>
            {white && <IconPlusLine />}Добавить информацию
          </button>
        </section>

        <div className="profile__photos">
          <section className="profile__card profile__card--joined" aria-label="Фото и альбомы">
            <header className="profile__card-head profile__card-head--tabs">
              <PhotoTabs compact={white} chipRow={chipRow} value={tab} onChange={setTab} photos={photos.length} albums={albums.length} stories={stories.length} />
            </header>

            <SwipePager
              stableHeight
              boundedSwipe
              onPosition={onPosition}
              index={PHOTO_VIEWS.indexOf(tab)}
              onIndexChange={(index) => setTab(PHOTO_VIEWS[index])}
              pages={[
                { key: 'photos', node: photos.length + uploading > 0 ? (
                    <ul className="profile__grid">
                      {Array.from({ length: Math.min(uploading, PHOTOS_SHOWN) }, (_, i) => (
                        <li key={`wait-${i}`}>
                          <Skeleton className="profile__wait" width="100%" height="auto" radius="0" />
                        </li>
                      ))}
                      {shown.slice(0, Math.max(0, PHOTOS_SHOWN - uploading)).map((photo, i) => (
                        <li key={photo.id}>
                          {thumbs[photo.id] ? (
                            <button type="button" className="profile__tile" aria-label={`Фото ${i + 1} из ${photos.length}`} onClick={() => setViewing(photo.id)}>
                              <LoadingImage src={thumbs[photo.id]} alt="" loading="lazy" decoding="async" />
                            </button>
                          ) : (
                            <Skeleton className="profile__wait" width="100%" height="auto" radius="0" />
                          )}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <button type="button" className="profile__drop" onClick={() => input.current?.click()}>
                      <IconImage />
                      <span>Добавьте первое фото</span>
                    </button>
                ) },
                { key: 'albums', node: albums.length > 0 ? (
                    <ul className="profile__albums">
                      {albums.slice(0, ALBUMS_SHOWN).map((album) => (
                        <li key={album.id}>
                          <button type="button" className="profile__album" onClick={() => navigate(`/profile/photos/album/${album.id}`)}>
                            <span className="profile__album-cover">
                              <AlbumCover album={album} />
                            </span>
                            <CollectionCaption name={album.name} count={album.photoIds.length} />
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <button type="button" className="profile__drop" onClick={() => setNewAlbum(true)}>
                      <IconAlbum />
                      <span>Создайте первый альбом</span>
                    </button>
                ) },
                { key: 'stories', node: recentStories.length > 0 ? (
                    <ul className="profile__grid">
                      {recentStories.map((story) => (
                        <li key={story.id}>
                          <StoryTile story={story} onClick={(event) => storyMedia.open(story.id, event)} />
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <button type="button" className="profile__drop" onClick={storyMedia.compose}>
                      <IconStories />
                      <span>Добавьте первую историю</span>
                    </button>
                ) },
              ]}
            />
          </section>
          <div className="profile__foot">
            {(!white || mediaCount > 0) && (
              <button
                type="button"
                className="profile__foot-button"
                onClick={() => tab === 'photos' ? input.current?.click() : tab === 'albums' ? setNewAlbum(true) : storyMedia.compose()}
              >
                {tab === 'albums' ? 'Новый альбом' : 'Добавить'}
              </button>
            )}
            <button type="button" className="profile__foot-button" onClick={() => navigate(PHOTO_PATHS[tab])}>
              {white ? 'Открыть галерею' : 'Посмотреть'}
            </button>
          </div>
        </div>
      </div>

      <input ref={input} type="file" accept="image/*" multiple hidden onChange={onFiles} />
      {toast && <Toast text={toast} />}
      {pickingBackground && <BackgroundSheet onClose={() => setPickingBackground(false)} />}
      {picking && <PhotoPickSheet kind={picking} onClose={() => setPicking(null)} onNote={show} />}
      {qr && <QrSheet title={name.trim() || 'Профиль'} url={link()} onCopy={copyLink} onClose={() => setQr(false)} />}
      {menu && <ChipMenu anchor={menu.rect} opener={menu.opener} items={items} label="Настройки профиля" width={272} onClose={() => setMenu(null)} />}
      {newAlbum && <AlbumNameSheet onClose={() => setNewAlbum(false)} onSaved={(id) => navigate(`/profile/photos/album/${id}`)} />}
      {storyMedia.overlay}
      {viewing && <PhotoViewer startId={viewing} onClose={() => setViewing(null)} />}
    </section>
  );
}
