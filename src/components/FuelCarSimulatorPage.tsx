import { useEffect, useMemo, useState } from 'react';
import {
  Car,
  Check,
  Fuel,
  Gauge,
  RefreshCw,
  RotateCcw,
  Settings2,
  ShieldCheck,
  Wrench,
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
import heroFuelImg from '../assets/images/hero_fuel_station_1795901258695.jpg';
import type { MimitDailyResponse, WeeklyFuelPoint } from '../types/market.ts';
import {
  formatEur,
  formatEurPerLiter,
  formatItDate,
} from '../utils/formatters.ts';
import { EditorialImage } from './EditorialImage.tsx';

export type CarFuelType = 'petrol_self' | 'diesel_self' | 'gpl' | 'petrol_servito' | 'diesel_servito' | 'custom';

export interface MaintenanceIntervalItem {
  id: string;
  label: string;
  description: string;
  costEur: number;
  intervalKm: number;
  enabled: boolean;
}

export interface CarSimulatorState {
  carSegmentId: string;
  fuelType: CarFuelType;
  selectedRegion: string; // 'national' or region name from MIMIT
  customFuelPriceEurL: number;
  annualKm: number;
  kmPerLiter: number; // e.g. 16.5 km/L (100 / kmPerLiter = L/100km)
  includeMaintenance: boolean;
  maintenanceItems: MaintenanceIntervalItem[];
  includeFixedAnnualCosts: boolean;
  bolloAnnualEur: number;
  insuranceAnnualEur: number;
  revisionBiennialEur: number;
}

export interface ComputedCarCostSummary {
  fuelPriceEurL: number;
  fuelLabel: string;
  annualKm: number;
  kmPerLiter: number;
  litersPer100Km: number;
  annualLiters: number;
  // Fuel only
  fuelPer100Km: number;
  fuelPerKm: number;
  fuelMonthly: number;
  fuelAnnual: number;
  // Maintenance (km-based)
  maintenancePer100Km: number;
  maintenanceMonthly: number;
  maintenanceAnnual: number;
  maintenanceBreakdown: Array<{
    id: string;
    label: string;
    costEur: number;
    intervalKm: number;
    per100Km: number;
    monthly: number;
    annual: number;
  }>;
  // Fixed annual (optional)
  fixedPer100Km: number;
  fixedMonthly: number;
  fixedAnnual: number;
  // Grand Totals
  totalPer100Km: number;
  totalPerKm: number;
  totalMonthly: number;
  totalAnnual: number;
}

interface FuelCarSimulatorPageProps {
  latestWeekly: WeeklyFuelPoint | null;
  mimit: MimitDailyResponse | null;
  loading: boolean;
  onRefresh: () => void;
  onComputedSummaryChange?: (summary: ComputedCarCostSummary) => void;
}

const STORAGE_KEY_CAR_SIM = 'osservatorio_car_fuel_simulator_v1';

interface CarSegmentPreset {
  id: string;
  label: string;
  subtitle: string;
  defaultFuelType: CarFuelType;
  kmPerLiter: number;
  tagliandoCost: number;
  tagliandoKm: number;
  tiresCost: number;
  tiresKm: number;
  brakesCost: number;
  brakesKm: number;
  extraMaintCost: number;
  extraMaintKm: number;
  bolloEur: number;
  insuranceEur: number;
}

const CAR_SEGMENT_PRESETS: CarSegmentPreset[] = [
  {
    id: 'citycar',
    label: 'Citycar / Utilitaria',
    subtitle: 'Es. Panda, Ypsilon, Clio · ~18,5 km/L',
    defaultFuelType: 'petrol_self',
    kmPerLiter: 18.5,
    tagliandoCost: 210,
    tagliandoKm: 15000,
    tiresCost: 340,
    tiresKm: 45000,
    brakesCost: 180,
    brakesKm: 45000,
    extraMaintCost: 380,
    extraMaintKm: 80000,
    bolloEur: 150,
    insuranceEur: 480,
  },
  {
    id: 'compact',
    label: 'Berlina / Compatta Media',
    subtitle: 'Es. Golf, Tipo, Focus · ~16,5 km/L',
    defaultFuelType: 'petrol_self',
    kmPerLiter: 16.5,
    tagliandoCost: 270,
    tagliandoKm: 15000,
    tiresCost: 420,
    tiresKm: 50000,
    brakesCost: 240,
    brakesKm: 45000,
    extraMaintCost: 480,
    extraMaintKm: 85000,
    bolloEur: 210,
    insuranceEur: 560,
  },
  {
    id: 'suv_diesel',
    label: 'SUV / Crossover Diesel',
    subtitle: 'Es. Tiguan, Tonale, Qashqai · ~17,5 km/L',
    defaultFuelType: 'diesel_self',
    kmPerLiter: 17.5,
    tagliandoCost: 330,
    tagliandoKm: 20000,
    tiresCost: 560,
    tiresKm: 45000,
    brakesCost: 310,
    brakesKm: 40000,
    extraMaintCost: 620,
    extraMaintKm: 90000,
    bolloEur: 290,
    insuranceEur: 680,
  },
  {
    id: 'gpl_commuter',
    label: 'Auto a GPL Pendolare',
    subtitle: 'Es. Duster/Sandero/Captur GPL · ~13,5 km/L',
    defaultFuelType: 'gpl',
    kmPerLiter: 13.5,
    tagliandoCost: 250,
    tagliandoKm: 15000,
    tiresCost: 380,
    tiresKm: 45000,
    brakesCost: 200,
    brakesKm: 45000,
    extraMaintCost: 420,
    extraMaintKm: 80000,
    bolloEur: 175,
    insuranceEur: 520,
  },
];

const MILEAGE_PRESETS = [
  { km: 8000, label: '8.000 km/anno (Città)' },
  { km: 12000, label: '12.000 km/anno (Media IT)' },
  { km: 15000, label: '15.000 km/anno (Standard)' },
  { km: 25000, label: '25.000 km/anno (Pendolare)' },
] as const;

function buildDefaultMaintenanceItems(preset: CarSegmentPreset): MaintenanceIntervalItem[] {
  return [
    {
      id: 'tagliando',
      label: 'Tagliando ordinario (olio, filtri, controlli)',
      description: 'Manutenzione periodica programmata',
      costEur: preset.tagliandoCost,
      intervalKm: preset.tagliandoKm,
      enabled: true,
    },
    {
      id: 'tires',
      label: 'Pneumatici (treno 4 gomme + montaggio)',
      description: 'Sostituzione per usura battistrada e convergenza',
      costEur: preset.tiresCost,
      intervalKm: preset.tiresKm,
      enabled: true,
    },
    {
      id: 'brakes',
      label: 'Freni (pastiglie e dischi)',
      description: 'Materiale d’attrito impianto frenante',
      costEur: preset.brakesCost,
      intervalKm: preset.brakesKm,
      enabled: true,
    },
    {
      id: 'extra',
      label: 'Batteria, cinghia/distribuzione e imprevisti',
      description: 'Componenti a lunga percorrenza (batteria 12V, cinghia, candele/ammortizzatori)',
      costEur: preset.extraMaintCost,
      intervalKm: preset.extraMaintKm,
      enabled: true,
    },
  ];
}

function getInitialCarState(): CarSimulatorState {
  const defaultPreset = CAR_SEGMENT_PRESETS[1]; // Berlina / Compatta Media (420€ gomme ogni 50.000 km)
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY_CAR_SIM);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<CarSimulatorState>;
        if (parsed && typeof parsed.annualKm === 'number' && Array.isArray(parsed.maintenanceItems)) {
          return {
            carSegmentId: parsed.carSegmentId ?? defaultPreset.id,
            fuelType: parsed.fuelType ?? 'petrol_self',
            selectedRegion: parsed.selectedRegion ?? 'national',
            customFuelPriceEurL: parsed.customFuelPriceEurL ?? 1.75,
            annualKm: parsed.annualKm,
            kmPerLiter: parsed.kmPerLiter ?? defaultPreset.kmPerLiter,
            includeMaintenance: parsed.includeMaintenance ?? true,
            maintenanceItems: parsed.maintenanceItems,
            includeFixedAnnualCosts: parsed.includeFixedAnnualCosts ?? false,
            bolloAnnualEur: parsed.bolloAnnualEur ?? defaultPreset.bolloEur,
            insuranceAnnualEur: parsed.insuranceAnnualEur ?? defaultPreset.insuranceEur,
            revisionBiennialEur: parsed.revisionBiennialEur ?? 79,
          };
        }
      }
    } catch {
      // Ignore storage error
    }
  }

  return {
    carSegmentId: defaultPreset.id,
    fuelType: defaultPreset.defaultFuelType,
    selectedRegion: 'national',
    customFuelPriceEurL: 1.75,
    annualKm: 15000,
    kmPerLiter: defaultPreset.kmPerLiter,
    includeMaintenance: true,
    maintenanceItems: buildDefaultMaintenanceItems(defaultPreset),
    includeFixedAnnualCosts: false,
    bolloAnnualEur: defaultPreset.bolloEur,
    insuranceAnnualEur: defaultPreset.insuranceEur,
    revisionBiennialEur: 79,
  };
}

