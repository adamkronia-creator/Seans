import { useState, type CSSProperties } from 'react';
import { CHATS } from '../../data/chats';
import { sendMessage } from '../../data/chatStore';
import { logStep } from '../../data/clientStore';
import { conclusionFor } from '../../data/conclusions';
import type { LibraryItem } from '../../data/library';
import { SAVE_BLANK_LABEL } from '../../data/optionHelp';
import { blindTitle, completionOptions, needsCompletionText, type Completion } from '../../data/resultMode';
import { formText, permanentNote, TASK_DEADLINES, TASK_MESSAGE_LIMIT, taskSettings, type PermanentRule } from '../../data/taskSettings';
import { MESSAGE_LIMIT, testSettings } from '../../data/testSettings';
import { Frame } from '../Frame/Frame';
import { Switch } from '../Switch/Switch';
import { TaskScheduleFields, type TaskSchedule } from './TaskScheduleFields';
import { FormMenu } from './FormMenu';
import { FormChoice, ResultChoice, TaskResultChoice } from './ResultChoice';
import { CollapseCard } from './TestBlank';
import { MessageField, Row } from './TestSettings';
import { SELF_ID } from './TestActions';
import './SendBatch.css';

/** Настройки одного теста перед отправкой: те же, что на экране «Настройка теста» */
interface TestOpts extends Completion {
  blind: boolean;
  shuffle: boolean;
  saveBlank: boolean;
  form: string;
  messageOn: boolean;
  message: string;
}

/** Настройки одного задания перед отправкой: те же, что на экране «Настройка задания» */
interface TaskOpts extends TaskSchedule {
  completionText?: string;
  singlePage: boolean;
  examples: boolean;
  form: string;
  comment: boolean;
  state: boolean;
  messageOn: boolean;
  message: string;
}

type Opts = TestOpts | TaskOpts;

const initialTest = (item: LibraryItem): TestOpts => {
  const data = testSettings(item as never);
  return { blind: true, shuffle: false, saveBlank: true, result: 'thanks', form: data.forms?.[0] ?? '', messageOn: true, message: data.message };
};

const initialTask = (item: LibraryItem): TaskOpts => {
  const data = taskSettings(item);
  return { form: data?.defaultForm ?? data?.forms?.[0] ?? '', comment: true, state: true, singlePage: false, examples: true, permanent: Boolean(data?.formCount), limit: 0, days: data?.formCount ? 7 : 0, messageOn: true, message: data?.message ?? '' };
};

interface Props {
  kind: 'test' | 'task';
  items: LibraryItem[];
  /** Кому: id чатов, «Себе» — SELF_ID */
  recipients: string[];
  /** Шаг назад: к выбору получателей */
  onBack: () => void;
  /** Отправлено: сколько материалов ушло и сколько их не удалось отправить (у части заданий настроек пока нет) */
  onSent: (sent: number, skipped: number) => void;
}

