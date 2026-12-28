/** Декор остаётся векторным при любом масштабе шапки. */
export function Sprig() {
  return (
    <svg className="hd-sprig" viewBox="0 0 170 130" stroke="currentColor" fill="none">
      <path d="M173 116Q109 78 39 25M106 73Q76 59 12 63M131 90Q115 66 114 14" />
      {[
        [42, 27, -142], [56, 38, -115], [74, 51, -88], [87, 60, -74], [46, 61, 190],
        [56, 62, 155], [85, 67, 142], [105, 74, 157], [114, 35, -108],
        [116, 46, -47], [120, 67, -29], [126, 85, 145], [144, 98, -45],
      ].map(([x, y, angle]) => (
        <g key={x} transform={`translate(${x} ${y}) rotate(${angle})`}>
          <path fill="currentColor" fillOpacity=".22" d="M0 0Q15-16 39-2Q18 10 0 0Z" />
          <path d="M0 0Q17-3 33-2M9-1l6-4m3 3 6 3" />
        </g>
      ))}
    </svg>
  );
}

export function Orbits() {
  return (
    <svg className="hd-orbits" viewBox="0 0 300 200" fill="none">
      <g transform="rotate(-32 158 93)" stroke="currentColor">
        {Array.from({ length: 10 }, (_, i) =>
          <ellipse key={i} cx={172 - i * 4} cy="112" rx="162" ry={26 + i * 7} opacity={.5 - i * .03} />)}
      </g>
      <circle cx="113" cy="78" r="6" fill="#ffca92" />
      <circle cx="63" cy="126" r="3" fill="#bafcef" />
      <path fill="white" d="m122 35 2 7 7 2-7 2-2 7-2-7-7-2 7-2zm137 45 1 4 5 1-5 1-1 5-1-5-5-1 5-1z" />
    </svg>
  );
}

export function Sketch() {
  return (
    <svg className="hd-sketch" viewBox="0 0 42 36" fill="none" stroke="currentColor">
      <path d="m4 15 33-9-13 25-6-10zm14 6L37 6M18 21l-1 8 5-3M4 23l-3 4m9-2-5 8M25 3l-5-2" />
    </svg>
  );
}
