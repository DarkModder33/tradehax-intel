import type { Story } from "@/lib/news/load";
import { formatDigits } from "@/lib/format";

/** "$1.2M" → 1.2e6, "+12.8%" → 12.8, "333K" → 333000, "-$16.4M" → -16.4e6. Null when not a number. */
export function parseFigure(text: string | undefined): number | null {
  if (!text) return null;
  const match = /^([+\-−]?)\$?±?([0-9][0-9,]*\.?[0-9]*)\s*([KMBT%x]?)/i.exec(text.trim().replace(/^-\$/, "-").replace(/^\$-/, "-"));
  if (!match) return null;
  const base = Number(match[2].replace(/,/g, ""));
  if (!Number.isFinite(base)) return null;
  const scale = { K: 1e3, M: 1e6, B: 1e9, T: 1e12 }[match[3].toUpperCase() as "K" | "M" | "B" | "T"] ?? 1;
  return (match[1] === "-" || match[1] === "−" ? -1 : 1) * base * scale;
}

const W = 640;
const H = 220;
const PAD = { l: 44, r: 12, t: 16, b: 28 };
const GREEN = "#3ddc97";
const RED = "#ff6b5a";
const GOLD = "#e6b84a";

function Frame({ title, note, children }: { title: string; note: string; children: React.ReactNode }) {
  return (
    <figure className="surface overflow-hidden p-3 md:p-4">
      <figcaption className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-[13px] font-semibold">{title}</span>
        <span className="text-[11px] text-muted-foreground">{note}</span>
      </figcaption>
      {children}
    </figure>
  );
}

function LineChart({ values, refs, label }: { values: number[]; refs: { label: string; value: number }[]; label: string }) {
  const all = [...values, ...refs.map((ref) => ref.value)];
  const min = Math.min(...all);
  const max = Math.max(...all);
  const span = max - min || 1;
  const x = (index: number) => PAD.l + (index / (values.length - 1)) * (W - PAD.l - PAD.r);
  const y = (value: number) => PAD.t + (1 - (value - min) / span) * (H - PAD.t - PAD.b);
  const path = values.map((value, index) => `${index ? "L" : "M"}${formatDigits(x(index), 1)} ${formatDigits(y(value), 1)}`).join(" ");
  const up = values.at(-1)! >= values[0];
  const color = up ? GREEN : RED;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={label}>
      {[min, (min + max) / 2, max].map((tick) => (
        <g key={tick}>
          <line x1={PAD.l} x2={W - PAD.r} y1={y(tick)} y2={y(tick)} stroke="rgba(255,255,255,0.06)" />
          <text x={PAD.l - 6} y={y(tick) + 4} textAnchor="end" fontSize="10" fill="#8b93a1">{formatDigits(tick, tick >= 100 ? 0 : 2)}</text>
        </g>
      ))}
      {refs.map((ref) => (
        <g key={ref.label}>
          <line x1={PAD.l} x2={W - PAD.r} y1={y(ref.value)} y2={y(ref.value)} stroke={GOLD} strokeDasharray="4 4" strokeOpacity="0.7" />
          <text x={W - PAD.r} y={y(ref.value) - 4} textAnchor="end" fontSize="10" fill={GOLD}>{ref.label} {formatDigits(ref.value, 2)}</text>
        </g>
      ))}
      <path d={`${path} L${x(values.length - 1)} ${H - PAD.b} L${x(0)} ${H - PAD.b} Z`} fill={color} fillOpacity="0.1" />
      <path d={path} fill="none" stroke={color} strokeWidth="2.2" strokeLinejoin="round" />
      <circle cx={x(values.length - 1)} cy={y(values.at(-1)!)} r="4" fill={color} />
      <text x={PAD.l} y={H - 8} fontSize="10" fill="#8b93a1">{values.length} sessions ago</text>
      <text x={W - PAD.r} y={H - 8} textAnchor="end" fontSize="10" fill="#8b93a1">latest close {formatDigits(values.at(-1)!, 2)}</text>
    </svg>
  );
}

function Bars({ rows, label, format }: { rows: { label: string; value: number; second?: number }[]; label: string; format: (value: number) => string }) {
  const max = Math.max(...rows.flatMap((row) => [Math.abs(row.value), Math.abs(row.second ?? 0)]), 1);
  const band = (W - PAD.l - PAD.r) / rows.length;
  const zero = (H - PAD.b + PAD.t) / 2 + (rows.every((row) => row.value >= 0 && (row.second ?? 0) >= 0) ? (H - PAD.b - PAD.t) / 2 : 0);
  const scale = rows.every((row) => row.value >= 0 && (row.second ?? 0) >= 0) ? H - PAD.b - PAD.t : (H - PAD.b - PAD.t) / 2;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={label}>
      <line x1={PAD.l} x2={W - PAD.r} y1={zero} y2={zero} stroke="rgba(255,255,255,0.15)" />
      {rows.map((row, index) => {
        const width = row.second != null ? band * 0.32 : band * 0.6;
        const left = PAD.l + index * band + (band - (row.second != null ? width * 2 + 4 : width)) / 2;
        const bar = (value: number, offset: number, color: string) => {
          const height = (Math.abs(value) / max) * scale;
          return <rect x={left + offset} y={value >= 0 ? zero - height : zero} width={width} height={Math.max(1, height)} rx="3" fill={color} />;
        };
        return (
          <g key={row.label}>
            {row.second != null ? bar(row.second, 0, "rgba(230,184,74,0.55)") : null}
            {bar(row.value, row.second != null ? width + 4 : 0, row.value >= 0 ? GREEN : RED)}
            <text x={PAD.l + index * band + band / 2} y={H - 10} textAnchor="middle" fontSize="10" fill="#8b93a1">{row.label}</text>
            <text x={PAD.l + index * band + band / 2} y={row.value >= 0 ? zero - (Math.abs(row.value) / max) * scale - 5 : zero + (Math.abs(row.value) / max) * scale + 12} textAnchor="middle" fontSize="10" fill="#d1d5db">{format(row.value)}</text>
          </g>
        );
      })}
    </svg>
  );
}

