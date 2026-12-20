import type { TestBlankData } from '../../data/testBlank';
import type { Content } from 'pdfmake/interfaces';
import { TASK_SCALE_LOW, TASK_SCALE_HIGH, type TaskField, type TaskFormOptions, type TaskSettingsData } from '../../data/taskValues';

export type TaskFileFormat = 'docx' | 'pdf';

type PrintItem =
  | { kind: 'title' | 'heading' | 'prompt' | 'body' | 'example' | 'option'; text: string }
  | { kind: 'lines'; count: number }
  | { kind: 'question'; text: string; answers: string[] };

function makeWorksheet(title: string, data: TaskSettingsData, form: string, options: TaskFormOptions) {
  const items: PrintItem[] = [];
  const text = (kind: Exclude<PrintItem, { kind: 'lines' | 'question' }>['kind'], value?: string) => {
    if (value) items.push({ kind, text: value });
  };
  const lines = (count: number) => items.push({ kind: 'lines', count });
  const choices = (values: string[]) => values.forEach((value) => text('option', `[   ]  ${value}`));
  const example = (value?: string) => {
    if (value && options.examples !== false) text('example', `Пример: ${value}`);
  };

  const scaleEnds = (min: string, max: string, low = TASK_SCALE_LOW, high = TASK_SCALE_HIGH) =>
    text('option', `${min} — ${low}, ${max} — ${high}`);

  function field(entry: TaskField, parentTitle?: string) {
    if ('label' in entry && entry.label !== parentTitle) text('prompt', entry.label);
    if ('hint' in entry) text('body', entry.hint);
    switch (entry.kind) {
      case 'text':
        entry.instructions?.forEach((value) => text('body', value));
        example(entry.example);
        lines(Math.max(2, entry.rows ?? 3));
        break;
      case 'sentence':
        text('body', entry.fixed ? entry.starters[entry.defaultStarter] : `Начало на выбор: ${entry.starters.join(' / ')}`);
        lines(2);
        break;
      case 'percent':
        text('option', entry.display ? (entry.display === 'ten-point' ? 'Оценка от 1 до 10: ______ из 10' : 'Оценка от 0 до 10: ______ из 10') : 'Оценка от 0 до 100%: ______ %');
        if (entry.display) scaleEnds(entry.display === 'ten-point' ? '1' : '0', '10');
        else scaleEnds('0%', '100%');
        break;
      case 'scale':
        text('option', 'Оценка: ______ из 10');
        scaleEnds(String(entry.min ?? 0), '10', entry.low || undefined, entry.high || undefined);
        break;
      case 'choice':
        text('body', entry.multiple ? 'Отметьте все подходящие варианты.' : 'Отметьте один вариант.');
        choices(entry.options);
        break;
      case 'list':
        for (let index = 0; index < Math.min(entry.max, Math.max(entry.count, 3)); index++) {
          text('prompt', `${entry.item ?? entry.label} ${index + 1}`.trim());
          lines(2);
          if (entry.rating) {
            text('option', 'Сила эмоции: ______ из 10');
            scaleEnds('1', '10');
          }
        }
        break;
      case 'factors':
        for (let index = 1; index <= 4; index++) {
          text('option', `Фактор ${index}: ___________________________________________    ______ %`);
        }
        scaleEnds('0%', '100%');
        text('option', `${entry.ownLabel}: ______ %  (100% минус сумма долей факторов)`);
        break;
      case 'entries':
        for (let index = 1; index <= entry.count; index++) {
          text('heading', `${entry.title} ${index}`);
          for (const group of entry.groups) {
            text('prompt', group.title);
            group.instructions?.forEach((value) => text('body', value));
            example(group.example);
            text('example', group.callout);
            group.fields.forEach((value) => field(value, group.title));
          }
        }
        break;
    }
  }

  text('title', title);
  if (!data.blank.variantLayout) {
    text('heading', 'Регламент выполнения');
    data.blank.rules(form, 'print').forEach((value) => text('body', value));
  }
  for (const section of data.blank.sections(form, 'print')) {
    if ((section.layout === 'comment' && !options.comment) || (section.layout === 'state' && !options.state)) continue;
    text('heading', section.title);
    text('body', section.hint);
    section.instructions?.forEach((value) => text('body', value));
    example(section.example);
    section.callout?.split('\n\n').forEach((value) => text('example', value));
    if (section.layout === 'comment') lines(3);
    else if (section.layout === 'state' || section.layout === 'mood') choices(data.blank.state);
    else section.fields.forEach((value) => field(value, section.title));
  }
  if (!data.blank.variantLayout && options.comment) {
    text('heading', 'Комментарий');
    text('body', data.blank.commentHint);
    lines(3);
  }
  if (!data.blank.variantLayout && options.state) {
    text('heading', data.blank.stateTitle ?? 'Как вы себя чувствуете?');
    text('body', data.blank.stateHint ?? 'Отметьте, как вы себя чувствуете после задания.');
    choices(data.blank.state);
  }
  return items;
}

