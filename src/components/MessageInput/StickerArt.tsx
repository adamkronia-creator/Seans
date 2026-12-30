import { useStickerAnimation } from '../../data/emojiPacks';
import type { Sticker } from '../../data/stickers';

export function StickerArt({ item, thumb, label = '' }: { item: Sticker; thumb?: boolean; label?: string }) {
  const animated = useStickerAnimation();
  return (
    <picture className="sticker-art">
      {item.still && animated && !thumb &&
        <source media="(prefers-reduced-motion: no-preference)" srcSet={item.src} />}
      <img src={item.still ?? item.src} alt={label} loading="lazy" decoding="async" draggable={false}
        style={item.pixel ? { imageRendering: 'pixelated' } : undefined} />
    </picture>
  );
}
