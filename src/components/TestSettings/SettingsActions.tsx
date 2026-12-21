import { useLayoutEffect, useRef } from 'react';
import { type TabAction, useLayer } from '../../utils/layer';
import Left from '../../assets/icons/solar/arrow-left.svg?react';
import Right from '../../assets/icons/solar/arrow-right.svg?react';
import { useExitAnimation } from '../../utils/exitAnimation';
import { IconEye } from '../GroupUi/GroupIcons';
import './SettingsActions.css';

// Обработчики меняются вместе с ответами, а саму панель обновляем только при смене состояния.
export function useTabAction(action: TabAction) {
  const { setAction } = useLayer();
  const latest = useRef(action);
  useLayoutEffect(() => { latest.current = action; });
  const { icon, label, disabled, host } = action;
  useLayoutEffect(() => {
    setAction?.({ icon, label, disabled, host,
      onClick: () => latest.current.onClick?.(),
      onLeave: () => latest.current.onLeave?.(),
    });
    return () => setAction?.(undefined);
  }, [setAction, icon, label, disabled, host]);
}

interface SettingsActionsProps {
  open: (sheet: 'preview' | 'send' | 'download') => void;
  disabled: boolean;
  hasBlank?: boolean;
}

export function SettingsActions({ open, disabled, hasBlank = true }: SettingsActionsProps) {
  useTabAction({ icon: 'send', label: 'Отправить', disabled, onClick: () => open('send') });
  const row = useRef<HTMLDivElement>(null);
  useExitAnimation(row, 'parent');

  return (
    <div ref={row} className="test-settings__cta settings-actions">
      <button type="button" aria-haspopup="dialog" disabled={disabled || !hasBlank} onClick={() => open('preview')}>
        <IconEye aria-hidden="true" />
        Просмотр
      </button>
      <button type="button" aria-haspopup="dialog" disabled={!hasBlank} onClick={() => open('download')}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 8V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v3M6 17H5a3 3 0 0 1-3-3v-3a3 3 0 0 1 3-3h14a3 3 0 0 1 3 3v3a3 3 0 0 1-3 3h-1M17 11h1" />
          <rect x="6" y="14" width="12" height="7" rx="2" />
        </svg>
        Печать
      </button>
    </div>
  );
}

interface PassActionsProps {
  label: string;
  onNext: () => void;
  onBack?: () => void;
  disabled?: boolean;
  last?: boolean;
}

export function PassActions({ label, onNext, onBack, disabled = false, last }: PassActionsProps) {
  useTabAction({ icon: 'next', label, disabled, onClick: onNext });
  return onBack ? <StepButtons label={label} onNext={onNext} onBack={onBack} disabled={disabled} last={last} /> : null;
}

function StepButtons({ label, onNext, onBack, disabled, last }: PassActionsProps) {
  const row = useRef<HTMLDivElement>(null);
  useExitAnimation(row, 'parent');
  return (
    <div className="settings-actions" ref={row}>
      <button type="button" onClick={onBack}><Left aria-hidden="true" />Назад</button>
      <button type="button" onClick={onNext} disabled={disabled} data-step-next="" aria-label={last ? label : undefined}>
        {last ? (label === 'Сохранить запись' ? 'Сохранить' : 'Завершить') : 'Вперёд'}{!last && <Right aria-hidden="true" />}
      </button>
    </div>
  );
}
