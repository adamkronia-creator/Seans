import { createContext, useContext } from 'react';
import type { LibraryTask, LibraryTest } from '../../data/library';
import type { TaskSettingsData } from '../../data/taskValues';
import type { ConclusionData } from '../../data/conclusions';
import type { TestBlankData } from '../../data/testBlank';
import type { HelpSlide } from '../../data/optionHelp';

/** Тест, к настройкам которого открыта подсказка: макеты в окне собираются из него, а не из снимков одного теста */
export interface HelpTest {
  /** Тест или задание: у задания есть ещё `task` с его настройками */
  test: LibraryTest | LibraryTask;
  /** Настройки задания: из них собираются макеты подсказок «Комментарий клиента» и «Оценить состояние» */
  task?: { data: TaskSettingsData };
  blank: TestBlankData | null;
  conclusion: ConclusionData | null;
  form: string;
  testForms?: string[];
  formDetails?: string;
  duration?: string;
}

export const HelpContext = createContext<HelpTest | null>(null);
export const useHelpTest = () => useContext(HelpContext);

/** У теста без примера заключения нет и слайдов про строку «Посмотреть бланк» в нём */
export function slidesFor(slides: HelpSlide[], ctx: HelpTest): HelpSlide[] {
  return slides.filter((s) => {
    if (s.scene === 'form') return (ctx.testForms?.length ?? 0) > 1;
    if (s.scene === 'blank-off' || s.scene === 'blank-on') return Boolean(ctx.conclusion);
    if (s.scene === 'blank-view') return Boolean(ctx.blank);
    // Итог для клиента есть только у тестов с заключением, остальные макеты теста — только с бланком
    if (s.scene === 'result-full' || s.scene === 'result-score') return Boolean(ctx.blank && ctx.conclusion);
    if (s.scene === 'blind-on' || s.scene === 'shuffle') return Boolean(ctx.blank);
    return true;
  }).map((slide) => {
    if (slide.scene !== 'form') return slide;
    return ctx.formDetails ? { ...slide, text: `${slide.text}\n${ctx.formDetails}.` } : slide;
  });
}
