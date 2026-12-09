import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { IconTestMic } from '../icons';
import { Switch } from '../Switch/Switch';
import { Collapse } from '../Collapse/Collapse';
import { ScrollHost } from '../ScrollHost/ScrollHost';
import { Toast } from '../Toast/Toast';
import { SELF_ID } from './TestActions';
import { PreviewSheet, SendSheet } from './SendSheet';
import { copyText } from '../../utils/clipboard';
import { CollapseCard } from './TestBlank';
import { FormPanel } from './FormPanel';
import { formatTestForm } from './FormMenu';
import { MessageField, Row, SettingChoice } from './TestSettings';
import { SettingsTabs } from './SettingsTabs';
import { SettingsMaterials } from './SettingsMaterials';
import { HelpContext } from '../OptionHelp/HelpScenes';
import { TestHeader } from './TestHeader';
import { TaskPassHeader } from './PassParts';
import { FavoriteButton } from '../LibraryCard/FavoriteButton';
import { TaskForm } from './TaskForm';
import { TaskDownloadSheet } from './TaskDownloadSheet';
import { DiaryAnswer } from './DiaryAnswer';
import { Paragraphs } from './TaskParts';
import { TaskPass } from './TaskPass';
import { TaskScheduleFields } from './TaskScheduleFields';
import { TaskPreview } from './TaskPreview';
import { TaskResult } from './TaskResult';
import { sendMessage } from '../../data/chatStore';
import { logStep } from '../../data/clientStore';
import { toggleTaskFavorite, useTaskFavorites, type LibraryTask } from '../../data/library';
import type { Message } from '../../data/messages';
import {
  emptyValues,
  exampleValues,
  formText,
  JOURNAL_FORM,
  permanentNote,
  TASK_DEADLINES,
  TASK_MESSAGE_LIMIT,
  taskSettings,
  type PermanentRule,
  type TaskFormOptions,
  type TaskValues,
} from '../../data/taskSettings';
import { useBackHandler } from '../../utils/backHandler';
import { useSwipeBack } from '../../utils/swipeBack';
import { transition } from '../../utils/transition';
import { navigate } from '../../router';
import './TestSettings.css';
import './TestSettings.pm.css';
import IconRowTime from '../../assets/icons/solar/clock-circle.svg?react';
import IconRowAge from '../../assets/icons/solar/user.svg?react';
import IconRowForm from '../../assets/icons/solar/document-text.svg?react';
import IconRowVolume from '../../assets/icons/solar/checklist-minimalistic.svg?react';
import IconRowComment from '../../assets/icons/solar/chat-round.svg?react';
import IconRowState from '../../assets/icons/solar/smile-circle.svg?react';
import IconRowMessage from '../../assets/icons/solar/chat-round-dots.svg?react';
import './TaskSettings.css';

/** Что показано под шапкой: настройки, бланк, пример выполнения или выполнение самому */
type View = 'settings' | 'blank' | 'example' | 'pass';

const STATUS: Record<View, string> = {
  settings: 'Настройка задания',
  blank: 'Бланк задания',
  example: 'Пример выполнения',
  pass: 'Выполнение задания',
};

function TaskSettingsPanel({ title, diary, children }: { title: string; diary: boolean; children: ReactNode }) {
  return diary
    ? <FormPanel title={title} className="task-settings__panel" diary>{() => children}</FormPanel>
    : <CollapseCard title={title}>{children}</CollapseCard>;
}

/** Бланк задания, как его увидит клиент: можно печатать, но написанное нигде не сохраняется */
function BlankView({ task, form, options }: { task: LibraryTask; form: string; options: TaskFormOptions }) {
  const data = taskSettings(task);
  const [values, setValues] = useState<TaskValues>(emptyValues);
  if (!data) return null;
  return <TaskForm data={data} form={form} options={options} values={values} onChange={setValues} rules />;
}

/** Пример выполнения: заполненный бланк и что можно отметить при разборе */
function ExampleView({ task, form, options }: { task: LibraryTask; form: string; options: TaskFormOptions }) {
  const data = taskSettings(task);
  if (!data) return null;
  return (
    <TaskForm
      data={data}
      form={form}
      options={options}
      values={exampleValues(data, form)}
      after={
        <CollapseCard title="Что можно отметить">
          <div className="task-pad">
            <ul className="ts-scale__list task-notes">
              {data.example.notes.map((note) => (
                <li key={note}>
                  <span className="ts-dot ts-dot--text" />
                  {note}
                </li>
              ))}
            </ul>
            <p className="task-hint">Пример учебный: выводы по реальному заданию делайте вместе с клиентом</p>
          </div>
        </CollapseCard>
      }
    />
  );
}

