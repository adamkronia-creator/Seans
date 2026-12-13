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
              <span className="completion__picture" aria-hidden="true">
                <svg viewBox="0 0 96 48" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
                  {form === 'Мужская' ? <>
                    <circle cx="43" cy="29" r="13" />
                    <path d="M52 20 67 5M54 5h13v13" />
                  </> : <>
                    <circle cx="48" cy="17" r="13" />
                    <path d="M48 30v14M40 37h16" />
                  </>}
                </svg>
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
