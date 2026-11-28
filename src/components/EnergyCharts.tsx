import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import italianGasImg from '../assets/images/italian_gas_network_1795901260181.jpg';
import { EditorialImage } from './EditorialImage.tsx';
import type { EnergyMarketResponse, MonthlyGasPoint, WeeklyElectricityPoint } from '../types/market.ts';
import {
  formatEur,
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
  { key: 12, label: '3 mesi' },
  { key: 26, label: '6 mesi' },
  { key: 52, label: '1 anno' },
  { key: 104, label: '2 anni' },
  { key: 260, label: '5 anni' },
  { key: 0, label: 'Dal 2018' },
] as const;

const GAS_WINDOWS = [
  { key: 12, label: '1 anno' },
  { key: 24, label: '2 anni' },
  { key: 60, label: '5 anni' },
  { key: 120, label: '10 anni' },
  { key: 0, label: 'Dal 1990' },
] as const;

// Consumo medio mensile stimato famiglia tipo italiana (~2.700 kWh/anno -> 225 kWh/mese, ~1.200 Smc/anno -> 100 Smc/mese)
const FAMILY_MONTHLY_KWH = 225;
const FAMILY_MONTHLY_SMC = 100;

interface TooltipPayloadItem {
  payload?: Record<string, unknown>;
}

function formatAxisCentsKwh(v: number): string {
  const sign = v > 0 ? '+' : '';
  return `${sign}${v.toFixed(1).replace('.', ',')} c`;
}

function formatAxisKwh(v: number): string {
  return `${v.toFixed(2).replace('.', ',')} €`;
}

function formatAxisSmc(v: number): string {
  return `${v.toFixed(2).replace('.', ',')} €`;
}