function TaskFavorite({ task }: { task: LibraryTask }) {
  const favorite = useTaskFavorites().has(task.id);
  return <FavoriteButton title={task.title} favorite={favorite} onToggle={() => toggleTaskFavorite(task.id)} />;
}

interface TaskSettingsProps {
  task: LibraryTask;
  /** Чат клиента, из которого открыто задание; без него задание открыто из раздела «Задания» */
  chatId?: string;
  /** Отправленная клиенту карточка задания: экран открывается только для просмотра, с теми настройками, с какими задание ушло */
  sent?: Message;
  incoming?: Message;
  onBack: () => void;
}

/**
 * Экран «Настройка задания»: шапка с названием и сердечком, описание, бланк, пример выполнения и предпросмотр,
 * информация, интерпретация (в начале подходы), особенности (комментарий, состояние), правила назначения
 * (постоянное задание с числом записей, а у обычного срок и напоминание), сообщение клиенту
 * и кнопка «Пройти или отправить» над нижней панелью.
 */
export function TaskSettings({ task, chatId, sent, incoming, onBack }: TaskSettingsProps) {
  const data = taskSettings(task);
  const so = (incoming ?? sent)?.taskOptions;
  const locked = Boolean(sent);
  const [form, setForm] = useState(so?.form || data?.defaultForm || data?.forms?.[0] || '');
  const [comment, setComment] = useState(so?.comment ?? true);
  const [state, setState] = useState(so?.state ?? true);
  const [examples, setExamples] = useState(so?.examples ?? true);
  // У разового задания сохраняем исходный срок, если он пришёл с сообщением.
  const deadline = so?.deadline ?? TASK_DEADLINES[0];
  // Правила назначения: постоянное задание и сколько записей всего (0 — без ограничения)
  const [schedule, setSchedule] = useState({
    permanent: so ? Boolean(so.permanent) : Boolean(data?.formCount),
    limit: so?.permanent?.limit ?? 0,
    days: so ? so.permanent?.days ?? 0 : data?.formCount ? 7 : 0,
  });
  const [messageOn, setMessageOn] = useState(so ? so.note !== '' : true);
  const [message, setMessage] = useState(so ? so.note : (data?.message ?? ''));
  const [sheet, setSheet] = useState<'preview' | 'send' | 'download' | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [view, setView] = useState<View>(incoming && data ? 'pass' : 'settings');
  // Результат только что выполненного задания: открывается вместо настроек, «назад» возвращает к ним
  const [resultId, setResultId] = useState<string | null>(null);
  const toastTimer = useRef<number>();
  const [settingsTab, setSettingsTab] = useState(0);
  const [stripSlot, setStripSlot] = useState<HTMLDivElement | null>(null);
  const screenRef = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const screen = screenRef.current;
    const header = screen?.querySelector<HTMLElement>(':scope > .task-pass-header');
    if (!screen || !header) return;
    const measure = () => screen.style.setProperty('--task-header-overlap', `${header.offsetHeight}px`);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(header);
    return () => observer.disconnect();
  }, [view, resultId]);

  const notify = (text: string) => {
    setToast(text);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2600);
  };
  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  // Бланк, пример, выполнение и предпросмотр открываются как следующий экран: выезжают справа, «назад» возвращает к настройкам
  const openView = (next: View) => transition(() => setView(next), next === 'settings' ? 'back' : 'forward');
  const stepBack = () => (incoming && view === 'pass' ? onBack() : openView('settings'));
  useBackHandler(Boolean(resultId) || view !== 'settings', () => (resultId ? transition(() => setResultId(null), 'back') : stepBack()));
  // Свайп вправо на настройках, бланке и примере — тот же «назад», что стрелка в шапке
  useSwipeBack('.test-settings', !resultId && (view === 'settings' || view === 'blank' || view === 'example'), () => (view === 'settings' ? onBack() : openView('settings')));

  if (!data) return null;
  const controlsHeader = task.id === 'pie';
  const outlinedSettings = task.id === 'evidence' || controlsHeader;
  const options = { comment, state, ...(outlinedSettings ? { examples } : {}) };
  const formLabel = data.formLabel ?? 'Форма бланка';

  // Настройки журнала передаются вместе с карточкой назначения.
  const rule: PermanentRule | undefined = schedule.permanent ? {
    ...(schedule.limit ? { limit: schedule.limit } : {}),
    ...(data.formCount && schedule.days ? { days: schedule.days } : {}),
  } : undefined;
  const assignmentForm = data.formCount && rule ? '1' : form;

  // Сообщение клиенту и, если выбран, срок или правило: клиент видит их в карточке задания
  const note = messageOn ? message.trim() : '';
  const ruleLine = rule ? permanentNote(rule) : deadline !== TASK_DEADLINES[0] ? `Срок выполнения: ${deadline.toLowerCase()}.` : '';
  const outgoing = [note, ruleLine].filter(Boolean).join('\n\n');

  /** Задание уходит одному получателю, когда у него заполнилась обводка кнопки в окне «Отправить» */
  const deliver = (id: string) => {
    // В чат уходит карточка задания; настройки, с которыми оно ушло, лежат в ней же (их показывает кнопка «Настройки задания»)
    const messageId = sendMessage(id, outgoing, undefined, {
      task: task.id,
      ...(id === SELF_ID ? { toSelf: true } : {}),
      taskOptions: {
        ...(data.forms ? { form: assignmentForm, ...(data.formLabel ? { formLabel: data.formLabel } : {}) } : {}),
        ...options,
        deadline: rule ? TASK_DEADLINES[0] : deadline,
        remind: false,
        note,
        ...(rule ? { permanent: rule } : {}),
      },
    });
    // Журнал действий (история, вкладка «Задания») пока ведется только у Максима
    if (messageId && id === 'maxim') logStep('task', task.id, 'sent', rule ? { permanent: rule, assignment: messageId } : undefined);
    return messageId;
  };
  const taskUrl = `${window.location.href.split('#')[0]}#/tasks/${task.id}`;
  const copyUrl = (url: string) => void copyText(url).then((ok) => notify(ok ? 'Ссылка скопирована' : 'Не удалось скопировать'));

  if (resultId) {
    return (
      <>
        <TaskResult resultId={resultId} onBack={() => transition(() => setResultId(null), 'back')} />
        {toast && <Toast text={toast} />}
      </>
    );
  }

  // Задание, отправленное себе, открыто как у клиента: тот же интерфейс, только без «избранного» в шапке, с сообщением специалиста и «Спасибо» в конце
  const live = Boolean(incoming) && view === 'pass';
  const compactPass = data.blank.layout === 'outlined' && view === 'pass';
  const client = incoming ? {
    message: so?.note ?? '',
    deadline,
    permanent: so?.permanent,
    assignment: so?.permanent ? incoming.id : undefined,
    draftKey: so?.permanent ? undefined : `sent-task:${incoming.id}`,
    onExit: onBack,
  } : undefined;

  const messageEditor = (
    <>
      <MessageField value={message} readOnly={locked} onChange={setMessage} limit={TASK_MESSAGE_LIMIT} />
      <div className="ts-message__foot">
        <span className="ts-message__count">
          {message.length} / {TASK_MESSAGE_LIMIT}
        </span>
        <button type="button" disabled={locked} className="ts-message__mic" aria-label="Надиктовать сообщение">
          <IconTestMic />
        </button>
      </div>
    </>
  );

  return (
    <HelpContext.Provider value={{ test: task, task: { data }, blank: null, conclusion: null, form, duration: data.duration }}>
    <section ref={controlsHeader ? screenRef : undefined} data-task={task.id} className={`test-settings${locked ? ' test-settings--sent' : ''}${controlsHeader ? ' test-settings--controls-header' : ''}`}>
      {outlinedSettings && view !== 'pass' ? (
        <TaskPassHeader title={task.title} onBack={view === 'settings' ? onBack : stepBack}
          trailing={<TaskFavorite task={task} />} />
      ) : !compactPass && <TestHeader
        test={task}
        kind="task"
        client={live ? {} : undefined}
        status={client?.assignment ? 'Запись задания' : live ? 'Задание от вашего специалиста' : locked && view === 'settings' ? 'Отправленное задание' : STATUS[view]}
        onBack={view === 'settings' ? onBack : stepBack}
        slotRef={view === 'pass' ? setStripSlot : undefined}
      />}

      {view === 'pass' ? (
        <TaskPass
          header={compactPass ? { title: task.title, onBack: stepBack } : undefined}
          stripHost={stripSlot}
          taskId={task.id}
          data={data}
          form={form}
          options={options}
          client={client}
          onDone={(id) => {
            // Результат открывается сразу; его копия лежит в «Избранное» → «Задания», в чате — сообщение с кнопкой
            transition(() => {
              setView('settings');
              setResultId(id);
              notify('Результат задания сохранён в избранном');
            }, 'forward');
          }}
        />
      ) : view === 'blank' ? (
        <ScrollHost className="test-settings__scroll task-form-page" key="blank">
          <BlankView task={task} form={data.formCount && rule ? JOURNAL_FORM : form} options={options} />
        </ScrollHost>
      ) : view === 'example' ? (
        <ScrollHost className="test-settings__scroll task-form-page" key="example">
          <ExampleView task={task} form={assignmentForm} options={{ comment, state }} />
        </ScrollHost>
      ) : (
        <>
          <SettingsTabs
            label="Разделы настройки задания"
            index={settingsTab}
            onIndexChange={setSettingsTab}
            onBack={onBack}
            setup={
              <>
                <TaskSettingsPanel title={outlinedSettings ? 'Прохождение' : 'Выполнение'} diary={outlinedSettings}>
                  <ul className="ts-rows">
                    <TaskScheduleFields schedule={schedule} diary={Boolean(data.formCount)} disabled={locked} active={settingsTab === 0}
                      onChange={(patch) => setSchedule((current) => ({ ...current, ...patch }))} />
                    {data.forms && (!data.formCount || !schedule.permanent) && (
                      <SettingChoice
                        Icon={IconRowForm}
                        label={formLabel}
                        value={form}
                        options={data.forms.map((value) => ({
                          value,
                          label: data.formCount ? formText(data, value) : formatTestForm(value),
                        }))}
                        disabled={locked}
                        active={settingsTab === 0}
                        onChange={setForm}
                      />
                    )}
                    {outlinedSettings && (
                      <Row Icon={IconRowForm} label="Добавить примеры">
                        <Switch checked={examples} disabled={locked} onChange={setExamples} label="Добавить примеры" />
                      </Row>
                    )}
                  </ul>
                </TaskSettingsPanel>

                <TaskSettingsPanel title="Завершение" diary={outlinedSettings}>
                  <ul className="ts-rows">
                    <Row Icon={IconRowComment} label="Комментарий клиента">
                      <Switch checked={comment} disabled={locked} onChange={setComment} label="Комментарий клиента" />
                    </Row>
                    <Row Icon={IconRowState} label="Оценить состояние">
                      <Switch checked={state} disabled={locked} onChange={setState} label="Оценить состояние" />
                    </Row>
                  </ul>
                </TaskSettingsPanel>

                {outlinedSettings ? (
                  <FormPanel title="Сообщение для клиента" className="task-settings__message" diary
                    action={<Switch checked={messageOn} disabled={locked} onChange={setMessageOn} label="Сообщение для клиента" />}>
                    {() => (
                      <Collapse open={messageOn}>
                        <div className="task-settings__message-field">
                          <DiaryAnswer id="ts-message" label="Сообщение для клиента" placeholder="Напишите сообщение"
                            value={message} limit={TASK_MESSAGE_LIMIT} rows={2} readOnly={locked || !messageOn} onChange={setMessage} />
                        </div>
                      </Collapse>
                    )}
                  </FormPanel>
                ) : (
                  <section className="ts-card ts-message-card">
                    <ul className="ts-rows">
                      <Row Icon={IconRowMessage} label="Сообщение для клиента">
                        <Switch checked={messageOn} disabled={locked} onChange={setMessageOn} label="Сообщение для клиента" />
                      </Row>
                    </ul>
                    <div className={`blank-card__collapse${messageOn ? ' blank-card__collapse--open' : ''}`} aria-hidden={!messageOn}>
                      <div className="blank-card__inner">
                        <div className="blank-card__body ts-message">
                          {messageEditor}
                        </div>
                      </div>
                    </div>
                  </section>
                )}
              </>
            }
            description={
              <>
                <TaskSettingsPanel title="Общая информация" diary={outlinedSettings}>
                  <ul className="ts-rows ts-info-rows">
                    {!outlinedSettings && (
                      <Row Icon={IconRowVolume} label={data.volume.label} value={data.formCount ? assignmentForm : data.volume.value} />
                    )}
                    <Row Icon={IconRowTime} label="Время выполнения" value={data.duration} />
                    <Row Icon={IconRowAge} label="Возраст" value={data.age} />
                  </ul>
                </TaskSettingsPanel>

                <TaskSettingsPanel title="Описание задания" diary={outlinedSettings}>
                  <div className={outlinedSettings ? 'task-settings__prose' : 'ts-desc'}>
                    <Paragraphs text={data.intro} lead={data.lead} />
                  </div>
                </TaskSettingsPanel>
                {outlinedSettings && (
                  <FormPanel title="Цель задания" diary>
                    {() => <div className="task-settings__prose"><Paragraphs text={data.goal} /></div>}
                  </FormPanel>
                )}
              </>
            }
            materials={
              <>
                <SettingsMaterials
                  className={outlinedSettings ? 'task-settings__materials' : undefined}
                  blankLabel="Бланк задания"
                  exampleLabel="Пример выполнения"
                  onBlank={() => openView('blank')}
                  onExample={() => openView('example')}
                />
                {!outlinedSettings && (
                  <CollapseCard title="Интерпретация задания">
                    <ul className="ts-rows">
                      <li className="ts-row ts-row--top">
                        <div className="ts-scale">
                          <p className="ts-scale__title">Цель задания:</p>
                          <div className="task-pad task-pad--inline">
                            <Paragraphs text={data.goal} />
                          </div>
                        </div>
                      </li>
                      {data.analysis && (
                        <li className="ts-row ts-row--top">
                          <div className="ts-scale">
                            <p className="ts-scale__title">Анализ материалов:</p>
                            <div className="task-pad task-pad--inline">
                              <Paragraphs text={data.analysis} />
                            </div>
                          </div>
                        </li>
                      )}
                    </ul>
                  </CollapseCard>
                )}
              </>
            }
          />

          {locked ? (
            <div className="ts-watermark ts-watermark--task" aria-hidden="true" />
          ) : (
            <div className="test-settings__cta test-settings__cta--capsule task-settings__cta">
              <button type="button" className="test-settings__cta-button test-settings__cta-button--ghost" onClick={() => setSheet('preview')}>
                Предпросмотр
              </button>
              <button type="button" className="test-settings__cta-button" onClick={() => setSheet('send')}>
                Использовать
              </button>
              <button type="button" className="test-settings__cta-button test-settings__cta-button--ghost task-settings__download"
                aria-label="Скачать задание" aria-haspopup="dialog" onClick={() => setSheet('download')}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M5 3h12l4 4v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z" />
                  <path d="M7 3v6h9V3M7 21v-8h10v8M13 5v2" />
                </svg>
              </button>
            </div>
          )}
        </>
      )}

      {toast && <Toast text={toast} className={view === 'settings' ? 'test-settings__toast--cta' : undefined} />}

      {sheet === 'preview' && (
        <PreviewSheet title={task.title} onClose={() => setSheet(null)}>
          <TaskPreview task={task} data={data} form={assignmentForm} options={options} deadline={deadline} message={note} permanent={rule} onClose={() => setSheet(null)} />
        </PreviewSheet>
      )}
      {sheet === 'download' && (
        <TaskDownloadSheet title={task.title} data={data} form={data.formCount && rule ? JOURNAL_FORM : form}
          options={options} onClose={() => setSheet(null)} />
      )}
      {sheet === 'send' && <SendSheet noun="задание" title={task.title} url={taskUrl} chatId={chatId} onDeliver={deliver} onCopy={copyUrl} passLabel={rule ? 'Начать журнал' : undefined} onPass={() => {
        setSheet(null);
        if (!rule) return openView('pass');
        const id = deliver(SELF_ID);
        if (id) navigate(`${chatId ? `/chat/${SELF_ID}` : '/tasks'}/journal/${id}`);
      }} onClose={() => setSheet(null)} />}
    </section>
    </HelpContext.Provider>
  );
}