/** Окно «Настройки перед отправкой»: настройки всех выбранных тестов или заданий друг под другом; их можно поменять до отправки */
export function SendBatchSheet({ kind, items, recipients, onBack, onSent }: Props) {
  // Задания без настроек отправить нельзя (клиенту нечего показать): они в окне не показаны
  const sendable = items.filter((item) => kind === 'test' || taskSettings(item));
  const [opts, setOpts] = useState<Record<string, Opts>>(() => Object.fromEntries(sendable.map((item) => [item.id, kind === 'test' ? initialTest(item) : initialTask(item)])));
  const change = <T extends Opts>(id: string, patch: Partial<T>) => setOpts((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } as Opts }));

  const send = () => {
    sendable.forEach((item) => {
      const o = opts[item.id];
      recipients.forEach((to) => {
        if (kind === 'test') {
          const t = o as TestOpts;
          const data = testSettings(item as never);
          sendMessage(to, t.messageOn ? t.message : '', undefined, {
            test: item.id,
            testKind: 'sent',
            ...(to === SELF_ID ? { toSelf: true } : {}),
            testOptions: { blind: t.blind, ...(t.blind ? { blindTitle: blindTitle() } : {}), ...completionOptions(t), saveBlank: t.saveBlank, shuffle: t.shuffle, ...(data.forms ? { form: t.form } : {}) },
          });
          if (to === 'maxim') logStep('test', item.id, 'sent');
        } else {
          const t = o as TaskOpts;
          const data = taskSettings(item);
          if (!data) return;
          const rule: PermanentRule | undefined = t.permanent ? { ...(t.limit ? { limit: t.limit } : {}), ...(t.days ? { days: t.days } : {}) } : undefined;
          const note = t.messageOn ? t.message.trim() : '';
          const outgoing = [note, rule ? permanentNote(rule) : ''].filter(Boolean).join('\n\n');
          const messageId = sendMessage(to, outgoing, undefined, {
            task: item.id,
            ...(to === SELF_ID ? { toSelf: true } : {}),
            taskOptions: {
              ...(data.forms ? { form: data.formCount && rule ? '1' : t.form, ...(data.formLabel ? { formLabel: data.formLabel } : {}) } : {}),
              completionText: t.completionText?.trim(),
              singlePage: t.singlePage,
              examples: t.examples,
              comment: t.comment,
              state: t.state,
              deadline: TASK_DEADLINES[0],
              remind: false,
              note,
              ...(rule ? { permanent: rule } : {}),
            },
          });
          if (messageId && to === 'maxim') logStep('task', item.id, 'sent', rule ? { permanent: rule, assignment: messageId } : undefined);
        }
      });
    });
    onSent(sendable.length, items.length - sendable.length);
  };

  const names = recipients.map((id) => (id === SELF_ID ? 'вы' : CHATS.find((c) => c.id === id)?.name)).filter(Boolean);
  const subtitle = `${sendable.length} ${kind === 'test' ? 'тест' : 'задан'}${kind === 'test' ? (sendable.length === 1 ? '' : sendable.length < 5 ? 'а' : 'ов') : sendable.length === 1 ? 'ие' : sendable.length < 5 ? 'ия' : 'ий'} · ${names.length === 1 ? names[0] : `получателей: ${names.length}`}`;

  return (
    <Frame
      title="Настройки перед отправкой"
      subtitle={subtitle}
      onClose={onBack}
      footer={
        <>
          <button type="button" className="sheet__button" onClick={onBack}>
            Назад
          </button>
          <button type="button" className="sheet__button sheet__button--primary" disabled={!sendable.length || Object.values(opts).some(o => 'result' in o ? needsCompletionText(o) : o.completionText?.trim() === '')} onClick={send}>
            Отправить
          </button>
        </>
      }
    >
      {sendable.map((item, index) => (
        <section key={item.id} className="sb-item" aria-label={item.title}>
          <header className="sb-item__head">
            <span className="sb-item__icon" style={{ '--tint': item.tint } as CSSProperties}>
              <img src={item.icon} alt="" />
            </span>
            <div className="sb-item__text">
              {sendable.length > 1 && (
                <span className="sb-item__count">
                  {kind === 'test' ? 'Тест' : 'Задание'} {index + 1} из {sendable.length}
                </span>
              )}
              <h3 className="sb-item__title">{item.title}</h3>
            </div>
          </header>
          {kind === 'test' ? <TestFields item={item} o={opts[item.id] as TestOpts} onChange={(p) => change<TestOpts>(item.id, p)} /> : <TaskFields item={item} o={opts[item.id] as TaskOpts} onChange={(p) => change<TaskOpts>(item.id, p)} />}
        </section>
      ))}
    </Frame>
  );
}

