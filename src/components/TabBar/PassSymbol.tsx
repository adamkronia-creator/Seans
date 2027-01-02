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
              <path fillOpacity=".85"
                d="M5 0Q12 -2.6 19 0T33 0V20H5Z" />
              <circle cx="14" cy="5" r="1.25" fill="var(--accent-gradient-to)" opacity=".56" />
              <circle cx="21" cy="9" r="1.6" fill="var(--accent-gradient-to)" opacity=".5" />
            </g>
          </g>
          <path d={cup} />
          <path d="M13.5 31.5H22.5" />
        </g>
      </g>
      <path className="pass-symbol__check" d="M7.5 19.5L14 26L29 10" pathLength="1" strokeWidth="3" />
    </svg>
  );
}
