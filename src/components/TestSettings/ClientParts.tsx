import { ProseText } from '../Prose/ProseText';
import { paragraphs } from '../../utils/paragraphs';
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

interface ClientFact {
  icon: 'history' | 'clipboard-list' | 'edit-answers' | 'privacy' | 'repeat' | 'calendar' | 'period';
  value?: string;
  text: string;
}

export function testFacts(total: number, duration: string | undefined): ClientFact[] {
  const facts: ClientFact[] = [];
  if (duration) facts.push({ icon: 'history', text: 'Время прохождения', value: duration });
  facts.push(
    { icon: 'clipboard-list', text: 'Количество вопросов', value: String(total) },
    { icon: 'edit-answers', text: 'Можно менять ответы' },
    { icon: 'privacy', text: 'Демо · Ответы останутся в браузере' },
  );
  return facts;
}

export function taskFacts(data: TaskSettingsData, deadline: string, permanent?: PermanentRule): ClientFact[] {
  const facts: ClientFact[] = [{ icon: 'history', text: 'Время выполнения', value: data.duration }];
  if (permanent) {
    facts.push({ icon: 'repeat', text: 'Постоянное задание', value: permanent.limit ? 'Записей — ' + permanent.limit : 'Без лимита' });
    if (permanent.days) facts.push({ icon: 'period', text: 'Период ведения', value: journalDays(permanent.days) });
  } else if (deadline !== TASK_DEADLINES[0]) {
    facts.push({ icon: 'calendar', text: 'Срок выполнения', value: deadline });
  }
  facts.push({ icon: 'privacy', text: 'Демо · Ответы останутся в браузере' });
  return facts;
}

/** Один первый экран для самостоятельного прохождения, предпросмотра и полученного материала. */
export function ClientIntro({ message, rules, rulesTitle, facts, task = false }: { message: string; rules: string[]; rulesTitle?: string; facts: ClientFact[]; task?: boolean }) {
  const parts = message.trim() ? paragraphs(message) : [];
  return (
    <>
      <FormPanel title="Сообщение для клиента" className="client-intro" diary>
        {() => (
          <div className={task ? 'blank-rules task-prose' : 'blank-rules'}>
            {!parts.length && <p>Нет сообщения</p>}
            {parts.map((p, index) => <p key={index}>{p ? <ProseText text={task ? taskProse(p) : typo(p)} /> : <br />}</p>)}
          </div>
        )}
      </FormPanel>
      {rules.length > 0 && <RegulationPanel rules={rules} task={task} title={rulesTitle} />}
      <SettingsPanel title="Параметры" className="client-intro">
        <ul className="ts-rows ts-info-rows task-facts">
          {facts.map(({ text, icon, value }) => (
            <li className="ts-row ts-row--info" key={text}>
              <span className="ts-row__icon" data-icon={icon} aria-hidden="true" />
              <span className="ts-row__label">{text}</span>
              {value && <span className="ts-row__value">{value}</span>}
            </li>
          ))}
        </ul>
      </SettingsPanel>
    </>
  );
}

/** Экран клиента после выполнения: блок с благодарностью; под ним то, что клиент увидит дальше */
export function ClientDone({
  title,
  art,
  handover = true,
  centered = false,
  children,
}: {
  title: string;
  art?: ReactNode;
  /** Строка «Специалист не получит ответы в демоверсии» под названием */
  handover?: boolean;
  /** По центру свободного места, как пустое состояние («Архивы», «Избранное»); без него блок стоит под шапкой */
  centered?: boolean;
  children?: ReactNode;
}) {
  return (
    <section className={`tp__done${centered ? ' blank-card tp__done--center' : ''}`}>
      {art}
      <h2 className="tp__done-title">{title}</h2>
      {handover && <p className="tp__done-text">Специалист не получит ответы в демоверсии</p>}
      {children}
    </section>
  );
}

/** Окончание задания: благодарность и что будет дальше; у постоянного — запись добавлена, вернуться можно, когда нужно */
export function TaskDone({ record, limit, text, art }: { art?: ReactNode; record?: number; limit?: number; text?: string }) {
  if (text?.trim()) {
    return (
      <ClientDone art={art} title={record ? 'Запись добавлена' : 'Задание выполнено'} handover={false}>
        <p className="tp__completion-text"><ProseText text={text} /></p>
      </ClientDone>
    );
  }
  if (record) {
    return (
      <ClientDone art={art} title="Спасибо, запись добавлена" centered>
        <p className="tp__done-text">{limit && record >= limit ? 'Все записи выполнены' : 'Новую запись можно добавить, когда это понадобится'}</p>
      </ClientDone>
    );
  }
  return (
    <ClientDone art={art} title="Спасибо, задание выполнено" centered>
      <p className="tp__done-text">Результат доступен в этой вкладке</p>
    </ClientDone>
  );
}
