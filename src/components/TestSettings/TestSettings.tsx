import { QuestionSize } from './QuestionSize';
import { DownloadButton, TaskDownloadSheet } from './TaskDownloadSheet';
import { ClientMessagePanel, SettingsPanel } from './SettingsPanels';
import { EmptyState } from '../EmptyState/EmptyState';
import { TestDescription } from './TestDescription';
import { TestSettingsFeed, TestInfoRow } from './TestSettingsFeed';
import { useEffect, useId, useLayoutEffect, useRef, useState, type ComponentType, type SVGProps } from 'react';
import { IconTestChevronDown } from '../icons';
import { Switch } from '../Switch/Switch';
import { OptionHelp } from '../OptionHelp/OptionHelp';
import { HelpContext } from '../OptionHelp/HelpScenes';
import { SELF_ID } from './TestActions';
import { PreviewSheet, SendSheet } from './SendSheet';
import { copyText } from '../../utils/clipboard';
import { sendMessage } from '../../data/chatStore';
import { logStep } from '../../data/clientStore';
import type { LibraryTest } from '../../data/library';
import { DEFAULT_SENT_OPTIONS, type Message } from '../../data/messages';
import { MESSAGE_LIMIT, testSettings } from '../../data/testSettings';
import { testBlank } from '../../data/testBlank';
import { SAVE_BLANK_LABEL, type OptionHelpId } from '../../data/optionHelp';
import { TestBlank } from './TestBlank';
import { TestConclusion } from './TestConclusion';
import { completionOptions, needsCompletionText, blindTitle, type ResultMode } from '../../data/resultMode';
import { TestHeader, type TestProgress } from './TestHeader';
import { TestPreview } from './TestPreview';
import { ScrollHost } from '../ScrollHost/ScrollHost';
import { TestPass } from './TestPass';
import { TestResult } from './TestResult';
import { conclusionFor } from '../../data/conclusions';
import { consumePass, formHint, getPendingPass, getRun } from '../../data/selfTest';
import { Toast } from '../Toast/Toast';
import { useBackHandler } from '../../utils/backHandler';
import { useSwipeBack } from '../../utils/swipeBack';
import { transition } from '../../utils/transition';
import IconRowForm from '../../assets/icons/solar/document-text.svg?react';
import { FormChoice, ResultChoice } from './ResultChoice';
import './TestSettings.css';
import './TestSettings.pm.css';
import { TestWallpaper } from './TestWallpaper';
import './TestDocument.css';

type Svg = ComponentType<SVGProps<SVGSVGElement>>;

/** Что показано под шапкой: настройки, бланк, пример заключения или прохождение теста */
type View = 'settings' | 'blank' | 'conclusion' | 'pass';
const CHOICE_CONFIRM_MS = 420;

const STATUS: Record<View, string> = {
  settings: 'Настройка тестирования',
  blank: 'Бланк тестирования',
  conclusion: 'Пример заключения',
  pass: 'Прохождение теста',
};

function ScaleList({ title, scales, groupSize }: { title: string; scales: string[]; groupSize?: number }) {
  if (!scales.length) return null;
  return (
    <SettingsPanel title={title}>
      <ul className="task-settings__prose ts-card__list">
        {scales.map((scale, index) => (
          <li key={scale} data-start-group={Boolean(groupSize && index % groupSize === 0) || undefined}>{scale}</li>
        ))}
      </ul>
    </SettingsPanel>
  );
}

interface TestSettingsProps {
  test: LibraryTest;
  /** Чат клиента, из которого открыт тест; без него тест открыт из библиотеки */
  chatId?: string;
  /** Отправленная клиенту карточка теста: экран открывается только для просмотра, с теми настройками, с какими тест ушёл */
  sent?: Message;
  onBack: () => void;
}


