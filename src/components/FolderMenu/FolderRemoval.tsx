import { useState } from 'react';
import Close from '../../assets/icons/solar/close.svg?react';
import Trash from '../../assets/icons/solar/trash-bin-trash.svg?react';
import type { FolderScope } from '../../data/folders';
import { ConfirmSheet } from '../Frame/Frame';
import { useTabAction } from '../TabBar/useTabAction';
import { removeFolderText } from './folderTexts';
import '../LibraryFilters/LibraryFilters.css';
import './FolderRemoval.css';

interface RemovalProps {
  name: string;
  onConfirm: () => void;
  onClose: () => void;
}

export function FolderRemoval({ scope, name, onConfirm, onClose }: RemovalProps & { scope: FolderScope }) {
  const title = scope === 'tasks' ? 'Удалить сборник?' : 'Удалить папку?';
  return <ConfirmSheet title={title} text={removeFolderText(scope, name)} confirm="Удалить" danger onConfirm={onConfirm} onClose={onClose} />;
}

export function RemovalDock({ onConfirm, onClose }: Omit<RemovalProps, 'name'>) {
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  useTabAction({ icon: 'close', label: 'Закрыть без удаления', host, disabled: false, onClick: onClose, onLeave: onClose });
  return (
    <div ref={setHost} className="action-dock filter-dock removal-dock" data-no-swipe="">
      <div className="settings-actions">
        <button type="button" onClick={onConfirm}><Trash aria-hidden="true" />Удалить</button>
        <button type="button" onClick={onClose}><Close aria-hidden="true" />Отмена</button>
      </div>
    </div>
  );
}
