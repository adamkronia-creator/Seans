import './EmojiRenderer.css';
import { createContext, useContext, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { customEmoji, emojiSources, type Emoji } from '../../data/customEmoji';
import { usePacks } from '../../data/emojiPacks';

export const PauseArt = createContext(false);

const motion = typeof matchMedia !== 'undefined' ? matchMedia('(prefers-reduced-motion: reduce)') : undefined;
const changes = new Set<() => void>();
function notify() { changes.forEach(change => change()); }
function subscribe(change: () => void) {
  if (!changes.size) {
    motion?.addEventListener('change', notify);
    document.addEventListener('visibilitychange', notify);
  }
  changes.add(change);
  return () => {
    changes.delete(change);
    if (!changes.size) {
      motion?.removeEventListener('change', notify);
      document.removeEventListener('visibilitychange', notify);
    }
  };
}
const visibility = new Map<Element, (visible: boolean) => void>();
let observer: IntersectionObserver | undefined;
const reduced = () => document.hidden || Boolean(motion?.matches);

interface Props {
  item: Emoji;
  label: string;
  className: string;
}

function AnimatedEmoji({ item, label, className }: Props) {
  const paused = useContext(PauseArt);
  const { animate } = usePacks();
  const limited = useSyncExternalStore(subscribe, reduced);
  const enabled = animate && !limited && !paused;
  const ref = useRef<HTMLImageElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    if (typeof IntersectionObserver === 'undefined') return setVisible(true);
    const image = ref.current!;
    observer ??= new IntersectionObserver(entries => {
      for (const entry of entries) visibility.get(entry.target)?.(entry.isIntersecting);
    });
    visibility.set(image, setVisible);
    observer.observe(image);
    return () => {
      observer!.unobserve(image);
      visibility.delete(image);
      setVisible(false);
    };
  }, [enabled]);

  return (
    <span className={className + ' emoji-vector'}>
      <img ref={ref} alt={label} draggable={false} loading="lazy" decoding="async" src={item.preview} />
      {enabled && visible && <VectorCanvas key={item.src} src={item.src} />}
    </span>
  );
}

function VectorCanvas({ src }: { src: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    let cancelled = false;
    let dispose: (() => void) | undefined;
    void import('./vectorPlayer').then(async ({ play }) => {
      if (cancelled) return;
      const stop = await play(canvas, src, () => cancelled);
      if (cancelled) stop();
      else dispose = stop;
    }).catch(() => { /* При ошибке загрузки остаётся исходная миниатюра. */ });
    return () => { cancelled = true; dispose?.(); };
  }, [src]);
  return <canvas ref={ref} aria-hidden="true" />;
}

export function EmojiRenderer(props: ({ value: string; glyphClass?: string } | { item: Emoji }) & {
  className?: string;
  label?: string;
  still?: boolean;
  size?: number;
}) {
  const item = 'item' in props ? props.item : customEmoji.get(props.value);
  if (!item) return 'value' in props && (props.glyphClass
    ? <span className={props.glyphClass}>{props.value}</span> : props.value);
  const { label = item.title, className = 'emoji-art' } = props;
  if (item.animated && !props.still) return <AnimatedEmoji item={item} label={label} className={className} />;
  return <img alt={label} className={className}
    sizes={item.animated ? undefined : (props.size ?? (props.still ? 24 : 36)) + 'px'}
    srcSet={emojiSources(item)} src={item.preview} draggable={false} loading="lazy"
    decoding="async" />;
}
