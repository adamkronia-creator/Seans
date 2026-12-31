import { useEffect, useState } from 'react';
import { customEmoji } from '../../data/customEmoji';
import { baseEmoji } from '../../data/emojiVariants';
import type { findEmoji } from './emojiSearch';

type Query = Parameters<typeof findEmoji>;
type Result = { query: string; items?: string[] };

export function useEmojiMatches(query: Query[0], packs: Query[1], tone: Query[2], boost: Query[3]) {
  const [result, setResult] = useState<Result>();
  const [pool] = useState<{ worker?: Worker; id: number }>({ id: 0 });
  useEffect(() => () => { pool.worker?.terminate(); pool.worker = undefined; }, [pool]);
  useEffect(() => {
    if (!query) { setResult(undefined); return; }
    let cancelled = false;
    const args: Query = [query, packs, tone, boost];
    const respond = (items?: string[]) => { if (!cancelled) setResult({ query, items }); };
    const fallback = () => {
      pool.worker?.terminate();
      pool.worker = undefined;
      void import('./emojiSearch').then(m => respond(m.findEmoji(...args))).catch(() => respond());
    };
    try {
      pool.worker ??= new Worker(new URL('./search.worker.ts', import.meta.url), { type: 'module' });
      pool.worker.onerror = fallback;
      const id = ++pool.id;
      pool.worker.onmessage = ({ data }) => { if (data.id === id) respond(data.items); };
      pool.worker.postMessage({ id, args });
    } catch { fallback(); }
    return () => { cancelled = true; };
  }, [pool, query, packs, tone, boost]);
  const current = result?.query === query ? result : undefined;
  return { matches: current?.items ?? [], failed: !!current && !current.items, loaded: !!current?.items };
}

export function usePreviewTitle(value?: string) {
  const [names, setNames] = useState<Record<string, string>>();
  const title = value && customEmoji.get(value)?.title;
  useEffect(() => {
    if (value && !title && !names) void import('../../data/emojiNames.json').then(m => setNames(m.default)).catch(() => {});
  }, [value, title, names]);
  return value ? title ?? names?.[baseEmoji(value)] ?? value : '';
}