function Heatmap({ cells, label }: { cells: { name: string; code: string; value: number; day: number | null }[]; label: string }) {
  const max = Math.max(...cells.map((cell) => Math.abs(cell.value)), 0.1);
  return (
    <div role="img" aria-label={label} className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 md:grid-cols-4">
      {cells.map((cell) => {
        const strength = Math.min(1, Math.abs(cell.value) / max);
        const background = cell.value >= 0 ? `rgba(61,220,151,${0.12 + strength * 0.5})` : `rgba(255,107,90,${0.12 + strength * 0.5})`;
        return (
          <div key={cell.code} className="rounded-lg px-3 py-2.5" style={{ background }}>
            <p className="font-mono text-[12px] font-semibold">{cell.code}</p>
            <p className="truncate text-[11px] capitalize opacity-80">{cell.name}</p>
            <p className="mt-1 font-mono text-[15px] font-semibold">{cell.value >= 0 ? "+" : ""}{formatDigits(cell.value, 1)}%</p>
            {cell.day != null ? <p className="font-mono text-[10.5px] opacity-75">1d {cell.day >= 0 ? "+" : ""}{formatDigits(cell.day, 1)}%</p> : null}
          </div>
        );
      })}
    </div>
  );
}

const compact = (value: number) => {
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  if (abs >= 1e9) return `${sign}${formatDigits((abs / 1e9), 1)}B`;
  if (abs >= 1e6) return `${sign}${formatDigits((abs / 1e6), 1)}M`;
  if (abs >= 1e3) return `${sign}${Math.round(abs / 1e3)}K`;
  return `${sign}${formatDigits(abs, 1)}`;
};

/** One chart per story, drawn at build time from the story's own numbers. Returns null when there is nothing honest to draw. */
export function StoryGraphic({ story }: { story: Story }) {
  const table = story.table;
  const column = (name: RegExp) => (table ? table.columns.findIndex((item) => name.test(item)) : -1);
  if (story.type === "rotation" && table) {
    const five = column(/5 days/i);
    const day = column(/1 day/i);
    const code = column(/ETF/i);
    const cells = table.rows
      .map((row) => ({ name: row[0], code: code >= 0 ? row[code] : row[0], value: parseFigure(row[five]) ?? NaN, day: day >= 0 ? parseFigure(row[day]) : null }))
      .filter((cell) => Number.isFinite(cell.value));
    if (cells.length >= 4) {
      return (
        <Frame title="Sector heat map, five sessions" note={table.caption}>
          <Heatmap cells={cells} label={`Sector ETF returns: ${cells.map((cell) => `${cell.code} ${cell.value}%`).join(", ")}`} />
        </Frame>
      );
    }
  }
  if (story.type === "earnings" && table) {
    const implied = column(/Implied/i);
    const actual = column(/Actual/i);
    const rows = table.rows
      .map((row) => ({ label: row[0].replace(/ 20\d\d$/, ""), value: parseFigure(row[actual]) ?? NaN, second: Math.abs(parseFigure(row[implied]) ?? NaN) }))
      .filter((row) => Number.isFinite(row.value) && Number.isFinite(row.second))
      .reverse();
    if (rows.length >= 2) {
      return (
        <Frame title={`${story.ticker}: options-implied move vs actual`} note="Gold = implied (±), green/red = actual move">
          <Bars rows={rows} label={`${story.ticker} earnings implied versus actual moves`} format={(value) => `${value > 0 ? "+" : ""}${formatDigits(value, 1)}%`} />
        </Frame>
      );
    }
  }
  if (story.type === "flow" && table) {
    const contracts = column(/Contracts/i);
    const rows = table.rows.map((row) => ({ label: row[0], value: parseFigure(row[contracts]) ?? NaN })).filter((row) => Number.isFinite(row.value)).reverse();
    if (rows.length >= 3) {
      return (
        <Frame title={`${story.ticker} option volume by session`} note="Contracts traded, Cboe delayed chain">
          <Bars rows={rows} label={`${story.ticker} option contracts by session`} format={compact} />
        </Frame>
      );
    }
  }
  const spark = (story.spark ?? []).filter((value) => Number.isFinite(value));
  if ((story.type === "mover" || story.format === "desk") && spark.length >= 8 && spark.every((value) => value > 0)) {
    const refs: { label: string; value: number }[] = [];
    for (const row of table?.rows ?? []) {
      if (/^50-day average$/i.test(row[0]) || /^200-day average$/i.test(row[0])) {
        const value = parseFigure(row[1]);
        if (value != null) refs.push({ label: row[0].replace(" average", " avg"), value });
      }
    }
    return (
      <Frame title={`${story.ticker}, last ${spark.length} sessions`} note={`Daily closes · ${story.sources.map((source) => source.name).join("; ")}`}>
        <LineChart values={spark} refs={refs} label={`${story.ticker} closes over ${spark.length} sessions`} />
      </Frame>
    );
  }
  return null;
}
