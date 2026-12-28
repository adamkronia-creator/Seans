import { useLayoutEffect, useRef, type CSSProperties } from 'react';
import { useAvatarSrc } from '../../data/profile';
import { isSeen, type StoryAuthor } from '../../data/stories';
import './StoryStrip.css';

interface Props {
  contacts: StoryAuthor[];
  own?: StoryAuthor;
  onOpen: (id: string, anchor: HTMLElement) => void;
  onAdd: () => void;
}

/** Прочитанные сегменты серые, новые сохраняют градиент. */
function ring(author: StoryAuthor): CSSProperties {
  const count = author.stories.length;
  const step = 360 / count;
  const gap = count > 1 ? Math.min(3, step * .14) : 0;
  const segments = author.stories.map((story, i) => {
    const tone = isSeen(story.id) ? 'var(--story-read)' : 'transparent';
    return `${tone} ${i * step}deg ${(i + 1) * step}deg`;
  });
  return {
    backgroundImage: `conic-gradient(${segments.join(',')}), linear-gradient(145deg, #32d49d, #00a9ee 52%, #467aff)`,
    maskImage: gap ? `repeating-conic-gradient(transparent 0deg ${gap}deg, black ${gap}deg ${step}deg)` : undefined,
  };
}

export function StoryStrip({ contacts, own, onOpen, onAdd }: Props) {
  const mine = useAvatarSrc();
  const rail = useRef<HTMLDivElement>(null);
  const all = [own, ...contacts];
  const order = contacts.map(a => a.id).join('|');

  // Кружки в шапке и в ленте — одни и те же элементы. Измеряем только
  // неподвижные места под них, чтобы не читать геометрию в кадрах жеста.
  useLayoutEffect(() => {
    const track = rail.current;
    const toggle = track?.closest('header')?.querySelector<HTMLElement>('.story-toggle');
    if (!track || !toggle) return;
    const stack = track.querySelectorAll<HTMLElement>('[data-stack]');
    const size = 30;
    const spacing = 19;
    const heading = toggle.parentElement!;
    heading.style.setProperty('--stack-size', (size + (stack.length - 1) * spacing) + 'px');
    const measure = () => {
      const start = toggle.getBoundingClientRect();
      stack.forEach((face, i) => {
        const cell = face.parentElement!.getBoundingClientRect();
        const x = start.left + start.width / 2 + (i - (stack.length - 1) / 2) * spacing;
        const y = start.top + start.height / 2;
        face.style.setProperty('--from-x', (x - cell.left - cell.width / 2 - track.scrollLeft) + 'px');
        face.style.setProperty('--from-y', (y - cell.top - face.offsetHeight / 2) + 'px');
        face.style.setProperty('--from-scale', String(size / face.offsetHeight));
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(track);
    observer.observe(heading);
    return () => observer.disconnect();
  }, [order]);

  return (
    <div className="story-strip" role="group" aria-label="Истории">
      <div className="story-rail" ref={rail} data-hscroll>
        {all.map((author, i) => {
          const self = i === 0;
          const name = self ? 'Моя история' : author!.name.split(' ')[0];
          const unseen = author?.stories.filter(s => !isSeen(s.id)).length ?? 0;
          const label = author ? `Истории: ${author.name}, непросмотренных ${unseen}` : 'Добавить историю';
          const stack = contacts.length ? i > 0 && i <= 3 : self;
          return (
            <div className="story-cell" key={author?.id ?? 'me'}>
              <button type="button" className="story-link" aria-label={label}
                onClick={e => author ? onOpen(author.id, e.currentTarget.firstElementChild as HTMLElement) : onAdd()}>
                <span className="story-portrait" data-stack={stack || undefined} aria-hidden="true">
                  {author && <span className="story-arc" style={ring(author)} />}
                  <img src={self ? mine : author?.avatar} alt="" draggable={false} />
                  {!author && <span className="story-plus" />}
                </span>
                <span className="story-caption">{name}</span>
              </button>
              {self && own && <button type="button" className="story-plus" aria-label="Добавить историю" onClick={onAdd} />}
            </div>
          );
        })}
      </div>
    </div>
  );
}
