import { Button } from '../Controls/Button';
import { useState } from 'react';
import { useTabAction } from '../TabBar/useTabAction';
import { Toast } from '../Toast/Toast';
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
  useTabAction({ icon: 'done', label: 'Готово', disabled: pending !== null, onClick: onClose, onLeave: onClose });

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
    <>
      <div className="test-settings__cta settings-actions" role="group" aria-label="Печать">
        <Button disabled={pending !== null} onClick={() => void download('docx')}>.DOCX</Button>
        <Button disabled={pending !== null} onClick={() => void download('pdf')}>.PDF</Button>
      </div>
      {(pending || error) && <Toast className="test-settings__toast--cta"
        text={error ? 'Не удалось подготовить файл. Попробуйте ещё раз.' : 'Подготавливаем файл…'} />}
    </>
  );
}
