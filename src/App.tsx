import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { CrudeOilSection } from './components/CrudeOilSection.tsx';
import { EnergyPage } from './components/EnergyPage.tsx';
import { Header, type ActivePage } from './components/Header.tsx';
import { KpiStrip } from './components/KpiStrip.tsx';
import { RegionalAndHistorySection } from './components/RegionalAndHistorySection.tsx';
import { WeeklyFuelChart } from './components/WeeklyFuelChart.tsx';
import type {
  EnergyMarketResponse,
  MimitDailyResponse,
  OilMarketResponse,
  WeeklyFuelResponse,
} from './types/market.ts';
import { formatItDate, formatItTime } from './utils/formatters.ts';

function getInitialPage(): ActivePage {
  if (typeof window !== 'undefined' && window.location.hash === '#luce-gas') {
    return 'energy';
  }
  return 'fuel';
}

function downloadCsvText(filename: string, csvText: string) {
  const blob = new Blob(['\uFEFF' + csvText], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function App() {
  const [activePage, setActivePage] = useState<ActivePage>(getInitialPage);
  const staticModeRef = useRef<boolean>(false);

  const [weeklyData, setWeeklyData] = useState<WeeklyFuelResponse | null>(null);
  const [mimitData, setMimitData] = useState<MimitDailyResponse | null>(null);
  const [oilData, setOilData] = useState<OilMarketResponse | null>(null);
  const [oilMaxData, setOilMaxData] = useState<OilMarketResponse | null>(null);

  const [energyData, setEnergyData] = useState<EnergyMarketResponse | null>(null);
  const [loadingEnergy, setLoadingEnergy] = useState<boolean>(false);
  const [energyError, setEnergyError] = useState<string | null>(null);

  const [oilRange, setOilRange] = useState<string>('3mo');
  const [loadingWeekly, setLoadingWeekly] = useState<boolean>(true);
  const [loadingMimit, setLoadingMimit] = useState<boolean>(true);
  const [loadingOil, setLoadingOil] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchWithStaticFallback = useCallback(
    async <T,>(apiUrl: string, staticUrl: string, errorLabel: string): Promise<T> => {
      if (!staticModeRef.current) {
        try {
          const res = await fetch(apiUrl);
          const contentType = res.headers.get('content-type') ?? '';
          if (res.ok && contentType.includes('application/json')) {
            return (await res.json()) as T;
          }
          // Static hosts (e.g. GitHub Pages) return 404 or HTML for /api/*
          if (res.status === 404 || res.status === 405 || contentType.includes('text/html')) {
            staticModeRef.current = true;
          }
        } catch {
          staticModeRef.current = true;
        }
      }

      const staticRes = await fetch(staticUrl);
      if (!staticRes.ok) {
        throw new Error(errorLabel);
      }
      return (await staticRes.json()) as T;
    },
    []
  );

  const fetchWeekly = useCallback(
    async (force = false) => {
      setLoadingWeekly(true);
      try {
        const json = await fetchWithStaticFallback<WeeklyFuelResponse>(
          `/api/fuel/weekly?weeks=all${force ? '&refresh=1' : ''}`,
          './data/fuel-weekly.json',
          'Impossibile caricare i dati settimanali MASE.'
        );
        setWeeklyData(json);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Errore nel caricamento dati MASE.');
      } finally {
        setLoadingWeekly(false);
      }
    },
    [fetchWithStaticFallback]
  );

  const fetchMimit = useCallback(
    async (force = false) => {
      setLoadingMimit(true);
      try {
        const json = await fetchWithStaticFallback<MimitDailyResponse>(
          `/api/fuel/daily-mimit${force ? '?refresh=1' : ''}`,
          './data/fuel-daily-mimit.json',
          'Impossibile caricare le medie giornaliere MIMIT.'
        );
        setMimitData(json);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Errore nel caricamento dati MIMIT.');
      } finally {
        setLoadingMimit(false);
      }
    },
    [fetchWithStaticFallback]
  );

  const fetchOil = useCallback(
    async (range: string, force = false) => {
      setLoadingOil(true);
      try {
        const json = await fetchWithStaticFallback<OilMarketResponse>(
          `/api/oil/realtime?range=${encodeURIComponent(range)}${force ? '&refresh=1' : ''}`,
          `./data/oil-${encodeURIComponent(range)}.json`,
          'Impossibile caricare i dati ufficiali del petrolio greggio.'
        );
        setOilData(json);
        if (range === 'max') {
          setOilMaxData(json);
        }
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Errore nel caricamento dati petrolio.');
      } finally {
        setLoadingOil(false);
      }
    },
    [fetchWithStaticFallback]
  );

  const fetchOilMax = useCallback(async () => {
    try {
      const json = await fetchWithStaticFallback<OilMarketResponse>(
        '/api/oil/realtime?range=max',
        './data/oil-max.json',
        'Impossibile caricare storico Brent.'
      );
      setOilMaxData(json);
    } catch {
      // Non-blocking secondary overlay fetch
    }
  }, [fetchWithStaticFallback]);

  const fetchEnergy = useCallback(
    async (force = false) => {
      setLoadingEnergy(true);
      setEnergyError(null);
      try {
        const json = await fetchWithStaticFallback<EnergyMarketResponse>(
          `/api/energy/market${force ? '?refresh=1' : ''}`,
          './data/energy-market.json',
          'Impossibile caricare i dati ufficiali di luce e gas.'
        );
        setEnergyData(json);
      } catch (err) {
        setEnergyError(err instanceof Error ? err.message : 'Errore nel caricamento dati luce e gas.');
      } finally {
        setLoadingEnergy(false);
      }
    },
    [fetchWithStaticFallback]
  );

  useEffect(() => {
    void fetchWeekly();
    void fetchMimit();
    void fetchOil(oilRange);
    void fetchOilMax();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Lazy-fetch energy data on page switch (or immediately if initial hash is #luce-gas)
  useEffect(() => {
    if (activePage === 'energy' && !energyData && !loadingEnergy) {
      void fetchEnergy();
    }
  }, [activePage, energyData, loadingEnergy, fetchEnergy]);

  // Gentle 30-minute auto-refresh across all official open-data feeds
  useEffect(() => {
    const timer = window.setInterval(() => {
      void fetchWeekly();
      void fetchMimit();
      void fetchOil(oilRange);
      if (energyData) {
        void fetchEnergy();
      }
    }, 30 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [oilRange, energyData, fetchWeekly, fetchMimit, fetchOil, fetchEnergy]);

  const handleSelectPage = (page: ActivePage) => {
    setActivePage(page);
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', page === 'energy' ? '#luce-gas' : '#carburanti');
    }
  };

  const handleOilRangeChange = (nextRange: string) => {
    setOilRange(nextRange);
    void fetchOil(nextRange);
  };

  const handleRefreshAll = () => {
    setErrorMsg(null);
    void fetchWeekly(true);
    void fetchMimit(true);
    void fetchOil(oilRange, true);
  };

  const handleExportCsv = () => {
    if (activePage === 'energy' && energyData) {
      const header = [
        'Settimana_Luce',
        'Luce_EUR_MWh',
        'Luce_EUR_kWh',
        'Var_Luce_EUR_MWh',
        'Var_Luce_Pct',
      ].join(';');
      const elecLines = energyData.electricity.weeklySeries
        .slice()
        .reverse()
        .map((row) =>
          [
            row.weekStart,
            row.eurPerMwh.toFixed(2),
            row.eurPerKwh.toFixed(4),
            row.varEurMwh != null ? row.varEurMwh.toFixed(2) : '',
            row.varPct != null ? row.varPct.toFixed(2) : '',
          ].join(';')
        );
      const gasHeader = [
        '',
        'Mese_Gas',
        'ARERA_CMEMm_EUR_Smc',
        'ARERA_CMEMm_EUR_MWh',
        'Var_ARERA_EUR_Smc',
        'TTF_EUR_MWh',
        'TTF_USD_MMBtu',
      ].join(';');
      const gasLines = energyData.gas.monthlySeries
        .slice()
        .reverse()
        .map((row) =>
          [
            row.month,
            row.areraEurPerSmc != null ? row.areraEurPerSmc.toFixed(4) : '',
            row.areraEurPerMwh != null ? row.areraEurPerMwh.toFixed(2) : '',
            row.areraVarSmc != null ? row.areraVarSmc.toFixed(4) : '',
            row.ttfEurPerMwh != null ? row.ttfEurPerMwh.toFixed(2) : '',
            row.ttfUsdPerMmbtu != null ? row.ttfUsdPerMmbtu.toFixed(2) : '',
          ].join(';')
        );
      downloadCsvText('prezzi_luce_e_gas_italia.csv', [header, ...elecLines, gasHeader, ...gasLines].join('\n'));
      return;
    }

    if (activePage === 'fuel' && weeklyData?.series.length) {
      const header = [
        'Data_Rilevazione',
        'Benzina_EUR_L',
        'Var_Settimanale_Benzina_EUR_L',
        'Var_Settimanale_Benzina_Pct',
        'Benzina_Netto_Tasse_EUR_L',
        'Gasolio_EUR_L',
        'Var_Settimanale_Gasolio_EUR_L',
        'Var_Settimanale_Gasolio_Pct',
        'Gasolio_Netto_Tasse_EUR_L',
        'GPL_EUR_L',
      ].join(';');
      const lines = weeklyData.series
        .slice()
        .reverse()
        .map((row) =>
          [
            row.date,
            row.petrol.toFixed(4),
            row.petrolVar != null ? row.petrolVar.toFixed(4) : '',
            row.petrolVarPct != null ? row.petrolVarPct.toFixed(2) : '',
            row.petrolNet != null ? row.petrolNet.toFixed(4) : '',
            row.diesel.toFixed(4),
            row.dieselVar != null ? row.dieselVar.toFixed(4) : '',
            row.dieselVarPct != null ? row.dieselVarPct.toFixed(2) : '',
            row.dieselNet != null ? row.dieselNet.toFixed(4) : '',
            row.gpl != null ? row.gpl.toFixed(4) : '',
          ].join(';')
        );
      downloadCsvText('prezzi_settimanali_carburanti_mase.csv', [header, ...lines].join('\n'));
      return;
    }

    const link = document.createElement('a');
    if (activePage === 'energy') {
      link.href = '/api/energy/export/csv';
      link.download = 'prezzi_luce_e_gas_italia.csv';
    } else {
      link.href = '/api/export/csv';
      link.download = 'prezzi_settimanali_carburanti_mase.csv';
    }
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F7F9] text-slate-900">
      <Header
        activePage={activePage}
        onSelectPage={handleSelectPage}
        onExportCsv={handleExportCsv}
      />

      {/* Mobile-only compact page switcher */}
      <div className="md:hidden bg-white border-b border-slate-200 px-4 py-2">
        <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => handleSelectPage('fuel')}
            className={`py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              activePage === 'fuel' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Carburanti &amp; Greggio
          </button>
          <button
            type="button"
            onClick={() => handleSelectPage('energy')}
            className={`py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              activePage === 'energy' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Luce &amp; Gas
          </button>
        </div>
      </div>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {activePage === 'fuel' ? (
          <>
            {/* Page Title & Metadata Strip */}
            <section id="panoramica" className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 text-balance">
                  Prezzi Carburanti Italia e Petrolio Greggio
                </h1>
                <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
                  <span>Open Data ufficiali: MASE / SISEN</span>
                  <span aria-hidden="true">·</span>
                  <span>MIMIT Osservaprezzi ({mimitData ? formatItDate(mimitData.extractedDate) : 'caricamento...'})</span>
                  <span aria-hidden="true">·</span>
                  <span>U.S. EIA (FRED) &amp; BCE</span>
                  {oilData && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        Ultimo check {formatItTime(oilData.fetchedAt)}
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div className="flex items-center shrink-0">
                <button
                  type="button"
                  onClick={handleRefreshAll}
                  disabled={loadingWeekly || loadingMimit || loadingOil}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${loadingWeekly || loadingMimit || loadingOil ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  Aggiorna tutti i dati
                </button>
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
                  onClick={handleRefreshAll}
                  className="px-3 py-1.5 font-semibold bg-white border border-red-200 rounded-md hover:bg-red-100/50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Riprova
                </button>
              </div>
            )}

            {/* 4-Column KPI Strip */}
            <KpiStrip
              latestWeekly={weeklyData?.latest ?? null}
              mimit={mimitData}
              oil={oilData}
              loadingFuel={loadingWeekly}
              loadingOil={loadingOil}
            />

            {/* Weekly Fuel Chart + Breakdown */}
            <WeeklyFuelChart
              series={weeklyData?.series ?? []}
              latest={weeklyData?.latest ?? null}
              mimit={mimitData}
              oilMax={oilMaxData}
              loading={loadingWeekly}
            />

            {/* Official Crude Oil Market Section */}
            <CrudeOilSection
              oil={oilData}
              oilRange={oilRange}
              onRangeChange={handleOilRangeChange}
              onRefreshOil={() => void fetchOil(oilRange, true)}
              loading={loadingOil}
              weeklySeries={weeklyData?.series ?? []}
            />

            {/* Regional Averages & Historical Table */}
            <RegionalAndHistorySection
              mimit={mimitData}
              weeklySeries={weeklyData?.series ?? []}
              loadingMimit={loadingMimit}
              loadingWeekly={loadingWeekly}
            />
          </>
        ) : (
          <EnergyPage
            data={energyData}
            loading={loadingEnergy}
            errorMsg={energyError}
            onRefresh={() => void fetchEnergy(true)}
          />
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 text-xs text-slate-500">
          <div className="space-y-1">
            <div>
              Fonti Open Data:{' '}
              <a
                href="https://sisen.mase.gov.it/dgsaie/prezzi-settimanali-carburanti"
                target="_blank"
                rel="noreferrer"
                className="underline hover:text-slate-900"
              >
                MASE / SISEN
              </a>{' '}
              e{' '}
              <a
                href="https://www.mimit.gov.it/it/open-data/elenco-dataset/carburanti-archivio-prezzi"
                target="_blank"
                rel="noreferrer"
                className="underline hover:text-slate-900"
              >
                MIMIT
              </a>{' '}
              (IODL 2.0) ·{' '}
              <a
                href="https://api.energy-charts.info/"
                target="_blank"
                rel="noreferrer"
                className="underline hover:text-slate-900"
              >
                Energy-Charts / ENTSO-E
              </a>{' '}
              e{' '}
              <a
                href="https://ec.europa.eu/eurostat"
                target="_blank"
                rel="noreferrer"
                className="underline hover:text-slate-900"
              >
                Eurostat
              </a>{' '}
              (CC BY 4.0) ·{' '}
              <a
                href="https://www.arera.it/area-operatori/prezzi-e-tariffe/valore-cmemm-vulnerabili"
                target="_blank"
                rel="noreferrer"
                className="underline hover:text-slate-900"
              >
                ARERA
              </a>{' '}
              ·{' '}
              <a
                href="https://fred.stlouisfed.org/series/DCOILBRENTEU"
                target="_blank"
                rel="noreferrer"
                className="underline hover:text-slate-900"
              >
                U.S. EIA / FRED
              </a>{' '}
              (Public Domain) ·{' '}
              <a
                href="https://data.ecb.europa.eu/"
                target="_blank"
                rel="noreferrer"
                className="underline hover:text-slate-900"
              >
                BCE
              </a>
              .
            </div>
            <div className="text-[11px] text-slate-400">
              Dati pubblicati esclusivamente a scopo informativo e statistico; non costituiscono consulenza finanziaria.
            </div>
          </div>
          <div className="text-[11px] text-slate-400 shrink-0">
            Codice sorgente con licenza MIT
          </div>
        </div>
      </footer>
    </div>
  );
}
