import { lin, niceDomain } from './scale';

export type Series = { points: { x: number; y: number }[]; color: string; label?: string; dashed?: boolean; dots?: boolean; axis?: 'left' | 'right' };

/** Responsive SVG line chart. x is a number (e.g. epoch ms or index). */
export function LineChart({ series, height = 160, yFormat = (v: number) => String(Math.round(v)), xFormat, goal, invertY = false, rightFormat }: {
  series: Series[]; height?: number; yFormat?: (v: number) => string; xFormat?: (x: number) => string;
  goal?: { y: number; label: string }; invertY?: boolean; rightFormat?: (v: number) => string;
}) {
  const W = 340, H = height, L = 36, R = rightFormat ? 36 : 8, T = 10, B = xFormat ? 20 : 8;
  const all = series.flatMap((s) => s.points);
  if (all.length === 0) return <div class="empty">No data yet</div>;
  const xs = all.map((p) => p.x);
  const xd: [number, number] = [Math.min(...xs), Math.max(...xs) === Math.min(...xs) ? Math.min(...xs) + 1 : Math.max(...xs)];
  const left = series.filter((s) => s.axis !== 'right');
  const right = series.filter((s) => s.axis === 'right');
  const yl = niceDomain([...left.flatMap((s) => s.points.map((p) => p.y)), ...(goal ? [goal.y] : [])]);
  const yr = niceDomain(right.flatMap((s) => s.points.map((p) => p.y)));
  const x = lin(xd, [L, W - R]);
  const yL = lin(yl, invertY ? [T, H - B] : [H - B, T]);
  const yR = lin(yr, [H - B, T]);
  const ticks = [0, 0.5, 1].map((f) => yl[0] + (yl[1] - yl[0]) * f);
  return (
    <svg class="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={series.map((s) => s.label).filter(Boolean).join(', ') || 'chart'}>
      {ticks.map((t) => (
        <g>
          <line x1={L} x2={W - R} y1={yL(t)} y2={yL(t)} stroke="var(--border)" stroke-width="1" />
          <text x={L - 6} y={yL(t) + 3} text-anchor="end">{yFormat(t)}</text>
        </g>
      ))}
      {rightFormat && right.length > 0 && [0, 1].map((f) => { const t = yr[0] + (yr[1] - yr[0]) * f; return <text x={W - R + 6} y={yR(t) + 3}>{rightFormat(t)}</text>; })}
      {goal && (
        <g>
          <line x1={L} x2={W - R} y1={yL(goal.y)} y2={yL(goal.y)} stroke="var(--accent)" stroke-dasharray="4 4" stroke-width="1" opacity="0.7" />
          <text x={W - R} y={yL(goal.y) - 4} text-anchor="end" style={{ fill: 'var(--accent)' }}>{goal.label}</text>
        </g>
      )}
      {series.map((s) => {
        const y = s.axis === 'right' ? yR : yL;
        const pts = [...s.points].sort((a, b) => a.x - b.x);
        const d = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.x).toFixed(1)},${y(p.y).toFixed(1)}`).join('');
        return (
          <g>
            <path d={d} fill="none" stroke={s.color} stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray={s.dashed ? '5 4' : undefined} />
            {(s.dots ?? pts.length < 25) && pts.map((p) => <circle cx={x(p.x)} cy={y(p.y)} r="2.6" fill={s.color} />)}
          </g>
        );
      })}
      {xFormat && (Math.min(...xs) === Math.max(...xs) ? [xd[0]] : [xd[0], xd[1]]).map((v, i) => <text x={i ? W - R : L} y={H - 4} text-anchor={i ? 'end' : 'start'}>{xFormat(v)}</text>)}
    </svg>
  );
}
