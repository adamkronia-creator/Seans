import { MaterialCover } from './MaterialCover';
import { materialCover } from '../../utils/materialArt';
import { feedback } from './usePassSwipe';
import { useTestMotion } from './TestMotion';
import { useEffect, useRef, useState } from 'react';
import type { LibraryTest } from '../../data/library';
import { conclusionFor } from '../../data/conclusions';
import { blindTitle, type Completion } from '../../data/resultMode';
import type { TestBlankData } from '../../data/testBlank';
import { ClientIntro, testFacts } from './ClientParts';
import { REGULATION_TITLE } from './FormPanel';
import { TaskPassButtons } from './PassParts';
import { TestDone } from './TestDone';
import { TestHeader } from './TestHeader';
import { ADVANCE_MS, JumpSheet, PassQuestion } from './TestPassSingle';
import './TestPreview.css';
import { TestWallpaper } from './TestWallpaper';
import './TestDocument.css';

type Stage = 'start' | 'progress' | 'end';

const STAGES: { id: Stage; label: string }[] = [
  { id: 'start', label: 'Начало' },
  { id: 'progress', label: 'В процессе' },
  { id: 'end', label: 'Конец' },
];

interface TestPreviewProps extends Completion {
  test: LibraryTest;
  blank: TestBlankData;
  /** Слепое тестирование: клиент не видит название теста и его цель */
  blind: boolean;
  /** Время выполнения из описания теста («15–20 мин.») */
  duration?: string;
  message?: string;
  /** С какого этапа открыть (в подсказках — нужный экран сразу) */
  initialStage?: Stage;
  /** Только экран телефона без вкладок этапов и рамки (макеты в подсказках); кнопки внизу те же, что у клиента */
  bare?: boolean;
  /** Предпросмотр в окне: без вкладок этапов, вопросов не больше первых пяти */
  screen?: boolean;
  /** В прототипе паузу можно менять. null оставляет только ручной переход. */
  advanceMs?: number | null;
  /** «Отмена» в шапке экрана (предпросмотр в окне) */
  onClose?: () => void;
}

/**
 * Блок «Предпросмотр» внизу настроек теста: то, что увидит клиент, в рамке телефона. Меняете настройку выше — рамка меняется сразу.
 * Внутри: начало (сообщение, инструкция, число вопросов, время, кто увидит результат),
 * вопрос с ответами и завершение. Внутри рамки тот же интерфейс, что у клиента и при прохождении самому.
 * Ответы здесь никуда не сохраняются. При слепом тестировании название и значок теста скрыты.
 */
/** Сколько первых вопросов показывает предпросмотр в окне: остальные устроены так же */
export const PREVIEW_QUESTIONS = 5;

