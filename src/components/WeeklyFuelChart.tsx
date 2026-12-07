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
  formatEur,
  formatEurPerLiter,
  formatItDate,
  formatMonthYear,
  formatShortDate,
  formatSignedPct,
} from '../utils/formatters.ts';

type ChartMode = 'variations' | 'prices' | 'brent';
type FuelFilter = 'both' | 'petrol' | 'diesel';

interface WeeklyFuelChartProps {
  series: WeeklyFuelPoint[];
  latest: WeeklyFuelPoint | null;
  mimit: MimitDailyResponse | null;
  oilMax: OilMarketResponse | null;
  loading: boolean;
}

const WEEK_WINDOWS = [
  { key: 4, label: '1 mese' },
  { key: 12, label: '3 mesi' },
  { key: 26, label: '6 mesi' },
  { key: 52, label: '1 anno' },
  { key: 104, label: '2 anni' },
  { key: 260, label: '5 anni' },
  { key: 520, label: '10 anni' },
  { key: 0, label: 'Dal 2005' },
] as const;

const FULL_TANK_LITERS = 50;

interface CustomTooltipPayloadItem {
  dataKey?: string;
  name?: string;
  value?: number;
  payload?: Record<string, unknown>;
}

function formatAxisEuro(v: number): string {
  return `${v.toFixed(2).replace('.', ',')} €`;
}

function formatAxisCents(v: number): string {
  const sign = v > 0 ? '+' : '';
  return `${sign}${v.toFixed(0)} cent`;
}

