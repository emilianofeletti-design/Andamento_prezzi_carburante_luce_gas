import { useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import crudeMaritimeImg from '../assets/images/crude_oil_maritime_1795901260849.jpg';
import { EditorialImage } from './EditorialImage.tsx';
import type { OilMarketResponse, WeeklyFuelPoint } from '../types/market.ts';
import {
  formatEur,
  formatEurPerLiter,
  formatItDate,
  formatSignedPct,
  formatUsd,
} from '../utils/formatters.ts';

type CrudeSelection = 'brent' | 'wti' | 'compare';
type CrudeUnit = 'eur-liter' | 'usd-barrel';

interface CrudeOilSectionProps {
  oil: OilMarketResponse | null;
  oilRange: string;
  onRangeChange: (range: string) => void;
  onRefreshOil: () => void;
  loading: boolean;
  weeklySeries: WeeklyFuelPoint[];
}

const OIL_RANGES = [
  { key: '1mo', label: '1 mese' },
  { key: '3mo', label: '3 mesi' },
  { key: '1y', label: '1 anno' },
  { key: '5y', label: '5 anni' },
  { key: '10y', label: '10 anni' },
  { key: 'max', label: 'Dal 1987' },
] as const;

const BARREL_LITERS = 158.987;

interface OilTooltipPayloadItem {
  payload?: {
    dateLabel: string;
    isoDate: string;
    brent?: number;
    wti?: number;
    brentEur?: number;
    brentEurLiter?: number;
    wtiEur?: number;
    wtiEurLiter?: number;
  };
}

function OilTooltip({
  active,
  payload,
  selection,
}: {
  active?: boolean;
  payload?: OilTooltipPayloadItem[];
  selection: CrudeSelection;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-md text-xs min-w-[235px]">
      <div className="font-semibold text-slate-900 pb-2 mb-2 border-b border-slate-100">
        {formatItDate(point.isoDate)}
      </div>
      <div className="space-y-2">
        {(selection === 'brent' || selection === 'compare') && point.brent != null && (
          <div>
            <div className="flex items-center justify-between gap-4">
              <span className="inline-flex items-center gap-1.5 text-slate-800 font-semibold">
                <span className="w-2 h-2 rounded-xs bg-slate-900 inline-block" aria-hidden="true" />
                Brent (riferimento Europa)
              </span>
              <span className="font-mono tabular-nums font-bold text-slate-900">
                {formatUsd(point.brent)} /bbl
              </span>
            </div>
            {point.brentEur != null && point.brentEurLiter != null && (
              <div className="mt-0.5 flex items-center justify-between gap-4 text-[11px] text-slate-500">
                <span>In euro: {formatEur(point.brentEur)} /barile</span>
                <span className="font-mono tabular-nums">~{formatEurPerLiter(point.brentEurLiter)}</span>
              </div>
            )}
          </div>
        )}
        {(selection === 'wti' || selection === 'compare') && point.wti != null && (
          <div className={selection === 'compare' ? 'pt-2 border-t border-slate-100' : ''}>
            <div className="flex items-center justify-between gap-4">
              <span className="inline-flex items-center gap-1.5 text-amber-800 font-semibold">
                <span className="w-2 h-2 rounded-xs bg-amber-600 inline-block" aria-hidden="true" />
                WTI (riferimento USA)
              </span>
              <span className="font-mono tabular-nums font-bold text-slate-900">
                {formatUsd(point.wti)} /bbl
              </span>
            </div>
            {point.wtiEur != null && point.wtiEurLiter != null && (
              <div className="mt-0.5 flex items-center justify-between gap-4 text-[11px] text-slate-500">
                <span>In euro: {formatEur(point.wtiEur)} /barile</span>
                <span className="font-mono tabular-nums">~{formatEurPerLiter(point.wtiEurLiter)}</span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

interface CrudeChartPoint {
  dateLabel: string;
  isoDate: string;
  brent?: number;
  brentEur?: number;
  brentEurLiter?: number;
  wti?: number;
  wtiEur?: number;
  wtiEurLiter?: number;
}

export function CrudeOilSection({
  oil,
  oilRange,
  onRangeChange,
  onRefreshOil,
  loading,
  weeklySeries,
}: CrudeOilSectionProps) {
  const [selection, setSelection] = useState<CrudeSelection>('brent');
  const [unit, setUnit] = useState<CrudeUnit>('eur-liter');

  const chartData = useMemo<CrudeChartPoint[]>(() => {
    if (!oil) return [];
    const eurUsd = oil.eurUsd || 1.09;
    const brentHist = oil.brent.history;
    const wtiHist = oil.wti.history;

    if (selection === 'wti') {
      return wtiHist.map((pt) => {
        const wtiEur = pt.close / eurUsd;
        return {
          dateLabel: pt.dateLabel,
          isoDate: pt.isoDate,
          wti: pt.close,
          wtiEur: Number(wtiEur.toFixed(2)),
          wtiEurLiter: Number((wtiEur / BARREL_LITERS).toFixed(3)),
        };
      });
    }

    const wtiByDate = new Map<string, number>();
    for (const pt of wtiHist) {
      wtiByDate.set(pt.isoDate, pt.close);
    }

    return brentHist.map((pt, idx) => {
      const wtiClose = wtiByDate.get(pt.isoDate) ?? wtiHist[idx]?.close ?? undefined;
      const brentEur = pt.close / eurUsd;
      const wtiEur = wtiClose != null ? wtiClose / eurUsd : undefined;
      return {
        dateLabel: pt.dateLabel,
        isoDate: pt.isoDate,
        brent: pt.close,
        brentEur: Number(brentEur.toFixed(2)),
        brentEurLiter: Number((brentEur / BARREL_LITERS).toFixed(3)),
        wti: wtiClose,
        wtiEur: wtiEur != null ? Number(wtiEur.toFixed(2)) : undefined,
        wtiEurLiter: wtiEur != null ? Number((wtiEur / BARREL_LITERS).toFixed(3)) : undefined,
      };
    });
  }, [oil, selection]);

  const activeQuote = selection === 'wti' ? oil?.wti : oil?.brent;

  const periodSummary = useMemo(() => {
    if (chartData.length === 0) return null;
    const vals = chartData
      .map((d) =>
        unit === 'eur-liter'
          ? selection === 'wti'
            ? d.wtiEurLiter
            : d.brentEurLiter
          : selection === 'wti'
            ? d.wti
            : d.brent
      )
      .filter((v): v is number => v != null && Number.isFinite(v));
    if (vals.length === 0) return null;
    const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
    return {
      min: Math.min(...vals),
      max: Math.max(...vals),
      avg,
    };
  }, [chartData, selection, unit]);

  const fourWeekStats = useMemo(() => {
    if (weeklySeries.length < 5) return null;
    const last = weeklySeries[weeklySeries.length - 1];
    const prev4w = weeklySeries[weeklySeries.length - 5];
    const petrol4wPct = ((last.petrol - prev4w.petrol) / prev4w.petrol) * 100;
    const diesel4wPct = ((last.diesel - prev4w.diesel) / prev4w.diesel) * 100;
    return {
      petrol4wPct: Number(petrol4wPct.toFixed(2)),
      diesel4wPct: Number(diesel4wPct.toFixed(2)),
    };
  }, [weeklySeries]);

  return (
    <section
      id="petrolio-greggio"
      aria-label="Andamento del petrolio greggio da fonti ufficiali open data"
      className="bg-white border border-slate-200 rounded-xl p-6"
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-100">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Petrolio Greggio (Quotazioni Ufficiali EIA / FRED)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Prezzo del petrolio grezzo prima della raffinazione · Ultimo dato ufficiale{' '}
            {oil ? formatItDate(oil.brent.latestDate) : '—'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setSelection('brent')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selection === 'brent' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Brent (Europa)
            </button>
            <button
              type="button"
              onClick={() => setSelection('wti')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selection === 'wti' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              WTI (USA)
            </button>
            <button
              type="button"
              onClick={() => setSelection('compare')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selection === 'compare' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Confronta entrambi
            </button>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setUnit('eur-liter')}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                unit === 'eur-liter' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              €/L
            </button>
            <button
              type="button"
              onClick={() => setUnit('usd-barrel')}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                unit === 'usd-barrel' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              $/barile
            </button>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto max-w-full">
            {OIL_RANGES.map((r) => (
              <button
                key={r.key}
                type="button"
                onClick={() => onRangeChange(r.key)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  oilRange === r.key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onRefreshOil}
            disabled={loading}
            aria-label="Aggiorna quotazioni petrolio"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Aggiorna
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mt-6 items-stretch">
        <div className="lg:col-span-8 flex flex-col">
          <div className="flex flex-wrap items-baseline justify-between gap-4 mb-2.5">
            <div className="flex items-baseline gap-3">
              <span className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
                {activeQuote
                  ? unit === 'eur-liter' && oil
                    ? formatEurPerLiter(
                        selection === 'wti'
                          ? oil.wtiEurPerBarrel / BARREL_LITERS
                          : oil.brentEurPerLiter
                      )
                    : formatUsd(activeQuote.price)
                  : '—'}
              </span>
              <span className="text-xs text-slate-600">
                {unit === 'eur-liter'
                  ? selection === 'compare'
                    ? 'Confronto Brent (Europa) e WTI (USA) in €/litro grezzo'
                    : `${selection === 'wti' ? 'Petrolio WTI (USA)' : 'Petrolio Brent (riferimento Europa)'} · equivalente €/litro grezzo`
                  : selection === 'compare'
                    ? 'Confronto Brent (Europa) e WTI (USA) in $ per barile'
                    : `${selection === 'wti' ? 'Petrolio WTI (USA)' : 'Petrolio Brent (riferimento Europa)'} · dollari al barile`}
              </span>
            </div>
            {activeQuote && (
              <div className="text-xs text-slate-600 font-mono tabular-nums">
                Nel periodo ({OIL_RANGES.find((r) => r.key === oilRange)?.label}):{' '}
                <strong
                  className={
                    activeQuote.periodChangePercent > 0
                      ? 'text-red-700'
                      : activeQuote.periodChangePercent < 0
                        ? 'text-emerald-700'
                        : 'text-slate-700'
                  }
                >
                  {formatSignedPct(activeQuote.periodChangePercent)}
                </strong>
              </div>
            )}
          </div>

          {/* Reading Guide & Period Summary */}
          <div className="py-2 mb-3 border-y border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-600">
            <span>
              <strong className="text-slate-800 font-semibold">Come si legge:</strong>{' '}
              1 barile = 159 litri. Linea tratteggiata = prezzo medio del periodo.
            </span>
            {periodSummary && (
              <span className="font-mono tabular-nums text-slate-700 shrink-0">
                Min{' '}
                {unit === 'eur-liter'
                  ? formatEurPerLiter(periodSummary.min)
                  : formatUsd(periodSummary.min)}{' '}
                · Media{' '}
                {unit === 'eur-liter'
                  ? formatEurPerLiter(periodSummary.avg)
                  : formatUsd(periodSummary.avg)}{' '}
                · Max{' '}
                {unit === 'eur-liter'
                  ? formatEurPerLiter(periodSummary.max)
                  : formatUsd(periodSummary.max)}
              </span>
            )}
          </div>

          <div className="h-[290px] w-full">
            {loading && chartData.length === 0 ? (
              <div className="h-full w-full bg-slate-50 rounded-lg animate-pulse flex items-center justify-center text-xs text-slate-400">
                Caricamento serie storica EIA / FRED...
              </div>
            ) : selection === 'compare' ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 10, right: 12, left: 2, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="dateLabel"
                    tick={{ fontSize: 12, fill: '#475569', fontFamily: 'IBM Plex Mono' }}
                    tickLine={false}
                    axisLine={{ stroke: '#CBD5E1' }}
                    minTickGap={28}
                  />
                  <YAxis
                    width={58}
                    domain={['auto', 'auto']}
                    tick={{ fontSize: 12, fill: '#475569', fontFamily: 'IBM Plex Mono' }}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v: number) =>
                      unit === 'eur-liter' ? `${v.toFixed(2).replace('.', ',')} €` : `$${v.toFixed(0)}`
                    }
                  />
                  <Tooltip content={<OilTooltip selection={selection} />} />
                  <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px', color: '#334155' }} />
                  <Line
                    type="monotone"
                    dataKey={unit === 'eur-liter' ? 'brentEurLiter' : 'brent'}
                    name={unit === 'eur-liter' ? 'Brent (€/L)' : 'Brent (Europa)'}
                    stroke="#0F172A"
                    strokeWidth={2.2}
                    dot={false}
                    activeDot={{ r: 5, strokeWidth: 2, stroke: '#ffffff' }}
                  />
                  <Line
                    type="monotone"
                    dataKey={unit === 'eur-liter' ? 'wtiEurLiter' : 'wti'}
                    name={unit === 'eur-liter' ? 'WTI (€/L)' : 'WTI (USA)'}
                    stroke="#D97706"
                    strokeWidth={2.2}
                    dot={false}
                    connectNulls
                    activeDot={{ r: 5, strokeWidth: 2, stroke: '#ffffff' }}
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 10, right: 12, left: 2, bottom: 4 }}>
                  <defs>
                    <linearGradient id="crudeFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={selection === 'wti' ? '#D97706' : '#0F172A'} stopOpacity={0.14} />
                      <stop offset="95%" stopColor={selection === 'wti' ? '#D97706' : '#0F172A'} stopOpacity={0.01} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="dateLabel"
                    tick={{ fontSize: 12, fill: '#475569', fontFamily: 'IBM Plex Mono' }}
                    tickLine={false}
                    axisLine={{ stroke: '#CBD5E1' }}
                    minTickGap={28}
                  />
                  <YAxis
                    width={58}
                    domain={['auto', 'auto']}
                    tick={{ fontSize: 12, fill: '#475569', fontFamily: 'IBM Plex Mono' }}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v: number) =>
                      unit === 'eur-liter' ? `${v.toFixed(2).replace('.', ',')} €` : `$${v.toFixed(0)}`
                    }
                  />
                  <Tooltip content={<OilTooltip selection={selection} />} />
                  {periodSummary && (
                    <ReferenceLine
                      y={periodSummary.avg}
                      stroke="#64748B"
                      strokeDasharray="4 4"
                      label={{
                        value:
                          unit === 'eur-liter'
                            ? `Media ${periodSummary.avg.toFixed(3).replace('.', ',')} €/L`
                            : `Media $${periodSummary.avg.toFixed(1).replace('.', ',')}`,
                        position: 'insideTopRight',
                        fill: '#475569',
                        fontSize: 11,
                      }}
                    />
                  )}
                  <Area
                    type="monotone"
                    dataKey={
                      unit === 'eur-liter'
                        ? selection === 'wti'
                          ? 'wtiEurLiter'
                          : 'brentEurLiter'
                        : selection === 'wti'
                          ? 'wti'
                          : 'brent'
                    }
                    name={
                      unit === 'eur-liter'
                        ? selection === 'wti'
                          ? 'WTI (€/L)'
                          : 'Brent (€/L)'
                        : selection === 'wti'
                          ? 'WTI (USA)'
                          : 'Brent (Europa)'
                    }
                    stroke={selection === 'wti' ? '#D97706' : '#0F172A'}
                    strokeWidth={2.2}
                    fill="url(#crudeFill)"
                    activeDot={{ r: 5, strokeWidth: 2, stroke: '#ffffff' }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="lg:col-span-4 lg:border-l lg:border-slate-100 lg:pl-6 flex flex-col justify-between gap-4">
          <div>
            <EditorialImage
              src={crudeMaritimeImg}
              alt="Piattaforma offshore e petroliera al tramonto"
              kicker="Mercato globale"
              caption="Greggio Brent & WTI · 1 barile = 159 litri"
              className="h-36 mb-4"
            />
            <h3 className="text-sm font-semibold text-slate-900">
              Riepilogo Greggio &amp; Cambio Euro
            </h3>
            <div className="mt-2.5 divide-y divide-slate-100 text-xs">
              <div className="py-2.5 flex items-center justify-between">
                <span className="text-slate-500">Data rilevazione EIA</span>
                <span className="font-mono tabular-nums font-medium text-slate-900">
                  {activeQuote ? formatItDate(activeQuote.latestDate) : '—'}
                </span>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <span className="text-slate-500">Giorno precedente</span>
                <span className="font-mono tabular-nums font-medium text-slate-900">
                  {activeQuote ? formatUsd(activeQuote.previousClose) : '—'}
                </span>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <span className="text-slate-500">Min – Max ultimo anno</span>
                <span className="font-mono tabular-nums font-medium text-slate-900">
                  {activeQuote?.fiftyTwoWeekLow != null && activeQuote?.fiftyTwoWeekHigh != null
                    ? `${formatUsd(activeQuote.fiftyTwoWeekLow)} – ${formatUsd(activeQuote.fiftyTwoWeekHigh)}`
                    : '—'}
                </span>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <span className="text-slate-500">
                  Cambio Euro/Dollaro ({oil ? formatItDate(oil.eurUsdDate) : '—'})
                </span>
                <span className="font-mono tabular-nums font-medium text-slate-900">
                  {oil ? `1 € = ${oil.eurUsd.toFixed(4).replace('.', ',')} $` : '—'}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-slate-200">
            <h4 className="text-xs font-semibold text-slate-800">
              Quanto incide su 1 litro alla pompa?
            </h4>
            <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
              Un barile contiene circa 159 litri. Al cambio ufficiale BCE, la sola materia prima petrolio Brent vale oggi{' '}
              <strong className="font-mono tabular-nums text-slate-900">
                {formatEurPerLiter(oil?.brentEurPerLiter)}
              </strong>{' '}
              (il resto del prezzo alla pompa dipende da raffinazione, distribuzione, accise e IVA).
            </p>
            {fourWeekStats && (
              <div className="mt-3 pt-3 border-t border-slate-100 grid grid-cols-2 gap-3 text-xs">
                <div>
                  <div className="text-[11px] text-slate-500">Benzina (ultime 4 sett.)</div>
                  <div className={`font-mono tabular-nums font-semibold mt-0.5 ${fourWeekStats.petrol4wPct > 0 ? 'text-red-700' : 'text-emerald-700'}`}>
                    {formatSignedPct(fourWeekStats.petrol4wPct)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">Gasolio (ultime 4 sett.)</div>
                  <div className={`font-mono tabular-nums font-semibold mt-0.5 ${fourWeekStats.diesel4wPct > 0 ? 'text-red-700' : 'text-emerald-700'}`}>
                    {formatSignedPct(fourWeekStats.diesel4wPct)}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
