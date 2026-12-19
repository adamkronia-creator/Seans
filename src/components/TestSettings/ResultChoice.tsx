import { useEffect, useId, useRef, useState } from 'react';
import { RESULT_MODES, type ResultMode } from '../../data/resultMode';
import { MESSAGE_LIMIT } from '../../data/testSettings';
import { reducedMotion } from '../../utils/swipe';
import { Collapse } from '../Collapse/Collapse';
import { OptionHelp } from '../OptionHelp/OptionHelp';
import { useHelpTest } from '../OptionHelp/HelpScenes';
import { DiaryAnswer } from './DiaryAnswer';
import { FormPanel } from './FormPanel';
import { formatTestForm } from './FormMenu';
import './ResultChoice.css';

function Miniature({ mode }: { mode: ResultMode }) {
  const gradient = useId();
  const paint = `url(#${gradient})`;
  return (
    <svg viewBox="0 0 96 60" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <defs>
        <linearGradient id={gradient} x1="0" x2="1" y1="0" y2="1">
          <stop stopColor="var(--art-light)" />
          <stop offset="1" stopColor="var(--art-ink)" />
        </linearGradient>
      </defs>
      <circle cx="45" cy="30" r="28" fill="var(--art-light)" opacity=".34" />
      {mode === 'thanks' && (
        <g transform="rotate(-7 46 32)">
          <path d="M18 25 43 7q3-2 6 0l25 18v22q0 6-6 6H24q-6 0-6-6Z" fill="#d53e68" />
          <rect x="25" y="12" width="42" height="36" rx="4" fill="white" />
          <path d="M46 35c-3-3-11-7-11-13 0-6 8-8 11-2 3-6 11-4 11 2 0 6-8 10-11 13" fill={paint} />
          <path d="M18 25 48 43 74 25v22q0 6-6 6H24q-6 0-6-6Z" fill="#ffa1ab" />
          <path d="m19 50 24-15q3-2 6 0l24 15q-1 3-5 3H24q-4 0-5-3" fill={paint} />
          <path d="m73 6 2 6 6 2-6 2-2 6-2-6-6-2 6-2Z" fill="#ffb332" />
        </g>
      )}
      {mode === 'score' && (
        <>
          <rect x="16" y="9" width="55" height="43" rx="8" fill="white" stroke="#abd6fa" strokeWidth="2" />
          <path d="M24 18h14" stroke="#86bcec" strokeWidth="4" />
          <rect x="24" y="32" width="9" height="12" rx="2" fill="#73d9cf" />
          <rect x="38" y="24" width="9" height="20" rx="2" fill="#68bdfa" />
          <rect x="52" y="16" width="9" height="28" rx="2" fill={paint} />
          <circle cx="68" cy="42" r="14" fill="#ffb335" stroke="white" strokeWidth="2" />
          <path d="m68 33 2.8 5.8 6.2.9-4.5 4.4 1 6.2-5.5-3-5.5 3 1-6.2-4.5-4.4 6.2-.9Z" fill="#fffae1" />
        </>
      )}
      {mode === 'full' && (
        <>
          <g transform="rotate(-8 40 30)">
            <rect x="20" y="6" width="42" height="50" rx="6" fill={paint} />
            <rect x="24" y="10" width="34" height="42" rx="3" fill="white" />
            <rect x="32" y="3" width="18" height="10" rx="4" fill="#357e8a" />
            <path d="M30 21h21M30 29h15M30 37h13M30 45h11" stroke="#9ddbd4" strokeWidth="3" />
          </g>
          <path d="m68 43 11 11" stroke="#27587c" strokeWidth="7" />
          <circle cx="60" cy="35" r="15" fill="white" />
          <circle cx="60" cy="35" r="12" fill={paint} />
          <path d="m54 35 4 4 8-9" stroke="white" strokeWidth="3.5" />
        </>
      )}
      {mode === 'custom' && (
        <>
          <path d="M28 8h32q11 0 11 11v13q0 11-11 11H39L23 53l2-10q-9-2-9-11V19Q16 8 28 8" fill={paint} />
          <path d="M27 21h28M27 30h18" stroke="white" strokeWidth="4" />
          <g transform="rotate(39 65 34)">
            <rect x="57" y="10" width="16" height="39" rx="4" fill="#ffcd5a" />
            <path d="M57 18v-5q0-4 4-4h8q4 0 4 4v5" fill="#fa849b" />
            <path d="M57 18h16v4H57Z" fill="white" />
            <path d="M68 22h5v24h-5Z" fill="#f3a12f" />
            <path d="M57 46h16l-8 12Z" fill="#ffe5bf" />
            <path d="m62 53 3 5 3-5Z" fill="#483968" />
          </g>
        </>
      )}
    </svg>
  );
}

