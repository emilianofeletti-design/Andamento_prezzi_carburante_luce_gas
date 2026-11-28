import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Calculator,
  Check,
  Copy,
  Flame,
  Plus,
  Receipt,
  RefreshCw,
  RotateCcw,
  Trash2,
  Zap,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import italianGasImg from '../assets/images/italian_gas_network_1795901260181.jpg';
import type { EnergyMarketResponse } from '../types/market.ts';
import {
  formatEur,
  formatEurPerKwh,
  formatEurPerSmc,
  formatItDate,
  formatItTime,
  formatMonthLabel,
} from '../utils/formatters.ts';
import { EditorialImage } from './EditorialImage.tsx';

export type PricingType = 'indexed' | 'fixed';

export interface SimulatedOfferInput {
  id: string;
  providerName: string;
  offerName: string;
  pricingType: PricingType;
  // Luce
  elecFixedPriceKwh: number;     // Usato se pricingType === 'fixed' (€/kWh)
  elecSpreadKwh: number;         // Usato se pricingType === 'indexed' (spread €/kWh su prezzo ingrosso)
  elecFixedFeeYear: number;      // Quota fissa vendita/commercializzazione (€/anno)
  elecTransportSystemYear: number; // Trasporto, gestione contatore e oneri di sistema (€/anno)
  // Gas
  gasFixedPriceSmc: number;      // Usato se pricingType === 'fixed' (€/Smc)
  gasSpreadSmc: number;          // Usato se pricingType === 'indexed' (spread €/Smc su ARERA CMEM,m)
  gasFixedFeeYear: number;       // Quota fissa vendita gas (€/anno)
  gasTransportSystemYear: number; // Trasporto, distribuzione e oneri di sistema gas (€/anno)
  // Sconto / bonus
  annualDiscountEur: number;     // Eventuale sconto/bonus annuo (€/anno)
}

export interface CalculatedOfferResult {
  offer: SimulatedOfferInput;
  // Luce breakdown
  effectiveElecUnitKwh: number;
  elecEnergyCost: number;
  elecFixedCost: number;
  elecTransportAndSystem: number;
  elecExciseTax: number;
  elecSubTotalBeforeVat: number;
  elecVat: number;
  elecTotalYear: number;
  elecTotalMonth: number;
  // Gas breakdown
  effectiveGasUnitSmc: number;
  gasEnergyCost: number;
  gasFixedCost: number;
  gasTransportAndSystem: number;
  gasExciseTax: number;
  gasSubTotalBeforeVat: number;
  gasVat: number;
  gasTotalYear: number;
  gasTotalMonth: number;
  // Combined
  combinedEnergyMatter: number;
  combinedFixedAndNetwork: number;
  combinedTaxesAndVat: number;
  combinedTotalYear: number;
  combinedTotalMonth: number;
}

interface EnergySimulatorPageProps {
  data: EnergyMarketResponse | null;
  loading: boolean;
  onRefresh: () => void;
  onComputedResultsChange?: (
    results: CalculatedOfferResult[],
    annualKwh: number,
    annualSmc: number
  ) => void;
}

const STORAGE_KEY_SIMULATOR = 'osservatorio_energy_simulator_v1';

interface HouseholdPreset {
  id: string;
  label: string;
  desc: string;
  kwh: number;
  smc: number;
  powerKw: number;
}

const HOUSEHOLD_PRESETS: HouseholdPreset[] = [
  {
    id: 'single',
    label: 'Single / Monolocale',
    desc: '1 persona · 1.500 kWh e 500 Smc',
    kwh: 1500,
    smc: 500,
    powerKw: 3,
  },
  {
    id: 'couple',
    label: 'Coppia / Bilocale',
    desc: '2 persone · 2.100 kWh e 850 Smc',
    kwh: 2100,
    smc: 850,
    powerKw: 3,
  },
  {
    id: 'family',
    label: 'Famiglia Tipo (ARERA)',
    desc: '3–4 persone · 2.700 kWh e 1.200 Smc',
    kwh: 2700,
    smc: 1200,
    powerKw: 3,
  },
  {
    id: 'large',
    label: 'Casa Grande / Pompa Calore',
    desc: '4+ persone · 4.200 kWh e 1.650 Smc',
    kwh: 4200,
    smc: 1650,
    powerKw: 4.5,
  },
];

// Calcolo accise ufficiali Luce Italia (Domestico):
// - Residenti <= 3 kW: primi 1.800 kWh/anno (150 kWh/mese) esenti; oltre 0,0227 €/kWh
// - Non residenti o > 3 kW: 0,0227 €/kWh su tutti i kWh
function calculateItalianElectricityExcise(
  annualKwh: number,
  powerKw: number,
  isResident: boolean
): number {
  const EXCISE_RATE_KWH = 0.0227;
  if (isResident && powerKw <= 3) {
    const taxableKwh = Math.max(0, annualKwh - 1800);
    return taxableKwh * EXCISE_RATE_KWH;
  }
  return annualKwh * EXCISE_RATE_KWH;
}

// Calcolo accise e addizionali regionali medie Gas Italia (usi civili Centro-Nord):
// Scaglioni annui: 0-120 Smc (~0,044 €/Smc), 120-480 Smc (~0,175 €/Smc), 480-1560 Smc (~0,170 €/Smc), >1560 Smc (~0,186 €/Smc)
function calculateItalianGasExcise(annualSmc: number): number {
  let remaining = Math.max(0, annualSmc);
  let tax = 0;

  const tier1 = Math.min(remaining, 120);
  tax += tier1 * 0.044;
  remaining -= tier1;

  const tier2 = Math.min(remaining, 360); // 120..480
  tax += tier2 * 0.175;
  remaining -= tier2;

  const tier3 = Math.min(remaining, 1080); // 480..1560
  tax += tier3 * 0.17;
  remaining -= tier3;

  if (remaining > 0) {
    tax += remaining * 0.186;
  }
  return tax;
}

