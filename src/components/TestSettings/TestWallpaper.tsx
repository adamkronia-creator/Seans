import { memo, useId, type CSSProperties } from 'react';

// Контурные миниатюры с центром в (0, 0). Сюжеты продолжают иллюстрации обложек.
const art = {
  bookmark: 'M-10 15V-11Q-10-15-6-15H6Q10-15 10-11V15L0 8ZM-4-6H4M-4-1H1',
  compass: 'M-15 0a15 15 0 1 0 30 0a15 15 0 1 0-30 0M-8 9L-3-3L8-9L3 3ZM-3-3L3 3M0-15V-12M0 12V15M-15 0H-12M12 0H15',
  index: 'M-16-7Q-16-10-13-10H-4L0-6H13Q16-6 16-3V10Q16 13 13 13H-13Q-16 13-16 10ZM-11-10V-15H11V-6M-5 3H5M0-2V8',
  pie: 'M-2-14A14 14 0 1 0 14 2H-2ZM2-16V-2H16A14 14 0 0 0 2-16ZM-2 2L-10 11M-2 2L-13-5M-2 2L4 13',
  letter: 'M-16-11H16V11H-16ZM-16-10L0 3L16-10M-16 11L-5 0M16 11L5 0',
  clock: 'M-13 1a13 13 0 1 0 26 0a13 13 0 1 0-26 0M0-7V1L6 4M-15-9L-8-15M15-9L8-15M-8 12L-11 16M8 12L11 16',
  path: 'M-17 13Q12 10 0 4T1-8M-5-8L2-15L10-8M9 10L16 5M10 5H16V11',
  sprig: 'M-6 16Q0 5 4-10M-2 7Q1-4 14-4Q12 7-2 7ZM1 1Q-11 0-11-12Q0-10 1 1ZM3-6Q1-14 10-17Q12-8 3-6Z',
  flower: 'M-3-6C-4-18 9-17 6-5C17-11 19 3 8 3C18 12 4 18 2 7C-3 19-14 10-6 4C-19 5-15-9-5-4ZM-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
  leaf: 'M-10 10Q-21-9 12-15Q18 15-10 10ZM-14 15L6-8M-5 5L-6-4M-2 1L6 0',
  butterfly: 'M0 0C-17-24-21-1-10 2C-20 12-4 17 0 4C4 17 20 12 10 2C21-1 17-24 0 0ZM0 5V-4L-4-10M0-4L4-10M-10 2L-5 2M5 2H10',
  berry: 'M-1 4a6 6 0 1 1-12 0a6 6 0 0 1 12 0M14 7a6 6 0 1 1-12 0a6 6 0 0 1 12 0M-7-2Q1-6 1-14Q1-6 8 1M1-12Q9-16 14-10Q8-6 1-12Z',
  pot: 'M-10 2H10L7 15H-7ZM0 2V-10M0-2Q-10-1-12-10Q-2-11 0-2ZM0-7Q4-17 12-14Q10-6 0-7Z',
  window: 'M-14 12H14M-11 12V-3A11 11 0 0 1 11-3V12M0-14V12M-11-2H11M-8 7L-4 3M5 2L8 5',
  sunrise: 'M-17 5H17M-9 5a9 9 0 0 1 18 0M0-8v-5M-10-5l-4-4M10-5l4-4M-11 10H7M-2 15H3',
  swallow: 'M-17-9Q-6-9 0-2Q7-10 17-8Q8-3 4 3L7 12L0 7L-8 11L-3 2Z',
  cloud: 'M-11 8a7 7 0 1 1 1-14a10 10 0 0 1 19 1a6.6 6.6 0 1 1 2 13ZM-7 13h8M5 13h3',
  kite: 'M-11-7L0-15L11-7L0 8ZM0-15V8M-11-7H11M0 8Q-4 17 6 13T15 15',
  blocks: 'M-15 0H-1V14H-15ZM-11 5h6M-8 2v6M3 0H16V14H3ZM6 10l4-6 3 6ZM-8-4L0-16L8-4Z',
  cube: 'M0-16L14-8V8L0 16L-14 8V-8ZM-14-8L0 0L14-8M0 0V16M-4-8L0-10L4-8L0-6ZM5 4l4 2m0-4L5 8M-10 3a2 3 0 1 0 4 2a2 3 0 1 0-4-2',
  spinner: 'M0-6Q-12-18-14-9L-4 1Q-17 14-8 14L1 4Q13 17 14 8L4-1Q17-14 8-14ZM0 5V18M-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0',
  puzzle: 'M-12-11H-4C-9-21 9-21 4-11H12V-3C2-9 2 9 12 4V12H4C9 2-9 2-4 12H-12V4C-2 9-2-9-12-3Z',
  star: 'M0-14L4-5L14-4L7 3L9 13L0 8L-9 13L-7 3L-14-4L-4-5Z',
  wave: 'M-17 8C-5 4-10-11 5-11Q17-11 17 1C9-6 4 3 11 6M-14 13Q-7 9 0 13T14 13M-4 6Q-3 1 1-2',
  breeze: 'M-16-5H5a5 5 0 1 0-5-5M-9 1H12a4 4 0 1 0-3-7M-15 7H2a4 4 0 1 1-4 4',
  shell: 'M-3 12Q-22 2-13-5Q-12-13-5-11Q0-17 5-11Q13-13 13-5Q22 2 3 12ZM-5-11L-1 8M5-11L1 8M-13-5L-4 9M13-5L4 9',
  sail: 'M-16 6H16L10 13H-10ZM1-16V3H-13ZM5-10L13 3H5Z',
  sun: 'M-8 0a8 8 0 1 0 16 0a8 8 0 1 0-16 0M-15 0h3M12 0h3M0-15v3M0 12v3M-11-11l3 3M8 8l3 3M-11 11l3-3M8-8l3-3',
  hills: 'M-17 11L-4-11L3 1L9-6L18 11ZM-10-1L-5 0L-3-3L1-2M3 1L-3 11M5-12a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
  pine: 'M0-16L-9-4H-5L-12 5H-7L-14 12H14L7 5H12L5-4H9ZM0 12V17',
  moon: 'M6-14A15 15 0 1 0 14 6A14 14 0 0 1 6-14ZM9-5v6M6-2h6',
  tent: 'M-17 11L-4-9L9 11ZM-4-9L5-12L18 8L9 11M-9 11L-4 1L1 11M-7-14L-4-9L-1-14',
  crane: 'M-18-6L-12-10L-5 1L-3-16L4 2L18-7L7 9L-6 8L-12-6ZM-5 1L7 9M4 2L-3 8L-5 1M-3-16L0 3',
  plane: 'M-17-1L16-13L7 14L-2 6L-9 11L-8 3ZM-8 3L16-13L-2 6L-9 11',
  boat: 'M-17 1L-9 12H9L17 1L0 8ZM-10 3L0-12L10 3M0-12V8',
  heart: 'M0 13L-14-1Q-18-13-6-12L0-6L6-12Q18-13 14-1ZM0-6V13M-14-1H14',
  diamond: 'M-16-5L-8-12H8L16-5L0 14ZM-16-5H16M-7-5L0 14L7-5L0-12L-7-5Z',
  lantern: 'M-6-10Q-6-21 0-21Q6-21 6-10M-10-7L-5-12H5L10-7ZM-8-7L-10 11H10L8-7M-10 11L-12 15H12L10 11M0 8Q-7 6 0-3Q7 6 0 8Z',
  comet: 'M6-8L10-16L12-8L19-5L12-2L10 5L6-2L-1-5ZM-16 9L-4-1M-9 13L3 3M-1 15L4 10',
  constellation: 'M-14 7L-6-7L5 1L13-11M-17 9a2 2 0 1 0 4 0a2 2 0 1 0-4 0M-10-9h8M-6-13v8M2 3a3 3 0 1 0 6 0a3 3 0 1 0-6 0M10-12h6M13-15v6',
  candle: 'M-8 0H8V14H-8ZM-13 14H13M0 0V-4M0-4Q-7-6 1-16Q9-6 0-4ZM-8 5Q-5 1-2 6T5 5L8 3',
  mug: 'M-14-5H9V1Q9 12-2 12Q-14 12-14 1ZM9-3Q20-6 15 3Q13 6 9 6M-15 15H12M-6-9Q-9-12-5-16M1-9Q-1-13 2-16M-2 7C-11 2-5-2-2 1C1-2 7 2-2 7Z',
  bag: 'M-10-3L-5-9H2L7-3V13H-10ZM-2-6Q-1-18 9-13Q14-11 12-2M9-2h6v7H9ZM-6 6H3M-5 9H1',
  book: 'M-16-10Q-6-12 0-7Q6-12 16-10V11Q7 9 0 14Q-7 9-16 11ZM0-7V14M-12-5l7 1M-12 0l7 1M5-4l7-1M5 1l7-1',
  cookie: 'M13 1A14 14 0 1 1 0-14Q-2-7 5-7Q4 1 13 1ZM-7-6h1M-3 1h1M-8 5h1M3 7h1',
  yarn: 'M-12 1a13 13 0 1 0 26 0a13 13 0 1 0-26 0M-12 4Q-4-4 9-9M-10 8Q-2 0 12-5M-6 12Q2 4 14 0M-6-10L0-5M-10-6L-5-2M1 7L7 12M6 4L11 9M-2 14Q-9 20-17 13',
  spool: 'M-10-12h20v4h-20ZM-10 9h20v4h-20ZM-7-8V9M7-8V9M-7-2L7-6M-7 3L7-1M-7 8L7 4Q18 2 16 11',
  loop: 'M-18 4C-5 12 1-12-9-9C-20-5-4 14 7 6S9-10 5-3S11 8 18 1',
  button: 'M-13 0a13 13 0 1 0 26 0a13 13 0 1 0-26 0M-9 0a9 9 0 1 0 18 0a9 9 0 1 0-18 0M-3-3l6 6M3-3l-6 6',
  bow: 'M-3-2Q-16-16-16-4Q-17 8-3 2ZM3-2Q16-16 16-4Q17 8 3 2ZM-3-3H3V3H-3ZM-1 3Q-3 13-10 13M2 3Q4 10 11 11',
  mirror: 'M-10-5a10 12 0 1 0 20 0a10 12 0 1 0-20 0M-3 7v7q3 6 6 0V7M-5-4l6-6M-1 0l6-6',
  tulip: 'M-9-13L-4-9L0-15L4-9L9-13Q10 1 0 1Q-10 1-9-13ZM0 1V16M0 13Q0 4-12 4Q-8 14 0 13ZM0 9Q3 2 11 2Q10 9 0 9Z',
  pearl: 'M-14-3Q-12-16 0-8Q12-16 14-3L0 12ZM-14-3Q-13 14 0 14Q13 14 14-3M-5 3a5 5 0 1 0 10 0a5 5 0 1 0-10 0',
  vase: 'M-7-15H7Q2-6 9-2Q15 6 6 14H-6Q-15 6-9-2Q-2-6-7-15ZM-4-7H4M-10 1L-5 6L0 1L5 6L10 1M-9 10H9',
  bowl: 'M-16-5H16Q14 9 0 9Q-14 9-16-5ZM-6 9V12H6V9M-13 2Q-10-3-6 1T1 1T8 1T14 1',
  jar: 'M-9-11H9L12-6V8Q12 14 6 14H-6Q-12 14-12 8V-6ZM-10-15H10V-11H-10ZM-12-4H12M-12 8H12M-4 2L0-2L4 2L0 6Z',
  jug: 'M-8-14H6L4-7Q15 7 5 14H-9Q-17 6-6-7ZM4-7Q16-12 15-2Q15 4 9 5M-11 1H8M-10 6H8',
  lens: 'M-15-4a11 11 0 1 0 22 0a11 11 0 1 0-22 0M5 2L16 13L13 16L2 5M-10-2Q-9-9-2-10',
  fern: 'M-10 15L9-14M-7 10L-12 1M-3 4L-7-6M1-2L-2-11M-7 10L4 11M-3 4L10 5M1-2H13M5-8L12-9',
  pebble: 'M-13 9Q-12 5-3 5H8Q17 7 13 12Q10 14-10 14Q-16 14-13 9ZM-8 4Q-15-1-6-4Q10-7 10 1Q10 4 6 5M-5-5Q-10-13 1-14Q11-13 6-5',
  snail: 'M-1 10a11 11 0 1 1 5-5Q-4 10-8 3Q-11-5-4-5Q1-5-1 0M-15 13H8Q15 13 13 0L10-4M13 0L17-5',
};

