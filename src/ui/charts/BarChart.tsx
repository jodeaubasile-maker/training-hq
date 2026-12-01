import { lin } from './scale';

export function BarChart({ data, height = 150, color = 'var(--accent)', format = (v: number) => String(Math.round(v)), target, showValues = true }: {
  data: { label: string; value: number | null; color?: string }[]; height?: number; color?: string; format?: (v: number) => string; target?: number; showValues?: boolean;
}) {
  if (!data.length) return <div class="empty">No data yet</div>;
  const W = 340, H = height, T = 16, B = 18, L = 4, R = 4;
  const max = Math.max(1, target ?? 0, ...data.map((d) => d.value ?? 0));
  const y = lin([0, max * 1.08], [H - B, T]);
  const bw = (W - L - R) / data.length;
  const every = Math.ceil(data.length / 8);
  return (
    <svg class="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="bar chart">
      <line x1={L} x2={W - R} y1={H - B} y2={H - B} stroke="var(--border)" />
      {target !== undefined && <line x1={L} x2={W - R} y1={y(target)} y2={y(target)} stroke="var(--accent)" stroke-dasharray="4 4" opacity="0.7" />}
      {data.map((d, i) => {
        const v = d.value ?? 0;
        const h = H - B - y(v);
        const cx = L + bw * i + bw / 2;
        return (
          <g>
            {d.value !== null && <rect x={cx - bw * 0.32} y={y(v)} width={bw * 0.64} height={Math.max(h, v > 0 ? 2 : 0)} rx="4" fill={d.color ?? color} opacity={v > 0 ? 1 : 0.3} />}
            {showValues && d.value !== null && v > 0 && data.length <= 14 && <text x={cx} y={y(v) - 4} text-anchor="middle">{format(v)}</text>}
            {i % every === 0 && <text x={cx} y={H - 5} text-anchor="middle">{d.label}</text>}
          </g>
        );
      })}
    </svg>
  );
}