// Calcolo IVA Gas Italia:
// - 10% agevolata sui primi 480 Smc/anno (quota materia + trasporto proporzionale + accise primi 480 Smc)
// - 22% ordinaria oltre 480 Smc/anno e sulle quote fisse
function calculateItalianGasVat(
  annualSmc: number,
  variableBeforeVat: number,
  fixedBeforeVat: number
): number {
  if (annualSmc <= 0) {
    return Math.max(0, fixedBeforeVat) * 0.22;
  }
  const shareReduced = Math.min(1, 480 / annualSmc);
  const shareStandard = 1 - shareReduced;
  const vatVariable =
    variableBeforeVat * shareReduced * 0.1 + variableBeforeVat * shareStandard * 0.22;
  const vatFixed = Math.max(0, fixedBeforeVat) * 0.22;
  return Math.max(0, vatVariable + vatFixed);
}

function getDefaultOffers(
  officialElecKwh: number,
  officialGasSmc: number,
  defaultElecTransportYear: number,
  defaultGasTransportYear: number
): SimulatedOfferInput[] {
  return [
    {
      id: 'offer-official-indexed',
      providerName: 'Riferimento Mercato Indicizzato',
      offerName: 'PUN / ARERA + Spread medio',
      pricingType: 'indexed',
      elecFixedPriceKwh: Number((officialElecKwh + 0.018).toFixed(4)),
      elecSpreadKwh: 0.018,
      elecFixedFeeYear: 108,
      elecTransportSystemYear: defaultElecTransportYear,
      gasFixedPriceSmc: Number((officialGasSmc + 0.08).toFixed(4)),
      gasSpreadSmc: 0.08,
      gasFixedFeeYear: 96,
      gasTransportSystemYear: defaultGasTransportYear,
      annualDiscountEur: 0,
    },
    {
      id: 'offer-fixed-market',
      providerName: 'Fornitore Mercato Libero',
      offerName: 'Offerta Prezzo Fisso 12 Mesi',
      pricingType: 'fixed',
      elecFixedPriceKwh: Number((officialElecKwh + 0.032).toFixed(4)),
      elecSpreadKwh: 0.025,
      elecFixedFeeYear: 120,
      elecTransportSystemYear: defaultElecTransportYear,
      gasFixedPriceSmc: Number((officialGasSmc + 0.11).toFixed(4)),
      gasSpreadSmc: 0.1,
      gasFixedFeeYear: 108,
      gasTransportSystemYear: defaultGasTransportYear,
      annualDiscountEur: 30,
    },
  ];
}

