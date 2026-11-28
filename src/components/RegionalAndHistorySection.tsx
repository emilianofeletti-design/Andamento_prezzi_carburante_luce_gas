import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, Search } from 'lucide-react';
import type { MimitDailyResponse, WeeklyFuelPoint } from '../types/market.ts';
import {
  formatCentsDelta,
  formatEurPerLiter,
  formatItDate,
  formatSignedPct,
} from '../utils/formatters.ts';

type ActiveTab = 'regions' | 'history';
type RegionSortKey = 'region' | 'petrolSelf' | 'dieselSelf' | 'petrolServito' | 'dieselServito' | 'stationsCount';

interface RegionalAndHistorySectionProps {
  mimit: MimitDailyResponse | null;
  weeklySeries: WeeklyFuelPoint[];
  loadingMimit: boolean;
  loadingWeekly: boolean;
}

function SortIcon({ active, dir }: { active: boolean; dir: 'asc' | 'desc' }) {
  if (!active) return <ArrowUpDown className="w-3 h-3 text-slate-400 inline ml-1" aria-hidden="true" />;
  return dir === 'asc'
    ? <ArrowUp className="w-3 h-3 text-slate-900 inline ml-1" aria-hidden="true" />
    : <ArrowDown className="w-3 h-3 text-slate-900 inline ml-1" aria-hidden="true" />;
}

