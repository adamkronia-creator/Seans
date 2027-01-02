import type { FolderPaint } from '../../data/folders';
import { colorPixels, inkOn, relativeLuminance } from '../../utils/color';

function luminance(color: string) {
  const [r, g, b] = colorPixels(color);
  return relativeLuminance(r, g, b);
}

function readable(ink: string, fill: string) {
  const a = luminance(ink);
  const b = luminance(fill);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) >= 4.5;
}

// У фильтров и папок совпадают фон, надпись и градиент счётчика.
export const chipBlue = {
  color: 'var(--chip-idle-fill)', ink: 'var(--chip-idle-ink)',
  badge: 'var(--chip-idle-badge)', badgeInk: 'var(--palette-white)',
};
export const chipGreen = {
  color: 'var(--picked-fill)', ink: 'var(--picked-ink)',
  badge: 'var(--picked-badge)', badgeInk: 'var(--palette-white)',
};

function resolvePaint({ color: fill, ink: label, badge: counter, badgeInk }: FolderPaint) {
  // В сохранённых папках могут остаться прежние имена цветов синего пресета.
  const color = fill === 'var(--action-secondary)' ? chipBlue.color : fill;
  const ink = label === 'var(--palette-blue-pressed)' ? chipBlue.ink : label;
  const badge = counter === 'var(--accent-gradient-badge)' ? chipBlue.badge : counter;
  const preset = color === chipBlue.color ? chipBlue : chipGreen;
  const custom = color !== undefined && color !== preset.color;
  const tint = custom ? `color-mix(in srgb, ${color} 20%, var(--palette-white))` : chipBlue.color;
  const customInk = ink && ink !== chipGreen.ink && ink !== chipBlue.ink;
  const mutedInk = customInk && readable(ink, tint) ? ink : custom ? inkOn(tint) : chipBlue.ink;
  const gradient = badge === chipGreen.badge || badge === chipBlue.badge;
  const digits = badgeInk ?? (badge && !gradient ? inkOn(badge) : chipBlue.badgeInk);
  return {
    active: {
      color: color ?? preset.color,
      ink: ink ?? (custom ? inkOn(color) : preset.ink),
      badge: badge ?? preset.badge,
      badgeInk: digits,
    },
    inactive: { color: tint, ink: mutedInk, badge: gradient ? chipBlue.badge : badge ?? chipBlue.badge, badgeInk: digits },
  };
}

const palette = new Map<string, ReturnType<typeof resolvePaint>>();

export function collectionPaint(paint: FolderPaint) {
  const key = JSON.stringify([paint.color, paint.ink, paint.badge, paint.badgeInk]);
  let result = palette.get(key);
  if (!result) {
    result = resolvePaint(paint);
    palette.set(key, result);
  }
  return result;
}