interface ResultChoiceProps {
  value: ResultMode;
  text: string;
  onChange: (mode: ResultMode) => void;
  onText: (text: string) => void;
  locked?: boolean;
  canScore?: boolean;
  task?: boolean;
  stateStyle?: boolean;
}

export function ResultChoice({ value, text, onChange, onText, locked, canScore, task, stateStyle }: ResultChoiceProps) {
  const name = useId();
  const help = useHelpTest();
  const custom = value === 'custom';
  const editor = useRef<HTMLDivElement>(null);

  // Нижние кнопки не должны перекрывать поле после раскрытия панели.
  useEffect(() => {
    const field = editor.current;
    if (!custom || locked || !field) return;
    let cancelled = false;
    const animations = field.closest('.collapse')?.getAnimations() ?? [];
    Promise.allSettled(animations.map(a => a.finished)).then(() => {
      if (!cancelled) field.scrollIntoView({
        block: 'nearest',
        behavior: reducedMotion() ? 'instant' : 'smooth',
      });
    });
    return () => { cancelled = true; };
  }, [custom, locked]);

  return (
    <FormPanel title="Завершение" diary className={stateStyle ? "task-settings__panel completion tf-entry-panel--state" : "task-settings__panel completion"}
      action={!stateStyle && help?.blank && <OptionHelp id="result" text="Помощь" />}>
      {() => (
        <div>
          <div className={stateStyle ? "blank-answers" : "completion__options"} role="radiogroup" aria-label="Завершение">
            {RESULT_MODES.filter(({ id }) => !task || id === 'thanks' || id === 'custom').map(({ id, title }) => (
              <label className={stateStyle ? "blank-answer" : "completion__option"} key={id}>
                <input className={stateStyle ? "blank-answer__input" : undefined} type="radio" name={name} value={id} checked={value === id}
                  disabled={locked || (!canScore && (id === 'score' || id === 'full'))}
                  onChange={() => onChange(id)} />
                {stateStyle && <span className="blank-answer__radio" aria-hidden="true" />}
                <span className={stateStyle ? "test-feed__art" : "completion__picture"} data-mode={id} aria-hidden="true">
                  <Miniature mode={id} />
                  {!stateStyle && <span className="completion__radio" />}
                </span>
                {title}
              </label>
            ))}
          </div>
          <Collapse open={custom} className="completion__reveal">
            <div ref={editor} className="completion__editor">
              <DiaryAnswer id={name + '-text'} label="Сообщение после завершения"
                placeholder={task ? "Что увидит клиент после задания?" : "Что увидит клиент после теста?"} rows={2} limit={MESSAGE_LIMIT}
                readOnly={locked || !custom} value={text} onChange={onText} />
            </div>
          </Collapse>
        </div>
      )}
    </FormPanel>
  );
}

export function TaskResultChoice({ text, locked, onChange }: {
  text?: string;
  locked?: boolean;
  onChange: (text: string | undefined) => void;
}) {
  const [draft, setDraft] = useState('');
  return (
    <ResultChoice task locked={locked} value={text === undefined ? 'thanks' : 'custom'}
      text={text ?? draft} onText={onChange} onChange={(mode) => {
        if (mode === 'thanks') setDraft(text ?? '');
        onChange(mode === 'custom' ? draft : undefined);
      }} />
  );
}

