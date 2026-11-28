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
import type { MimitDailyResponse, OilMarketResponse, WeeklyFuelPoint } from '../types/market.ts';
import {
  formatCentsDelta,
  formatEurPerLiter,
  formatItDate,
  formatMonthYear,
  formatShortDate,
  formatSignedPct,
} from '../utils/formatters.ts';

type ChartMode = 'prices' | 'variations' | 'brent';
type FuelFilter = 'both' | 'petrol' | 'diesel';

interface WeeklyFuelChartProps {
  series: WeeklyFuelPoint[];
  latest: WeeklyFuelPoint | null;
  mimit: MimitDailyResponse | null;
  oilMax: OilMarketResponse | null;
  loading: boolean;
}

const WEEK_WINDOWS = [
  { key: 4, label: '4S' },
  { key: 12, label: '12S' },
  { key: 26, label: '26S' },
  { key: 52, label: '52S' },
  { key: 104, label: '2A' },
  { key: 260, label: '5A' },
  { key: 520, label: '10A' },
  { key: 0, label: 'MAX' },
] as const;

interface CustomTooltipPayloadItem {
  dataKey?: string;
  name?: string;
  value?: number;
  payload?: Record<string, unknown>;
}

function PriceTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: CustomTooltipPayloadItem[];
}) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload as (WeeklyFuelPoint & { brentUsd?: number | null }) | undefined;
  if (!row) return null;

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-3 shadow-sm text-xs min-w-[210px]">
      <div className="font-semibold text-slate-900 pb-2 mb-2 border-b border-slate-100">
        {formatItDate(row.date)}
      </div>
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-4">
          <span className="text-sky-700 font-medium">Benzina Self</span>
          <span className="font-mono tabular-nums font-semibold text-slate-900">
            {formatEurPerLiter(row.petrol)}
          </span>
        </div>
        {row.petrolVar != null && (
          <div className="flex items-center justify-between gap-4 text-[11px] text-slate-500">
            <span>Var. settimanale</span>
            <span className={`font-mono tabular-nums ${row.petrolVar > 0 ? 'text-red-700' : row.petrolVar < 0 ? 'text-emerald-700' : 'text-slate-600'}`}>
              {formatCentsDelta(row.petrolVar)} ({formatSignedPct(row.petrolVarPct)})
            </span>
          </div>
        )}
        <div className="flex items-center justify-between gap-4 pt-1">
          <span className="text-amber-700 font-medium">Gasolio (Diesel)</span>
          <span className="font-mono tabular-nums font-semibold text-slate-900">
            {formatEurPerLiter(row.diesel)}
          </span>
        </div>
        {row.dieselVar != null && (
          <div className="flex items-center justify-between gap-4 text-[11px] text-slate-500">
            <span>Var. settimanale</span>
            <span className={`font-mono tabular-nums ${row.dieselVar > 0 ? 'text-red-700' : row.dieselVar < 0 ? 'text-emerald-700' : 'text-slate-600'}`}>
              {formatCentsDelta(row.dieselVar)} ({formatSignedPct(row.dieselVarPct)})
            </span>
          </div>
        )}
        {row.brentUsd != null && (
          <div className="flex items-center justify-between gap-4 pt-1.5 mt-1.5 border-t border-slate-100">
            <span className="text-slate-600 font-medium">Brent Crude</span>
            <span className="font-mono tabular-nums font-semibold text-slate-900">
              ${row.brentUsd.toFixed(2)} /bbl
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

function VariationTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: CustomTooltipPayloadItem[];
}) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload as (WeeklyFuelPoint & { petrolCents: number; dieselCents: number }) | undefined;
  if (!row) return null;

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-3 shadow-sm text-xs min-w-[215px]">
      <div className="font-semibold text-slate-900 pb-2 mb-2 border-b border-slate-100">
        Settimana del {formatItDate(row.date)}
      </div>
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-4">
          <span className="text-sky-700 font-medium">Var. Benzina</span>
          <span className={`font-mono tabular-nums font-semibold ${row.petrolCents > 0 ? 'text-red-700' : row.petrolCents < 0 ? 'text-emerald-700' : 'text-slate-600'}`}>
            {formatCentsDelta(row.petrolVar)} ({formatSignedPct(row.petrolVarPct)})
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-amber-700 font-medium">Var. Gasolio</span>
          <span className={`font-mono tabular-nums font-semibold ${row.dieselCents > 0 ? 'text-red-700' : row.dieselCents < 0 ? 'text-emerald-700' : 'text-slate-600'}`}>
            {formatCentsDelta(row.dieselVar)} ({formatSignedPct(row.dieselVarPct)})
          </span>
        </div>
        <div className="pt-1.5 mt-1.5 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
          <span>Prezzi medi:</span>
          <span className="font-mono tabular-nums text-slate-700">
            B {row.petrol.toFixed(3)} · D {row.diesel.toFixed(3)} €/L
          </span>
        </div>
      </div>
    </div>
  );
}