export function FuelCarSimulatorPage({
  latestWeekly,
  mimit,
  loading,
  onRefresh,
  onComputedSummaryChange,
}: FuelCarSimulatorPageProps) {
  const [state, setState] = useState<CarSimulatorState>(getInitialCarState);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(STORAGE_KEY_CAR_SIM, JSON.stringify(state));
    } catch {
      // Ignore storage quota error
    }
  }, [state]);

  // Resolve official fuel price based on selected fuelType and region
  const resolvedFuel = useMemo(() => {
    const regionObj =
      state.selectedRegion !== 'national'
        ? mimit?.regions.find((r) => r.region === state.selectedRegion) ?? null
        : null;

    const nationalPetrolSelf = mimit?.national.petrolSelf ?? latestWeekly?.petrol ?? 1.765;
    const nationalDieselSelf = mimit?.national.dieselSelf ?? latestWeekly?.diesel ?? 1.665;
    const nationalPetrolServito = mimit?.national.petrolServito ?? nationalPetrolSelf + 0.14;
    const nationalDieselServito = mimit?.national.dieselServito ?? nationalDieselSelf + 0.14;
    const nationalGpl = mimit?.national.gpl ?? latestWeekly?.gpl ?? 0.715;

    const petrolSelf = regionObj?.petrolSelf ?? nationalPetrolSelf;
    const dieselSelf = regionObj?.dieselSelf ?? nationalDieselSelf;
    const petrolServito = regionObj?.petrolServito ?? nationalPetrolServito;
    const dieselServito = regionObj?.dieselServito ?? nationalDieselServito;
    const gpl = nationalGpl;

    const regionSuffix = regionObj ? ` (${regionObj.region})` : ' (Media Italia)';

    switch (state.fuelType) {
      case 'petrol_self':
        return { price: petrolSelf, label: `Benzina Self${regionSuffix}`,allPrices: { petrolSelf, dieselSelf, gpl } };
      case 'diesel_self':
        return { price: dieselSelf, label: `Gasolio Self${regionSuffix}`, allPrices: { petrolSelf, dieselSelf, gpl } };
      case 'gpl':
        return { price: gpl, label: 'GPL Auto (Media MIMIT)', allPrices: { petrolSelf, dieselSelf, gpl } };
      case 'petrol_servito':
        return { price: petrolServito, label: `Benzina Servito${regionSuffix}`, allPrices: { petrolSelf, dieselSelf, gpl } };
      case 'diesel_servito':
        return { price: dieselServito, label: `Gasolio Servito${regionSuffix}`, allPrices: { petrolSelf, dieselSelf, gpl } };
      case 'custom':
        return {
          price: Math.max(0.1, state.customFuelPriceEurL),
          label: 'Prezzo Personalizzato',
          allPrices: { petrolSelf, dieselSelf, gpl },
        };
    }
  }, [state.fuelType, state.selectedRegion, state.customFuelPriceEurL, mimit, latestWeekly]);

  const summary = useMemo<ComputedCarCostSummary>(() => {
    const safeKmPerLiter = Math.max(1, state.kmPerLiter);
    const litersPer100Km = 100 / safeKmPerLiter;
    const annualKm = Math.max(0, state.annualKm);
    const annualLiters = (annualKm / 100) * litersPer100Km;

    const fuelPer100Km = litersPer100Km * resolvedFuel.price;
    const fuelPerKm = fuelPer100Km / 100;
    const fuelAnnual = annualLiters * resolvedFuel.price;
    const fuelMonthly = fuelAnnual / 12;

    const maintenanceBreakdown = state.maintenanceItems
      .filter((item) => state.includeMaintenance && item.enabled && item.intervalKm > 0)
      .map((item) => {
        const per100Km = (item.costEur / item.intervalKm) * 100;
        const annual = (annualKm / item.intervalKm) * item.costEur;
        const monthly = annual / 12;
        return {
          id: item.id,
          label: item.label,
          costEur: item.costEur,
          intervalKm: item.intervalKm,
          per100Km,
          monthly,
          annual,
        };
      });

    const maintenancePer100Km = maintenanceBreakdown.reduce((acc, cur) => acc + cur.per100Km, 0);
    const maintenanceAnnual = maintenanceBreakdown.reduce((acc, cur) => acc + cur.annual, 0);
    const maintenanceMonthly = maintenanceAnnual / 12;

    const fixedAnnual = state.includeFixedAnnualCosts
      ? Math.max(0, state.bolloAnnualEur) +
        Math.max(0, state.insuranceAnnualEur) +
        Math.max(0, state.revisionBiennialEur) / 2
      : 0;
    const fixedMonthly = fixedAnnual / 12;
    const fixedPer100Km = annualKm > 0 ? (fixedAnnual / annualKm) * 100 : 0;

    const totalPer100Km = fuelPer100Km + maintenancePer100Km + fixedPer100Km;
    const totalPerKm = totalPer100Km / 100;
    const totalAnnual = fuelAnnual + maintenanceAnnual + fixedAnnual;
    const totalMonthly = totalAnnual / 12;

    return {
      fuelPriceEurL: resolvedFuel.price,
      fuelLabel: resolvedFuel.label,
      annualKm,
      kmPerLiter: safeKmPerLiter,
      litersPer100Km: Number(litersPer100Km.toFixed(2)),
      annualLiters: Number(annualLiters.toFixed(1)),
      fuelPer100Km: Number(fuelPer100Km.toFixed(2)),
      fuelPerKm: Number(fuelPerKm.toFixed(3)),
      fuelMonthly: Number(fuelMonthly.toFixed(2)),
      fuelAnnual: Number(fuelAnnual.toFixed(2)),
      maintenancePer100Km: Number(maintenancePer100Km.toFixed(2)),
      maintenanceMonthly: Number(maintenanceMonthly.toFixed(2)),
      maintenanceAnnual: Number(maintenanceAnnual.toFixed(2)),
      maintenanceBreakdown,
      fixedPer100Km: Number(fixedPer100Km.toFixed(2)),
      fixedMonthly: Number(fixedMonthly.toFixed(2)),
      fixedAnnual: Number(fixedAnnual.toFixed(2)),
      totalPer100Km: Number(totalPer100Km.toFixed(2)),
      totalPerKm: Number(totalPerKm.toFixed(3)),
      totalMonthly: Number(totalMonthly.toFixed(2)),
      totalAnnual: Number(totalAnnual.toFixed(2)),
    };
  }, [state, resolvedFuel]);

  useEffect(() => {
    onComputedSummaryChange?.(summary);
  }, [summary, onComputedSummaryChange]);

  // Comparison chart data across timeframes & across fuel types (Benzina vs Gasolio vs GPL)
  const fuelComparisonChartData = useMemo(() => {
    const { petrolSelf, dieselSelf, gpl } = resolvedFuel.allPrices;
    const kmFactor = state.annualKm / 100;
    const liters100 = 100 / Math.max(1, state.kmPerLiter);

    // Also compute equivalent Diesel (~15% more efficient) and GPL (~20% more consumption) for realistic benchmark
    const rows = [
      {
        name: 'La tua configurazione',
        carburante: summary.fuelAnnual,
        manutenzione: summary.maintenanceAnnual,
        costiFissi: summary.fixedAnnual,
      },
      {
        name: 'Stessa auto a Benzina Self',
        carburante: Number((liters100 * petrolSelf * kmFactor).toFixed(2)),
        manutenzione: summary.maintenanceAnnual,
        costiFissi: summary.fixedAnnual,
      },
      {
        name: 'Equiv. Gasolio (+15% km/L)',
        carburante: Number(((100 / (state.kmPerLiter * 1.15)) * dieselSelf * kmFactor).toFixed(2)),
        manutenzione: Number((summary.maintenanceAnnual * 1.05).toFixed(2)),
        costiFissi: summary.fixedAnnual,
      },
      {
        name: 'Equiv. GPL (-18% km/L)',
        carburante: Number(((100 / (state.kmPerLiter * 0.82)) * gpl * kmFactor).toFixed(2)),
        manutenzione: Number((summary.maintenanceAnnual * 1.04).toFixed(2)),
        costiFissi: summary.fixedAnnual,
      },
    ];
    return rows;
  }, [resolvedFuel, state.annualKm, state.kmPerLiter, summary]);

  const handleApplySegmentPreset = (preset: CarSegmentPreset) => {
    setState((prev) => ({
      ...prev,
      carSegmentId: preset.id,
      fuelType: preset.defaultFuelType,
      kmPerLiter: preset.kmPerLiter,
      maintenanceItems: buildDefaultMaintenanceItems(preset),
      bolloAnnualEur: preset.bolloEur,
      insuranceAnnualEur: preset.insuranceEur,
    }));
  };

  const handleUpdateMaintenanceItem = (
    id: string,
    field: 'costEur' | 'intervalKm' | 'enabled',
    value: number | boolean
  ) => {
    setState((prev) => ({
      ...prev,
      maintenanceItems: prev.maintenanceItems.map((item) =>
        item.id === id ? { ...item, [field]: value } : item
      ),
    }));
  };

  const handleReset = () => {
    const defaultPreset = CAR_SEGMENT_PRESETS[1];
    setState({
      carSegmentId: defaultPreset.id,
      fuelType: defaultPreset.defaultFuelType,
      selectedRegion: 'national',
      customFuelPriceEurL: 1.75,
      annualKm: 15000,
      kmPerLiter: defaultPreset.kmPerLiter,
      includeMaintenance: true,
      maintenanceItems: buildDefaultMaintenanceItems(defaultPreset),
      includeFixedAnnualCosts: false,
      bolloAnnualEur: defaultPreset.bolloEur,
      insuranceAnnualEur: defaultPreset.insuranceEur,
      revisionBiennialEur: 79,
    });
  };

  const litersPer100Input = Number((100 / Math.max(1, state.kmPerLiter)).toFixed(1));

  return (
    <div className="space-y-8">
      {/* Editorial 2-Column Hero Split */}
      <section
        id="simulatore-auto-panoramica"
        className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch"
      >
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
              <span>Prezzi MIMIT &amp; MASE auto-aggiornati</span>
              <span aria-hidden="true">·</span>
              <span>
                {resolvedFuel.label}: {formatEurPerLiter(resolvedFuel.price)}
              </span>
              {mimit && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    Rilevazione {formatItDate(mimit.extractedDate)}
                  </span>
                </>
              )}
            </div>

            <h1 className="mt-3 text-2xl sm:text-4xl font-bold tracking-tight text-slate-900 text-balance leading-[1.12]">
              Simulatore Spesa Auto: 100 km, Mese, Anno e Manutenzione
            </h1>

            <p className="mt-3 text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl">
              Calcola quanto spendi di <strong>solo carburante</strong> e quanto ti costa realmente l&apos;auto <strong>ogni 100 km, al mese e all&apos;anno</strong> includendo tagliandi ordinari, consumo gomme e freni (con stime attendibili precompilate o personalizzabili in base alla frequenza in km, es. <em>gomme 420 € ogni 50.000 km</em>).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() =>
                setState((prev) => ({
                  ...prev,
                  includeMaintenance: !prev.includeMaintenance,
                }))
              }
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Wrench className="w-3.5 h-3.5" aria-hidden="true" />
              {state.includeMaintenance
                ? 'Modalità attiva: Carburante + Manutenzione'
                : 'Modalità attiva: Solo Carburante'}
            </button>
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              Aggiorna prezzi carburante
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Ripristina stime medie
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 flex">
          <EditorialImage
            src={heroFuelImg}
            alt="Stazione di servizio moderna al tramonto"
            kicker="Costo chilometrico reale"
            caption="Carburante ufficiale MIMIT/MASE + usura pneumatici, tagliandi e freni"
            className="w-full min-h-[220px] lg:h-full"
          />
        </div>
      </section>

      {/* 4-Column Live Result Strip: Spesa 100 km (Solo Carburante vs Completa), Mensile e Annua */}
      <section
        aria-label="Risultati costo per 100 km, mensile e annuo"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
      >
        {/* KPI 1: Spesa per 100 km SOLO CARBURANTE */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-lg bg-sky-50 border border-sky-100 text-sky-700 inline-flex items-center justify-center shrink-0">
                <Fuel className="w-4 h-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-sm font-semibold text-slate-800 leading-tight">
                  100 km · Solo Carburante
                </h2>
                <span className="text-[11px] text-slate-500">
                  {summary.litersPer100Km.toLocaleString('it-IT')} L/100km a {formatEurPerLiter(summary.fuelPriceEurL)}
                </span>
              </div>
            </div>
            <div className="mt-3.5 flex items-baseline gap-2">
              <span className="text-3xl font-bold tracking-tight text-slate-900 font-mono tabular-nums">
                {formatEur(summary.fuelPer100Km)}
              </span>
              <span className="text-xs text-slate-500">/ 100 km</span>
            </div>
            <p className="mt-1 text-xs text-slate-600 font-mono tabular-nums">
              pari a <strong>{summary.fuelPerKm.toLocaleString('it-IT', { minimumFractionDigits: 3 })} €/km</strong>
            </p>
          </div>
          <div className="mt-3 pt-2.5 border-t border-slate-100 text-[11px] text-slate-500 flex items-center justify-between">
            <span>Resa: {summary.kmPerLiter.toLocaleString('it-IT')} km/L</span>
            <span className="font-mono tabular-nums">{summary.annualLiters.toLocaleString('it-IT')} L/anno</span>
          </div>
        </div>

        {/* KPI 2: Spesa per 100 km MANUTENZIONE & GOMME */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-100 text-amber-700 inline-flex items-center justify-center shrink-0">
                <Wrench className="w-4 h-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-sm font-semibold text-slate-800 leading-tight">
                  100 km · Tagliandi e Gomme
                </h2>
                <span className="text-[11px] text-slate-500">
                  Usura chilometrica programmata
                </span>
              </div>
            </div>
            <div className="mt-3.5 flex items-baseline gap-2">
              <span className="text-3xl font-bold tracking-tight text-slate-900 font-mono tabular-nums">
                {formatEur(summary.maintenancePer100Km)}
              </span>
              <span className="text-xs text-slate-500">/ 100 km</span>
            </div>
            <p className="mt-1 text-xs text-slate-600 font-mono tabular-nums">
              <strong>{formatEur(summary.maintenanceMonthly)}</strong>/mese ·{' '}
              <strong>{formatEur(summary.maintenanceAnnual)}</strong>/anno
            </p>
          </div>
          <div className="mt-3 pt-2.5 border-t border-slate-100 text-[11px] text-slate-500 flex items-center justify-between">
            <span>Totale 100 km (Carb.+Manut.)</span>
            <strong className="font-mono tabular-nums text-slate-900">
              {formatEur(summary.totalPer100Km)}
            </strong>
          </div>
        </div>

        {/* KPI 3: Spesa MENSILE */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-100 text-emerald-700 inline-flex items-center justify-center shrink-0">
                <Gauge className="w-4 h-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-sm font-semibold text-slate-800 leading-tight">
                  Spesa Media Mensile
                </h2>
                <span className="text-[11px] text-slate-500">
                  Per {Math.round(summary.annualKm / 12).toLocaleString('it-IT')} km/mese
                </span>
              </div>
            </div>
            <div className="mt-3.5 flex items-baseline gap-2">
              <span className="text-3xl font-bold tracking-tight text-slate-900 font-mono tabular-nums">
                {formatEur(summary.totalMonthly)}
              </span>
              <span className="text-xs text-slate-500">/ mese</span>
            </div>
            <p className="mt-1 text-xs text-slate-600 font-mono tabular-nums">
              Solo carburante: <strong>{formatEur(summary.fuelMonthly)}/mese</strong>
            </p>
          </div>
          <div className="mt-3 pt-2.5 border-t border-slate-100 text-[11px] text-slate-500 flex items-center justify-between">
            <span>Quota manutenzione</span>
            <span className="font-mono tabular-nums">{formatEur(summary.maintenanceMonthly)}/mese</span>
          </div>
        </div>

        {/* KPI 4: Spesa ANNUA */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 text-slate-800 inline-flex items-center justify-center shrink-0">
                <Car className="w-4 h-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-sm font-semibold text-slate-800 leading-tight">
                  Spesa Totale Annua
                </h2>
                <span className="text-[11px] text-slate-500">
                  Su {summary.annualKm.toLocaleString('it-IT')} km/anno
                </span>
              </div>
            </div>
            <div className="mt-3.5 flex items-baseline gap-2">
              <span className="text-3xl font-bold tracking-tight text-slate-900 font-mono tabular-nums">
                {formatEur(summary.totalAnnual)}
              </span>
              <span className="text-xs text-slate-500">/ anno</span>
            </div>
            <p className="mt-1 text-xs text-slate-600 font-mono tabular-nums">
              Solo carburante: <strong>{formatEur(summary.fuelAnnual)}/anno</strong>
            </p>
          </div>
          <div className="mt-3 pt-2.5 border-t border-slate-100 text-[11px] text-slate-500 flex items-center justify-between">
            <span>Costo reale al km</span>
            <strong className="font-mono tabular-nums text-slate-900">
              {summary.totalPerKm.toLocaleString('it-IT', { minimumFractionDigits: 3 })} €/km
            </strong>
          </div>
        </div>
      </section>

      {/* Step 1: Vehicle Segment, Fuel Source & Annual Mileage */}
      <section
        id="simulatore-auto-parametri"
        aria-label="Parametri veicolo, carburante e percorrenza annua"
        className="bg-white border border-slate-200 rounded-xl p-6"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-slate-100">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              1. Scegli Tipo di Auto, Carburante e Chilometri Annui
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Seleziona una categoria di auto per caricare stime realistiche di consumi, tagliandi e gomme, oppure inserisci i tuoi dati esatti
            </p>
          </div>

          {/* Quick Vehicle Segment Presets */}
          <div className="flex flex-wrap items-center gap-1.5">
            {CAR_SEGMENT_PRESETS.map((preset) => {
              const active = state.carSegmentId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleApplySegmentPreset(preset)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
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
          {/* Percorrenza Annua km */}
          <div>
            <label
              htmlFor="car-annual-km"
              className="block text-xs font-semibold text-slate-800 mb-1.5"
            >
              Percorrenza Annua (km/anno)
            </label>
            <div className="relative">
              <input
                id="car-annual-km"
                type="number"
                min={500}
                max={150000}
                step={500}
                value={state.annualKm}
                onChange={(e) =>
                  setState((prev) => ({
                    ...prev,
                    annualKm: Math.max(0, Number(e.target.value) || 0),
                  }))
                }
                className="w-full px-3.5 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-slate-900"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 font-mono">
                km
              </span>
            </div>
            <div className="mt-1.5 flex flex-wrap gap-1">
              {MILEAGE_PRESETS.map((m) => (
                <button
                  key={m.km}
                  type="button"
                  onClick={() => setState((prev) => ({ ...prev, annualKm: m.km }))}
                  className={`px-2 py-0.5 text-[11px] rounded border cursor-pointer ${
                    state.annualKm === m.km
                      ? 'bg-slate-800 text-white border-slate-800'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {(m.km / 1000).toFixed(0)}k km
                </button>
              ))}
            </div>
          </div>

          {/* Consumo Auto (km/L & L/100km sincronizzati) */}
          <div>
            <label
              htmlFor="car-km-liter"
              className="block text-xs font-semibold text-slate-800 mb-1.5"
            >
              Consumo Medio Auto (km/L o L/100km)
            </label>
            <div className="grid grid-cols-2 gap-2">
              <div className="relative">
                <input
                  id="car-km-liter"
                  type="number"
                  min={2}
                  max={50}
                  step={0.5}
                  value={state.kmPerLiter}
                  onChange={(e) => {
                    const val = Math.max(1, Number(e.target.value) || 1);
                    setState((prev) => ({ ...prev, kmPerLiter: val }));
                  }}
                  className="w-full pl-2.5 pr-11 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-slate-900"
                />
                <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[11px] text-slate-400 font-mono">
                  km/L
                </span>
              </div>
              <div className="relative">
                <input
                  aria-label="Consumo in litri per 100 km"
                  type="number"
                  min={2}
                  max={40}
                  step={0.2}
                  value={litersPer100Input}
                  onChange={(e) => {
                    const l100 = Math.max(1, Number(e.target.value) || 1);
                    setState((prev) => ({
                      ...prev,
                      kmPerLiter: Number((100 / l100).toFixed(2)),
                    }));
                  }}
                  className="w-full pl-2.5 pr-12 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-slate-900"
                />
                <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-slate-400 font-mono">
                  L/100
                </span>
              </div>
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              Modifica <strong>km/L</strong> oppure <strong>L/100km</strong>: si convertono in automatico
            </p>
          </div>

          {/* Tipo Carburante Ufficiale */}
          <div>
            <label
              htmlFor="car-fuel-type"
              className="block text-xs font-semibold text-slate-800 mb-1.5"
            >
              Carburante (Prezzo Ufficiale Live)
            </label>
            <select
              id="car-fuel-type"
              value={state.fuelType}
              onChange={(e) =>
                setState((prev) => ({
                  ...prev,
                  fuelType: e.target.value as CarFuelType,
                }))
              }
              className="w-full px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-slate-900 cursor-pointer"
            >
              <option value="petrol_self">Benzina Self ({formatEurPerLiter(mimit?.national.petrolSelf ?? latestWeekly?.petrol)})</option>
              <option value="diesel_self">Gasolio Self ({formatEurPerLiter(mimit?.national.dieselSelf ?? latestWeekly?.diesel)})</option>
              <option value="gpl">GPL Auto ({formatEurPerLiter(mimit?.national.gpl ?? latestWeekly?.gpl)})</option>
              <option value="petrol_servito">Benzina Servito ({formatEurPerLiter(mimit?.national.petrolServito)})</option>
              <option value="diesel_servito">Gasolio Servito ({formatEurPerLiter(mimit?.national.dieselServito)})</option>
              <option value="custom">Prezzo personalizzato (€/L)</option>
            </select>

            {state.fuelType === 'custom' ? (
              <div className="mt-2 relative">
                <input
                  type="number"
                  step={0.01}
                  min={0.3}
                  max={5}
                  value={state.customFuelPriceEurL}
                  onChange={(e) =>
                    setState((prev) => ({
                      ...prev,
                      customFuelPriceEurL: Number(e.target.value) || 1.75,
                    }))
                  }
                  className="w-full px-3 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-lg"
                />
                <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-slate-400 font-mono">
                  €/L
                </span>
              </div>
            ) : (
              <p className="text-[11px] text-slate-500 mt-1">
                Prezzo applicato: <strong className="font-mono tabular-nums text-slate-800">{formatEurPerLiter(resolvedFuel.price)}</strong>
              </p>
            )}
          </div>

          {/* Regione MIMIT */}
          <div>
            <label
              htmlFor="car-region-select"
              className="block text-xs font-semibold text-slate-800 mb-1.5"
            >
              Regione Distributori (MIMIT)
            </label>
            <select
              id="car-region-select"
              value={state.selectedRegion}
              onChange={(e) =>
                setState((prev) => ({ ...prev, selectedRegion: e.target.value }))
              }
              disabled={state.fuelType === 'custom' || state.fuelType === 'gpl'}
              className="w-full px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-slate-900 cursor-pointer disabled:opacity-50"
            >
              <option value="national">Media Nazionale Italia</option>
              {(mimit?.regions ?? []).map((reg) => (
                <option key={reg.region} value={reg.region}>
                  {reg.region} (B: {reg.petrolSelf?.toFixed(3).replace('.', ',')} · D: {reg.dieselSelf?.toFixed(3).replace('.', ',')} €)
                </option>
              ))}
            </select>
            <p className="text-[11px] text-slate-500 mt-1">
              Usa i prezzi medi reali della tua regione rilevati alle 08:00
            </p>
          </div>
        </div>
      </section>

      {/* Step 2: Interactive Maintenance & Tire Wear Calculator (Cost € every X km) */}
      <section
        id="simulatore-auto-manutenzione"
        aria-label="Calcolo tagliandi, pneumatici e manutenzione per chilometraggio"
        className="bg-white border border-slate-200 rounded-xl p-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-100">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              2. Tagliandi, Consumo Gomme e Manutenzione (Costo ogni X km)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Valori già precompilati con stime attendibili; puoi modificare liberamente la spesa e ogni quanti km effettui l&apos;intervento (es. <em>gomme 420 € ogni 50.000 km</em>)
            </p>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={state.includeMaintenance}
              onChange={(e) =>
                setState((prev) => ({
                  ...prev,
                  includeMaintenance: e.target.checked,
                }))
              }
              className="rounded border-slate-300 text-slate-900 focus:ring-slate-900"
            />
            <span>Includi manutenzione nel calcolo</span>
          </label>
        </div>

        <div className="divide-y divide-slate-100 mt-2">
          {state.maintenanceItems.map((item) => {
            const per100Km =
              state.includeMaintenance && item.enabled && item.intervalKm > 0
                ? (item.costEur / item.intervalKm) * 100
                : 0;
            const perYear =
              state.includeMaintenance && item.enabled && item.intervalKm > 0
                ? (state.annualKm / item.intervalKm) * item.costEur
                : 0;
            const perMonth = perYear / 12;

            return (
              <div
                key={item.id}
                className={`py-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center ${
                  !state.includeMaintenance || !item.enabled ? 'opacity-50' : ''
                }`}
              >
                {/* Checkbox + Label (5 cols) */}
                <div className="lg:col-span-5 flex items-start gap-3">
                  <input
                    type="checkbox"
                    checked={item.enabled}
                    disabled={!state.includeMaintenance}
                    onChange={(e) =>
                      handleUpdateMaintenanceItem(item.id, 'enabled', e.target.checked)
                    }
                    className="mt-1 rounded border-slate-300 text-slate-900 focus:ring-slate-900 cursor-pointer"
                  />
                  <div>
                    <div className="text-xs font-semibold text-slate-900">
                      {item.label}
                    </div>
                    <div className="text-[11px] text-slate-500">{item.description}</div>
                  </div>
                </div>

                {/* Cost € every X km inputs (4 cols) */}
                <div className="lg:col-span-4 grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">
                      Costo intervento (€)
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        min={0}
                        step={10}
                        disabled={!state.includeMaintenance || !item.enabled}
                        value={item.costEur}
                        onChange={(e) =>
                          handleUpdateMaintenanceItem(
                            item.id,
                            'costEur',
                            Math.max(0, Number(e.target.value) || 0)
                          )
                        }
                        className="w-full px-3 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-slate-900"
                      />
                      <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-slate-400 font-mono">
                        €
                      </span>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">
                      Frequenza (ogni km)
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        min={1000}
                        step={5000}
                        disabled={!state.includeMaintenance || !item.enabled}
                        value={item.intervalKm}
                        onChange={(e) =>
                          handleUpdateMaintenanceItem(
                            item.id,
                            'intervalKm',
                            Math.max(1000, Number(e.target.value) || 1000)
                          )
                        }
                        className="w-full px-3 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-slate-900"
                      />
                      <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-slate-400 font-mono">
                        km
                      </span>
                    </div>
                  </div>
                </div>

                {/* Computed impact for 100 km / month / year (3 cols) */}
                <div className="lg:col-span-3 flex items-center justify-between lg:justify-end gap-4 text-xs font-mono tabular-nums">
                  <div className="text-right">
                    <div className="text-[11px] text-slate-400">Per 100 km</div>
                    <div className="font-semibold text-slate-800">{formatEur(per100Km)}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] text-slate-400">Al mese</div>
                    <div className="font-semibold text-slate-800">{formatEur(perMonth)}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] text-slate-400">All&apos;anno</div>
                    <div className="font-bold text-slate-900">{formatEur(perYear)}</div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Optional Fixed Annual Costs (Bollo, RC Auto, Revisione) */}
        <div className="mt-4 pt-4 border-t border-slate-200">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={state.includeFixedAnnualCosts}
                onChange={(e) =>
                  setState((prev) => ({
                    ...prev,
                    includeFixedAnnualCosts: e.target.checked,
                  }))
                }
                className="rounded border-slate-300 text-slate-900 focus:ring-slate-900"
              />
              <ShieldCheck className="w-4 h-4 text-slate-600" aria-hidden="true" />
              <span>
                Aggiungi anche Bollo, Assicurazione RC e Revisione (opzionale per costo totale di possesso)
              </span>
            </label>

            {state.includeFixedAnnualCosts && (
              <span className="text-xs font-mono tabular-nums font-semibold text-slate-800">
                Totale costi fissi: {formatEur(summary.fixedAnnual)}/anno ({formatEur(summary.fixedMonthly)}/mese)
              </span>
            )}
          </div>

          {state.includeFixedAnnualCosts && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-4">
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">
                  Bollo Auto Annuo (€/anno)
                </label>
                <input
                  type="number"
                  min={0}
                  step={10}
                  value={state.bolloAnnualEur}
                  onChange={(e) =>
                    setState((prev) => ({
                      ...prev,
                      bolloAnnualEur: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="w-full px-3 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">
                  Assicurazione RC Auto (€/anno)
                </label>
                <input
                  type="number"
                  min={0}
                  step={20}
                  value={state.insuranceAnnualEur}
                  onChange={(e) =>
                    setState((prev) => ({
                      ...prev,
                      insuranceAnnualEur: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="w-full px-3 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">
                  Revisione Ministeriale (€ ogni 2 anni)
                </label>
                <input
                  type="number"
                  min={0}
                  step={5}
                  value={state.revisionBiennialEur}
                  onChange={(e) =>
                    setState((prev) => ({
                      ...prev,
                      revisionBiennialEur: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="w-full px-3 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-lg"
                />
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Step 3: Side-by-Side Comparison Table (Solo Carburante vs Completo) & Visual Chart */}
      <section
        id="simulatore-auto-riepilogo"
        aria-label="Riepilogo spesa per 100 km, mensile e annua"
        className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch"
      >
        {/* Left 6 cols: Complete Breakdown Table across 100 km, Mese, Anno */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-100">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">
                  Tabella Riepilogativa: 100 km, Mese e Anno
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Confronto tra spesa per <strong>Solo Carburante</strong> e <strong>Costo Completo Auto</strong>
                </p>
              </div>
              <Settings2 className="w-5 h-5 text-slate-400 shrink-0" aria-hidden="true" />
            </div>

            <div className="overflow-x-auto mt-3">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-600 font-semibold">
                    <th className="py-2.5 pr-3">Voce di costo</th>
                    <th className="py-2.5 px-2 text-right whitespace-nowrap">Ogni 100 km</th>
                    <th className="py-2.5 px-2 text-right whitespace-nowrap">Al Mese</th>
                    <th className="py-2.5 pl-2 text-right whitespace-nowrap">
                      All&apos;Anno ({(summary.annualKm / 1000).toFixed(1)}k km)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  <tr className="bg-sky-50/50 font-semibold">
                    <td className="py-2.5 pr-3 text-sky-950">
                      Solo Carburante ({summary.fuelLabel})
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-sky-950">
                      {formatEur(summary.fuelPer100Km)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-sky-950">
                      {formatEur(summary.fuelMonthly)}
                    </td>
                    <td className="py-2.5 pl-2 text-right font-mono tabular-nums text-sky-950">
                      {formatEur(summary.fuelAnnual)}
                    </td>
                  </tr>

                  {summary.maintenanceBreakdown.map((m) => (
                    <tr key={m.id}>
                      <td className="py-2 pr-3 text-slate-600">
                        {m.label}{' '}
                        <span className="text-[11px] text-slate-400 font-mono">
                          ({m.costEur}€ / {(m.intervalKm / 1000).toFixed(0)}k km)
                        </span>
                      </td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-700">
                        {formatEur(m.per100Km)}
                      </td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-700">
                        {formatEur(m.monthly)}
                      </td>
                      <td className="py-2 pl-2 text-right font-mono tabular-nums text-slate-800">
                        {formatEur(m.annual)}
                      </td>
                    </tr>
                  ))}

                  <tr className="bg-amber-50/50 font-semibold">
                    <td className="py-2.5 pr-3 text-amber-950">
                      Subtotale Manutenzione &amp; Gomme
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-amber-950">
                      {formatEur(summary.maintenancePer100Km)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-amber-950">
                      {formatEur(summary.maintenanceMonthly)}
                    </td>
                    <td className="py-2.5 pl-2 text-right font-mono tabular-nums text-amber-950">
                      {formatEur(summary.maintenanceAnnual)}
                    </td>
                  </tr>

                  {state.includeFixedAnnualCosts && (
                    <tr>
                      <td className="py-2 pr-3 text-slate-600">
                        Bollo + Assicurazione RC + Revisione
                      </td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-700">
                        {formatEur(summary.fixedPer100Km)}
                      </td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-700">
                        {formatEur(summary.fixedMonthly)}
                      </td>
                      <td className="py-2 pl-2 text-right font-mono tabular-nums text-slate-800">
                        {formatEur(summary.fixedAnnual)}
                      </td>
                    </tr>
                  )}

                  <tr className="border-t-2 border-slate-300 font-bold text-sm">
                    <td className="py-3 pr-3 text-slate-900">
                      TOTALE COMPLESSIVO AUTO
                    </td>
                    <td className="py-3 px-2 text-right font-mono tabular-nums text-slate-900">
                      {formatEur(summary.totalPer100Km)}
                    </td>
                    <td className="py-3 px-2 text-right font-mono tabular-nums text-slate-900">
                      {formatEur(summary.totalMonthly)}
                    </td>
                    <td className="py-3 pl-2 text-right font-mono tabular-nums text-slate-900">
                      {formatEur(summary.totalAnnual)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
              Incidenza manutenzione sul totale:
            </span>
            <strong className="font-mono tabular-nums text-slate-900">
              {summary.totalAnnual > 0
                ? `${Math.round((summary.maintenanceAnnual / summary.totalAnnual) * 100)}% della spesa annua`
                : '0%'}
            </strong>
          </div>
        </div>

        {/* Right 6 cols: Visual Stacked Bar Chart Comparing Fuel vs Maintenance across Fuel Types */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Confronto Annuo: Carburante vs Manutenzione (€/anno)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              La tua configurazione confrontata con Benzina, Gasolio e GPL sui tuoi{' '}
              {summary.annualKm.toLocaleString('it-IT')} km/anno
            </p>
          </div>

          <div className="h-[310px] w-full mt-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={fuelComparisonChartData}
                margin={{ top: 12, right: 12, left: 4, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 11, fill: '#334155' }}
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
                  dataKey="carburante"
                  name="Spesa Carburante"
                  stackId="a"
                  fill="#0284C7"
                  maxBarSize={48}
                />
                <Bar
                  dataKey="manutenzione"
                  name="Tagliandi, Gomme e Freni"
                  stackId="a"
                  fill="#D97706"
                  radius={state.includeFixedAnnualCosts ? [0, 0, 0, 0] : [4, 4, 0, 0]}
                  maxBarSize={48}
                />
                {state.includeFixedAnnualCosts && (
                  <Bar
                    dataKey="costiFissi"
                    name="Bollo, RC e Revisione"
                    stackId="a"
                    fill="#64748B"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={48}
                  />
                )}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>
    </div>
  );
}