function FormPortrait({ female }: { female: boolean }) {
  const gradient = useId();
  return (
    <svg viewBox="0 0 96 60" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={gradient} x1="0" x2="1" y1="0" y2="1">
          <stop stopColor={female ? '#c4a0ff' : '#6ed9d2'} />
          <stop offset="1" stopColor={female ? '#8351cd' : '#2574bc'} />
        </linearGradient>
      </defs>
      <g transform={female ? 'rotate(9 60 30)' : 'rotate(-8 60 30)'}>
        <rect x="39" y="6" width="38" height="48" rx="6" fill="var(--art-ink)" opacity=".34" />
        <rect x="41" y="8" width="34" height="44" rx="4" fill="white" />
        <path d="M49 17h17m-17 7h20m-20 7h15m-15 7h19" stroke="var(--art-ink)" strokeWidth="3" strokeLinecap="round" opacity=".36" />
      </g>
      <circle cx="34" cy="33" r="24" fill={female ? '#e5d6ff' : '#c1e9fa'} />
      {female ? (
        <path fill="#53334b" d="M19 41c4-8-2-26 14-27 17-2 13 17 18 26-9 10-25 10-32 1Z" />
      ) : (
        <path fill="#263951" d="M24 33c-3-7-4-17 4-17 5-4 14 2 17-1 3 4 0 7 0 7 2 3 0 9-2 11Z" />
      )}
      <path d="M16 49q3-9 18-9t18 9a24 24 0 0 1-36 0" fill={`url(#${gradient})`} />
      <path d="M30 35v7q4 6 8 0v-7" fill="#e69f76" />
      <path d={female ? 'M25 28q8-2 12-8 2 5 6 7v4a9 10 0 0 1-18 0Z' : 'M25 28l2-6q7 3 14 0l2 6v3a9 10 0 0 1-18 0Z'} fill="#ffcc9f" />
      <path d="M30 30v1m8-1v1" stroke="#43283a" strokeWidth="2" strokeLinecap="round" />
      <path d="M32 35q2 2 4 0" stroke="#a64e47" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="66" cy="43" r="13" fill={`url(#${gradient})`} stroke="white" strokeWidth="2" />
      <g stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        {female ? <>
          <circle cx="66" cy="40" r="4.5" />
          <path d="M66 45v6m-3-3h6" />
        </> : <>
          <circle cx="63.5" cy="45.5" r="4.5" />
          <path d="m67 42 5-5h-5m5 0v5" />
        </>}
      </g>
    </svg>
  );
}

export function FormChoice({ forms, value, locked, onChange, stateStyle }: {
  forms?: string[];
  stateStyle?: boolean;
  value: string;
  locked?: boolean;
  onChange: (form: string) => void;
}) {
  const name = useId();
  if (!forms || forms.length < 2) return null;
  return (
    <FormPanel title="Форма бланка" diary className={stateStyle ? "task-settings__panel tf-entry-panel--state" : "task-settings__panel"}>
      {() => (
        <div className={stateStyle ? "blank-answers" : "completion__options"} role="radiogroup" aria-label="Форма бланка">
          {forms.map(form => (
            <label key={form} className={stateStyle ? "blank-answer" : "completion__option"}>
              <input className={stateStyle ? "blank-answer__input" : undefined} type="radio" name={name} value={form} checked={value === form}
                disabled={locked} onChange={() => onChange(form)} />
              {stateStyle && <span className="blank-answer__radio" aria-hidden="true" />}
              <span className={stateStyle ? "test-feed__art form-picture" : "completion__picture form-picture"} data-female={form === 'Женская'} aria-hidden="true">
                <FormPortrait female={form === 'Женская'} />
                {!stateStyle && <span className="completion__radio" />}
              </span>
              {formatTestForm(form)}
            </label>
          ))}
        </div>
      )}
    </FormPanel>
  );
}
