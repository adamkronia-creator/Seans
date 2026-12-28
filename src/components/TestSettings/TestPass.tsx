import { MaterialCover } from './MaterialCover';
import { materialCover } from '../../utils/materialArt';
import { PassActions } from './SettingsActions';
import type { TestProgress } from './TestHeader';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import type { LibraryTest } from '../../data/library';
import type { Completion } from '../../data/resultMode';
import { answerQuestion, finishRun, questionOrder, rememberQuestion, resetRun, useSelfRun } from '../../data/selfTest';
import type { TestBlankData } from '../../data/testBlank';
import { Toast } from '../Toast/Toast';
import { useSheet } from '../EditSheet/useSheet';
import { ClientIntro, testFacts } from './ClientParts';
import { REGULATION_TITLE } from './FormPanel';
import { TestDone } from './TestDone';
import { ADVANCE_MS, JumpSheet, PassQuestion } from './TestPassSingle';
import { feedback } from './usePassSwipe';
import { useTestMotion } from './TestMotion';
import { SheetOverlay } from '../EditSheet/SheetOverlay';
import '../EditSheet/EditSheet.css';
import './TestPass.css';

/** Экран клиента: тест, присланный специалистом (или отправленный себе). Прохождение то же, что у специалиста, с сообщением и выбранным экраном завершения */
interface TestClient extends Completion {
  toSelf?: boolean;
  /** «Завершить» на экране «Спасибо» */
  onExit: () => void;
}

interface TestPassProps {
  /** Сообщение специалиста; пустое, если оно выключено */
  message: string;
  /** Время выполнения из описания теста («15–20 мин.») */
  duration?: string;
  runKey: string;
  /** В слепом тесте иллюстрации и аватар не передаются. */
  material?: LibraryTest;
  header: (progress?: TestProgress) => ReactNode;
  testId: string;
  blank: TestBlankData;
  /** Форма бланка выбрана заранее в настройках теста: при прохождении её не спрашивают */
  form: string;
  /** Переключатель «Сохранить бланк» из настроек: сохранять ли ответы вместе с результатом */
  saveBlank: boolean;
  /** «Перемешать вопросы»: вопросы идут в случайном порядке */
  shuffle?: boolean;
  /** Результат посчитан и сохранён: id результата (у клиента не вызывается: он остаётся на экране «Спасибо») */
  onDone?: (resultId: string) => void;
  client?: TestClient;
}