function variationWord(val: number | null | undefined): {
  text: string;
  colorClass: string;
} {
  if (val == null || Math.abs(val) < 0.0005) {
    return { text: 'Invariato', colorClass: 'text-slate-600' };
  }
  if (val > 0) {
    return { text: 'Aumento', colorClass: 'text-red-700' };
  }
  return { text: 'Ribasso', colorClass: 'text-emerald-700' };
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

  const petrolStatus = variationWord(row.petrolVar);
  const dieselStatus = variationWord(row.dieselVar);

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-md text-xs min-w-[245px]">
      <div className="font-semibold text-slate-900 pb-2 mb-2.5 border-b border-slate-100">
        Settimana del {formatItDate(row.date)}
      </div>
      <div className="space-y-2.5">
        <div>
          <div className="flex items-center justify-between gap-4">
            <span className="inline-flex items-center gap-1.5 text-sky-800 font-semibold">
              <span className="w-2 h-2 rounded-xs bg-sky-600 inline-block" aria-hidden="true" />
              Benzina Self
            </span>
            <span className="font-mono tabular-nums font-bold text-slate-900">
              {formatEurPerLiter(row.petrol)}
            </span>
          </div>
          <div className="mt-0.5 flex items-center justify-between gap-4 text-[11px] text-slate-500">
            <span>Pieno 50 litri: {formatEur(row.petrol * FULL_TANK_LITERS)}</span>
            {row.petrolVar != null && (
              <span className={`font-mono tabular-nums font-medium ${petrolStatus.colorClass}`}>
                {formatCentsDelta(row.petrolVar)}
              </span>
            )}
          </div>
        </div>

        <div className="pt-2 border-t border-slate-100">
          <div className="flex items-center justify-between gap-4">
            <span className="inline-flex items-center gap-1.5 text-amber-800 font-semibold">
              <span className="w-2 h-2 rounded-xs bg-amber-600 inline-block" aria-hidden="true" />
              Gasolio (Diesel)
            </span>
            <span className="font-mono tabular-nums font-bold text-slate-900">
              {formatEurPerLiter(row.diesel)}
            </span>
          </div>
          <div className="mt-0.5 flex items-center justify-between gap-4 text-[11px] text-slate-500">
            <span>Pieno 50 litri: {formatEur(row.diesel * FULL_TANK_LITERS)}</span>
            {row.dieselVar != null && (
              <span className={`font-mono tabular-nums font-medium ${dieselStatus.colorClass}`}>
                {formatCentsDelta(row.dieselVar)}
              </span>
            )}
          </div>
        </div>

        {row.brentUsd != null && (
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-4">
            <span className="text-slate-600 font-medium">Petrolio Brent (greggio)</span>
            <span className="font-mono tabular-nums font-semibold text-slate-900">
              ${row.brentUsd.toFixed(2).replace('.', ',')} /barile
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

  const petrolStatus = variationWord(row.petrolVar);
  const dieselStatus = variationWord(row.dieselVar);
  const petrolTankDelta = row.petrolVar != null ? row.petrolVar * FULL_TANK_LITERS : null;
  const dieselTankDelta = row.dieselVar != null ? row.dieselVar * FULL_TANK_LITERS : null;

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-md text-xs min-w-[250px]">
      <div className="font-semibold text-slate-900 pb-2 mb-2.5 border-b border-slate-100">
        Settimana del {formatItDate(row.date)}
      </div>
      <div className="space-y-2.5">
        <div>
          <div className="flex items-center justify-between gap-4">
            <span className="text-sky-800 font-semibold">Benzina · {petrolStatus.text}</span>
            <span className={`font-mono tabular-nums font-bold ${petrolStatus.colorClass}`}>
              {formatCentsDelta(row.petrolVar)} ({formatSignedPct(row.petrolVarPct)})
            </span>
          </div>
          <div className="mt-0.5 flex items-center justify-between gap-4 text-[11px] text-slate-500">
            <span>Prezzo medio: {formatEurPerLiter(row.petrol)}</span>
            {petrolTankDelta != null && (
              <span className="font-mono tabular-nums">
                Su 50 L: {petrolTankDelta > 0 ? '+' : ''}
                {formatEur(petrolTankDelta)}
              </span>
            )}
          </div>
        </div>

        <div className="pt-2 border-t border-slate-100">
          <div className="flex items-center justify-between gap-4">
            <span className="text-amber-800 font-semibold">Gasolio · {dieselStatus.text}</span>
            <span className={`font-mono tabular-nums font-bold ${dieselStatus.colorClass}`}>
              {formatCentsDelta(row.dieselVar)} ({formatSignedPct(row.dieselVarPct)})
            </span>
          </div>
          <div className="mt-0.5 flex items-center justify-between gap-4 text-[11px] text-slate-500">
            <span>Prezzo medio: {formatEurPerLiter(row.diesel)}</span>
            {dieselTankDelta != null && (
              <span className="font-mono tabular-nums">
                Su 50 L: {dieselTankDelta > 0 ? '+' : ''}
                {formatEur(dieselTankDelta)}
              </span>
            )}
          </div>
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
  const [mode, setMode] = useState<ChartMode>('prices');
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

  const periodStats = useMemo(() => {
    if (slicedData.length === 0) return null;
    const first = slicedData[0];
    const last = slicedData[slicedData.length - 1];
    const petrolVals = slicedData.map((d) => d.petrol);
    const dieselVals = slicedData.map((d) => d.diesel);
    const avg = (arr: number[]) => arr.reduce((a, b) => a + b, 0) / arr.length;

    const petrolNetDelta = last.petrol - first.petrol;
    const dieselNetDelta = last.diesel - first.diesel;

    return {
      petrolMin: Math.min(...petrolVals),
      petrolMax: Math.max(...petrolVals),
      petrolAvg: avg(petrolVals),
      dieselMin: Math.min(...dieselVals),
      dieselMax: Math.max(...dieselVals),
      dieselAvg: avg(dieselVals),
      petrolNetDelta,
      dieselNetDelta,
      petrolNetPct: first.petrol > 0 ? (petrolNetDelta / first.petrol) * 100 : 0,
      dieselNetPct: first.diesel > 0 ? (dieselNetDelta / first.diesel) * 100 : 0,
    };
  }, [slicedData]);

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

  const activeWindowLabel = WEEK_WINDOWS.find((w) => w.key === weeks)?.label ?? '';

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
                Medie ufficiali settimanali in Italia (MASE) · Storico dal{' '}
                {series.length > 0 ? formatItDate(series[0].date) : '2005'}
              </p>
            </div>

            {/* Mode Switcher */}
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setMode('prices')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                  mode === 'prices'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Prezzo nel tempo (€/L)
              </button>
              <button
                type="button"
                onClick={() => setMode('variations')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                  mode === 'variations'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Variazioni (cent/L)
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
                Confronto Petrolio
              </button>
            </div>
          </div>

          {/* Sub-toolbar: Fuel filter + Timeframe */}
          <div className="flex flex-wrap items-center justify-between gap-3 py-4">
            <div className="flex items-center gap-2">
              {mode === 'brent' ? (
                <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-0.5 bg-sky-600 inline-block" aria-hidden="true" />
                    Benzina (€/L, scala sinistra)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-0.5 bg-amber-600 inline-block" aria-hidden="true" />
                    Gasolio (€/L, scala sinistra)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-0.5 border-b-2 border-dashed border-slate-900 inline-block" aria-hidden="true" />
                    Petrolio Brent ($/barile, scala destra)
                  </span>
                </div>
              ) : (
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
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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

          {/* Plain-Italian Reading Guide & Period Summary */}
          <div className="py-2.5 mb-3 border-y border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-600">
            {mode === 'variations' ? (
              <>
                <span>
                  <strong className="text-slate-800 font-semibold">Come si legge:</strong>{' '}
                  {fuelFilter === 'both'
                    ? 'Sopra 0 = prezzo salito · Sotto 0 = prezzo sceso. Passa il mouse sulle barre per i dettagli sul pieno.'
                    : 'Barre rosse sopra 0 = aumento alla pompa · Barre verdi sotto 0 = risparmio alla pompa.'}
                </span>
                {periodStats && (
                  <span className="font-mono tabular-nums text-slate-700 shrink-0">
                    Bilancio ({activeWindowLabel}): B{' '}
                    <strong className={periodStats.petrolNetDelta > 0 ? 'text-red-700' : 'text-emerald-700'}>
                      {formatCentsDelta(periodStats.petrolNetDelta)}
                    </strong>{' '}
                    · D{' '}
                    <strong className={periodStats.dieselNetDelta > 0 ? 'text-red-700' : 'text-emerald-700'}>
                      {formatCentsDelta(periodStats.dieselNetDelta)}
                    </strong>
                  </span>
                )}
              </>
            ) : mode === 'prices' ? (
              <>
                <span>
                  <strong className="text-slate-800 font-semibold">Come si legge:</strong>{' '}
                  Prezzo medio alla pompa in €/litro{fuelFilter !== 'both' ? ' · Linea tratteggiata = media del periodo' : ''}.
                </span>
                {periodStats && (
                  <span className="font-mono tabular-nums text-slate-700 shrink-0">
                    {fuelFilter === 'diesel'
                      ? `Media Gasolio ${formatEurPerLiter(periodStats.dieselAvg)} · Min/Max ${periodStats.dieselMin.toFixed(3).replace('.', ',')}–${periodStats.dieselMax.toFixed(3).replace('.', ',')} €`
                      : fuelFilter === 'petrol'
                        ? `Media Benzina ${formatEurPerLiter(periodStats.petrolAvg)} · Min/Max ${periodStats.petrolMin.toFixed(3).replace('.', ',')}–${periodStats.petrolMax.toFixed(3).replace('.', ',')} €`
                        : `Media periodo: B ${formatEurPerLiter(periodStats.petrolAvg)} · D ${formatEurPerLiter(periodStats.dieselAvg)}`}
                  </span>
                )}
              </>
            ) : (
              <>
                <span>
                  <strong className="text-slate-800 font-semibold">Come si legge:</strong>{' '}
                  I rialzi o cali del petrolio (linea tratteggiata) si riflettono di solito alla pompa dopo 1–3 settimane.
                </span>
                {latest && (
                  <span className="font-mono tabular-nums text-slate-700 shrink-0">
                    Oggi pieno 50 L: B {formatEur(latest.petrol * FULL_TANK_LITERS)} · D {formatEur(latest.diesel * FULL_TANK_LITERS)}
                  </span>
                )}
              </>
            )}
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
              <BarChart data={slicedData} margin={{ top: 12, right: 12, left: 4, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="shortDate"
                  tick={{ fontSize: 12, fill: '#475569', fontFamily: 'IBM Plex Mono' }}
                  tickLine={false}
                  axisLine={{ stroke: '#CBD5E1' }}
                  minTickGap={24}
                />
                <YAxis
                  width={62}
                  tick={{ fontSize: 12, fill: '#475569', fontFamily: 'IBM Plex Mono' }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={formatAxisCents}
                />
                <Tooltip content={<VariationTooltip />} cursor={{ fill: 'rgba(15, 23, 42, 0.05)' }} />
                <ReferenceLine y={0} stroke="#475569" strokeWidth={1.5} />
                <Legend
                  wrapperStyle={{ fontSize: '12px', paddingTop: '10px', color: '#334155' }}
                />
                {(fuelFilter === 'both' || fuelFilter === 'petrol') && (
                  <Bar
                    dataKey="petrolCents"
                    name={fuelFilter === 'both' ? 'Benzina (cent/L)' : 'Variazione Benzina (cent/L)'}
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
                    name={fuelFilter === 'both' ? 'Gasolio (cent/L)' : 'Variazione Gasolio (cent/L)'}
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
              <AreaChart data={slicedData} margin={{ top: 12, right: 12, left: 4, bottom: 4 }}>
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
                  tick={{ fontSize: 12, fill: '#475569', fontFamily: 'IBM Plex Mono' }}
                  tickLine={false}
                  axisLine={{ stroke: '#CBD5E1' }}
                  minTickGap={24}
                />
                <YAxis
                  width={60}
                  domain={['auto', 'auto']}
                  tick={{ fontSize: 12, fill: '#475569', fontFamily: 'IBM Plex Mono' }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={formatAxisEuro}
                />
                <Tooltip content={<PriceTooltip />} />
                <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '10px', color: '#334155' }} />
                {fuelFilter === 'petrol' && periodStats && (
                  <ReferenceLine
                    y={periodStats.petrolAvg}
                    stroke="#0369A1"
                    strokeDasharray="4 4"
                    label={{
                      value: `Media ${periodStats.petrolAvg.toFixed(3).replace('.', ',')} €`,
                      position: 'insideTopRight',
                      fill: '#0369A1',
                      fontSize: 11,
                    }}
                  />
                )}
                {fuelFilter === 'diesel' && periodStats && (
                  <ReferenceLine
                    y={periodStats.dieselAvg}
                    stroke="#B45309"
                    strokeDasharray="4 4"
                    label={{
                      value: `Media ${periodStats.dieselAvg.toFixed(3).replace('.', ',')} €`,
                      position: 'insideTopRight',
                      fill: '#B45309',
                      fontSize: 11,
                    }}
                  />
                )}
                {(fuelFilter === 'both' || fuelFilter === 'petrol') && (
                  <Area
                    type="monotone"
                    dataKey="petrol"
                    name="Benzina Self (€/L)"
                    stroke="#0284C7"
                    strokeWidth={2.2}
                    fill="url(#petrolFill)"
                    activeDot={{ r: 5, strokeWidth: 2, stroke: '#ffffff' }}
                  />
                )}
                {(fuelFilter === 'both' || fuelFilter === 'diesel') && (
                  <Area
                    type="monotone"
                    dataKey="diesel"
                    name="Gasolio Self (€/L)"
                    stroke="#D97706"
                    strokeWidth={2.2}
                    fill="url(#dieselFill)"
                    activeDot={{ r: 5, strokeWidth: 2, stroke: '#ffffff' }}
                  />
                )}
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={slicedData} margin={{ top: 12, right: 8, left: 4, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="shortDate"
                  tick={{ fontSize: 12, fill: '#475569', fontFamily: 'IBM Plex Mono' }}
                  tickLine={false}
                  axisLine={{ stroke: '#CBD5E1' }}
                  minTickGap={24}
                />
                <YAxis
                  yAxisId="left"
                  width={58}
                  domain={['auto', 'auto']}
                  tick={{ fontSize: 12, fill: '#475569', fontFamily: 'IBM Plex Mono' }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={formatAxisEuro}
                />
                <YAxis
                  yAxisId="right"
                  width={48}
                  orientation="right"
                  domain={['auto', 'auto']}
                  tick={{ fontSize: 12, fill: '#0F172A', fontFamily: 'IBM Plex Mono' }}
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
                  strokeWidth={2.2}
                  dot={false}
                  activeDot={{ r: 5, strokeWidth: 2, stroke: '#ffffff' }}
                />
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="diesel"
                  name="Gasolio (€/L)"
                  stroke="#D97706"
                  strokeWidth={2.2}
                  dot={false}
                  activeDot={{ r: 5, strokeWidth: 2, stroke: '#ffffff' }}
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="brentUsd"
                  name="Petrolio Brent ($/barile)"
                  stroke="#0F172A"
                  strokeWidth={2}
                  strokeDasharray="5 4"
                  dot={false}
                  connectNulls
                  activeDot={{ r: 5, strokeWidth: 2, stroke: '#ffffff' }}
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
            Cosa c&apos;è dentro 1 Litro e Prezzi Oggi
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Quota del carburante vs tasse (accise e IVA) e media distributori
          </p>

          {/* Tax Breakdown: Benzina */}
          <div className="mt-5 pt-4 border-t border-slate-100">
            <div className="flex items-baseline justify-between text-xs">
              <span className="font-semibold text-slate-800">Benzina Self</span>
              <span className="font-mono tabular-nums text-slate-600">
                {petrolTaxPct !== null ? `${petrolTaxPct}% sono tasse` : '—'}
              </span>
            </div>
            <div className="mt-2 h-3 w-full rounded-full bg-slate-100 overflow-hidden flex">
              <div
                className="bg-sky-600 h-full transition-all duration-300"
                style={{ width: petrolTaxPct !== null ? `${100 - petrolTaxPct}%` : '50%' }}
                title="Costo industriale del carburante"
              />
              <div
                className="bg-slate-300 h-full transition-all duration-300"
                style={{ width: petrolTaxPct !== null ? `${petrolTaxPct}%` : '50%' }}
                title="Accise e IVA"
              />
            </div>
            <div className="mt-2 flex items-center justify-between text-xs text-slate-600 font-mono tabular-nums">
              <span>Carburante: {formatEurPerLiter(latest?.petrolNet)}</span>
              <span>Tasse: {formatEurPerLiter(latest?.petrolTaxes)}</span>
            </div>
          </div>

          {/* Tax Breakdown: Gasolio */}
          <div className="mt-5 pt-4 border-t border-slate-100">
            <div className="flex items-baseline justify-between text-xs">
              <span className="font-semibold text-slate-800">Gasolio (Diesel) Self</span>
              <span className="font-mono tabular-nums text-slate-600">
                {dieselTaxPct !== null ? `${dieselTaxPct}% sono tasse` : '—'}
              </span>
            </div>
            <div className="mt-2 h-3 w-full rounded-full bg-slate-100 overflow-hidden flex">
              <div
                className="bg-amber-600 h-full transition-all duration-300"
                style={{ width: dieselTaxPct !== null ? `${100 - dieselTaxPct}%` : '50%' }}
                title="Costo industriale del carburante"
              />
              <div
                className="bg-slate-300 h-full transition-all duration-300"
                style={{ width: dieselTaxPct !== null ? `${dieselTaxPct}%` : '50%' }}
                title="Accise e IVA"
              />
            </div>
            <div className="mt-2 flex items-center justify-between text-xs text-slate-600 font-mono tabular-nums">
              <span>Carburante: {formatEurPerLiter(latest?.dieselNet)}</span>
              <span>Tasse: {formatEurPerLiter(latest?.dieselTaxes)}</span>
            </div>
          </div>

          {/* Spread Gasolio - Benzina */}
          <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-medium text-slate-700">Differenza Gasolio – Benzina</div>
              <div className="text-[11px] text-slate-500">
                {dieselPetrolSpread == null
                  ? 'Media settimanale MASE'
                  : dieselPetrolSpread < 0
                    ? 'Il gasolio costa meno della benzina'
                    : dieselPetrolSpread > 0
                      ? 'Il gasolio costa più della benzina'
                      : 'Prezzi allineati'}
              </div>
            </div>
            <div className="text-right font-mono tabular-nums shrink-0">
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
            <span className="text-xs font-semibold text-slate-800">Prezzi ai Distributori Oggi (MIMIT)</span>
            <span className="text-[11px] text-slate-500 font-mono tabular-nums">
              {mimit ? `${mimit.totalStations.toLocaleString('it-IT')} impianti` : '—'}
            </span>
          </div>
          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-600">Benzina Self / Servito</span>
              <span className="font-mono tabular-nums font-medium text-slate-900">
                {mimit?.national.petrolSelf?.toFixed(3).replace('.', ',') ?? '—'} ·{' '}
                {mimit?.national.petrolServito?.toFixed(3).replace('.', ',') ?? '—'} €/L
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-600">Gasolio Self / Servito</span>
              <span className="font-mono tabular-nums font-medium text-slate-900">
                {mimit?.national.dieselSelf?.toFixed(3).replace('.', ',') ?? '—'} ·{' '}
                {mimit?.national.dieselServito?.toFixed(3).replace('.', ',') ?? '—'} €/L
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
