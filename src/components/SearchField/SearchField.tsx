import { useId, type KeyboardEvent, type ReactNode, type Ref } from 'react';
import { IconClose } from '../ChatParts/ChatIcons';
import Back from '../../assets/icons/solar/arrow-left.svg?react';
import { IconSearch } from '../icons';
import './SearchField.css';

interface SearchFieldProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  /** Элемент у правого края поля (кнопка фильтра) */
  trailing?: ReactNode;
  /** Кнопка «Очистить» у правого края, пока в поле есть текст; поле остаётся в фокусе */
  onClear?: () => void;
  onDismiss?: () => void;
  inputRef?: Ref<HTMLInputElement>;
  onFocus?: () => void;
  onBlur?: () => void;
  onKeyDown?: (e: KeyboardEvent<HTMLInputElement>) => void;
}

export function SearchField({ value, onChange, placeholder, trailing, onClear, onDismiss, inputRef, onFocus, onBlur, onKeyDown }: SearchFieldProps) {
  const id = useId();
  const clearable = !!onClear && value !== '';
  return (
    <div className={`search-field${trailing || onClear ? ' search-field--trailing' : ''}`}>
      {onDismiss ? (
        <button className="search-field__back" aria-label="Закрыть поиск" type="button" onClick={onDismiss}>
          <Back aria-hidden="true" />
        </button>
      ) : <label htmlFor={id} className="search-field__icon">
        <IconSearch aria-hidden="true" />
        <span className="visually-hidden">{placeholder ?? 'Поиск'}</span>
      </label>}
      <input
        ref={inputRef}
        id={id}
        aria-label={onDismiss ? placeholder ?? 'Поиск' : undefined}
        className="search-field__input"
        type="search"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        onFocus={onFocus}
        onBlur={onBlur}
        onKeyDown={onKeyDown}
        name="dialog-search"
        enterKeyHint="search"
        autoComplete="nope"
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
