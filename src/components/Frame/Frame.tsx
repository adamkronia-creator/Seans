import { useId, useRef, type ComponentProps, type ReactNode } from 'react';
import { ProseInput } from '../Prose/ProseInput';
import { SheetOverlay } from '../EditSheet/SheetOverlay';
import { useSheet } from '../EditSheet/useSheet';
import '../EditSheet/EditSheet.css';
import './Frame.css';

interface FrameProps {
  title: string;
  /** Пояснение под заголовком: что именно меняем */
  subtitle?: string;
  /** Нижние кнопки; окна выбора из сетки обходятся без них */
  footer?: ReactNode;
  /** Неподвижная навигация за пределами перетаскиваемого листа. */
  dock?: { id: string; node: ReactNode };
  /** Окно без шапки и кнопок: всё место занимает содержимое (предпросмотр — экран телефона), остаётся индикатор закрытия */
  bare?: boolean;
  /** Скрывает видимую шапку, сохраняя название для скринридера и обычное оформление окна. */
  hideHeading?: boolean;
  onClose: () => void;
  children: ReactNode;
}

/** Каркас нижнего окна: заголовок слева, прокручиваемое содержимое и нижние кнопки; вид — styles/sheet.css */
export function Frame({ title, subtitle, footer, dock, bare, hideHeading, onClose, children }: FrameProps) {
  useSheet(onClose);
  const body = useRef<HTMLDivElement>(null);
  return (
    <SheetOverlay onClose={onClose}>
      <div className={`sheet${bare ? ' sheet--bare' : ''}`} role="dialog" aria-modal="true" aria-label={title} aria-owns={dock?.id}>
        {!bare && !hideHeading && (
          <div className="sheet__header">
            <h2 className="sheet__heading">{title}</h2>
            {subtitle && <p className="frame-subtitle">{subtitle}</p>}
          </div>
        )}
        <div className="sheet__body" ref={body}>
          {children}
        </div>
        {footer && <div className="sheet__footer">{footer}</div>}
      </div>
      {dock?.node}
    </SheetOverlay>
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
