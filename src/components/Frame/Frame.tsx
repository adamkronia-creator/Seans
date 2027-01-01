import { Button } from '../Controls/Button';
import { useId, useRef, type ComponentProps, type ReactNode } from 'react';
import { LineInput, type LineInputProps } from '../LineInput/LineInput';
import { ProseInput } from '../Prose/ProseInput';
import { SheetOverlay, type SheetProps } from '../EditSheet/SheetOverlay';
import './Frame.css';

interface SheetAction {
  label: string;
  run: () => void;
  disabled?: boolean;
  danger?: boolean;
}

interface FrameProps extends SheetProps {
  subtitle?: string;
  action?: SheetAction;
  /** По умолчанию рядом с действием стоит «Отмена». false оставляет только действие. */
  cancel?: string | false;
  /** Например, панель форматирования над кнопками редактора. */
  toolbar?: ReactNode;
  /** Прозрачная рамка для полноэкранного предпросмотра телефона. */
  bare?: boolean;
  /** Название остаётся доступным экранной читалке. */
  hideHeading?: boolean;
}

export function SheetHeader({ title, subtitle, subtitleId }: { title: string; subtitle?: string; subtitleId?: string }) {
  return (
    <div className="sheet__header">
      <h2 className="sheet__heading">{title}</h2>
      {subtitle && <p className="frame-subtitle" id={subtitleId}>{subtitle}</p>}
    </div>
  );
}

export function SheetFooter({ action, cancel = action && 'Отмена', onClose }: Pick<FrameProps, 'action' | 'cancel' | 'onClose'>) {
  if (!action && !cancel) return null;
  return (
    <div className="sheet__footer">
      {cancel && <Button className="sheet__button" variant="secondary" onClick={onClose}>{cancel}</Button>}
      {action && (
        <Button variant={action.danger ? 'danger' : 'primary'} className="sheet__button"
          disabled={action.disabled} onClick={action.run}>{action.label}</Button>
      )}
    </div>
  );
}

export function Frame({ subtitle, cancel, action, toolbar, bare, hideHeading, className, children, ...sheet }: FrameProps) {
  const subtitleId = useId();
  return (
    <SheetOverlay {...sheet} className={bare ? 'sheet--bare' : className}
      descriptionId={sheet.descriptionId ?? (!bare && !hideHeading && subtitle ? subtitleId : undefined)}>
      {!bare && !hideHeading && <SheetHeader title={sheet.title} subtitle={subtitle} subtitleId={subtitleId} />}
      <div className="sheet__body">{children}</div>
      {toolbar}
      <SheetFooter action={action} cancel={cancel} onClose={sheet.onClose} />
    </SheetOverlay>
  );
}

interface ConfirmProps {
  title: string;
  text: ReactNode;
  confirm: string;
  cancel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

/** Короткое подтверждение без пустого места между вопросом и кнопками. */
export function ConfirmSheet({ title, text, confirm, cancel, danger, onConfirm, onClose }: ConfirmProps) {
  const descriptionId = useId();
  return (
    <Frame title={title} descriptionId={descriptionId} onClose={onClose}
      cancel={cancel} action={{ label: confirm, run: onConfirm, danger }}>
      <p className="sheet__message" id={descriptionId}>{text}</p>
    </Frame>
  );
}

/** Однострочное поле. Подпись остаётся видимой при вводе и автозаполнении. */
export function FrameLineField({ label, prefix, ...props }: LineInputProps & { label: string; prefix?: string }) {
  const id = useId();
  return (
    <section className="sheet__card frame-card">
      <label className="frame-label" htmlFor={id}>{label}</label>
      <div className="frame-line">
        {prefix && <span>{prefix}</span>}
        <LineInput {...props} className="frame-textarea" id={id} />
      </div>
    </section>
  );
}

type TextFieldProps = Pick<ComponentProps<typeof ProseInput>, 'value' | 'onChange' | 'placeholder' | 'maxLength' | 'rows'>;

/** Подпись и многострочное поле в одной карточке нижнего окна. */
export function FrameTextField({ label, ...props }: TextFieldProps & { label: string }) {
  const id = useId();
  const field = useRef<HTMLDivElement>(null);
  return (
    <section className="sheet__card frame-card">
      <span className="frame-label" id={id} onClick={() => field.current?.focus()}>{label}</span>
      <ProseInput className="frame-textarea" inputRef={field} aria-labelledby={id} {...props} />
    </section>
  );
}
