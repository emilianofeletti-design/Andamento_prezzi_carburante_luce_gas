import { Droplets, Fuel, Gauge, Globe, Minus, TrendingDown, TrendingUp } from 'lucide-react';
import type { MimitDailyResponse, OilMarketResponse, WeeklyFuelPoint } from '../types/market.ts';
import {
  formatCentsDelta,
  formatEur,
  formatEurPerLiter,
  formatItDate,
  formatSignedPct,
  formatUsd,
} from '../utils/formatters.ts';

interface KpiStripProps {
  latestWeekly: WeeklyFuelPoint | null;
  mimit: MimitDailyResponse | null;
  oil: OilMarketResponse | null;
  loadingFuel: boolean;
  loadingOil: boolean;
}

function DeltaIndicator({
  value,
  label,
}: {
  value: number | null | undefined;
  label: string;
}) {
  if (value == null || !Number.isFinite(value)) {
    return <span className="text-xs text-slate-400 font-mono tabular-nums">—</span>;
  }

  const isUp = value > 0.0001;
  const isDown = value < -0.0001;

  const colorClass = isUp
    ? 'text-red-700'
    : isDown
      ? 'text-emerald-700'
      : 'text-slate-600';

  const Icon = isUp ? TrendingUp : isDown ? TrendingDown : Minus;

  return (
    <span className={`inline-flex items-center gap-1 text-xs font-semibold font-mono tabular-nums ${colorClass}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

function OilDeltaIndicator({
  change,
  changePct,
}: {
  change: number | null | undefined;
  changePct: number | null | undefined;
}) {
  if (change == null || changePct == null) {
    return <span className="text-xs text-slate-400 font-mono tabular-nums">—</span>;
  }

  const isUp = change > 0.001;
  const isDown = change < -0.001;

  const colorClass = isUp
    ? 'text-emerald-700'
    : isDown
      ? 'text-red-700'
      : 'text-slate-600';

  const Icon = isUp ? TrendingUp : isDown ? TrendingDown : Minus;
  const sign = change > 0 ? '+' : '';

  return (
    <span className={`inline-flex items-center gap-1 text-xs font-semibold font-mono tabular-nums ${colorClass}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>
        {sign}
        {change.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} $ ({formatSignedPct(changePct)})
      </span>
    </span>
  );
}

export function KpiStrip({
  latestWeekly,
  mimit,
  oil,
  loadingFuel,
  loadingOil,
}: KpiStripProps) {
  return (
    <section aria-label="Indicatori principali" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {/* KPI 1: Benzina (Emerald Accent) */}
      <div className="bg-gradient-to-b from-emerald-50/55 via-white to-white border border-slate-200 border-t-4 border-t-emerald-500 rounded-xl p-5 flex flex-col justify-between shadow-2xs hover:shadow-md transition-all duration-150">
        <div>
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-sm shadow-emerald-500/25 inline-flex items-center justify-center shrink-0">
                <Fuel className="w-4 h-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-sm font-bold text-slate-900 leading-tight">Benzina Self</h2>
                <span className="text-[11px] font-medium text-emerald-700">
                  {mimit?.national.petrolSelf != null ? 'Media Giornaliera MIMIT' : 'Media Nazionale MASE'}
                </span>
              </div>
            </div>
            <span className="shrink-0 text-[11px] font-mono tabular-nums font-medium text-emerald-800 bg-emerald-50 border border-emerald-200/80 px-1.5 py-0.5 rounded">
              {mimit?.extractedDate
                ? formatItDate(mimit.extractedDate)
                : latestWeekly
                  ? formatItDate(latestWeekly.date)
                  : '—'}
            </span>
          </div>
          {loadingFuel && !latestWeekly && !mimit ? (
            <div className="mt-3.5 h-9 w-36 bg-slate-100 rounded animate-pulse" />
          ) : (
            <div className="mt-3.5 flex items-baseline gap-2.5 flex-wrap">
              <span className="text-3xl font-bold tracking-tight text-slate-900 font-mono tabular-nums">
                {formatEurPerLiter(mimit?.national.petrolSelf ?? latestWeekly?.petrol)}
              </span>
            </div>
          )}
          <div className="mt-1.5 min-h-[20px]">
            {latestWeekly ? (
              <DeltaIndicator
                value={latestWeekly.petrolVar}
                label={`Sett. MASE: ${formatCentsDelta(latestWeekly.petrolVar)} (${formatSignedPct(latestWeekly.petrolVarPct)})`}
              />
            ) : null}
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-emerald-100 flex items-center justify-between text-xs text-slate-600 gap-2">
          <span className="truncate">
            Media sett. MASE:{' '}
            <strong className="font-mono tabular-nums text-emerald-900">
              {formatEurPerLiter(latestWeekly?.petrol)}
            </strong>
          </span>
          <span className="shrink-0 font-mono tabular-nums text-slate-500">
            {latestWeekly ? formatItDate(latestWeekly.date) : '—'}
          </span>
        </div>
      </div>

      {/* KPI 2: Gasolio / Diesel (Amber Accent) */}
      <div className="bg-gradient-to-b from-amber-50/55 via-white to-white border border-slate-200 border-t-4 border-t-amber-500 rounded-xl p-5 flex flex-col justify-between shadow-2xs hover:shadow-md transition-all duration-150">
        <div>
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-lg bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-sm shadow-amber-500/25 inline-flex items-center justify-center shrink-0">
                <Gauge className="w-4 h-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-sm font-bold text-slate-900 leading-tight">Gasolio Self</h2>
                <span className="text-[11px] font-medium text-amber-700">
                  {mimit?.national.dieselSelf != null ? 'Media Giornaliera MIMIT' : 'Media Nazionale MASE'}
                </span>
              </div>
            </div>
            <span className="shrink-0 text-[11px] font-mono tabular-nums font-medium text-amber-900 bg-amber-50 border border-amber-200/80 px-1.5 py-0.5 rounded">
              {mimit?.extractedDate
                ? formatItDate(mimit.extractedDate)
                : latestWeekly
                  ? formatItDate(latestWeekly.date)
                  : '—'}
            </span>
          </div>
          {loadingFuel && !latestWeekly && !mimit ? (
            <div className="mt-3.5 h-9 w-36 bg-slate-100 rounded animate-pulse" />
          ) : (
            <div className="mt-3.5 flex items-baseline gap-2.5 flex-wrap">
              <span className="text-3xl font-bold tracking-tight text-slate-900 font-mono tabular-nums">
                {formatEurPerLiter(mimit?.national.dieselSelf ?? latestWeekly?.diesel)}
              </span>
            </div>
          )}
          <div className="mt-1.5 min-h-[20px]">
            {latestWeekly ? (
              <DeltaIndicator
                value={latestWeekly.dieselVar}
                label={`Sett. MASE: ${formatCentsDelta(latestWeekly.dieselVar)} (${formatSignedPct(latestWeekly.dieselVarPct)})`}
              />
            ) : null}
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-amber-100 flex items-center justify-between text-xs text-slate-600 gap-2">
          <span className="truncate">
            Media sett. MASE:{' '}
            <strong className="font-mono tabular-nums text-amber-900">
              {formatEurPerLiter(latestWeekly?.diesel)}
            </strong>
          </span>
          <span className="shrink-0 font-mono tabular-nums text-slate-500">
            {latestWeekly ? formatItDate(latestWeekly.date) : '—'}
          </span>
        </div>
      </div>

      {/* KPI 3: Petrolio Brent (Sky/Blue Accent) */}
      <div className="bg-gradient-to-b from-sky-50/55 via-white to-white border border-slate-200 border-t-4 border-t-sky-500 rounded-xl p-5 flex flex-col justify-between shadow-2xs hover:shadow-md transition-all duration-150">
        <div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-lg bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-sm shadow-sky-500/25 inline-flex items-center justify-center shrink-0">
                <Droplets className="w-4 h-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-sm font-bold text-slate-900 leading-tight">Petrolio Brent</h2>
                <span className="text-[11px] font-medium text-sky-700">Benchmark Europa (EIA)</span>
              </div>
            </div>
          </div>
          {loadingOil && !oil ? (
            <div className="mt-3.5 h-9 w-36 bg-slate-100 rounded animate-pulse" />
          ) : (
            <div className="mt-3.5 flex items-baseline gap-2.5 flex-wrap">
              <span className="text-3xl font-bold tracking-tight text-slate-900 font-mono tabular-nums">
                {formatUsd(oil?.brent.price)}
              </span>
              <span className="text-sm font-medium text-slate-500 font-mono tabular-nums">
                /bbl · {formatEur(oil?.brentEurPerBarrel)}
              </span>
            </div>
          )}
          <div className="mt-1.5 min-h-[20px]">
            {oil ? (
              <OilDeltaIndicator change={oil.brent.change} changePct={oil.brent.changePercent} />
            ) : null}
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-sky-100 flex items-center justify-between text-xs text-slate-600 gap-2">
          <span className="truncate">
            Equiv. greggio:{' '}
            <strong className="font-mono tabular-nums text-sky-900">
              {formatEurPerLiter(oil?.brentEurPerLiter)}
            </strong>
          </span>
          <span className="shrink-0 font-mono tabular-nums text-slate-500">
            {oil ? formatItDate(oil.brent.latestDate) : '—'}
          </span>
        </div>
      </div>

      {/* KPI 4: Petrolio WTI & Cambio BCE (Violet/Indigo Accent) */}
      <div className="bg-gradient-to-b from-violet-50/55 via-white to-white border border-slate-200 border-t-4 border-t-violet-500 rounded-xl p-5 flex flex-col justify-between shadow-2xs hover:shadow-md transition-all duration-150">
        <div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-lg bg-gradient-to-br from-violet-500 to-indigo-600 text-white shadow-sm shadow-violet-500/25 inline-flex items-center justify-center shrink-0">
                <Globe className="w-4 h-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-sm font-bold text-slate-900 leading-tight">Petrolio WTI</h2>
                <span className="text-[11px] font-medium text-violet-700">Spot U.S. EIA &amp; BCE</span>
              </div>
            </div>
          </div>
          {loadingOil && !oil ? (
            <div className="mt-3.5 h-9 w-36 bg-slate-100 rounded animate-pulse" />
          ) : (
            <div className="mt-3.5 flex items-baseline gap-2.5 flex-wrap">
              <span className="text-3xl font-bold tracking-tight text-slate-900 font-mono tabular-nums">
                {formatUsd(oil?.wti.price)}
              </span>
              <span className="text-sm font-medium text-slate-500 font-mono tabular-nums">
                /bbl · {formatEur(oil?.wtiEurPerBarrel)}
              </span>
            </div>
          )}
          <div className="mt-1.5 min-h-[20px]">
            {oil ? (
              <OilDeltaIndicator change={oil.wti.change} changePct={oil.wti.changePercent} />
            ) : null}
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-violet-100 flex items-center justify-between text-xs text-slate-600 gap-2">
          <span className="truncate">
            Spread Brent–WTI:{' '}
            <strong className="font-mono tabular-nums text-violet-900">
              {oil ? `${oil.brentWtiSpreadUsd > 0 ? '+' : ''}${oil.brentWtiSpreadUsd.toFixed(2)} $` : '—'}
            </strong>
          </span>
          <span className="shrink-0 font-mono tabular-nums text-slate-500">
            BCE {oil ? oil.eurUsd.toFixed(4) : '—'}
          </span>
        </div>
      </div>
    </section>
  );
}
