import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, Calculator, RefreshCw } from 'lucide-react';
import abstractCanvasImg from './assets/images/abstract_energy_canvas_1795901260617.jpg';
import heroFuelImg from './assets/images/hero_fuel_station_1795901258695.jpg';
import { CrudeOilSection } from './components/CrudeOilSection.tsx';
import { EditorialImage } from './components/EditorialImage.tsx';
import { EnergyPage } from './components/EnergyPage.tsx';
import {
  EnergySimulatorPage,
  type CalculatedOfferResult,
} from './components/EnergySimulatorPage.tsx';
import {
  FuelCarSimulatorPage,
  type ComputedCarCostSummary,
} from './components/FuelCarSimulatorPage.tsx';
import { Header, type ActivePage } from './components/Header.tsx';
import { KpiStrip } from './components/KpiStrip.tsx';
import { OfflineIndicator } from './components/OfflineIndicator.tsx';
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
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    if (params.has('sim')) return 'simulator';
    if (window.location.hash === '#carburanti') return 'fuel';
    if (window.location.hash === '#luce-gas') return 'energy';
    if (window.location.hash === '#simulatore-auto') return 'car-simulator';
    if (window.location.hash === '#simulatore') return 'simulator';
  }
  return 'simulator';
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
  const simulatorExportRef = useRef<{
    results: CalculatedOfferResult[];
    annualKwh: number;
    annualSmc: number;
  }>({ results: [], annualKwh: 2700, annualSmc: 1200 });
  const carSimulatorExportRef = useRef<ComputedCarCostSummary | null>(null);

  const [oilRange, setOilRange] = useState<string>('3mo');
  const [loadingWeekly, setLoadingWeekly] = useState<boolean>(true);
  const [loadingMimit, setLoadingMimit] = useState<boolean>(true);
  const [loadingOil, setLoadingOil] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchWithStaticFallback = useCallback(
    async <T,>(apiUrl: string, staticUrl: string, errorLabel: string): Promise<T> => {
      if (!staticModeRef.current) {
        try {
          const res = await fetch(apiUrl, { cache: 'no-store' });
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

      const staticRes = await fetch(staticUrl, { cache: 'no-cache' });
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

        // If running on static GitHub Pages without a backend (even if GitHub Action hasn't run for months),
        // perform a non-blocking live browser check against official CORS-enabled Eurostat APIs on app open
        if (staticModeRef.current) {
          void (async () => {
            try {
              const [elInclRes, elExclRes, gasInclRes, gasExclRes] = await Promise.all([
                fetch(
                  'https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/nrg_pc_204?geo=IT&currency=EUR&tax=I_TAX&unit=KWH&nrg_cons=KWH2500-4999'
                ),
                fetch(
                  'https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/nrg_pc_204?geo=IT&currency=EUR&tax=X_TAX&unit=KWH&nrg_cons=KWH2500-4999'
                ),
                fetch(
                  'https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/nrg_pc_202?geo=IT&currency=EUR&tax=I_TAX&unit=KWH&nrg_cons=GJ20-199'
                ),
                fetch(
                  'https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/nrg_pc_202?geo=IT&currency=EUR&tax=X_TAX&unit=KWH&nrg_cons=GJ20-199'
                ),
              ]);
              if (!elInclRes.ok || !gasInclRes.ok) return;

              type RawEurostat = {
                dimension?: { time?: { category?: { index?: Record<string, number> } } };
                value?: Record<string, number>;
              };
              const parseEurostat = async (res: Response) => {
                const map = new Map<string, number>();
                if (!res.ok) return map;
                const d = (await res.json()) as RawEurostat;
                const idxMap = d.dimension?.time?.category?.index ?? {};
                const vals = d.value ?? {};
                for (const [period, idx] of Object.entries(idxMap)) {
                  const v = vals[String(idx)];
                  if (typeof v === 'number' && Number.isFinite(v)) {
                    map.set(period, Number(v.toFixed(4)));
                  }
                }
                return map;
              };

              const [elIncl, elExcl, gasIncl, gasExcl] = await Promise.all([
                parseEurostat(elInclRes),
                parseEurostat(elExclRes),
                parseEurostat(gasInclRes),
                parseEurostat(gasExclRes),
              ]);

              const periods = Array.from(new Set([...elIncl.keys(), ...gasIncl.keys()])).sort();
              if (periods.length === 0) return;

              const series = periods.map((period) => {
                const ei = elIncl.get(period) ?? null;
                const ee = elExcl.get(period) ?? null;
                const gi = gasIncl.get(period) ?? null;
                const ge = gasExcl.get(period) ?? null;
                return {
                  period,
                  elecInclTax: ei,
                  elecExclTax: ee,
                  elecTaxes: ei !== null && ee !== null ? Number((ei - ee).toFixed(4)) : null,
                  gasInclTaxKwh: gi,
                  gasExclTaxKwh: ge,
                  gasTaxesKwh: gi !== null && ge !== null ? Number((gi - ge).toFixed(4)) : null,
                  gasInclTaxSmc: gi !== null ? Number((gi * 10.7).toFixed(3)) : null,
                };
              });

              setEnergyData((prev) =>
                prev
                  ? {
                      ...prev,
                      retailEurostat: {
                        ...prev.retailEurostat,
                        latest: series.at(-1) ?? prev.retailEurostat.latest,
                        series,
                      },
                    }
                  : prev
              );
            } catch {
              // Silent fallback to static JSON snapshot
            }
          })();
        }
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

  // Lazy-fetch energy data on page switch (or immediately if initial hash is #luce-gas / #simulatore)
  useEffect(() => {
    if ((activePage === 'energy' || activePage === 'simulator') && !energyData && !loadingEnergy) {
      void fetchEnergy();
    }
  }, [activePage, energyData, loadingEnergy, fetchEnergy]);

  // Gentle 30-minute auto-refresh + automatic refresh when reopening the installed PWA from background
  useEffect(() => {
    let lastResumeRefreshAt = Date.now();
    const refreshAllFeeds = () => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      lastResumeRefreshAt = Date.now();
      void fetchWeekly();
      void fetchMimit();
      void fetchOil(oilRange);
      if (energyData) {
        void fetchEnergy();
      }
    };

    const timer = window.setInterval(refreshAllFeeds, 30 * 60 * 1000);

    const handleResume = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastResumeRefreshAt > 5 * 60 * 1000) {
        refreshAllFeeds();
      }
    };

    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        refreshAllFeeds();
      }
    };

    document.addEventListener('visibilitychange', handleResume);
    window.addEventListener('pageshow', handlePageShow);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', handleResume);
      window.removeEventListener('pageshow', handlePageShow);
    };
  }, [oilRange, energyData, fetchWeekly, fetchMimit, fetchOil, fetchEnergy]);

  const handleSelectPage = (page: ActivePage) => {
    setActivePage(page);
    if (typeof window !== 'undefined') {
      const hash =
        page === 'energy'
          ? '#luce-gas'
          : page === 'car-simulator'
            ? '#simulatore-auto'
            : page === 'simulator'
              ? '#simulatore'
              : '#carburanti';
      window.history.replaceState(null, '', hash);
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

  const handleSimulatorComputedChange = useCallback(
    (results: CalculatedOfferResult[], annualKwh: number, annualSmc: number) => {
      simulatorExportRef.current = { results, annualKwh, annualSmc };
    },
    []
  );

  const handleCarSimulatorComputedChange = useCallback((summary: ComputedCarCostSummary) => {
    carSimulatorExportRef.current = summary;
  }, []);

  const handleExportCsv = () => {
    if (activePage === 'car-simulator' && carSimulatorExportRef.current) {
      const s = carSimulatorExportRef.current;
      const header = [
        'Voce_Costo',
        'Parametro_Dettaglio',
        'Spesa_Ogni_100_km_EUR',
        'Spesa_Mensile_EUR',
        'Spesa_Annua_EUR',
      ].join(';');
      const lines = [
        [
          'Solo Carburante',
          `${s.fuelLabel} (${s.fuelPriceEurL.toFixed(3)} EUR/L - ${s.kmPerLiter.toFixed(1)} km/L - ${s.annualKm} km/anno)`,
          s.fuelPer100Km.toFixed(2),
          s.fuelMonthly.toFixed(2),
          s.fuelAnnual.toFixed(2),
        ].join(';'),
        ...s.maintenanceBreakdown.map((item) =>
          [
            `Manutenzione: ${item.label}`,
            `${item.costEur} EUR ogni ${item.intervalKm} km`,
            item.per100Km.toFixed(2),
            item.monthly.toFixed(2),
            item.annual.toFixed(2),
          ].join(';')
        ),
        [
          'Totale Manutenzione e Usura (Gomme/Tagliandi/Freni)',
          'Subtotale manutenzione chilometrica',
          s.maintenancePer100Km.toFixed(2),
          s.maintenanceMonthly.toFixed(2),
          s.maintenanceAnnual.toFixed(2),
        ].join(';'),
        [
          'Costi Fissi Annui (Bollo + RC Auto + Revisione)',
          'Opzionali',
          s.fixedPer100Km.toFixed(2),
          s.fixedMonthly.toFixed(2),
          s.fixedAnnual.toFixed(2),
        ].join(';'),
        [
          'TOTALE COMPLESSIVO AUTO',
          `${s.totalPerKm.toFixed(3)} EUR/km`,
          s.totalPer100Km.toFixed(2),
          s.totalMonthly.toFixed(2),
          s.totalAnnual.toFixed(2),
        ].join(';'),
      ];
      downloadCsvText('simulazione_costi_auto_100km_manutenzione.csv', [header, ...lines].join('\n'));
      return;
    }
    if (activePage === 'simulator' && simulatorExportRef.current.results.length > 0) {
      const { results, annualKwh, annualSmc } = simulatorExportRef.current;
      const header = [
        'Fornitore',
        'Offerta',
        'Tipo_Tariffa',
        'Consumo_Annuo_kWh',
        'Consumo_Annuo_Smc',
        'Prezzo_Effettivo_Luce_EUR_kWh',
        'Totale_Annuo_Luce_IVA_Incl_EUR',
        'Prezzo_Effettivo_Gas_EUR_Smc',
        'Totale_Annuo_Gas_IVA_Incl_EUR',
        'Totale_Annuo_Luce_Gas_EUR',
        'Spesa_Media_Mensile_EUR',
      ].join(';');
      const lines = results.map((r) =>
        [
          r.offer.providerName,
          r.offer.offerName,
          r.offer.pricingType === 'indexed' ? 'Indicizzato_PUN_ARERA' : 'Prezzo_Fisso',
          annualKwh,
          annualSmc,
          r.effectiveElecUnitKwh.toFixed(4),
          r.elecTotalYear.toFixed(2),
          r.effectiveGasUnitSmc.toFixed(4),
          r.gasTotalYear.toFixed(2),
          r.combinedTotalYear.toFixed(2),
          r.combinedTotalMonth.toFixed(2),
        ].join(';')
      );
      downloadCsvText(
        'simulazione_bolletta_annua_luce_gas.csv',
        [header, ...lines].join('\n')
      );
      return;
    }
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
    <div className="relative min-h-screen flex flex-col bg-[#F5F6F8] text-slate-900">
      {/* Subtle architectural limestone surface backdrop */}
      <div
        className="pointer-events-none fixed inset-x-0 top-16 h-[420px] overflow-hidden opacity-[0.18] z-0"
        aria-hidden="true"
      >
        <img
          src={abstractCanvasImg}
          alt=""
          className="w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-[#F5F6F8]/65 to-[#F5F6F8]" />
      </div>

      <Header
        activePage={activePage}
        onSelectPage={handleSelectPage}
        onExportCsv={handleExportCsv}
      />

      {/* Mobile-only compact page switcher */}
      <div className="relative z-10 md:hidden bg-white border-b border-slate-200 px-4 py-2">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => handleSelectPage('simulator')}
            className={`py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              activePage === 'simulator'
                ? 'bg-violet-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Simulatore Bolletta
          </button>
          <button
            type="button"
            onClick={() => handleSelectPage('energy')}
            className={`py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              activePage === 'energy'
                ? 'bg-amber-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Luce &amp; Gas
          </button>
          <button
            type="button"
            onClick={() => handleSelectPage('fuel')}
            className={`py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              activePage === 'fuel'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Carburanti
          </button>
          <button
            type="button"
            onClick={() => handleSelectPage('car-simulator')}
            className={`py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              activePage === 'car-simulator'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Simulatore Auto
          </button>
        </div>
      </div>

      <main className="relative z-10 flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {activePage === 'fuel' ? (
          <>
            {/* Editorial 2-Column Hero Split */}
            <section
              id="panoramica"
              className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch"
            >
              <div className="lg:col-span-7 bg-gradient-to-br from-emerald-50/45 via-white to-sky-50/35 border border-slate-200 border-l-4 border-l-emerald-500 rounded-xl p-6 sm:p-8 flex flex-col justify-between gap-6 shadow-2xs">
                <div>
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-emerald-800">
                    <span>Open Data ufficiali: MASE / SISEN</span>
                    <span aria-hidden="true">·</span>
                    <span>MIMIT Osservaprezzi ({mimitData ? formatItDate(mimitData.extractedDate) : 'caricamento...'})</span>
                    <span aria-hidden="true">·</span>
                    <span>U.S. EIA (FRED) &amp; BCE</span>
                    {oilData && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums text-slate-500">
                          Ultimo check {formatItTime(oilData.fetchedAt)}
                        </span>
                      </>
                    )}
                  </div>

                  <h1 className="mt-3 text-2xl sm:text-4xl font-bold tracking-tight text-slate-900 text-balance leading-[1.12]">
                    Prezzi Carburanti Italia e Petrolio Greggio
                  </h1>

                  <p className="mt-3 text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl">
                    Analizza le medie settimanali di benzina e gasolio dal 2005, il confronto tra Self e Servito nelle regioni italiane e l&apos;impatto del petrolio Brent e WTI sul costo del pieno.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      handleSelectPage('car-simulator');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-gradient-to-r from-blue-600 to-indigo-600 rounded-lg hover:from-blue-700 hover:to-indigo-700 shadow-xs shadow-blue-600/20 transition-all whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Calculator className="w-3.5 h-3.5" aria-hidden="true" />
                    Simula costo 100 km, tagliandi e bollo
                  </button>
                  <button
                    type="button"
                    onClick={handleRefreshAll}
                    disabled={loadingWeekly || loadingMimit || loadingOil}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100/80 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 text-emerald-700 ${loadingWeekly || loadingMimit || loadingOil ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                    Aggiorna tutti i dati
                  </button>
                  <a
                    href="#variazioni-settimanali"
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                  >
                    Vai ai grafici
                  </a>
                </div>
              </div>

              <div className="lg:col-span-5 flex">
                <EditorialImage
                  src={heroFuelImg}
                  alt="Stazione di servizio moderna al tramonto sulle colline italiane"
                  kicker="Monitoraggio rete nazionale"
                  caption={
                    mimitData
                      ? `${mimitData.totalStations.toLocaleString('it-IT')} distributori rilevati ogni giorno dal MIMIT`
                      : 'Prezzi medi ufficiali su tutto il territorio italiano'
                  }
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
        ) : activePage === 'car-simulator' ? (
          <FuelCarSimulatorPage
            latestWeekly={weeklyData?.latest ?? null}
            mimit={mimitData}
            loading={loadingWeekly || loadingMimit}
            onRefresh={handleRefreshAll}
            onComputedSummaryChange={handleCarSimulatorComputedChange}
          />
        ) : activePage === 'energy' ? (
          <EnergyPage
            data={energyData}
            loading={loadingEnergy}
            errorMsg={energyError}
            onRefresh={() => void fetchEnergy(true)}
            onOpenSimulator={() => {
              handleSelectPage('simulator');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        ) : (
          <EnergySimulatorPage
            data={energyData}
            loading={loadingEnergy}
            onRefresh={() => void fetchEnergy(true)}
            onComputedResultsChange={handleSimulatorComputedChange}
          />
        )}
      </main>

      <footer className="relative z-10 border-t border-slate-200 bg-white mt-12">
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
      <OfflineIndicator />
    </div>
  );
}
