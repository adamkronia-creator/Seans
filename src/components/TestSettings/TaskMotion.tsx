import Check from '../../assets/icons/solar/check.svg?react';
import { Collapse } from '../Collapse/Collapse';
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { reducedMotion } from '../../utils/swipe';
import { getTaskVariant } from '../../data/taskVariants';
import { findLibraryTask } from '../../data/library';
import type { TaskValues } from '../../data/taskValues';
import './TaskMotion.css';

export const Exercise = createContext<{ id: string; values: TaskValues; saved?: boolean } | null>(null);
export const baseExercise = (id: string) => getTaskVariant(id)?.baseId ?? id;

export function tap() {
  if (!reducedMotion() && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(8);
}

// The same scroll surface is used in the client view and phone preview.
export function useExerciseMotion(ref: RefObject<HTMLDivElement>, step: string, at: number, resume?: number) {
  const prior = useRef(at);
  const initial = useRef({ step, resume });
  const panel = useRef(resume ?? 0);
  useLayoutEffect(() => {
    const host = ref.current;
    if (!host) return;
    const page = host.closest('.task-document');
    const paper = page?.querySelector<HTMLElement>(':scope > .test-wallpaper');
    const next = page?.querySelector<HTMLElement>(':scope > .test-pass__cta .task-pass__buttons .test-settings__cta-button');
    const direction = at < prior.current ? -1 : 1;
    if (at !== prior.current) tap();
    prior.current = at;
    const panels = () => Array.from(host.querySelectorAll<HTMLElement>('.tf-entry-panel'));
    if (initial.current.step !== step) {
      initial.current = { step, resume: undefined };
      panel.current = 0;
    }
    const restored = initial.current.resume !== undefined ? panels()[initial.current.resume] : undefined;
    if (restored) {
      host.scrollTop = restored.getBoundingClientRect().top - panels()[0].getBoundingClientRect().top;
      if (!reducedMotion()) restored.animate([
        { boxShadow: '0 0 0 3px color-mix(in srgb,var(--text-link) 40%,transparent)' },
        { boxShadow: '0 0 0 0 transparent' },
      ], { duration: 1250, easing: 'ease-out' });
    }
    if (!reducedMotion() && !restored) {
      host.animate([{ opacity: .25, transform: 'translateX(' + direction * 8 + '%)' }, { opacity: 1, transform: 'none' }],
        { duration: 320, easing: 'cubic-bezier(.18,.8,.24,1)' });
      paper?.animate([{ translate: direction * 10 + 'px 0' }, { translate: '0 0' }], { duration: 360, easing: 'ease-out' });
    }
    let timer = 0;
    let pulsed = false;
    function remember(event: Event) {
      const target = event.target as HTMLElement;
      const block = target.closest<HTMLElement>('.tf-entry-panel');
      if (block) panel.current = panels().indexOf(block);
      if (event.type === 'input' && target.matches('input[type=radio]')) tap();
      const chip = event.type === 'click' && target.closest('.tf-chip[aria-pressed]');
      if (chip) tap();
      if ((!chip && event.type !== 'input') || !next || reducedMotion()) return;
      clearTimeout(timer);
      if (pulsed || (chip ? chip.getAttribute('aria-pressed') === 'true' : !target.matches('input:not([type=radio]),textarea,:checked'))) return;
      if (target instanceof HTMLTextAreaElement && !target.value.trim()) return;
      timer = window.setTimeout(() => {
        pulsed = true;
        next.animate([{ scale: '1' }, { scale: '1.035' }, { scale: '1' }], { duration: 480, easing: 'ease-in-out' });
      }, 750);
    }
    const drift = () => {
      if (paper) paper.style.setProperty('--drift', (reducedMotion() ? 0 : -20 * Math.tanh(host.scrollTop / 700)) + 'px');
    };
    drift();
    host.addEventListener('scroll', drift, { passive: true });
    host.addEventListener('input', remember, true);
    host.addEventListener('click', remember, true);
    host.addEventListener('focusin', remember);
    host.addEventListener('pointerdown', remember);
    return () => {
      clearTimeout(timer);
      paper?.style.removeProperty('--drift');
      host.removeEventListener('scroll', drift);
      host.removeEventListener('input', remember, true);
      host.removeEventListener('click', remember, true);
      host.removeEventListener('focusin', remember);
      host.removeEventListener('pointerdown', remember);
    };
  }, [ref, step, at]);
  return panel;
}

export function SmerTrail({ index }: { index: number }) {
  return <div className="smer-trail" aria-hidden="true">
    {Array.from('СМЭР', (letter, i) => <span key={letter} data-lit={i <= index}>{letter}</span>)}
  </div>;
}

// An explicit clock time in the existing free-form answer is optional.
export function DeferredThought({ value, children, enabled }: { value: string; children: ReactNode; enabled: boolean }) {
  return enabled ? <TimedThought value={value}>{children}</TimedThought> : <>{children}</>;
}

function TimedThought({ value, children }: { value: string; children: ReactNode }) {
  const exercise = useContext(Exercise);
  const [editing, setEditing] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const time = exercise?.values.text.when?.match(/(?:^|\D)([01]?\d|2[0-3]):([0-5]\d)(?!\d)/);
  const label = time && time[1] + ':' + time[2];
  function deadline() {
    if (!time) return 0;
    const due = new Date();
    due.setHours(+time[1], +time[2], 0, 0);
    return +due > Date.now() ? +due : 0;
  }
  const [until, setUntil] = useState(() => value.trim() ? deadline() : 0);
  useEffect(() => {
    if (!until) return;
    const wake = () => { if (Date.now() >= until) setUntil(0); };
    const timer = window.setTimeout(wake, Math.max(0, until - Date.now()));
    document.addEventListener('visibilitychange', wake);
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', wake); };
  }, [until]);
  useEffect(() => { if (!editing && value.trim()) setUntil(deadline()); }, [label]);
  const folded = until > 0 && !editing;
  return <div ref={wrap} className="thought-wrap" onBlur={event => {
    if (event.currentTarget.contains(event.relatedTarget) || !value.trim() || !time) return;
    setEditing(false);
    setUntil(deadline());
  }}>
    {folded && <button className="thought-pill" type="button" onClick={() => {
      setEditing(true);
      requestAnimationFrame(() => wrap.current?.querySelector('textarea')?.focus());
    }}>До {label} · Открыть запись</button>}
    <Collapse open={!folded}>{children}</Collapse>
  </div>;
}

export function ExerciseFinish({ id, values }: { id: string; values: TaskValues }) {
  const base = baseExercise(id);
  const task = findLibraryTask(base);
  const { text } = values;
  const lines = base === 'choice' ? [text.d1, text.d2, text.d3] : [];
  return <div className="exercise-finish">
    <div className="finish-art" aria-hidden="true">
      {base === 'self-compassion' ? (
        <svg viewBox="0 0 120 110" className="letter-fold">
          <rect x="10" y="34" width="100" height="68" rx="9" fill="#4886d5" />
          <g className="letter-sheet">
            <rect x="21" y="6" width="78" height="82" rx="6" fill="#fff9ed" stroke="#efcf9b" />
            <path d="M34 22H85M34 31H65M34 40H75" stroke="#d3ac83" strokeWidth="3" strokeLinecap="round" />
          </g>
          <path d="M10 40L60 75L110 40V94Q110 102 101 102H19Q10 102 10 94Z" fill="#86c8ff"/>
          <path d="M12 98L60 60L108 98Q106 102 100 102H20Q14 102 12 98" fill="#71b4f7" />
          <path className="letter-flap" d="M10 38Q10 34 17 34H103Q110 34 110 38L66 74Q60 80 54 74Z" fill="#a5daff"/>
          <path className="letter-seal" d="M60 83C35 67 54 58 60 68C66 58 85 67 60 83" fill="#fa637c"/>
        </svg>
      ) : task && <img src={task.icon} alt="" />}
      <span aria-hidden="true"><Check /></span>
    </div>
    {lines.some(Boolean) && <ol className="finish-choices">{lines.map((line, i) => line?.trim() && <li key={i} value={i + 1}>{line}</li>)}</ol>}
  </div>;
}

export function PredictionReview({ values }: { values: TaskValues }) {
  const { rule, observations } = values.text;
  const prediction = values.percent.prediction;
  if (!observations?.trim() || (!rule?.trim() && prediction === undefined)) return null;
  return <div className="prediction-review">
    <div><strong>Прогноз{prediction !== undefined && ' · ' + Math.round(prediction / 10) + '/10'}</strong>{rule}</div>
    <div><strong>Что произошло</strong>{observations}</div>
  </div>;
}
