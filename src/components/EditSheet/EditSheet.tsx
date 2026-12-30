import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import { CaseText } from '../ChatCase/CaseText';
import { IconClose } from '../ChatParts/ChatIcons';
import { saveDraft } from '../../data/chatSession';
import { CASE_ICON_GROUPS, caseIcon } from '../ChatCase/caseIcons';
import { IconChevron, IconPlus, IconSheetIcon, IconSheetPalette } from '../icons';
import { RichEditor } from '../RichEditor/RichEditor';
import { TonePalette } from './TonePalette';
import { Switch } from '../Switch/Switch';
import type { CaseIconId } from '../../data/case';
import { editorToneId, toneOf, type ToneId } from '../../data/tones';
import { AutoTextarea } from './AutoTextarea';
import { Frame, FrameLineField } from '../Frame/Frame';
import './EditSheet.css';
import { plainText } from '../../utils/plainText';

export interface EditValues {
  title?: string;
  text?: string;
  /** null — иконка выключена */
  icon?: CaseIconId | null;
  /** null — шапка без цвета */
  tone?: ToneId | null;
  tags?: string[];
  folder?: string;
  rows?: { label: string; value: string }[];
}

interface EditSheetProps {
  /** Заголовок окна: стоит наверху слева, как у остальных нижних окон */
  heading: string;
  /** Что показывать: поле появляется, если для него есть начальное значение */
  initial: EditValues;
  draft?: string;
  suggestions?: string[];
  showIcon?: boolean;
  showTags?: boolean;
  folders?: string[];
  /** Подсказка в пустом поле текста (подписей над полями нет) */
  textPlaceholder?: string;
  /** Заголовок обязателен (для сведений и заметок), текст — нет */
  titleRequired?: boolean;
  onSave: (values: EditValues) => void;
  onClose: () => void;
}

/** Плавно сворачиваемый блок: высота анимируется от 0 до содержимого */
export function Collapse({ open, children }: { open: boolean; children: React.ReactNode }) {
  return (
    <div className={`sheet__collapse${open ? ' sheet__collapse--open' : ''}`} aria-hidden={!open}>
      <div className="sheet__collapse-inner">{children}</div>
    </div>
  );
}

