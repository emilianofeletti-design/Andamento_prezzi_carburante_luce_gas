import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { EnergyMarketResponse, MonthlyGasPoint, WeeklyElectricityPoint } from '../types/market.ts';
import {
  formatEurPerKwh,
  formatEurPerMwh,
  formatEurPerSmc,
  formatItDate,
  formatMonthLabel,
  formatMonthYear,
  formatShortDate,
  formatSignedCentsKwh,
  formatSignedPct,
} from '../utils/formatters.ts';

type EnergyChartMode = 'elec-var' | 'elec-price' | 'gas-trend';

interface EnergyChartsProps {
  data: EnergyMarketResponse | null;
  loading: boolean;
}

const ELEC_WINDOWS = [
  { key: 12, label: '12S' },
  { key: 26, label: '26S' },
  { key: 52, label: '52S' },
  { key: 104, label: '2A' },
  { key: 260, label: '5A' },
  { key: 0, label: 'MAX' },
] as const;

const GAS_WINDOWS = [
  { key: 12, label: '1A' },
  { key: 24, label: '2A' },
  { key: 60, label: '5A' },
  { key: 120, label: '10A' },
  { key: 0, label: 'MAX' },
] as const;

interface TooltipPayloadItem {
  payload?: Record<string, unknown>;
}

function ElecTooltip({ active, payload }: { active?: boolean; payload?: TooltipPayloadItem[] }) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload as WeeklyElectricityPoint | undefined;
  if (!row) return null;

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-3 shadow-sm text-xs min-w-[215px]">
      <div className="font-semibold text-slate-900 pb-2 mb-2 border-b border-slate-100">
        Settimana del {formatItDate(row.weekStart)}
      </div>
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-4">
          <span className="text-sky-700 font-medium">Prezzo medio</span>
          <span className="font-mono tabular-nums font-semibold text-slate-900">
            {formatEurPerMwh(row.eurPerMwh)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4 text-[11px] text-slate-500">
          <span>Equivalente</span>
          <span className="font-mono tabular-nums">{formatEurPerKwh(row.eurPerKwh, 4)}</span>
        </div>
        {row.varCentsKwh != null && (
          <div className="flex items-center justify-between gap-4 pt-1 border-t border-slate-100">
            <span className="text-slate-600">Var. settimanale</span>
            <span
              className={`font-mono tabular-nums font-semibold ${
                row.varCentsKwh > 0
                  ? 'text-red-700'
                  : row.varCentsKwh < 0
                    ? 'text-emerald-700'
                    : 'text-slate-600'
              }`}
            >
              {formatSignedCentsKwh(row.varCentsKwh)} ({formatSignedPct(row.varPct)})
            </span>
          </div>
        )}
        <div className="flex items-center justify-between gap-4 text-[11px] text-slate-500">
          <span>Min / Max giorno</span>
          <span className="font-mono tabular-nums">
            {row.minDailyEurMwh.toFixed(1)} – {row.maxDailyEurMwh.toFixed(1)} €/MWh
          </span>
        </div>
      </div>
    </div>
  );
}

function GasTooltip({ active, payload }: { active?: boolean; payload?: TooltipPayloadItem[] }) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload as MonthlyGasPoint | undefined;
  if (!row) return null;

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-3 shadow-sm text-xs min-w-[225px]">
      <div className="font-semibold text-slate-900 pb-2 mb-2 border-b border-slate-100">
        {formatMonthLabel(row.month)}
      </div>
      <div className="space-y-1.5">
        {row.areraEurPerSmc != null && (
          <>
            <div className="flex items-center justify-between gap-4">
              <span className="text-amber-700 font-medium">ARERA CMEM,m</span>
              <span className="font-mono tabular-nums font-semibold text-slate-900">
                {formatEurPerSmc(row.areraEurPerSmc, 4)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4 text-[11px] text-slate-500">
              <span>ARERA (€/MWh)</span>
              <span className="font-mono tabular-nums">{formatEurPerMwh(row.areraEurPerMwh)}</span>
            </div>
            {row.areraVarPct != null && (
              <div className="flex items-center justify-between gap-4 text-[11px] text-slate-500">
                <span>Var. mensile ARERA</span>
                <span className={`font-mono tabular-nums ${row.areraVarPct > 0 ? 'text-red-700' : 'text-emerald-700'}`}>
                  {formatSignedPct(row.areraVarPct)}
                </span>
              </div>
            )}
          </>
        )}
        {row.ttfEurPerMwh != null && (
          <div className="flex items-center justify-between gap-4 pt-1 border-t border-slate-100">
            <span className="text-slate-700 font-medium">Gas Europeo TTF</span>
            <span className="font-mono tabular-nums font-semibold text-slate-900">
              {formatEurPerMwh(row.ttfEurPerMwh)}
            </span>
          </div>
        )}
        {row.ttfUsdPerMmbtu != null && (
          <div className="flex items-center justify-between gap-4 text-[11px] text-slate-500">
            <span>TTF ($/MMBtu)</span>
            <span className="font-mono tabular-nums">${row.ttfUsdPerMmbtu.toFixed(2)}</span>
          </div>
        )}
      </div>
    </div>
  );
}

