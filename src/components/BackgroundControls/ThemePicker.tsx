import { Button } from '../Controls/Button';
import { useId, useSyncExternalStore } from 'react';
import { getTheme, selectTheme, subscribeTheme, type Theme } from '../../utils/appearance';
import { IconCheck } from '../Profile/ProfileIcons';
import './ThemePicker.css';

const modes = [
  ['light', 'Светлая'],
  ['night', 'Ночная'],
  ['system', 'Как в системе'],
] as const;

function Landscape({ mode }: { mode: Theme }) {
  const id = useId();
  return (
    <svg viewBox="0 0 112 88" aria-hidden="true" className="theme-picker__sky">
      <defs>
        <linearGradient id={id} x2="0" y2="1">
          <stop stopColor="#73bcff" /><stop offset=".7" stopColor="#fff3cd" />
        </linearGradient>
        <linearGradient id={id + 'night'} x2="0" y2="1">
          <stop stopColor="#13224d" /><stop offset=".7" stopColor="#6967cd" />
        </linearGradient>
        <clipPath id={id + 'split'}><path d="M66 0h46v88H46Z" /></clipPath>
        <path id={id + 'hill'} d="M0 56Q10 51 24 56T56 53T88 49L112 40V88H0Z" />
        <path id={id + 'ridge'} d="M0 48Q24 47 54 62T112 58V88H0Z" />
        <path id={id + 'near'} d="M0 74Q23 77 58 66T112 61V88H0Z" />
      </defs>
      {mode !== 'night' && (
        <g>
          <rect width="112" height="88" fill={`url(#${id})`} />
          <circle cx="34" cy="31" r="13" fill="#ffcc58" />
          <path d="M0 38h45q-4-5-13-4-7-13-15-3Q9 28 0 34Z" fill="#fff" opacity=".8" />
          <use href={'#' + id + 'hill'} fill="#7fbada" />
          <use href={'#' + id + 'ridge'} fill="#4898d5" />
          <use href={'#' + id + 'near'} fill="#2a72be" />
        </g>
      )}
      {mode !== 'light' && (
        <g clipPath={mode === 'system' ? `url(#${id}split)` : undefined}>
          <rect width="112" height="88" fill={`url(#${id}night)`} />
          <path d="M83 14a14 14 0 1 0 10 21A16 16 0 0 1 83 14Z" fill="#fff3ce" />
          <path d="M35 17l1 4 4 1-4 1-1 4-1-4-4-1 4-1zM101 8l1 3 3 1-3 1-1 3-1-3-3-1 3-1z" fill="#f3f5ff" />
          <g fill="#c6e1ff">
            <circle cx="14" cy="33" r="1.4" /><circle cx="56" cy="15" r="1" />
            <circle cx="55" cy="39" r="1.5" /><circle cx="99" cy="28" r="1" />
          </g>
          <use href={'#' + id + 'hill'} fill="#474e9a" />
          <use href={'#' + id + 'ridge'} fill="#303770" />
          <use href={'#' + id + 'near'} fill="#17254c" />
        </g>
      )}
    </svg>
  );
}

export function ThemePicker() {
  const current = useSyncExternalStore(subscribeTheme, getTheme);
  return (
    <div role="group" aria-label="Тема приложения" className="theme-picker">
      {modes.map(([mode, label]) => (
        <Button key={mode} aria-pressed={mode === current} onClick={() => selectTheme(mode)}>
          <span>
            <Landscape mode={mode} />
            {mode === current && <i aria-hidden="true"><IconCheck /></i>}
          </span>
          {label}
        </Button>
      ))}
    </div>
  );
}
