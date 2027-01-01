import { Button } from '../../components/Controls/Button';
import { useEffect, useRef } from 'react';

// selectionStart/End используют индексы UTF-16. Не разрываем составные эмодзи.
export function eraseQuery(input: HTMLInputElement, change: (value: string) => void, forward = false) {
  const { value } = input;
  let start = input.selectionStart ?? value.length;
  let end = input.selectionEnd ?? start;
  if (start === end) {
    const Segmenter = (Intl as typeof Intl & {
      Segmenter?: new () => { segment(text: string): Iterable<{ segment: string }> };
    }).Segmenter;
    const units = Segmenter ? Array.from(new Segmenter().segment(value), part => part.segment) :
      value.match(/\p{Regional_Indicator}{2}|.(?:[\p{Mark}\p{Emoji_Modifier}]|\u200D.)*/gsu) ?? [];
    let offset = 0;
    const target = forward ? start : start - 1;
    for (const unit of units) {
      if (target >= offset && target < offset + unit.length) {
        start = offset;
        end = offset + unit.length;
        break;
      }
      offset += unit.length;
    }
  }
  input.setRangeText('', start, end, 'start');
  change(input.value);
}

export function EraseButton({ disabled, erase }: { disabled: boolean; erase: () => void }) {
  const timer = useRef<number>();
  const repeated = useRef(false);
  const latest = useRef(erase);
  latest.current = erase;
  const stop = () => window.clearTimeout(timer.current);
  useEffect(() => {
    window.addEventListener('blur', stop);
    return () => { stop(); window.removeEventListener('blur', stop); };
  }, [disabled]);
  return (
    <Button className="pack-icon emoji-panel__erase" disabled={disabled}
      aria-label="Удалить символ" onContextMenu={e => e.preventDefault()}
      onPointerDown={e => {
        if (!e.isPrimary || e.button !== 0) return;
        repeated.current = false;
        e.currentTarget.setPointerCapture(e.pointerId);
        const repeat = () => {
          repeated.current = true;
          latest.current();
          timer.current = window.setTimeout(repeat, 85);
        };
        timer.current = window.setTimeout(repeat, 430);
      }}
      onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop}
      onClick={e => { if (!e.detail || !repeated.current) erase(); }}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round" aria-hidden>
        <path d="M9 4.5h10a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3H9L2 12zM12 9l6 6m0-6-6 6" />
      </svg>
    </Button>
  );
}
