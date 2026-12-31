import { editorRange, selectAdjacentEmoji } from './emojiEditing';
import { customEmojiNode } from '../../data/customEmoji';
import { stickerByValue } from '../../data/stickers';
import IconContents from '../../assets/icons/solar/list.svg?react';
import { endOfInput, ProseInput, readProse, writeProse } from '../Prose/ProseInput';
import { MediaReview, Replies, VoiceCapture } from '../AttachSheet/ComposeTools';
import { getDraft, saveDraft } from '../../data/chatSession';
import IconPlane from '../../assets/icons/solar/plane-bold.svg?react';
import IconDone from '../../assets/icons/solar/check.svg?react';
import { memo, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type KeyboardEvent, type ReactNode } from 'react';
import IconKeyboard from '../../assets/icons/keyboard.svg?react';
import { isWhiteBackground } from '../../utils/appearance';
import { hasVisibleText } from '../../utils/messageText';
import { useDictation } from '../../utils/useDictation';
import { reducedMotion } from '../../utils/swipe';
import { guardBack } from '../../router';
import { useBackHandler } from '../../utils/backHandler';
import { useLayer } from '../../utils/layer';
import { EmojiPanel } from './EmojiPanel';
import { IconClose, IconReply } from '../ChatParts/ChatIcons';
import { IconAttach, IconEmoji, IconMicrophone } from '../icons';
import { IconPenNew } from '../GroupUi/GroupIcons';
import { AttachSheet } from '../AttachSheet/AttachSheet';
import { watchComposerViewport } from './composerViewport';
import './MessageInput.css';

const ComposerEmojiPanel = memo(EmojiPanel);

interface MessageInputProps {
  draftId?: string;
  /** false — отправка не принята: текст остаётся в поле */
  onSend: (text: string) => boolean | void;
  onSticker?: (id: string) => boolean;
  /** Высота панели поменялась (открылась панель эмодзи): ленту нужно удержать внизу */
  onLayoutChange?: () => void;
  greetingRef?: React.Ref<() => void>;
  /** Сообщение, на которое пишется ответ; с edit — сообщение, которое правится (плашка «Редактирование») */
  reply?: { id: string; name: string; text: string; edit?: boolean };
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
  onAttach?: (files: File[], caption: string) => string | void;
  /** Кнопки «Прикрепить» нет (в группе запрещены фото и файлы); микрофон остаётся */
  noAttach?: boolean;
  onContents?: () => void;
  /** Тест или задание выбраны в окне «Прикрепить» (только в переписке с клиентом; без этих полей плиток нет) */
  onAttachTest?: (id: string) => void;
  onAttachTask?: (id: string) => void;
  /** Писать нельзя: вместо поля стоит эта строка («Отключить звук» у подписчика канала, «Медленный режим: 0:24») */
  bar?: ReactNode;
  /** Свой элемент в начале капсулы: у комментария — фото, от чьего имени он будет написан */
  lead?: ReactNode;
}

/**
 * Круглая кнопка справа в поле ввода. Микрофон сменяется на «Отправить», как только появился текст, и наоборот: кнопка, что появилась
 * после показа поля, выскакивает с пружинкой (класс ставится один раз при её создании), а показанная вместе с полем стоит как стояла.
 */
