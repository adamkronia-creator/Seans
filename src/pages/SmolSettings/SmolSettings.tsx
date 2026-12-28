import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { LIBRARY } from '../../data/library';
import { MESSAGE_LIMIT, testSettings } from '../../data/testSettings';
import { testBlank } from '../../data/testBlank';
import { RESULT_MODES, needsCompletionText, type ResultMode } from '../../data/resultMode';
import { PreviewSheet } from '../../components/TestSettings/SendSheet';
import { TestPreview } from '../../components/TestSettings/TestPreview';
import Back from '../../assets/icons/solar/arrow-left.svg?react';
import Reset from '../../assets/icons/solar/restart.svg?react';
import '../../components/TestSettings/TestSettings.css';
import '../../components/TestSettings/TestSettings.pm.css';
import './SmolSettings.css';

const test = LIBRARY.find(item => item.id === 'smol')!;
const data = testSettings(test);
const blank = testBlank(test.id)!;
const forms = data.forms!;
const key = 'seans-smol-settings-prototype-v1';
const defaults = {
  blind: true, shuffle: false, saveBlank: true, auto: true, delay: 7,
  form: forms[0], messageOn: true, message: data.message,
  result: 'thanks' as ResultMode, completionText: '',
};
type Options = typeof defaults;

function loadOptions(): Options {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (saved && Object.entries(defaults).every(([name, value]) => typeof saved[name] === typeof value)
      && forms.includes(saved.form) && RESULT_MODES.some(mode => mode.id === saved.result)
      && Number.isInteger(saved.delay) && saved.delay >= 1 && saved.delay <= 10) return saved;
  } catch { /* Хранилище недоступно или данные повреждены. */ }
  return defaults;
}

const tabs = [
  ['Прохождение', <path fillRule="evenodd" d="M10 1h4l.6 2.5 2 .8 2.2-1.2 2.9 2.9-1.3 2.1.9 2 2.2.6v3.5l-2.4.6-.9 2 1.2 2.1-2.7 2.7-2.2-1.3-2 .8L14 23h-4l-.6-2.3-2-.8-2.2 1.2-2.8-2.8 1.3-2.2-.9-2L.5 14v-4l2.4-.6.8-2-1.2-2.1 2.8-2.8 2.2 1.3 2-.8ZM12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 1 0 0-9" />],
  ['Форма бланка', <path d="M12 2a4.7 4.7 0 1 1 0 9.4A4.7 4.7 0 0 1 12 2Zm0 11c5.4 0 8.5 2.7 8.5 6.4 0 3.5-17 3.5-17 0C3.5 15.7 6.6 13 12 13Z" />],
  ['Сообщение клиенту', <path fillRule="evenodd" d="M12 2C5.8 2 1 6 1 11.6c0 3 1.5 5.6 4.1 7.4l-.9 3.6 5-1.8q1.4.3 2.8.3c6 0 11-4 11-9.5S18 2 12 2Zm-6 10a1.3 1.3 0 1 0 2.6 0 1.3 1.3 0 1 0-2.6 0Zm4.7 0a1.3 1.3 0 1 0 2.6 0 1.3 1.3 0 1 0-2.6 0Zm4.7 0a1.3 1.3 0 1 0 2.6 0 1.3 1.3 0 1 0-2.6 0Z" />],
  ['Завершение', <path d="M3 9h4v12H3zm7-6h4v18h-4zm7 10h4v8h-4z" />],
] as const;

const resultHint = {
  thanks: 'Клиент увидит короткое спасибо за участие.',
  score: 'Показать баллы по шкалам без интерпретации.',
  full: 'Показать баллы и заключение по тесту.',
  custom: 'Напишите сообщение для финального экрана.',
};

function Preview({ options, close }: { options: Options; close: () => void }) {
  const [sample] = useState(() => {
    if (!options.shuffle) return blank;
    const questions = [...blank.questions];
    for (let i = questions.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [questions[i], questions[j]] = [questions[j], questions[i]];
    }
    return { ...blank, questions };
  });
  return (
    <PreviewSheet title="СМОЛ" onClose={close}>
      <TestPreview screen test={test} blank={sample} duration={data.duration} blind={options.blind}
        advanceMs={options.auto ? options.delay * 100 : null} onClose={close}
        message={options.messageOn ? options.message : ''} result={options.result} completionText={options.completionText} />
    </PreviewSheet>
  );
}