type Theme = {
  colors: [string, string, string, string];
  motifs: (keyof typeof art)[];
};

// Три акварельных пятна и цвет линий.
const themes: Record<string, Theme> = {
  'library-search': { colors: ['#ffffff','#ffffff','#ffffff','#558bbc'], motifs: ['lens','book','sprig','compass','heart','bookmark','index','path','lens','letter','leaf','book','sunrise','bookmark','compass','sprig'] },
  evidence: { colors: ['#d3ecdf','#ffe1c1','#f5efd7','#637951'], motifs: ['lens','fern','book','sprig','leaf','puzzle'] },
  pie: { colors: ['#ffdcac','#ffcfc0','#fff0d6','#a85a37'], motifs: ['pie','berry','mug','leaf','bowl','cookie'] },
  smer: { colors: ['#c5e3ef','#ffe4bb','#e6efe1','#416f80'], motifs: ['book','flower','sun','cloud','sprig','moon'] },
  activation: { colors: ['#dcf1c1','#ffdab2','#fbf3d9','#65853d'], motifs: ['pot','path','sunrise','leaf','hills','swallow'] },
  worry: { colors: ['#ffdfb4','#d6e5fa','#fff1d8','#866a51'], motifs: ['clock','cloud','letter','sunrise','moon','jar'] },
  should: { colors: ['#d0eee4','#e3d7fa','#eef3dc','#4a8374'], motifs: ['book','breeze','butterfly','leaf','pebble','sprig'] },
  choice: { colors: ['#dcf2d5','#ffe1c1','#e6f4f3','#5a8360'], motifs: ['path','hills','pine','sun','cloud','swallow'] },
  phrase: { colors: ['#fbdcc0','#efdbef','#fff0da','#946052'], motifs: ['letter','tulip','bow','flower','heart','crane'] },
  secret: { colors: ['#f9d6c9','#dbdef9','#fff1d3','#826389'], motifs: ['bow','letter','diamond','loop','star','moon'] },
  'self-compassion': { colors: ['#ffdbdb','#d1eddb','#fff1de','#997254'], motifs: ['letter','heart','leaf','mug','flower','sprig'] },
  'assertive-no': { colors: ['#d0e7f8','#ffebc4','#f3e5de','#577687'], motifs: ['mug','breeze','jug','pebble','pot','leaf'] },
  'good-enough': { colors: ['#ffe2be','#d5e9d5','#fff1d9','#97774b'], motifs: ['bowl','sprig','vase','leaf','button','flower'] },
  smol: { colors: ['#d3efe3','#ffe8cb','#edf3d7','#36765f'], motifs: ['sprig','flower','butterfly','leaf','berry','pot'] },
  bhs: { colors: ['#d5ecff','#ffdfbb','#fff2d6','#507b9a'], motifs: ['window','sunrise','swallow','cloud','kite','pot'] },
  sq: { colors: ['#ffdccb','#ffefc4','#f4e3d8','#a05e41'], motifs: ['blocks','cube','puzzle','spinner','star','butterfly'] },
  itt: { colors: ['#bfefea','#ffedc5','#dceffa','#227a8b'], motifs: ['wave','shell','sun','breeze','sail','swallow'] },
  bdi: { colors: ['#ffdccc','#d7dcfa','#ebe7f6','#666194'], motifs: ['hills','sunrise','cloud','pine','tent','moon'] },
  ito: { colors: ['#c5e8f3','#ffe2d4','#e4eff0','#406d8f'], motifs: ['crane','heart','boat','plane','diamond','breeze'] },
  ocr: { colors: ['#ffe2ac','#ffdaca','#fff2d2','#ad6921'], motifs: ['lantern','comet','moon','constellation','candle','star'] },
  phq9: { colors: ['#c8eceb','#ffe3cc','#f5eee1','#486d76'], motifs: ['mug','leaf','cookie','book','bag','heart'] },
  gad7: { colors: ['#ffd6c9','#eed5ed','#ffebe0','#ab5763'], motifs: ['yarn','spool','loop','button','bow','heart'] },
  rses: { colors: ['#ffdae8','#e3dafb','#fff0e4','#965c83'], motifs: ['mirror','flower','bow','tulip','pearl','butterfly'] },
  '5pfq': { colors: ['#dceac9','#ffdbc1','#f6ebd6','#906837'], motifs: ['vase','jug','jar','bowl','sprig','flower'] },
  scl90: { colors: ['#d9efbf','#c6eee1','#f3f2d5','#497443'], motifs: ['lens','fern','pebble','snail','leaf','sprig'] },
};