function RoundButton({ settled, className, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { settled: boolean }) {
  const [pop] = useState(settled);
  return <button type="button" className={`${className}${pop ? ' composer__round--pop' : ''}`} {...props} />;
}

// При уменьшении поля держим строку с курсором в кадре, не вызывая экранную клавиатуру.
function revealCaret(field: HTMLElement, range: Range | null) {
  if (!range || !field.contains(range.commonAncestorContainer) || field.scrollHeight <= field.clientHeight) return;
  let caret = range.getBoundingClientRect();
  if (!caret.height && range.collapsed) {
    // В пустом абзаце после Enter у курсора нет своего прямоугольника.
    const line = range.startContainer.childNodes[range.startOffset];
    if (line instanceof HTMLBRElement) caret = line.getBoundingClientRect();
  }
  if (!caret.height) return;
  const top = field.getBoundingClientRect().top + field.clientTop;
  const bottom = top + field.clientHeight;
  if (caret.top < top) field.scrollTop += caret.top - top;
  else if (caret.bottom > bottom) field.scrollTop += caret.bottom - bottom;
}

export function MessageInput({ draftId, onSend, onSticker, greetingRef, onLayoutChange, reply, onCancelReply, edit, placeholder = 'Сообщение', extras = true, active, onAttach, onContents, noAttach = false, onAttachTest, onAttachTask, bar, lead }: MessageInputProps) {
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
  const viewportRef = useRef<ReturnType<typeof watchComposerViewport>>();
  const measureRef = useRef<HTMLSpanElement>(null);
  // Последняя позиция курсора в поле: нужна, чтобы вставить эмодзи, когда поле не в фокусе
  const savedRange = useRef<Range | null>(null);
  // Обработчик меняется при каждой перерисовке чата: наблюдатель ниже держит свежий, а сам не пересоздаётся
  const layoutRef = useRef(onLayoutChange);
  useEffect(() => {
    layoutRef.current = onLayoutChange;
  });

  const syncHeight = useRef<() => void>();
  const docked = extras && isWhiteBackground();
  const { top } = useLayer();
  const hasText = docked ? hasVisibleText(text) : text.trim().length > 0;
  const composing = useRef(false);
  const guardUntil = useRef(0);

  // Колонка замера всегда имеет ширину короткого поля, даже когда
  // редактор занял всю строку. Поэтому перенос не отменяет сам себя.
  const fitComposer = useCallback(() => {
    const measure = measureRef.current;
    const field = inputRef.current;
    const panel = measure?.parentElement;
    if (!measure || !field || !panel || !measure.clientWidth) return;
    const expanded = measure.scrollHeight > measure.clientHeight || /[\n\u2028]/.test(measure.textContent ?? '');
    panel.toggleAttribute('data-expanded', expanded);
    // Высота текста до ограничения клавиатурой. Если взять offsetHeight,
    // каждое движение клавиатуры заново запустит анимацию роста поля.
    const style = getComputedStyle(field);
    const max = parseFloat(style.lineHeight) * Number(style.getPropertyValue('--composer-lines'));
    const height = expanded ? Math.min(field.scrollHeight, max) : 0;
    panel.style.setProperty('--composer-extra', `${height}px`);
  }, []);

  useLayoutEffect(() => {
    if (docked) fitComposer();
  }, [docked, text, noAttach, !!edit, !!bar, fitComposer]);

  useLayoutEffect(() => {
    const measure = measureRef.current;
    if (!measure) return;
    const observer = new ResizeObserver(fitComposer);
    observer.observe(measure);
    document.fonts.addEventListener('loadingdone', fitComposer);
    return () => {
      observer.disconnect();
      document.fonts.removeEventListener('loadingdone', fitComposer);
    };
  }, [docked, !!bar, fitComposer]);

  // Только плавающая панель перекрывает ленту. В белой теме обе части
  // занимают своё место в колонке, включая режим выбора сообщений.
  useLayoutEffect(() => {
    const wrap = wrapRef.current;
    const page = wrap?.closest<HTMLElement>('.swipe-pager__page');
    if (docked || !wrap || !page) return;
    let last = -1;
    const apply = () => {
      if (last >= 0 && wrap.querySelector('.composer__select')) return;
      const height = wrap.offsetHeight;
      if (height === last) return;
      const first = last < 0;
      last = height;
      page.style.setProperty('--page-bottom', `calc(${height}px + var(--space-2))`);
      page.style.setProperty('--down-gap', 'var(--space-2)');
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
  }, [docked]);

  useLayoutEffect(() => {
    const wrap = wrapRef.current;
    const field = inputRef.current;
    const chat = wrap?.closest<HTMLElement>('.chat');
    if (!docked || !top || !wrap || !field || !chat || active === false) return;
    const viewport = watchComposerViewport(field, wrap, chat,
      () => setClosingEmoji(false), () => layoutRef.current?.());
    viewportRef.current = viewport;
    const picker = wrap.querySelector<HTMLElement>('.composer-picker');
    const observer = new ResizeObserver(() => {
      // Для закрепа, ответа, сообщения и поля нужна высота около 300 px.
      const room = chat.clientHeight - (picker?.offsetHeight ?? 0);
      chat.toggleAttribute('data-compact-input', room < 300);
      chat.toggleAttribute('data-short-input', room < 200);
      revealCaret(field, savedRange.current);
    });
    observer.observe(field);
    observer.observe(chat);
    if (picker) observer.observe(picker);
    return () => {
      observer.disconnect();
      chat.removeAttribute('data-compact-input');
      chat.removeAttribute('data-short-input');
      viewportRef.current = undefined;
      viewport.stop();
    };
  }, [docked, top, active, !!bar]);

  useLayoutEffect(() => {
    viewportRef.current?.setPicker(emojiOpen);
  }, [emojiOpen, docked, top, active, !!bar]);

  // В плавающей панели закрытие по-прежнему анимируется сдвигом всей ленты.
  useLayoutEffect(() => {
    if (docked || !closingEmoji) return;
    const wrap = wrapRef.current;
    const picker = wrap?.querySelector<HTMLElement>('.composer-picker--closing');
    if (!wrap || !picker) return;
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

  // Изменение статуса доставки тоже перерисовывает чат. Фокус нужен
  // только при выборе другого сообщения, иначе он закроет эмодзи.
  const replyKey = reply?.id;
  useLayoutEffect(() => {
    if (!reply || (docked && reply.edit)) return;
    inputRef.current?.focus({ preventScroll: docked });
    if (!docked) requestAnimationFrame(() => onLayoutChange?.());
  }, [replyKey, reply?.edit]); // eslint-disable-line react-hooks/exhaustive-deps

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
      el.focus({ preventScroll: docked });
      const range = endOfInput(el);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
      savedRange.current = range.cloneRange();
      if (!docked) requestAnimationFrame(() => onLayoutChange?.());
    } else if (editing.current) {
      editing.current = false;
      writeProse(el, beforeEdit.current);
      setText(beforeEdit.current);
      savedRange.current = null;
      if (docked && document.activeElement === el) {
        const range = endOfInput(el);
        window.getSelection()?.collapse(range.startContainer, range.startOffset);
        savedRange.current = range;
        revealCaret(el, range);
      }
    }
  }, [edit?.key]); // eslint-disable-line react-hooks/exhaustive-deps

  const setPanel = useCallback((open: boolean) => {
    setClosingEmoji(!open && (docked ? !!viewportRef.current : !reducedMotion()));
    setEmojiOpen(open);
  }, [docked]);

  const saveRange = () => {
    const sel = window.getSelection();
    const el = inputRef.current;
    const range = sel && el && editorRange(sel, el);
    if (range) savedRange.current = range;
  };

  const resumeTyping = () => {
    const field = inputRef.current;
    const range = savedRange.current;
    field?.focus({ preventScroll: true });
    const selection = window.getSelection();
    if (range && selection && field?.contains(range.commonAncestorContainer)) {
      selection.removeAllRanges();
      selection.addRange(range);
      // Под эмодзи черновик могли прокрутить, не меняя высоту редактора.
      if (docked) revealCaret(field, range);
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

  // У кнопки одна область нажатия, но после правки на её месте уже
  // «Отправить» с восстановленным черновиком, а после отправки — микрофон.
  // Новое редактирование снимает защиту сразу, удержание Enter — нет.
  const guardRepeat = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.repeat && event.key === 'Enter') event.preventDefault();
  };
  const submit = () => {
    if (!hasText || (docked && (composing.current || performance.now() < guardUntil.current))) return;
    const value = text.trim();
    const sticker = stickerByValue.get(value);
    if (sticker && onSticker && !edit && !noAttach) {
      if (!onSticker(sticker.id)) return;
    } else if (onSend(value) === false) return;
    if (docked) guardUntil.current = performance.now() + 400;
    setText('');
    savedRange.current = null;
    // После отправки сохраняем выбранный способ ввода. Принудительный
    // focus снова открывает клавиатуру, даже если пользователь её скрыл.
    if (!docked && !emojiOpen) inputRef.current?.focus();
  };

  // Обычный Enter создаёт абзац и в чате, и в заметках.
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if ((!extras || docked) && e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (!docked || !e.repeat) submit();
    }
  };

  // Возвращаем курсор в редактор только на время нативной операции.
  // Сохранённое выделение используется и для ввода, и для удаления с панели.
  const editAtCaret = useCallback((action: 'insert' | 'delete' | 'forwardDelete', fragment = '') => {
    const el = inputRef.current;
    const selection = window.getSelection();
    if (!el || !selection || composing.current) return false;
    const saved = readText() ? savedRange.current : null;
    const range = saved && el.contains(saved.commonAncestorContainer) ? saved.cloneRange() : endOfInput(el);
    const previous = document.activeElement;
    const mode = el.inputMode;
    if (previous !== el) el.inputMode = 'none';
    try {
      el.focus({ preventScroll: true });
      const selectedIcon = action !== 'insert' && selectAdjacentEmoji(range, action === 'forwardDelete');
      selection.removeAllRanges();
      selection.addRange(range);
      if (action === 'insert') {
        // HTML создаётся только для известных изображений из локального каталога.
        const icon = customEmojiNode(fragment);
        // В середине строки движок иногда оставляет курсор перед
        // вставленным узлом. Находим именно новый знак, даже при повторе.
        if (icon) icon.dataset.inserting = '';
        const inserted = icon ? document.execCommand('insertHTML', false, icon.outerHTML)
          : document.execCommand('insertText', false, fragment);
        const added = icon && el.querySelector<HTMLElement>('[data-inserting]');
        if (added) {
          delete added.dataset.inserting;
          const after = document.createRange();
          after.setStartAfter(added);
          after.collapse(true);
          selection.removeAllRanges();
          selection.addRange(after);
        }
        if (!inserted) {
          setNotice('Не удалось вставить текст');
          return false;
        }
      } else {
        document.execCommand(selectedIcon ? 'delete' : action);
      }
      const caret = editorRange(selection, el);
      if (caret) {
        selection.removeAllRanges();
        selection.addRange(caret);
        savedRange.current = caret.cloneRange();
        requestAnimationFrame(() => revealCaret(el, caret));
      }
      return true;
    } finally {
      if (previous !== el) {
        el.blur();
        el.inputMode = mode;
        if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
      }
    }
  }, [readText]);

  const insertText = useCallback((fragment: string) => { editAtCaret('insert', fragment); }, [editAtCaret]);
  const erase = useCallback((forward = false) => editAtCaret(forward ? 'forwardDelete' : 'delete'), [editAtCaret]);

  // Экранная клавиатура может прислать только beforeinput, без keydown.
  useLayoutEffect(() => {
    const field = inputRef.current;
    if (!field) return;
    const beforeDelete = (event: InputEvent) => {
      if (!event.cancelable || event.isComposing || event.defaultPrevented ||
          !['deleteContentBackward', 'deleteContentForward'].includes(event.inputType)) return;
      const selection = window.getSelection();
      if (!selection) return;
      const range = editorRange(selection, field);
      if (!range || !selectAdjacentEmoji(range, event.inputType === 'deleteContentForward')) return;
      event.preventDefault();
      selection.removeAllRanges();
      selection.addRange(range);
      document.execCommand('delete');
    };
    field.addEventListener('beforeinput', beforeDelete);
    return () => field.removeEventListener('beforeinput', beforeDelete);
  }, [!!bar]);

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
    if (!panelVisible) return;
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
      saveRange();
      if (docked) {
        // Браузер может синхронно обнулить высоту клавиатуры на blur.
        // Сначала передаём это место эмодзи, чтобы не прокрутить ленту.
        viewportRef.current?.setPicker(true);
      }
      field?.blur();
      setPanel(true);
      return;
    }
    // Фиксируем границу до focus: Chrome может сообщить новые размеры
    // прямо в момент вызова. Панель закроет onFocus редактора.
    if (docked) viewportRef.current?.prepareKeyboard();
    else setPanel(false);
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
      <div ref={wrapRef} className={docked ? 'composer-wrap composer-wrap--inline' : 'composer-wrap'}>
        <div className="composer composer--bar">{bar}</div>
      </div>
    );
  }

  const attachButton = extras && (onContents || !noAttach) && (
    <button type="button" className="composer__round composer__attach" hidden={(!docked && hasText && !onContents) || listening || !!edit}
      aria-label={onContents ? 'Оглавление' : 'Прикрепить'}
      aria-haspopup={docked ? 'dialog' : undefined} aria-expanded={docked && !onContents ? attaching : undefined}
      onMouseDown={docked ? e => e.preventDefault() : undefined}
      onClick={(event) => {
        if (docked) {
          saveRange();
          event.currentTarget.focus({ preventScroll: true });
          if (emojiOpen) setPanel(false);
        }
        if (onContents) onContents();
        else setAttaching(true);
      }}>
      {onContents ? <IconContents aria-hidden="true" /> : <IconAttach />}
    </button>
  );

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
    <div ref={wrapRef} data-no-swipe={docked || undefined} className={`composer-wrap${docked ? ' composer-wrap--dock' : ''}${emojiOpen ? ' composer-wrap--panel' : ''}`}>
      {reply && (
        <div className="reply-bar">
          {reply.edit ? <IconPenNew className="reply-bar__icon" /> : <IconReply className="reply-bar__icon" />}
          <div className="reply-bar__text">
            <span className="reply-bar__name">{reply.edit ? 'Редактирование' : `Ответ: ${reply.name}`}</span>
            <span className="reply-bar__quote">{reply.text}</span>
          </div>
          <button type="button" className="reply-bar__close" aria-label={reply.edit ? 'Отменить правку' : 'Отменить ответ'} onMouseDown={docked ? e => e.preventDefault() : undefined} onClick={onCancelReply}>
            <IconClose />
          </button>
        </div>
      )}
      {notice && <div role="status" className="composer-notice">{notice}</div>}
      {/* Не <form> и не <input>: иначе телефон предлагает пароли, карты и адреса */}
      <div className="composer"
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
        {lead}
        {docked ? attachButton : emojiButton}
        {docked && <span ref={measureRef} className="composer__measure" aria-hidden="true">{text}</span>}
        <div className="composer__field" onClick={docked ? e => {
          if (e.target === e.currentTarget) inputRef.current?.focus({ preventScroll: true });
        } : undefined}>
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
            onCompositionStart={() => { composing.current = true; }}
            onCompositionEnd={() => { composing.current = false; }}
            onChange={(next) => {
              guardUntil.current = 0;
              setText(next);
              saveRange();
              if (!docked) requestAnimationFrame(() => onLayoutChange?.());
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
            onFocus={e => emojiOpen && e.currentTarget.inputMode !== 'none' && setPanel(false)}
          />
        </div>
        {docked && emojiButton}
        {!docked && attachButton}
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
            {tool === 'voice' && <VoiceCapture onClose={() => setTool(undefined)} review={file => setTool([file])} />}
            {tool === 'replies' && <Replies onClose={() => setTool(undefined)} insert={value => {
              setTool(undefined);
              insertText(value);
              if (docked) resumeTyping();
              else inputRef.current?.focus();
            }} />}
            {Array.isArray(tool) && <MediaReview files={tool} onClose={() => setTool(undefined)} onSend={(items, caption) => {
              const error = onAttach?.(items, caption);
              if (error) return error;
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

        {hasText ? (
          <RoundButton
            key={docked ? 'action' : 'send'}
            settled={!docked && settled.current}
            className="composer__round composer__round--send"
            aria-label={edit ? 'Сохранить правку' : onContents ? 'Сохранить заметку' : 'Отправить'}
            onKeyDown={docked ? guardRepeat : undefined}
            onClick={submit}
            onMouseDown={(e) => e.preventDefault()}
          >
            {edit ? <IconDone aria-hidden="true" /> : docked ? <IconPlane aria-hidden="true" /> : <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M2.6 10.6 20.2 3c1.4-.6 2.2.2 1.9 1.8l-3 15.1c-.2 1.3-1.1 1.7-2.2.9l-6-4.5c-.9-.7-.8-1.2-.1-1.9l6.5-6.2c.4-.4.1-.7-.4-.4L8 13.5c-.7.4-1.3.5-2.1.2l-3.3-1.1c-1.5-.5-1.5-1.4 0-2Z" />
            </svg>}
          </RoundButton>
        ) : (
          <RoundButton key={docked ? 'action' : 'mic'} settled={!docked && settled.current} className="composer__round composer__mic"
            onMouseDown={docked ? e => e.preventDefault() : undefined}
            onKeyDown={docked ? guardRepeat : undefined}
            aria-label={listening ? 'Остановить диктовку' : 'Надиктовать текст'} aria-pressed={listening} onClick={() => {
              // Повторное касание «Отправить» не должно запускать диктовку.
              if (docked && (composing.current || performance.now() < guardUntil.current)) return;
              toggleMic();
            }}>
            <IconMicrophone />
          </RoundButton>
        )}
      </div>

      {(docked || emojiOpen || closingEmoji) && (
        <div
          className={closingEmoji && !docked ? 'composer-picker composer-picker--closing' : 'composer-picker'}
          aria-hidden={closingEmoji || undefined}
          {...(closingEmoji ? { inert: '' } : {})}
        >
          {(emojiOpen || closingEmoji) && <ComposerEmojiPanel onPick={insertText} onErase={erase} canErase={!!text} hidden={closingEmoji}
            withStickers={!!onSticker && !edit && !noAttach} />}
        </div>
      )}
    </div>
  );
}
