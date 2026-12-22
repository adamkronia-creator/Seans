import { useId, useState } from 'react';
import Close from '../../assets/icons/solar/close.svg?react';
import Trash from '../../assets/icons/solar/trash-bin-trash.svg?react';
import type { FolderScope } from '../../data/folders';
import { SheetOverlay } from '../EditSheet/SheetOverlay';
import { useSheet } from '../EditSheet/useSheet';
import { Illustration } from '../EmptyState/ChatEmpty';
import { RemoveSheet } from '../Profile/ProfileSheets';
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
  if (scope === 'tasks') return <CollectionRemoval name={name} onConfirm={onConfirm} onClose={onClose} />;
  return (
    <RemoveSheet title="Удалить папку?" text={removeFolderText(scope, name)} confirm="Удалить"
      onConfirm={onConfirm} onClose={onClose} />
  );
}

function CollectionRemoval({ name, onConfirm, onClose }: RemovalProps) {
  useSheet(onClose);
  const dockId = useId();
  const description = useId();
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  useTabAction({ icon: 'close', label: 'Закрыть без удаления', host, disabled: false, onClick: onClose, onLeave: onClose });
  return (
    <SheetOverlay onClose={onClose}>
      <div className="sheet filter-sheet collection-removal" role="dialog" aria-modal="true"
        aria-label="Удалить сборник?" aria-describedby={description} aria-owns={dockId}>
        <div className="sheet__body">
          <div className="collection-removal__message">
            <Illustration scene="folder" />
            <h2>Удалить сборник?</h2>
            <p id={description}>{removeFolderText('tasks', name)}</p>
          </div>
        </div>
      </div>
      <div id={dockId} ref={setHost} className="action-dock filter-dock" data-no-swipe="">
        <div className="settings-actions">
          <button type="button" onClick={onConfirm}><Trash aria-hidden="true" />Удалить</button>
          <button type="button" onClick={onClose}><Close aria-hidden="true" />Отмена</button>
        </div>
      </div>
    </SheetOverlay>
  );
}