function ResetSheet({ answered, onConfirm, onClose }: { answered: number; onConfirm: () => void; onClose: () => void }) {
  useSheet(onClose);
  return (
    <SheetOverlay onClose={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label="Сбросить ответы">
        <div className="sheet__header">
          <h2 className="sheet__heading">Сбросить ответы?</h2>
        </div>
        <div className="sheet__body">
          <p className="test-pass__confirm">Отмеченные ответы ({answered}) будут удалены, и тест придётся начать сначала.</p>
        </div>
        <div className="sheet__footer">
          <button type="button" className="sheet__button" onClick={onClose}>
            Отмена
          </button>
          <button type="button" className="sheet__button sheet__button--primary" onClick={onConfirm}>
            Сбросить
          </button>
        </div>
      </div>
    </SheetOverlay>
  );
}

/**
 * Прохождение теста самому: внизу счётчик и кнопки, ответы отмечаются в бланке.
 * Вопросы идут по одному: сначала инструкция, затем вопрос за вопросом с кнопками «Назад» и «Далее».
 * У клиента тот же экран: на первом шаге добавляются сообщение специалиста и сведения, после завершения — «Спасибо».
 */
export function TestPass({ message, duration, header, testId, runKey, material, blank: source, form, saveBlank, shuffle = false, onDone, client }: TestPassProps) {
  const selfRun = useSelfRun(runKey);
  const total = source.questions.length;
  // Вопросы показываются по порядку order; ответы и баллы по-прежнему привязаны к исходному номеру вопроса.
  // Ниже blank и run.answers — уже в порядке показа, поэтому остальной экран о перемешивании не знает
  const order = useMemo(() => questionOrder(runKey, total, shuffle), [runKey, total, shuffle, selfRun]);
  const blank = useMemo<TestBlankData>(() => {
    if (!shuffle) return source;
    // В ИТТ период оценки относится ко всей группе, даже если вопросы перемешаны.
    let heading: string | undefined;
    const questions = source.questions.map(question => {
      heading = question.heading ?? heading;
      return { ...question, heading };
    });
    return { ...source, questions: order.map(q => questions[q]) };
  }, [source, shuffle, order]);
  const run = useMemo(
    () => ({ ...selfRun, answers: Object.fromEntries(order.flatMap((q, pos) => (selfRun.answers[q] === undefined ? [] : [[pos, selfRun.answers[q]]]))) as Record<number, number> }),
    [selfRun, order],
  );
  const answered = Object.keys(run.answers).length;
  // Первый вопрос без ответа (с 0), −1 если ответили на всё
  const firstOpen = blank.questions.findIndex((_, i) => run.answers[i] === undefined);
  const [missing, setMissing] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const timers = useRef<number[]>([]);

  // По одному: −1 — инструкция, дальше номер открытого вопроса (с 0).
  const [step, setStep] = useState(() => {
    const saved = order.indexOf(selfRun.position ?? -1);
    return !answered ? -1 : saved >= 0 ? saved : firstOpen >= 0 ? firstOpen : total - 1;
  });
  const [resumed, setResumed] = useState(answered > 0);
  useEffect(() => {
    if (!resumed) return;
    const timeout = setTimeout(() => setResumed(false), 2300);
    return () => clearTimeout(timeout);
  }, [resumed]);
  // Вопрос, с которого ушли к правилам: «Продолжить» вернёт на него
  const [returnTo, setReturnTo] = useState<number | null>(null);
  const [jumpOpen, setJumpOpen] = useState(false);
  // Результат текущего прохождения для экрана завершения клиента.
  const [finished, setFinished] = useState<ReturnType<typeof finishRun>>();
  const scrollRef = useRef<HTMLDivElement>(null);
  const advance = useRef<number>();

  useEffect(
    () => () => {
      timers.current.forEach((t) => window.clearTimeout(t));
      window.clearTimeout(advance.current);
    },
    [],
  );

  const swipe = useTestMotion(scrollRef, finished ? -2 : step, !finished && !jumpOpen && !resetOpen, delta => {
    if (delta < 0 && step >= 0) goTo(step - 1);
    if (delta > 0 && step < 0) start();
    else if (delta > 0 && step < total - 1 && run.answers[step] !== undefined) goTo(step + 1);
  }, materialCover(material) ?? material?.icon);

  const later = (fn: () => void, ms: number) => timers.current.push(window.setTimeout(fn, ms));

  const goTo = (target: number) => {
    window.clearTimeout(advance.current);
    const next = Math.min(Math.max(target, -1), total - 1);
    if (next === step) return;
    setResumed(false);
    if (next >= 0) rememberQuestion(runKey, order[next]);
    if (next < 0) setReturnTo(step);
    setStep(next);
  };

  /** С правил: на вопрос, с которого ушли, а в начале — на первый без ответа */
  const start = () => {
    const target = returnTo ?? (firstOpen >= 0 ? firstOpen : total - 1);
    setReturnTo(null);
    goTo(target);
  };

  const finish = () => {
    window.clearTimeout(advance.current);
    if (firstOpen >= 0) {
      feedback([10, 70, 10]);
      setMissing(firstOpen);
      setJumpOpen(true);
      setToast(`Осталось ответить: ${total - answered}`);
      goTo(firstOpen);
      later(() => setToast(null), 2600);
      return;
    }
    const result = finishRun(testId, total, form, saveBlank, runKey);
    if (!result) return;
    feedback([10, 55, 10]);
    if (client && !client.toSelf) setFinished(result);
    else onDone?.(result.id);
  };

  const onAnswer = (question: number, answer: number) => {
    setResumed(false);
    setMissing(null);
    answerQuestion(runKey, order[question], answer, { form, saveBlank, shuffle });
  };

  /** Вариант нажат пальцем или мышью: чуть погодя открываем следующий вопрос; на последнем остаёмся — дальше «Завершить тест» */
  const picked = (question: number) => {
    if (question >= total - 1 || answered === total || (answered === total - 1 && run.answers[question] === undefined)) return;
    window.clearTimeout(advance.current);
    advance.current = window.setTimeout(() => goTo(question + 1), ADVANCE_MS);
  };

  const openAll = () => {
    window.clearTimeout(advance.current);
    setJumpOpen(true);
  };

  return (
    <>
      {header(finished ? undefined : { at: step + 1, total, answered, onOpen: openAll })}
      <div className="test-settings__scroll test-run" data-finished={!!finished} key={finished ? 'thanks' : step} ref={scrollRef}
        onKeyDownCapture={() => window.clearTimeout(advance.current)} {...swipe}>
        {!finished && material && <MaterialCover item={material} compact={step >= 0} />}
        {finished && client ? (
          <TestDone material={material} data={finished.data} previous={finished.previous} result={client.result} completionText={client.completionText} />
        ) : step < 0 ? (
          <ClientIntro message={message} rules={blank.rules} facts={testFacts(total, duration)} />
        ) : (
          <PassQuestion
            data={blank}
            index={step}
            answer={run.answers[step]}
            missing={missing === step}
            onChoose={(answer) => onAnswer(step, answer)}
            onPick={() => picked(step)}
          />
        )}
      </div>

      <div className="test-settings__cta test-pass__cta">
        {finished && client ? (
          <PassActions label="Завершить" progress={1} last onNext={client.onExit} />
        ) : step < 0 ? (
          <PassActions label={answered > 0 || returnTo !== null ? 'Продолжить' : 'Начать'} onNext={start} />
        ) : (
          <PassActions label={step < total - 1 ? 'Далее' : 'Завершить тест'} last={step === total - 1}
            progress={answered / total} finish={answered === total ? { label: 'Завершить тест', onClick: finish } : undefined}
            onBack={() => goTo(step - 1)} disabled={step < total - 1 && run.answers[step] === undefined}
            onNext={step < total - 1 ? () => goTo(step + 1) : finish} />
        )}

        {resumed && !toast && <span className="test-resume" role="status">Вы остановились здесь</span>}
        {toast && <Toast text={toast} className="test-pass__toast" />}
      </div>

      {jumpOpen && (
        <JumpSheet
          total={total}
          answers={run.answers}
          current={step}
          highlightMissing={missing !== null}
          rulesLabel={REGULATION_TITLE}
          onClose={() => setJumpOpen(false)}
          onReset={answered ? () => {
            setJumpOpen(false);
            setResetOpen(true);
          } : undefined}
          onPick={(index) => {
            setJumpOpen(false);
            goTo(index);
          }}
          onRules={() => {
            setJumpOpen(false);
            goTo(-1);
          }}
        />
      )}

      {resetOpen && (
        <ResetSheet
          answered={answered}
          onClose={() => setResetOpen(false)}
          onConfirm={() => {
            window.clearTimeout(advance.current);
            resetRun(runKey);
            setResumed(false);
            setMissing(null);
            setResetOpen(false);
            setStep(-1);
            setReturnTo(null);
          }}
        />
      )}
    </>
  );
}
