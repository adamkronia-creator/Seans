import { QuestionSize } from './QuestionSize';
import { TaskResultChoice } from './ResultChoice';
import { ClientMessagePanel, SettingsPanel } from './SettingsPanels';
import { TASK_META } from '../../data/libraryMeta';
import { taskProse } from '../../utils/typography';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Switch } from '../Switch/Switch';
import { ScrollHost } from '../ScrollHost/ScrollHost';
import { ChipMenu } from '../FolderMenu/ChipMenu';
import { Toast } from '../Toast/Toast';
import { SELF_ID } from './TestActions';
import { PreviewSheet, SendSheet } from './SendSheet';
import { copyText } from '../../utils/clipboard';
import { Row, SettingChoice } from './TestSettings';
import { TestInfoRow, TestSettingsFeed } from './TestSettingsFeed';
import { TestWallpaper } from './TestWallpaper';
import './TestDocument.css';
import { SettingsLinkRow } from './SettingsMaterials';
import { HelpContext } from '../OptionHelp/HelpScenes';
import { ConfirmSheet } from './PassParts';
import { TestHeader } from './TestHeader';
import { TaskForm } from './TaskForm';
import { DownloadButton, TaskDownloadSheet } from './TaskDownloadSheet';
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
import { findLibraryTask, type LibraryTask } from '../../data/library';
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
import IconRowForm from '../../assets/icons/solar/document-text.svg?react';
import IconRowPage from '../../assets/icons/solar/checklist-minimalistic.svg?react';
import IconRowComment from '../../assets/icons/solar/chat-round.svg?react';
import IconRowState from '../../assets/icons/solar/smile-circle.svg?react';


