import { forwardRef, type HTMLAttributes, type ReactNode } from 'react';
import { BackButton } from '../Controls/Button';

/** Один каркас для самостоятельной шапки и строки внутри составной шапки. */
export const NavigationRow = forwardRef<HTMLElement, HTMLAttributes<HTMLElement> & { as?: 'header' | 'div' }>(
  function NavigationRow({ as = 'header', className, ...props }, ref) {
    const classes = className ? `nav-row ${className}` : 'nav-row';
    return as === 'div'
      ? <div ref={ref as React.Ref<HTMLDivElement>} {...props} className={classes} />
      : <header ref={ref} {...props} className={classes} />;
  },
);

interface HeaderProps {
  title: ReactNode;
  subtitle?: ReactNode;
  onBack: () => void;
  action?: ReactNode;
}

export function ScreenHeader({ title, subtitle, onBack, action }: HeaderProps) {
  return (
    <NavigationRow className="fp__header">
      <BackButton className="fp__back" onClick={onBack} />
      <div className="fp__who">
        <h1 className="fp__title">{title}</h1>
        {subtitle && <p className="fp__subtitle">{subtitle}</p>}
      </div>
      {action}
    </NavigationRow>
  );
}