export function RegionalAndHistorySection({
  mimit,
  weeklySeries,
  loadingMimit,
  loadingWeekly,
}: RegionalAndHistorySectionProps) {
  const [activeTab, setActiveTab] = useState<ActiveTab>('regions');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortKey, setSortKey] = useState<RegionSortKey>('region');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [selectedYear, setSelectedYear] = useState<string>('all');
  const [page, setPage] = useState<number>(0);
  const PAGE_SIZE = 52;

  const handleSort = (key: RegionSortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'region' ? 'asc' : 'desc');
    }
  };

  const filteredRegions = useMemo(() => {
    const list = mimit?.regions ?? [];
    const q = searchQuery.trim().toLowerCase();
    const filtered = q
      ? list.filter((r) => r.region.toLowerCase().includes(q))
      : list.slice();

    filtered.sort((a, b) => {
      if (sortKey === 'region') {
        const cmp = a.region.localeCompare(b.region, 'it');
        return sortDir === 'asc' ? cmp : -cmp;
      }
      const va = a[sortKey] ?? -Infinity;
      const vb = b[sortKey] ?? -Infinity;
      return sortDir === 'asc' ? va - vb : vb - va;
    });

    return filtered;
  }, [mimit, searchQuery, sortKey, sortDir]);

  const availableYears = useMemo(() => {
    const years = new Set<string>();
    for (const row of weeklySeries) {
      years.add(row.date.slice(0, 4));
    }
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [weeklySeries]);

  const filteredHistory = useMemo(() => {
    const rev = weeklySeries.slice().reverse();
    if (selectedYear === 'all') return rev;
    return rev.filter((r) => r.date.startsWith(selectedYear));
  }, [weeklySeries, selectedYear]);

  const totalPages = Math.max(1, Math.ceil(filteredHistory.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const pagedHistory = useMemo(() => {
    const start = safePage * PAGE_SIZE;
    return filteredHistory.slice(start, start + PAGE_SIZE);
  }, [filteredHistory, safePage]);

  return (
    <section
      id="medie-regionali"
      aria-label="Medie regionali e storico settimanale"
      className="bg-white border border-slate-200 rounded-xl p-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-100">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Dettaglio Territoriale e Serie Storica
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {activeTab === 'regions'
              ? `Medie giornaliere per regione elaborate dai file ufficiali MIMIT (${mimit ? formatItDate(mimit.extractedDate) : '—'})`
              : 'Storico delle rilevazioni ufficiali settimanali pubblicate dal MASE'}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setActiveTab('regions')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'regions'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Medie Regionali (MIMIT)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'history'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Storico Settimanale (MASE)
          </button>
        </div>
      </div>

      {activeTab === 'regions' ? (
        <div className="mt-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div className="relative max-w-xs w-full">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cerca regione..."
                aria-label="Cerca regione"
                className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-900"
              />
            </div>

            {mimit && (
              <div className="text-xs text-slate-500 font-mono tabular-nums">
                Media Italia Self: Benzina{' '}
                <strong className="text-slate-900">{formatEurPerLiter(mimit.national.petrolSelf)}</strong> · Gasolio{' '}
                <strong className="text-slate-900">{formatEurPerLiter(mimit.national.dieselSelf)}</strong>
              </div>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-2.5 pr-4">
                    <button
                      type="button"
                      onClick={() => handleSort('region')}
                      className="inline-flex items-center hover:text-slate-900 cursor-pointer whitespace-nowrap"
                    >
                      Regione
                      <SortIcon active={sortKey === 'region'} dir={sortDir} />
                    </button>
                  </th>
                  <th className="py-2.5 px-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleSort('stationsCount')}
                      className="inline-flex items-center justify-end hover:text-slate-900 cursor-pointer whitespace-nowrap"
                    >
                      Impianti
                      <SortIcon active={sortKey === 'stationsCount'} dir={sortDir} />
                    </button>
                  </th>
                  <th className="py-2.5 px-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleSort('petrolSelf')}
                      className="inline-flex items-center justify-end hover:text-slate-900 cursor-pointer whitespace-nowrap"
                    >
                      Benzina Self
                      <SortIcon active={sortKey === 'petrolSelf'} dir={sortDir} />
                    </button>
                  </th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Scost. Benzina</th>
                  <th className="py-2.5 px-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleSort('dieselSelf')}
                      className="inline-flex items-center justify-end hover:text-slate-900 cursor-pointer whitespace-nowrap"
                    >
                      Gasolio Self
                      <SortIcon active={sortKey === 'dieselSelf'} dir={sortDir} />
                    </button>
                  </th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Scost. Gasolio</th>
                  <th className="py-2.5 px-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleSort('petrolServito')}
                      className="inline-flex items-center justify-end hover:text-slate-900 cursor-pointer whitespace-nowrap"
                    >
                      Benzina Servito
                      <SortIcon active={sortKey === 'petrolServito'} dir={sortDir} />
                    </button>
                  </th>
                  <th className="py-2.5 pl-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleSort('dieselServito')}
                      className="inline-flex items-center justify-end hover:text-slate-900 cursor-pointer whitespace-nowrap"
                    >
                      Gasolio Servito
                      <SortIcon active={sortKey === 'dieselServito'} dir={sortDir} />
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {loadingMimit && filteredRegions.length === 0 ? (
                  Array.from({ length: 8 }).map((_, idx) => (
                    <tr key={idx} className="h-10">
                      <td colSpan={8} className="py-2">
                        <div className="h-5 bg-slate-100 rounded animate-pulse w-full" />
                      </td>
                    </tr>
                  ))
                ) : filteredRegions.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-slate-500">
                      <div>Nessuna regione trovata per &ldquo;{searchQuery}&rdquo;.</div>
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        className="mt-2 px-3 py-1.5 text-xs font-medium text-slate-900 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                      >
                        Mostra tutte le regioni
                      </button>
                    </td>
                  </tr>
                ) : (
                  filteredRegions.map((row) => (
                    <tr key={row.region} className="h-10 hover:bg-slate-50/80 transition-colors">
                      <td className="py-2 pr-4 font-medium text-slate-900 whitespace-nowrap">
                        {row.region}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-500">
                        {row.stationsCount.toLocaleString('it-IT')}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {formatEurPerLiter(row.petrolSelf)}
                      </td>
                      <td
                        className={`py-2 px-3 text-right font-mono tabular-nums ${
                          (row.petrolSpreadVsNational ?? 0) > 0.0005
                            ? 'text-red-700'
                            : (row.petrolSpreadVsNational ?? 0) < -0.0005
                              ? 'text-emerald-700'
                              : 'text-slate-500'
                        }`}
                      >
                        {formatCentsDelta(row.petrolSpreadVsNational)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {formatEurPerLiter(row.dieselSelf)}
                      </td>
                      <td
                        className={`py-2 px-3 text-right font-mono tabular-nums ${
                          (row.dieselSpreadVsNational ?? 0) > 0.0005
                            ? 'text-red-700'
                            : (row.dieselSpreadVsNational ?? 0) < -0.0005
                              ? 'text-emerald-700'
                              : 'text-slate-500'
                        }`}
                      >
                        {formatCentsDelta(row.dieselSpreadVsNational)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600">
                        {formatEurPerLiter(row.petrolServito)}
                      </td>
                      <td className="py-2 pl-3 text-right font-mono tabular-nums text-slate-600">
                        {formatEurPerLiter(row.dieselServito)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="mt-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-3">
              <label htmlFor="mase-year-select" className="text-xs font-medium text-slate-600 whitespace-nowrap">
                Filtra per anno:
              </label>
              <select
                id="mase-year-select"
                value={selectedYear}
                onChange={(e) => {
                  setSelectedYear(e.target.value);
                  setPage(0);
                }}
                className="px-3 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-slate-900 cursor-pointer"
              >
                <option value="all">Tutti gli anni ({weeklySeries.length} sett.)</option>
                {availableYears.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2 text-xs text-slate-600">
              <span className="font-mono tabular-nums">
                {filteredHistory.length.toLocaleString('it-IT')} rilevazioni · Pag. {safePage + 1} / {totalPages}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={safePage === 0}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  className="px-2.5 py-1 text-xs font-medium bg-white border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  Più recenti
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages - 1}
                  onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                  className="px-2.5 py-1 text-xs font-medium bg-white border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  Più vecchi
                </button>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto max-h-[460px]">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 bg-white">
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-2.5 pr-4 whitespace-nowrap">Data Rilevazione</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Benzina (€/L)</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Var. Sett.</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Netto Benzina</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Gasolio (€/L)</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Var. Sett.</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Netto Gasolio</th>
                  <th className="py-2.5 pl-3 text-right whitespace-nowrap">GPL (€/L)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {loadingWeekly && pagedHistory.length === 0 ? (
                  Array.from({ length: 8 }).map((_, idx) => (
                    <tr key={idx} className="h-10">
                      <td colSpan={8} className="py-2">
                        <div className="h-5 bg-slate-100 rounded animate-pulse w-full" />
                      </td>
                    </tr>
                  ))
                ) : (
                  pagedHistory.map((row) => (
                    <tr key={row.date} className="h-10 hover:bg-slate-50/80 transition-colors">
                      <td className="py-2 pr-4 font-medium text-slate-900 whitespace-nowrap font-mono tabular-nums">
                        {formatItDate(row.date)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {formatEurPerLiter(row.petrol)}
                      </td>
                      <td
                        className={`py-2 px-3 text-right font-mono tabular-nums ${
                          (row.petrolVar ?? 0) > 0.0001
                            ? 'text-red-700'
                            : (row.petrolVar ?? 0) < -0.0001
                              ? 'text-emerald-700'
                              : 'text-slate-500'
                        }`}
                      >
                        {formatCentsDelta(row.petrolVar)} ({formatSignedPct(row.petrolVarPct)})
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600">
                        {formatEurPerLiter(row.petrolNet)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {formatEurPerLiter(row.diesel)}
                      </td>
                      <td
                        className={`py-2 px-3 text-right font-mono tabular-nums ${
                          (row.dieselVar ?? 0) > 0.0001
                            ? 'text-red-700'
                            : (row.dieselVar ?? 0) < -0.0001
                              ? 'text-emerald-700'
                              : 'text-slate-500'
                        }`}
                      >
                        {formatCentsDelta(row.dieselVar)} ({formatSignedPct(row.dieselVarPct)})
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600">
                        {formatEurPerLiter(row.dieselNet)}
                      </td>
                      <td className="py-2 pl-3 text-right font-mono tabular-nums text-slate-600">
                        {formatEurPerLiter(row.gpl)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