/** Название строки с «?» в конце: значок прижат к последнему слову, и при переносе они не расходятся по разным строкам */
function labelWithHelp(label: string, help: OptionHelpId) {
  const cut = label.lastIndexOf(' ') + 1;
  return (
    <>
      {label.slice(0, cut)}
      <span className="ts-row__tail">
        {label.slice(cut)}
        <OptionHelp id={help} />
      </span>
    </>
  );
}

/** Строка карточки: подпись и значение или переключатель справа; под подписью может стоять пояснение; значок бывает только у способа показа вопросов */
export function Row({
  Icon,
  label,
  hint,
  help,
  value,
  info,
  children,
}: {
  Icon?: Svg;
  label: string;
  /** Пояснение мелким шрифтом под подписью: что делает настройка */
  hint?: string;
  /** Вместо пояснения: «?» справа от подписи, по нажатию окно со скриншотами (OptionHelp) */
  help?: OptionHelpId;
  /** Значение справа от подписи: строка превращается в «сведение» с тихой подписью */
  value?: string | number;
  info?: boolean;
  children?: React.ReactNode;
}) {
  const title = help ? labelWithHelp(label, help) : label;
  return (
    <li className={`ts-row${info || value !== undefined ? ' ts-row--info' : ''}`}>
      {Icon && <Icon className="ts-row__icon" aria-hidden="true" />}
      {hint ? (
        <span className="ts-row__text">
          <span className="ts-row__label">{title}</span>
          <span className="ts-row__hint">{hint}</span>
        </span>
      ) : (
        <span className="ts-row__label">{title}</span>
      )}
      {value !== undefined && <span className="ts-row__value">{value}</span>}
      {children}
    </li>
  );
}

export function SettingChoice<T extends string>({ Icon, label, hint, value, options, disabled, active, onChange, checkmark }: {
  checkmark?: boolean;
  Icon: Svg;
  label: string;
  hint?: string;
  value: T;
  options: { value: T; label: string }[];
  disabled: boolean;
  active: boolean;
  onChange: (value: T) => void;
}) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const closeTimer = useRef<number>();
  const selected = options.find((option) => option.value === value)?.label ?? value;

  useLayoutEffect(() => {
    const menu = menuRef.current;
    const button = trigger.current;
    if (!menu || !button) return;
    const scrollHost = button.closest('.test-settings__scroll');

    const position = () => {
      const anchor = button.getBoundingClientRect();
      const viewport = window.visualViewport;
      const viewportTop = viewport?.offsetTop ?? 0;
      const viewportBottom = viewportTop + (viewport?.height ?? window.innerHeight);
      const above = anchor.top - viewportTop;
      const below = viewportBottom - anchor.bottom;
      const styles = getComputedStyle(menu);
      const space = parseFloat(styles.getPropertyValue('--space-1'));
      const rowHeight = parseFloat(styles.getPropertyValue('--size-touch')) + space;
      const opensAbove = below < options.length * rowHeight + 2 * space && above > below;
      menu.dataset.side = opensAbove ? 'above' : 'below';
      menu.style.top = opensAbove ? 'auto' : `${anchor.bottom + space}px`;
      menu.style.bottom = opensAbove ? `${window.innerHeight - anchor.top + space}px` : 'auto';
      menu.style.right = `${Math.max(0, document.documentElement.clientWidth - anchor.right)}px`;
      menu.style.minWidth = `${anchor.width}px`;
      menu.style.maxHeight = `${Math.max(0, (opensAbove ? above : below) - 2 * space)}px`;
    };

    const beforeToggle = (event: ToggleEvent) => {
      if (event.newState === 'open') position();
    };
    const onToggle = () => {
      window.clearTimeout(closeTimer.current);
      setOpen(menu.matches(':popover-open'));
    };
    const onScroll = (event: Event) => {
      if (!menu.matches(':popover-open') || (event.target instanceof Node && menu.contains(event.target))) return;
      const anchor = button.getBoundingClientRect();
      const bounds = scrollHost?.getBoundingClientRect();
      if (anchor.bottom <= (bounds?.top ?? 0) || anchor.top >= (bounds?.bottom ?? window.innerHeight)) {
        menu.hidePopover();
      } else {
        position();
      }
    };
    menu.addEventListener('beforetoggle', beforeToggle);
    menu.addEventListener('toggle', onToggle);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', position);
    return () => {
      window.clearTimeout(closeTimer.current);
      menu.removeEventListener('beforetoggle', beforeToggle);
      menu.removeEventListener('toggle', onToggle);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', position);
    };
  }, [options.length]);

  useEffect(() => {
    const menu = menuRef.current;
    if (!active && menu?.matches(':popover-open')) menu.hidePopover();
  }, [active]);

  if (options.length < 2) {
    return <Row Icon={Icon} label={label} hint={hint}><span className="ts-row__value">{selected}</span></Row>;
  }

  if (typeof HTMLElement.prototype.showPopover !== 'function') {
    return (
      <Row Icon={Icon} label={label} hint={hint}>
        <select className="ts-select ts-select--settings" aria-label={label} disabled={disabled} value={value} onChange={(event) => {
          const option = options.find((option) => option.value === event.currentTarget.value);
          if (option) onChange(option.value);
        }}>
          {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      </Row>
    );
  }

  return (
    <Row Icon={Icon} label={label} hint={hint}>
      <button
        ref={trigger}
        type="button"
        className="ts-select ts-select--settings"
        aria-label={`${label}: ${selected}`}
        aria-controls={menuId}
        aria-expanded={open}
        disabled={disabled}
        {...{ popovertarget: menuId }}
      >
        <span className="ts-select__value">{selected}</span>
        <IconTestChevronDown className="ts-select__chevron" aria-hidden="true" />
      </button>
      <div ref={menuRef} id={menuId} className="blank-answers ts-choice-menu" data-checkmark={checkmark || undefined} role="group" aria-label={label} {...{ popover: 'auto' }}>
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            className="blank-answer"
            aria-pressed={option.value === value}
            onClick={() => {
              onChange(option.value);
              window.clearTimeout(closeTimer.current);
              closeTimer.current = window.setTimeout(() => {
                const menu = menuRef.current;
                if (menu?.matches(':popover-open')) menu.hidePopover();
              }, CHOICE_CONFIRM_MS);
            }}
          >
            {option.label}
          </button>
        ))}
      </div>
    </Row>
  );
}

