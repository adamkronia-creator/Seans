import { createContext, useContext, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import type { LibraryTask, LibraryTest } from '../../data/library';
import { exampleValues, type TaskSettingsData } from '../../data/taskValues';
import type { ConclusionData } from '../../data/conclusions';
import type { TestBlankData } from '../../data/testBlank';
import { HELP_SHOT, type HelpScene, type HelpSlide } from '../../data/optionHelp';
import { TestHeader } from '../TestSettings/TestHeader';
import { TestPreview } from '../TestSettings/TestPreview';
import { TestConclusion } from '../TestSettings/TestConclusion';
import { SettingsPanel } from '../TestSettings/SettingsPanels';
import { TestBlank } from '../TestSettings/TestBlank';
import { FormOptions, formatTestForm } from '../TestSettings/FormMenu';
import { TaskForm } from '../TestSettings/TaskForm';
import { Avatar } from '../Avatar/Avatar';
import { IconBackMk, IconMenuMk } from '../ChatItem/ChatIcons';
import { MessageBubble } from '../MessageBubble/MessageBubble';
import { MessageInput } from '../MessageInput/MessageInput';
import { CHATS } from '../../data/chats';
import type { Message } from '../../data/messages';
import { roleOf } from '../../data/roles';
import IconForm from '../../assets/icons/solar/document-text.svg?react';
import './HelpScenes.css';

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
    if (s.scene === 'form') return Boolean(ctx.testForms?.length);
    if (s.scene === 'blank-off' || s.scene === 'blank-on') return Boolean(ctx.conclusion);
    if (s.scene === 'blank-view') return Boolean(ctx.blank);
    // Итог для клиента есть только у тестов с заключением, остальные макеты теста — только с бланком
    if (s.scene === 'result-full' || s.scene === 'result-score') return Boolean(ctx.blank && ctx.conclusion);
    if (s.scene === 'blind-on' || s.scene === 'shuffle') return Boolean(ctx.blank);
    return true;
  }).map((slide) => {
    if (slide.scene !== 'form') return slide;
    if (ctx.testForms?.length === 1) return { ...slide, text: 'У этого теста единая форма бланка. Для всех участников используется один вариант подсчёта баллов.' };
    return ctx.formDetails ? { ...slide, text: `${slide.text}\n${ctx.formDetails}.` } : slide;
  });
}

/** Что рамкой отмечено в макете и что прокрутить в середину кадра */
const MARKS: Partial<Record<HelpScene, string>> = {
  'blind-off': '.task-pass-header__heading',
  'blind-on': '.task-pass-header__heading',
  'blind-chat': '.tcard',
  'blank-on': '.ts-materials .ts-row--link',
  'result-thanks': '.tp__done',
  'result-score': '.tp__sample',
  'result-custom': '.tp__completion-text',
  form: '.ts-row',
  'comment-on': '.blank-card',
  'comment-result': '.blank-card',
  'state-on': '.blank-card',
  'state-result': '.blank-card',
};

/** Макеты подсказок к заданию: экран клиента (шапка «Задание от вашего специалиста») или результат у специалиста */
const TASK_SCENES: HelpScene[] = ['task-off', 'comment-on', 'comment-result', 'state-on', 'state-result'];

function TaskBody({ scene, ctx }: { scene: HelpScene; ctx: HelpTest }) {
  const data = ctx.task!.data;
  const task = ctx.test as LibraryTask;
  const values = exampleValues(data, ctx.form);
  const empty = { ...values, comment: '', state: undefined };
  const result = scene === 'comment-result' || scene === 'state-result';
  const sections = data.blank.sections(ctx.form);
  const only = scene.startsWith('comment') ? 'comment' : scene.startsWith('state') ? 'state' : sections[sections.length - 1]?.id;
  return (
    <section className="test-settings hs__screen">
      <TestHeader test={task} kind="task" client={result ? undefined : {}} status={result ? 'Результат клиента' : 'Задание от вашего специалиста'} />
      <div className="test-settings__scroll hs__scroll">
        <TaskForm
          data={data}
          form={ctx.form}
          options={{ comment: scene.startsWith('comment'), state: scene.startsWith('state') }}
          only={only}
          values={result ? values : empty}
          onChange={result ? undefined : () => {}}
        />
      </div>
    </section>
  );
}