async function makePdf(title: string, items: PrintItem[]): Promise<Blob> {
  const [{ default: pdfMake }, { default: fonts }] = await Promise.all([
    import('pdfmake/build/pdfmake'),
    import('pdfmake/build/vfs_fonts'),
  ]);
  const content: Content[] = items.map((item) => item.kind === 'lines' ? {
    unbreakable: true,
    margin: [0, 0, 0, 8],
    canvas: Array.from({ length: item.count }, (_, index) => {
      const y = (index + 1) * 21;
      return { type: 'line', x1: 0, y1: y, x2: 499, y2: y, lineWidth: 0.6, lineColor: '#949494' };
    }),
  } : item.kind === 'question' ? {
    unbreakable: true,
    stack: [
      { text: item.text, style: 'prompt' },
      ...item.answers.map(text => ({ text, style: 'option' })),
    ],
  } : {
    text: item.text,
    style: item.kind,
    headlineLevel: ['title', 'heading', 'prompt'].includes(item.kind) ? 1 : undefined,
  });
  const pdf = pdfMake.createPdf({
    info: { title },
    pageSize: 'A4',
    pageMargins: [48, 48, 48, 48],
    defaultStyle: { fontSize: 11, lineHeight: 1.15 },
    styles: {
      title: { bold: true, fontSize: 21, margin: [0, 0, 0, 12] },
      heading: { bold: true, fontSize: 14, margin: [0, 12, 0, 6] },
      prompt: { bold: true, margin: [0, 6, 0, 4] },
      body: { margin: [0, 0, 0, 5] },
      example: { italics: true, margin: [0, 0, 0, 5] },
      option: { margin: [0, 3, 0, 3] },
    },
    pageBreakBefore: (node, following) => node.headlineLevel === 1 && following.length === 0,
    content,
  }, undefined, undefined, fonts);
  return new Promise((resolve) => pdf.getBlob(resolve));
}

async function makeDocx(title: string, items: PrintItem[]): Promise<Blob> {
  const { BorderStyle, Document, HeadingLevel, Packer, Paragraph, TextRun } = await import('docx');
  const answerBorder = { style: BorderStyle.SINGLE, size: 4, color: "949494", space: 1 };
  const children = items.flatMap((item) => {
    if (item.kind === 'lines') {
      return Array.from({ length: item.count }, () => new Paragraph({
        border: { bottom: answerBorder, between: answerBorder },
        spacing: { before: 0, after: 100 },
        children: [new TextRun(' ')],
      }));
    }
    if (item.kind === 'question') {
      return [item.text, ...item.answers].map((text, i) => new Paragraph({
        keepNext: i < item.answers.length,
        keepLines: true,
        spacing: { before: i === 0 ? 160 : 0, after: 80 },
        children: [new TextRun({ text, bold: i === 0 })],
      }));
    }
    const heading = item.kind === 'heading' ? HeadingLevel.HEADING_1 : item.kind === 'title' ? HeadingLevel.TITLE : undefined;
    return new Paragraph({
      heading,
      keepNext: Boolean(heading) || item.kind === 'prompt',
      spacing: { before: heading ? 180 : 0, after: 100 },
      children: [new TextRun({ text: item.text, bold: Boolean(heading) || item.kind === 'prompt', italics: item.kind === 'example', color: '171717' })],
    });
  });
  return Packer.toBlob(new Document({
    title,
    styles: { default: { document: { run: { font: 'Arial', size: 22 } } } },
    sections: [{
      properties: { page: { size: { width: '210mm', height: '297mm' }, margin: { top: 960, right: 960, bottom: 960, left: 960 } } },
      children,
    }],
  }));
}

export async function downloadTask(format: TaskFileFormat, title: string, data: TaskSettingsData, form: string, options: TaskFormOptions) {
  return downloadFile(format, title, makeWorksheet(title, data, form, options));
}

export function downloadTest(format: TaskFileFormat, title: string, blank: TestBlankData, form: string) {
  const items: PrintItem[] = [{ kind: 'title', text: title }];
  if (form && form !== 'Единая') items.push({ kind: 'body', text: 'Форма бланка: ' + form });
  items.push({ kind: 'heading', text: 'Регламент выполнения' });
  blank.rules.forEach(text => items.push({ kind: 'body', text }));
  blank.questions.forEach((q, index) => {
    if (q.heading) items.push({ kind: 'heading', text: q.heading });
    const answers = q.opposite !== undefined
      ? [q.answers.map(value => '[   ] ' + value).join('     '), q.opposite]
      : q.answers.map((value, i) => '[   ]  ' + (blank.numbered === false ? '' : (i + 1) + '. ') + value);
    items.push({ kind: 'question', text: `№ ${index + 1}. ${q.prompt}`.trim(), answers });
  });
  return downloadFile(format, title, items);
}

async function downloadFile(format: TaskFileFormat, title: string, items: PrintItem[]) {
  const blob = await (format === 'docx' ? makeDocx(title, items) : makePdf(title, items));
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${title.replace(/[<>:"/\\|?*]/g, '-').replace(/[. ]+$/, '') || 'Задание'}.${format}`;
  document.body.append(link);
  link.click();
  link.remove();
  // Браузер может начать чтение файла после обработки нажатия.
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