export function EnergyCharts({ data, loading }: EnergyChartsProps) {
  const [mode, setMode] = useState<EnergyChartMode>('elec-var');
  const [elecWeeks, setElecWeeks] = useState<number>(52);
  const [gasMonths, setGasMonths] = useState<number>(60);

  const elecData = useMemo(() => {
    const raw = data?.electricity.weeklySeries ?? [];
    const sliced = elecWeeks === 0 ? raw : raw.slice(-elecWeeks);
    const useYear = elecWeeks === 0 || elecWeeks >= 104;
    return sliced.map((pt) => ({
      ...pt,
      shortDate: useYear ? formatMonthYear(pt.weekStart) : formatShortDate(pt.weekStart),
      varCentsVal: pt.varCentsKwh ?? 0,
    }));
  }, [data, elecWeeks]);

  const gasData = useMemo(() => {
    const raw = data?.gas.monthlySeries ?? [];
    const sliced = gasMonths === 0 ? raw : raw.slice(-gasMonths);
    return sliced.map((pt) => ({
      ...pt,
      shortDate: formatMonthYear(`${pt.month}-01`),
    }));
  }, [data, gasMonths]);

  const retail = data?.retailEurostat.latest ?? null;
  const elecTaxPct =
    retail && retail.elecInclTax && retail.elecTaxes != null
      ? Math.round((retail.elecTaxes / retail.elecInclTax) * 100)
      : null;
  const gasTaxPct =
    retail && retail.gasInclTaxKwh && retail.gasTaxesKwh != null
      ? Math.round((retail.gasTaxesKwh / retail.gasInclTaxKwh) * 100)
      : null;

  return (
    <section
      id="energia-variazioni"
      aria-label="Grafici variazioni luce e gas"
      className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch"
    >
      {/* Main Chart Card (8 cols) */}
      <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
        <div>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-100">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Variazioni Prezzi Luce e Gas Naturale
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {mode === 'gas-trend'
                  ? 'Serie mensile ARERA CMEM,m (€/Smc) e Gas Europeo TTF (€/MWh · U.S. EIA)'
                  : 'Mercato ingrosso elettrico Italia Nord (Energy-Charts / ENTSO-E · dal 2018)'}
              </p>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setMode('elec-var')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mode === 'elec-var' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Variazioni Luce
              </button>
              <button
                type="button"
                onClick={() => setMode('elec-price')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mode === 'elec-price' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Andamento Luce
              </button>
              <button
                type="button"
                onClick={() => setMode('gas-trend')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mode === 'gas-trend' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Gas ARERA &amp; TTF
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 py-4">
            <div className="flex items-center gap-4 text-xs text-slate-600">
              {mode === 'elec-var' ? (
                <span>Variazione settimanale prezzo medio ingrosso (c€/kWh)</span>
              ) : mode === 'elec-price' ? (
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-sky-700 inline-block" aria-hidden="true" />
                  Prezzo medio settimanale Luce (€/MWh)
                </span>
              ) : (
                <>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-amber-600 inline-block" aria-hidden="true" />
                    ARERA CMEM,m (€/Smc)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-slate-800 inline-block" aria-hidden="true" />
                    Gas Europeo TTF (€/MWh)
                  </span>
                </>
              )}
            </div>

            {mode === 'gas-trend' ? (
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {GAS_WINDOWS.map((w) => (
                  <button
                    key={w.key}
                    type="button"
                    onClick={() => setGasMonths(w.key)}
                    className={`px-2.5 py-1 text-xs font-mono font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      gasMonths === w.key
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {w.label}
                  </button>
                ))}
              </div>
            ) : (
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto max-w-full">
                {ELEC_WINDOWS.map((w) => (
                  <button
                    key={w.key}
                    type="button"
                    onClick={() => setElecWeeks(w.key)}
                    className={`px-2.5 py-1 text-xs font-mono font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      elecWeeks === w.key
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {w.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="h-[340px] w-full mt-1">
          {loading && !data ? (
            <div className="h-full w-full bg-slate-50 rounded-lg animate-pulse flex items-center justify-center text-xs text-slate-400">
              Caricamento dati ufficiali luce e gas...
            </div>
          ) : mode === 'elec-var' ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={elecData} margin={{ top: 10, right: 12, left: -8, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="shortDate"
                  tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'IBM Plex Mono' }}
                  tickLine={false}
                  axisLine={{ stroke: '#CBD5E1' }}
                  minTickGap={26}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'IBM Plex Mono' }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v: number) => `${v > 0 ? '+' : ''}${v.toFixed(1)}c`}
                />
                <Tooltip content={<ElecTooltip />} cursor={{ fill: 'rgba(15, 23, 42, 0.04)' }} />
                <ReferenceLine y={0} stroke="#64748B" strokeWidth={1} />
                <Bar dataKey="varCentsVal" radius={[3, 3, 0, 0]} maxBarSize={18}>
                  {elecData.map((entry) => (
                    <Cell
                      key={`ev-${entry.weekStart}`}
                      fill={entry.varCentsVal > 0 ? '#DC2626' : '#059669'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : mode === 'elec-price' ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={elecData} margin={{ top: 10, right: 12, left: -4, bottom: 4 }}>
                <defs>
                  <linearGradient id="elecFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0369A1" stopOpacity={0.16} />
                    <stop offset="95%" stopColor="#0369A1" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="shortDate"
                  tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'IBM Plex Mono' }}
                  tickLine={false}
                  axisLine={{ stroke: '#CBD5E1' }}
                  minTickGap={26}
                />
                <YAxis
                  domain={['auto', 'auto']}
                  tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'IBM Plex Mono' }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v: number) => `${v.toFixed(0)} €`}
                />
                <Tooltip content={<ElecTooltip />} />
                <Area
                  type="monotone"
                  dataKey="eurPerMwh"
                  stroke="#0369A1"
                  strokeWidth={2}
                  fill="url(#elecFill)"
                  activeDot={{ r: 4 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={gasData} margin={{ top: 10, right: 8, left: -6, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="shortDate"
                  tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'IBM Plex Mono' }}
                  tickLine={false}
                  axisLine={{ stroke: '#CBD5E1' }}
                  minTickGap={28}
                />
                <YAxis
                  yAxisId="left"
                  domain={['auto', 'auto']}
                  tick={{ fontSize: 11, fill: '#B45309', fontFamily: 'IBM Plex Mono' }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v: number) => `${v.toFixed(2)} €`}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  domain={['auto', 'auto']}
                  tick={{ fontSize: 11, fill: '#334155', fontFamily: 'IBM Plex Mono' }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v: number) => `${v.toFixed(0)} €`}
                />
                <Tooltip content={<GasTooltip />} />
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="areraEurPerSmc"
                  name="ARERA CMEM,m (€/Smc)"
                  stroke="#D97706"
                  strokeWidth={2.5}
                  dot={false}
                  connectNulls
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="ttfEurPerMwh"
                  name="Gas TTF (€/MWh)"
                  stroke="#0F172A"
                  strokeWidth={1.8}
                  dot={false}
                  connectNulls
                />
              </ComposedChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Right Breakdown Card (4 cols) */}
      <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            Struttura Bolletta e Day-Ahead
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Prezzi finali domestici Eurostat ({retail?.period ?? '—'}) e mercato elettrico MGP
          </p>

          {/* Electricity retail tax breakdown */}
          <div className="mt-5 pt-4 border-t border-slate-100">
            <div className="flex items-baseline justify-between text-xs">
              <span className="font-semibold text-slate-800">Bolletta Luce Domestica</span>
              <span className="font-mono tabular-nums text-slate-500">
                {elecTaxPct !== null ? `${elecTaxPct}% imposte e oneri` : '—'}
              </span>
            </div>
            <div className="mt-2 h-2.5 w-full rounded-full bg-slate-100 overflow-hidden flex">
              <div
                className="bg-sky-700 h-full transition-all duration-300"
                style={{ width: elecTaxPct !== null ? `${100 - elecTaxPct}%` : '50%' }}
              />
              <div
                className="bg-slate-300 h-full transition-all duration-300"
                style={{ width: elecTaxPct !== null ? `${elecTaxPct}%` : '50%' }}
              />
            </div>
            <div className="mt-2 flex items-center justify-between text-xs text-slate-600 font-mono tabular-nums">
              <span>Netto: {formatEurPerKwh(retail?.elecExclTax)}</span>
              <span>Imposte: {formatEurPerKwh(retail?.elecTaxes)}</span>
            </div>
          </div>

          {/* Gas retail tax breakdown */}
          <div className="mt-5 pt-4 border-t border-slate-100">
            <div className="flex items-baseline justify-between text-xs">
              <span className="font-semibold text-slate-800">Bolletta Gas Domestico</span>
              <span className="font-mono tabular-nums text-slate-500">
                {gasTaxPct !== null ? `${gasTaxPct}% imposte e oneri` : '—'}
              </span>
            </div>
            <div className="mt-2 h-2.5 w-full rounded-full bg-slate-100 overflow-hidden flex">
              <div
                className="bg-amber-600 h-full transition-all duration-300"
                style={{ width: gasTaxPct !== null ? `${100 - gasTaxPct}%` : '50%' }}
              />
              <div
                className="bg-slate-300 h-full transition-all duration-300"
                style={{ width: gasTaxPct !== null ? `${gasTaxPct}%` : '50%' }}
              />
            </div>
            <div className="mt-2 flex items-center justify-between text-xs text-slate-600 font-mono tabular-nums">
              <span>Netto: {formatEurPerKwh(retail?.gasExclTaxKwh)}</span>
              <span>Imposte: {formatEurPerKwh(retail?.gasTaxesKwh)}</span>
            </div>
          </div>
        </div>

        {/* Day-Ahead Today vs Tomorrow */}
        <div className="mt-5 pt-4 border-t border-slate-200">
          <div className="flex items-baseline justify-between mb-3">
            <span className="text-xs font-semibold text-slate-800">Mercato Elettrico MGP (IT-North)</span>
            <span className="text-[11px] text-slate-500">Giorno Prima</span>
          </div>
          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-600">
                Oggi ({data?.electricity.latestDay ? formatItDate(data.electricity.latestDay.date) : '—'})
              </span>
              <span className="font-mono tabular-nums font-semibold text-slate-900">
                {formatEurPerMwh(data?.electricity.latestDay?.eurPerMwh)} ({formatEurPerKwh(data?.electricity.latestDay?.eurPerKwh)})
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-600">
                Domani ({data?.electricity.tomorrowDay ? formatItDate(data.electricity.tomorrowDay.date) : 'in attesa'})
              </span>
              <span className="font-mono tabular-nums font-medium text-slate-700">
                {data?.electricity.tomorrowDay
                  ? `${formatEurPerMwh(data.electricity.tomorrowDay.eurPerMwh)} (${formatEurPerKwh(data.electricity.tomorrowDay.eurPerKwh)})`
                  : '—'}
              </span>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              <span className="text-slate-600">ARERA CMEM,m (Gas)</span>
              <span className="font-mono tabular-nums font-medium text-slate-900">
                {formatEurPerSmc(data?.gas.latestArera?.areraEurPerSmc, 4)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
