import { Avatar } from '../../components/Avatar/Avatar';
import { IconCamera, IconCover } from '../../components/Profile/ProfileIcons';
import { avatarSrcOf, coverSrcOf, useProfile } from '../../data/profile';
import landscape from '../../assets/profile-landscape.svg';
import './ProfileLight.css';

interface PortraitProps {
  onPick: (kind: 'avatar' | 'cover') => void;
  /** В редакторе обе фотографии сразу открывают выбор снимка. */
  onView?: (id: string) => void;
}

export function ProfilePortrait({ onPick, onView }: PortraitProps) {
  const profile = useProfile();
  const cover = coverSrcOf(profile);
  const open = (kind: 'avatar' | 'cover') => {
    const id = kind === 'avatar' ? profile.avatarId : profile.coverId;
    if (id && onView) onView(id);
    else onPick(kind);
  };

  return (
    <div className="profile-portrait">
      <button type="button" className="profile-portrait__cover" onClick={() => open('cover')}
        aria-label={profile.coverId ? (onView ? 'Открыть обложку' : 'Изменить обложку') : 'Добавить обложку'}>
        <img src={cover ?? landscape} alt="" />
        {!onView && <span><IconCover />Обложка</span>}
      </button>
      <div className="profile-portrait__row">
        {onView && (
          <button type="button" className="profile__side-btn" data-tile="cover" aria-label="Изменить обложку" onClick={() => onPick('cover')}>
            <IconCamera />
          </button>
        )}
        <div className="profile-portrait__avatar">
          <button type="button" onClick={() => open('avatar')}
            aria-label={profile.avatarId && onView ? 'Открыть фото профиля' : 'Изменить фото профиля'}>
            <Avatar src={avatarSrcOf(profile)} />
          </button>
          {profile.avatarId && onView ? (
            <button type="button" className="profile-portrait__camera" aria-label="Изменить фото профиля" onClick={() => onPick('avatar')}>
              <IconCamera />
            </button>
          ) : (
            <span className="profile-portrait__camera" aria-hidden="true"><IconCamera /></span>
          )}
        </div>
      </div>
    </div>
  );
}
