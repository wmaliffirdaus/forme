import { useId, useState, type ReactNode } from 'react';
import { Area, Bar, BarChart, CartesianGrid, ComposedChart, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

// Chart styling follows the FORME tokens: one series in lime, recessive
// hairline grid, muted axis text, values in text colours (never lime).
const LIME = '#C5E86C';
const GRID = '#26262A';
const MUTED = '#9B9BA1';
const SURFACE = '#151517';

export interface Datum {
  label: string;
  /** Longer label for tooltips and the table, e.g. "Week of 14 Dec". */
  full: string;
  value: number | null;
}

function ChartTooltip({ active, payload, format }: { active?: boolean; payload?: { payload: Datum }[]; format(v: number): string }) {
  const d = payload?.[0]?.payload;
  if (!active || !d) return null;
  return (
    <div className="rounded-[12px] border border-line bg-raised px-3 py-2 text-sm shadow-lg">
      <p className="text-xs text-muted">{d.full}</p>
      <p className="tnum font-semibold text-ink">{d.value === null ? 'No data' : format(d.value)}</p>
    </div>
  );
}

/** A screen-reader and "show me the numbers" table for every chart. */
function TableView({ data, format, valueLabel }: { data: Datum[]; format(v: number): string; valueLabel: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className="mt-2">
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} className="h-9 text-xs font-medium text-muted hover:text-ink">
        {open ? 'Hide table' : 'Show as table'}
      </button>
      {open && (
        <table id={id} className="tnum mt-1 w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-muted">
              <th className="py-1 font-medium">Date</th>
              <th className="py-1 text-right font-medium">{valueLabel}</th>
            </tr>
          </thead>
          <tbody>
            {data.map((d) => (
              <tr key={d.full} className="border-t border-hair">
                <td className="py-1.5">{d.full}</td>
                <td className="py-1.5 text-right">{d.value === null ? '—' : format(d.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

const axis = { stroke: 'none', tick: { fill: MUTED, fontSize: 11 }, tickLine: false } as const;

export function ChartFrame({ title, summary, children }: { title: string; summary?: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={title} className="rounded-[20px] border border-hair bg-surface p-4">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h3 className="text-[15px] font-semibold">{title}</h3>
        {summary && <div className="text-right text-xs text-muted">{summary}</div>}
      </div>
      {children}
    </section>
  );
}

export function WeeklyBars({ data, format, valueLabel, height = 180, per = 'week' }: { data: Datum[]; format(v: number): string; valueLabel: string; height?: number; per?: 'week' | 'day' }) {
  return (
    <>
      <div style={{ height }} role="img" aria-label={`${valueLabel} per ${per}: ${data.map((d) => `${d.full} ${d.value === null ? 'none' : format(d.value)}`).join(', ')}`}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 0, bottom: 0, left: -12 }} barCategoryGap="20%">
            <CartesianGrid vertical={false} stroke={GRID} strokeWidth={1} />
            <XAxis dataKey="label" {...axis} interval={0} />
            <YAxis {...axis} width={44} allowDecimals={false} tickFormatter={(v: number) => (v >= 1000 ? `${Math.round(v / 100) / 10}k` : String(v))} />
            <Tooltip cursor={{ fill: '#ffffff08' }} content={<ChartTooltip format={format} />} />
            <Bar dataKey="value" fill={LIME} radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <TableView data={data} format={format} valueLabel={valueLabel} />
    </>
  );
}

export function TrendLine({
  data, format, valueLabel, height = 180, domain
}: { data: Datum[]; format(v: number): string; valueLabel: string; height?: number; domain?: [number, number] }) {
  return (
    <>
      <div style={{ height }} role="img" aria-label={`${valueLabel}: ${data.map((d) => `${d.full} ${d.value === null ? 'none' : format(d.value)}`).join(', ')}`}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 10, right: 8, bottom: 0, left: -12 }}>
            <CartesianGrid vertical={false} stroke={GRID} strokeWidth={1} />
            <XAxis dataKey="label" {...axis} minTickGap={16} />
            <YAxis {...axis} width={44} domain={domain ?? ['auto', 'auto']} allowDecimals={!domain} />
            <Tooltip cursor={{ stroke: MUTED, strokeWidth: 1 }} content={<ChartTooltip format={format} />} />
            <Line
              dataKey="value"
              stroke={LIME}
              strokeWidth={2}
              connectNulls
              dot={{ r: 4, fill: LIME, stroke: SURFACE, strokeWidth: 2 }}
              activeDot={{ r: 6, fill: LIME, stroke: SURFACE, strokeWidth: 2 }}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <TableView data={data} format={format} valueLabel={valueLabel} />
    </>
  );
}

/** Horizontal bars in plain HTML, value at the tip. */
export function RankBars({ rows }: { rows: { label: string; value: number }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="flex flex-col gap-2.5">
      {rows.map((r) => (
        <li key={r.label} className="grid grid-cols-[84px_1fr] items-center gap-3 text-sm">
          <span className="truncate text-muted">{r.label}</span>
          <span className="flex items-center gap-2">
            <span className="h-3 rounded-r-[4px] bg-lime" style={{ width: `calc((100% - 32px) * ${r.value / max})`, minWidth: 4 }} />
            <span className="tnum text-xs text-ink">{r.value}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

export interface ProjectionPoint {
  /** Time in ms. */
  t: number;
  full: string;
  value?: number;
  range?: [number, number];
}

function ProjectionTooltip({ active, payload, format }: { active?: boolean; payload?: { payload: ProjectionPoint }[]; format(p: ProjectionPoint): string }) {
  const d = payload?.[0]?.payload;
  if (!active || !d) return null;
  return (
    <div className="rounded-[12px] border border-line bg-raised px-3 py-2 text-sm shadow-lg">
      <p className="text-xs text-muted">{d.full}</p>
      <p className="tnum font-semibold text-ink">{format(d)}</p>
    </div>
  );
}

/** Logged values as a solid line, then an estimated range as a shaded area. The timeline below it is its table view. */
export function ProjectionChart({ data, today, format, label, height = 200 }: { data: ProjectionPoint[]; today: number; format(p: ProjectionPoint): string; label: string; height?: number }) {
  const first = data[0]!.t;
  const last = data[data.length - 1]!.t;
  const day = (t: number) => (t === today ? 'Today' : new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }));
  return (
    <div style={{ height }} role="img" aria-label={label}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 10, right: 18, bottom: 0, left: -12 }}>
          <CartesianGrid vertical={false} stroke={GRID} strokeWidth={1} />
          <XAxis dataKey="t" type="number" domain={[first, last]} ticks={[first, today, last]} tickFormatter={day} interval="preserveStartEnd" {...axis} />
          <YAxis {...axis} width={44} domain={[(min: number) => Math.max(0, Math.floor(min * 0.95)), (max: number) => Math.ceil(max * 1.03)]} allowDecimals={false} />
          <Tooltip cursor={{ stroke: MUTED, strokeWidth: 1 }} content={<ProjectionTooltip format={format} />} />
          <ReferenceLine x={today} stroke={MUTED} strokeDasharray="3 4" />
          <Area dataKey="range" type="monotone" stroke={LIME} strokeOpacity={0.7} strokeDasharray="4 4" fill={LIME} fillOpacity={0.18} isAnimationActive={false} activeDot={false} />
          <Line dataKey="value" stroke={LIME} strokeWidth={2} dot={{ r: 4, fill: LIME, stroke: SURFACE, strokeWidth: 2 }} activeDot={{ r: 6, fill: LIME, stroke: SURFACE, strokeWidth: 2 }} isAnimationActive={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