export default function SmolSettings({ onBack }: { onBack: () => void }) {
  const [tab, setTab] = useState(0);
  const [draft, setDraft] = useState(loadOptions);
  const [saved, setSaved] = useState(draft);
  const [status, setStatus] = useState('');
  const [preview, setPreview] = useState(false);
  const completion = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (!status) return;
    const timeout = window.setTimeout(() => setStatus(''), 2400);
    return () => window.clearTimeout(timeout);
  }, [status]);

  const change = (patch: Partial<Options>) => {
    setDraft({ ...draft, ...patch });
    setStatus('');
  };
  const time = (draft.delay / 10).toFixed(1).replace('.', ',') + ' с';
  const validate = () => {
    if (needsCompletionText(draft)) {
      setTab(3);
      setStatus('Введите текст завершения');
    } else if (draft.messageOn && !draft.message.trim()) {
      setTab(2);
      setStatus('Введите сообщение или отключите его');
    } else return true;
    return false;
  };
  function save() {
    if (!validate()) return;
    try {
      localStorage.setItem(key, JSON.stringify(draft));
      setSaved(draft);
      setStatus('Настройки прототипа сохранены');
    } catch { setStatus('Не удалось сохранить в этом браузере'); }
  }

  function toggle(field: 'blind' | 'shuffle' | 'saveBlank' | 'messageOn', title: string, hint: string) {
    return (
      <button type="button" className="smol-row" role="switch" aria-checked={draft[field]}
        aria-label={title} onClick={() => change({ [field]: !draft[field] })}>
        <span><strong>{title}</strong><small>{hint}</small></span><i aria-hidden="true" />
      </button>
    );
  }
  function editor(field: 'message' | 'completionText', label: string) {
    return (
      <label className="smol-editor">
        <textarea value={draft[field]} maxLength={MESSAGE_LIMIT} rows={6} aria-label={label}
          ref={field === 'completionText' ? completion : undefined}
          placeholder={label} onChange={event => change({ [field]: event.target.value })} />
        <small>{draft[field].length} / {MESSAGE_LIMIT}</small>
      </label>
    );
  }

  return (
    <main className="smol-stage" aria-label="Прототип настроек СМОЛ">
      <div className="smol-nav" role="group" aria-label="Разделы настроек" style={{ '--tab': tab } as CSSProperties}>
        {tabs.map(([label, icon], index) => (
          <button type="button" key={label} aria-label={label} title={label} aria-pressed={tab === index}
            onClick={() => { setTab(index); setStatus(''); }}>
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">{icon}</svg>
          </button>
        ))}
      </div>
      <section className="smol-panel">
        <header>
          <button type="button" aria-label="Вернуться в библиотеку" onClick={onBack}><Back /></button>
          <h1>СМОЛ</h1>
          <span>{data.questions} вопрос · {data.duration}</span>
        </header>
        <div className="smol-content" key={tab} role="region" aria-label={tabs[tab][0]}>
          {tab === 0 && <>
            {toggle('blind', 'Слепое тестирование', 'Скрыть от клиента название и цель методики.')}
            {toggle('shuffle', 'Перемешать вопросы', 'Показывать утверждения в случайном порядке.')}
            {toggle('saveBlank', 'Сохранить бланк', 'Оставить ответы клиента для разбора на консультации.')}
            <div className="smol-timing">
              <label htmlFor="smol-delay"><strong>Пауза после ответа</strong><output>{draft.auto ? time : 'Выкл.'}</output></label>
              <input id="smol-delay" type="range" min="1" max="10" value={draft.delay} aria-valuetext={time}
                disabled={!draft.auto} style={{ '--progress': (draft.delay - 1) / 9 * 100 + '%' } as CSSProperties}
                onChange={event => change({ delay: event.target.valueAsNumber })} />
              <label className="smol-auto">
                <input type="checkbox" checked={draft.auto} onChange={event => change({ auto: event.target.checked })} />
                Автопереход к следующему вопросу
              </label>
            </div>
          </>}
          {tab === 1 && <>
            <h2>Форма бланка</h2>
            <p>Выберите форму для подсчёта баллов по шкалам СМОЛ.</p>
            {forms.map(form => (
              <label className="smol-row" key={form}>
                <strong>{form}</strong>
                <input type="radio" name="form" checked={draft.form === form} onChange={() => change({ form })} />
              </label>
            ))}
          </>}
          {tab === 2 && <>
            {toggle('messageOn', 'Сообщение клиенту', 'Показать перед инструкцией к тесту.')}
            {draft.messageOn && <>
              {editor('message', 'Введите сообщение')}
              <button type="button" className="smol-restore" onClick={() => change({ message: data.message })}>Вернуть исходный текст</button>
            </>}
          </>}
          {tab === 3 && <>
            <h2>После прохождения</h2>
            {RESULT_MODES.map(({ id, title }) => (
              <label className="smol-row" key={id}>
                <span><strong>{title}</strong><small>{resultHint[id]}</small></span>
                <input type="radio" name="result" checked={draft.result === id} onChange={() => {
                  change({ result: id });
                  if (id === 'custom') requestAnimationFrame(() => completion.current?.scrollIntoView({ block: 'nearest' }));
                }} />
              </label>
            ))}
            {draft.result === 'custom' && editor('completionText', 'Текст завершения')}
          </>}
        </div>
        <footer>
          {status && <span role="status">{status}</span>}
          <button type="button" title="Отменить изменения" aria-label="Отменить изменения" disabled={draft === saved}
            onClick={() => { setDraft(saved); setStatus('Изменения отменены'); }}><Reset /></button>
          <button type="button" onClick={() => { if (validate()) { setStatus(''); setPreview(true); } }}>Просмотр</button>
          <button type="button" onClick={save}>Сохранить</button>
        </footer>
      </section>
      {preview && <Preview options={draft} close={() => setPreview(false)} />}
    </main>
  );
}
