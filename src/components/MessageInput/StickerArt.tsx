import type { Sticker } from '../../data/stickers';

export function StickerArt({ item, label = '' }: { item: Sticker; label?: string }) {
  return (
    <img className="sticker-art" src={item.src} alt={label} loading="lazy" decoding="async" draggable={false}
      style={item.pixel ? { imageRendering: 'pixelated' } : undefined} />
  );
}
