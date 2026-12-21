import { useId } from 'react';
import './PassSymbol.css';

const cup = 'M5 12C5.7 22 9.9 28 18 28S30.3 22 31 12';

/** Древко стрелки становится краем чаши. Уровень меняется внутри неподвижного контура. */
export function PassSymbol({ progress, complete }: { progress?: number; complete: boolean }) {
  const clip = useId();
  const level = Math.min(1, Math.max(0, progress ?? 0));
  return (
    <svg className="pass-symbol" data-phase={complete ? 'done' : progress === undefined ? 'start' : 'fill'}
      viewBox="0 0 36 36" fill="none" stroke="currentColor" strokeWidth="2.2"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <defs>
        <clipPath id={clip}><path d={cup} /></clipPath>
      </defs>
      <g className="pass-symbol__cup">
        <path className="pass-symbol__rim" d="M5 12H31" />
        <path className="pass-symbol__head" d="M22 9L31 18L22 27" />
        <g className="pass-symbol__body">
          <g clipPath={`url(#${clip})`} stroke="none" fill="currentColor">
            <path d={cup} opacity=".1" />
            <g className="pass-symbol__level" style={{ transform: `translateY(${level ? 28 - 16 * level : 30}px)` }}>
              <path className="pass-symbol__wave" fillOpacity=".85"
                d="M-23 0Q-16 -2.6 -9 0T5 0T19 0T33 0T47 0T61 0V20H-23Z" />
              <circle cx="14" cy="5" r="1.25" fill="var(--accent-gradient-to)" opacity=".56" />
              <circle cx="21" cy="9" r="1.6" fill="var(--accent-gradient-to)" opacity=".5" />
            </g>
          </g>
          <path d={cup} />
          <path d="M13.5 31.5H22.5" />
          <g stroke="none" fill="currentColor">
            <path className="pass-symbol__spark" d="M19.5 1C20.3 4.7 20.8 5.2 24.5 6C20.8 6.8 20.3 7.3 19.5 11C18.7 7.3 18.2 6.8 14.5 6C18.2 5.2 18.7 4.7 19.5 1Z" />
            <circle className="pass-symbol__bubble" cx="11" cy="7" r="1.65" />
            <circle className="pass-symbol__bubble" cx="27" cy="6" r="1.2" />
          </g>
        </g>
      </g>
      <path className="pass-symbol__check" d="M7.5 19.5L14 26L29 10" pathLength="1" strokeWidth="3" />
    </svg>
  );
}
