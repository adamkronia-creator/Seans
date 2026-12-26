import { endOfInput, ProseInput, readProse, writeProse } from '../Prose/ProseInput';
import { MediaReview, Replies, VoiceCapture } from '../AttachSheet/ComposeTools';
import { getDraft, saveDraft } from '../../data/chatSession';
import IconPlane from '../../assets/icons/solar/plane-bold.svg?react';
import IconDone from '../../assets/icons/solar/check.svg?react';
import { memo, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type KeyboardEvent, type ReactNode } from 'react';
import IconKeyboard from '../../assets/icons/keyboard.svg?react';
import { isWhiteBackground } from '../../utils/appearance';
import { useDictation } from '../../utils/useDictation';
import { reducedMotion } from '../../utils/swipe';
import { guardBack } from '../../router';
import { useBackHandler } from '../../utils/backHandler';
import { EmojiPanel } from './EmojiPanel';
import { IconClose, IconReply } from '../ChatParts/ChatIcons';
import { IconAttach, IconEmoji, IconMicrophone } from '../icons';
import { IconPenNew } from '../GroupUi/GroupIcons';
import { AttachSheet } from '../AttachSheet/AttachSheet';
import './MessageInput.css';

const ComposerEmojiPanel = memo(EmojiPanel);

interface MessageInputProps {
  draftId?: string;
  /** false — отправка не принята (например, текст не помещается в выбранную сеть): текст остаётся в поле */
  onSend: (text: string) => boolean | void;
  /** Высота панели поменялась (открылась панель эмодзи): ленту нужно удержать внизу */
  onLayoutChange?: () => void;
  greetingRef?: React.Ref<() => void>;
  /** Сообщение, на которое пишется ответ; с edit — сообщение, которое правится (плашка «Редактирование») */
  reply?: { name: string; text: string; edit?: boolean };
  onCancelReply?: () => void;
  /** Правка: текст сообщения встаёт в поле, отправка заменяет его (key меняется — поле заполняется заново; пропал — поле очищается) */
  edit?: { key: string; text: string };
  /** Подпись пустого поля и название поля для экранных читалок */
  placeholder?: string;
  /** У заметок и сведений нет вложений, их можно сохранить по Ctrl/⌘ + Enter */
  extras?: boolean;
  /** Страница с полем сейчас на экране: на компьютере (с мышью) курсор сразу встаёт в поле, на телефоне — нет, чтобы не выезжала клавиатура */
  active?: boolean;
  /** Выбраны файлы кнопкой «Прикрепить» */
  onAttach?: (files: File[], caption: string) => void;
  /** Кнопки «Прикрепить» нет (в группе запрещены фото и файлы); микрофон остаётся */
  noAttach?: boolean;
  /** Тест или задание выбраны в окне «Прикрепить» (только в переписке с клиентом; без этих полей плиток нет) */
  onAttachTest?: (id: string) => void;
  onAttachTask?: (id: string) => void;
  /** Писать нельзя: вместо поля стоит эта строка («Отключить звук» у подписчика канала, «Медленный режим: 0:24») */
  bar?: ReactNode;
  /** Свой элемент в начале капсулы: у комментария — фото, от чьего имени он будет написан */
  lead?: ReactNode;
  /** Полоса над капсулой (под плашкой ответа), которой нужен набранный текст: в канале — «Также в Telegram, ВК» и предупреждение о длине */
  above?: (draft: string) => ReactNode;
}

/**
 * Круглая кнопка справа в поле ввода. Микрофон сменяется на «Отправить», как только появился текст, и наоборот: кнопка, что появилась
 * после показа поля, выскакивает с пружинкой (класс ставится один раз при её создании), а показанная вместе с полем стоит как стояла.
 */