export function TestPreview({ test, blank: fullBlank, blind, result, completionText, duration, message = '', initialStage = 'start', bare, screen, advanceMs = ADVANCE_MS, onClose }: TestPreviewProps) {
  const blank = screen ? { ...fullBlank, questions: fullBlank.questions.slice(0, PREVIEW_QUESTIONS) } : fullBlank;
  // Номер слепого теста в предпросмотре: время открытия настроек; у настоящего теста он ставится при отправке
  const [title] = useState(() => blindTitle());
  const [stage, setStage] = useState<Stage>(initialStage);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<Record<number, number>>({});
  const [jumpOpen, setJumpOpen] = useState(false);
  const total = blank.questions.length;
  const answered = Object.keys(picked).length;
  const last = index >= total - 1;
  const screenRef = useRef<HTMLDivElement>(null);
  const advance = useRef<number>();

  useEffect(() => () => window.clearTimeout(advance.current), []);
  // Новый этап и новый вопрос открываются с начала экрана
  useEffect(() => {
    screenRef.current?.scrollTo({ top: 0 });
  }, [stage, index]);

  const goTo = (target: number) => {
    window.clearTimeout(advance.current);
    const next = Math.min(Math.max(target, 0), total - 1);
    if (next === index) return;
    setIndex(next);
  };
  /** Вариант нажат: чуть погодя открываем следующий вопрос, как при самостоятельном прохождении */
  const onPick = () => {
    if (last || advanceMs === null) return;
    window.clearTimeout(advance.current);
    advance.current = window.setTimeout(() => goTo(index + 1), advanceMs);
  };
  const toStage = (next: Stage) => {
    window.clearTimeout(advance.current);
    if (next === 'end') feedback([10, 55, 10]);
    setStage(next);
  };

  const swipe = useTestMotion(screenRef, stage === 'start' ? -1 : stage === 'end' ? -2 : index,
    !jumpOpen, delta => {
      if (stage === 'progress' && delta < 0 && index > 0) goTo(index - 1);
      else if (stage === 'progress' && delta > 0 && !last && picked[index] !== undefined) goTo(index + 1);
      else if (stage === 'progress' && delta < 0) toStage('start');
      else if ((stage === 'start' && delta > 0) || (stage === 'end' && delta < 0)) toStage('progress');
    }, blind ? undefined : materialCover(test) ?? test.icon);

  return (
    <>
      <div id={bare ? undefined : 'preview'} className={`tp tp--inline${bare ? ' tp--bare' : ''}`}>
        {!bare && !screen && (
          <div className="tp__tabs" role="group" aria-label="Этап прохождения">
            {STAGES.map(({ id, label }) => (
              <button key={id} type="button" className={`tp__tab${stage === id ? ' tp__tab--on' : ''}`} aria-pressed={stage === id} onClick={() => toStage(id)}>
                {label}
              </button>
            ))}
          </div>
        )}

        <div className="tp__phone test-document" data-hscroll>
          <TestWallpaper testId={blind ? undefined : test.id} />
          <TestHeader onBack={onClose} test={test} client={{ blind, title }} status={stage === 'end' ? 'Завершение' : 'Прохождение'}
            progress={stage === 'end' ? undefined : {
              at: stage === 'start' ? 0 : index + 1, total, answered,
              onOpen: () => {
                window.clearTimeout(advance.current);
                setJumpOpen(true);
              },
            }} />
          <div className="test-settings__scroll tp__screen test-run" data-finished={stage === 'end'}
            onKeyDownCapture={() => window.clearTimeout(advance.current)} {...swipe} key={stage === 'progress' ? index : stage} ref={screenRef}>
            {!blind && stage !== 'end' && <MaterialCover item={test} compact={stage === 'progress'} />}
            {stage === 'start' && <ClientIntro message={message} rules={blank.rules} facts={testFacts(total, duration)} />}
            {stage === 'progress' && (
              <PassQuestion
                data={blank}
                index={index}
                answer={picked[index]}
                missing={false}
                onChoose={(answer) => setPicked({ ...picked, [index]: answer })}
                onPick={onPick}
              />
            )}
            {stage === 'end' && <TestDone material={blind ? undefined : test} data={conclusionFor(test.id)} preview result={result} completionText={completionText} />}
          </div>

          {stage !== 'end' && (
            <div className="test-settings__cta test-pass__cta tp__footer">
              {stage === 'start' ? (
                <TaskPassButtons capsule advance label="Начать" onNext={() => toStage('progress')} />
              ) : (
                <TaskPassButtons capsule label={last ? 'Завершить тест' : 'Далее'} advance={!last}
                  disabled={!last && picked[index] === undefined}
                  onBack={() => index === 0 ? toStage('start') : goTo(index - 1)}
                  onNext={() => last ? toStage('end') : goTo(index + 1)} />
              )}
            </div>
          )}
        </div>
      </div>
      
      {jumpOpen && (
        <JumpSheet
          total={total}
          answers={picked}
          current={stage === 'start' ? -1 : index}
          rulesLabel={REGULATION_TITLE}
          onClose={() => setJumpOpen(false)}
          onPick={(i) => {
            setJumpOpen(false);
            setStage('progress');
            goTo(i);
          }}
          onRules={() => {
            setJumpOpen(false);
            toStage('start');
          }}
        />
      )}
    </>
  );
}
