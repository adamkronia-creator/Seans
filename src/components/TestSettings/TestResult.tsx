import { ActivityHeader } from './ActivityHeader';
import { useRef, useState } from 'react';
import { EmptyState } from '../EmptyState/EmptyState';
import { IconSearch, IconTabTests } from '../icons';
import { findClientResult } from '../../data/clientResults';
import type { ConclusionData } from '../../data/conclusions';
import { LIBRARY } from '../../data/library';
import { testBlank } from '../../data/testBlank';
import { useSelfResult } from '../../data/selfTest';
import { useBackHandler } from '../../utils/backHandler';
import { transition } from '../../utils/transition';
import { TestBlank } from './TestBlank';
import { TestHeader } from './TestHeader';
import { TestConclusion, TestConclusionActions } from './TestConclusion';
import './TestSettings.css';
import './TestSettings.pm.css';
import { TestWallpaper } from './TestWallpaper';
import './TestDocument.css';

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

  // Результаты живут, пока открыта страница: после перезагрузки по прямой ссылке их уже нет
  if (!result || !test) {
    return (
      <section className="test-settings test-settings--compact test-document result-document">
        <ActivityHeader title="Результат тестирования" subtitle="Диагностика" onBack={onBack} />
        <EmptyState icon={<IconSearch />} title="Результат не найден" text="Результаты хранятся, пока приложение открыто: после перезагрузки страницы они пропадают." />
      </section>
    );
  }

  const status = own ? 'Результат тестирования' : 'Результат клиента';
  const { data } = result;

  // Для некоторых тестов (RSES) в приложении ещё нет шкал и подсчёта: заключение построить не из чего
  const blank = result.answers ? testBlank(result.testId) : undefined;
  const openBlank = blank ? () => transition(() => setInBlank(true), 'forward') : undefined;
  if (!data && !inBlank) {
    return (
      <section className="test-settings test-settings--compact test-document result-document">
        <TestWallpaper testId={test.id} />
        <TestHeader test={test} status={status} onBack={onBack} />
        <TestConclusionActions onOpenBlank={openBlank} />
        <EmptyState icon={<IconTabTests />} title="Заключение пока недоступно" text="Для этого теста в приложении ещё нет шкал и подсчёта баллов." />
      </section>
    );
  }

  const showBlank = inBlank && blank && result.answers;

  return (
    <section className="test-settings test-settings--compact test-document result-document">
      <TestWallpaper testId={test.id} />
      {showBlank && <TestHeader test={test} status="Бланк тестирования" onBack={closeDetail} />}
      {showBlank ? (
        <div className="test-settings__scroll" key="blank">
          <TestBlank data={blank} fill={{ answers: result.answers! }} />
        </div>
      ) : (
        <TestConclusion previous={own?.previous} data={data!} form={result.form} report={{ test, result: true, onBack, position }}
          onOpenBlank={openBlank} />
      )}
    </section>
  );
}
