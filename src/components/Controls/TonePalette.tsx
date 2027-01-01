import type { CSSProperties } from 'react';
import { Button } from './Button';
import './TonePalette.css';

interface Tone {
  id: string;
  label: string;
  swatch: string;
}

type PaletteProps<T extends Tone> = {
  colors: readonly T[];
  selected: (color: T) => boolean;
  onChoose: (color: T) => void;
} & ({ label: string; labelledBy?: never } | { label?: never; labelledBy: string });

/** Редактор хранит идентификатор цвета, сборники хранят значение CSS. */
export function TonePalette<T extends Tone>({ colors, selected, onChoose, label, labelledBy }: PaletteProps<T>) {
  return (
    <div className="tone-palette" role="radiogroup" aria-label={label} aria-labelledby={labelledBy}>
      {colors.map(color => (
        <Button
          key={color.id}
          className="tone-swatch"
          role="radio"
          aria-checked={selected(color)}
          aria-label={color.label}
          data-outline={color.id === 'white' || color.id === 'black' || color.id.startsWith('chip-') || undefined}
          style={{ '--swatch': color.swatch } as CSSProperties}
          onClick={() => onChoose(color)}
        />
      ))}
    </div>
  );
}
