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

/** Схема экрана завершения без демонстрационных баллов и текста. */
function Miniature({ mode }: { mode: ResultMode }) {
  return (
    <svg viewBox="0 0 96 48" fill="currentColor" aria-hidden="true">
      {mode === 'thanks' && (
        <>
          <circle cx="48" cy="15" r="13" />
          <path d="m42 15 4 4 8-8" fill="none" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="17" y="35" width="62" height="5" rx="2.5" opacity=".55" />
        </>
      )}
      {mode === 'score' && [0, 1, 2].map((row) => (
        <g key={row} transform={`translate(6 ${row * 15 + 5})`}>
          <rect y="2" width={[46, 35, 54][row]} height="5" rx="2.5" opacity=".48" />
          <rect x="66" width="18" height="9" rx="4.5" />
        </g>
      ))}
      {mode === 'full' && (
        <>
          <rect x="6" y="4" width="52" height="5" rx="2.5" />
          <rect x="6" y="15" width="84" height="9" rx="3" opacity=".2" />
          <rect x="6" y="15" width="56" height="9" rx="3" />
          <rect x="6" y="30" width="84" height="4" rx="2" opacity=".48" />
          <rect x="6" y="39" width="63" height="4" rx="2" opacity=".48" />
        </>
      )}
      {mode === 'custom' && (
        <>
          <path d="M22 4h52q10 0 10 10v12q0 10-10 10H33L16 44l2-9q-6-2-6-9V14Q12 4 22 4Z" opacity=".2" />
          <rect x="23" y="13" width="50" height="5" rx="2.5" />
          <rect x="23" y="23" width="34" height="5" rx="2.5" opacity=".7" />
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
}

export function ResultChoice({ value, text, onChange, onText, locked, canScore, task }: ResultChoiceProps) {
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
    <FormPanel title="Завершение" diary className="task-settings__panel completion"
      action={help?.blank && <OptionHelp id="result" text="Помощь" />}>
      {() => (
        <div>
          <div className="completion__options" role="radiogroup" aria-label="Завершение">
            {RESULT_MODES.filter(({ id }) => !task || id === 'thanks' || id === 'custom').map(({ id, title }) => (
              <label className="completion__option" key={id}>
                <input type="radio" name={name} value={id} checked={value === id}
                  disabled={locked || (!canScore && (id === 'score' || id === 'full'))}
                  onChange={() => onChange(id)} />
                <span className="completion__picture" aria-hidden="true">
                  <Miniature mode={id} />
                  <span className="completion__radio" />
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
        <rect x="39" y="6" width="38" height="48" rx="6" fill="var(--form-ink)" opacity=".34" />
        <rect x="41" y="8" width="34" height="44" rx="4" fill="white" />
        <path d="M49 17h17m-17 7h20m-20 7h15m-15 7h19" stroke="var(--form-ink)" strokeWidth="3" strokeLinecap="round" opacity=".36" />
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

export function FormChoice({ forms, value, locked, onChange }: {
  forms?: string[];
  value: string;
  locked?: boolean;
  onChange: (form: string) => void;
}) {
  const name = useId();
  if (!forms || forms.length < 2) return null;
  return (
    <FormPanel title="Форма бланка" diary className="task-settings__panel">
      {() => (
        <div className="completion__options" role="radiogroup" aria-label="Форма бланка">
          {forms.map(form => (
            <label key={form} className="completion__option">
              <input type="radio" name={name} value={form} checked={value === form}
                disabled={locked} onChange={() => onChange(form)} />
              <span className="completion__picture form-picture" data-female={form === 'Женская'} aria-hidden="true">
                <FormPortrait female={form === 'Женская'} />
                <span className="completion__radio" />
              </span>
              {formatTestForm(form)}
            </label>
          ))}
        </div>
      )}
    </FormPanel>
  );
}
