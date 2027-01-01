import { Button } from '../../components/Controls/Button';
import { createPortal } from 'react-dom';
import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { useAvatarSrc } from '../../data/profile';
import { isSeen, setStoriesHidden, type StoryAuthor } from '../../data/stories';
import { ChipMenu } from '../../components/FolderMenu/ChipMenu';
import Eye from '../../assets/icons/solar/eye.svg?react';
import EyeClosed from '../../assets/icons/solar/eye-closed.svg?react';
import { useLongPress } from '../../utils/useLongPress';
import './StoryStrip.css';

interface Props {
  contacts: StoryAuthor[];
  own?: StoryAuthor;
  onOpen: (id: string, anchor: HTMLElement) => void;
  onAdd?: () => void;
  onMoved: (message: string) => void;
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

function StoryCell({ author, stack, onOpen, onAdd, onMoved, avatar }: Pick<Props, 'onOpen' | 'onAdd' | 'onMoved'> & {
  author?: StoryAuthor;
  avatar?: string;
  stack: boolean;
}) {
  const [opener, setOpener] = useState<HTMLElement | null>(null);
  const { handlers, swallow } = useLongPress(onAdd ? undefined : setOpener);
  const unseen = author?.stories.filter(s => !isSeen(s.id)).length ?? 0;
  const label = author ? `Истории: ${author.name}, непросмотренных ${unseen}` : 'Добавить историю';
  const screen = opener?.closest('.screen');
  return (
    <div className="story-cell">
      <Button className="story-link" aria-label={label} {...handlers}
        onClick={e => {
          if (swallow(e)) return;
          if (author) onOpen(author.id, e.currentTarget.firstElementChild as HTMLElement);
          else onAdd?.();
        }}>
        <span className="story-portrait" data-stack={stack || undefined} aria-hidden="true">
          {author && <span className="story-arc" style={ring(author)} />}
          <img src={avatar} alt="" draggable={false} />
          {!author && <span className="story-plus" />}
        </span>
        <span className="story-caption">{onAdd ? 'Моя история' : author?.name.split(' ')[0]}</span>
      </Button>
      {onAdd && author && <Button className="story-plus" aria-label="Добавить историю" onClick={onAdd} />}
      {opener && screen && author && createPortal(
        <ChipMenu label={`Истории: ${author.name}`} opener={opener} anchor={opener.getBoundingClientRect()}
          onClose={() => setOpener(null)} items={[{
            key: 'visibility',
            Icon: author.hidden ? Eye : EyeClosed,
            label: author.hidden ? 'Вернуть в ленту' : 'Скрыть истории',
            run: () => {
              setStoriesHidden(author.id, !author.hidden);
              onMoved(author.hidden ? 'Истории возвращены в ленту' : 'Истории перенесены в архив');
            },
          }]} />,
        screen,
      )}
    </div>
  );
}

/** В архиве показываем только скрытых авторов, без кнопки создания и сворачивания. */
export function StoryStrip({ contacts, own, onOpen, onAdd, onMoved }: Props) {
  const mine = useAvatarSrc();
  const rail = useRef<HTMLDivElement>(null);
  const order = contacts.map(a => a.id).join('|');

  // Кружки в шапке и в ленте — одни и те же элементы. Измеряем только
  // неподвижные места под них, чтобы не читать геометрию в кадрах жеста.
  useLayoutEffect(() => {
    const track = rail.current;
    const toggle = track?.closest('header')?.querySelector<HTMLElement>('.story-toggle');
    if (!track || !toggle) return;
    const stack = track.querySelectorAll<HTMLElement>('[data-stack]');
    const size = 32;
    const spacing = 16;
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
    <div className="story-strip" role="group" aria-label={onAdd ? 'Истории' : 'Скрытые истории'}
      data-open={onAdd ? undefined : ''}>
      <div className="story-rail" ref={rail} data-hscroll>
        {onAdd && <StoryCell author={own} stack={!contacts.length} avatar={mine}
          onOpen={onOpen} onAdd={onAdd} onMoved={onMoved} />}
        {contacts.map((author, i) => (
          <StoryCell key={author.id} author={author} stack={Boolean(onAdd) && i < 3}
            avatar={author.avatar} onOpen={onOpen} onMoved={onMoved} />
        ))}
      </div>
    </div>
  );
}