export function WeeklyFuelChart({
  series,
  latest,
  mimit,
  oilMax,
  loading,
}: WeeklyFuelChartProps) {
  const [mode, setMode] = useState<ChartMode>('variations');
  const [weeks, setWeeks] = useState<number>(26);
  const [fuelFilter, setFuelFilter] = useState<FuelFilter>('both');

  const slicedData = useMemo(() => {
    const base = weeks === 0 ? series : series.slice(-weeks);
    const brentHistory = oilMax?.brent.history ?? [];
    const useYearLabel = weeks === 0 || weeks >= 104;

    return base.map((point) => {
      let closestBrent: number | null = null;
      const targetMs = new Date(`${point.date}T12:00:00Z`).getTime();

      if (brentHistory.length > 0) {
        let bestDiff = 22 * 24 * 3600 * 1000;
        for (const bar of brentHistory) {
          const diff = Math.abs(bar.timestamp * 1000 - targetMs);
          if (diff < bestDiff) {
            bestDiff = diff;
            closestBrent = bar.close;
          }
        }
      }

      return {
        ...point,
        shortDate: useYearLabel ? formatMonthYear(point.date) : formatShortDate(point.date),
        petrolCents: point.petrolVar != null ? Number((point.petrolVar * 100).toFixed(2)) : 0,
        dieselCents: point.dieselVar != null ? Number((point.dieselVar * 100).toFixed(2)) : 0,
        brentUsd: closestBrent,
      };
    });
  }, [series, weeks, oilMax]);

  const brentAlignedData = slicedData;

  const petrolTaxPct =
    latest && latest.petrol > 0 && latest.petrolTaxes != null
      ? Math.round((latest.petrolTaxes / latest.petrol) * 100)
      : null;
  const dieselTaxPct =
    latest && latest.diesel > 0 && latest.dieselTaxes != null
      ? Math.round((latest.dieselTaxes / latest.diesel) * 100)
      : null;
  const dieselPetrolSpread =
    latest ? Number((latest.diesel - latest.petrol).toFixed(3)) : null;

  return (
    <section
      id="variazioni-settimanali"
      aria-label="Andamento e variazioni settimanali dei carburanti"
      className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch"
    >
      {/* Main Chart Card (8 cols) */}
      <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
        <div>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-100">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Prezzi Medi e Variazioni Settimanali
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Rilevazioni ufficiali settimanali MASE · Storico completo dal{' '}
                {series.length > 0 ? formatItDate(series[0].date) : '2005'} ({series.length.toLocaleString('it-IT')} settimane)
              </p>
            </div>

            {/* Mode Switcher */}
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setMode('variations')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                  mode === 'variations'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Variazioni (¢/L)
              </button>
              <button
                type="button"
                onClick={() => setMode('prices')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                  mode === 'prices'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Andamento (€/L)
              </button>
              <button
                type="button"
                onClick={() => setMode('brent')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                  mode === 'brent'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Confronto Brent
              </button>
            </div>
          </div>

          {/* Sub-toolbar: Fuel filter + Timeframe */}
          <div className="flex flex-wrap items-center justify-between gap-3 py-4">
            <div className="flex items-center gap-2">
              {mode === 'variations' ? (
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setFuelFilter('both')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      fuelFilter === 'both' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Entrambi
                  </button>
                  <button
                    type="button"
                    onClick={() => setFuelFilter('petrol')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      fuelFilter === 'petrol' ? 'bg-white text-sky-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Solo Benzina
                  </button>
                  <button
                    type="button"
                    onClick={() => setFuelFilter('diesel')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      fuelFilter === 'diesel' ? 'bg-white text-amber-800 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Solo Gasolio
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-4 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-sky-600 inline-block" aria-hidden="true" />
                    Benzina Self (€/L)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-amber-600 inline-block" aria-hidden="true" />
                    Gasolio Auto (€/L)
                  </span>
                  {mode === 'brent' && (
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-slate-800 inline-block" aria-hidden="true" />
                      Brent Crude ($/bbl)
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto max-w-full">
              {WEEK_WINDOWS.map((w) => {
                const active = weeks === w.key;
                return (
                  <button
                    key={w.key}
                    type="button"
                    onClick={() => setWeeks(w.key)}
                    className={`px-2.5 py-1 text-xs font-mono font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {w.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Chart Area */}
        <div className="h-[340px] w-full mt-1">
          {loading && slicedData.length === 0 ? (
            <div className="h-full w-full bg-slate-50 rounded-lg animate-pulse flex items-center justify-center text-xs text-slate-400">
              Caricamento serie storica MASE...
            </div>
          ) : mode === 'variations' ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={slicedData} margin={{ top: 10, right: 12, left: -8, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="shortDate"
                  tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'IBM Plex Mono' }}
                  tickLine={false}
                  axisLine={{ stroke: '#CBD5E1' }}
                  minTickGap={22}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'IBM Plex Mono' }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v: number) => `${v > 0 ? '+' : ''}${v.toFixed(0)}¢`}
                />
                <Tooltip content={<VariationTooltip />} cursor={{ fill: 'rgba(15, 23, 42, 0.04)' }} />
                <ReferenceLine y={0} stroke="#64748B" strokeWidth={1} />
                <Legend
                  wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }}
                />
                {(fuelFilter === 'both' || fuelFilter === 'petrol') && (
                  <Bar
                    dataKey="petrolCents"
                    name="Var. Benzina (¢/L)"
                    radius={[3, 3, 0, 0]}
                    maxBarSize={22}
                    fill="#0284C7"
                  >
                    {fuelFilter === 'petrol'
                      ? slicedData.map((entry) => (
                          <Cell
                            key={`p-${entry.date}`}
                            fill={entry.petrolCents > 0 ? '#DC2626' : '#059669'}
                          />
                        ))
                      : null}
                  </Bar>
                )}
                {(fuelFilter === 'both' || fuelFilter === 'diesel') && (
                  <Bar
                    dataKey="dieselCents"
                    name="Var. Gasolio (¢/L)"
                    radius={[3, 3, 0, 0]}
                    maxBarSize={22}
                    fill="#D97706"
                  >
                    {fuelFilter === 'diesel'
                      ? slicedData.map((entry) => (
                          <Cell
                            key={`d-${entry.date}`}
                            fill={entry.dieselCents > 0 ? '#DC2626' : '#059669'}
                          />
                        ))
                      : null}
                  </Bar>
                )}
              </BarChart>
            </ResponsiveContainer>
          ) : mode === 'prices' ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={slicedData} margin={{ top: 10, right: 12, left: -4, bottom: 4 }}>
                <defs>
                  <linearGradient id="petrolFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0284C7" stopOpacity={0.14} />
                    <stop offset="95%" stopColor="#0284C7" stopOpacity={0.01} />
                  </linearGradient>
                  <linearGradient id="dieselFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#D97706" stopOpacity={0.14} />
                    <stop offset="95%" stopColor="#D97706" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="shortDate"
                  tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'IBM Plex Mono' }}
                  tickLine={false}
                  axisLine={{ stroke: '#CBD5E1' }}
                  minTickGap={24}
                />
                <YAxis
                  domain={['auto', 'auto']}
                  tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'IBM Plex Mono' }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v: number) => `${v.toFixed(2)} €`}
                />
                <Tooltip content={<PriceTooltip />} />
                <Area
                  type="monotone"
                  dataKey="petrol"
                  name="Benzina"
                  stroke="#0284C7"
                  strokeWidth={2}
                  fill="url(#petrolFill)"
                  activeDot={{ r: 4 }}
                />
                <Area
                  type="monotone"
                  dataKey="diesel"
                  name="Gasolio"
                  stroke="#D97706"
                  strokeWidth={2}
                  fill="url(#dieselFill)"
                  activeDot={{ r: 4 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={brentAlignedData} margin={{ top: 10, right: 8, left: -4, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="shortDate"
                  tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'IBM Plex Mono' }}
                  tickLine={false}
                  axisLine={{ stroke: '#CBD5E1' }}
                  minTickGap={24}
                />
                <YAxis
                  yAxisId="left"
                  domain={['auto', 'auto']}
                  tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'IBM Plex Mono' }}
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
                  tickFormatter={(v: number) => `$${v.toFixed(0)}`}
                />
                <Tooltip content={<PriceTooltip />} />
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="petrol"
                  name="Benzina (€/L)"
                  stroke="#0284C7"
                  strokeWidth={2}
                  dot={false}
                />
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="diesel"
                  name="Gasolio (€/L)"
                  stroke="#D97706"
                  strokeWidth={2}
                  dot={false}
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="brentUsd"
                  name="Brent ($/bbl)"
                  stroke="#0F172A"
                  strokeWidth={2}
                  strokeDasharray="4 3"
                  dot={false}
                  connectNulls
                />
              </ComposedChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Side Breakdown Card (4 cols) */}
      <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            Struttura Prezzo e MIMIT Oggi
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Scomposizione fiscale MASE e confronto Self / Servito
          </p>

          {/* Tax Breakdown: Benzina */}
          <div className="mt-5 pt-4 border-t border-slate-100">
            <div className="flex items-baseline justify-between text-xs">
              <span className="font-semibold text-slate-800">Benzina Self</span>
              <span className="font-mono tabular-nums text-slate-500">
                {petrolTaxPct !== null ? `${petrolTaxPct}% imposte` : '—'}
              </span>
            </div>
            <div className="mt-2 h-2.5 w-full rounded-full bg-slate-100 overflow-hidden flex">
              <div
                className="bg-sky-600 h-full transition-all duration-300"
                style={{ width: petrolTaxPct !== null ? `${100 - petrolTaxPct}%` : '50%' }}
                title="Prezzo industriale netto"
              />
              <div
                className="bg-slate-300 h-full transition-all duration-300"
                style={{ width: petrolTaxPct !== null ? `${petrolTaxPct}%` : '50%' }}
                title="Accise e IVA"
              />
            </div>
            <div className="mt-2 flex items-center justify-between text-xs text-slate-600 font-mono tabular-nums">
              <span>Netto: {formatEurPerLiter(latest?.petrolNet)}</span>
              <span>Accise+IVA: {formatEurPerLiter(latest?.petrolTaxes)}</span>
            </div>
          </div>

          {/* Tax Breakdown: Gasolio */}
          <div className="mt-5 pt-4 border-t border-slate-100">
            <div className="flex items-baseline justify-between text-xs">
              <span className="font-semibold text-slate-800">Gasolio (Diesel) Self</span>
              <span className="font-mono tabular-nums text-slate-500">
                {dieselTaxPct !== null ? `${dieselTaxPct}% imposte` : '—'}
              </span>
            </div>
            <div className="mt-2 h-2.5 w-full rounded-full bg-slate-100 overflow-hidden flex">
              <div
                className="bg-amber-600 h-full transition-all duration-300"
                style={{ width: dieselTaxPct !== null ? `${100 - dieselTaxPct}%` : '50%' }}
                title="Prezzo industriale netto"
              />
              <div
                className="bg-slate-300 h-full transition-all duration-300"
                style={{ width: dieselTaxPct !== null ? `${dieselTaxPct}%` : '50%' }}
                title="Accise e IVA"
              />
            </div>
            <div className="mt-2 flex items-center justify-between text-xs text-slate-600 font-mono tabular-nums">
              <span>Netto: {formatEurPerLiter(latest?.dieselNet)}</span>
              <span>Accise+IVA: {formatEurPerLiter(latest?.dieselTaxes)}</span>
            </div>
          </div>

          {/* Spread Gasolio - Benzina */}
          <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between">
            <div>
              <div className="text-xs font-medium text-slate-600">Differenziale Gasolio – Benzina</div>
              <div className="text-[11px] text-slate-400">Prezzo finale MASE</div>
            </div>
            <div className="text-right font-mono tabular-nums">
              <div className="text-sm font-semibold text-slate-900">
                {dieselPetrolSpread !== null
                  ? `${dieselPetrolSpread > 0 ? '+' : ''}${dieselPetrolSpread.toLocaleString('it-IT', { minimumFractionDigits: 3 })} €/L`
                  : '—'}
              </div>
              <div className="text-[11px] text-slate-500">
                {formatCentsDelta(dieselPetrolSpread)}
              </div>
            </div>
          </div>
        </div>

        {/* MIMIT Self vs Servito */}
        <div className="mt-5 pt-4 border-t border-slate-200">
          <div className="flex items-baseline justify-between mb-3">
            <span className="text-xs font-semibold text-slate-800">Rilevazione MIMIT Oggi</span>
            <span className="text-[11px] text-slate-500 font-mono tabular-nums">
              {mimit ? `${mimit.totalStations.toLocaleString('it-IT')} impianti` : '—'}
            </span>
          </div>
          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-600">Benzina Self / Servito</span>
              <span className="font-mono tabular-nums font-medium text-slate-900">
                {mimit?.national.petrolSelf?.toFixed(3) ?? '—'} · {mimit?.national.petrolServito?.toFixed(3) ?? '—'} €/L
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-600">Gasolio Self / Servito</span>
              <span className="font-mono tabular-nums font-medium text-slate-900">
                {mimit?.national.dieselSelf?.toFixed(3) ?? '—'} · {mimit?.national.dieselServito?.toFixed(3) ?? '—'} €/L
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-600">GPL Auto (Media)</span>
              <span className="font-mono tabular-nums font-medium text-slate-900">
                {formatEurPerLiter(mimit?.national.gpl ?? latest?.gpl)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
