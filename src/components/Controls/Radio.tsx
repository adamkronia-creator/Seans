import type { ComponentPropsWithoutRef } from 'react';
import './Radio.css';

type Props = Omit<ComponentPropsWithoutRef<'input'>, 'type' | 'className'> & {
  marker?: boolean;
};

export function Radio({ marker = true, ...props }: Props) {
  return (
    <>
      <input {...props} type="radio" className="blank-answer__input" />
      {marker && <span className="blank-answer__radio" aria-hidden="true" />}
    </>
  );
}
