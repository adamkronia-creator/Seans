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

function resolvePaint(color?: string, ink?: string) {
  // Непрозрачная основа воспроизводит оттенок чипса и в библиотеке, и на фоне предпросмотра.
  const base = 'color-mix(in srgb, var(--palette-black) 8%, var(--palette-white))';
  const tint = color ? `color-mix(in srgb, ${color} 28%, ${base})` : base;
  const mutedInk = ink && readable(ink, tint) ? ink : inkOn(tint);
  const warn = !!ink && !(color ? readable(ink, color)
    : readable(ink, 'var(--accent-gradient-from)') && readable(ink, 'var(--accent-gradient-to)'));
  return { tint, mutedInk, warn };
}

const palette = new Map<string, ReturnType<typeof resolvePaint>>();

export function collectionPaint(color?: string, ink?: string) {
  const key = JSON.stringify([color, ink]);
  let paint = palette.get(key);
  if (!paint) {
    paint = resolvePaint(color, ink);
    palette.set(key, paint);
  }
  return paint;
}
