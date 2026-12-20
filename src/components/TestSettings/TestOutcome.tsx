import { CompletionCheck } from './TestMotion';
import { useEffect, useState } from 'react';
import { reducedMotion } from '../../utils/swipe';
import { useRevealOnce } from '../../utils/useRevealOnce';
import type { ResultMode } from '../../data/resultMode';

export function useAnimatedScore(score: number, visible: boolean) {
  const [fraction, setFraction] = useState(() => reducedMotion() ? 1 : 0);
  useEffect(() => {
    if (!visible) return;
    if (reducedMotion()) { setFraction(1); return; }
    const start = performance.now();
    let frame = 0;
    const update = (now: number) => {
      const t = Math.min(1, Math.max(0, now - start) / 800);
      setFraction(1 - (1 - t) ** 3);
      if (t < 1) frame = requestAnimationFrame(update);
    };
    frame = requestAnimationFrame(update);
    return () => cancelAnimationFrame(frame);
  }, [visible]);
  return fraction * score;
}

export function ScoreCount({ score }: { score: number }) {
  const [ref, visible] = useRevealOnce<HTMLSpanElement>();
  const current = useAnimatedScore(score, visible);
  const number = Number.isInteger(score) ? Math.round(current) : Math.round(current * 100) / 100;
  return <span ref={ref} aria-label={String(score).replace('.', ',')}>{String(number).replace('.', ',')}</span>;
}

export function OutcomeArt({ mode }: { mode: ResultMode }) {
  return <div className="outcome-figure"><svg className="outcome-art" aria-hidden="true" viewBox="0 0 96 88" fill="none" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="48" cy="44" r="40" fill="currentColor" opacity=".09" />
    {mode === 'thanks' && <>
      <g className="outcome-stars" stroke="#f8a72d" strokeWidth="3">
        <path d="M16 19v10m-5-5h10M79 9v14m-7-7h14M80 61v8m-4-4h8"/>
      </g>
      <path className="outcome-heart" d="M48 69C42 64 19 50 19 35C19 18 39 15 48 29C57 15 77 18 77 35C77 50 54 64 48 69" fill="#fc6487"/>
      <path d="M28 34q1-6 7-6" stroke="white" opacity=".85" strokeWidth="4"/>
    </>}
    {mode === 'score' && <>
      {[28, 46, 64].map((x, i) => <rect className="outcome-bar" key={x} x={x - 5} y={45 - i * 12}
        width="13" height={20 + i * 12} rx="6" fill={['#52cdb1', '#63bafe', '#398ef7'][i]} style={{ animationDelay: 100 * i + 'ms' }} />)}
    </>}
    {mode === 'full' && <g className="outcome-paper">
      <rect x="22" y="12" width="52" height="66" rx="8" fill="#69b7ff" />
      <rect x="27" y="8" width="48" height="66" rx="8" fill="white" stroke="#45a0fa" strokeWidth="2" />
      <path className="outcome-lines" d="M37 24h18M37 36h28M37 47h28M37 58h14" stroke="#4199ec" strokeWidth="4" pathLength="100" />
    </g>}
    {mode === 'custom' && <>
      <path d="M13 38L44 14Q48 11 52 14L83 38V72H13Z" fill="#438dd9"/>
      <g className="outcome-note">
        <rect x="23" y="9" width="50" height="55" rx="6" fill="white" stroke="#72b4ff" strokeWidth="2"/>
        <path d="M34 22H61M34 32H54" stroke="#72b4ff" strokeWidth="4"/>
      </g>
      <path d="M13 38L48 60L83 38V68Q83 75 76 75H20Q13 75 13 68Z" fill="#86c7ff"/>
      <path d="M14 72L48 50L82 72Q81 75 76 75H20Q15 75 14 72" fill="#59a9f6"/>
    </>}
  </svg><CompletionCheck /></div>;
}
