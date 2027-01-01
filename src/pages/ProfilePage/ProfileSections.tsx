import { Button } from '../../components/Controls/Button';
import { useState, type ReactNode } from 'react';
import { MediaTabs, PHOTO_PATHS, useMediaChips, type PhotoView } from '../../components/Profile/PhotoTabs';
import { IconCaption, IconImage, IconPencil, IconPlusLine, IconUser } from '../../components/Profile/ProfileIcons';
import { SwipePager } from '../../components/SwipePager/SwipePager';
import { TabBarAction } from '../../components/TabBar/useTabAction';
import { navigate } from '../../router';
import { ProfileFeed } from './ProfileFeed';

export function SpecialistBadge() {
  return (
    <svg className="profile-seal" viewBox="0 0 24 24" role="img" aria-label="Сертифицированный специалист (демо)">
      <title>Сертифицированный специалист · демонстрационный значок</title>
      <path fill="currentColor" d="M9 2.8a4.2 4.2 0 0 1 6 0 4.2 4.2 0 0 1 5 3.6 4.2 4.2 0 0 1 1.9 5.6 4.2 4.2 0 0 1-1.9 5.6 4.2 4.2 0 0 1-5 3.6 4.2 4.2 0 0 1-6 0 4.2 4.2 0 0 1-5-3.6A4.2 4.2 0 0 1 2.1 12 4.2 4.2 0 0 1 4 6.4a4.2 4.2 0 0 1 5-3.6Z" />
      <path d="m7.7 12.2 2.9 2.9 5.9-6.2" fill="none" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const tabs = [
  { id: 'info', label: 'Информация', Icon: IconUser, count: 0 },
  { id: 'posts', label: 'Посты', Icon: IconCaption, count: 0 },
  { id: 'gallery', label: 'Галерея', Icon: IconImage, count: 0 },
  { id: 'articles', label: 'Статьи', Icon: IconPencil, count: 0 },
] as const;
type Section = typeof tabs[number]['id'];

interface Collection {
  key: PhotoView;
  label: string;
  count: number;
  add: () => void;
  node: ReactNode;
}

function Gallery({ collections }: { collections: readonly Collection[] }) {
  return (
    <div className="profile__photos">
      {collections.map(({ key, label, add, count, node }) => (
        <section key={key}>
          <header className="profile__card-head">
            <h2 className="profile__card-title">{label}</h2>
            {count > 0 && (
              <>
                <Button className="profile-gallery-all" onClick={() => navigate(PHOTO_PATHS[key])}>
                  Все ({count})
                </Button>
                <Button variant="icon" className="profile__card-button" onClick={add}
                  aria-label={key === 'albums' ? 'Новый альбом' : key === 'stories' ? 'Добавить историю' : 'Добавить фото'}>
                  <IconPlusLine />
                </Button>
              </>
            )}
          </header>
          {node}
        </section>
      ))}
    </div>
  );
}

export function ProfileSections({ info, gallery, onAddInfo, onAddPhoto }: {
  info: ReactNode;
  gallery: readonly Collection[];
  onAddInfo: () => void;
  onAddPhoto: () => void;
}) {
  const [section, setSection] = useState<Section>('info');
  const { chipRow, onPosition } = useMediaChips();
  const panels = {
    info: <>
      {section === 'info' && <TabBarAction icon="add-info" label="Добавить информацию" disabled={false} onClick={onAddInfo} />}
      {info}
    </>,
    posts: <ProfileFeed kind="posts" active={section === 'posts'} />,
    gallery: <>
      {section === 'gallery' && <TabBarAction icon="add-photo" label="Добавить фотографию" disabled={false} onClick={onAddPhoto} />}
      <Gallery collections={gallery} />
    </>,
    articles: <ProfileFeed kind="articles" active={section === 'articles'} />,
  };
  return (
    <SwipePager className="profile-sections" autoHeight boundedSwipe
      index={tabs.findIndex(tab => tab.id === section)}
      onIndexChange={index => setSection(tabs[index].id)}
      onPosition={onPosition}
      header={<MediaTabs compact chipRow={chipRow} value={section} onChange={setSection}
        tabs={tabs} label="Разделы профиля" />}
      pages={tabs.map(({ id, label }) => ({
        key: id,
        node: <section className="profile-panel" aria-label={label}>{panels[id]}</section>,
      }))}
    />
  );
}
