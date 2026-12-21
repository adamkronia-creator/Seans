import { useLayoutEffect } from 'react';
import { useLayer } from '../../utils/layer';
import { IconEye } from '../GroupUi/GroupIcons';
import './SettingsActions.css';

interface SettingsActionsProps {
  open: (sheet: 'preview' | 'send' | 'download') => void;
  disabled: boolean;
  hasBlank?: boolean;
}

export function SettingsActions({ open, disabled, hasBlank = true }: SettingsActionsProps) {
  const { setAction } = useLayer();
  useLayoutEffect(() => {
    setAction?.({ label: 'Пройти', disabled, onClick: () => open('send') });
    return () => setAction?.(undefined);
  }, [setAction, open, disabled]);

  return (
    <div className="test-settings__cta settings-actions">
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
