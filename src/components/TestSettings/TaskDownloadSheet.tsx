import { useState } from 'react';
import { SheetOverlay } from '../EditSheet/SheetOverlay';
import { useSheet } from '../EditSheet/useSheet';
import type { TaskFormOptions, TaskSettingsData } from '../../data/taskValues';
import type { TaskFileFormat } from './taskPrint';
import type { TestBlankData } from '../../data/testBlank';

export function DownloadButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" className="test-settings__cta-button test-settings__cta-button--ghost task-settings__download"
      aria-label={label} aria-haspopup="dialog" onClick={onClick}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M5 3h12l4 4v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z" />
        <path d="M7 3v6h9V3M7 21v-8h10v8M13 5v2" />
      </svg>
    </button>
  );
}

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
          <h2 className="sheet__heading" id="task-download-title">{'blank' in props ? 'Скачать бланк' : 'Скачать задание'}</h2>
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
