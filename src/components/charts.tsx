import { cn } from "@/lib/utils";

// Lightweight hand-rolled SVG charts (no chart library dependency).
// Styled for the Ferramenta design system: safety-orange series, ink axes,
// mono micro-labels.

const SERIES = "hsl(var(--primary))";
const SERIES_SOFT = "hsl(var(--primary) / 0.14)";
const INK = "hsl(var(--foreground) / 0.75)";

export function LineChart({
  data,
  height = 190,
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
  const pad = { top: 14, right: 14, bottom: 26, left: 14 };
  const max = Math.max(...data.map((d) => d.value), 1) * 1.15 || 1;
  const innerW = w - pad.left - pad.right;
  const innerH = h - pad.top - pad.bottom;
  const x = (i: number) => pad.left + (i / Math.max(data.length - 1, 1)) * innerW;
  const y = (v: number) => pad.top + innerH - (v / max) * innerH;
  const points = data.map((d, i) => `${x(i)},${y(d.value)}`).join(" ");
  const area = `${pad.left},${pad.top + innerH} ${points} ${pad.left + innerW},${pad.top + innerH}`;

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className={cn("w-full", className)} role="img" aria-label="Line chart">
      <polygon points={area} fill={SERIES_SOFT} />
      <polyline
        points={points}
        fill="none"
        stroke={SERIES}
        strokeWidth={2.5}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      {data.map((d, i) => (
        <g key={d.label + i}>
          <circle cx={x(i)} cy={y(d.value)} r={3.5} fill={SERIES} stroke="hsl(var(--card))" strokeWidth={1.5} />
          <text
            x={x(i)}
            y={h - 8}
            textAnchor="middle"
            fontSize={9.5}
            fill={INK}
            fontFamily="var(--font-mono, monospace)"
          >
            {d.label}
          </text>
        </g>
      ))}
    </svg>
  );
}

export function BarChart({
  data,
  height = 190,
  formatValue = (v: number) => String(v),
  className,
  color = SERIES,
  compact = false,
}: {
  data: { label: string; value: number }[];
  height?: number;
  formatValue?: (v: number) => string;
  className?: string;
  color?: string;
  compact?: boolean;
}) {
  const w = 560;
  const h = height;
  const pad = { top: 18, right: 14, bottom: 26, left: 14 };
  const max = Math.max(...data.map((d) => d.value), 1) * 1.15 || 1;
  const innerW = w - pad.left - pad.right;
  const innerH = h - pad.top - pad.bottom;
  const bw = Math.min(44, (innerW / Math.max(data.length, 1)) * 0.62);
  const step = innerW / Math.max(data.length, 1);

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className={cn("w-full", className)} role="img" aria-label="Bar chart">
      {data.map((d, i) => {
        const bh = (d.value / max) * innerH;
        const bx = pad.left + i * step + (step - bw) / 2;
        return (
          <g key={d.label + i}>
            <rect
              x={bx}
              y={pad.top + innerH - bh}
              width={bw}
              height={Math.max(bh, 2)}
              rx={2}
              fill={color}
            />
            {!compact && (
              <text
                x={bx + bw / 2}
                y={pad.top + innerH - bh - 6}
                textAnchor="middle"
                fontSize={9.5}
                fill={INK}
                fontFamily="var(--font-mono, monospace)"
              >
                {formatValue(d.value)}
              </text>
            )}
            <text
              x={bx + bw / 2}
              y={h - 8}
              textAnchor="middle"
              fontSize={9.5}
              fill={INK}
              fontFamily="var(--font-mono, monospace)"
            >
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
  centerLabel,
  centerValue,
}: {
  data: { label: string; value: number; color: string }[];
  size?: number;
  className?: string;
  centerLabel?: string;
  centerValue?: string;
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
        <circle cx={cx} cy={cy} r={r - 12} fill="none" stroke="hsl(var(--border))" strokeWidth={1} strokeDasharray="2 4" />
        <text
          x={cx}
          y={cy - 4}
          textAnchor="middle"
          fontSize={22}
          fontWeight={700}
          fill="hsl(var(--foreground))"
          fontFamily="'Barlow Condensed', sans-serif"
        >
          {centerValue ?? total}
        </text>
        <text
          x={cx}
          y={cy + 16}
          textAnchor="middle"
          fontSize={9}
          fill={INK}
          fontFamily="var(--font-mono, monospace)"
        >
          {centerLabel ?? "by category"}
        </text>
      </svg>
      <ul className="min-w-[140px] space-y-1.5 text-sm">
        {data.map((d) => (
          <li key={d.label} className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-[2px]" style={{ backgroundColor: d.color }} />
            <span className="text-muted-foreground">{d.label}</span>
            <span className="ml-auto tnum font-medium">{d.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