const spots = [
  [30,30,-15], [104,48,13], [180,21,6], [258,38,-18],
  [63,104,14], [139,113,-22], [210,87,-8], [295,116,17],
  [22,174,-20], [102,202,9], [177,161,13], [255,187,-16],
  [54,264,17], [141,283,-7], [217,246,-14], [294,278,10],
];
const ornaments = [
  'M0-7Q1-1 6 0Q1 1 0 7Q-1 1-6 0Q-1-1 0-7Z',
  'M-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
  'M-4 0H4M0-4V4',
];
const accents = [
  [72,18], [145,72], [221,44], [301,70], [20,85], [111,150], [254,129], [58,221],
  [143,232], [297,221], [184,299], [242,301], [92,270], [309,21], [206,197], [21,297],
];

// Один неподвижный слой под всеми этапами. В слепом режиме рисунок не зависит от методики.
export const TestWallpaper = memo(function TestWallpaper({ testId }: { testId?: string }) {
  const patternId = useId();
  const theme = testId && themes[testId];
  if (!theme) return <div className="test-wallpaper" aria-hidden="true" />;
  const [a, b, c, ink] = theme.colors;
  return (
    <div className="test-wallpaper" aria-hidden="true" style={{ '--wash-a': a, '--wash-b': b, '--wash-c': c, '--line': ink } as CSSProperties}>
      <svg width="100%" height="100%">
        <defs>
          <pattern id={patternId} width="320" height="320" patternUnits="userSpaceOnUse">
            <g stroke="currentColor" fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5">
              {spots.map(([x, y, r], i) => (
                <path key={i} transform={`translate(${x} ${y}) rotate(${r})`} d={art[theme.motifs[i % theme.motifs.length]]} />
              ))}
              {accents.map(([x, y], i) => (
                <path key={i} transform={`translate(${x} ${y})`} d={ornaments[i % ornaments.length]} />
              ))}
            </g>
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#${patternId})`} />
      </svg>
    </div>
  );
});
