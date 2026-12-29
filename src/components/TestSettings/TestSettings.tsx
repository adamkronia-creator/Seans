import { MaterialCover } from './MaterialCover';
import { openPanel } from '../../router';
import { SettingsActions } from './SettingsActions';
import { TaskDownloadSheet } from './TaskDownloadSheet';
import { ClientMessagePanel, MaterialLinks, SettingsPanel, SettingsSwitch } from './SettingsPanels';
import { EmptyState } from '../EmptyState/EmptyState';
import { TestDescription } from './TestDescription';
import { TestSettingsFeed, TestInfoRow } from './TestSettingsFeed';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { HelpContext } from '../OptionHelp/HelpContext';
import { PreviewSheet, SendSheet } from './SendSheet';
import { sendTest } from '../../data/sendMaterials';
import type { LibraryTest } from '../../data/library';
import { DEFAULT_SENT_OPTIONS, type Message } from '../../data/messages';
import { MESSAGE_LIMIT, testSettings } from '../../data/testSettings';
import { testBlank } from '../../data/testBlank';
import { SAVE_BLANK_LABEL } from '../../data/optionHelp';
import { TestBlank } from './TestBlank';
import { completionOptions, needsCompletionText, type ResultMode } from '../../data/resultMode';
import { TestHeader, type TestProgress } from './TestHeader';
import { TestPreview } from './TestPreview';
import { TestPass } from './TestPass';
import { TestConclusion } from './TestConclusion';
import { TestResult } from './TestResult';
import { conclusionFor } from '../../data/conclusions';
import { consumePass, formHint, getPendingPass, getRun } from '../../data/selfTest';
import { Toast } from '../Toast/Toast';
import { useBackHandler } from '../../utils/backHandler';
import { useSwipeBack } from '../../utils/swipeBack';
import { useLayer } from '../../utils/layer';
import IconRowForm from '../../assets/icons/solar/document-text.svg?react';
import { FormChoice, ResultChoice } from './ResultChoice';
import './TestSettings.css';
import './TestSettings.pm.css';
import { TestWallpaper } from './TestWallpaper';
import './TestDocument.css';

