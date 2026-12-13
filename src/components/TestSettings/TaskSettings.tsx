import { TASK_META } from '../../data/libraryMeta';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Switch } from '../Switch/Switch';
import { Collapse } from '../Collapse/Collapse';
import { ScrollHost } from '../ScrollHost/ScrollHost';
import { ChipMenu } from '../FolderMenu/ChipMenu';
import { Toast } from '../Toast/Toast';
import { SELF_ID } from './TestActions';
import { PreviewSheet, SendSheet } from './SendSheet';
import { copyText } from '../../utils/clipboard';
import { FormPanel } from './FormPanel';
import { Row, SettingChoice } from './TestSettings';
import { SettingsTabs } from './SettingsTabs';
import { SettingsLinkRow, SettingsMaterials } from './SettingsMaterials';
import { HelpContext } from '../OptionHelp/HelpScenes';
import { ConfirmSheet, TaskPassHeader } from './PassParts';
import { FavoriteButton } from '../LibraryCard/FavoriteButton';
import { TaskForm } from './TaskForm';
import { TaskDownloadSheet } from './TaskDownloadSheet';
import { DiaryAnswer } from './DiaryAnswer';
import { Paragraphs } from './TaskParts';
import { TaskPass } from './TaskPass';
import { TaskScheduleFields } from './TaskScheduleFields';
import { TaskPreview } from './TaskPreview';
import { TaskResult } from './TaskResult';
import { TaskVariantBlank } from './TaskVariantBlank';
import { useVariantHistory } from './useVariantHistory';
import { IconFmtUndo, IconFmtRedo } from '../icons';
import IconVariantCopy from '../../assets/icons/solar/copy.svg?react';
import IconVariantDelete from '../../assets/icons/solar/trash-bin-minimalistic.svg?react';
import { sendMessage } from '../../data/chatStore';
import { logStep } from '../../data/clientStore';
import { findLibraryTask, toggleTaskFavorite, useTaskFavorites, type LibraryTask } from '../../data/library';
import { taskVariantShareUrl } from '../../data/taskVariantLinks';
import type { Message } from '../../data/messages';
import { getTaskVariant, removeTaskVariant, saveTaskVariant, useTaskVariants, type TaskVariant, type TaskVariantSettings } from '../../data/taskVariants';
import {
  emptyValues,
  exampleValues,
  formText,
  JOURNAL_FORM,
  permanentNote,
  TASK_DEADLINES,
  TASK_MESSAGE_LIMIT,
  taskSettings,
  taskVariantDraft,
  type PermanentRule,
  type TaskFormOptions,
  type TaskValues,
} from '../../data/taskSettings';
import { useBackHandler } from '../../utils/backHandler';
import { useListMotion } from '../../utils/listMotion';
import { useSwipeBack } from '../../utils/swipeBack';
import { transition } from '../../utils/transition';
import { navigate } from '../../router';
import './TestSettings.css';
import './TestSettings.pm.css';
import IconRowTime from '../../assets/icons/solar/clock-circle.svg?react';
import IconRowAge from '../../assets/icons/solar/user.svg?react';
import IconRowForm from '../../assets/icons/solar/document-text.svg?react';
import IconRowPage from '../../assets/icons/solar/checklist-minimalistic.svg?react';
import IconRowComment from '../../assets/icons/solar/chat-round.svg?react';
import IconRowState from '../../assets/icons/solar/smile-circle.svg?react';
import IconCreateVariant from '../../assets/icons/solar/clipboard-add.svg?react';
import IconVariantBlank from '../../assets/icons/solar/clipboard-text.svg?react';
import './TaskSettings.css';

/** Что показано под шапкой: настройки, бланк, пример выполнения или выполнение самому */
type View = 'settings' | 'blank' | 'example' | 'pass';

function TaskSettingsPanel({ title, children }: { title: string; children: ReactNode }) {
  return <FormPanel title={title} className="task-settings__panel" diary>{() => children}</FormPanel>;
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
        <TaskSettingsPanel title="Что можно отметить">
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
        </TaskSettingsPanel>
      }
    />
  );
}

