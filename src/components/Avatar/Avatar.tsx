import { LoadingImage } from '../Skeleton/LoadingImage';
import type { CSSProperties, ReactNode } from 'react';
import './Avatar.css';

interface AvatarProps {
  src?: string;
  alt?: string;
  /** Размер в пикселях; без него размер берёт стиль (--avatar-size, по умолчанию 48) — так экраны на сетке 4 задают его токеном */
  size?: number;
  /** Вместо фото: иконка на цветном фоне (например, «Избранное») */
  icon?: ReactNode;
}

export function Avatar({ src, alt = '', size, icon }: AvatarProps) {
  const style = size === undefined ? undefined : ({ '--avatar-size': `${size}px` } as CSSProperties);
  return (
    <span className="avatar" style={style}>
      {icon ? (
        <span className="avatar__icon">{icon}</span>
      ) : src ? (
        <LoadingImage className="avatar__img" src={src} alt={alt} />
      ) : (
        // Фото ещё читается из хранилища: нейтральный кружок, чтобы не мелькало другое
        <span className="avatar__img avatar__img--empty" />
      )}
    </span>
  );
}
