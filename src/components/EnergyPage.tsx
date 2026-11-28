import { AlertCircle, Minus, RefreshCw, TrendingDown, TrendingUp } from 'lucide-react';
import type { EnergyMarketResponse } from '../types/market.ts';
import {
  formatEurPerKwh,
  formatEurPerMwh,
  formatEurPerSmc,
  formatItDate,
  formatItTime,
  formatMonthLabel,
  formatSignedCentsKwh,
  formatSignedPct,
  formatUsd,
} from '../utils/formatters.ts';
import { EnergyCharts } from './EnergyCharts.tsx';
import { EnergyHistoryTable } from './EnergyHistoryTable.tsx';

interface EnergyPageProps {
  data: EnergyMarketResponse | null;
  loading: boolean;
  errorMsg: string | null;
  onRefresh: () => void;
}

function EnergyDelta({ value, label }: { value: number | null | undefined; label: string }) {
  if (value == null || !Number.isFinite(value)) {
    return <span className="text-xs text-slate-400 font-mono tabular-nums">—</span>;
  }
  const isUp = value > 0.0001;
  const isDown = value < -0.0001;
  const color = isUp ? 'text-red-700' : isDown ? 'text-emerald-700' : 'text-slate-600';
  const Icon = isUp ? TrendingUp : isDown ? TrendingDown : Minus;

  return (
    <span className={`inline-flex items-center gap-1 text-xs font-medium font-mono tabular-nums ${color}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

export function EnergyPage({ data, loading, errorMsg, onRefresh }: EnergyPageProps) {
  const latestWeek = data?.electricity.latestWeek ?? null;
  const latestArera = data?.gas.latestArera ?? null;
  const latestTtf = data?.gas.latestTtf ?? null;
  const latestRetail = data?.retailEurostat.latest ?? null;

  return (
    <div className="space-y-8">
      {/* Hero & Metadata Strip */}
      <section id="energia-panoramica" className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 text-balance">
            Prezzi Luce e Gas Naturale in Italia
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
            <span>Open Data ufficiali: Energy-Charts / ENTSO-E (CC BY 4.0)</span>
            <span aria-hidden="true">·</span>
            <span>ARERA CMEM,m</span>
            <span aria-hidden="true">·</span>
            <span>Eurostat</span>
            <span aria-hidden="true">·</span>
            <span>U.S. EIA / FRED &amp; BCE</span>
            {data && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  Ultimo check {formatItTime(data.fetchedAt)}
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Aggiorna dati luce e gas
          </button>
        </div>
      </section>

      {errorMsg && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 flex items-center justify-between gap-4 text-xs text-red-800"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            className="px-3 py-1.5 font-semibold bg-white border border-red-200 rounded-md hover:bg-red-100/50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Riprova
          </button>
        </div>
      )}

      {/* 4-Column KPI Strip */}
      <section aria-label="Indicatori principali luce e gas" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* KPI 1: Luce Settimanale */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-700">Luce Ingrosso (Sett.)</h2>
              <span className="text-xs text-slate-500">IT-North</span>
            </div>
            {loading && !latestWeek ? (
              <div className="mt-3 h-9 w-36 bg-slate-100 rounded animate-pulse" />
            ) : (
              <div className="mt-2.5 flex items-baseline gap-2.5 flex-wrap">
                <span className="text-3xl font-bold tracking-tight text-slate-900 font-mono tabular-nums">
                  {formatEurPerKwh(latestWeek?.eurPerKwh)}
                </span>
                <span className="text-sm font-medium text-slate-500 font-mono tabular-nums">
                  ({formatEurPerMwh(latestWeek?.eurPerMwh)})
                </span>
              </div>
            )}
            <div className="mt-1.5 min-h-[20px]">
              {latestWeek && (
                <EnergyDelta
                  value={latestWeek.varCentsKwh}
                  label={`${formatSignedCentsKwh(latestWeek.varCentsKwh)} (${formatSignedPct(latestWeek.varPct)})`}
                />
              )}
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500 gap-2">
            <span className="truncate">
              Oggi:{' '}
              <strong className="font-mono tabular-nums text-slate-800">
                {formatEurPerMwh(data?.electricity.latestDay?.eurPerMwh)}
              </strong>
            </span>
            <span className="shrink-0 font-mono tabular-nums">
              {latestWeek ? formatItDate(latestWeek.weekStart) : '—'}
            </span>
          </div>
        </div>

        {/* KPI 2: Gas ARERA CMEM,m */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-700">Gas ARERA CMEM,m</h2>
              <span className="text-xs text-slate-500">PSV Italia</span>
            </div>
            {loading && !latestArera ? (
              <div className="mt-3 h-9 w-36 bg-slate-100 rounded animate-pulse" />
            ) : (
              <div className="mt-2.5 flex items-baseline gap-2.5 flex-wrap">
                <span className="text-3xl font-bold tracking-tight text-slate-900 font-mono tabular-nums">
                  {formatEurPerSmc(latestArera?.areraEurPerSmc)}
                </span>
                <span className="text-sm font-medium text-slate-500 font-mono tabular-nums">
                  ({formatEurPerMwh(latestArera?.areraEurPerMwh)})
                </span>
              </div>
            )}
            <div className="mt-1.5 min-h-[20px]">
              {latestArera && (
                <EnergyDelta
                  value={latestArera.areraVarPct}
                  label={`${latestArera.areraVarSmc != null ? `${latestArera.areraVarSmc > 0 ? '+' : ''}${latestArera.areraVarSmc.toFixed(3)} €/Smc` : '—'} (${formatSignedPct(latestArera.areraVarPct)})`}
                />
              )}
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500 gap-2">
            <span className="truncate">Tutela Vulnerabilità</span>
            <span className="shrink-0 font-mono tabular-nums">
              {latestArera ? formatMonthLabel(latestArera.month) : '—'}
            </span>
          </div>
        </div>

        {/* KPI 3: Gas Europeo TTF */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-700">Gas Europeo TTF</h2>
              <span className="text-xs text-slate-500">U.S. EIA / FRED</span>
            </div>
            {loading && !latestTtf ? (
              <div className="mt-3 h-9 w-36 bg-slate-100 rounded animate-pulse" />
            ) : (
              <div className="mt-2.5 flex items-baseline gap-2.5 flex-wrap">
                <span className="text-3xl font-bold tracking-tight text-slate-900 font-mono tabular-nums">
                  {formatEurPerMwh(latestTtf?.ttfEurPerMwh)}
                </span>
                <span className="text-sm font-medium text-slate-500 font-mono tabular-nums">
                  {formatUsd(latestTtf?.ttfUsdPerMmbtu)}/MMBtu
                </span>
              </div>
            )}
            <div className="mt-1.5 min-h-[20px]">
              {latestTtf && (
                <EnergyDelta
                  value={latestTtf.ttfVarPct}
                  label={`Var. mensile ${formatSignedPct(latestTtf.ttfVarPct)}`}
                />
              )}
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500 gap-2">
            <span className="truncate">
              Equiv. grezzo:{' '}
              <strong className="font-mono tabular-nums text-slate-800">
                {formatEurPerSmc(latestTtf?.ttfEurPerSmc)}
              </strong>
            </span>
            <span className="shrink-0 font-mono tabular-nums">
              {latestTtf ? formatMonthLabel(latestTtf.month) : '—'}
            </span>
          </div>
        </div>

        {/* KPI 4: Bolletta Domestica Italia (Eurostat) */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-700">Bolletta Domestica IT</h2>
              <span className="text-xs text-slate-500">Eurostat</span>
            </div>
            {loading && !latestRetail ? (
              <div className="mt-3 h-9 w-36 bg-slate-100 rounded animate-pulse" />
            ) : (
              <div className="mt-2.5 flex items-baseline gap-2.5 flex-wrap">
                <span className="text-3xl font-bold tracking-tight text-slate-900 font-mono tabular-nums">
                  {formatEurPerKwh(latestRetail?.elecInclTax)}
                </span>
                <span className="text-xs font-medium text-slate-500">Luce incl. tasse</span>
              </div>
            )}
            <div className="mt-1.5 min-h-[20px] text-xs font-mono tabular-nums text-slate-700">
              Gas: <strong>{formatEurPerKwh(latestRetail?.gasInclTaxKwh)}</strong> (~{formatEurPerSmc(latestRetail?.gasInclTaxSmc)})
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500 gap-2">
            <span className="truncate">Media consumatori finali</span>
            <span className="shrink-0 font-mono tabular-nums">
              {latestRetail ? latestRetail.period : '—'}
            </span>
          </div>
        </div>
      </section>

      <EnergyCharts data={data} loading={loading} />
      <EnergyHistoryTable data={data} loading={loading} />
    </div>
  );
}
