import { StepStatus } from './PassParts';
import { useAnswerMotion, ripple } from './TestMotion';
import { reducedMotion } from '../../utils/swipe';
import { useEffect, useRef } from 'react';
import { IconTestChevron } from '../icons';
import type { TestBlankData } from '../../data/testBlank';
import { useSheet } from '../EditSheet/useSheet';
import { BlankQuestionBody, QuestionPanel } from './TestBlank';
import { SheetOverlay } from '../EditSheet/SheetOverlay';
import '../EditSheet/EditSheet.css';
import './TestPass.css';

/** Пауза после ответа, прежде чем открыть следующий вопрос: выбранный вариант успевает подсветиться */
export const ADVANCE_MS = 280;

/** Пояснение к группе длиннее этого на экране вопроса не показывается */
const HEADING_MAX = 80;

/** Пояснение к группе вопросов («Сейчас, в данный момент:»): в данных оно стоит у первого вопроса группы, а на отдельном экране нужно у каждого */
function headingOf(data: TestBlankData, index: number): string | undefined {
  for (let i = index; i >= 0; i--) {
    const heading = data.questions[i].heading;
    if (heading) return heading;
  }
  return undefined;
}

interface PassQuestionProps {
  data: TestBlankData;
  /** Номер вопроса (с 0) */
  index: number;
  /** Номер выбранного ответа */
  answer: number | undefined;
  /** Вопрос без ответа, к которому привела кнопка «Завершить тест»: он подсвечивается */
  missing: boolean;
  onChoose: (answer: number) => void;
  /** Вариант нажат пальцем или мышью: можно открывать следующий вопрос */
  onPick: () => void;
}

/** Тот же блок вопроса, что и в полном бланке. */
export function PassQuestion({ data, index, answer, missing, onChoose, onPick }: PassQuestionProps) {
  const full = headingOf(data, index);
  // Длинная инструкция («Выберите ответ, который наиболее точно…») клиент уже прочитал перед началом, она доступна в «Все вопросы»;
  // на каждом экране она съедает пол-экрана, и вопрос с ответами приходится прокручивать. Короткие пояснения («Сейчас, в данный момент:») остаются
  const heading = full && full.length <= HEADING_MAX ? full : undefined;
  // Время последнего нажатия пальцем или мышью: по нему отличаем нажатие от выбора клавишей
  const question = useAnswerMotion(index, answer);
  const pointerAt = useRef(-Infinity);

  return (
    <QuestionPanel index={index} rolling>
      <div aria-live="polite" className="pass-q__body" key={index}>
        {heading && <p className="blank-heading">{heading}</p>}
        <div
          ref={question}
          className={`blank-question${missing ? ' blank-question--missing' : ''}`}
          onPointerDown={(e) => {
            ripple(e.target as HTMLElement, e.clientX, e.clientY);
            pointerAt.current = performance.now();
          }}
          onClick={(e) => {
            // Выбор стрелками или пробелом тоже даёт «клик» по радиокнопке, но листать после него нельзя:
            // человек ещё выбирает. Листают только нажатия пальцем или мышью, в том числе по уже выбранному ответу.
            const onAnswer = (e.target as HTMLElement).closest('.blank-answer, .blank-scale__item');
            if (onAnswer && performance.now() - pointerAt.current < 1500) onPick();
          }}
        >
          <BlankQuestionBody
            data={data}
            index={index}
            answer={answer}
            locked={false}
            numbered={false}
            waves
            onChoose={onChoose}
          />
        </div>
      </div>
    </QuestionPanel>
  );
}

interface JumpSheetProps {
  total: number;
  answers: Record<number, number>;
  /** Открытый сейчас вопрос (с 0) */
  current: number;
  /** Подпись строки с инструкцией */
  rulesLabel: string;
  highlightMissing?: boolean;
  onPick: (index: number) => void;
  onRules: () => void;
  onClose: () => void;
  onReset?: () => void;
}

/** Окно «Все вопросы»: строка «Инструкция» и сетка номеров; с ответом — синие, открытый обведён */
export function JumpSheet({ total, answers, current, highlightMissing, rulesLabel, onPick, onRules, onClose, onReset }: JumpSheetProps) {
  useSheet(onClose);
  const answered = Object.keys(answers).length;
  const glide = useRef<Animation>();
  const currentRef = useRef<HTMLButtonElement>(null);

  // Открытый вопрос виден сразу, даже если их несколько сотен
  useEffect(() => {
    currentRef.current?.scrollIntoView({ block: 'center' });
    return () => glide.current?.cancel();
  }, []);

  function pick(button: HTMLButtonElement, index: number) {
    const highlight = currentRef.current?.querySelector('.jump-focus');
    glide.current?.cancel();
    if (!highlight || index === current || reducedMotion()) return onPick(index);
    const from = highlight.getBoundingClientRect();
    const to = button.getBoundingClientRect();
    glide.current = highlight.animate([{ translate: '0 0' },
      { translate: (to.left - from.left) + 'px ' + (to.top - from.top) + 'px' }],
      { duration: 175, easing: 'ease-out', fill: 'forwards' });
    glide.current.onfinish = () => onPick(index);
  }
  let emptyIndex = 0;
  return (
    <SheetOverlay onClose={onClose}>
      <div className="sheet pass-jump-sheet" role="dialog" aria-modal="true" aria-label="Все вопросы">
        <div className="sheet__header">
          <h2 className="sheet__heading">Все вопросы</h2>
        </div>
        <div className="sheet__body">
          <ul className="ts-card">
            <li>
              <button type="button" className="ts-row ts-row--link pass-jump__rules" onClick={onRules}>
                <span className="ts-row__link">{rulesLabel}</span>
                <IconTestChevron className="ts-row__chevron" aria-hidden="true" />
              </button>
            </li>
          </ul>
          <section className="sheet__card pass-jump">
            <p className="test-pass__hint">
              Отвечено: {answered} из {total}. Галочкой отмечены вопросы с ответом, восклицательным знаком — пропущенные.
            </p>
            <ul className="pass-jump__grid">
              {Array.from({ length: total }, (_, i) => {
                const done = answers[i] !== undefined;
                const missing = !done && (Boolean(highlightMissing) || i < current);
                return (
                  <li key={i}>
                    <button
                      type="button"
                      ref={i === current ? currentRef : undefined}
                      className={`pass-jump__cell${done ? ' pass-jump__cell--done' : ''}${i === current ? ' pass-jump__cell--current' : ''}`}
                      aria-label={`Вопрос № ${i + 1}${done ? ', есть ответ' : missing ? ', пропущен' : ''}`}
                      aria-current={i === current ? 'true' : undefined}
                      data-missing={missing || undefined}
                      style={{ animationDelay: Math.min(done ? i : emptyIndex++, 10) * 40 + 'ms' }}
                      onClick={e => pick(e.currentTarget, i)}
                    >
                      {i === current && <span className="jump-focus" aria-hidden="true" />}
                      {i + 1}
                      <StepStatus done={done} missing={missing} />
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
        {onReset && (
          <div className="sheet__footer">
            <button type="button" className="sheet__button sheet__button--danger" onClick={onReset}>Сбросить ответы</button>
          </div>
        )}
      </div>
    </SheetOverlay>
  );
}