/** Нижняя панель редактирования: заголовок прямо в шапке-превью, иконка, цвет, строки и текст */
export function EditSheet({
  heading,
  initial,
  draft,
  suggestions = [],
  showIcon = true,
  showTags = true,
  folders,
  textPlaceholder,
  titleRequired = true,
  onSave,
  onClose,
}: EditSheetProps) {
  const [title, setTitle] = useState(initial.title ?? '');
  const [text, setText] = useState(initial.text ?? '');
  // Выбор иконки и цвета помнится, пока переключатель выключен: включил снова — всё на месте
  const [icon, setIcon] = useState<CaseIconId>(initial.icon ?? 'pin');
  const [toolbarHost, setToolbarHost] = useState<HTMLDivElement | null>(null);
  const [tone, setTone] = useState<ToneId>(() => editorToneId(initial.tone ?? 'blue'));
  const [iconOn, setIconOn] = useState(initial.icon !== null);
  const [toneOn, setToneOn] = useState(initial.tone !== null);
  const [rows, setRows] = useState(initial.rows ?? []);
  const [folder, setFolder] = useState(initial.folder ?? '');
  const [tags, setTags] = useState(initial.tags?.join(', ') || '');
  const [picker, setPicker] = useState<'icon' | 'tone'>();
  const uid = useId();
  const topics = tags.split(/[,;#]/).map(s => s.trim()).filter(Boolean)
    .filter((tag, i, all) => all.findIndex(t => t.toLowerCase() === tag.toLowerCase()) === i);
  const editText = (next: string) => {
    setText(next);
    if (draft) saveDraft(draft, next);
  };

  const hasTitle = initial.title !== undefined;
  const hasText = initial.text !== undefined;
  const hasLook = initial.icon !== undefined && initial.tone !== undefined;
  const canSave = (!hasTitle || !titleRequired || title.trim().length > 0)
    && rows.every(row => row.label.trim() || !row.value.trim());

  const save = () => {
    if (!canSave) return;
    onSave({
      ...(hasTitle ? { title: title.trim() } : {}),
      ...(hasText ? { text: text.trim() } : {}),
      ...(hasLook ? { icon: iconOn ? icon : null, tone: toneOn ? tone : null } : {}),
      ...(initial.tags ? { tags: topics } : {}),
      ...(folders && { folder: folder.trim() || undefined }),
      ...(initial.rows ? { rows: rows.filter(row => row.label.trim()).map(row =>
        ({ label: row.label.trim(), value: row.value.trim() })) } : {}),
    });
  };

  const hasRows = !!initial.rows;
  const initialMeta = useRef(true);
  useEffect(() => {
    if (!draft) return;
    if (initialMeta.current) {
      initialMeta.current = false;
      return;
    }
    saveDraft(draft + ':meta', JSON.stringify({
      icon: iconOn ? icon : null, tone: toneOn ? tone : null,
      tags: tags.split(/[,;#]/).map(s => s.trim()).filter(Boolean),
      folder, rows: hasRows ? rows : undefined,
    }));
  }, [draft, icon, iconOn, tone, toneOn, tags, folder, rows, hasRows]);

  const current = toneOf(showIcon && toneOn ? tone : null);
  const previewIcon = showIcon && iconOn ? caseIcon(icon) : undefined;

  return (
    <Frame title={heading} className="sheet--edit" onClose={onClose}
      toolbar={hasText && !hasLook && <div className="sheet__format" ref={setToolbarHost} />}
      action={{ label: 'Сохранить', run: save, disabled: !canSave }}>
      {hasTitle && (
        <div
          className="sheet__preview"
          style={{ '--head-bg': current.bg, '--head-fg': current.fg, '--head-icon-filter': current.iconFilter } as CSSProperties}
        >
          {previewIcon && (
            <span className="sheet__preview-icon">
              <svg aria-hidden="true"><use href={previewIcon.href} /></svg>
            </span>
          )}
          <AutoTextarea
            className="sheet__preview-input"
            rows={1}
            value={title}
            onChange={v => {
              const next = v.replace(/[\r\n]+/g, ' ');
              setTitle(next);
              if (draft) saveDraft(draft + ':title', next);
            }}
            placeholder="Заголовок"
            aria-label="Заголовок"
            {...plainText}
          />
        </div>
      )}

      {hasLook && showIcon && (
        <>
          <section className="sheet__card sheet__appearance" style={{ '--head-fg': current.fg, '--head-icon-filter': current.iconFilter } as CSSProperties}>
            <div className="sheet__toggle-row">
              <IconSheetIcon className="sheet__toggle-icon" aria-hidden="true" />
              <button type="button" className="sheet__toggle-label cf-picker" id={`${uid}-icon`}
                aria-expanded={iconOn && picker === 'icon'} onClick={() => {
                  setIconOn(true); setPicker(picker === 'icon' && iconOn ? undefined : 'icon');
                }}>Значок <IconChevron /></button>
              <Switch checked={iconOn} onChange={setIconOn} label="Иконка" />
            </div>
            <Collapse open={iconOn && picker === 'icon'}>
              {picker === 'icon' &&
              <div className="sheet__icon-picker" role="radiogroup" aria-labelledby={`${uid}-icon`}>
                {CASE_ICON_GROUPS.map(({ title, icons }) => (
                  <section key={title} aria-label={title}>
                    <h3 className="sheet__icon-heading">{title}</h3>
                    <div className="sheet__icons">
                      {icons.map(({ id, label, href }) => (
                        <button
                          key={id}
                          type="button"
                          role="radio"
                          aria-checked={id === previewIcon?.id}
                          aria-label={label}
                          title={label}
                          className={`sheet__icon${id === previewIcon?.id ? ' sheet__icon--active' : ''}`}
                          onClick={() => setIcon(id)}
                        >
                          <svg aria-hidden="true"><use href={href} /></svg>
                        </button>
                      ))}
                    </div>
                  </section>
                ))}
              </div>}
            </Collapse>
          </section>

          <section className="sheet__card sheet__appearance">
            <div className="sheet__toggle-row">
              <IconSheetPalette className="sheet__toggle-icon" aria-hidden="true" />
              <button type="button" className="sheet__toggle-label cf-picker" id={`${uid}-tone`}
                aria-expanded={toneOn && picker === 'tone'} onClick={() => {
                  setToneOn(true); setPicker(picker === 'tone' && toneOn ? undefined : 'tone');
                }}>Цвет <span className="cf-swatch" style={{ background: current.fg }} /><IconChevron /></button>
              <Switch checked={toneOn} onChange={setToneOn} label="Цвет шапки" />
            </div>
            <Collapse open={toneOn && picker === 'tone'}>
              <TonePalette labelledBy={`${uid}-tone`} value={tone} onChange={setTone} />
            </Collapse>
          </section>
        </>
      )}

      {showTags && initial.tags && <div className="cf-topics">
        <FrameLineField label="Метки через запятую" value={tags} placeholder="Например, Работа, Семья"
          onChange={event => setTags(event.target.value)} />
        {!!suggestions.length && <div className="cf-chips">{suggestions.map(tag => {
          const chosen = topics.some(t => t.toLowerCase() === tag.toLowerCase());
          return <button type="button" key={tag} aria-pressed={chosen} onClick={() =>
            setTags((chosen ? topics.filter(t => t.toLowerCase() !== tag.toLowerCase()) : [...topics, tag]).join(', '))}>{tag}</button>;
        })}</div>}
      </div>}

      {initial.rows && <section className="sheet__card cf-fields">
        {rows.map((row, i) => <div key={i} className="cf-field">
          <AutoTextarea rows={1} aria-label={`Название поля ${i + 1}`} placeholder="Название" value={row.label}
            onChange={label => setRows(rows.map((r, j) => i === j ? { ...r, label: label.replace(/\n/g, ' ') } : r))} />
          <AutoTextarea rows={1} aria-label={`Значение поля ${i + 1}`} placeholder="Значение" value={row.value}
            onChange={value => setRows(rows.map((r, j) => i === j ? { ...r, value } : r))} />
          <button type="button" aria-label={`Убрать поле ${i + 1}`} onClick={() => setRows(rows.filter((_, j) => i !== j))}><IconClose /></button>
        </div>)}
        {!canSave && rows.some(r => !r.label.trim() && r.value.trim()) && <p>Укажите название для каждого значения.</p>}
        <button type="button" className="cf-link" onClick={() => setRows([...rows, { label: '', value: '' }])}><IconPlus />Добавить поле</button>
      </section>}

      {hasLook && <section className="sheet__card cf-body">
        <CaseText initial={initial.text ?? ''} active onChange={editText} />
      </section>}
      {folders && <div className="cf-topics">
        <FrameLineField label="Сборник" value={folder} placeholder="Название нового сборника" maxLength={40}
          onChange={event => setFolder(event.target.value)} />
        {!!folders.length && <div className="cf-chips">{['', ...folders].map(name =>
          <button type="button" key={name} aria-pressed={name === folder.trim()} onClick={() => setFolder(name)}>
            {name || 'Без папки'}
          </button>)}</div>}
      </div>}
      {hasText && !hasLook && (
        <section className="sheet__card sheet__text">
          <RichEditor
            initial={initial.text ?? ''}
            onChange={setText}
            placeholder={textPlaceholder}
            ariaLabel={heading}
            toolbarHost={toolbarHost}
          />
        </section>
      )}
    </Frame>
  );
}
