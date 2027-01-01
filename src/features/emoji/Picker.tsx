import { Button } from '../../components/Controls/Button';
import { usePreviewTitle } from './useEmojiMatches';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { watchPickerSearch } from './pickerSearch';
import { guardBack } from '../../router';
import { useBackHandler } from '../../utils/backHandler';
import { SearchField } from '../../components/SearchField/SearchField';
import { usePickerGesture } from './usePickerGesture';
import Settings from '../../assets/icons/solar/settings.svg?react';
import { type EmojiPackId } from '../../data/customEmoji';
import { PauseArt } from './EmojiRenderer';
import { PackManager } from './PackManager';
import { EmojiPreview, type Preview, type ShowPreview } from './EmojiButton';
import { remember } from './emojiHistory';
import { EraseButton, eraseQuery } from './EraseButton';
import './EmojiPanel.css';
import { EmojiList } from './EmojiList';
import type { EmojiPanelProps } from './EmojiGrid';

export function EmojiPanel({ onPick, keyboardNavigation = true, onErase, onClose, hidden, canErase }: EmojiPanelProps) {
  const gestures = usePickerGesture();
  const [background, setBackground] = useState(document.hidden);
  useEffect(() => {
    const visibility = () => setBackground(document.hidden);
    document.addEventListener('visibilitychange', visibility);
    return () => document.removeEventListener('visibilitychange', visibility);
  }, []);
  const [manager, setManager] = useState(false);
  const [detail, setDetail] = useState<EmojiPackId>();
  const [search, setSearch] = useState('');
  const [focused, setFocused] = useState(false);
  const [preview, setPreview] = useState<Preview>();
  const previewTitle = usePreviewTitle(preview?.value);
  const [notice, setNotice] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const origin = useRef<HTMLButtonElement | null>(null);
  useLayoutEffect(() => {
    if (preview || !origin.current) return;
    const target = origin.current.isConnected ? origin.current :
      gestures.ref.current?.querySelector<HTMLButtonElement>('[aria-selected="true"]');
    origin.current = null;
    target?.focus({ preventScroll: true });
  }, [preview]);
  const query = search.trim();
  const searching = focused || !!search;
  const pendingKey = useRef<'Enter' | 'ArrowDown'>();
  useLayoutEffect(() => { pendingKey.current = undefined; }, [query, focused, manager, hidden]);
  // Нажатие может опередить первый ответ поискового потока.
  const resultsReady = useCallback((button: HTMLButtonElement | null) => {
    const key = pendingKey.current;
    pendingKey.current = undefined;
    if (!key || !button || document.activeElement !== input.current) return;
    if (key === 'ArrowDown') button.focus();
    else button.click();
  }, []);

  const nested = !!preview && !preview.holding || manager || searching;
  useLayoutEffect(() => focused && input.current ? watchPickerSearch(input.current) : undefined, [focused]);

  const clear = () => {
    input.current?.blur();
    setSearch('');
    setFocused(false);
  };
  const back = () => {
    if (preview) setPreview(undefined);
    else if (detail) setDetail(undefined);
    else if (manager) setManager(false);
    else if (searching) clear();
    else onClose?.();
  };
  useBackHandler(nested, back);
  const latest = useRef(back);
  useLayoutEffect(() => { latest.current = back; });
  useEffect(() => nested ? guardBack(() => latest.current()) : undefined, [nested, !!preview, manager, detail]);
  useEffect(() => {
    if (!nested && !onClose) return;
    const escape = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return;
      event.preventDefault();
      event.stopPropagation();
      latest.current();
    };
    document.addEventListener('keydown', escape, true);
    return () => document.removeEventListener('keydown', escape, true);
  }, [nested, onClose]);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(false), 2200);
    return () => window.clearTimeout(timer);
  }, [notice]);
  useEffect(() => {
    if ((!onErase && !searching) || manager || preview) return;
    const erase = (event: globalThis.KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.altKey || event.metaKey || event.ctrlKey ||
          event.shiftKey || (event.key !== 'Backspace' && event.key !== 'Delete')) return;
      const target = event.target;
      const panel = gestures.ref.current;
      if (!panel || panel.closest('[inert]') || !(target instanceof HTMLElement) || target.closest('input, textarea, [contenteditable]') ||
          (target !== document.body && !panel.contains(target))) return;
      event.preventDefault();
      if (searching) {
        if (input.current) eraseQuery(input.current, setSearch, event.key === 'Delete');
      } else onErase?.(event.key === 'Delete');
    };
    document.addEventListener('keydown', erase);
    return () => document.removeEventListener('keydown', erase);
  }, [onErase, manager, preview, searching]);
  const pick = useCallback((emoji: string) => {
    if (onPick(emoji) === false) return setNotice(true);
    setNotice(false);
    remember(emoji);
    setPreview(undefined);
  }, [onPick]);
  const show = useCallback<ShowPreview>((next, button) => {
    if (button && !next?.holding) {
      origin.current = button;
      input.current?.blur();
    }
    setPreview(previous => previous?.holding === next?.holding && previous?.value === next?.value ? previous : next);
  }, []);
  const manage = () => {
    input.current?.blur();
    setManager(true);
  };
  const placeholder = 'Поиск эмодзи';
  const searchRow = (
    <div className="emoji-panel__search">
      <SearchField inline inputRef={input} value={search} onChange={setSearch} placeholder={placeholder}
        onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
        onDismiss={searching ? clear : undefined}
        onKeyDown={e => {
          if (e.nativeEvent.isComposing) return;
          if (e.key !== 'ArrowDown' && e.key !== 'Enter') return;
          e.preventDefault();
          e.stopPropagation();
          const result = gestures.ref.current?.querySelector<HTMLButtonElement>(
            query ? '.emoji-panel__results [data-emoji]' : '.emoji-panel__group [tabindex="0"][data-emoji]');
          if (query && !result && !e.repeat) pendingKey.current = e.key;
          else if (e.key === 'ArrowDown') result?.focus();
          else if (query && !e.repeat) result?.click();
        }} />
    </div>
  );
  return (
    <div className="emoji-panel" data-no-swipe data-swipe-lock role="group" aria-label="Эмодзи и наборы">
      <div className="picker-wallpaper" aria-hidden />
      <div className="emoji-panel__content" {...gestures} data-holding={preview?.holding || undefined}
        {...(preview && !preview.holding ? { inert: '' } : {})}
        onMouseDown={event => {
          // Иначе blur опустит панель под клавиатуру между mousedown и click.
          if (focused && (event.target as Element).closest('button')) event.preventDefault();
        }}>
        <Button className="pack-icon emoji-panel__settings" aria-haspopup="dialog"
          aria-label="Настроить эмодзи" onClick={manage}><Settings /></Button>
        <PauseArt.Provider value={background || !!hidden || manager || !!preview && !preview.holding}>
          <EmojiList query={query} clear={clear} searching={searching} resultsReady={resultsReady}
            onPick={pick} keyboardNavigation={keyboardNavigation} setPreview={show}>{searchRow}</EmojiList>
        </PauseArt.Provider>
        {(onErase || searching) && <EraseButton key={String(searching)} disabled={searching ? !search : !canErase}
          erase={() => searching ? input.current && eraseQuery(input.current, setSearch) : onErase?.()} />}
        {onClose && !searching && <Button className="pack-link" onClick={onClose}>Готово</Button>}
        {notice && <span className="pack-notice" role="status">Недостаточно места в названии</span>}
      </div>
      {preview && <EmojiPreview key={preview.value} preview={preview} close={back} pick={pick}
        title={previewTitle} />}
      {manager && <PackManager back={back} detail={detail} open={setDetail} />}
    </div>
  );
}
