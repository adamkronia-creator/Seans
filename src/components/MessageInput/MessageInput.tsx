import { MediaReview, Replies, VoiceCapture } from '../AttachSheet/ComposeTools';
import { getDraft, saveDraft } from '../../data/chatSession';
import IconDone from '../../assets/icons/solar/check.svg?react';
import { memo, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type ClipboardEvent, type KeyboardEvent, type ReactNode } from 'react';
import IconKeyboard from '../../assets/icons/keyboard.svg?react';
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
  /** У заметок и сведений нет вложений, на компьютере их можно сохранить по Enter */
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
  const hasText = text.trim().length > 0;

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

  // Один пересчёт отступа вместо изменения высоты и прокрутки на каждом кадре.
  useLayoutEffect(() => {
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
  }, [closingEmoji]);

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
      el.textContent = edit.text;
      setText(edit.text);
      el.focus();
      const range = document.createRange();
      range.selectNodeContents(el);
      range.collapse(false);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
      savedRange.current = range.cloneRange();
      requestAnimationFrame(() => onLayoutChange?.());
    } else if (editing.current) {
      editing.current = false;
      el.textContent = beforeEdit.current;
      setText(beforeEdit.current);
      savedRange.current = null;
    }
  }, [edit?.key]); // eslint-disable-line react-hooks/exhaustive-deps

  // Вместо поля побывала строка-подсказка или панель действий: поле создаётся заново пустым, а набранный текст хранится в состоянии — возвращаем его
  useEffect(() => {
    const el = inputRef.current;
    if (!bar && el && text && el.textContent !== text) el.textContent = text;
  }, [bar]); // eslint-disable-line react-hooks/exhaustive-deps

  const setPanel = (open: boolean) => {
    setClosingEmoji(!open && !reducedMotion());
    setEmojiOpen(open);
  };

  const saveRange = () => {
    const sel = window.getSelection();
    const el = inputRef.current;
    if (sel && sel.rangeCount > 0 && el?.contains(sel.anchorNode)) {
      savedRange.current = sel.getRangeAt(0).cloneRange();
    }
  };

  const readText = useCallback(() => (inputRef.current?.innerText ?? '').replace(/\u00a0/g, ' ').replace(/\n$/, ''), []);

  useImperativeHandle(greetingRef, () => () => {
    const field = inputRef.current;
    if (!field) return;
    field.focus({ preventScroll: true });
    if (readText().trim()) return;
    const greeting = 'Здравствуйте! 👋';
    field.textContent = greeting;
    setText(greeting);
    window.getSelection()?.collapse(field, field.childNodes.length);
    saveRange();
  });

  const submit = () => {
    if (!hasText) return;
    if (onSend(text.trim()) === false) return;
    setText('');
    savedRange.current = null;
    if (inputRef.current) inputRef.current.textContent = '';
    // Фокус остаётся в поле, чтобы можно было сразу писать дальше
    inputRef.current?.focus();
    if (emojiOpen) setPanel(false);
  };

  // В переписке Enter всегда начинает абзац. У заметок остаётся
  // сочетание для сохранения на компьютере.
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!extras && e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia('(pointer: fine)').matches) {
      e.preventDefault();
      submit();
    }
  };

  // Вставляем только текст, переносы строк сохраняются
  const onPaste = (e: ClipboardEvent<HTMLDivElement>) => {
    e.preventDefault();
    const plain = e.clipboardData.getData('text/plain').replace(/\r\n?/g, '\n');
    document.execCommand('insertText', false, plain);
  };

  // Эмодзи вставляется в место курсора (в конец, если курсора ещё не было)
  const insertText = useCallback((fragment: string) => {
    const el = inputRef.current;
    if (!el) return;
    const range = (savedRange.current && el.contains(savedRange.current.commonAncestorContainer) ? savedRange.current : null) ?? (() => {
      const r = document.createRange();
      r.selectNodeContents(el);
      r.collapse(false);
      return r;
    })();
    range.deleteContents();
    const node = document.createTextNode(fragment);
    range.insertNode(node);
    range.setStartAfter(node);
    range.collapse(true);
    savedRange.current = range;
    setText(readText());
  }, [readText]);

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
  useEffect(() => panelVisible ? guardBack(() => setPanel(false)) : undefined, [panelVisible]);
  useEffect(() => {
    if (bar || active === false) {
      setEmojiOpen(false);
      setClosingEmoji(false);
    }
  }, [active, bar]);

  const toggleEmoji = () => {
    const field = inputRef.current;
    if (!emojiOpen) {
      field?.blur();
      setPanel(true);
      return;
    }
    const range = savedRange.current;
    setPanel(false);
    field?.focus({ preventScroll: true });
    const selection = window.getSelection();
    if (range && selection && field?.contains(range.startContainer)) {
      selection.removeAllRanges();
      selection.addRange(range);
    }
  };

  if (bar) {
    return (
      <div ref={wrapRef} className="composer-wrap">
        <div className="composer composer--bar">{bar}</div>
      </div>
    );
  }

  return (
    <div ref={wrapRef} className={`composer-wrap${emojiOpen ? ' composer-wrap--panel' : ''}`}>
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
      <div className="composer">
        {lead}
        <button
          type="button"
          className={`composer__emoji${emojiOpen ? ' composer__emoji--active' : ''}`}
          aria-label={emojiOpen ? 'Показать клавиатуру' : 'Эмодзи'}
          aria-expanded={emojiOpen}
          onClick={toggleEmoji}
        >
          {emojiOpen ? <IconKeyboard aria-hidden="true" /> : <IconEmoji />}
        </button>
        <div className="composer__field">
          <div
            ref={inputRef}
            className="composer__input"
            contentEditable="plaintext-only"
            suppressContentEditableWarning
            role="textbox"
            aria-label={placeholder}
            aria-multiline="true"
            data-placeholder={listening ? 'Слушаю…' : placeholder}
            inputMode="text"
            enterKeyHint="enter"
            autoCapitalize="sentences"
            spellCheck
            onInput={(e) => {
              if (!e.currentTarget.textContent) e.currentTarget.innerHTML = '';
              setText(readText());
              saveRange();
              // Поле выросло или уменьшилось: ленту нужно удержать внизу
              requestAnimationFrame(() => onLayoutChange?.());
            }}
            onKeyDown={onKeyDown}
            onKeyUp={saveRange}
            onPointerUp={saveRange}
            onBlur={saveRange}
            onPaste={onPaste}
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
            <button type="button" className="composer__round composer__attach" hidden={hasText || listening || !!edit} aria-label="Прикрепить" onClick={() => setAttaching(true)}>
              <IconAttach />
            </button>
            {tool === 'voice' && <VoiceCapture onClose={() => setTool(undefined)} review={file => setTool([file])} />}
            {tool === 'replies' && <Replies onClose={() => setTool(undefined)} insert={value => {
              setTool(undefined);
              insertText(value);
              inputRef.current?.focus();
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

        {hasText ? (
          <RoundButton
            key="send"
            settled={settled.current}
            className="composer__round composer__round--send"
            aria-label={edit ? 'Сохранить правку' : 'Отправить'}
            onClick={submit}
            onMouseDown={(e) => e.preventDefault()}
          >
            {edit ? <IconDone aria-hidden="true" /> : <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M2.6 10.6 20.2 3c1.4-.6 2.2.2 1.9 1.8l-3 15.1c-.2 1.3-1.1 1.7-2.2.9l-6-4.5c-.9-.7-.8-1.2-.1-1.9l6.5-6.2c.4-.4.1-.7-.4-.4L8 13.5c-.7.4-1.3.5-2.1.2l-3.3-1.1c-1.5-.5-1.5-1.4 0-2Z" />
            </svg>}
          </RoundButton>
        ) : (
          <RoundButton key="mic" settled={settled.current} className="composer__round composer__mic"
            aria-label={listening ? 'Остановить диктовку' : 'Надиктовать текст'} aria-pressed={listening} onClick={toggleMic}>
            <IconMicrophone />
          </RoundButton>
        )}
      </div>

      {(emojiOpen || closingEmoji) && (
        <div
          className={closingEmoji ? 'composer-picker composer-picker--closing' : 'composer-picker'}
          {...(closingEmoji ? { inert: '' } : {})}
        >
          <ComposerEmojiPanel onPick={insertText} />
        </div>
      )}
    </div>
  );
}
