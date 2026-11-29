import { useState } from 'react';
import { cn } from '@/components/ui';

/** Single-series data colour (navy-500 — validated: contrast ≥ 3:1 on white, inside lightness/chroma band). */
const BAR = 'var(--color-navy-500)';
const BAR_HOVER = 'var(--color-navy-700)';

export interface ColumnDatum { key: string; label: string; fullLabel: string; value: number }

/**
 * Column chart: one series, so no legend (the card title names it). Thin columns with 4px rounded tops
 * anchored on the baseline, recessive grid, hover tooltip per column, and the latest value direct-labelled.
 */
export function ColumnChart({ data, unit, ariaLabel }: { data: ColumnDatum[]; unit: string; ariaLabel: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 340;
  const H = 150;
  const pad = { l: 24, r: 4, t: 16, b: 20 };
  const max = Math.max(1, ...data.map((d) => d.value));
  const nice = max <= 4 ? 4 : Math.ceil(max / 4) * 4;
  const plotW = W - pad.l - pad.r;
  const plotH = H - pad.t - pad.b;
  const step = plotW / data.length;
  const barW = Math.min(18, step - 4);
  const y = (v: number) => pad.t + plotH - (v / nice) * plotH;
  const ticks = [0, nice / 2, nice];
  const last = data.length - 1;

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={ariaLabel}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="#e2e8f0" strokeWidth={t === 0 ? 1 : 0.5} />
            <text x={pad.l - 4} y={y(t) + 3} textAnchor="end" fontSize="9" fill="#64748b">{t}</text>
          </g>
        ))}
        {data.map((d, i) => {
          const x = pad.l + i * step + (step - barW) / 2;
          const h = Math.max(0, y(0) - y(d.value));
          const r = Math.min(4, h, barW / 2);
          return (
            <g key={d.key}>
              {h > 0 && (
                <path
                  d={`M${x},${y(0)} V${y(0) - h + r} Q${x},${y(0) - h} ${x + r},${y(0) - h} H${x + barW - r} Q${x + barW},${y(0) - h} ${x + barW},${y(0) - h + r} V${y(0)} Z`}
                  fill={hover === i ? BAR_HOVER : BAR}
                />
              )}
              <text x={x + barW / 2} y={H - 6} textAnchor="middle" fontSize="9" fill={hover === i ? '#0b1b33' : '#64748b'}>{d.label}</text>
              {i === last && d.value > 0 && hover === null && (
                <text x={x + barW / 2} y={y(d.value) - 4} textAnchor="middle" fontSize="10" fontWeight="600" fill="#0b1b33">{d.value}</text>
              )}
              {/* Hit target: the full column, wider than the mark. */}
              <rect x={pad.l + i * step} y={pad.t} width={step} height={plotH + pad.b} fill="transparent"
                onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)} onClick={() => setHover(i)}>
                <title>{`${d.fullLabel}: ${d.value} ${unit}`}</title>
              </rect>
            </g>
          );
        })}
      </svg>
      {hover !== null && data[hover] && (
        <div className="pointer-events-none absolute top-0 rounded-lg bg-navy-900 px-2.5 py-1.5 text-xs text-white shadow-raised"
          style={{ left: `clamp(0px, calc(${((pad.l + hover * step + step / 2) / W) * 100}% - 50px), calc(100% - 100px))` }}>
          <b>{data[hover].value} {unit}</b>
          <div className="text-white/70">{data[hover].fullLabel}</div>
        </div>
      )}
    </div>
  );
}

/** Ranked horizontal bars (meter list): name, bar on a shared scale, figure. One hue. */
export function RankedBars({ rows, unit }: { rows: { key: string; label: string; value: number }[]; unit: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-2.5">
      {rows.map((r) => (
        <li key={r.key} className="grid grid-cols-[minmax(0,7rem)_1fr_auto] items-center gap-3 text-sm" title={`${r.label}: ${r.value} ${unit}`}>
          <span className="truncate text-slate-700">{r.label}</span>
          <span className="h-2.5 rounded-full bg-slate-100">
            <span className="block h-full rounded-full" style={{ width: `${(r.value / max) * 100}%`, background: BAR }} />
          </span>
          <span className="w-8 text-right font-semibold text-navy-900 tabular-nums">{r.value}</span>
        </li>
      ))}
    </ul>
  );
}

export function ViewToggle({ table, onChange }: { table: boolean; onChange: (t: boolean) => void }) {
  return (
    <div role="radiogroup" aria-label="Paparan" className="inline-flex rounded-lg bg-slate-100 p-0.5 text-[11px] font-semibold">
      {[false, true].map((t) => (
        <button key={String(t)} type="button" role="radio" aria-checked={table === t} onClick={() => onChange(t)}
          className={cn('rounded-md px-2 py-1', table === t ? 'bg-white text-navy-900 shadow-sm' : 'text-slate-500')}>
          {t ? 'Jadual' : 'Carta'}
        </button>
      ))}
    </div>
  );
}
