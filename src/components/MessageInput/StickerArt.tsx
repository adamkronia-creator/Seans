import type { CSSProperties } from 'react';
import type { Sticker } from '../../data/stickers';

export function StickerArt({ item, label = '', className = 'sticker-art' }: {
  item: Sticker;
  label?: string;
  className?: string;
}) {
  const style: CSSProperties & { '--still-art'?: string } = {};
  if (item.pixel) style.imageRendering = 'pixelated';
  if (item.stillSrc) style['--still-art'] = 'url("' + item.stillSrc + '")';
  return (
    <img className={className} src={item.src} alt={label} loading="lazy" decoding="async" draggable={false} style={style} />
  );
}
