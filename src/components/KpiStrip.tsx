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
    <span className={`inline-flex items-center gap-1 text-xs font-medium font-mono tabular-nums ${colorClass}`}>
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
    <span className={`inline-flex items-center gap-1 text-xs font-medium font-mono tabular-nums ${colorClass}`}>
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
      {/* KPI 1: Benzina */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between hover:border-slate-300 transition-colors duration-150">
        <div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-lg bg-sky-50 border border-sky-100 text-sky-700 inline-flex items-center justify-center shrink-0">
                <Fuel className="w-4 h-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-sm font-semibold text-slate-800 leading-tight">Benzina Self</h2>
                <span className="text-[11px] text-slate-500">Media MASE</span>
              </div>
            </div>
          </div>
          {loadingFuel && !latestWeekly ? (
            <div className="mt-3.5 h-9 w-36 bg-slate-100 rounded animate-pulse" />
          ) : (
            <div className="mt-3.5 flex items-baseline gap-2.5 flex-wrap">
              <span className="text-3xl font-bold tracking-tight text-slate-900 font-mono tabular-nums">
                {formatEurPerLiter(latestWeekly?.petrol)}
              </span>
            </div>
          )}
          <div className="mt-1.5 min-h-[20px]">
            {latestWeekly ? (
              <DeltaIndicator
                value={latestWeekly.petrolVar}
                label={`${formatCentsDelta(latestWeekly.petrolVar)} (${formatSignedPct(latestWeekly.petrolVarPct)})`}
              />
            ) : null}
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500 gap-2">
          <span className="truncate">
            MIMIT oggi:{' '}
            <strong className="font-mono tabular-nums text-slate-800">
              {formatEurPerLiter(mimit?.national.petrolSelf)}
            </strong>
          </span>
          <span className="shrink-0 font-mono tabular-nums">
            {latestWeekly ? formatItDate(latestWeekly.date) : '—'}
          </span>
        </div>
      </div>

      {/* KPI 2: Gasolio / Diesel */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between hover:border-slate-300 transition-colors duration-150">
        <div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-100 text-amber-700 inline-flex items-center justify-center shrink-0">
                <Gauge className="w-4 h-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-sm font-semibold text-slate-800 leading-tight">Gasolio Self</h2>
                <span className="text-[11px] text-slate-500">Media MASE</span>
              </div>
            </div>
          </div>
          {loadingFuel && !latestWeekly ? (
            <div className="mt-3.5 h-9 w-36 bg-slate-100 rounded animate-pulse" />
          ) : (
            <div className="mt-3.5 flex items-baseline gap-2.5 flex-wrap">
              <span className="text-3xl font-bold tracking-tight text-slate-900 font-mono tabular-nums">
                {formatEurPerLiter(latestWeekly?.diesel)}
              </span>
            </div>
          )}
          <div className="mt-1.5 min-h-[20px]">
            {latestWeekly ? (
              <DeltaIndicator
                value={latestWeekly.dieselVar}
                label={`${formatCentsDelta(latestWeekly.dieselVar)} (${formatSignedPct(latestWeekly.dieselVarPct)})`}
              />
            ) : null}
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500 gap-2">
          <span className="truncate">
            MIMIT oggi:{' '}
            <strong className="font-mono tabular-nums text-slate-800">
              {formatEurPerLiter(mimit?.national.dieselSelf)}
            </strong>
          </span>
          <span className="shrink-0 font-mono tabular-nums">
            {latestWeekly ? formatItDate(latestWeekly.date) : '—'}
          </span>
        </div>
      </div>

      {/* KPI 3: Petrolio Brent */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between hover:border-slate-300 transition-colors duration-150">
        <div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 text-slate-800 inline-flex items-center justify-center shrink-0">
                <Droplets className="w-4 h-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-sm font-semibold text-slate-800 leading-tight">Petrolio Brent</h2>
                <span className="text-[11px] text-slate-500">Spot U.S. EIA</span>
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

        <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500 gap-2">
          <span className="truncate">
            Equiv. greggio:{' '}
            <strong className="font-mono tabular-nums text-slate-800">
              {formatEurPerLiter(oil?.brentEurPerLiter)}
            </strong>
          </span>
          <span className="shrink-0 font-mono tabular-nums">
            {oil ? formatItDate(oil.brent.latestDate) : '—'}
          </span>
        </div>
      </div>

      {/* KPI 4: Petrolio WTI */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between hover:border-slate-300 transition-colors duration-150">
        <div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-100 text-emerald-700 inline-flex items-center justify-center shrink-0">
                <Globe className="w-4 h-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-sm font-semibold text-slate-800 leading-tight">Petrolio WTI</h2>
                <span className="text-[11px] text-slate-500">Spot U.S. EIA</span>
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

        <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500 gap-2">
          <span className="truncate">
            Spread Brent–WTI:{' '}
            <strong className="font-mono tabular-nums text-slate-800">
              {oil ? `${oil.brentWtiSpreadUsd > 0 ? '+' : ''}${oil.brentWtiSpreadUsd.toFixed(2)} $` : '—'}
            </strong>
          </span>
          <span className="shrink-0 font-mono tabular-nums">
            BCE {oil ? oil.eurUsd.toFixed(4) : '—'}
          </span>
        </div>
      </div>
    </section>
  );
}
