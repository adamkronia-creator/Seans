import { createContext, useContext, useSyncExternalStore, type CSSProperties, type ImgHTMLAttributes } from 'react';
import { cssArt, type Sticker } from '../../data/stickers';

export const PauseArt = createContext(false);

const motion = typeof matchMedia !== 'undefined' ? matchMedia('(prefers-reduced-motion: reduce)') : undefined;
function subscribe(change: () => void) {
  motion?.addEventListener('change', change);
  return () => motion?.removeEventListener('change', change);
}
const reduced = () => motion?.matches ?? false;

// Не загружаем тяжёлую анимацию, если нужен только неподвижный кадр.
function AnimatedArt({ item, ...props }: ImgHTMLAttributes<HTMLImageElement> & { item: Sticker }) {
  const paused = useContext(PauseArt);
  const still = useSyncExternalStore(subscribe, reduced, reduced) || paused;
  return <img {...props} src={still ? item.stillSrc : item.src} />;
}

export function StickerArt({ item, label = '', className = 'sticker-art' }: {
  item: Sticker;
  label?: string;
  className?: string;
}) {
  const style: CSSProperties & { '--still-art'?: string } = {};
  if (item.pixel) style.imageRendering = 'pixelated';
  if (item.stillSrc) style['--still-art'] = cssArt(item.stillSrc);
  const props = { className, alt: label, loading: 'lazy', decoding: 'async', draggable: false, style } as const;
  return item.stillSrc ? <AnimatedArt {...props} item={item} /> : <img {...props} src={item.src} />;
}
