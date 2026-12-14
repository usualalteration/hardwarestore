import { cn } from "@/lib/utils";

// Lightweight hand-rolled SVG charts (no chart library dependency).

export function LineChart({
  data,
  height = 180,
  formatValue = (v: number) => String(v),
  className,
}: {
  data: { label: string; value: number }[];
  height?: number;
  formatValue?: (v: number) => string;
  className?: string;
}) {
  const w = 560;
  const h = height;
  const pad = { top: 12, right: 12, bottom: 24, left: 12 };
  const max = Math.max(...data.map((d) => d.value)) * 1.15 || 1;
  const innerW = w - pad.left - pad.right;
  const innerH = h - pad.top - pad.bottom;
  const x = (i: number) => pad.left + (i / Math.max(data.length - 1, 1)) * innerW;
  const y = (v: number) => pad.top + innerH - (v / max) * innerH;
  const points = data.map((d, i) => `${x(i)},${y(d.value)}`).join(" ");
  const area = `${pad.left},${pad.top + innerH} ${points} ${pad.left + innerW},${pad.top + innerH}`;

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className={cn("w-full", className)} role="img" aria-label="Line chart">
      <polygon points={area} fill="hsl(217 91% 60% / 0.12)" />
      <polyline points={points} fill="none" stroke="hsl(217 91% 60%)" strokeWidth={2.5} strokeLinejoin="round" />
      {data.map((d, i) => (
        <g key={d.label}>
          <circle cx={x(i)} cy={y(d.value)} r={3.5} fill="hsl(217 91% 60%)" />
          <text x={x(i)} y={h - 6} textAnchor="middle" className="fill-muted-foreground" fontSize={11}>
            {d.label}
          </text>
        </g>
      ))}
    </svg>
  );
}

export function BarChart({
  data,
  height = 180,
  formatValue = (v: number) => String(v),
  className,
  color = "hsl(217 91% 60%)",
}: {
  data: { label: string; value: number }[];
  height?: number;
  formatValue?: (v: number) => string;
  className?: string;
  color?: string;
}) {
  const w = 560;
  const h = height;
  const pad = { top: 12, right: 12, bottom: 24, left: 12 };
  const max = Math.max(...data.map((d) => d.value)) * 1.15 || 1;
  const innerW = w - pad.left - pad.right;
  const innerH = h - pad.top - pad.bottom;
  const bw = Math.min(48, (innerW / data.length) * 0.6);
  const step = innerW / data.length;

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className={cn("w-full", className)} role="img" aria-label="Bar chart">
      {data.map((d, i) => {
        const bh = (d.value / max) * innerH;
        const bx = pad.left + i * step + (step - bw) / 2;
        return (
          <g key={d.label}>
            <rect x={bx} y={pad.top + innerH - bh} width={bw} height={bh} rx={4} fill={color} />
            <text x={bx + bw / 2} y={pad.top + innerH - bh - 5} textAnchor="middle" fontSize={10} className="fill-muted-foreground">
              {formatValue(d.value)}
            </text>
            <text x={bx + bw / 2} y={h - 6} textAnchor="middle" fontSize={11} className="fill-muted-foreground">
              {d.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function DonutChart({
  data,
  size = 180,
  className,
}: {
  data: { label: string; value: number; color: string }[];
  size?: number;
  className?: string;
}) {
  const total = data.reduce((s, d) => s + d.value, 0) || 1;
  const r = 70;
  const cx = 90;
  const cy = 90;
  const circ = 2 * Math.PI * r;
  let offset = 0;

  return (
    <div className={cn("flex flex-wrap items-center gap-6", className)}>
      <svg viewBox="0 0 180 180" width={size} height={size} role="img" aria-label="Donut chart">
        {data.map((d) => {
          const frac = d.value / total;
          const dash = frac * circ;
          const el = (
            <circle
              key={d.label}
              cx={cx}
              cy={cy}
              r={r}
              fill="none"
              stroke={d.color}
              strokeWidth={22}
              strokeDasharray={`${dash} ${circ - dash}`}
              strokeDashoffset={-offset}
              transform={`rotate(-90 ${cx} ${cy})`}
            />
          );
          offset += dash;
          return el;
        })}
        <text x={cx} y={cy - 4} textAnchor="middle" fontSize={20} fontWeight={700} className="fill-foreground">
          {total}%
        </text>
        <text x={cx} y={cy + 16} textAnchor="middle" fontSize={11} className="fill-muted-foreground">
          by category
        </text>
      </svg>
      <ul className="space-y-1.5 text-sm">
        {data.map((d) => (
          <li key={d.label} className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-sm" style={{ backgroundColor: d.color }} />
            <span className="text-muted-foreground">{d.label}</span>
            <span className="ml-auto font-medium">{d.value}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}