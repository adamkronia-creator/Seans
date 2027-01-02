import { useId, useState, type KeyboardEvent, type ReactNode, type Ref } from 'react';
import { IconClose } from '../ChatParts/ChatIcons';
import Back from '../../assets/icons/solar/arrow-left.svg?react';
import { IconSearch } from '../icons';
import './SearchField.css';

interface SearchFieldProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  hints?: readonly string[];
  /** Элемент у правого края поля (кнопка фильтра) */
  trailing?: ReactNode;
  /** Кнопка «Очистить» у правого края, пока в поле есть текст; поле остаётся в фокусе */
  onClear?: () => void;
  onDismiss?: () => void;
  /** Поиск внутри списка. Стрелка сбрасывает поиск, оставляя список открытым. */
  inline?: boolean;
  autoFocus?: boolean;
  inputRef?: Ref<HTMLInputElement>;
  onFocus?: () => void;
  onBlur?: () => void;
  onKeyDown?: (e: KeyboardEvent<HTMLInputElement>) => void;
}

export function SearchField({
  value, onChange, placeholder, hints, trailing, inline, autoFocus,
  onClear = inline ? () => onChange('') : undefined, onDismiss, inputRef, onFocus, onBlur, onKeyDown,
}: SearchFieldProps) {
  const id = useId();

  const [focused, setFocused] = useState(false);
  const clearable = !!onClear && value !== '';
  const active = !!onDismiss || !!inline && (focused || clearable);
  const dismiss = () => {
    if (onDismiss) return onDismiss();
    document.getElementById(id)?.blur();
    setFocused(false);
    if (clearable) onClear();
  };
  const handleKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    onKeyDown?.(event);
    if (event.defaultPrevented) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      event.currentTarget.blur();
    } else if (event.key === 'Escape' && active) {
      event.preventDefault();
      event.stopPropagation();
      if (clearable) onClear();
      else dismiss();
    }
  };

  return (
    <div
      className={`search-field${trailing || onClear ? ' search-field--trailing' : ''}`}
      data-search-active={active ? '' : undefined}
      onFocus={inline ? () => setFocused(true) : undefined}
      onBlur={inline ? (e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false);
      } : undefined}
      onClick={(e) => {
        if (e.target === e.currentTarget) document.getElementById(id)?.focus({ preventScroll: true });
      }}
    >
      {active ? (
        <button className="search-field__back" aria-label="Закрыть поиск" type="button"
          onMouseDown={(e) => e.preventDefault()} onClick={dismiss}>
          <Back aria-hidden="true" />
        </button>
      ) : <label htmlFor={id} className="search-field__icon">
        <IconSearch aria-hidden="true" />
        <span className="visually-hidden">{placeholder ?? 'Поиск'}</span>
      </label>}
      <input
        ref={inputRef}
        id={id}
        autoFocus={autoFocus}
        aria-label={active ? placeholder ?? 'Поиск' : undefined}
        className="search-field__input"
        type="search"
        value={value}
        placeholder={placeholder}
        aria-description={hints?.join('. ')}
        title={hints?.join('. ')}
        onChange={(e) => onChange(e.target.value)}
        onFocus={onFocus}
        onBlur={onBlur}
        onKeyDown={handleKey}
        name="dialog-search"
        enterKeyHint="search"
        autoComplete="off"
        data-lpignore="true"
        data-1p-ignore="true"
        data-form-type="other"
      />
      {onClear && (
        // mousedown не отдаёт фокус кнопке: после очистки можно сразу печатать
        <button
          type="button"
          className="search-field__clear"
          disabled={!clearable}
          aria-hidden={!clearable}
          aria-label="Очистить запрос"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            onClear();
            document.getElementById(id)?.focus({ preventScroll: true });
          }}
        >
          <IconClose />
        </button>
      )}
      {trailing}
    </div>
  );
}
