import type { LibraryItem } from '../data/library';
import { isWhiteBackground } from './appearance';

// Vite подставляет URL. Браузер загружает только показанные иллюстрации.
const art = import.meta.glob<string>('../assets/light/{covers,squares,avatars}/*.webp', { eager: true, import: 'default' });

function lightArt(item: LibraryItem, format: 'covers' | 'squares' | 'avatars') {
  if (!isWhiteBackground()) return;
  const id = item.variantBaseId ?? item.id;
  return art[`../assets/light/${format}/${id}.webp`];
}

export function materialCover(item?: LibraryItem) {
  return item && (lightArt(item, 'covers') ?? item.catalogCover);
}

export function materialAvatar(item: LibraryItem) {
  return lightArt(item, 'avatars') ?? item.icon;
}

export function materialTile(item: LibraryItem) {
  return lightArt(item, 'squares') ?? item.catalogCover ?? item.icon;
}

// В ленте широкие панорамы. Для своего варианта берём рисунок исходного задания.
const panoramas = import.meta.glob<string>('../assets/feed/*.webp', { eager: true, import: 'default' });

export function catalogCover(item: LibraryItem, feed: boolean) {
  const id = item.variantBaseId ?? item.id;
  return (feed ? panoramas[`../assets/feed/${id}.webp`] : art[`../assets/light/covers/${id}.webp`]) ?? materialCover(item);
}