/** Поле, которое растёт по тексту */
export function MessageField({ value, onChange, limit = MESSAGE_LIMIT, id = 'ts-message', readOnly = false }: { value: string; onChange: (v: string) => void; limit?: number; id?: string; readOnly?: boolean }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const fit = () => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  };
  useLayoutEffect(fit, [value]);
  // Ширина поля устанавливается уже после первой отрисовки (и при повороте экрана): высоту считаем заново
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return (
    <textarea
      ref={ref}
      id={id}
      className="ts-message__input"
      rows={1}
      maxLength={limit}
      value={value}
      readOnly={readOnly}
      aria-label="Сообщение для клиента"
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

/**
 * Экран «Настройка теста»: шапка с названием и сердечком, описание, шкалы, параметры,
 * сообщение клиенту, переключатели и кнопка «Пройти или отправить» над нижней панелью.
 */
export function TestSettings({ test, chatId, sent, onBack }: TestSettingsProps) {
  const data = testSettings(test);
  const sentOptions = sent ? (sent.testOptions ?? DEFAULT_SENT_OPTIONS) : undefined;
  const locked = Boolean(sent);
  // Тест, отправленный себе, открывается сразу прохождением, как у клиента; «назад» возвращает в чат
  const [passRequest] = useState(() => getPendingPass(test.id));
  useLayoutEffect(() => {
    if (passRequest) consumePass(passRequest);
  }, [passRequest]);
  const [form, setForm] = useState(sentOptions?.form ?? (passRequest?.form || (data.forms?.[0] ?? '')));
  const [message, setMessage] = useState(sent ? sent.text : data.message);
  const [messageOn, setMessageOn] = useState(sent ? sent.text.trim() !== '' : true);
  const [blind, setBlind] = useState(sentOptions?.blind ?? true);
  const [result, setResult] = useState<ResultMode>(sentOptions?.result ?? 'thanks');
  const [completionText, setCompletionText] = useState(sentOptions?.completionText ?? '');
  const completion = { result, completionText };
  const missingText = needsCompletionText(completion);
  const [shuffle, setShuffle] = useState(sentOptions?.shuffle ?? passRequest?.shuffle ?? false);
  const [saveBlank, setSaveBlank] = useState(sentOptions?.saveBlank ?? passRequest?.saveBlank ?? true);
  const [sheet, setSheet] = useState<'preview' | 'send' | 'download' | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  // Вместо настроек можно открыть бланк, пример заключения или прохождение
  const [view, setView] = useState<View>(passRequest && testBlank(test.id) ? 'pass' : 'settings');
  // Результат только что пройденного теста: открывается вместо настроек, «назад» возвращает к ним
  const [resultId, setResultId] = useState<string | null>(null);
  const feedPosition = useRef(0);
  const reportPosition = useRef(0);
  const blank = testBlank(test.id);
  const conclusion = conclusionFor(test.id);
  const toastTimer = useRef<number>();

  const notify = (text: string) => {
    setToast(text);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2600);
  };

  /** Тест уходит одному получателю, когда у него заполнилась обводка кнопки в окне «Отправить» */
  const deliver = (id: string) => {
    // В чат уходит карточка теста: сообщение клиенту, если оно включено, стоит в ней текстом, а настройки,
    // с которыми тест ушёл, лежат в ней же (их показывает кнопка «Настройки теста»)
    sendMessage(id, messageOn ? message : '', undefined, {
      test: test.id,
      testKind: 'sent',
      ...(id === SELF_ID ? { toSelf: true } : {}),
      testOptions: { blind, ...(blind ? { blindTitle: blindTitle() } : {}), ...completionOptions(completion), saveBlank, shuffle, ...(data.forms ? { form } : {}) },
    });
    // Журнал действий (история, вкладка «Тесты») пока ведётся только у Максима
    if (id === 'maxim') logStep('test', test.id, 'sent');
  };
  const testUrl = `${window.location.href.split('#')[0]}#/tests/${test.id}`;
  const copyUrl = (url: string) => void copyText(url).then((ok) => notify(ok ? 'Ссылка скопирована' : 'Не удалось скопировать'));

  // Бланк, заключение и прохождение открываются как следующий экран: выезжают справа, «назад» возвращает к настройкам
  const openView = (next: View) => transition(() => setView(next), next === 'settings' ? 'back' : 'forward');
  const openConclusion = () => (conclusion ? openView('conclusion') : notify('Пример заключения этого теста пока недоступен'));
  const openBlank = () => (blank ? openView('blank') : notify('Бланк этого теста пока недоступен'));
  // Жест «назад» из результата, бланка, заключения или прохождения ведёт к настройкам, как кнопка в шапке
  const runKey = passRequest ? JSON.stringify([chatId, passRequest.runKey]) : test.id;
  const [leaving, setLeaving] = useState(false);
  useEffect(() => () => clearTimeout(toastTimer.current), []);
  const stepBack = () => {
    if (leaving) return;
    if (view === 'pass' && getRun(runKey).startedAt) {
      const text = 'Ответы сохранены до закрытия страницы';
      if (passRequest) {
        setLeaving(true);
        clearTimeout(toastTimer.current);
        setToast(text);
        toastTimer.current = window.setTimeout(onBack, 700);
        return;
      }
      notify(text);
    }
    if (passRequest && view === 'pass') onBack();
    else openView('settings');
  };
  useBackHandler(Boolean(resultId) || view !== 'settings', () =>
    resultId ? transition(() => setResultId(null), 'back') : stepBack(),
  );
  // Свайп вправо на настройке, бланке и примере заключения — тот же «назад», что стрелка в шапке
  useSwipeBack('.test-settings', !resultId && (view === 'settings' || view === 'blank' || view === 'conclusion'), () =>
    view === 'settings' ? onBack() : openView('settings'),
  );

  if (resultId) {
    return (
      <>
        <TestResult resultId={resultId} onBack={() => transition(() => setResultId(null), 'back')} />
        {toast && <Toast text={toast} />}
      </>
    );
  }

  // При прохождении из сообщения скрываем «Избранное», а в слепом тесте ещё и название методики.
  const live = Boolean(passRequest) && view === 'pass';

  const header = (progress?: TestProgress) => (
    <TestHeader
      progress={progress}
      test={test}
      client={live ? { blind: passRequest?.blind, title: passRequest?.blindTitle } : undefined}
      status={live ? 'Тест от вашего специалиста' : STATUS[view]}
      onBack={stepBack}
    />
  );

  return (
    <HelpContext.Provider value={{ test, blank: blank ?? null, conclusion: conclusion ?? null, form, testForms: data.forms, formDetails: formHint(test.id), duration: data.duration }}>
    <section data-saving={leaving || undefined} className={`test-settings test-settings--compact test-document${locked ? ' test-settings--sent' : ''}`}>
      <TestWallpaper testId={live && passRequest?.blind ? undefined : test.id} />
      {view !== 'settings' && <QuestionSize />}
      {view !== 'settings' && !(view === 'conclusion' && conclusion) && (view !== 'pass' || !blank) && header()}

      {view === 'pass' && blank ? (
        <TestPass
          header={header}
          cover={live && passRequest?.blind ? undefined : test.catalogCover ?? test.icon}
          runKey={runKey}
          testId={test.id}
          blank={blank}
          form={form}
          saveBlank={saveBlank}
          shuffle={shuffle}
          client={passRequest ? { message: passRequest.message, result: passRequest.result, completionText: passRequest.completionText, duration: data.duration, onExit: onBack } : undefined}
          onDone={(id) => {
            // Заключение открывается сразу; его копия лежит в «Избранное» → «Тесты», в чате — сообщение с кнопкой
            transition(() => {
              setView('settings');
              setResultId(id);
              notify('Заключение теста сохранено в избранном');
            }, 'forward');
          }}
        />
      ) : view === 'conclusion' && conclusion ? (
        <TestConclusion data={conclusion} form={form}
          report={{ test, position: reportPosition, onBack: stepBack }} />
      ) : view === 'blank' && blank ? (
        <ScrollHost className="test-settings__scroll ts-material-page" key="blank">
          <TestBlank data={blank} />
        </ScrollHost>
      ) : (
      <>
      <TestSettingsFeed
        test={test}
        locked={locked}
        position={feedPosition}
        onBack={onBack}
        setup={
          <>
            <FormChoice stateStyle forms={data.forms} value={form} onChange={setForm} locked={locked} />
            <SettingsPanel title="Прохождение">
              <ul className="ts-rows test-feed__switches">
                {[
                  { label: 'Слепое тестирование', icon: 'eye', checked: blind, onChange: setBlind },
                  { label: 'Перемешать вопросы', icon: 'shuffle', checked: shuffle, onChange: setShuffle },
                  { label: SAVE_BLANK_LABEL, icon: 'archive-minimalistic', checked: saveBlank, onChange: setSaveBlank },
                ].map(({ icon, ...option }) => (
                  <li key={option.label}>
                    <label className="ts-row">
                      <span className="ts-row__icon" data-icon={icon} aria-hidden="true" />
                      <span className="ts-row__label">{option.label}</span>
                      <Switch {...option} disabled={locked} />
                    </label>
                  </li>
                ))}
              </ul>
            </SettingsPanel>

            <ResultChoice stateStyle value={result} text={completionText} onChange={setResult} onText={setCompletionText}
              locked={locked} canScore={Boolean(conclusion)} />

            <ClientMessagePanel message={message} enabled={messageOn} locked={locked} limit={MESSAGE_LIMIT}
              onChange={setMessage} onToggle={setMessageOn} />
          </>
        }
        description={
          <>
            {(data.duration || data.questions !== undefined || data.age) && (
              <SettingsPanel title="Общая информация:">
                <ul className="ts-rows ts-info-rows">
                  <TestInfoRow icon="history" label="Время прохождения" value={data.duration} />
                  <TestInfoRow icon="clipboard-list" label="Количество вопросов" value={data.questions} />
                  <TestInfoRow icon="balloon" label="Возраст" value={data.age} />
                </ul>
              </SettingsPanel>
            )}
            <SettingsPanel title="Описание теста">
              <div className="task-settings__prose">
                <TestDescription intro={data.intro} lead={data.lead} />
              </div>
            </SettingsPanel>
            {data.scales && (
              <>
                <ScaleList title="Основные шкалы:" scales={data.scales.main} />
                <ScaleList title="Дополнительные шкалы:" scales={data.scales.extra} groupSize={data.extraGroup} />
              </>
            )}
            {([
              [data.scoring, data.scoringExtra ? 'Система баллов (основные шкалы)' : 'Система баллов'],
              [data.scoringExtra, 'Система баллов (дополнительные шкалы)'],
            ] as const).map(([items, title]) => items && (
              <SettingsPanel key={title} title={title + ':'}>
                <ul className="task-settings__prose ts-scale__list">
                  {items.map(({ range, label, tone }) => (
                    <li key={label}>
                      <span className={`ts-dot ts-dot--${tone}`} aria-hidden="true" />
                      <span>{tone === 'text' ? `${label} — ${range}` : `${range} — ${label}`}</span>
                    </li>
                  ))}
                </ul>
              </SettingsPanel>
            ))}
          </>
        }
        materials={
          <>
            {(blank || conclusion) && (
              <section className="tf-entry-panel test-materials" data-diary aria-label="Материалы">
                <div className="blank-answers test-feed__materials">
                  {blank && <button className="blank-answer" type="button" onClick={openBlank}>Бланк тестирования</button>}
                  {conclusion && <button className="blank-answer" type="button" onClick={openConclusion}>Пример заключения</button>}
                </div>
              </section>
            )}
            {!blank && !conclusion && <EmptyState icon={<IconRowForm />} title="Материалы пока недоступны" />}
          </>
        }
      />

      {locked ? (
        <div className="ts-watermark" aria-hidden="true" />
      ) : (
        <div className="test-settings__cta test-settings__cta--capsule task-settings__cta">
          <button type="button" className="test-settings__cta-button test-settings__cta-button--ghost" disabled={missingText} onClick={() => setSheet('preview')}>
            Предпросмотр
          </button>
          <button type="button" className="test-settings__cta-button" disabled={missingText} onClick={() => setSheet('send')}>
            Использовать
          </button>
          {blank && <DownloadButton label="Скачать бланк" onClick={() => setSheet('download')} />}
        </div>
      )}
      </>
      )}

      {toast && <Toast text={toast} className={view === 'settings' ? 'test-settings__toast--cta' : undefined} />}

      {sheet === 'download' && blank && (
        <TaskDownloadSheet title={test.title} form={form} blank={blank} onClose={() => setSheet(null)} />
      )}
      {sheet === 'preview' && blank && (
        <PreviewSheet title={test.title} onClose={() => setSheet(null)}>
          <TestPreview test={test} blank={blank} blind={blind} {...completionOptions(completion)} duration={data.duration} message={messageOn ? message : ''} screen />
        </PreviewSheet>
      )}
      {sheet === 'send' && (
        <SendSheet noun="тест" title={test.title} url={testUrl} chatId={chatId} onDeliver={deliver} onCopy={copyUrl} onPass={() => { setSheet(null); if (testBlank(test.id)) openView('pass'); else notify('Прохождение этого теста пока недоступно'); }} onClose={() => setSheet(null)} />
      )}
    </section>
    </HelpContext.Provider>
  );
}
