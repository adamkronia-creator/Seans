const paths = {
  arrow: 'M4 12h16m-7-7 7 7-7 7',
  back: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  up: 'M6 18 18 6M6 6h12v12',
  close: 'M6 6l12 12M6 18 18 6',
  check: 'M4 12l5 5L20 6',
  info: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 16v-5m0-4v.4',
  clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  form: 'M8 5H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 3h6v4H9zM8 12h8m-8 4h6',
  mark: 'M6 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16l-6-4z',
  shuffle: 'M3 6h2c6 0 7 12 13 12h3m-3-3 3 3-3 3M3 18h2q2 0 4-2.7M15 8q1-2 3-2h3m-3-3 3 3-3 3',
  auto: 'M4 6l6 6-6 6m8-12 6 6-6 6',
  print: 'M6 8V3h12v5M6 17H3V8h18v9h-3M6 14h12v7H6zM17 11h1',
  reset: 'M3 4v6h6M3 10a9 9 0 1 1 1 7',
  shield: 'M4 5l8-3 8 3v6q0 7-8 11-8-4-8-11ZM8 12l3 3 5-6',
};

export function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[name]} />
    </svg>
  );
}

export function Paper({ chart = false }: { chart?: boolean }) {
  return (
    <svg aria-hidden="true" width="68" height="56" viewBox="0 0 68 56">
      <g transform="rotate(-10 34 32)">
        <rect x="7" y="6" width="43" height="48" rx="7" fill={chart ? '#67cebe' : '#7fb5ff'}/>
        <rect x="7" y="14" width="43" height="40" rx="7" fill={chart ? '#289987' : '#347cdf'}/>
      </g>
      <g transform="rotate(7 34 32)">
        <rect x="16" y="5" width="43" height="48" rx="7" fill="#fff" stroke={chart ? '#beded9' : '#c1d7f6'} />
        {chart ? (
          <g fill="#4ab7a7">
            <path d="M23 32h6v12h-6zm9-5h6v17h-6zm9 4h6v13h-6zm9-9h5v22h-5z"/>
            <path d="M24 25l10-7 9 5 10-10" fill="none" stroke="#ff9867" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>
          </g>
        ) : [17, 28, 39].map(y => (
          <g key={y} transform={`translate(23 ${y})`} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" fill="none">
            <path d="M0 0l2 2 4-5" stroke="#3882ed"/><path d="M12 0h15" stroke="#a3c4f0"/>
          </g>
        ))}
      </g>
    </svg>
  );
}