/** Первый вопрос бланка с отмеченными ответами: чередуем первый и второй варианты */
const sampleAnswers = (blank: TestBlankData) => Object.fromEntries(blank.questions.map((_, i) => [i, i % 2]));

const NOOP = () => undefined;

/** Окно чата специалиста с клиентом, как в приложении: шапка, лента с отправленным тестом и поле ввода */
function ChatScene({ test }: { test: LibraryTest }) {
  const chat = CHATS.find((c) => c.id === 'maxim') ?? CHATS[0];
  const messages: Message[] = [
    {
      id: 'hs3',
      from: 'me',
      text: 'Пройдите, пожалуйста, до сеанса.',
      time: '09:31',
      status: 'read',
      test: test.id,
      testKind: 'sent',
      testOptions: { blind: true, result: 'thanks', saveBlank: true },
    },
  ];
  return (
    <section className="chat hs__screen">
      <header className="chat__header">
        <div className="chat__top">
          <span className="chat__action">
            <IconBackMk />
          </span>
          <span className="chat__peer">
            <Avatar src={chat.avatar} alt="" presence={chat.online ? 'online' : undefined} />
            <span className="chat__who">
              <span className="chat__name">{chat.name}</span>
              <span className="chat__status">{roleOf(chat)}</span>
            </span>
          </span>
          <span className="chat__action">
            <IconMenuMk />
          </span>
        </div>
      </header>
      <div className="chat__feed">
        <div className="chat__messages">
          <ul className="chat__group">
            <li className="chat__day">
              <span>Сегодня</span>
            </li>
            {messages.map((m, i) => (
              <MessageBubble
                key={m.id}
                message={m}
                peerName={chat.name.split(' ')[0]}
                showMeta={messages[i + 1]?.from !== m.from}
                joinPrev={messages[i - 1]?.from === m.from}
                test={m.test ? test : undefined}
                onReply={NOOP}
                onMenu={NOOP}
                onQuoteClick={NOOP}
                onOpenTest={NOOP}
                onOpenTask={NOOP}
                onTestSettings={NOOP}
                onOpenLink={NOOP}
              />
            ))}
          </ul>
        </div>
      </div>
      <MessageInput onSend={NOOP} />
    </section>
  );
}

function Body({ scene, ctx }: { scene: HelpScene; ctx: HelpTest }) {
  if (TASK_SCENES.includes(scene) && ctx.task) return <TaskBody scene={scene} ctx={ctx} />;
  const { blank, conclusion, form, duration } = ctx;
  const test = ctx.test as LibraryTest;
  if (scene === 'form' && ctx.testForms) {
    return (
      <section className="test-settings test-settings--compact hs__screen">
        <TestHeader test={test} status="Настройка тестирования" />
        <div className="test-settings__scroll ts-settings-page--setup hs__scroll">
          <SettingsPanel title="Прохождение">
            <ul className="ts-rows">
              <li className="ts-row">
                <IconForm className="ts-row__icon" />
                <span className="ts-row__label">Форма бланка</span>
                {ctx.testForms.length === 1 ? <span className="ts-row__value">{form}</span> : (
                  <div className="ts-form-options">
                    <FormOptions forms={ctx.testForms} value={form} title="Форма бланка" format={formatTestForm} onChange={NOOP} disabled />
                  </div>
                )}
              </li>
            </ul>
          </SettingsPanel>
        </div>
      </section>
    );
  }
  if (scene === 'shuffle') {
    // Вопросы не по порядку: с конца и через один, чтобы на экране был заметно «чужой» вопрос
    const order = blank ? [...blank.questions.keys()].reverse() : [];
    const mixed = blank ? { ...blank, questions: order.map((i) => blank.questions[i]) } : null;
    return mixed ? (
      <section className="test-settings test-settings--compact hs__screen">
        <TestPreview test={test} blank={mixed} blind={false} result="thanks" duration={duration} initialStage="progress" bare />
      </section>
    ) : null;
  }
  if (scene === 'blind-off' || scene === 'blind-on') {
    return blank ? (
      <section className="test-settings test-settings--compact hs__screen">
        <TestPreview test={test} blank={blank} blind={scene === 'blind-on'} result="thanks" duration={duration} bare />
      </section>
    ) : null;
  }
  if (scene === 'result-thanks' || scene === 'result-score' || scene === 'result-full' || scene === 'result-custom') {
    const result = { 'result-thanks': 'thanks', 'result-score': 'score', 'result-full': 'full', 'result-custom': 'custom' } as const;
    return blank ? (
      <section className="test-settings test-settings--compact hs__screen">
        <TestPreview test={test} blank={blank} blind={false} result={result[scene]} completionText="Спасибо за ответы! Обсудим результаты на следующей встрече." duration={duration} initialStage="end" bare />
      </section>
    ) : null;
  }
  if (scene === 'blind-chat') return <ChatScene test={test} />;
  // Остальные макеты — экраны специалиста под шапкой теста
  return (
    <section className="test-settings test-settings--compact hs__screen">
      <TestHeader test={test} status={scene === 'blank-view' ? 'Бланк тестирования' : 'Пример заключения'} />
      <div className="test-settings__scroll hs__scroll">
        {scene === 'blank-view' && blank && <TestBlank data={blank} fill={{ answers: sampleAnswers(blank) }} />}
        {(scene === 'blank-on' || scene === 'blank-off') && conclusion && (
          <TestConclusion data={conclusion} form={form} onOpenBlank={scene === 'blank-on' ? () => {} : undefined} />
        )}
      </div>
    </section>
  );
}

