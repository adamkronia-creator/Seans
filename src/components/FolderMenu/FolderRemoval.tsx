import { useId, useState } from 'react';
import Close from '../../assets/icons/solar/close.svg?react';
import Trash from '../../assets/icons/solar/trash-bin-trash.svg?react';
import type { FolderScope } from '../../data/folders';
import { SheetOverlay } from '../EditSheet/SheetOverlay';
import { useSheet } from '../EditSheet/useSheet';
import { Illustration } from '../EmptyState/ChatEmpty';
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
  return <RemovalSheet title={title} text={removeFolderText(scope, name)} scene="folder" onConfirm={onConfirm} onClose={onClose} />;
}

export function RemovalSheet({ title, text, scene, onConfirm, onClose }: Omit<RemovalProps, 'name'> & {
  title: string;
  text: string;
  scene: 'folder' | 'variant';
}) {
  useSheet(onClose);
  const dockId = useId();
  const description = useId();
  return (
    <SheetOverlay onClose={onClose}>
      <div className="sheet filter-sheet collection-removal" role="dialog" aria-modal="true"
        aria-label={title} aria-describedby={description} aria-owns={dockId}>
        <div className="sheet__body">
          <div className="collection-removal__message">
            <Illustration scene={scene} />
            <h2>{title}</h2>
            <p id={description}>{text}</p>
          </div>
        </div>
      </div>
      <RemovalDock id={dockId} onConfirm={onConfirm} onClose={onClose} />
    </SheetOverlay>
  );
}

export function RemovalDock({ id, onConfirm, onClose }: Omit<RemovalProps, 'name'> & { id?: string }) {
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  useTabAction({ icon: 'close', label: 'Закрыть без удаления', host, disabled: false, onClick: onClose, onLeave: onClose });
  return (
    <div id={id} ref={setHost} className="action-dock filter-dock removal-dock" data-no-swipe="">
      <div className="settings-actions">
        <button type="button" onClick={onConfirm}><Trash aria-hidden="true" />Удалить</button>
        <button type="button" onClick={onClose}><Close aria-hidden="true" />Отмена</button>
      </div>
    </div>
  );
}