function RoundButton({ settled, className, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { settled: boolean }) {
  const [pop] = useState(settled);
  return <button type="button" className={`${className}${pop ? ' composer__round--pop' : ''}`} {...props} />;
}

// Для замера всегда оставляем ширину между кнопками. Если ориентироваться на
// ширину самого поля, то после раскрытия текст снова уместится в одну строку.
function useComposerLayout(enabled: boolean, text: string, input: React.RefObject<HTMLDivElement>) {
  const measureRef = useRef<HTMLDivElement>(null);
  const [overflow, setOverflow] = useState(false);
  const expanded = enabled && (overflow || /[\n\u2028]/.test(text));
  const check = useCallback(() => {
    const measure = measureRef.current;
    const line = measure?.firstElementChild;
    if (measure && line) setOverflow(line.getBoundingClientRect().width > measure.getBoundingClientRect().width);
  }, []);

  useLayoutEffect(check, [check, text, enabled]);
  useLayoutEffect(() => {
    const measure = measureRef.current;
    if (!measure || !measure.firstElementChild) return;
    const observer = new ResizeObserver(check);
    observer.observe(measure);
    observer.observe(measure.firstElementChild);
    return () => observer.disconnect();
  }, [enabled, check]);

  // Сетка двигает кнопки вниз. Сдвигаем текст от прежнего края и открываем
  // новые строки только по мере освобождения места под ними.
  const previous = useRef(expanded);
  useLayoutEffect(() => {
    const field = input.current;
    const measure = measureRef.current;
    const changed = previous.current !== expanded;
    previous.current = expanded;
    if (!changed || !field || !measure || reducedMotion()) return;
    const compact = measure.getBoundingClientRect();
    const panel = measure.parentElement!.getBoundingClientRect();
    const inset = parseFloat(getComputedStyle(measure.parentElement!).paddingLeft);
    const shift = compact.left - panel.left - inset;
    const extra = panel.width - 2 * inset - compact.width;
    const animation = field.animate(expanded ? [
      { transform: `translateX(${shift}px)`, clipPath: `inset(0 ${extra}px calc(100% - var(--space-9)) 0)` },
      { transform: 'translateX(0)', clipPath: 'inset(0)' },
    ] : [
      { transform: `translateX(${-shift}px)` },
      { transform: 'translateX(0)' },
    ], { duration: 220, easing: 'cubic-bezier(.25,.8,.25,1)' });
    return () => animation.cancel();
  }, [expanded, input]);

  return { expanded, measureRef };
}

// При уменьшении поля держим строку с курсором в кадре, не вызывая экранную клавиатуру.
function revealCaret(field: HTMLElement, range: Range | null) {
  if (!range || !field.contains(range.commonAncestorContainer) || field.scrollHeight <= field.clientHeight) return;
  const caret = range.getBoundingClientRect();
  if (!caret.height) return;
  const top = field.getBoundingClientRect().top + field.clientTop;
  const bottom = top + field.clientHeight;
  if (caret.top < top) field.scrollTop += caret.top - top;
  else if (caret.bottom > bottom) field.scrollTop += caret.bottom - bottom;
}

export function MessageInput({ draftId, onSend, greetingRef, onLayoutChange, reply, onCancelReply, edit, placeholder = 'Сообщение', extras = true, active, onAttach, noAttach = false, onAttachTest, onAttachTask, bar, lead, above }: MessageInputProps) {
  const [text, setText] = useState(() => draftId ? getDraft(draftId) : '');
  const [closingEmoji, setClosingEmoji] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const settled = useRef(false);
  useEffect(() => {
    settled.current = true;
  }, []);
  const fileRef = useRef<HTMLInputElement>(null);
  const photoRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const [tool, setTool] = useState<'voice' | 'replies' | File[]>();
  const [attaching, setAttaching] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLDivElement>(null);
  // Последняя позиция курсора в поле: нужна, чтобы вставить эмодзи, когда поле не в фокусе
  const savedRange = useRef<Range | null>(null);
  // Обработчик меняется при каждой перерисовке чата: наблюдатель ниже держит свежий, а сам не пересоздаётся
  const layoutRef = useRef(onLayoutChange);
  useEffect(() => {
    layoutRef.current = onLayoutChange;
  });

  const syncHeight = useRef<() => void>();
  const docked = extras && isWhiteBackground();
  const hasText = text.trim().length > 0;

  const { expanded, measureRef } = useComposerLayout(docked && !bar, text, inputRef);

  // Панель лежит поверх страницы, поэтому сообщает ей свою высоту: --page-bottom — сколько снизу оставить ленте (панель и промежуток над ней).
  // Высота меняется, когда поле растёт на несколько строк, появляется плашка ответа или открывается панель эмодзи
  useEffect(() => {
    const wrap = wrapRef.current;
    const page = wrap?.closest<HTMLElement>('.swipe-pager__page');
    if (!wrap || !page) return;
    let last = -1;
    const apply = () => {
      // Панель выбора временно заменяет поле. Сохраняем отступ и положение ленты.
      if (last >= 0 && wrap.querySelector('.composer__select')) return;
      const height = wrap.offsetHeight;
      if (height === last) return;
      const first = last < 0;
      last = height;
      page.style.setProperty('--page-bottom', `calc(${height}px + var(--space-2))`);
      page.style.setProperty('--down-gap', 'var(--space-2)'); // кнопке «в конец страницы» до 16 над капсулой не хватает 8
      // Лента подстраивается под новый отступ после перерисовки; при первом замере её ставит на место сам чат
      if (!first) layoutRef.current?.();
    };
    syncHeight.current = apply;
    const observer = new ResizeObserver(apply);
    observer.observe(wrap);
    apply();
    return () => {
      syncHeight.current = undefined;
      observer.disconnect();
      page.style.removeProperty('--page-bottom');
      page.style.removeProperty('--down-gap');
    };
  }, []);

  // При показе клавиатуры браузер может одновременно уменьшать видимую
  // область и сдвигать её к курсору. Следим за обоими краями в том же кадре.
  useLayoutEffect(() => {
    const viewport = window.visualViewport;
    const wrap = wrapRef.current;
    const field = inputRef.current;
    const chat = wrap?.closest<HTMLElement>('.chat');
    if (!docked || !viewport || !wrap || !field || !chat || active === false) return;
    const resize = () => layoutRef.current?.();
    let inset = 0;
    let followTimer: number | undefined;
    const stopFollowing = () => wrap.removeAttribute('data-keyboard-moving');
    const fit = () => {
      // После blur клавиатура может ещё уезжать. Не опускаем поле раньше неё.
      const tracking = document.activeElement === field || wrap.hasAttribute('data-keyboard');
      const height = document.documentElement.clientHeight;
      const hidden = height - viewport.height;
      const keyboard = tracking && viewport.scale === 1 && hidden > 1;
      const top = keyboard ? Math.max(0, viewport.offsetTop + window.scrollY) : 0;
      chat.style.setProperty('--chat-pan', top ? `${top}px` : '');

      const next = keyboard ? hidden : 0;
      if (next === inset) return;
      // Некоторые браузеры передают каждый кадр клавиатуры, другие — только
      // конечную высоту. Сглаживаем только большой скачок за один кадр.
      const follow = viewport.scale !== 1 || Math.abs(next - inset) < Math.min(150, height / 4);
      window.clearTimeout(followTimer);
      wrap.toggleAttribute('data-keyboard-moving', follow);
      if (follow) followTimer = window.setTimeout(stopFollowing, 80);
      inset = next;
      wrap.style.setProperty('--composer-keyboard', inset ? `${inset}px` : '');
      wrap.toggleAttribute('data-keyboard', keyboard);
    };
    const observer = new ResizeObserver(() => revealCaret(field, savedRange.current));
    observer.observe(field);
    window.addEventListener('resize', resize);
    window.addEventListener('scroll', fit);
    fit();
    viewport.addEventListener('resize', fit);
    viewport.addEventListener('scroll', fit);
    field.addEventListener('focus', fit);
    field.addEventListener('blur', fit);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', resize);
      window.removeEventListener('scroll', fit);
      window.clearTimeout(followTimer);
      stopFollowing();
      chat.style.removeProperty('--chat-pan');
      viewport.removeEventListener('resize', fit);
      viewport.removeEventListener('scroll', fit);
      field.removeEventListener('focus', fit);
      field.removeEventListener('blur', fit);
      wrap.style.removeProperty('--composer-keyboard');
      wrap.removeAttribute('data-keyboard');
    };
  }, [docked, active, !!bar]);

  // В плавающей панели закрытие по-прежнему анимируется сдвигом всей ленты.
  useLayoutEffect(() => {
    if (docked && closingEmoji) {
      // Высота плавно меняется в CSS. При быстром повторном открытии сохраняем список.
      const id = window.setTimeout(() => setClosingEmoji(false), 260);
      return () => window.clearTimeout(id);
    }
    const wrap = wrapRef.current;
    const picker = wrap?.querySelector<HTMLElement>('.composer-picker--closing');
    if (!closingEmoji || !wrap || !picker) return;
    const page = wrap.closest('.swipe-pager__page');
    const groups = page?.querySelectorAll<HTMLElement>('.chat__messages > .chat__group');
    const anchor = groups?.[0];
    const before = anchor?.getBoundingClientRect().top;
    syncHeight.current?.();
    const shift = anchor && before !== undefined ? before - anchor.getBoundingClientRect().top : 0;
    const slide = (node: HTMLElement, y: number) => node.animate(
      [{ transform: `translateY(${y}px)` }, { transform: 'translateY(0)' }],
      { duration: 260, easing: 'cubic-bezier(.32,.08,.24,1)', fill: 'backwards' },
    );
    const motion = slide(wrap, wrap.offsetHeight - (picker.offsetTop + picker.offsetHeight));
    const rows = shift && groups ? Array.from(groups, (group) => slide(group, shift)) : [];
    motion.onfinish = () => setClosingEmoji(false);
    return () => {
      motion.cancel();
      rows.forEach((animation) => animation.cancel());
    };
  }, [closingEmoji, docked]);

  // Страница открылась: на компьютере писать можно сразу, не нажимая на поле
  useEffect(() => {
    if (active && !extras && window.matchMedia('(hover: hover) and (pointer: fine)').matches) inputRef.current?.focus({ preventScroll: true });
  }, [active, extras]);

  // Выбран ответ: фокус в поле, ленту удерживаем внизу после появления плашки
  useEffect(() => {
    if (!reply) return;
    inputRef.current?.focus();
    requestAnimationFrame(() => onLayoutChange?.());
  }, [reply]); // eslint-disable-line react-hooks/exhaustive-deps

  // Отдельно держим черновик до входа в правку и восстанавливаем даже после сохранения.
  const beforeEdit = useRef('');
  useLayoutEffect(() => {
    if (draftId && !edit && !editing.current) saveDraft(draftId, text);
  }, [text, draftId, edit]);
  const editing = useRef(false);
  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    if (edit) {
      if (!editing.current) beforeEdit.current = text;
      editing.current = true;
      writeProse(el, edit.text);
      setText(edit.text);
      el.focus();
      const range = endOfInput(el);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
      savedRange.current = range.cloneRange();
      requestAnimationFrame(() => onLayoutChange?.());
    } else if (editing.current) {
      editing.current = false;
      writeProse(el, beforeEdit.current);
      setText(beforeEdit.current);
      savedRange.current = null;
    }
  }, [edit?.key]); // eslint-disable-line react-hooks/exhaustive-deps

  const setPanel = useCallback((open: boolean) => {
    setClosingEmoji(!open && !reducedMotion());
    setEmojiOpen(open);
  }, []);

  const saveRange = () => {
    const sel = window.getSelection();
    const el = inputRef.current;
    if (sel && sel.rangeCount > 0 && el?.contains(sel.anchorNode)) {
      savedRange.current = sel.getRangeAt(0).cloneRange();
    }
  };

  const resumeTyping = () => {
    const field = inputRef.current;
    const range = savedRange.current;
    field?.focus({ preventScroll: true });
    const selection = window.getSelection();
    if (range && selection && field?.contains(range.commonAncestorContainer)) {
      selection.removeAllRanges();
      selection.addRange(range);
    }
  };

  const readText = useCallback(() => inputRef.current ? readProse(inputRef.current) : '', []);

  useImperativeHandle(greetingRef, () => () => {
    const field = inputRef.current;
    if (!field) return;
    field.focus({ preventScroll: true });
    if (readText().trim()) return;
    const greeting = 'Здравствуйте! 👋';
    writeProse(field, greeting);
    setText(greeting);
    window.getSelection()?.collapse(field.lastChild, 1);
    saveRange();
  });

  const submit = () => {
    if (!hasText) return;
    if (onSend(text.trim()) === false) return;
    setText('');
    savedRange.current = null;
    // Фокус остаётся в поле, чтобы можно было сразу писать дальше
    inputRef.current?.focus();
    if (emojiOpen) setPanel(false);
  };

  // Обычный Enter создаёт абзац и в чате, и в заметках.
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if ((!extras || docked) && e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
    }
  };

  // Эмодзи вставляется в место курсора (в конец, если курсора ещё не было)
  const insertText = useCallback((fragment: string) => {
    const el = inputRef.current;
    if (!el) return;
    // После отправки курсор может оказаться перед пустым абзацем. Вставляем внутрь него, чтобы панель не выросла на строку.
    const saved = docked && !readText() ? null : savedRange.current;
    const range = saved && el.contains(saved.commonAncestorContainer) ? saved : endOfInput(el);
    // У многострочного шаблона браузер создаёт те же блоки, что при вставке из буфера.
    if (fragment.includes('\n')) {
      el.focus({ preventScroll: true });
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      document.execCommand('insertText', false, fragment);
      return;
    }
    range.deleteContents();
    const node = document.createTextNode(fragment);
    range.insertNode(node);
    if (docked) range.setStart(node, node.length);
    else range.setStartAfter(node);
    range.collapse(true);
    savedRange.current = range;
    setText(readText());
    if (docked) requestAnimationFrame(() => revealCaret(el, range));
  }, [docked, readText]);

  const { listening, notice, setNotice, toggleMic } = useDictation((spoken) => {
    if (spoken && !readText().trim()) insertText(spoken);
  }, hasText || !!bar || active === false);
  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(''), 3500);
    return () => window.clearTimeout(timeout);
  }, [notice, setNotice]);

  const panelVisible = emojiOpen && !bar;
  useBackHandler(panelVisible, () => setPanel(false));
  useEffect(() => panelVisible ? guardBack(() => setPanel(false)) : undefined, [panelVisible, setPanel]);
  useEffect(() => {
    if (!docked || !panelVisible) return;
    const outside = (event: PointerEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) setPanel(false);
    };
    const escape = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return;
      event.preventDefault();
      setPanel(false);
      wrapRef.current?.querySelector<HTMLButtonElement>('.composer__emoji')?.focus({ preventScroll: true });
    };
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('keydown', escape);
    };
  }, [docked, panelVisible, setPanel]);
  useEffect(() => {
    if (bar || active === false) {
      setEmojiOpen(false);
      setClosingEmoji(false);
    }
  }, [active, bar]);

  const toggleEmoji = () => {
    const field = inputRef.current;
    if (!emojiOpen) {
      if (docked) saveRange();
      field?.blur();
      setPanel(true);
      return;
    }
    setPanel(false);
    resumeTyping();
  };

  const allowFiles = docked && !!onAttach && !noAttach && !edit && !listening && !attaching && !tool;
  const review = (files: FileList) => {
    inputRef.current?.blur();
    if (emojiOpen) setPanel(false);
    setTool(Array.from(files));
  };

  if (bar) {
    return (
      <div ref={wrapRef} className="composer-wrap">
        <div className="composer composer--bar">{bar}</div>
      </div>
    );
  }

  const emojiButton = (
    <button
      type="button"
      className={`composer__emoji${emojiOpen ? ' composer__emoji--active' : ''}`}
      aria-label={emojiOpen ? 'Показать клавиатуру' : 'Эмодзи'}
      aria-expanded={emojiOpen}
      onMouseDown={docked ? e => e.preventDefault() : undefined}
      onClick={toggleEmoji}
    >
      {emojiOpen
        ? docked ? <span className="composer__keyboard" aria-hidden="true" /> : <IconKeyboard aria-hidden="true" />
        : <IconEmoji />}
    </button>
  );

  return (
    <div ref={wrapRef} className={`composer-wrap${docked ? ' composer-wrap--dock' : ''}${emojiOpen ? ' composer-wrap--panel' : ''}`}>
      {reply && (
        <div className="reply-bar">
          {reply.edit ? <IconPenNew className="reply-bar__icon" /> : <IconReply className="reply-bar__icon" />}
          <div className="reply-bar__text">
            <span className="reply-bar__name">{reply.edit ? `Редактирование${reply.name ? ` · ${reply.name}` : ''}` : `Ответ: ${reply.name}`}</span>
            <span className="reply-bar__quote">{reply.text}</span>
          </div>
          <button type="button" className="reply-bar__close" aria-label={reply.edit ? 'Отменить правку' : 'Отменить ответ'} onClick={onCancelReply}>
            <IconClose />
          </button>
        </div>
      )}
      {above?.(text)}
      {notice && <div role="status" className="composer-notice">{notice}</div>}
      {/* Не <form> и не <input>: иначе телефон предлагает пароли, карты и адреса */}
      <div className="composer" data-expanded={expanded || undefined}
        onDragOver={allowFiles ? e => {
          if (!e.dataTransfer.types.includes('Files')) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
          e.currentTarget.setAttribute('data-dragging', '');
        } : undefined}
        onDragLeave={allowFiles ? e => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) e.currentTarget.removeAttribute('data-dragging');
        } : undefined}
        onDrop={allowFiles ? e => {
          e.currentTarget.removeAttribute('data-dragging');
          if (!e.dataTransfer.files.length) return;
          e.preventDefault();
          review(e.dataTransfer.files);
        } : undefined}
      >
        {docked && (
          <div className="composer__measure" aria-hidden="true" ref={measureRef}>
            <span>{text}</span>
          </div>
        )}
        {lead}
        {!docked && emojiButton}
        <div className="composer__field">
          <ProseInput
            inputRef={inputRef}
            className="composer__input"
            value={text}
            aria-label={placeholder}
            placeholder={listening ? 'Слушаю…' : placeholder}
            inputMode="text"
            enterKeyHint="enter"
            autoCapitalize="sentences"
            spellCheck
            onChange={(next) => {
              setText(next);
              saveRange();
              requestAnimationFrame(() => onLayoutChange?.());
            }}
            onPasteCapture={allowFiles ? e => {
              if (!e.clipboardData.files.length) return;
              e.preventDefault();
              e.stopPropagation();
              review(e.clipboardData.files);
            } : undefined}
            onKeyDown={onKeyDown}
            onKeyUp={saveRange}
            onPointerUp={saveRange}
            onBlur={saveRange}
            onFocus={() => emojiOpen && setPanel(false)}
          />
        </div>
        {extras && !noAttach && (
          <>
            {([[fileRef, undefined, undefined], [photoRef, 'image/*', undefined], [cameraRef, 'image/*', 'environment']] as const).map(([ref, accept, capture], i) => (
              <input
                key={i}
                ref={ref}
                type="file"
                accept={accept}
                capture={capture}
                multiple
                hidden
                onChange={(e) => {
                  const files = Array.from(e.target.files ?? []);
                  e.target.value = '';
                  if (files.length) setTool(files);
                }}
              />
            ))}
            <button type="button" className="composer__round composer__attach" hidden={(!docked && hasText) || listening || !!edit} aria-label="Прикрепить"
              aria-haspopup={docked ? 'dialog' : undefined} aria-expanded={docked ? attaching : undefined}
              onMouseDown={docked ? e => e.preventDefault() : undefined}
              onClick={() => {
                if (docked) {
                  saveRange();
                  inputRef.current?.blur();
                  if (emojiOpen) setPanel(false);
                }
                setAttaching(true);
              }}>
              <IconAttach />
            </button>
            {tool === 'voice' && <VoiceCapture onClose={() => setTool(undefined)} review={file => setTool([file])} />}
            {tool === 'replies' && <Replies onClose={() => setTool(undefined)} insert={value => {
              setTool(undefined);
              insertText(value);
              if (docked) resumeTyping();
              else inputRef.current?.focus();
            }} />}
            {Array.isArray(tool) && <MediaReview files={tool} onClose={() => setTool(undefined)} onSend={(items, caption) => {
              onAttach?.(items, caption);
              setTool(undefined);
            }} />}
            {attaching && (
              <AttachSheet
                onVoice={onAttach ? () => { setAttaching(false); setTool('voice'); } : undefined}
                onReplies={() => { setAttaching(false); setTool('replies'); }}
                onGallery={() => photoRef.current?.click()}
                onFile={() => fileRef.current?.click()}
                onCamera={() => cameraRef.current?.click()}
                onPhoto={(url) =>
                  void fetch(url)
                    .then((r) => r.blob())
                    .then((blob) => setTool([new File([blob], 'photo', { type: blob.type || 'image/jpeg' })]))
                    .catch(() => setNotice('Не удалось открыть фото'))
                }
                onTest={onAttachTest}
                onTask={onAttachTask}
                onClose={() => setAttaching(false)}
              />
            )}
          </>
        )}

        {docked && emojiButton}
        {hasText ? (
          <RoundButton
            key={docked ? 'action' : 'send'}
            settled={settled.current}
            className="composer__round composer__round--send"
            aria-label={edit ? 'Сохранить правку' : 'Отправить'}
            onClick={submit}
            onMouseDown={(e) => e.preventDefault()}
          >
            {edit ? <IconDone aria-hidden="true" /> : docked ? <IconPlane aria-hidden="true" /> : <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M2.6 10.6 20.2 3c1.4-.6 2.2.2 1.9 1.8l-3 15.1c-.2 1.3-1.1 1.7-2.2.9l-6-4.5c-.9-.7-.8-1.2-.1-1.9l6.5-6.2c.4-.4.1-.7-.4-.4L8 13.5c-.7.4-1.3.5-2.1.2l-3.3-1.1c-1.5-.5-1.5-1.4 0-2Z" />
            </svg>}
          </RoundButton>
        ) : (
          <RoundButton key={docked ? 'action' : 'mic'} settled={settled.current} className="composer__round composer__mic"
            aria-label={listening ? 'Остановить диктовку' : 'Надиктовать текст'} aria-pressed={listening} onClick={toggleMic}>
            <IconMicrophone />
          </RoundButton>
        )}
      </div>

      {(docked || emojiOpen || closingEmoji) && (
        <div
          className={!docked && closingEmoji ? 'composer-picker composer-picker--closing' : 'composer-picker'}
          {...(closingEmoji ? { inert: '' } : {})}
        >
          {(emojiOpen || closingEmoji) && <ComposerEmojiPanel onPick={insertText} />}
        </div>
      )}
    </div>
  );
}