/** Макет 393×480: настоящие экраны выбранного теста, уменьшенные до ширины слайда; рамка отмечает то, что меняет настройка */
export function HelpSceneView({ slide, ctx }: { slide: HelpSlide; ctx: HelpTest }) {
  const host = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [k, setK] = useState(0);
  const [mark, setMark] = useState<{ left: number; top: number; width: number; height: number } | null>(null);

  useLayoutEffect(() => {
    const el = host.current;
    if (!el) return;
    const update = () => setK(el.clientWidth / HELP_SHOT.width);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useLayoutEffect(() => {
    const root = stage.current;
    if (!root || !k) return;
    const run = () => {
      const scroller = root.querySelector<HTMLElement>('.hs__scroll');
      const selector = MARKS[slide.scene];
      const target = selector ? root.querySelector<HTMLElement>(selector) : null;
      const st = root.getBoundingClientRect();
      if (scroller) {
        const sr = scroller.getBoundingClientRect();
        const anchor = target ?? root.querySelector<HTMLElement>('#blank-qa') ?? scroller.firstElementChild;
        if (anchor) {
          const ar = anchor.getBoundingClientRect();
          const want = target ? sr.height * 0.4 : 12 * k;
          scroller.scrollTop += (ar.top - sr.top - want) / k;
        }
      }
      if (target) {
        const tr = target.getBoundingClientRect();
        const pad = 4;
        setMark({
          left: (tr.left - st.left) / k - pad,
          top: (tr.top - st.top) / k - pad,
          width: tr.width / k + pad * 2,
          height: tr.height / k + pad * 2,
        });
      }
    };
    run();
    // Содержимое (шрифты, значки) встаёт на место не сразу: ещё раз после отрисовки
    const id = requestAnimationFrame(() => requestAnimationFrame(run));
    return () => cancelAnimationFrame(id);
  }, [k, slide.scene, ctx]);

  return (
    <div className="hs" ref={host} role="img" aria-label={slide.alt}>
      <div className="hs__stage" ref={stage} aria-hidden="true" {...{ inert: '' }} style={{ '--k': k } as CSSProperties}>
        <Body scene={slide.scene} ctx={ctx} />
        {mark && <span className="oh__mark" style={mark} />}
        {/* Нажатие пальцем по отмеченному месту: кружок «вдавливается» и расходится кольцом, пока слайд открыт */}
        {mark && <span className="oh__tap" style={{ left: mark.left + mark.width * 0.86, top: mark.top + mark.height / 2 }} />}
      </div>
    </div>
  );
}
