import { forwardRef, type ComponentPropsWithoutRef } from 'react';
import Back from '../../assets/icons/solar/arrow-left.svg?react';

type ButtonProps = ComponentPropsWithoutRef<'button'> & {
  variant?: 'icon' | 'primary' | 'secondary' | 'danger' | 'link';
};

/** Нативная кнопка сохраняет фокус, клавиатуру и жесты. Отправка формы всегда явная. */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { type = 'button', variant, ...props }, ref,
) {
  return <button ref={ref} type={type} data-button={variant} {...props} />;
});

type BackProps = Omit<ButtonProps, 'children' | 'variant' | 'type'>;

export const BackButton = forwardRef<HTMLButtonElement, BackProps>(function BackButton(props, ref) {
  return (
    <Button ref={ref} variant="icon" aria-label="Назад" {...props}>
      <Back aria-hidden="true" />
    </Button>
  );
});