function TaskFavorite({ task }: { task: LibraryTask }) {
  const favorite = useTaskFavorites().has(task.id);
  return <FavoriteButton plain title={task.title} favorite={favorite} onToggle={() => toggleTaskFavorite(task.id)} />;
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
export function TaskSettings({ task: sourceTask, chatId, sent, incoming, onBack }: TaskSettingsProps) {
  const variants = useTaskVariants();
  const variant = variants.find(({ id }) => id === sourceTask.id);
  const task = variant ? findLibraryTask(variant.id) ?? sourceTask : sourceTask;
  const data = taskSettings(task);
  const phrases = TASK_META[task.id]?.phrases;
  const so = (incoming ?? sent)?.taskOptions;
  const locked = Boolean(sent);
  const variantBlank = Boolean(variant && !variant.deleted && !sent && !incoming);
  const homeView = variantBlank ? 'blank' : 'settings';
  const [selectedForm, setForm] = useState(so?.form || data?.defaultForm || data?.forms?.[0] || '');
  const [selectedComment, setComment] = useState(so?.comment ?? true);
  const [selectedState, setState] = useState(so?.state ?? true);
  const [selectedPage, setPage] = useState(so?.singlePage ?? false);
  const [selectedExamples, setExamples] = useState(so?.examples ?? true);
  const savedSettings = variantBlank ? variant?.settings : undefined;
  const form = savedSettings?.form ?? selectedForm;
  const comment = savedSettings?.comment ?? selectedComment;
  const state = savedSettings?.state ?? selectedState;
  const singlePage = savedSettings?.singlePage ?? selectedPage;
  const examples = savedSettings?.examples ?? selectedExamples;
  // У разового задания сохраняем исходный срок, если он пришёл с сообщением.
  const deadline = so?.deadline ?? TASK_DEADLINES[0];
  // Правила назначения: постоянное задание и сколько записей всего (0 — без ограничения)
  const [selectedSchedule, setSchedule] = useState({
    permanent: so ? Boolean(so.permanent) : Boolean(data?.formCount),
    limit: so?.permanent?.limit ?? 0,
    days: so ? so.permanent?.days ?? 0 : data?.formCount ? 7 : 0,
  });
  const schedule = savedSettings?.schedule ?? selectedSchedule;
  const [messageOn, setMessageOn] = useState(so ? so.note !== '' : true);
  const [message, setMessage] = useState(so ? so.note : (data?.message ?? ''));
  const [sheet, setSheet] = useState<'preview' | 'send' | 'download' | 'delete-variant' | null>(null);
  const [variantMenu, setVariantMenu] = useState<{ item: TaskVariant; opener: HTMLElement; anchor: DOMRect }>();
  const [deleteTarget, setDeleteTarget] = useState<TaskVariant>();
  const variantRows = useRef<HTMLUListElement>(null);
  useListMotion(variantRows, { leave: true, animateViewChange: true });
  const [shared, setShared] = useState<{ variant: TaskVariant; url?: string }>();
  useEffect(() => {
    if (sheet !== 'send' || !variant) return;
    let active = true;
    void taskVariantShareUrl(variant).then(
      (url) => { if (active) setShared({ variant, url }); },
      () => { if (active) setShared({ variant }); },
    );
    return () => { active = false; };
  }, [sheet, variant]);
  const [toast, setToast] = useState<string | null>(null);
  const [view, setView] = useState<View>(incoming && data ? 'pass' : homeView);
  // Результат только что выполненного задания: открывается вместо настроек, «назад» возвращает к ним
  const [resultId, setResultId] = useState<string | null>(null);
  const toastTimer = useRef<number>();
  const [settingsTab, setSettingsTab] = useState(0);
  const notify = (text: string) => {
    setToast(text);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2600);
  };
  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  // Бланк, пример, выполнение и предпросмотр открываются как следующий экран: выезжают справа, «назад» возвращает к настройкам
  const openView = (next: View) => transition(() => setView(next), next === homeView ? 'back' : 'forward');
  const stepBack = () => (view === homeView || (incoming && view === 'pass') ? onBack() : openView(homeView));
  useBackHandler(Boolean(resultId) || view !== homeView, () => (resultId ? transition(() => setResultId(null), 'back') : stepBack()));
  // Свайп вправо на настройках, бланке и примере — тот же «назад», что стрелка в шапке
  useBackHandler(Boolean(variantMenu), () => setVariantMenu(undefined));
  useSwipeBack('.test-settings', !resultId && sheet === null && !variantMenu && view !== 'pass', stepBack);

  const blankForm = data?.formCount && schedule.permanent ? JOURNAL_FORM : form;
  const draft = variant && data ? taskVariantDraft(task, data, blankForm) : undefined;
  const history = useVariantHistory(variant, draft, () => notify('Не удалось сохранить изменения'));
  if (!data) return null;
  const taskVariants = variants.filter(({ baseId, deleted }) => baseId === task.id && !deleted);
  const openVariant = (id: string) => navigate(chatId ? `/chat/${chatId}/tasks/${id}` : `/tasks/${id}`);
  const availableTitle = (title: string) => {
    const names = new Set(taskVariants.map((item) => item.title));
    let name = title;
    for (let number = 2; names.has(name); number++) name = `${title} ${number}`;
    return name;
  };
  const createVariant = () => {
    const draft = taskVariantDraft(task, data, form);
    draft.title = availableTitle(draft.title);
    draft.settings = { form, examples, singlePage, comment, state, schedule };
    try {
      openVariant(saveTaskVariant(draft).id);
    } catch {
      notify('Не удалось создать вариант задания');
    }
  };
  const copyVariant = (id: string) => {
    try {
      const current = getTaskVariant(id);
      if (!current || current.deleted) throw new Error('Вариант задания не найден');
      saveTaskVariant({ ...current, title: availableTitle(`${current.title} — копия`) });
    } catch {
      notify('Не удалось скопировать вариант задания');
    }
  };
  const askDeleteVariant = (item: TaskVariant) => {
    setDeleteTarget(item);
    setSheet('delete-variant');
  };
  const showActions = !locked && view === homeView;
  const hasExamples = data.blank.sections(form).some(({ example, fields }) => Boolean(example) || fields.some((field) =>
    (field.kind === 'text' && Boolean(field.example)) ||
    (field.kind === 'entries' && field.groups.some((group) => Boolean(group.example)))
  ));
  const options = { comment, state, singlePage, ...(hasExamples || variantBlank ? { examples } : {}) };
  const formLabel = data.formLabel ?? 'Форма бланка';
  const saveSettings = (patch: TaskVariantSettings) => {
    if (draft) history.commit({ ...draft, settings: { ...draft.settings, ...patch } });
  };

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
  const taskUrl = variant
    ? shared?.variant === variant ? shared.url : undefined
    : `${window.location.href.split('#')[0]}#/tasks/${task.id}`;
  const copyUrl = (url: string) => void copyText(url).then((ok) => notify(ok ? 'Ссылка скопирована' : 'Не удалось скопировать'));

  if (resultId) {
    return (
      <>
        <TaskResult resultId={resultId} onBack={() => transition(() => setResultId(null), 'back')} />
        {toast && <Toast text={toast} />}
      </>
    );
  }

  const client = incoming ? {
    message: so?.note ?? '',
    deadline,
    permanent: so?.permanent,
    assignment: so?.permanent ? incoming.id : undefined,
    draftKey: so?.permanent ? undefined : `sent-task:${incoming.id}`,
    onExit: onBack,
  } : undefined;

  const settingsPanels = (
    <>
      <TaskSettingsPanel title="Прохождение">
        <ul className="ts-rows">
          <TaskScheduleFields schedule={schedule} diary={Boolean(data.formCount)} disabled={locked} active={variantBlank || settingsTab === 0}
            onChange={(patch) => {
              if (variantBlank) saveSettings({ schedule: { ...schedule, ...patch } });
              else setSchedule((current) => ({ ...current, ...patch }));
            }} />
          {data.forms && !data.formCount && (
            <SettingChoice
              Icon={IconRowForm}
              label={formLabel}
              value={form}
              options={data.forms.map((value) => ({
                value,
                label: formText(data, value),
              }))}
              disabled={locked}
              active={variantBlank || settingsTab === 0}
              onChange={variantBlank ? (form) => saveSettings({ form }) : setForm}
            />
          )}
          <Row Icon={IconRowPage} label="Показывать страницей">
            <Switch checked={singlePage} disabled={locked} label="Показывать страницей"
              onChange={variantBlank ? (singlePage) => saveSettings({ singlePage }) : setPage} />
          </Row>
          {(variantBlank || hasExamples) && (
            <Row Icon={IconRowForm} label="Добавить примеры">
              <Switch checked={examples} disabled={locked} onChange={variantBlank ? (examples) => saveSettings({ examples }) : setExamples} label="Добавить примеры" />
            </Row>
          )}
        </ul>
      </TaskSettingsPanel>

      <TaskSettingsPanel title="Завершение">
        <ul className="ts-rows">
          <Row Icon={IconRowComment} label="Комментарий клиента">
            <Switch checked={comment} disabled={locked} onChange={variantBlank ? (comment) => saveSettings({ comment }) : setComment} label="Комментарий клиента" />
          </Row>
          <Row Icon={IconRowState} label="Оценить состояние">
            <Switch checked={state} disabled={locked} onChange={variantBlank ? (state) => saveSettings({ state }) : setState} label="Оценить состояние" />
          </Row>
        </ul>
      </TaskSettingsPanel>
    </>
  );

  return (
    <HelpContext.Provider value={{ test: task, task: { data }, blank: null, conclusion: null, form, duration: data.duration }}>
    <section className={`test-settings test-settings--task${locked ? ' test-settings--sent' : ''}`}>
      {view !== 'pass' && (
        <TaskPassHeader task={task} onBack={stepBack} variantEditor={variantBlank} trailing={variantBlank ? (
          <div className="task-settings__variant-actions" role="group" aria-label="Действия с вариантом">
            <button type="button" className="chats-header__action" aria-label="Отменить изменение" disabled={!history.canUndo} onClick={history.undo}><IconFmtUndo aria-hidden="true" /></button>
            <button type="button" className="chats-header__action" aria-label="Вернуть изменение" disabled={!history.canRedo} onClick={history.redo}><IconFmtRedo aria-hidden="true" /></button>
          </div>
        ) : <TaskFavorite task={task} />} />
      )}

      {view === 'pass' ? (
        <TaskPass
          header={{ task, onBack: stepBack }}
          taskId={task.id}
          data={data}
          form={blankForm}
          options={options}
          client={client}
          onDone={(id) => {
            // Результат открывается сразу; его копия лежит в «Избранное» → «Задания», в чате — сообщение с кнопкой
            transition(() => {
              setView(homeView);
              setResultId(id);
              notify('Результат задания сохранён в избранном');
            }, 'forward');
          }}
        />
      ) : view === 'blank' ? (
        <ScrollHost className="test-settings__scroll task-form-page" key="blank">
          {variantBlank && draft ? (
            <TaskVariantBlank draft={draft} data={data} form={blankForm} options={options} settings={settingsPanels} commit={history.commit} />
          ) : <BlankView task={task} form={blankForm} options={options} />}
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
                {settingsPanels}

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
              </>
            }
            description={
              <>
                <TaskSettingsPanel title="Общая информация">
                  <ul className="ts-rows ts-info-rows">
                    <Row Icon={IconRowTime} label="Время выполнения" value={data.duration} />
                    <Row Icon={IconRowAge} label="Возраст" value={data.age} />
                  </ul>
                </TaskSettingsPanel>

                <TaskSettingsPanel title="Описание задания">
                  <div className="task-settings__prose">
                    <Paragraphs text={data.intro} lead={data.lead} />
                  </div>
                </TaskSettingsPanel>
                <TaskSettingsPanel title="Цель задания">
                  <div className="task-settings__prose"><Paragraphs text={data.goal} /></div>
                </TaskSettingsPanel>
                {data.analysis && (
                  <TaskSettingsPanel title="Анализ материалов">
                    <div className="task-settings__prose"><Paragraphs text={data.analysis} /></div>
                  </TaskSettingsPanel>
                )}
                {phrases && phrases.length > 0 && (
                  <TaskSettingsPanel title="Поисковые фразы">
                    <ul className="task-search-phrases">
                      {phrases.map((phrase) => <li key={phrase}>{phrase}</li>)}
                    </ul>
                  </TaskSettingsPanel>
                )}
              </>
            }
            materials={
              <>
                <SettingsMaterials
                  className="task-settings__materials"
                  blankLabel="Бланк задания"
                  exampleLabel="Пример выполнения"
                  onBlank={() => openView('blank')}
                  onExample={() => openView('example')}
                />
                {!variant && (
                  <ul ref={variantRows} className="ts-card ts-materials task-settings__materials task-settings__variant-list" aria-label="Варианты задания">
                    {taskVariants.map((item) => (
                      <SettingsLinkRow key={item.id} rowId={item.id} Icon={IconVariantBlank} label={item.title}
                        onOpen={() => openVariant(item.id)}
                        onMenu={(opener) => setVariantMenu({ item, opener, anchor: opener.getBoundingClientRect() })} />
                    ))}
                    <SettingsLinkRow Icon={IconCreateVariant} label="Создать свой вариант" onOpen={createVariant} moveWithRows />
                  </ul>
                )}
              </>
            }
          />

          {locked && <div className="ts-watermark ts-watermark--task" aria-hidden="true" />}
        </>
      )}
      {showActions && (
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

      {toast && <Toast text={toast} className={showActions ? 'test-settings__toast--cta' : undefined} />}

      {sheet === 'preview' && (
        <PreviewSheet title={task.title} onClose={() => setSheet(null)}>
          <TaskPreview task={task} data={data} form={assignmentForm} options={options} deadline={deadline} message={note} permanent={rule} onClose={() => setSheet(null)} />
        </PreviewSheet>
      )}
      {sheet === 'download' && (
        <TaskDownloadSheet title={task.title} data={data} form={data.formCount && rule ? JOURNAL_FORM : form}
          options={options} onClose={() => setSheet(null)} />
      )}
      {variantMenu && (
        <ChipMenu label="Действия с вариантом задания" anchor={variantMenu.anchor} opener={variantMenu.opener}
          onClose={() => setVariantMenu(undefined)}
          items={[
            { key: 'copy', label: 'Скопировать', Icon: IconVariantCopy, run: () => {
              variantMenu.opener.focus({ preventScroll: true });
              copyVariant(variantMenu.item.id);
            } },
            { key: 'delete', label: 'Удалить', Icon: IconVariantDelete, danger: true, run: () => askDeleteVariant(variantMenu.item) },
          ]} />
      )}
      {sheet === 'delete-variant' && deleteTarget && (
        <ConfirmSheet title="Удалить вариант задания?" text={`«${deleteTarget.title}» исчезнет из материалов задания.`}
          confirm="Удалить" onClose={() => setSheet(null)} onConfirm={() => {
            try {
              removeTaskVariant(deleteTarget);
            } catch {
              notify('Не удалось удалить вариант');
              return;
            }
            setSheet(null);
          }} />
      )}
      {sheet === 'send' && <SendSheet noun="задание" title={task.title} url={taskUrl} chatId={chatId} onDeliver={deliver} onCopy={copyUrl}
        linkError={Boolean(variant && shared?.variant === variant && !shared.url)} passLabel={rule ? 'Начать журнал' : undefined} onPass={() => {
        setSheet(null);
        if (!rule) return openView('pass');
        const id = deliver(SELF_ID);
        if (id) navigate(`${chatId ? `/chat/${SELF_ID}` : '/tasks'}/journal/${id}`);
      }} onClose={() => setSheet(null)} />}
    </section>
    </HelpContext.Provider>
  );
}
