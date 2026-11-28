import {
  AlertCircle,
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
    <span className={`inline-flex items-center gap-1 text-xs font-medium font-mono tabular-nums ${color}`}>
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
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
              <span>Energy-Charts / ENTSO-E (CC BY 4.0)</span>
              <span aria-hidden="true">·</span>
              <span>ARERA CMEM,m</span>
              <span aria-hidden="true">·</span>
              <span>Eurostat &amp; U.S. EIA</span>
              {data && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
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
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Simula la tua bolletta annua
              </button>
            )}
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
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

      {/* 4-Column KPI Strip */}
      <section aria-label="Indicatori principali luce e gas" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* KPI 1: Luce Settimanale */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between hover:border-slate-300 transition-colors duration-150">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-lg bg-sky-50 border border-sky-100 text-sky-700 inline-flex items-center justify-center shrink-0">
                <Zap className="w-4 h-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-sm font-semibold text-slate-800 leading-tight">Luce Ingrosso (Sett.)</h2>
                <span className="text-[11px] text-slate-500">IT-North</span>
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
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between hover:border-slate-300 transition-colors duration-150">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-100 text-amber-700 inline-flex items-center justify-center shrink-0">
                <Flame className="w-4 h-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-sm font-semibold text-slate-800 leading-tight">Gas ARERA CMEM,m</h2>
                <span className="text-[11px] text-slate-500">PSV Italia</span>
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
          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500 gap-2">
            <span className="truncate">Tutela Vulnerabilità</span>
            <span className="shrink-0 font-mono tabular-nums">
              {latestArera ? formatMonthLabel(latestArera.month) : '—'}
            </span>
          </div>
        </div>

        {/* KPI 3: Gas Europeo TTF */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between hover:border-slate-300 transition-colors duration-150">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 text-slate-800 inline-flex items-center justify-center shrink-0">
                <Globe className="w-4 h-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-sm font-semibold text-slate-800 leading-tight">Gas Europeo TTF</h2>
                <span className="text-[11px] text-slate-500">U.S. EIA / FRED</span>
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
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between hover:border-slate-300 transition-colors duration-150">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-100 text-emerald-700 inline-flex items-center justify-center shrink-0">
                <Receipt className="w-4 h-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-sm font-semibold text-slate-800 leading-tight">Bolletta Domestica IT</h2>
                <span className="text-[11px] text-slate-500">Eurostat</span>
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
