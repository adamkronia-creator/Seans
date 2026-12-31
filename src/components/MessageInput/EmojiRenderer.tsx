import { createContext, useContext, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { customEmoji, type Emoji } from '../../data/customEmoji';
import { usePacks } from '../../data/emojiPacks';

export const PauseArt = createContext(false);

const motion = typeof matchMedia !== 'undefined' ? matchMedia('(prefers-reduced-motion: reduce)') : undefined;
function subscribe(change: () => void) {
  motion?.addEventListener('change', change);
  document.addEventListener('visibilitychange', change);
  return () => {
    motion?.removeEventListener('change', change);
    document.removeEventListener('visibilitychange', change);
  };
}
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
  const [failed, setFailed] = useState('');
  useEffect(() => {
    if (!enabled) return;
    if (typeof IntersectionObserver === 'undefined') return setVisible(true);
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, [enabled]);

  const playing = enabled && visible && failed !== item.src;
  const lottie = item.format === 'lottie';
  const image = <img ref={ref} alt={label} draggable={false} loading="lazy" decoding="async"
    className={lottie ? undefined : className}
    src={playing && !lottie ? item.src : item.preview} onError={() => setFailed(item.src)} />;
  if (!lottie) return image;
  return (
    <span className={className + ' emoji-vector'}>
      {image}
      {playing && <VectorCanvas key={item.src} src={item.src} />}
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
      const stop = await play(canvas, src);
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
}) {
  const item = 'item' in props ? props.item : customEmoji.get(props.value);
  if (!item) return 'value' in props && (props.glyphClass
    ? <span className={props.glyphClass}>{props.value}</span> : props.value);
  const { label = item.title, className = 'emoji-art' } = props;
  if (item.animated) return <AnimatedEmoji item={item} label={label} className={className} />;
  return <img alt={label} className={className} src={item.src} draggable={false} loading="lazy"
    decoding="async" style={item.pixel ? { imageRendering: 'pixelated' } : undefined} />;
}
