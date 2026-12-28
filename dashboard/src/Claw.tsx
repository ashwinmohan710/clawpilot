/** Front view of the jaws. 0 is open, 1 is fully closed. */
export default function Claw({ jaw, state, object = true }: { jaw: number; state: string; object?: boolean }) {
  const angle = 34 - jaw * 40;
  return (
    <svg className={`claw ${state}`} viewBox="0 0 200 180" role="img" aria-label={`Jaws ${Math.round(jaw * 100)}% closed, ${state.toLowerCase()}`}>
      <rect className="servo" x="66" y="6" width="68" height="36" rx="6" />
      <circle className="horn" cx="100" cy="24" r="9" />
      {object && <rect className="box" x="73" y="102" width="54" height="54" />}
      {[-1, 1].map((side) => (
        <g key={side} transform={`translate(${100 + side * 24} 42) rotate(${-side * angle})`}>
          <path d={`M0 0 L${side * 16} 50 L${side * 2} 108 L${-side * 14} 112`} />
          <circle r="6" />
        </g>
      ))}
    </svg>
  );
}
