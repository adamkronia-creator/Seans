import { useState } from 'react';
import { SheetOverlay } from '../EditSheet/SheetOverlay';
import { useSheet } from '../EditSheet/useSheet';
import type { TaskFormOptions, TaskSettingsData } from '../../data/taskValues';
import type { TaskFileFormat } from './taskPrint';
import type { TestBlankData } from '../../data/testBlank';

type TaskDownloadSheetProps = {
  onClose: () => void;
  title: string;
  form: string;
} & ({ blank: TestBlankData } | {
  data: TaskSettingsData;
  options: TaskFormOptions;
});

export function TaskDownloadSheet(props: TaskDownloadSheetProps) {
  const { title, form, onClose } = props;
  const [pending, setPending] = useState<TaskFileFormat | null>(null);
  const [error, setError] = useState(false);
  useSheet(onClose);

  async function download(format: TaskFileFormat) {
    setPending(format);
    setError(false);
    try {
      const { downloadTask, downloadTest } = await import('./taskPrint');
      if ('blank' in props) await downloadTest(format, title, props.blank, form);
      else await downloadTask(format, title, props.data, form, props.options);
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
          <h2 className="sheet__heading" id="task-download-title">Печать</h2>
        </header>
        <div className="sheet__body">
          <p className="test-pass__confirm" role="status">
            {error ? 'Не удалось подготовить файл. Попробуйте ещё раз.' : pending ? 'Подготавливаем файл…' : 'Выберите формат, чтобы скачать и распечатать бланк.'}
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