export function EnergySimulatorPage({
  data,
  loading,
  onRefresh,
  onComputedResultsChange,
}: EnergySimulatorPageProps) {
  // Official live benchmarks from Open Data APIs
  const officialElecKwh = data?.electricity.latestWeek?.eurPerKwh ?? 0.118;
  const officialGasSmc =
    data?.gas.latestArera?.areraEurPerSmc ?? data?.gas.latestTtf?.ttfEurPerSmc ?? 0.425;
  const retailEurostat = data?.retailEurostat.latest ?? null;

  // Default ARERA/Eurostat regulated transport + meter + system charges for a typical 2700 kWh / 1200 Smc home
  const defaultElecTransportYear = 178; // ~22 €/kW potenza + ~22 € fisso trasporto + ~0,041 €/kWh trasporto e oneri
  const defaultGasTransportYear = 215;  // ~68 € quota fissa distribuzione + ~0,122 €/Smc trasporto e oneri

  const [annualKwh, setAnnualKwh] = useState<number>(2700);
  const [annualSmc, setAnnualSmc] = useState<number>(1200);
  const [powerKw, setPowerKw] = useState<number>(3);
  const [isResident, setIsResident] = useState<boolean>(true);
  const [includeNetworkLosses, setIncludeNetworkLosses] = useState<boolean>(true);

  const [offers, setOffers] = useState<SimulatedOfferInput[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = window.localStorage.getItem(STORAGE_KEY_SIMULATOR);
        if (saved) {
          const parsed = JSON.parse(saved) as {
            annualKwh?: number;
            annualSmc?: number;
            powerKw?: number;
            isResident?: boolean;
            offers?: SimulatedOfferInput[];
          };
          if (parsed.offers && Array.isArray(parsed.offers) && parsed.offers.length > 0) {
            return parsed.offers;
          }
        }
      } catch {
        // Ignore malformed localStorage
      }
    }
    return getDefaultOffers(
      officialElecKwh,
      officialGasSmc,
      defaultElecTransportYear,
      defaultGasTransportYear
    );
  });

  // Load saved consumption state on mount
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY_SIMULATOR);
      if (saved) {
        const parsed = JSON.parse(saved) as {
          annualKwh?: number;
          annualSmc?: number;
          powerKw?: number;
          isResident?: boolean;
        };
        if (typeof parsed.annualKwh === 'number') setAnnualKwh(parsed.annualKwh);
        if (typeof parsed.annualSmc === 'number') setAnnualSmc(parsed.annualSmc);
        if (typeof parsed.powerKw === 'number') setPowerKw(parsed.powerKw);
        if (typeof parsed.isResident === 'boolean') setIsResident(parsed.isResident);
      }
    } catch {
      // Ignore
    }
  }, []);

  // Persist changes to localStorage
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(
        STORAGE_KEY_SIMULATOR,
        JSON.stringify({
          annualKwh,
          annualSmc,
          powerKw,
          isResident,
          offers,
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [annualKwh, annualSmc, powerKw, isResident, offers]);

  const calculatedResults = useMemo<CalculatedOfferResult[]>(() => {
    const lossFactor = includeNetworkLosses ? 1.1 : 1.0; // Perdite di rete standard ARERA BT (10%)

    return offers.map((offer) => {
      const effectiveElecUnitKwh =
        offer.pricingType === 'indexed'
          ? officialElecKwh * lossFactor + offer.elecSpreadKwh
          : offer.elecFixedPriceKwh * lossFactor;

      const elecEnergyCost = Math.max(0, annualKwh * effectiveElecUnitKwh);
      const elecFixedCost = Math.max(0, offer.elecFixedFeeYear);
      const elecTransportAndSystem = Math.max(0, offer.elecTransportSystemYear);
      const elecExciseTax = calculateItalianElectricityExcise(annualKwh, powerKw, isResident);

      // Apply half of any annual discount to electricity, half to gas
      const halfDiscount = Math.max(0, offer.annualDiscountEur) / 2;

      const elecSubTotalBeforeVat = Math.max(
        0,
        elecEnergyCost + elecFixedCost + elecTransportAndSystem + elecExciseTax - halfDiscount
      );
      // IVA Luce usi domestici = 10%
      const elecVat = elecSubTotalBeforeVat * 0.1;
      const elecTotalYear = elecSubTotalBeforeVat + elecVat;
      const elecTotalMonth = elecTotalYear / 12;

      // Gas calculation
      const effectiveGasUnitSmc =
        offer.pricingType === 'indexed'
          ? officialGasSmc + offer.gasSpreadSmc
          : offer.gasFixedPriceSmc;

      const gasEnergyCost = Math.max(0, annualSmc * effectiveGasUnitSmc);
      const gasFixedCost = Math.max(0, offer.gasFixedFeeYear);
      const gasTransportAndSystem = Math.max(0, offer.gasTransportSystemYear);
      const gasExciseTax = calculateItalianGasExcise(annualSmc);

      const gasVariableBeforeVat = Math.max(
        0,
        gasEnergyCost + gasTransportAndSystem * 0.65 + gasExciseTax
      );
      const gasFixedBeforeVat = Math.max(
        0,
        gasFixedCost + gasTransportAndSystem * 0.35 - halfDiscount
      );
      const gasSubTotalBeforeVat = Math.max(0, gasVariableBeforeVat + gasFixedBeforeVat);
      const gasVat = calculateItalianGasVat(
        annualSmc,
        gasVariableBeforeVat,
        gasFixedBeforeVat
      );
      const gasTotalYear = gasSubTotalBeforeVat + gasVat;
      const gasTotalMonth = gasTotalYear / 12;

      const combinedEnergyMatter = elecEnergyCost + gasEnergyCost;
      const combinedFixedAndNetwork =
        elecFixedCost +
        elecTransportAndSystem +
        gasFixedCost +
        gasTransportAndSystem -
        Math.max(0, offer.annualDiscountEur);
      const combinedTaxesAndVat = elecExciseTax + elecVat + gasExciseTax + gasVat;
      const combinedTotalYear = elecTotalYear + gasTotalYear;
      const combinedTotalMonth = combinedTotalYear / 12;

      return {
        offer,
        effectiveElecUnitKwh,
        elecEnergyCost,
        elecFixedCost,
        elecTransportAndSystem,
        elecExciseTax,
        elecSubTotalBeforeVat,
        elecVat,
        elecTotalYear,
        elecTotalMonth,
        effectiveGasUnitSmc,
        gasEnergyCost,
        gasFixedCost,
        gasTransportAndSystem,
        gasExciseTax,
        gasSubTotalBeforeVat,
        gasVat,
        gasTotalYear,
        gasTotalMonth,
        combinedEnergyMatter: Number(combinedEnergyMatter.toFixed(2)),
        combinedFixedAndNetwork: Number(Math.max(0, combinedFixedAndNetwork).toFixed(2)),
        combinedTaxesAndVat: Number(combinedTaxesAndVat.toFixed(2)),
        combinedTotalYear: Number(combinedTotalYear.toFixed(2)),
        combinedTotalMonth: Number(combinedTotalMonth.toFixed(2)),
      };
    });
  }, [
    offers,
    annualKwh,
    annualSmc,
    powerKw,
    isResident,
    includeNetworkLosses,
    officialElecKwh,
    officialGasSmc,
  ]);

  useEffect(() => {
    onComputedResultsChange?.(calculatedResults, annualKwh, annualSmc);
  }, [calculatedResults, annualKwh, annualSmc, onComputedResultsChange]);

  const bestResult = useMemo(() => {
    if (calculatedResults.length === 0) return null;
    return calculatedResults.reduce((min, cur) =>
      cur.combinedTotalYear < min.combinedTotalYear ? cur : min
    );
  }, [calculatedResults]);

  const worstResult = useMemo(() => {
    if (calculatedResults.length === 0) return null;
    return calculatedResults.reduce((max, cur) =>
      cur.combinedTotalYear > max.combinedTotalYear ? cur : max
    );
  }, [calculatedResults]);

  // Eurostat National Retail Benchmark for this consumption
  const eurostatBenchmarkYear = useMemo(() => {
    if (!retailEurostat?.elecInclTax || !retailEurostat?.gasInclTaxSmc) return null;
    const elec = annualKwh * retailEurostat.elecInclTax;
    const gas = annualSmc * retailEurostat.gasInclTaxSmc;
    return {
      period: retailEurostat.period,
      elecYear: Number(elec.toFixed(2)),
      gasYear: Number(gas.toFixed(2)),
      totalYear: Number((elec + gas).toFixed(2)),
      totalMonth: Number(((elec + gas) / 12).toFixed(2)),
    };
  }, [retailEurostat, annualKwh, annualSmc]);

  const comparisonChartData = useMemo(() => {
    const rows = calculatedResults.map((r) => ({
      name: `${r.offer.providerName} (${r.offer.offerName})`,
      shortName:
        r.offer.providerName.length > 18
          ? `${r.offer.providerName.slice(0, 16)}…`
          : r.offer.providerName,
      materia: r.combinedEnergyMatter,
      reteFisse: r.combinedFixedAndNetwork,
      tasseIva: r.combinedTaxesAndVat,
      totale: r.combinedTotalYear,
    }));

    if (eurostatBenchmarkYear) {
      const taxShare = 0.29;
      rows.push({
        name: `Media Famiglie Italia (Eurostat ${eurostatBenchmarkYear.period})`,
        shortName: 'Media Eurostat IT',
        materia: Number((eurostatBenchmarkYear.totalYear * 0.46).toFixed(2)),
        reteFisse: Number((eurostatBenchmarkYear.totalYear * 0.25).toFixed(2)),
        tasseIva: Number((eurostatBenchmarkYear.totalYear * taxShare).toFixed(2)),
        totale: eurostatBenchmarkYear.totalYear,
      });
    }
    return rows;
  }, [calculatedResults, eurostatBenchmarkYear]);

  const handleUpdateOffer = <K extends keyof SimulatedOfferInput>(
    id: string,
    field: K,
    value: SimulatedOfferInput[K]
  ) => {
    setOffers((prev) =>
      prev.map((o) => (o.id === id ? { ...o, [field]: value } : o))
    );
  };

  const handleAddOffer = () => {
    const idx = offers.length + 1;
    const newOffer: SimulatedOfferInput = {
      id: `offer-${Date.now()}`,
      providerName: `Fornitore ${idx}`,
      offerName: `Offerta ${idx}`,
      pricingType: 'fixed',
      elecFixedPriceKwh: Number((officialElecKwh + 0.025).toFixed(4)),
      elecSpreadKwh: 0.02,
      elecFixedFeeYear: 114,
      elecTransportSystemYear: defaultElecTransportYear,
      gasFixedPriceSmc: Number((officialGasSmc + 0.09).toFixed(4)),
      gasSpreadSmc: 0.09,
      gasFixedFeeYear: 100,
      gasTransportSystemYear: defaultGasTransportYear,
      annualDiscountEur: 0,
    };
    setOffers((prev) => [...prev, newOffer]);
  };

  const handleDuplicateOffer = (offer: SimulatedOfferInput) => {
    const copy: SimulatedOfferInput = {
      ...offer,
      id: `offer-${Date.now()}`,
      offerName: `${offer.offerName} (Copia)`,
    };
    setOffers((prev) => [...prev, copy]);
  };

  const handleRemoveOffer = (id: string) => {
    if (offers.length <= 1) return;
    setOffers((prev) => prev.filter((o) => o.id !== id));
  };

  const handleResetDefaults = () => {
    setAnnualKwh(2700);
    setAnnualSmc(1200);
    setPowerKw(3);
    setIsResident(true);
    setIncludeNetworkLosses(true);
    setOffers(
      getDefaultOffers(
        officialElecKwh,
        officialGasSmc,
        defaultElecTransportYear,
        defaultGasTransportYear
      )
    );
  };

  return (
    <div className="space-y-8">
      {/* Editorial 2-Column Hero Split */}
      <section
        id="simulatore-panoramica"
        className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch"
      >
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
              <span>Dati ufficiali auto-aggiornati</span>
              <span aria-hidden="true">·</span>
              <span>Luce IT-North: {formatEurPerKwh(officialElecKwh, 4)}</span>
              <span aria-hidden="true">·</span>
              <span>Gas ARERA CMEM,m: {formatEurPerSmc(officialGasSmc, 4)}</span>
              {data && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    Check {formatItTime(data.fetchedAt)}
                  </span>
                </>
              )}
            </div>

            <h1 className="mt-3 text-2xl sm:text-4xl font-bold tracking-tight text-slate-900 text-balance leading-[1.12]">
              Simulatore Spesa Annua Luce e Gas
            </h1>

            <p className="mt-3 text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl">
              Inserisci i tuoi consumi annui in <strong>kWh</strong> e <strong>Smc (metri cubi)</strong> e confronta una o più offerte dei fornitori. Il simulatore calcola la spesa annua e mensile <strong>comprensiva di trasporto, oneri di sistema, accise regionali/erariali e IVA</strong> (10%/22%), agganciandosi in automatico agli indici ufficiali.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={handleAddOffer}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              Aggiungi offerta da confrontare
            </button>
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              Aggiorna indici ufficiali
            </button>
            <button
              type="button"
              onClick={handleResetDefaults}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Ripristina valori medi
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 flex">
          <EditorialImage
            src={italianGasImg}
            alt="Impianto energetico domestico moderno con pannelli e collettori termici"
            kicker="Calcolo completo con Accise e IVA"
            caption="Confronto offerte a prezzo fisso o indicizzate a PUN / ARERA CMEM,m"
            className="w-full min-h-[220px] lg:h-full"
          />
        </div>
      </section>

      {/* Live Official Reference Bar + Best Offer Summary Strip */}
      <section
        aria-label="Indici ufficiali e sintesi risparmio"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
      >
        {/* Card 1: Indice Ufficiale Luce */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-lg bg-sky-50 border border-sky-100 text-sky-700 inline-flex items-center justify-center shrink-0">
                <Zap className="w-4 h-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-sm font-semibold text-slate-800 leading-tight">
                  Indice Ufficiale Luce
                </h2>
                <span className="text-[11px] text-slate-500">Ingrosso IT-North (ENTSO-E)</span>
              </div>
            </div>
            <div className="mt-3.5 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
                {formatEurPerKwh(officialElecKwh, 4)}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Con perdite di rete (+10%):{' '}
              <strong className="font-mono tabular-nums text-slate-800">
                {formatEurPerKwh(officialElecKwh * 1.1, 4)}
              </strong>
            </p>
          </div>
          <div className="mt-3 pt-2.5 border-t border-slate-100 text-[11px] text-slate-500 flex items-center justify-between">
            <span>Usato per offerte indicizzate</span>
            <span className="font-mono tabular-nums">
              {data?.electricity.latestWeek ? formatItDate(data.electricity.latestWeek.weekStart) : 'Live'}
            </span>
          </div>
        </div>

        {/* Card 2: Indice Ufficiale Gas ARERA */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-100 text-amber-700 inline-flex items-center justify-center shrink-0">
                <Flame className="w-4 h-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-sm font-semibold text-slate-800 leading-tight">
                  Indice Ufficiale Gas
                </h2>
                <span className="text-[11px] text-slate-500">ARERA CMEM,m (PSV Italia)</span>
              </div>
            </div>
            <div className="mt-3.5 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
                {formatEurPerSmc(officialGasSmc, 4)}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              TTF Europa equiv.:{' '}
              <strong className="font-mono tabular-nums text-slate-800">
                {formatEurPerSmc(data?.gas.latestTtf?.ttfEurPerSmc, 3)}
              </strong>
            </p>
          </div>
          <div className="mt-3 pt-2.5 border-t border-slate-100 text-[11px] text-slate-500 flex items-center justify-between">
            <span>Materia gas naturale</span>
            <span className="font-mono tabular-nums">
              {data?.gas.latestArera ? formatMonthLabel(data.gas.latestArera.month) : 'Live'}
            </span>
          </div>
        </div>

        {/* Card 3: Offerta Più Conveniente */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-100 text-emerald-700 inline-flex items-center justify-center shrink-0">
                <Award className="w-4 h-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-slate-800 leading-tight truncate">
                  {bestResult ? bestResult.offer.providerName : 'Migliore Offerta'}
                </h2>
                <span className="text-[11px] text-emerald-700 font-medium truncate block">
                  {bestResult ? bestResult.offer.offerName : '—'}
                </span>
              </div>
            </div>
            <div className="mt-3.5 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
                {bestResult ? `${formatEur(bestResult.combinedTotalYear)}/anno` : '—'}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-600 font-mono tabular-nums">
              pari a <strong>{bestResult ? formatEur(bestResult.combinedTotalMonth) : '—'}</strong> /mese (IVA incl.)
            </p>
          </div>
          <div className="mt-3 pt-2.5 border-t border-slate-100 text-[11px] text-emerald-700 font-medium flex items-center justify-between">
            <span>
              {bestResult && worstResult && calculatedResults.length > 1
                ? `Risparmio max: ${formatEur(worstResult.combinedTotalYear - bestResult.combinedTotalYear)}/anno`
                : 'Offerta attiva'}
            </span>
          </div>
        </div>

        {/* Card 4: Confronto Media Nazionale Eurostat */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 text-slate-800 inline-flex items-center justify-center shrink-0">
                <Receipt className="w-4 h-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-sm font-semibold text-slate-800 leading-tight">
                  Media Bollette Italia
                </h2>
                <span className="text-[11px] text-slate-500">
                  Eurostat ({eurostatBenchmarkYear?.period ?? '—'})
                </span>
              </div>
            </div>
            <div className="mt-3.5 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
                {eurostatBenchmarkYear ? `${formatEur(eurostatBenchmarkYear.totalYear)}/anno` : '—'}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
              Luce {eurostatBenchmarkYear ? formatEur(eurostatBenchmarkYear.elecYear) : '—'} · Gas{' '}
              {eurostatBenchmarkYear ? formatEur(eurostatBenchmarkYear.gasYear) : '—'}
            </p>
          </div>
          <div className="mt-3 pt-2.5 border-t border-slate-100 text-[11px] text-slate-500 flex items-center justify-between">
            <span>A parità di {annualKwh} kWh e {annualSmc} Smc</span>
          </div>
        </div>
      </section>

      {/* Step 1: Household Consumption & Tax Profile */}
      <section
        id="simulatore-consumi"
        aria-label="Parametri di consumo annuo e profilo fiscale"
        className="bg-white border border-slate-200 rounded-xl p-6"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-slate-100">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              1. Il tuo Profilo di Consumo Annuo
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Inserisci i consumi che trovi sulla tua bolletta oppure scegli un profilo familiare pronto
            </p>
          </div>

          {/* Quick Household Presets */}
          <div className="flex flex-wrap items-center gap-1.5">
            {HOUSEHOLD_PRESETS.map((preset) => {
              const isSelected =
                annualKwh === preset.kwh &&
                annualSmc === preset.smc &&
                powerKw === preset.powerKw;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setAnnualKwh(preset.kwh);
                    setAnnualSmc(preset.smc);
                    setPowerKw(preset.powerKw);
                  }}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isSelected
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 mt-5">
          {/* Consumo Luce kWh */}
          <div>
            <label
              htmlFor="sim-annual-kwh"
              className="block text-xs font-semibold text-slate-800 mb-1.5"
            >
              Consumo Annuo Luce (kWh/anno)
            </label>
            <div className="relative">
              <input
                id="sim-annual-kwh"
                type="number"
                min={0}
                max={50000}
                step={50}
                value={annualKwh}
                onChange={(e) => setAnnualKwh(Math.max(0, Number(e.target.value) || 0))}
                className="w-full px-3.5 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-slate-900"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 font-mono">
                kWh
              </span>
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              Circa <strong className="font-mono tabular-nums">{Math.round(annualKwh / 12)} kWh/mese</strong> (famiglia media: 2.700 kWh)
            </p>
          </div>

          {/* Consumo Gas Smc */}
          <div>
            <label
              htmlFor="sim-annual-smc"
              className="block text-xs font-semibold text-slate-800 mb-1.5"
            >
              Consumo Annuo Gas (Smc / mc)
            </label>
            <div className="relative">
              <input
                id="sim-annual-smc"
                type="number"
                min={0}
                max={30000}
                step={25}
                value={annualSmc}
                onChange={(e) => setAnnualSmc(Math.max(0, Number(e.target.value) || 0))}
                className="w-full px-3.5 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-slate-900"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 font-mono">
                Smc
              </span>
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              Circa <strong className="font-mono tabular-nums">{Math.round(annualSmc / 12)} Smc/mese</strong> (famiglia media: 1.200 Smc)
            </p>
          </div>

          {/* Potenza Contatore */}
          <div>
            <label
              htmlFor="sim-power-kw"
              className="block text-xs font-semibold text-slate-800 mb-1.5"
            >
              Potenza Contatore Luce
            </label>
            <select
              id="sim-power-kw"
              value={powerKw}
              onChange={(e) => setPowerKw(Number(e.target.value))}
              className="w-full px-3.5 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-slate-900 cursor-pointer"
            >
              <option value={3}>3,0 kW (Standard domestico)</option>
              <option value={4.5}>4,5 kW (Maggiorato)</option>
              <option value={6}>6,0 kW (Pompa calore / Induzione)</option>
            </select>
            <p className="text-[11px] text-slate-500 mt-1">
              Con 3 kW residente: primi 1.800 kWh/anno esenti da accisa
            </p>
          </div>

          {/* Residenza & Perdite di rete */}
          <div className="flex flex-col justify-between">
            <div>
              <span className="block text-xs font-semibold text-slate-800 mb-1.5">
                Agevolazioni Fiscali e Rete
              </span>
              <div className="space-y-1.5 text-xs">
                <label className="flex items-center gap-2 cursor-pointer text-slate-700">
                  <input
                    type="checkbox"
                    checked={isResident}
                    onChange={(e) => setIsResident(e.target.checked)}
                    className="rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                  />
                  <span>Domestico Residente (esenzione accise 3 kW)</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer text-slate-700">
                  <input
                    type="checkbox"
                    checked={includeNetworkLosses}
                    onChange={(e) => setIncludeNetworkLosses(e.target.checked)}
                    className="rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                  />
                  <span>Includi perdite di rete Luce (+10% ARERA)</span>
                </label>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Step 2: Offer Cards Configuration */}
      <section
        id="simulatore-offerte"
        aria-label="Configurazione offerte dei fornitori"
        className="space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              2. Inserisci e Confronta le Offerte ({offers.length})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Per ogni offerta puoi scegliere un prezzo fisso oppure agganciarla al prezzo ufficiale auto-aggiornato aggiungendo lo spread del fornitore
            </p>
          </div>
          <button
            type="button"
            onClick={handleAddOffer}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            Nuova offerta
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {calculatedResults.map((res) => {
            const { offer } = res;
            const isBest =
              bestResult &&
              calculatedResults.length > 1 &&
              bestResult.offer.id === offer.id;

            return (
              <div
                key={offer.id}
                className={`bg-white rounded-xl p-6 border transition-colors ${
                  isBest ? 'border-emerald-600' : 'border-slate-200'
                }`}
              >
                {/* Offer Card Header */}
                <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-100">
                  <div className="flex-1 min-w-[200px] grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 mb-1">
                        Nome Fornitore / Distributore
                      </label>
                      <input
                        type="text"
                        value={offer.providerName}
                        onChange={(e) =>
                          handleUpdateOffer(offer.id, 'providerName', e.target.value)
                        }
                        placeholder="Es. Enel, Plenitude, Edison..."
                        className="w-full px-3 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:bg-white focus:outline-none focus:border-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 mb-1">
                        Nome Offerta
                      </label>
                      <input
                        type="text"
                        value={offer.offerName}
                        onChange={(e) =>
                          handleUpdateOffer(offer.id, 'offerName', e.target.value)
                        }
                        placeholder="Es. Fix 12 Mesi, Flex..."
                        className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:bg-white focus:outline-none focus:border-slate-900"
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {isBest && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 mr-1">
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        Più conveniente
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDuplicateOffer(offer)}
                      title="Duplica offerta"
                      aria-label="Duplica offerta"
                      className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    {offers.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveOffer(offer.id)}
                        title="Rimuovi offerta"
                        aria-label="Rimuovi offerta"
                        className="p-2 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Pricing Type Switcher: Fixed vs Indexed to Official Live Data */}
                <div className="py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-700">
                    Tipo di prezzo componente energia:
                  </span>
                  <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                    <button
                      type="button"
                      onClick={() => handleUpdateOffer(offer.id, 'pricingType', 'indexed')}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        offer.pricingType === 'indexed'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Indicizzato Ufficiale + Spread
                    </button>
                    <button
                      type="button"
                      onClick={() => handleUpdateOffer(offer.id, 'pricingType', 'fixed')}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        offer.pricingType === 'fixed'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Prezzo Fisso Bloccato
                    </button>
                  </div>
                </div>

                {/* Two Columns: Luce Parameters & Gas Parameters */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 py-4">
                  {/* LUCE INPUTS */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-sky-800 inline-flex items-center gap-1.5">
                        <Zap className="w-3.5 h-3.5" aria-hidden="true" />
                        Parametri Luce
                      </span>
                      <span className="text-[11px] font-mono tabular-nums text-slate-500">
                        Effettivo: {formatEurPerKwh(res.effectiveElecUnitKwh, 4)}
                      </span>
                    </div>

                    {offer.pricingType === 'indexed' ? (
                      <div>
                        <label className="block text-[11px] text-slate-600 mb-1">
                          Spread / Margine su PUN ({formatEurPerKwh(officialElecKwh, 4)})
                        </label>
                        <div className="relative">
                          <input
                            type="number"
                            step={0.001}
                            min={0}
                            value={offer.elecSpreadKwh}
                            onChange={(e) =>
                              handleUpdateOffer(
                                offer.id,
                                'elecSpreadKwh',
                                Number(e.target.value) || 0
                              )
                            }
                            className="w-full px-3 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-slate-900"
                          />
                          <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-slate-400 font-mono">
                            €/kWh
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div>
                        <label className="block text-[11px] text-slate-600 mb-1">
                          Prezzo Componente Energia Fisso
                        </label>
                        <div className="relative">
                          <input
                            type="number"
                            step={0.005}
                            min={0}
                            value={offer.elecFixedPriceKwh}
                            onChange={(e) =>
                              handleUpdateOffer(
                                offer.id,
                                'elecFixedPriceKwh',
                                Number(e.target.value) || 0
                              )
                            }
                            className="w-full px-3 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-slate-900"
                          />
                          <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-slate-400 font-mono">
                            €/kWh
                          </span>
                        </div>
                      </div>
                    )}

                    <div>
                      <label className="block text-[11px] text-slate-600 mb-1">
                        Quota Fissa Commercializzazione Luce
                      </label>
                      <div className="relative">
                        <input
                          type="number"
                          step={6}
                          min={0}
                          value={offer.elecFixedFeeYear}
                          onChange={(e) =>
                            handleUpdateOffer(
                              offer.id,
                              'elecFixedFeeYear',
                              Number(e.target.value) || 0
                            )
                          }
                          className="w-full px-3 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-slate-900"
                        />
                        <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-slate-400 font-mono">
                          €/anno
                        </span>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] text-slate-600 mb-1">
                        Trasporto, Contatore e Oneri Sistema Luce
                      </label>
                      <div className="relative">
                        <input
                          type="number"
                          step={5}
                          min={0}
                          value={offer.elecTransportSystemYear}
                          onChange={(e) =>
                            handleUpdateOffer(
                              offer.id,
                              'elecTransportSystemYear',
                              Number(e.target.value) || 0
                            )
                          }
                          className="w-full px-3 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-slate-900"
                        />
                        <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-slate-400 font-mono">
                          €/anno
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* GAS INPUTS */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-amber-800 inline-flex items-center gap-1.5">
                        <Flame className="w-3.5 h-3.5" aria-hidden="true" />
                        Parametri Gas
                      </span>
                      <span className="text-[11px] font-mono tabular-nums text-slate-500">
                        Effettivo: {formatEurPerSmc(res.effectiveGasUnitSmc, 4)}
                      </span>
                    </div>

                    {offer.pricingType === 'indexed' ? (
                      <div>
                        <label className="block text-[11px] text-slate-600 mb-1">
                          Spread su ARERA CMEM,m ({formatEurPerSmc(officialGasSmc, 4)})
                        </label>
                        <div className="relative">
                          <input
                            type="number"
                            step={0.01}
                            min={0}
                            value={offer.gasSpreadSmc}
                            onChange={(e) =>
                              handleUpdateOffer(
                                offer.id,
                                'gasSpreadSmc',
                                Number(e.target.value) || 0
                              )
                            }
                            className="w-full px-3 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-slate-900"
                          />
                          <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-slate-400 font-mono">
                            €/Smc
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div>
                        <label className="block text-[11px] text-slate-600 mb-1">
                          Prezzo Materia Prima Gas Fisso
                        </label>
                        <div className="relative">
                          <input
                            type="number"
                            step={0.01}
                            min={0}
                            value={offer.gasFixedPriceSmc}
                            onChange={(e) =>
                              handleUpdateOffer(
                                offer.id,
                                'gasFixedPriceSmc',
                                Number(e.target.value) || 0
                              )
                            }
                            className="w-full px-3 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-slate-900"
                          />
                          <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-slate-400 font-mono">
                            €/Smc
                          </span>
                        </div>
                      </div>
                    )}

                    <div>
                      <label className="block text-[11px] text-slate-600 mb-1">
                        Quota Fissa Commercializzazione Gas
                      </label>
                      <div className="relative">
                        <input
                          type="number"
                          step={6}
                          min={0}
                          value={offer.gasFixedFeeYear}
                          onChange={(e) =>
                            handleUpdateOffer(
                              offer.id,
                              'gasFixedFeeYear',
                              Number(e.target.value) || 0
                            )
                          }
                          className="w-full px-3 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-slate-900"
                        />
                        <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-slate-400 font-mono">
                          €/anno
                        </span>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] text-slate-600 mb-1">
                        Trasporto, Distribuzione e Oneri Gas
                      </label>
                      <div className="relative">
                        <input
                          type="number"
                          step={5}
                          min={0}
                          value={offer.gasTransportSystemYear}
                          onChange={(e) =>
                            handleUpdateOffer(
                              offer.id,
                              'gasTransportSystemYear',
                              Number(e.target.value) || 0
                            )
                          }
                          className="w-full px-3 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-slate-900"
                        />
                        <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-slate-400 font-mono">
                          €/anno
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Optional Annual Discount Row */}
                <div className="py-3 border-t border-slate-100 flex items-center justify-between gap-4">
                  <label className="text-xs text-slate-600">
                    Sconto / Bonus annuo in bolletta (opzionale):
                  </label>
                  <div className="relative w-36">
                    <input
                      type="number"
                      step={5}
                      min={0}
                      value={offer.annualDiscountEur}
                      onChange={(e) =>
                        handleUpdateOffer(
                          offer.id,
                          'annualDiscountEur',
                          Number(e.target.value) || 0
                        )
                      }
                      className="w-full px-3 py-1 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-slate-900"
                    />
                    <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-slate-400 font-mono">
                      €/anno
                    </span>
                  </div>
                </div>

                {/* Offer Calculated Result Footer */}
                <div className="mt-2 pt-4 border-t border-slate-200 space-y-2.5">
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="bg-slate-50 rounded-lg p-3">
                      <div className="text-slate-500">Totale Luce (IVA 10% incl.)</div>
                      <div className="text-base font-bold text-slate-900 font-mono tabular-nums mt-0.5">
                        {formatEur(res.elecTotalYear)}/anno
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                        {formatEur(res.elecTotalMonth)}/mese · Accise+IVA{' '}
                        {formatEur(res.elecExciseTax + res.elecVat)}
                      </div>
                    </div>
                    <div className="bg-slate-50 rounded-lg p-3">
                      <div className="text-slate-500">Totale Gas (IVA 10/22% incl.)</div>
                      <div className="text-base font-bold text-slate-900 font-mono tabular-nums mt-0.5">
                        {formatEur(res.gasTotalYear)}/anno
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                        {formatEur(res.gasTotalMonth)}/mese · Accise+IVA{' '}
                        {formatEur(res.gasExciseTax + res.gasVat)}
                      </div>
                    </div>
                  </div>

                  <div className="pt-2 flex items-baseline justify-between">
                    <div>
                      <span className="text-xs font-semibold text-slate-700">
                        Spesa Annua Complessiva (Luce + Gas)
                      </span>
                      <div className="text-[11px] text-slate-500">
                        Tutto incluso: materia, quote fisse, trasporto, oneri, accise e IVA
                      </div>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <div className="text-xl font-bold text-slate-900">
                        {formatEur(res.combinedTotalYear)}
                      </div>
                      <div className="text-xs text-slate-600">
                        ({formatEur(res.combinedTotalMonth)} al mese)
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Step 3: Visual Comparison Chart & Detailed Breakdown Table */}
      <section
        id="simulatore-confronto"
        aria-label="Confronto grafico e dettaglio voci di spesa"
        className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch"
      >
        {/* Left 6 cols: Stacked Bar Chart */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Confronto Visivo delle Offerte (€/anno)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Suddivisione tra costo della materia prima, costi fissi/rete e imposte (Accise + IVA)
            </p>
          </div>

          <div className="h-[310px] w-full mt-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={comparisonChartData}
                margin={{ top: 12, right: 12, left: 4, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="shortName"
                  tick={{ fontSize: 12, fill: '#334155' }}
                  tickLine={false}
                  axisLine={{ stroke: '#CBD5E1' }}
                />
                <YAxis
                  width={62}
                  tick={{ fontSize: 12, fill: '#475569', fontFamily: 'IBM Plex Mono' }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v: number) => `${v.toFixed(0)} €`}
                />
                <Tooltip
                  formatter={(value, name) => [
                    formatEur(typeof value === 'number' ? value : Number(value) || 0),
                    String(name ?? ''),
                  ]}
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                <Bar
                  dataKey="materia"
                  name="Materia Luce & Gas"
                  stackId="a"
                  fill="#0284C7"
                  maxBarSize={48}
                />
                <Bar
                  dataKey="reteFisse"
                  name="Quote Fisse, Trasporto e Oneri"
                  stackId="a"
                  fill="#D97706"
                  maxBarSize={48}
                />
                <Bar
                  dataKey="tasseIva"
                  name="Accise e IVA"
                  stackId="a"
                  fill="#64748B"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={48}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Right 6 cols: Full Line-by-Line Tax & Cost Table */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-100">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">
                  Scomposizione Analitica Bolletta Annua
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Dettaglio voce per voce per {annualKwh.toLocaleString('it-IT')} kWh e{' '}
                  {annualSmc.toLocaleString('it-IT')} Smc
                </p>
              </div>
              <Calculator className="w-5 h-5 text-slate-400 shrink-0" aria-hidden="true" />
            </div>

            <div className="overflow-x-auto mt-3">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-600 font-semibold">
                    <th className="py-2 pr-3">Voce di spesa annua</th>
                    {calculatedResults.map((r) => (
                      <th key={r.offer.id} className="py-2 px-2 text-right whitespace-nowrap">
                        {r.offer.providerName}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  <tr>
                    <td className="py-2 pr-3 text-slate-600">Materia Energia Luce</td>
                    {calculatedResults.map((r) => (
                      <td
                        key={r.offer.id}
                        className="py-2 px-2 text-right font-mono tabular-nums text-slate-900"
                      >
                        {formatEur(r.elecEnergyCost)}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2 pr-3 text-slate-600">Quote Fisse + Trasporto/Oneri Luce</td>
                    {calculatedResults.map((r) => (
                      <td
                        key={r.offer.id}
                        className="py-2 px-2 text-right font-mono tabular-nums text-slate-700"
                      >
                        {formatEur(r.elecFixedCost + r.elecTransportAndSystem)}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2 pr-3 text-slate-600">Accise + IVA Luce (10%)</td>
                    {calculatedResults.map((r) => (
                      <td
                        key={r.offer.id}
                        className="py-2 px-2 text-right font-mono tabular-nums text-slate-700"
                      >
                        {formatEur(r.elecExciseTax + r.elecVat)}
                      </td>
                    ))}
                  </tr>
                  <tr className="bg-sky-50/50 font-semibold">
                    <td className="py-2 pr-3 text-sky-950">Subtotale Annuo Luce (IVA incl.)</td>
                    {calculatedResults.map((r) => (
                      <td
                        key={r.offer.id}
                        className="py-2 px-2 text-right font-mono tabular-nums text-sky-950"
                      >
                        {formatEur(r.elecTotalYear)}
                      </td>
                    ))}
                  </tr>

                  <tr>
                    <td className="py-2 pr-3 text-slate-600">Materia Prima Gas Naturale</td>
                    {calculatedResults.map((r) => (
                      <td
                        key={r.offer.id}
                        className="py-2 px-2 text-right font-mono tabular-nums text-slate-900"
                      >
                        {formatEur(r.gasEnergyCost)}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2 pr-3 text-slate-600">Quote Fisse + Trasporto/Oneri Gas</td>
                    {calculatedResults.map((r) => (
                      <td
                        key={r.offer.id}
                        className="py-2 px-2 text-right font-mono tabular-nums text-slate-700"
                      >
                        {formatEur(r.gasFixedCost + r.gasTransportAndSystem)}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2 pr-3 text-slate-600">Accise Scaglioni + IVA Gas (10%/22%)</td>
                    {calculatedResults.map((r) => (
                      <td
                        key={r.offer.id}
                        className="py-2 px-2 text-right font-mono tabular-nums text-slate-700"
                      >
                        {formatEur(r.gasExciseTax + r.gasVat)}
                      </td>
                    ))}
                  </tr>
                  <tr className="bg-amber-50/50 font-semibold">
                    <td className="py-2 pr-3 text-amber-950">Subtotale Annuo Gas (IVA incl.)</td>
                    {calculatedResults.map((r) => (
                      <td
                        key={r.offer.id}
                        className="py-2 px-2 text-right font-mono tabular-nums text-amber-950"
                      >
                        {formatEur(r.gasTotalYear)}
                      </td>
                    ))}
                  </tr>

                  <tr className="border-t-2 border-slate-300 font-bold text-sm">
                    <td className="py-3 pr-3 text-slate-900">TOTALE ANNUO (Luce + Gas)</td>
                    {calculatedResults.map((r) => (
                      <td
                        key={r.offer.id}
                        className="py-3 px-2 text-right font-mono tabular-nums text-slate-900"
                      >
                        {formatEur(r.combinedTotalYear)}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2 pr-3 text-slate-500">Spesa media mensile</td>
                    {calculatedResults.map((r) => (
                      <td
                        key={r.offer.id}
                        className="py-2 px-2 text-right font-mono tabular-nums text-slate-600 font-semibold"
                      >
                        {formatEur(r.combinedTotalMonth)}/mese
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 text-[11px] text-slate-500 leading-relaxed">
            <strong>Nota metodologica:</strong> Le offerte indicizzate si aggiornano automaticamente con l&apos;ultimo prezzo ufficiale settimanale elettrico <strong>IT-North (Energy-Charts / ENTSO-E)</strong> e mensile gas <strong>ARERA CMEM,m</strong>. L&apos;IVA è calcolata al 10% sulla Luce domestica e con aliquota agevolata al 10% sui primi 480 Smc/anno di Gas (22% sulla quota eccedente e sulle quote fisse).
          </div>
        </div>
      </section>
    </div>
  );
}