function ElecTooltip({ active, payload }: { active?: boolean; payload?: TooltipPayloadItem[] }) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload as WeeklyElectricityPoint | undefined;
  if (!row) return null;

  const isUp = (row.varCentsKwh ?? 0) > 0.01;
  const isDown = (row.varCentsKwh ?? 0) < -0.01;
  const statusLabel = isUp ? 'Aumento' : isDown ? 'Calo' : 'Stabile';
  const statusColor = isUp ? 'text-red-700' : isDown ? 'text-emerald-700' : 'text-slate-600';
  const monthlyEnergyCost = row.eurPerKwh * FAMILY_MONTHLY_KWH;
  const monthlyDelta =
    row.varCentsKwh != null ? (row.varCentsKwh / 100) * FAMILY_MONTHLY_KWH : null;

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-md text-xs min-w-[250px]">
      <div className="font-semibold text-slate-900 pb-2 mb-2 border-b border-slate-100">
        Settimana del {formatItDate(row.weekStart)}
      </div>
      <div className="space-y-2">
        <div>
          <div className="flex items-center justify-between gap-4">
            <span className="text-sky-800 font-semibold">Prezzo medio energia</span>
            <span className="font-mono tabular-nums font-bold text-slate-900">
              {formatEurPerKwh(row.eurPerKwh, 3)}
            </span>
          </div>
          <div className="mt-0.5 flex items-center justify-between gap-4 text-[11px] text-slate-500">
            <span>Equivalente ingrosso: {formatEurPerMwh(row.eurPerMwh)}</span>
          </div>
        </div>

        {row.varCentsKwh != null && (
          <div className="pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between gap-4">
              <span className="text-slate-700 font-medium">Rispetto alla sett. prima · {statusLabel}</span>
              <span className={`font-mono tabular-nums font-bold ${statusColor}`}>
                {formatSignedCentsKwh(row.varCentsKwh)} ({formatSignedPct(row.varPct)})
              </span>
            </div>
            {monthlyDelta != null && (
              <div className="mt-0.5 flex items-center justify-between gap-4 text-[11px] text-slate-500">
                <span>Impatto su 225 kWh/mese (solo energia):</span>
                <span className={`font-mono tabular-nums font-medium ${statusColor}`}>
                  {monthlyDelta > 0 ? '+' : ''}
                  {formatEur(monthlyDelta)}
                </span>
              </div>
            )}
          </div>
        )}

        <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-4 text-[11px] text-slate-500">
          <span>Spesa mese (225 kWh, solo energia)</span>
          <span className="font-mono tabular-nums font-medium text-slate-700">
            ~{formatEur(monthlyEnergyCost)}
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
    <div className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-md text-xs min-w-[255px]">
      <div className="font-semibold text-slate-900 pb-2 mb-2 border-b border-slate-100">
        {formatMonthLabel(row.month)}
      </div>
      <div className="space-y-2">
        {row.areraEurPerSmc != null && (
          <div>
            <div className="flex items-center justify-between gap-4">
              <span className="inline-flex items-center gap-1.5 text-amber-800 font-semibold">
                <span className="w-2 h-2 rounded-xs bg-amber-600 inline-block" aria-hidden="true" />
                Gas Italia (ARERA)
              </span>
              <span className="font-mono tabular-nums font-bold text-slate-900">
                {formatEurPerSmc(row.areraEurPerSmc, 3)}
              </span>
            </div>
            <div className="mt-0.5 flex items-center justify-between gap-4 text-[11px] text-slate-500">
              <span>100 Smc (solo materia gas): ~{formatEur(row.areraEurPerSmc * FAMILY_MONTHLY_SMC)}</span>
              {row.areraVarPct != null && (
                <span className={`font-mono tabular-nums font-medium ${row.areraVarPct > 0 ? 'text-red-700' : 'text-emerald-700'}`}>
                  {formatSignedPct(row.areraVarPct)}
                </span>
              )}
            </div>
          </div>
        )}
        {row.ttfEurPerMwh != null && (
          <div className={row.areraEurPerSmc != null ? 'pt-2 border-t border-slate-100' : ''}>
            <div className="flex items-center justify-between gap-4">
              <span className="inline-flex items-center gap-1.5 text-slate-800 font-semibold">
                <span className="w-2 h-2 rounded-xs bg-slate-900 inline-block" aria-hidden="true" />
                Mercato Europeo TTF
              </span>
              <span className="font-mono tabular-nums font-bold text-slate-900">
                {formatEurPerMwh(row.ttfEurPerMwh)}
              </span>
            </div>
            {row.ttfEurPerSmc != null && (
              <div className="mt-0.5 flex items-center justify-between gap-4 text-[11px] text-slate-500">
                <span>Equivalente al metro cubo:</span>
                <span className="font-mono tabular-nums">~{formatEurPerSmc(row.ttfEurPerSmc, 3)}</span>
              </div>
            )}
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

  const elecSummary = useMemo(() => {
    if (elecData.length === 0) return null;
    const kwhVals = elecData.map((d) => d.eurPerKwh);
    const avgKwh = kwhVals.reduce((a, b) => a + b, 0) / kwhVals.length;
    const first = elecData[0];
    const last = elecData[elecData.length - 1];
    const netPct = first.eurPerKwh > 0 ? ((last.eurPerKwh - first.eurPerKwh) / first.eurPerKwh) * 100 : 0;
    return {
      minKwh: Math.min(...kwhVals),
      maxKwh: Math.max(...kwhVals),
      avgKwh,
      avgMwh: avgKwh * 1000,
      netPct,
    };
  }, [elecData]);

  const gasData = useMemo(() => {
    const raw = data?.gas.monthlySeries ?? [];
    const sliced = gasMonths === 0 ? raw : raw.slice(-gasMonths);
    return sliced.map((pt) => ({
      ...pt,
      shortDate: formatMonthYear(`${pt.month}-01`),
    }));
  }, [data, gasMonths]);

  const gasSummary = useMemo(() => {
    const areraPts = gasData.filter((g) => g.areraEurPerSmc != null);
    if (areraPts.length === 0) return null;
    const vals = areraPts.map((g) => g.areraEurPerSmc!);
    const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
    return {
      min: Math.min(...vals),
      max: Math.max(...vals),
      avg,
    };
  }, [gasData]);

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
                  ? 'Prezzo mensile gas in Italia (ARERA) confrontato con il mercato europeo (TTF)'
                  : 'Costo all’ingrosso dell’elettricità in Italia Nord (prima di tasse, rete e margine venditore)'}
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
                Prezzo Luce (€/kWh)
              </button>
              <button
                type="button"
                onClick={() => setMode('gas-trend')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mode === 'gas-trend' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Andamento Gas
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 py-4">
            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700">
              {mode === 'elec-var' ? (
                <span>Differenza settimanale in centesimi per kWh (c€/kWh)</span>
              ) : mode === 'elec-price' ? (
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-sky-700 inline-block" aria-hidden="true" />
                  Prezzo medio settimanale (€/kWh)
                </span>
              ) : (
                <>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-amber-600 inline-block" aria-hidden="true" />
                    Gas Italia ARERA (€/Smc, scala sinistra)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-slate-900 inline-block" aria-hidden="true" />
                    Gas Europeo TTF (€/MWh, scala destra)
                  </span>
                </>
              )}
            </div>

            {mode === 'gas-trend' ? (
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto max-w-full">
                {GAS_WINDOWS.map((w) => (
                  <button
                    key={w.key}
                    type="button"
                    onClick={() => setGasMonths(w.key)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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

          {/* Plain-Italian Reading Guide & Period Summary */}
          <div className="py-2.5 mb-3 border-y border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-600">
            {mode === 'elec-var' ? (
              <>
                <span>
                  <strong className="text-slate-800 font-semibold">Come si legge:</strong>{' '}
                  Barre rosse sopra 0 = rincaro settimanale · Barre verdi sotto 0 = calo del prezzo.
                </span>
                {elecSummary && (
                  <span className="font-mono tabular-nums text-slate-700 shrink-0">
                    Nel periodo:{' '}
                    <strong className={elecSummary.netPct > 0 ? 'text-red-700' : 'text-emerald-700'}>
                      {formatSignedPct(elecSummary.netPct)}
                    </strong>
                  </span>
                )}
              </>
            ) : mode === 'elec-price' ? (
              <>
                <span>
                  <strong className="text-slate-800 font-semibold">Come si legge:</strong>{' '}
                  Costo per kWh all’ingrosso (linea tratteggiata = media del periodo).
                </span>
                {elecSummary && (
                  <span className="font-mono tabular-nums text-slate-700 shrink-0">
                    Media {formatEurPerKwh(elecSummary.avgKwh, 3)} · Min/Max {elecSummary.minKwh.toFixed(3).replace('.', ',')}–{elecSummary.maxKwh.toFixed(3).replace('.', ',')} €
                  </span>
                )}
              </>
            ) : (
              <>
                <span>
                  <strong className="text-slate-800 font-semibold">Come si legge:</strong>{' '}
                  1 Smc è il metro cubo di gas segnato dal contatore di casa.
                </span>
                {gasSummary && (
                  <span className="font-mono tabular-nums text-slate-700 shrink-0">
                    ARERA media {formatEurPerSmc(gasSummary.avg, 3)} (picco {formatEurPerSmc(gasSummary.max, 3)})
                  </span>
                )}
              </>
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
              <BarChart data={elecData} margin={{ top: 12, right: 12, left: 4, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="shortDate"
                  tick={{ fontSize: 12, fill: '#475569', fontFamily: 'IBM Plex Mono' }}
                  tickLine={false}
                  axisLine={{ stroke: '#CBD5E1' }}
                  minTickGap={26}
                />
                <YAxis
                  width={56}
                  tick={{ fontSize: 12, fill: '#475569', fontFamily: 'IBM Plex Mono' }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={formatAxisCentsKwh}
                />
                <Tooltip content={<ElecTooltip />} cursor={{ fill: 'rgba(15, 23, 42, 0.05)' }} />
                <ReferenceLine y={0} stroke="#475569" strokeWidth={1.5} />
                <Bar dataKey="varCentsVal" name="Variazione settimanale (c€/kWh)" radius={[3, 3, 0, 0]} maxBarSize={18}>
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
              <AreaChart data={elecData} margin={{ top: 12, right: 12, left: 4, bottom: 4 }}>
                <defs>
                  <linearGradient id="elecFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0369A1" stopOpacity={0.16} />
                    <stop offset="95%" stopColor="#0369A1" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="shortDate"
                  tick={{ fontSize: 12, fill: '#475569', fontFamily: 'IBM Plex Mono' }}
                  tickLine={false}
                  axisLine={{ stroke: '#CBD5E1' }}
                  minTickGap={26}
                />
                <YAxis
                  width={58}
                  domain={['auto', 'auto']}
                  tick={{ fontSize: 12, fill: '#475569', fontFamily: 'IBM Plex Mono' }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={formatAxisKwh}
                />
                <Tooltip content={<ElecTooltip />} />
                {elecSummary && (
                  <ReferenceLine
                    y={elecSummary.avgKwh}
                    stroke="#0369A1"
                    strokeDasharray="4 4"
                    label={{
                      value: `Media ${elecSummary.avgKwh.toFixed(3).replace('.', ',')} €/kWh`,
                      position: 'insideTopRight',
                      fill: '#0369A1',
                      fontSize: 11,
                    }}
                  />
                )}
                <Area
                  type="monotone"
                  dataKey="eurPerKwh"
                  name="Prezzo Luce (€/kWh)"
                  stroke="#0369A1"
                  strokeWidth={2.2}
                  fill="url(#elecFill)"
                  activeDot={{ r: 5, strokeWidth: 2, stroke: '#ffffff' }}
                />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={gasData} margin={{ top: 12, right: 8, left: 4, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="shortDate"
                  tick={{ fontSize: 12, fill: '#475569', fontFamily: 'IBM Plex Mono' }}
                  tickLine={false}
                  axisLine={{ stroke: '#CBD5E1' }}
                  minTickGap={28}
                />
                <YAxis
                  yAxisId="left"
                  width={58}
                  domain={['auto', 'auto']}
                  tick={{ fontSize: 12, fill: '#B45309', fontFamily: 'IBM Plex Mono' }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={formatAxisSmc}
                />
                <YAxis
                  yAxisId="right"
                  width={52}
                  orientation="right"
                  domain={['auto', 'auto']}
                  tick={{ fontSize: 12, fill: '#0F172A', fontFamily: 'IBM Plex Mono' }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v: number) => `${v.toFixed(0)} €`}
                />
                <Tooltip content={<GasTooltip />} />
                <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px', color: '#334155' }} />
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="areraEurPerSmc"
                  name="Gas Italia ARERA (€/Smc)"
                  stroke="#D97706"
                  strokeWidth={2.5}
                  dot={false}
                  connectNulls
                  activeDot={{ r: 5, strokeWidth: 2, stroke: '#ffffff' }}
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="ttfEurPerMwh"
                  name="Mercato Europeo TTF (€/MWh)"
                  stroke="#0F172A"
                  strokeWidth={1.8}
                  dot={false}
                  connectNulls
                  activeDot={{ r: 5, strokeWidth: 2, stroke: '#ffffff' }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Right Breakdown Card (4 cols) */}
      <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
        <div>
          <EditorialImage
            src={italianGasImg}
            alt="Infrastruttura energetica domestica con pannelli solari e tubazioni in rame"
            kicker="Spesa famiglie · Eurostat"
            caption="Com'è composta la bolletta di casa"
            className="h-36 mb-4"
          />
          <h3 className="text-base font-semibold text-slate-900">
            Com&apos;è fatta la Bolletta e Prezzo di Domani
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Quota energia vs tasse/oneri per le famiglie italiane (Eurostat {retail?.period ?? '—'})
          </p>

          {/* Electricity retail tax breakdown */}
          <div className="mt-5 pt-4 border-t border-slate-100">
            <div className="flex items-baseline justify-between text-xs">
              <span className="font-semibold text-slate-800">Bolletta Luce Casa</span>
              <span className="font-mono tabular-nums text-slate-600">
                {elecTaxPct !== null ? `${elecTaxPct}% tasse e oneri` : '—'}
              </span>
            </div>
            <div className="mt-2 h-3 w-full rounded-full bg-slate-100 overflow-hidden flex">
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
              <span>Energia+rete: {formatEurPerKwh(retail?.elecExclTax)}</span>
              <span>Imposte: {formatEurPerKwh(retail?.elecTaxes)}</span>
            </div>
          </div>

          {/* Gas retail tax breakdown */}
          <div className="mt-5 pt-4 border-t border-slate-100">
            <div className="flex items-baseline justify-between text-xs">
              <span className="font-semibold text-slate-800">Bolletta Gas Casa</span>
              <span className="font-mono tabular-nums text-slate-600">
                {gasTaxPct !== null ? `${gasTaxPct}% tasse e oneri` : '—'}
              </span>
            </div>
            <div className="mt-2 h-3 w-full rounded-full bg-slate-100 overflow-hidden flex">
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
              <span>Gas+rete: {formatEurPerKwh(retail?.gasExclTaxKwh)}</span>
              <span>Imposte: {formatEurPerKwh(retail?.gasTaxesKwh)}</span>
            </div>
          </div>
        </div>

        {/* Day-Ahead Today vs Tomorrow */}
        <div className="mt-5 pt-4 border-t border-slate-200">
          <div className="flex items-baseline justify-between mb-1">
            <span className="text-xs font-semibold text-slate-800">Prezzo Luce Ingrosso Oggi e Domani</span>
          </div>
          <p className="text-[11px] text-slate-500 mb-3">
            Costo medio dell&apos;elettricità sul mercato elettrico italiano (prima di tasse e spese di rete).
          </p>
          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-600">
                Oggi ({data?.electricity.latestDay ? formatItDate(data.electricity.latestDay.date) : '—'})
              </span>
              <span className="font-mono tabular-nums font-semibold text-slate-900">
                {formatEurPerKwh(data?.electricity.latestDay?.eurPerKwh)} ({formatEurPerMwh(data?.electricity.latestDay?.eurPerMwh)})
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-600">
                Domani ({data?.electricity.tomorrowDay ? formatItDate(data.electricity.tomorrowDay.date) : 'in attesa'})
              </span>
              <span className="font-mono tabular-nums font-medium text-slate-700">
                {data?.electricity.tomorrowDay
                  ? `${formatEurPerKwh(data.electricity.tomorrowDay.eurPerKwh)} (${formatEurPerMwh(data.electricity.tomorrowDay.eurPerMwh)})`
                  : '—'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
              <span className="text-slate-600">Gas Italia ARERA (CMEM,m)</span>
              <span className="font-mono tabular-nums font-medium text-slate-900">
                {formatEurPerSmc(data?.gas.latestArera?.areraEurPerSmc, 3)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
