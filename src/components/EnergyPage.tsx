import {
  AlertCircle,
  Calculator,
  Flame,
  Globe,
  Minus,
  Receipt,
  RefreshCw,
  TrendingDown,
  TrendingUp,
  Zap,
} from 'lucide-react';
import heroEnergyImg from '../assets/images/hero_energy_grid_1795901259058.jpg';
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
import { EditorialImage } from './EditorialImage.tsx';
import { EnergyCharts } from './EnergyCharts.tsx';
import { EnergyHistoryTable } from './EnergyHistoryTable.tsx';

interface EnergyPageProps {
  data: EnergyMarketResponse | null;
  loading: boolean;
  errorMsg: string | null;
  onRefresh: () => void;
  onOpenSimulator?: () => void;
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
    <span className={`inline-flex items-center gap-1 text-xs font-semibold font-mono tabular-nums ${color}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

export function EnergyPage({ data, loading, errorMsg, onRefresh, onOpenSimulator }: EnergyPageProps) {
  const latestWeek = data?.electricity.latestWeek ?? null;
  const latestArera = data?.gas.latestArera ?? null;
  const latestTtf = data?.gas.latestTtf ?? null;
  const latestRetail = data?.retailEurostat.latest ?? null;

  return (
    <div className="space-y-8">
      {/* Editorial 2-Column Hero Split */}
      <section
        id="energia-panoramica"
        className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch"
      >
        <div className="lg:col-span-7 bg-gradient-to-br from-amber-50/45 via-white to-sky-50/35 border border-slate-200 border-l-4 border-l-amber-500 rounded-xl p-6 sm:p-8 flex flex-col justify-between gap-6 shadow-2xs">
          <div>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-amber-800">
              <span>Energy-Charts / ENTSO-E (CC BY 4.0)</span>
              <span aria-hidden="true">·</span>
              <span>ARERA CMEM,m</span>
              <span aria-hidden="true">·</span>
              <span>Eurostat &amp; U.S. EIA</span>
              {data && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums text-slate-500">
                    Ultimo check {formatItTime(data.fetchedAt)}
                  </span>
                </>
              )}
            </div>

            <h1 className="mt-3 text-2xl sm:text-4xl font-bold tracking-tight text-slate-900 text-balance leading-[1.12]">
              Prezzi Luce e Gas Naturale in Italia
            </h1>

            <p className="mt-3 text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl">
              Controlla le variazioni settimanali dell&apos;elettricità all&apos;ingrosso, l&apos;indice ufficiale ARERA del gas per le famiglie e quanto pesano tasse e oneri sulla bolletta finale.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            {onOpenSimulator && (
              <button
                type="button"
                onClick={onOpenSimulator}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-gradient-to-r from-violet-600 to-indigo-600 rounded-lg hover:from-violet-700 hover:to-indigo-700 shadow-xs shadow-violet-600/20 transition-all whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Calculator className="w-3.5 h-3.5" aria-hidden="true" />
                Simula la tua bolletta annua
              </button>
            )}
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100/80 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-amber-700 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              Aggiorna dati luce e gas
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 flex">
          <EditorialImage
            src={heroEnergyImg}
            alt="Rete elettrica e impianti solari sulle colline italiane all'alba"
            kicker="Mercato elettrico e gas"
            caption="Prezzi all'ingrosso Italia Nord, tariffe ARERA e composizione bolletta"
            className="w-full min-h-[220px] lg:h-full"
          />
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

      {/* 4-Column Color-Coded KPI Strip */}
      <section aria-label="Indicatori principali luce e gas" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* KPI 1: Luce Settimanale (Sky/Blue Accent) */}
        <div className="bg-gradient-to-b from-sky-50/55 via-white to-white border border-slate-200 border-t-4 border-t-sky-500 rounded-xl p-5 flex flex-col justify-between shadow-2xs hover:shadow-md transition-all duration-150">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-lg bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-sm shadow-sky-500/25 inline-flex items-center justify-center shrink-0">
                <Zap className="w-4 h-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-sm font-bold text-slate-900 leading-tight">Luce Ingrosso (Sett.)</h2>
                <span className="text-[11px] font-medium text-sky-700">Borsa Elettrica IT-North</span>
              </div>
            </div>
            {loading && !latestWeek ? (
              <div className="mt-3.5 h-9 w-36 bg-slate-100 rounded animate-pulse" />
            ) : (
              <div className="mt-3.5 flex items-baseline gap-2.5 flex-wrap">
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
          <div className="mt-4 pt-3 border-t border-sky-100 flex items-center justify-between text-xs text-slate-600 gap-2">
            <span className="truncate">
              Oggi:{' '}
              <strong className="font-mono tabular-nums text-sky-900">
                {formatEurPerMwh(data?.electricity.latestDay?.eurPerMwh)}
              </strong>
            </span>
            <span className="shrink-0 font-mono tabular-nums text-slate-500">
              {latestWeek ? formatItDate(latestWeek.weekStart) : '—'}
            </span>
          </div>
        </div>

        {/* KPI 2: Gas ARERA CMEM,m (Amber/Orange Accent) */}
        <div className="bg-gradient-to-b from-amber-50/55 via-white to-white border border-slate-200 border-t-4 border-t-amber-500 rounded-xl p-5 flex flex-col justify-between shadow-2xs hover:shadow-md transition-all duration-150">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-lg bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-sm shadow-amber-500/25 inline-flex items-center justify-center shrink-0">
                <Flame className="w-4 h-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-sm font-bold text-slate-900 leading-tight">Gas ARERA CMEM,m</h2>
                <span className="text-[11px] font-medium text-amber-700">Indice PSV Italia</span>
              </div>
            </div>
            {loading && !latestArera ? (
              <div className="mt-3.5 h-9 w-36 bg-slate-100 rounded animate-pulse" />
            ) : (
              <div className="mt-3.5 flex items-baseline gap-2.5 flex-wrap">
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
          <div className="mt-4 pt-3 border-t border-amber-100 flex items-center justify-between text-xs text-slate-600 gap-2">
            <span className="truncate font-medium text-amber-900">Tutela Vulnerabilità</span>
            <span className="shrink-0 font-mono tabular-nums text-slate-500">
              {latestArera ? formatMonthLabel(latestArera.month) : '—'}
            </span>
          </div>
        </div>

        {/* KPI 3: Gas Europeo TTF (Violet/Indigo Accent) */}
        <div className="bg-gradient-to-b from-violet-50/55 via-white to-white border border-slate-200 border-t-4 border-t-violet-500 rounded-xl p-5 flex flex-col justify-between shadow-2xs hover:shadow-md transition-all duration-150">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-lg bg-gradient-to-br from-violet-500 to-indigo-600 text-white shadow-sm shadow-violet-500/25 inline-flex items-center justify-center shrink-0">
                <Globe className="w-4 h-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-sm font-bold text-slate-900 leading-tight">Gas Europeo TTF</h2>
                <span className="text-[11px] font-medium text-violet-700">Benchmark U.S. EIA / FRED</span>
              </div>
            </div>
            {loading && !latestTtf ? (
              <div className="mt-3.5 h-9 w-36 bg-slate-100 rounded animate-pulse" />
            ) : (
              <div className="mt-3.5 flex items-baseline gap-2.5 flex-wrap">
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
          <div className="mt-4 pt-3 border-t border-violet-100 flex items-center justify-between text-xs text-slate-600 gap-2">
            <span className="truncate">
              Equiv. grezzo:{' '}
              <strong className="font-mono tabular-nums text-violet-900">
                {formatEurPerSmc(latestTtf?.ttfEurPerSmc)}
              </strong>
            </span>
            <span className="shrink-0 font-mono tabular-nums text-slate-500">
              {latestTtf ? formatMonthLabel(latestTtf.month) : '—'}
            </span>
          </div>
        </div>

        {/* KPI 4: Bolletta Domestica Italia (Emerald Accent) */}
        <div className="bg-gradient-to-b from-emerald-50/55 via-white to-white border border-slate-200 border-t-4 border-t-emerald-500 rounded-xl p-5 flex flex-col justify-between shadow-2xs hover:shadow-md transition-all duration-150">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-sm shadow-emerald-500/25 inline-flex items-center justify-center shrink-0">
                <Receipt className="w-4 h-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-sm font-bold text-slate-900 leading-tight">Bolletta Domestica IT</h2>
                <span className="text-[11px] font-medium text-emerald-700">Media Famiglie Eurostat</span>
              </div>
            </div>
            {loading && !latestRetail ? (
              <div className="mt-3.5 h-9 w-36 bg-slate-100 rounded animate-pulse" />
            ) : (
              <div className="mt-3.5 flex items-baseline gap-2.5 flex-wrap">
                <span className="text-3xl font-bold tracking-tight text-slate-900 font-mono tabular-nums">
                  {formatEurPerKwh(latestRetail?.elecInclTax)}
                </span>
                <span className="text-xs font-medium text-slate-500">Luce incl. tasse</span>
              </div>
            )}
            <div className="mt-1.5 min-h-[20px] text-xs font-mono tabular-nums text-slate-700">
              Gas: <strong className="text-emerald-900">{formatEurPerKwh(latestRetail?.gasInclTaxKwh)}</strong> (~{formatEurPerSmc(latestRetail?.gasInclTaxSmc)})
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-emerald-100 flex items-center justify-between text-xs text-slate-600 gap-2">
            <span className="truncate">Media consumatori finali</span>
            <span className="shrink-0 font-mono tabular-nums text-slate-500">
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
