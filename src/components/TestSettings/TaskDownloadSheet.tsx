import { useState } from 'react';
import { SheetOverlay } from '../EditSheet/SheetOverlay';
import { useSheet } from '../EditSheet/useSheet';
import type { TaskFormOptions, TaskSettingsData } from '../../data/taskValues';
import type { TaskFileFormat } from './taskPrint';

interface TaskDownloadSheetProps {
  title: string;
  data: TaskSettingsData;
  form: string;
  options: TaskFormOptions;
  onClose: () => void;
}

export function TaskDownloadSheet({ title, data, form, options, onClose }: TaskDownloadSheetProps) {
  const [pending, setPending] = useState<TaskFileFormat | null>(null);
  const [error, setError] = useState(false);
  useSheet(onClose);

  async function download(format: TaskFileFormat) {
    setPending(format);
    setError(false);
    try {
      const { downloadTask } = await import('./taskPrint');
      await downloadTask(format, title, data, form, options);
    } catch {
      setError(true);
    } finally {
      setPending(null);
    }
  }

  return (
    <SheetOverlay onClose={onClose}>
      <section className="sheet" role="dialog" aria-modal="true" aria-labelledby="task-download-title">
        <header className="sheet__header">
          <h2 className="sheet__heading" id="task-download-title">Скачать задание</h2>
        </header>
        <div className="sheet__body">
          <p className="test-pass__confirm" role="status">
            {error ? 'Не удалось подготовить файл. Попробуйте ещё раз.' : pending ? 'Подготавливаем файл…' : 'Выберите формат бланка для печати'}
          </p>
        </div>
        <div className="sheet__footer">
          <button type="button" className="sheet__button" disabled={pending !== null} onClick={() => void download('docx')}>DOCX</button>
          <button type="button" className="sheet__button sheet__button--primary" disabled={pending !== null} onClick={() => void download('pdf')}>PDF</button>
        </div>
      </section>
    </SheetOverlay>
  );
}
