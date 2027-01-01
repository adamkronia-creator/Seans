import { forwardRef, type ComponentPropsWithoutRef } from 'react';

type Props = Pick<ComponentPropsWithoutRef<'input'>, 'accept' | 'capture' | 'multiple'> & {
  onFiles: (files: File[]) => void;
};

/** Сбрасываем поле до обработки, чтобы тот же файл можно было выбрать повторно. */
export const FileInput = forwardRef<HTMLInputElement, Props>(function FileInput({ onFiles, ...props }, ref) {
  return (
    <input {...props} type="file" ref={ref} hidden onChange={({ currentTarget }) => {
      const files = Array.from(currentTarget.files ?? []);
      currentTarget.value = '';
      if (files.length) onFiles(files);
    }} />
  );
});
