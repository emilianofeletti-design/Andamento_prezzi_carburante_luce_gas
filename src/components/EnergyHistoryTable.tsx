import { useMemo, useState } from 'react';
import type { EnergyMarketResponse } from '../types/market.ts';
import {
  formatEurPerKwh,
  formatEurPerMwh,
  formatEurPerSmc,
  formatItDate,
  formatMonthLabel,
  formatSignedCentsKwh,
  formatSignedPct,
  formatUsd,
} from '../utils/formatters.ts';

type EnergyTableTab = 'elec' | 'gas' | 'retail';

interface EnergyHistoryTableProps {
  data: EnergyMarketResponse | null;
  loading: boolean;
}

export function EnergyHistoryTable({ data, loading }: EnergyHistoryTableProps) {
  const [tab, setTab] = useState<EnergyTableTab>('elec');
  const [elecYear, setElecYear] = useState<string>('all');
  const [elecPage, setElecPage] = useState<number>(0);
  const [gasYear, setGasYear] = useState<string>('all');
  const [gasPage, setGasPage] = useState<number>(0);
  const PAGE_SIZE = 52;

  const elecYears = useMemo(() => {
    const s = new Set<string>();
    for (const r of data?.electricity.weeklySeries ?? []) {
      s.add(r.weekStart.slice(0, 4));
    }
    return Array.from(s).sort((a, b) => b.localeCompare(a));
  }, [data]);

  const filteredElec = useMemo(() => {
    const rev = (data?.electricity.weeklySeries ?? []).slice().reverse();
    if (elecYear === 'all') return rev;
    return rev.filter((r) => r.weekStart.startsWith(elecYear));
  }, [data, elecYear]);

  const elecTotalPages = Math.max(1, Math.ceil(filteredElec.length / PAGE_SIZE));
  const safeElecPage = Math.min(elecPage, elecTotalPages - 1);
  const pagedElec = useMemo(
    () => filteredElec.slice(safeElecPage * PAGE_SIZE, (safeElecPage + 1) * PAGE_SIZE),
    [filteredElec, safeElecPage]
  );

  const gasYears = useMemo(() => {
    const s = new Set<string>();
    for (const r of data?.gas.monthlySeries ?? []) {
      s.add(r.month.slice(0, 4));
    }
    return Array.from(s).sort((a, b) => b.localeCompare(a));
  }, [data]);

  const filteredGas = useMemo(() => {
    const rev = (data?.gas.monthlySeries ?? []).slice().reverse();
    if (gasYear === 'all') return rev;
    return rev.filter((r) => r.month.startsWith(gasYear));
  }, [data, gasYear]);

  const gasTotalPages = Math.max(1, Math.ceil(filteredGas.length / PAGE_SIZE));
  const safeGasPage = Math.min(gasPage, gasTotalPages - 1);
  const pagedGas = useMemo(
    () => filteredGas.slice(safeGasPage * PAGE_SIZE, (safeGasPage + 1) * PAGE_SIZE),
    [filteredGas, safeGasPage]
  );

  const retailRows = useMemo(() => {
    return (data?.retailEurostat.series ?? []).slice().reverse();
  }, [data]);

  return (
    <section
      id="energia-storico"
      aria-label="Serie storiche ufficiali luce e gas"
      className="bg-white border border-slate-200 rounded-xl p-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-100">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Serie Storiche Ufficiali Luce e Gas
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {tab === 'elec'
              ? 'Medie settimanali all’ingrosso Italia Nord (Energy-Charts / ENTSO-E, dal 2018)'
              : tab === 'gas'
                ? 'Valori mensili ARERA CMEM,m (Italia) e TTF Europa (U.S. EIA / FRED, dal 1990)'
                : 'Prezzi semestrali medi al consumo per famiglie italiane (Eurostat)'}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start sm:self-auto overflow-x-auto max-w-full">
          <button
            type="button"
            onClick={() => setTab('elec')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === 'elec' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Storico Luce (Sett.)
          </button>
          <button
            type="button"
            onClick={() => setTab('gas')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === 'gas' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Storico Gas (Mens.)
          </button>
          <button
            type="button"
            onClick={() => setTab('retail')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === 'retail' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Bollette Eurostat
          </button>
        </div>
      </div>

      {tab === 'elec' && (
        <div className="mt-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-3">
              <label htmlFor="elec-year-select" className="text-xs font-medium text-slate-600">
                Filtra per anno:
              </label>
              <select
                id="elec-year-select"
                value={elecYear}
                onChange={(e) => {
                  setElecYear(e.target.value);
                  setElecPage(0);
                }}
                className="px-3 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-slate-900 cursor-pointer"
              >
                <option value="all">Tutti gli anni ({data?.electricity.weeklySeries.length ?? 0} sett.)</option>
                {elecYears.map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2 text-xs text-slate-600">
              <span className="font-mono tabular-nums">
                Pag. {safeElecPage + 1} / {elecTotalPages}
              </span>
              <button
                type="button"
                disabled={safeElecPage === 0}
                onClick={() => setElecPage((p) => Math.max(0, p - 1))}
                className="px-2.5 py-1 text-xs font-medium bg-white border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                Più recenti
              </button>
              <button
                type="button"
                disabled={safeElecPage >= elecTotalPages - 1}
                onClick={() => setElecPage((p) => Math.min(elecTotalPages - 1, p + 1))}
                className="px-2.5 py-1 text-xs font-medium bg-white border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                Più vecchi
              </button>
            </div>
          </div>

          <div className="overflow-x-auto max-h-[460px]">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 bg-white">
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-2.5 pr-4 whitespace-nowrap">Inizio Settimana</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Media €/MWh</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Media €/kWh</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Var. Sett.</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Min Giorno</th>
                  <th className="py-2.5 pl-3 text-right whitespace-nowrap">Max Giorno</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {loading && pagedElec.length === 0 ? (
                  Array.from({ length: 8 }).map((_, i) => (
                    <tr key={i} className="h-10">
                      <td colSpan={6} className="py-2">
                        <div className="h-5 bg-slate-100 rounded animate-pulse w-full" />
                      </td>
                    </tr>
                  ))
                ) : (
                  pagedElec.map((row) => (
                    <tr key={row.weekStart} className="h-10 hover:bg-slate-50/80 transition-colors">
                      <td className="py-2 pr-4 font-medium text-slate-900 font-mono tabular-nums whitespace-nowrap">
                        {formatItDate(row.weekStart)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {formatEurPerMwh(row.eurPerMwh)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700">
                        {formatEurPerKwh(row.eurPerKwh, 4)}
                      </td>
                      <td
                        className={`py-2 px-3 text-right font-mono tabular-nums ${
                          (row.varCentsKwh ?? 0) > 0
                            ? 'text-red-700'
                            : (row.varCentsKwh ?? 0) < 0
                              ? 'text-emerald-700'
                              : 'text-slate-500'
                        }`}
                      >
                        {formatSignedCentsKwh(row.varCentsKwh)} ({formatSignedPct(row.varPct)})
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600">
                        {formatEurPerMwh(row.minDailyEurMwh)}
                      </td>
                      <td className="py-2 pl-3 text-right font-mono tabular-nums text-slate-600">
                        {formatEurPerMwh(row.maxDailyEurMwh)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'gas' && (
        <div className="mt-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-3">
              <label htmlFor="gas-year-select" className="text-xs font-medium text-slate-600">
                Filtra per anno:
              </label>
              <select
                id="gas-year-select"
                value={gasYear}
                onChange={(e) => {
                  setGasYear(e.target.value);
                  setGasPage(0);
                }}
                className="px-3 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-slate-900 cursor-pointer"
              >
                <option value="all">Tutti gli anni ({data?.gas.monthlySeries.length ?? 0} mesi)</option>
                {gasYears.map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2 text-xs text-slate-600">
              <span className="font-mono tabular-nums">
                Pag. {safeGasPage + 1} / {gasTotalPages}
              </span>
              <button
                type="button"
                disabled={safeGasPage === 0}
                onClick={() => setGasPage((p) => Math.max(0, p - 1))}
                className="px-2.5 py-1 text-xs font-medium bg-white border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                Più recenti
              </button>
              <button
                type="button"
                disabled={safeGasPage >= gasTotalPages - 1}
                onClick={() => setGasPage((p) => Math.min(gasTotalPages - 1, p + 1))}
                className="px-2.5 py-1 text-xs font-medium bg-white border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                Più vecchi
              </button>
            </div>
          </div>

          <div className="overflow-x-auto max-h-[460px]">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 bg-white">
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-2.5 pr-4 whitespace-nowrap">Mese</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">ARERA €/Smc</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">ARERA €/MWh</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Var. ARERA</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">TTF €/MWh</th>
                  <th className="py-2.5 pl-3 text-right whitespace-nowrap">TTF $/MMBtu</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {pagedGas.map((row) => (
                  <tr key={row.month} className="h-10 hover:bg-slate-50/80 transition-colors">
                    <td className="py-2 pr-4 font-medium text-slate-900 whitespace-nowrap">
                      {formatMonthLabel(row.month)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {formatEurPerSmc(row.areraEurPerSmc, 4)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700">
                      {formatEurPerMwh(row.areraEurPerMwh)}
                    </td>
                    <td
                      className={`py-2 px-3 text-right font-mono tabular-nums ${
                        (row.areraVarPct ?? 0) > 0
                          ? 'text-red-700'
                          : (row.areraVarPct ?? 0) < 0
                            ? 'text-emerald-700'
                            : 'text-slate-500'
                      }`}
                    >
                      {row.areraVarPct != null ? formatSignedPct(row.areraVarPct) : '—'}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700">
                      {formatEurPerMwh(row.ttfEurPerMwh)}
                    </td>
                    <td className="py-2 pl-3 text-right font-mono tabular-nums text-slate-600">
                      {formatUsd(row.ttfUsdPerMmbtu)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'retail' && (
        <div className="mt-4 overflow-x-auto max-h-[460px]">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 bg-white">
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-2.5 pr-4 whitespace-nowrap">Semestre</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Luce Finale (€/kWh)</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Luce Netto</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Imposte Luce</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Gas Finale (€/kWh)</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Gas Finale (~€/Smc)</th>
                <th className="py-2.5 pl-3 text-right whitespace-nowrap">Gas Netto (€/kWh)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {retailRows.map((row) => (
                <tr key={row.period} className="h-10 hover:bg-slate-50/80 transition-colors">
                  <td className="py-2 pr-4 font-medium text-slate-900 font-mono tabular-nums whitespace-nowrap">
                    {row.period}
                  </td>
                  <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                    {formatEurPerKwh(row.elecInclTax, 4)}
                  </td>
                  <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600">
                    {formatEurPerKwh(row.elecExclTax, 4)}
                  </td>
                  <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600">
                    {formatEurPerKwh(row.elecTaxes, 4)}
                  </td>
                  <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                    {formatEurPerKwh(row.gasInclTaxKwh, 4)}
                  </td>
                  <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700">
                    {formatEurPerSmc(row.gasInclTaxSmc, 3)}
                  </td>
                  <td className="py-2 pl-3 text-right font-mono tabular-nums text-slate-600">
                    {formatEurPerKwh(row.gasExclTaxKwh, 4)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