/** Что показано под шапкой: настройки, бланк, пример выполнения или выполнение самому */
type View = 'settings' | 'blank' | 'example' | 'pass';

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
        <SettingsPanel title="Что можно отметить">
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
        </SettingsPanel>
      }
    />
  );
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
  const [selectedCompletion, setCompletion] = useState(so?.completionText);
  const completionText = savedSettings ? savedSettings.completionText : selectedCompletion;
  const missingText = completionText?.trim() === '';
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
  const position = useRef(0);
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
    draft.settings = { completionText, form, examples, singlePage, comment, state, schedule };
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
  const options = { completionText: completionText?.trim(), comment, state, singlePage, ...(hasExamples || variantBlank ? { examples } : {}) };
  const formLabel = data.formLabel ?? 'Форма бланка';
  const saveSettings = (patch: TaskVariantSettings) => {
    if (draft) history.commit({ ...draft, settings: { ...draft.settings, ...patch } });
  };

  // Настройки журнала передаются вместе с карточкой назначения.
  const rule: PermanentRule | undefined = schedule.permanent ? {
    ...(schedule.limit ? { limit: schedule.limit } : {}),
    ...(schedule.days ? { days: schedule.days } : {}),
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
        <TaskResult justFinished resultId={resultId} onBack={() => transition(() => setResultId(null), 'back')} />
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
      <SettingsPanel title="Отправка">
        <ul className="ts-rows">
          <TaskScheduleFields schedule={schedule} diary={Boolean(data.formCount)} disabled={locked}
            onChange={(patch) => {
              if (variantBlank) saveSettings({ schedule: { ...schedule, ...patch } });
              else setSchedule((current) => ({ ...current, ...patch }));
            }} />
        </ul>
      </SettingsPanel>
      <SettingsPanel title="Прохождение">
        <ul className="ts-rows">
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
              active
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
      </SettingsPanel>
      <SettingsPanel title="Дополнительно">
        <ul className="ts-rows">
          <Row Icon={IconRowComment} label="Комментарий клиента">
            <Switch checked={comment} disabled={locked} onChange={variantBlank ? (comment) => saveSettings({ comment }) : setComment} label="Комментарий клиента" />
          </Row>
          <Row Icon={IconRowState} label="Оценить состояние">
            <Switch checked={state} disabled={locked} onChange={variantBlank ? (state) => saveSettings({ state }) : setState} label="Оценить состояние" />
          </Row>
        </ul>
      </SettingsPanel>
      <TaskResultChoice text={completionText} locked={locked}
        onChange={variantBlank ? (completionText) => saveSettings({ completionText }) : setCompletion} />
    </>
  );

  return (
    <HelpContext.Provider value={{ test: task, task: { data }, blank: null, conclusion: null, form, duration: data.duration }}>
    <section className={`test-settings test-settings--compact test-document task-document${locked ? ' test-settings--sent' : ''}`}>
      <TestWallpaper testId={variant?.baseId ?? task.id} />
      {view !== 'settings' && !(view === 'blank' && variantBlank) && <QuestionSize />}
      {(view === 'blank' || view === 'example') && (
        <TestHeader kind="task" test={task} onBack={stepBack}
          status={variantBlank ? '' : view === 'blank' ? 'Бланк' : 'Пример'} actions={variantBlank ? (
          <div className="task-settings__variant-actions" role="group" aria-label="Действия с вариантом">
            <button type="button" className="chats-header__action" aria-label="Отменить изменение" disabled={!history.canUndo} onClick={history.undo}><IconFmtUndo aria-hidden="true" /></button>
            <button type="button" className="chats-header__action" aria-label="Вернуть изменение" disabled={!history.canRedo} onClick={history.redo}><IconFmtRedo aria-hidden="true" /></button>
          </div>
        ) : undefined} />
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
          <TestSettingsFeed
            test={task}
            kind="task"
            locked={locked}
            position={position}
            onBack={onBack}
            setup={
              <>
                {settingsPanels}

                <ClientMessagePanel message={message} enabled={messageOn} locked={locked} limit={TASK_MESSAGE_LIMIT}
                  onChange={setMessage} onToggle={setMessageOn} />
              </>
            }
            description={
              <>
                <SettingsPanel title="Общая информация:">
                  <ul className="ts-rows ts-info-rows">
                    <TestInfoRow icon="history" label="Время выполнения" value={data.duration} />
                    <TestInfoRow icon="balloon" label="Возраст" value={data.age} />
                  </ul>
                </SettingsPanel>

                <SettingsPanel title="Описание задания">
                  <div className="task-settings__prose">
                    <Paragraphs text={data.intro} lead={data.lead} />
                  </div>
                </SettingsPanel>
                {data.sequence && (
                  <SettingsPanel title="Последовательность выполнения">
                    <div className="blank-rules task-prose task-sequence">
                      {data.sequence.map((line) => {
                        const number = line.split(' ', 1)[0];
                        return <p key={number}><span>{number}</span>{' '}{taskProse(line.slice(number.length).trim())}</p>;
                      })}
                    </div>
                  </SettingsPanel>
                )}
                <SettingsPanel title="Цель задания">
                  <div className="task-settings__prose"><Paragraphs text={data.goal} /></div>
                </SettingsPanel>
                {data.analysis && (
                  <SettingsPanel title="Анализ материалов">
                    <div className="task-settings__prose"><Paragraphs text={data.analysis} /></div>
                  </SettingsPanel>
                )}
                {phrases && phrases.length > 0 && (
                  <SettingsPanel title="Поисковые фразы">
                    <SearchPhrases phrases={phrases} />
                  </SettingsPanel>
                )}
              </>
            }
            materials={
              <>
                <section className="tf-entry-panel test-materials" data-diary aria-label="Материалы">
                  <div className="blank-answers test-feed__materials">
                    <button className="blank-answer" type="button" onClick={() => openView('blank')}>Бланк задания</button>
                    <button className="blank-answer" type="button" onClick={() => openView('example')}>Пример выполнения</button>
                  </div>
                </section>
                {!variant && (
                  <section className="tf-entry-panel test-materials" data-diary aria-label="Варианты задания">
                    <ul ref={variantRows} className="blank-answers test-feed__materials task-settings__variant-list">
                      {taskVariants.map((item) => (
                        <SettingsLinkRow key={item.id} rowId={item.id} label={item.title}
                          onOpen={() => openVariant(item.id)}
                          onMenu={(opener) => setVariantMenu({ item, opener, anchor: opener.getBoundingClientRect() })} />
                      ))}
                      <SettingsLinkRow label="Создать свой вариант" onOpen={createVariant} moveWithRows />
                    </ul>
                  </section>
                )}
              </>
            }
          />

          {locked && <div className="ts-watermark ts-watermark--task" aria-hidden="true" />}
        </>
      )}
      {showActions && (
        <div className="test-settings__cta test-settings__cta--capsule task-settings__cta">
          <button type="button" className="test-settings__cta-button test-settings__cta-button--ghost" disabled={missingText} onClick={() => setSheet('preview')}>
            Предпросмотр
          </button>
          <button type="button" className="test-settings__cta-button" disabled={missingText} onClick={() => setSheet('send')}>
            Использовать
          </button>
          <DownloadButton label="Скачать задание" onClick={() => setSheet('download')} />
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

// Сохраняем исходный порядок внутри строки, заполняя свободное место короткими фразами.
function SearchPhrases({ phrases }: { phrases: readonly string[] }) {
  const ref = useRef<HTMLUListElement>(null);
  useLayoutEffect(() => {
    const list = ref.current!;
    const items = Array.from(list.children) as HTMLElement[];
    const observer = new ResizeObserver(() => {
      const gap = parseFloat(getComputedStyle(list).columnGap);
      const width = list.getBoundingClientRect().width;
      const available: number[] = [];
      const widths = items.map(item => item.getBoundingClientRect().width);
      items.forEach((item, index) => {
        const size = widths[index];
        let row = available.findIndex(space => space >= size);
        if (row < 0) row = available.push(width) - 1;
        available[row] -= size + gap;
        item.style.order = String(row);
      });
    });
    observer.observe(list);
    items.forEach(item => observer.observe(item));
    return () => observer.disconnect();
  }, [phrases]);
  return <ul ref={ref} className="task-search-phrases">
    {phrases.map(phrase => <li key={phrase}>{phrase}</li>)}
  </ul>;
}