/** Сообщение клиенту: переключатель и поле, как в настройках */
function MessageCard({ id, o, limit, onChange }: { id: string; o: { messageOn: boolean; message: string }; limit: number; onChange: (p: { messageOn?: boolean; message?: string }) => void }) {
  return (
    <section className="ts-card ts-message-card">
      <ul className="ts-rows">
        <Row label="Сообщение для клиента">
          <Switch checked={o.messageOn} onChange={(v) => onChange({ messageOn: v })} label={`Сообщение для клиента: ${id}`} />
        </Row>
      </ul>
      <div className={`blank-card__collapse${o.messageOn ? ' blank-card__collapse--open' : ''}`} aria-hidden={!o.messageOn}>
        <div className="blank-card__inner">
          <div className="blank-card__body ts-message">
            <MessageField id={`sb-message-${id}`} value={o.message} limit={limit} onChange={(v) => onChange({ message: v })} />
            <div className="ts-message__foot">
              <span className="ts-message__count">
                {o.message.length} / {limit}
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function TestFields({ item, o, onChange }: { item: LibraryItem; o: TestOpts; onChange: (p: Partial<TestOpts>) => void }) {
  const data = testSettings(item as never);
  return (
    <>
      <FormChoice forms={data.forms} value={o.form} onChange={(form) => onChange({ form })} />
      <CollapseCard title="Особенности тестирования">
        <ul className="ts-rows">
          <Row label="Слепое тестирование" help="blind">
            <Switch checked={o.blind} onChange={(blind) => onChange({ blind })} label={`Слепое тестирование: ${item.title}`} />
          </Row>
          <Row label="Перемешать вопросы">
            <Switch checked={o.shuffle} onChange={(shuffle) => onChange({ shuffle })} label={`Перемешать вопросы: ${item.title}`} />
          </Row>
          <Row label={SAVE_BLANK_LABEL} help="blank">
            <Switch checked={o.saveBlank} onChange={(saveBlank) => onChange({ saveBlank })} label={`${SAVE_BLANK_LABEL}: ${item.title}`} />
          </Row>
        </ul>
      </CollapseCard>
      <ResultChoice value={o.result} text={o.completionText ?? ''} canScore={Boolean(conclusionFor(item.id))}
        onChange={(result) => onChange({ result })} onText={(completionText) => onChange({ completionText })} />
      <MessageCard id={item.id} o={o} limit={MESSAGE_LIMIT} onChange={onChange} />
    </>
  );
}

function TaskFields({ item, o, onChange }: { item: LibraryItem; o: TaskOpts; onChange: (p: Partial<TaskOpts>) => void }) {
  const data = taskSettings(item);
  if (!data) return null;
  const formLabel = data.formLabel ?? 'Форма бланка';
  return (
    <>
      <CollapseCard title="Отправка">
        <ul className="ts-rows">
          <TaskScheduleFields schedule={o} diary={Boolean(data.formCount)} onChange={onChange} />
        </ul>
      </CollapseCard>
      <CollapseCard title="Прохождение">
        <ul className="ts-rows">
          {data.forms && !data.formCount && (
            <Row label={formLabel} info value={data.forms.length === 1 ? formText(data, data.forms[0]) : undefined}>
              {data.forms.length > 1 && <FormMenu forms={data.forms} value={o.form} title={formLabel} hint={data.formHint} format={(form) => formText(data, form)} onChange={(form) => onChange({ form })} />}
            </Row>
          )}
          <Row label="Показывать страницей">
            <Switch checked={o.singlePage} onChange={(singlePage) => onChange({ singlePage })} label={`Показывать страницей: ${item.title}`} />
          </Row>
          <Row label="Добавить примеры">
            <Switch checked={o.examples} onChange={(examples) => onChange({ examples })} label="Добавить примеры" />
          </Row>
        </ul>
      </CollapseCard>
      <CollapseCard title="Дополнительно">
        <ul className="ts-rows">
          <Row label="Комментарий клиента" help="comment">
            <Switch checked={o.comment} onChange={(comment) => onChange({ comment })} label={`Комментарий клиента: ${item.title}`} />
          </Row>
          <Row label="Оценить состояние" help="state">
            <Switch checked={o.state} onChange={(state) => onChange({ state })} label={`Оценить состояние: ${item.title}`} />
          </Row>
        </ul>
      </CollapseCard>
      <TaskResultChoice text={o.completionText} onChange={(completionText) => onChange({ completionText })} />
      <MessageCard id={item.id} o={o} limit={TASK_MESSAGE_LIMIT} onChange={onChange} />
    </>
  );
}

