import { emojiValue, isSingleEmoji } from '../../data/customEmoji';
import { baseEmoji } from '../../data/emojiVariants';

const key = 'seans-emoji-recent';
interface Usage { value: string; count: number; time: number }
let fallback: Usage[] = [];

export function readHistory(): Usage[] {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? '[]');
    if (!Array.isArray(data)) return [];
    const unique = new Map<string, Usage>();
    for (const entry of data.slice(0, 256)) {
      // Перенос старого списка без изменения порядка.
      const item = typeof entry === 'string' ? { value: entry, count: 1, time: 0 } : entry;
      if (typeof item?.value !== 'string' || !isSingleEmoji(item.value) ||
          !Number.isFinite(item.count) || item.count <= 0 || !Number.isFinite(item.time)) continue;
      const value = emojiValue(item.value);
      const old = unique.get(value);
      unique.set(value, { value, count: item.count + (old?.count ?? 0), time: Math.max(item.time, old?.time ?? 0) });
    }
    return [...unique.values()];
  } catch { return fallback; }
}

function usageScore(item: Usage, now: number) {
  const ageDays = Math.max(0, now - item.time) / 86400000;
  return (1 + Math.log2(item.count)) / (1 + ageDays / 7);
}

export function remember(value: string) {
  value = emojiValue(value);
  const history = readHistory();
  const previous = history.find(item => item.value === value);
  const time = Date.now();
  const next = history.filter(item => item !== previous)
    .sort((a, b) => usageScore(b, time) - usageScore(a, time)).slice(0, 255);
  next.unshift({ value, count: (previous?.count ?? 0) + 1, time });
  fallback = next;
  try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* приватный режим */ }
}

export function rankedHistory(history: Usage[], favorites: string[]) {
  const now = Date.now();
  const pinned = new Set(favorites);
  const score = (item: Usage) => usageScore(item, now) + (pinned.has(item.value) ? 2 : 0);
  return [...history].sort((a, b) => score(b) - score(a) || b.time - a.time).map(item => item.value);
}

export function searchBoost(history = readHistory()) {
  const now = Date.now();
  const weights = new Map<string, number>();
  for (const item of history) {
    const base = baseEmoji(item.value);
    weights.set(base, Math.max(weights.get(base) ?? 0, Math.min(6, usageScore(item, now))));
  }
  return weights;
}
