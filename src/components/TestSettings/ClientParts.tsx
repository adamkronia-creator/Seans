import { ProseText } from '../Prose/ProseText';
import { paragraphs } from '../../utils/paragraphs';
import type { LibraryItem } from '../../data/library';
import { CompletionCover } from './CompletionCover';
import type { ReactNode } from 'react';
import { journalDays, TASK_DEADLINES, type PermanentRule, type TaskSettingsData } from '../../data/taskValues';
import { taskProse, typo } from '../../utils/typography';
import { SettingsPanel } from './SettingsPanels';
import { FormPanel } from './FormPanel';
import { RegulationPanel } from './TestBlank';
import './ClientParts.css';

/**
 * То, чем экран клиента (тест или задание, присланное специалистом) отличается от прохождения самому.
 * Всё остальное — шапка, карточки бланка, счётчик и кнопки — те же, что при самостоятельном прохождении:
 * клиент видит ровно тот же интерфейс, а от специалиста у него только сообщение, сведения перед началом и «Спасибо» в конце.
 */

const Icon = ({ children }: { children: ReactNode }) => (
  <svg
    className="tp__fact-icon"
    viewBox="0 0 24 24"
    width="20"
    height="20"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {children}
  </svg>
);

const IconClock = () => (
  <Icon>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </Icon>
);
const IconUndo = () => (
  <Icon>
    <path d="M4 12a8 8 0 1 1 2.6 5.9" />
    <path d="M4 5v5h5" />
  </Icon>
);
const IconLock = () => (
  <Icon>
    <rect x="5" y="11" width="14" height="9" rx="2" />
    <path d="M8 11V8a4 4 0 0 1 8 0v3" />
  </Icon>
);
const IconRepeat = () => (
  <Icon>
    <path d="M17 2l3 3-3 3" />
    <path d="M4 11V9a4 4 0 0 1 4-4h12" />
    <path d="M7 22l-3-3 3-3" />
    <path d="M20 13v2a4 4 0 0 1-4 4H4" />
  </Icon>
);
const IconCalendar = () => (
  <Icon>
    <rect x="4" y="5.5" width="16" height="14.5" rx="2.5" />
    <path d="M8 3.5v4M16 3.5v4M4 10h16" />
  </Icon>
);

interface ClientFact {
  icon: ReactNode;
  value?: string;
  text: string;
}

/** «1 вопрос», «2 вопроса», «5 вопросов» */
function questionsWord(n: number) {
  const last = n % 10;
  if (n % 100 >= 11 && n % 100 <= 14) return 'вопросов';
  if (last === 1) return 'вопрос';
  return last >= 2 && last <= 4 ? 'вопроса' : 'вопросов';
}

/** Что клиент должен знать о тесте до начала: объём и время, что можно менять, кто видит ответы */
export function testFacts(total: number, duration: string | undefined): ClientFact[] {
  return [
    { icon: <IconClock />, text: `${total} ${questionsWord(total)}${duration ? ` · ${duration.replace(/\.$/, '')}` : ''}` },
    { icon: <IconUndo />, text: 'Можно менять ответы' },
    { icon: <IconLock />, text: 'Ответы видит только специалист' },
  ];
}

/** То же для задания: время, срок (у постоянного — что оно постоянное), кто видит ответы */
export function taskFacts(data: TaskSettingsData, deadline: string, permanent?: PermanentRule): ClientFact[] {
  return [
    { icon: <IconClock />, text: 'Время выполнения', value: data.duration },
    ...(permanent
      ? [{ icon: <IconRepeat />, text: 'Постоянное задание', value: permanent.limit ? 'Записей — ' + permanent.limit : 'Без лимита' }]
      : deadline !== TASK_DEADLINES[0]
        ? [{ icon: <IconCalendar />, text: 'Срок выполнения', value: deadline }]
        : []),
    ...(permanent?.days ? [{ icon: <IconCalendar />, text: 'Период ведения', value: journalDays(permanent.days) }] : []),
    { icon: <IconLock />, text: 'Ответы видит только специалист' },
  ];
}