/** Что показано под шапкой: настройки, бланк, пример заключения или прохождение теста */
type View = 'settings' | 'blank' | 'conclusion' | 'pass';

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
  const draft = sent || passRequest ? undefined : getRun(test.id).settings;
  const [form, setForm] = useState(sentOptions?.form ?? (passRequest?.form || draft?.form || data.forms?.[0] || ''));
  const [message, setMessage] = useState(sent ? sent.text : data.message);
  const [messageOn, setMessageOn] = useState(sent ? sent.text.trim() !== '' : true);
  const [blind, setBlind] = useState(sentOptions?.blind ?? true);
  const [result, setResult] = useState<ResultMode>(sentOptions?.result ?? 'thanks');
  const [completionText, setCompletionText] = useState(sentOptions?.completionText ?? '');
  const completion = { result, completionText };
  const missingText = needsCompletionText(completion);
  const [shuffle, setShuffle] = useState(sentOptions?.shuffle ?? passRequest?.shuffle ?? draft?.shuffle ?? false);
  const [saveBlank, setSaveBlank] = useState(sentOptions?.saveBlank ?? passRequest?.saveBlank ?? draft?.saveBlank ?? true);
  const [sheet, setSheet] = useState<'preview' | 'send' | 'download' | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  // Вместо настроек можно открыть бланк, пример заключения или прохождение
  const { panel } = useLayer();
  const resultId = panel?.resultId;
  const savedView = panel?.view === 'example' ? undefined : panel?.view;
  const view: View = passRequest && testBlank(test.id) ? 'pass' : savedView ?? 'settings';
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

  const deliver = (id: string) => sendTest(id, test.id, messageOn ? message : '', {
    blind, ...completionOptions(completion), saveBlank, shuffle, ...(data.forms ? { form } : {}),
  });
  const testUrl = `${window.location.href.split('#')[0]}#/tests/${test.id}`;

  // Закрываем лист вместе с появлением инструкции, чтобы между «Пройти»
  // и «Начать» не успела мелькнуть кнопка отправки.
  useEffect(() => {
    if (view === 'pass') setSheet(null);
  }, [view]);

  // Бланк, заключение и прохождение открываются как следующий экран: выезжают справа, «назад» возвращает к настройкам
  const openView = (view: Exclude<View, 'settings'>) => openPanel({ view });
  const openConclusion = () => (conclusion ? openView('conclusion') : notify('Пример заключения этого теста пока недоступен'));
  const openBlank = () => (blank ? openView('blank') : notify('Бланк этого теста пока недоступен'));
  // Жест «назад» из результата, бланка, заключения или прохождения ведёт к настройкам, как кнопка в шапке
  const runKey = passRequest ? JSON.stringify([chatId, passRequest.runKey]) : test.id;
  const [leaving, setLeaving] = useState(false);
  useEffect(() => () => clearTimeout(toastTimer.current), []);
  const stepBack = () => {
    if (leaving) return;
    if (view === 'pass' && getRun(runKey).startedAt) {
      const text = getRun(runKey).unsaved
        ? 'При обновлении страницы ответы потеряются'
        : 'Ответы сохранены до закрытия вкладки';
      if (passRequest) {
        setLeaving(true);
        clearTimeout(toastTimer.current);
        setToast(text);
        toastTimer.current = window.setTimeout(onBack, 700);
        return;
      }
      notify(text);
    }
    onBack();
  };
  const closeResult = onBack;
  useBackHandler(Boolean(resultId) || view !== 'settings', resultId ? closeResult : stepBack);
  // Свайп вправо на настройке, бланке и примере заключения — тот же «назад», что стрелка в шапке
  useSwipeBack('.test-settings', !resultId && sheet === null && view !== 'pass', stepBack);

  if (resultId) {
    return (
      <>
        <TestResult resultId={resultId} onBack={closeResult} />
        {toast && <Toast text={toast} />}
      </>
    );
  }

  const showActions = !locked && view !== 'pass';

  // При прохождении из сообщения скрываем «Избранное», а в слепом тесте ещё и название методики.
  const live = Boolean(passRequest) && view === 'pass';

  const header = (progress?: TestProgress) => (
    <TestHeader
      progress={progress}
      test={test}
      client={live ? { blind: passRequest?.blind, title: passRequest?.blindTitle } : undefined}
      status={view === 'blank' ? 'Бланк тестирования' : progress ? 'Прохождение' : 'Завершение'}
      onBack={stepBack}
    />
  );

  return (
    <HelpContext.Provider value={{ test, blank: blank ?? null, conclusion: conclusion ?? null, form, testForms: data.forms, formDetails: formHint(test.id), duration: data.duration }}>
    <section data-reading={view !== 'settings' || undefined} data-saving={leaving || undefined} className={`test-settings test-settings--compact test-document${locked ? ' test-settings--sent' : ''}`}>
      <TestWallpaper testId={live && passRequest?.blind ? undefined : test.id} />
      {view !== 'settings' && view !== 'conclusion' && (view !== 'pass' || !blank) && header()}

      {view === 'pass' && blank ? (
        <TestPass
          header={header}
          material={live && passRequest?.blind ? undefined : test}
          runKey={runKey}
          testId={test.id}
          blank={blank}
          message={passRequest ? passRequest.message : messageOn ? message : ''}
          duration={data.duration}
          form={form}
          saveBlank={saveBlank}
          shuffle={shuffle}
          client={passRequest ? { toSelf: passRequest.toSelf, result: passRequest.result, completionText: passRequest.completionText, onExit: onBack } : undefined}
          onDone={(id) => {
            // Заключение открывается сразу; его копия лежит в «Избранное» → «Тесты», в чате — сообщение с кнопкой
            openPanel({ resultId: id }, true);
            notify('Заключение сохранено в избранном');
          }}
        />
      ) : view === 'conclusion' && conclusion ? (
        <TestConclusion data={conclusion} form={form} report={{ test, onBack: stepBack, position: reportPosition }} />
      ) : view === 'blank' && blank ? (
        <div className="test-settings__scroll ts-material-page" data-blank-actions={showActions || undefined} key="blank">
          <MaterialCover item={test} />
          <TestBlank data={blank} />
        </div>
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
              <ul className="ts-rows">
                <SettingsSwitch icon="eye" label="Слепое тестирование" checked={blind} onChange={setBlind} disabled={locked} />
                <SettingsSwitch icon="shuffle" label="Перемешать вопросы" checked={shuffle} onChange={setShuffle} disabled={locked} />
                <SettingsSwitch icon="archive-minimalistic" label={SAVE_BLANK_LABEL} checked={saveBlank} onChange={setSaveBlank} disabled={locked} />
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
              <SettingsPanel title="Общая информация">
                <ul className="ts-rows ts-info-rows">
                  <TestInfoRow icon="history" label="Время прохождения" value={data.duration} />
                  <TestInfoRow icon="clipboard-list" label="Количество вопросов" value={data.questions} />
                  <TestInfoRow icon="balloon" label="Возраст" value={data.age} />
                </ul>
              </SettingsPanel>
            )}
            <SettingsPanel title="Описание теста" className="test-description">
              <div className="task-settings__prose">
                <TestDescription intro={data.intro} lead={data.lead} />
              </div>
            </SettingsPanel>
            {data.scales && (
              <>
                <ScaleList title="Основные шкалы" scales={data.scales.main} />
                <ScaleList title="Дополнительные шкалы" scales={data.scales.extra} groupSize={data.extraGroup} />
              </>
            )}
            {([
              [data.scoring, data.scoringExtra ? 'Система баллов (основные шкалы)' : 'Система баллов'],
              [data.scoringExtra, 'Система баллов (дополнительные шкалы)'],
            ] as const).map(([items, title]) => items && (
              <SettingsPanel key={title} title={title}>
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
            <MaterialLinks onBlank={blank ? openBlank : undefined} onExample={conclusion ? openConclusion : undefined} />
            {!blank && !conclusion && <EmptyState scene="test" icon={<IconRowForm />} title="Материалы пока недоступны" />}
          </>
        }
      />

      {locked && <div className="ts-watermark" aria-hidden="true" />}
      </>
      )}

      {showActions && (sheet === null || sheet === 'preview') && (
        <SettingsActions open={setSheet} disabled={missingText} hasBlank={Boolean(blank)} />
      )}
      {toast && <Toast text={toast} className={showActions ? 'test-settings__toast--cta' : undefined} />}

      {sheet === 'download' && blank && (
        <TaskDownloadSheet title={test.title} form={form} blank={blank} onClose={() => setSheet(null)} />
      )}
      {sheet === 'preview' && blank && (
        <PreviewSheet title={test.title} onClose={() => setSheet(null)}>
          <TestPreview onClose={() => setSheet(null)} test={test} blank={blank} blind={blind} {...completionOptions(completion)} duration={data.duration} message={messageOn ? message : ''} screen />
        </PreviewSheet>
      )}
      {sheet === 'send' && view !== 'pass' && (
        <SendSheet noun="тест" title={test.title} url={testUrl} chatId={chatId} onDeliver={deliver} onPass={() => {
          if (testBlank(test.id)) return openView('pass');
          setSheet(null);
          notify('Прохождение этого теста пока недоступно');
        }} onClose={() => setSheet(null)} />
      )}
    </section>
    </HelpContext.Provider>
  );
}
