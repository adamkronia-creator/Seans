import { ActivityHeader } from './ActivityHeader';
import { useRef, useState } from 'react';
import { EmptyState } from '../EmptyState/EmptyState';
import { IconSearch, IconTabTests } from '../icons';
import { findClientResult } from '../../data/clientResults';
import type { ConclusionData } from '../../data/conclusions';
import { LIBRARY, SMOL_GLASS_ID } from '../../data/library';
import { testBlank } from '../../data/testBlank';
import { useSelfResult } from '../../data/selfTest';
import { useBackHandler } from '../../utils/backHandler';
import { transition } from '../../utils/transition';
import { TestBlank } from './TestBlank';
import { TestHeader } from './TestHeader';
import { MaterialLinks } from './SettingsPanels';
import { TestConclusion } from './TestConclusion';
import './TestSettings.css';
import './TestSettings.pm.css';
import { TestWallpaper } from './TestWallpaper';
import './TestDocument.css';
import './SmolGlass.css';

interface TestResultProps {
  resultId: string;
  onBack: () => void;
}

/** Что показывает экран: у собственного прохождения заключение есть всегда, у результата клиента — если для теста заведён подсчёт */
interface ShownResult {
  testId: string;
  data?: ConclusionData;
  form: string;
  answers?: Record<number, number>;
}

/**
 * Результат теста: заключение с общей информацией и шкалами. Открывается для собственного прохождения психолога
 * и для теста, который прошёл клиент (кнопка «Посмотреть» под сообщением, карточка во вкладке «Тесты», «События»).
 * Если сохранены ответы (у результатов клиента они есть всегда, у своих — при включённой «Сохранить бланк»), в заключении есть кнопка к бланку со всеми ответами.
 */
export function TestResult({ resultId, onBack }: TestResultProps) {
  const position = useRef(0);
  const own = useSelfResult(resultId);
  const result: ShownResult | undefined = own ?? findClientResult(resultId);
  const [inBlank, setInBlank] = useState(false);
  const closeDetail = () => transition(() => setInBlank(false), 'back');
  // Жест «назад» из бланка ведёт к заключению, как кнопка в шапке
  useBackHandler(inBlank, closeDetail);
  const test = result && LIBRARY.find((t) => t.id === result.testId);

  if (!result || !test) {
    return (
      <section className="test-settings test-settings--compact test-document result-document">
        <ActivityHeader subtitle="Диагностика" onBack={onBack} />
        <EmptyState scene="search" icon={<IconSearch />} title="Результат не найден" text="Запись недоступна в этой вкладке." />
      </section>
    );
  }

  const { data } = result;
  // Прототип и оригинал используют одну методику, но у них разные ключи прохождения.
  const glass = own?.runKey === SMOL_GLASS_ID;

  const blank = result.answers ? testBlank(result.testId) : undefined;
  const openBlank = blank ? () => transition(() => setInBlank(true), 'forward') : undefined;
  if (inBlank && blank && result.answers) {
    return (
      <section data-smol-glass={glass || undefined} className="test-settings test-settings--compact test-document result-document">
        <TestWallpaper testId={test.id} />
        <TestHeader test={test} status="Бланк тестирования" onBack={closeDetail} />
        <div className="test-settings__scroll" key="blank">
          <TestBlank data={blank} fill={{ answers: result.answers }} />
        </div>
      </section>
    );
  }

  if (!data) {
    return (
      <section data-smol-glass={glass || undefined} className="test-settings test-settings--compact test-document result-document">
        <TestWallpaper testId={test.id} />
        <TestHeader test={test} status="Заключение" onBack={onBack} />
        <MaterialLinks onBlank={openBlank} />
        <EmptyState scene="test" icon={<IconTabTests />} title="Заключение пока недоступно" text="Для этого теста в приложении ещё нет шкал и подсчёта баллов." />
      </section>
    );
  }

  return (
    <section data-smol-glass={glass || undefined} className="test-settings test-settings--compact test-document result-document">
      <TestWallpaper testId={test.id} />
      <TestConclusion previous={own?.previous} data={data} form={result.form} report={{ test, result: true, onBack, position }}
        onOpenBlank={openBlank} />
    </section>
  );
}