/** Первый экран клиента: сообщение специалиста, инструкция и сведения перед началом, каждое своим блоком */
export function ClientIntro({ message, rules, rulesTitle, facts, task = false }: { message: string; rules: string[]; rulesTitle?: string; facts: ClientFact[]; task?: boolean }) {
  const parts = message.trim() ? paragraphs(message) : [];
  return (
    <>
      {(task || parts.length > 0) && (
        <FormPanel title={task ? 'Сообщение для клиента' : 'Сообщение специалиста'} diary>
          {() => (
            <div className={task ? 'blank-rules task-prose' : 'blank-rules'}>
              {!parts.length && <p>Нет сообщения</p>}
              {parts.map((p, index) => <p key={index}>{p ? <ProseText text={task ? taskProse(p) : typo(p)} /> : <br />}</p>)}
            </div>
          )}
        </FormPanel>
      )}
      {(!task || rules.length > 0) && (
        <RegulationPanel rules={rules} task={task} title={rulesTitle} />
      )}
      {task ? (
        <SettingsPanel title="Параметры">
          <ul className="ts-rows ts-info-rows task-facts">
            {facts.map(({ text, icon, value }) => (
              <li className="ts-row ts-row--info" key={text}>
                <span className="ts-row__icon" aria-hidden="true">{icon}</span>
                <span className="ts-row__label">{text}</span>
                {value && <span className="ts-row__value">{value}</span>}
              </li>
            ))}
          </ul>
        </SettingsPanel>
      ) : (
        <FormPanel title="Параметры" diary>
          {() => (
            <ul className="tp__facts">
              {facts.map((fact) => (
                <li key={fact.text}>
                  {fact.icon}
                  <span>{fact.text}</span>
                </li>
              ))}
            </ul>
          )}
        </FormPanel>
      )}
    </>
  );
}

/** Экран клиента после выполнения: блок с благодарностью; под ним то, что клиент увидит дальше */
export function ClientDone({
  title,
  material,
  art,
  handover = true,
  centered = false,
  children,
}: {
  title: string;
  material?: LibraryItem;
  art?: ReactNode;
  /** Строка «Ответы переданы вашему специалисту» под названием */
  handover?: boolean;
  /** По центру свободного места, как пустое состояние («Архивы», «Избранное»); без него блок стоит под шапкой */
  centered?: boolean;
  children?: ReactNode;
}) {
  return (
    <>
      {material && <CompletionCover item={material} />}
      <section className={`tp__done${centered ? ' blank-card tp__done--center' : ''}`}>
        {art}
        <h2 className="tp__done-title">{title}</h2>
        {handover && <p className="tp__done-text">Ответы переданы вашему специалисту</p>}
        {children}
      </section>
    </>
  );
}

/** Окончание задания: благодарность и что будет дальше; у постоянного — запись добавлена, вернуться можно, когда нужно */
export function TaskDone({ record, limit, text, art, material }: { material?: LibraryItem; art?: ReactNode; record?: number; limit?: number; text?: string }) {
  if (text?.trim()) {
    return (
      <ClientDone material={material} art={art} title={record ? 'Запись добавлена' : 'Задание выполнено'} handover={false}>
        <p className="tp__completion-text"><ProseText text={text} /></p>
      </ClientDone>
    );
  }
  if (record) {
    return (
      <ClientDone material={material} art={art} title="Спасибо, запись добавлена" centered>
        <p className="tp__done-text">{limit && record >= limit ? 'Все записи выполнены' : 'Новую запись можно добавить, когда это понадобится'}</p>
      </ClientDone>
    );
  }
  return (
    <ClientDone material={material} art={art} title="Спасибо, задание выполнено" centered>
      <p className="tp__done-text">Вы обсудите их на ближайшей встрече</p>
    </ClientDone>
  );
}
