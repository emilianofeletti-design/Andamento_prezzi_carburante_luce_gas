import { useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { OilMarketResponse, WeeklyFuelPoint } from '../types/market.ts';
import {
  formatEur,
  formatEurPerLiter,
  formatItDate,
  formatSignedPct,
  formatUsd,
} from '../utils/formatters.ts';

type CrudeSelection = 'brent' | 'wti' | 'compare';

interface CrudeOilSectionProps {
  oil: OilMarketResponse | null;
  oilRange: string;
  onRangeChange: (range: string) => void;
  onRefreshOil: () => void;
  loading: boolean;
  weeklySeries: WeeklyFuelPoint[];
}

const OIL_RANGES = [
  { key: '1mo', label: '1M' },
  { key: '3mo', label: '3M' },
  { key: '1y', label: '1A' },
  { key: '5y', label: '5A' },
  { key: '10y', label: '10A' },
  { key: 'max', label: 'MAX' },
] as const;

interface OilTooltipPayloadItem {
  payload?: {
    dateLabel: string;
    isoDate: string;
    brent?: number;
    wti?: number;
    brentEur?: number;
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
    <div className="bg-white border border-slate-200 rounded-lg p-3 shadow-sm text-xs min-w-[190px]">
      <div className="font-semibold text-slate-900 pb-1.5 mb-1.5 border-b border-slate-100">
        {formatItDate(point.isoDate)}
      </div>
      <div className="space-y-1">
        {(selection === 'brent' || selection === 'compare') && point.brent != null && (
          <div className="flex items-center justify-between gap-4">
            <span className="text-slate-700 font-medium">Brent Spot (EIA)</span>
            <span className="font-mono tabular-nums font-semibold text-slate-900">
              {formatUsd(point.brent)}
            </span>
          </div>
        )}
        {selection === 'brent' && point.brentEur != null && (
          <div className="flex items-center justify-between gap-4 text-[11px] text-slate-500">
            <span>Equivalente EUR</span>
            <span className="font-mono tabular-nums">{formatEur(point.brentEur)} /bbl</span>
          </div>
        )}
        {(selection === 'wti' || selection === 'compare') && point.wti != null && (
          <div className="flex items-center justify-between gap-4">
            <span className="text-amber-700 font-medium">WTI Spot (EIA)</span>
            <span className="font-mono tabular-nums font-semibold text-slate-900">
              {formatUsd(point.wti)}
            </span>
          </div>
        )}
      </div>
    </div>
  );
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

  const chartData = useMemo(() => {
    if (!oil) return [];
    const eurUsd = oil.eurUsd || 1.09;
    const brentHist = oil.brent.history;
    const wtiHist = oil.wti.history;

    if (selection === 'wti') {
      return wtiHist.map((pt) => ({
        dateLabel: pt.dateLabel,
        isoDate: pt.isoDate,
        wti: pt.close,
      }));
    }

    const wtiByDate = new Map<string, number>();
    for (const pt of wtiHist) {
      wtiByDate.set(pt.isoDate, pt.close);
    }

    return brentHist.map((pt, idx) => {
      const wtiClose = wtiByDate.get(pt.isoDate) ?? wtiHist[idx]?.close ?? undefined;
      return {
        dateLabel: pt.dateLabel,
        isoDate: pt.isoDate,
        brent: pt.close,
        brentEur: Number((pt.close / eurUsd).toFixed(2)),
        wti: wtiClose,
      };
    });
  }, [oil, selection]);

  const activeQuote = selection === 'wti' ? oil?.wti : oil?.brent;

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
            Petrolio Greggio (Dati Ufficiali EIA / FRED)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Prezzi spot giornalieri Brent Europe e WTI Cushing · Ultima rilevazione ufficiale{' '}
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
              Brent Spot
            </button>
            <button
              type="button"
              onClick={() => setSelection('wti')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selection === 'wti' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              WTI Spot
            </button>
            <button
              type="button"
              onClick={() => setSelection('compare')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selection === 'compare' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Brent vs WTI
            </button>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {OIL_RANGES.map((r) => (
              <button
                key={r.key}
                type="button"
                onClick={() => onRangeChange(r.key)}
                className={`px-2.5 py-1.5 text-xs font-mono font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
          <div className="flex flex-wrap items-baseline justify-between gap-4 mb-3">
            <div className="flex items-baseline gap-3">
              <span className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
                {activeQuote ? formatUsd(activeQuote.price) : '—'}
              </span>
              <span className="text-xs text-slate-500">
                {selection === 'compare' ? 'Brent Europe vs WTI Cushing ($/barile)' : `${activeQuote?.name ?? ''} ($/barile)`}
              </span>
            </div>
            {activeQuote && (
              <div className="text-xs text-slate-600 font-mono tabular-nums">
                Variazione periodo ({OIL_RANGES.find((r) => r.key === oilRange)?.label}):{' '}
                <strong
                  className={
                    activeQuote.periodChangePercent > 0
                      ? 'text-emerald-700'
                      : activeQuote.periodChangePercent < 0
                        ? 'text-red-700'
                        : 'text-slate-700'
                  }
                >
                  {formatSignedPct(activeQuote.periodChangePercent)}
                </strong>
              </div>
            )}
          </div>

          <div className="h-[290px] w-full">
            {loading && chartData.length === 0 ? (
              <div className="h-full w-full bg-slate-50 rounded-lg animate-pulse flex items-center justify-center text-xs text-slate-400">
                Caricamento serie storica EIA / FRED...
              </div>
            ) : selection === 'compare' ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 8, right: 12, left: -8, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="dateLabel"
                    tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'IBM Plex Mono' }}
                    tickLine={false}
                    axisLine={{ stroke: '#CBD5E1' }}
                    minTickGap={28}
                  />
                  <YAxis
                    domain={['auto', 'auto']}
                    tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'IBM Plex Mono' }}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v: number) => `$${v.toFixed(0)}`}
                  />
                  <Tooltip content={<OilTooltip selection={selection} />} />
                  <Line
                    type="monotone"
                    dataKey="brent"
                    name="Brent"
                    stroke="#0F172A"
                    strokeWidth={2}
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="wti"
                    name="WTI"
                    stroke="#D97706"
                    strokeWidth={2}
                    dot={false}
                    connectNulls
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 8, right: 12, left: -8, bottom: 4 }}>
                  <defs>
                    <linearGradient id="crudeFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={selection === 'wti' ? '#D97706' : '#0F172A'} stopOpacity={0.14} />
                      <stop offset="95%" stopColor={selection === 'wti' ? '#D97706' : '#0F172A'} stopOpacity={0.01} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="dateLabel"
                    tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'IBM Plex Mono' }}
                    tickLine={false}
                    axisLine={{ stroke: '#CBD5E1' }}
                    minTickGap={28}
                  />
                  <YAxis
                    domain={['auto', 'auto']}
                    tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'IBM Plex Mono' }}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v: number) => `$${v.toFixed(0)}`}
                  />
                  <Tooltip content={<OilTooltip selection={selection} />} />
                  <Area
                    type="monotone"
                    dataKey={selection === 'wti' ? 'wti' : 'brent'}
                    stroke={selection === 'wti' ? '#D97706' : '#0F172A'}
                    strokeWidth={2}
                    fill="url(#crudeFill)"
                    activeDot={{ r: 4 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="lg:col-span-4 lg:border-l lg:border-slate-100 lg:pl-6 flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Dettagli Serie Ufficiali (EIA &amp; BCE)
            </h3>
            <div className="mt-3 divide-y divide-slate-100 text-xs">
              <div className="py-2.5 flex items-center justify-between">
                <span className="text-slate-500">Data rilevazione EIA</span>
                <span className="font-mono tabular-nums font-medium text-slate-900">
                  {activeQuote ? formatItDate(activeQuote.latestDate) : '—'}
                </span>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <span className="text-slate-500">Seduta precedente</span>
                <span className="font-mono tabular-nums font-medium text-slate-900">
                  {activeQuote ? formatUsd(activeQuote.previousClose) : '—'}
                </span>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <span className="text-slate-500">Range 52 settimane</span>
                <span className="font-mono tabular-nums font-medium text-slate-900">
                  {activeQuote?.fiftyTwoWeekLow != null && activeQuote?.fiftyTwoWeekHigh != null
                    ? `${formatUsd(activeQuote.fiftyTwoWeekLow)} – ${formatUsd(activeQuote.fiftyTwoWeekHigh)}`
                    : '—'}
                </span>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <span className="text-slate-500">
                  Cambio BCE ({oil ? formatItDate(oil.eurUsdDate) : '—'})
                </span>
                <span className="font-mono tabular-nums font-medium text-slate-900">
                  {oil ? `${oil.eurUsd.toFixed(4)} (${formatSignedPct(oil.eurUsdChangePct)})` : '—'}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-slate-200">
            <h4 className="text-xs font-semibold text-slate-800">
              Trasmissione Greggio → Pompa
            </h4>
            <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
              1 barile equivale a 158,99 litri. Al cambio ufficiale BCE, il greggio Brent incide come materia prima grezza per{' '}
              <strong className="font-mono tabular-nums text-slate-800">
                {formatEurPerLiter(oil?.brentEurPerLiter)}
              </strong>{' '}
              prima di raffinazione, distribuzione, accise e IVA.
            </p>
            {fourWeekStats && (
              <div className="mt-3 pt-3 border-t border-slate-100 grid grid-cols-2 gap-3 text-xs">
                <div>
                  <div className="text-[11px] text-slate-500">Benzina (4 sett.)</div>
                  <div className={`font-mono tabular-nums font-semibold mt-0.5 ${fourWeekStats.petrol4wPct > 0 ? 'text-red-700' : 'text-emerald-700'}`}>
                    {formatSignedPct(fourWeekStats.petrol4wPct)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">Gasolio (4 sett.)</div>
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
