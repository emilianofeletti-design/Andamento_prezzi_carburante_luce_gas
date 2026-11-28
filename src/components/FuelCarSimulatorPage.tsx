import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  Car,
  Check,
  FileText,
  Fuel,
  Gauge,
  Info,
  Plus,
  RefreshCw,
  RotateCcw,
  Settings2,
  ShieldCheck,
  Trash2,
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
import { NumericInput } from './NumericInput.tsx';

export type CarFuelType =
  | 'petrol_self'
  | 'diesel_self'
  | 'gpl'
  | 'petrol_servito'
  | 'diesel_servito'
  | 'custom';

export interface MaintenanceIntervalItem {
  id: string;
  label: string;
  shortLabel: string;
  description: string;
  costEur: number;
  intervalKm: number;
  enabled: boolean;
}

export interface SecondCarComparisonConfig {
  enabled: boolean;
  name: string;
  segmentId: string;
  fuelType: CarFuelType;
  customFuelPriceEurL: number;
  kmPerLiter: number;
  tagliandoCost: number;
  tagliandoKm: number;
  tiresCost: number;
  tiresKm: number;
  brakesExtraPer100Km: number;
  bolloAnnualEur: number;
  insuranceAnnualEur: number;
}

export interface CarSimulatorState {
  carName: string;
  carSegmentId: string;
  fuelType: CarFuelType;
  selectedRegion: string; // 'national' or region name from MIMIT
  customFuelPriceEurL: number;
  annualKm: number;
  kmPerLiter: number; // e.g. 16.5 km/L (100 / kmPerLiter = L/100km)
  includeMaintenance: boolean;
  maintenanceItems: MaintenanceIntervalItem[];
  // Bollo & Fixed Annual Costs (separated so Bollo is always clear and active by default)
  includeBollo: boolean;
  bolloPowerKw: number;
  bolloAnnualEur: number;
  includeInsuranceAndRevision: boolean;
  insuranceAnnualEur: number;
  revisionBiennialEur: number;
  // Optional 2nd car comparison
  secondCar: SecondCarComparisonConfig;
}

export interface ComputedCarCostSummary {
  carName: string;
  fuelPriceEurL: number;
  fuelLabel: string;
  annualKm: number;
  monthlyKm: number;
  dailyKm: number;
  kmPerLiter: number;
  litersPer100Km: number;
  monthlyLiters: number;
  annualLiters: number;
  fullTank50LCost: number;
  tanks50LPerMonth: number;
  tanks50LPerYear: number;
  // Fuel only
  fuelPer100Km: number;
  fuelPerKm: number;
  fuelDaily: number;
  fuelMonthly: number;
  fuelAnnual: number;
  // Maintenance (km-based: tagliandi, gomme, freni, straordinaria)
  maintenancePer100Km: number;
  maintenanceMonthly: number;
  maintenanceAnnual: number;
  maintenanceBreakdown: Array<{
    id: string;
    label: string;
    shortLabel: string;
    costEur: number;
    intervalKm: number;
    everyMonths: number;
    everyYears: number;
    per100Km: number;
    monthly: number;
    annual: number;
  }>;
  // Bollo + Fixed annual (Bollo, RC Auto, Revisione)
  bolloPer100Km: number;
  bolloMonthly: number;
  bolloAnnual: number;
  otherFixedPer100Km: number;
  otherFixedMonthly: number;
  otherFixedAnnual: number;
  fixedPer100Km: number;
  fixedMonthly: number;
  fixedAnnual: number;
  // Non-fuel expenses combined (Manutenzione + Bollo + Fissi)
  expensesPer100Km: number;
  expensesMonthly: number;
  expensesAnnual: number;
  // Grand Totals (Carburante + Tagliandi/Gomme + Bollo/Fissi)
  totalPer100Km: number;
  totalPerKm: number;
  totalDaily: number;
  totalMonthly: number;
  totalAnnual: number;
  totalFiveYears: number;
}

interface FuelCarSimulatorPageProps {
  latestWeekly: WeeklyFuelPoint | null;
  mimit: MimitDailyResponse | null;
  loading: boolean;
  onRefresh: () => void;
  onComputedSummaryChange?: (summary: ComputedCarCostSummary) => void;
}

const STORAGE_KEY_CAR_SIM = 'osservatorio_car_fuel_simulator_v2';

interface CarSegmentPreset {
  id: string;
  label: string;
  subtitle: string;
  defaultFuelType: CarFuelType;
  kmPerLiter: number;
  powerKw: number;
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
    subtitle: 'Es. Panda, Ypsilon, Clio · ~18,5 km/L · 51 kW',
    defaultFuelType: 'petrol_self',
    kmPerLiter: 18.5,
    powerKw: 51,
    tagliandoCost: 210,
    tagliandoKm: 15000,
    tiresCost: 340,
    tiresKm: 45000,
    brakesCost: 180,
    brakesKm: 45000,
    extraMaintCost: 380,
    extraMaintKm: 80000,
    bolloEur: 132,
    insuranceEur: 480,
  },
  {
    id: 'compact',
    label: 'Berlina / Compatta Media',
    subtitle: 'Es. Golf, Tipo, Focus · ~16,5 km/L · 85 kW',
    defaultFuelType: 'petrol_self',
    kmPerLiter: 16.5,
    powerKw: 85,
    tagliandoCost: 270,
    tagliandoKm: 15000,
    tiresCost: 420,
    tiresKm: 50000,
    brakesCost: 240,
    brakesKm: 45000,
    extraMaintCost: 480,
    extraMaintKm: 85000,
    bolloEur: 219,
    insuranceEur: 560,
  },
  {
    id: 'suv_diesel',
    label: 'SUV / Crossover Diesel',
    subtitle: 'Es. Tiguan, Tonale, Qashqai · ~17,5 km/L · 110 kW',
    defaultFuelType: 'diesel_self',
    kmPerLiter: 17.5,
    powerKw: 110,
    tagliandoCost: 330,
    tagliandoKm: 20000,
    tiresCost: 560,
    tiresKm: 45000,
    brakesCost: 310,
    brakesKm: 40000,
    extraMaintCost: 620,
    extraMaintKm: 90000,
    bolloEur: 297,
    insuranceEur: 680,
  },
  {
    id: 'gpl_commuter',
    label: 'Auto a GPL Pendolare',
    subtitle: 'Es. Duster, Sandero, Captur GPL · ~13,5 km/L · 74 kW',
    defaultFuelType: 'gpl',
    kmPerLiter: 13.5,
    powerKw: 74,
    tagliandoCost: 250,
    tagliandoKm: 15000,
    tiresCost: 380,
    tiresKm: 45000,
    brakesCost: 200,
    brakesKm: 45000,
    extraMaintCost: 420,
    extraMaintKm: 80000,
    bolloEur: 191,
    insuranceEur: 520,
  },
  {
    id: 'full_hybrid',
    label: 'Ibrida Full Hybrid',
    subtitle: 'Es. Yaris/Corolla Cross Hybrid · ~22,5 km/L · 85 kW',
    defaultFuelType: 'petrol_self',
    kmPerLiter: 22.5,
    powerKw: 85,
    tagliandoCost: 260,
    tagliandoKm: 15000,
    tiresCost: 420,
    tiresKm: 50000,
    brakesCost: 220,
    brakesKm: 65000,
    extraMaintCost: 400,
    extraMaintKm: 90000,
    bolloEur: 219,
    insuranceEur: 540,
  },
];

const MILEAGE_PRESETS = [
  { km: 8000, label: '8.000 km/anno (Città)' },
  { km: 12000, label: '12.000 km/anno (Media IT)' },
  { km: 15000, label: '15.000 km/anno (Standard)' },
  { km: 25000, label: '25.000 km/anno (Pendolare)' },
] as const;

/** Calcolo tariffa standard nazionale Bollo Auto (Euro 4/5/6: 2,58 €/kW fino a 100 kW + 3,87 €/kW oltre 100 kW) */
function estimateBolloFromKw(kw: number): number {
  const safeKw = Math.max(0, kw);
  if (safeKw <= 100) {
    return Math.round(safeKw * 2.58);
  }
  return Math.round(100 * 2.58 + (safeKw - 100) * 3.87);
}

function buildDefaultMaintenanceItems(preset: CarSegmentPreset): MaintenanceIntervalItem[] {
  return [
    {
      id: 'tagliando',
      label: 'Tagliando ordinario (olio, filtri, controlli)',
      shortLabel: 'Tagliando ordinario',
      description: 'Manutenzione periodica programmata',
      costEur: preset.tagliandoCost,
      intervalKm: preset.tagliandoKm,
      enabled: true,
    },
    {
      id: 'tires',
      label: 'Pneumatici (treno 4 gomme + montaggio)',
      shortLabel: 'Consumo Gomme',
      description: 'Sostituzione per usura battistrada e convergenza',
      costEur: preset.tiresCost,
      intervalKm: preset.tiresKm,
      enabled: true,
    },
    {
      id: 'brakes',
      label: 'Freni (pastiglie e dischi)',
      shortLabel: 'Pastiglie e Dischi Freni',
      description: 'Materiale d’attrito impianto frenante',
      costEur: preset.brakesCost,
      intervalKm: preset.brakesKm,
      enabled: true,
    },
    {
      id: 'extra',
      label: 'Batteria, cinghia/distribuzione e imprevisti',
      shortLabel: 'Distribuzione / Straordinaria',
      description: 'Componenti a lunga percorrenza (batteria 12V, cinghia, candele/ammortizzatori)',
      costEur: preset.extraMaintCost,
      intervalKm: preset.extraMaintKm,
      enabled: true,
    },
  ];
}

function buildDefaultSecondCar(): SecondCarComparisonConfig {
  const gplPreset = CAR_SEGMENT_PRESETS[3]; // Auto GPL Pendolare
  return {
    enabled: false,
    name: '2ª Auto (es. Auto a GPL)',
    segmentId: gplPreset.id,
    fuelType: gplPreset.defaultFuelType,
    customFuelPriceEurL: 0.72,
    kmPerLiter: gplPreset.kmPerLiter,
    tagliandoCost: gplPreset.tagliandoCost,
    tagliandoKm: gplPreset.tagliandoKm,
    tiresCost: gplPreset.tiresCost,
    tiresKm: gplPreset.tiresKm,
    brakesExtraPer100Km: Number(
      (((gplPreset.brakesCost / gplPreset.brakesKm) + (gplPreset.extraMaintCost / gplPreset.extraMaintKm)) * 100).toFixed(2)
    ),
    bolloAnnualEur: gplPreset.bolloEur,
    insuranceAnnualEur: gplPreset.insuranceEur,
  };
}

function getInitialCarState(): CarSimulatorState {
  const defaultPreset = CAR_SEGMENT_PRESETS[1]; // Berlina / Compatta Media
  const defaultSecondCar = buildDefaultSecondCar();

  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY_CAR_SIM);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<CarSimulatorState>;
        if (parsed && typeof parsed.annualKm === 'number' && Array.isArray(parsed.maintenanceItems)) {
          return {
            carName: parsed.carName ?? 'La mia Auto (1ª Auto)',
            carSegmentId: parsed.carSegmentId ?? defaultPreset.id,
            fuelType: parsed.fuelType ?? 'petrol_self',
            selectedRegion: parsed.selectedRegion ?? 'national',
            customFuelPriceEurL: parsed.customFuelPriceEurL ?? 1.75,
            annualKm: parsed.annualKm,
            kmPerLiter: parsed.kmPerLiter ?? defaultPreset.kmPerLiter,
            includeMaintenance: parsed.includeMaintenance ?? true,
            maintenanceItems: parsed.maintenanceItems.map((it) => ({
              ...it,
              shortLabel: it.shortLabel ?? it.label.split('(')[0].trim(),
            })),
            includeBollo: parsed.includeBollo ?? true,
            bolloPowerKw: parsed.bolloPowerKw ?? defaultPreset.powerKw,
            bolloAnnualEur: parsed.bolloAnnualEur ?? defaultPreset.bolloEur,
            includeInsuranceAndRevision: parsed.includeInsuranceAndRevision ?? false,
            insuranceAnnualEur: parsed.insuranceAnnualEur ?? defaultPreset.insuranceEur,
            revisionBiennialEur: parsed.revisionBiennialEur ?? 79,
            secondCar: parsed.secondCar ?? defaultSecondCar,
          };
        }
      }
    } catch {
      // Ignore storage error
    }
  }

  return {
    carName: 'La mia Auto (1ª Auto)',
    carSegmentId: defaultPreset.id,
    fuelType: defaultPreset.defaultFuelType,
    selectedRegion: 'national',
    customFuelPriceEurL: 1.75,
    annualKm: 15000,
    kmPerLiter: defaultPreset.kmPerLiter,
    includeMaintenance: true,
    maintenanceItems: buildDefaultMaintenanceItems(defaultPreset),
    includeBollo: true,
    bolloPowerKw: defaultPreset.powerKw,
    bolloAnnualEur: defaultPreset.bolloEur,
    includeInsuranceAndRevision: false,
    insuranceAnnualEur: defaultPreset.insuranceEur,
    revisionBiennialEur: 79,
    secondCar: defaultSecondCar,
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

  // Resolve official fuel prices based on selected region
  const officialPrices = useMemo(() => {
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

    const resolveForType = (type: CarFuelType, customPrice: number) => {
      switch (type) {
        case 'petrol_self':
          return { price: petrolSelf, label: `Benzina Self${regionSuffix}` };
        case 'diesel_self':
          return { price: dieselSelf, label: `Gasolio Self${regionSuffix}` };
        case 'gpl':
          return { price: gpl, label: 'GPL Auto (Media MIMIT)' };
        case 'petrol_servito':
          return { price: petrolServito, label: `Benzina Servito${regionSuffix}` };
        case 'diesel_servito':
          return { price: dieselServito, label: `Gasolio Servito${regionSuffix}` };
        case 'custom':
          return { price: Math.max(0.1, customPrice), label: 'Prezzo Personalizzato' };
      }
    };

    return {
      petrolSelf,
      dieselSelf,
      petrolServito,
      dieselServito,
      gpl,
      regionSuffix,
      resolveForType,
    };
  }, [state.selectedRegion, mimit, latestWeekly]);

  const resolvedFuel = useMemo(
    () => officialPrices.resolveForType(state.fuelType, state.customFuelPriceEurL),
    [officialPrices, state.fuelType, state.customFuelPriceEurL]
  );

  const summary = useMemo<ComputedCarCostSummary>(() => {
    const safeKmPerLiter = Math.max(1, state.kmPerLiter);
    const litersPer100Km = 100 / safeKmPerLiter;
    const annualKm = Math.max(0, state.annualKm);
    const monthlyKm = annualKm / 12;
    const dailyKm = annualKm / 365;
    const annualLiters = (annualKm / 100) * litersPer100Km;
    const monthlyLiters = annualLiters / 12;

    const fullTank50LCost = 50 * resolvedFuel.price;
    const tanks50LPerYear = annualLiters / 50;
    const tanks50LPerMonth = tanks50LPerYear / 12;

    const fuelPer100Km = litersPer100Km * resolvedFuel.price;
    const fuelPerKm = fuelPer100Km / 100;
    const fuelAnnual = annualLiters * resolvedFuel.price;
    const fuelMonthly = fuelAnnual / 12;
    const fuelDaily = fuelAnnual / 365;

    const maintenanceBreakdown = state.maintenanceItems
      .filter((item) => state.includeMaintenance && item.enabled && item.intervalKm > 0)
      .map((item) => {
        const per100Km = (item.costEur / item.intervalKm) * 100;
        const annual = (annualKm / item.intervalKm) * item.costEur;
        const monthly = annual / 12;
        const everyYears = annualKm > 0 ? item.intervalKm / annualKm : 0;
        const everyMonths = everyYears * 12;
        return {
          id: item.id,
          label: item.label,
          shortLabel: item.shortLabel ?? item.label.split('(')[0].trim(),
          costEur: item.costEur,
          intervalKm: item.intervalKm,
          everyMonths: Number(everyMonths.toFixed(1)),
          everyYears: Number(everyYears.toFixed(1)),
          per100Km: Number(per100Km.toFixed(2)),
          monthly: Number(monthly.toFixed(2)),
          annual: Number(annual.toFixed(2)),
        };
      });

    const maintenancePer100Km = maintenanceBreakdown.reduce(
      (acc, cur) => acc + (cur.costEur / cur.intervalKm) * 100,
      0
    );
    const maintenanceAnnual = maintenanceBreakdown.reduce(
      (acc, cur) => acc + (annualKm / cur.intervalKm) * cur.costEur,
      0
    );
    const maintenanceMonthly = maintenanceAnnual / 12;

    const bolloAnnual = state.includeBollo ? Math.max(0, state.bolloAnnualEur) : 0;
    const bolloMonthly = bolloAnnual / 12;
    const bolloPer100Km = annualKm > 0 ? (bolloAnnual / annualKm) * 100 : 0;

    const otherFixedAnnual = state.includeInsuranceAndRevision
      ? Math.max(0, state.insuranceAnnualEur) + Math.max(0, state.revisionBiennialEur) / 2
      : 0;
    const otherFixedMonthly = otherFixedAnnual / 12;
    const otherFixedPer100Km = annualKm > 0 ? (otherFixedAnnual / annualKm) * 100 : 0;

    const fixedAnnual = bolloAnnual + otherFixedAnnual;
    const fixedMonthly = fixedAnnual / 12;
    const fixedPer100Km = bolloPer100Km + otherFixedPer100Km;

    const expensesPer100Km = maintenancePer100Km + fixedPer100Km;
    const expensesMonthly = maintenanceMonthly + fixedMonthly;
    const expensesAnnual = maintenanceAnnual + fixedAnnual;

    const totalPer100Km = fuelPer100Km + expensesPer100Km;
    const totalPerKm = totalPer100Km / 100;
    const totalAnnual = fuelAnnual + expensesAnnual;
    const totalMonthly = totalAnnual / 12;
    const totalDaily = totalAnnual / 365;
    const totalFiveYears = totalAnnual * 5;

    return {
      carName: state.carName || '1ª Auto',
      fuelPriceEurL: resolvedFuel.price,
      fuelLabel: resolvedFuel.label,
      annualKm,
      monthlyKm: Math.round(monthlyKm),
      dailyKm: Number(dailyKm.toFixed(1)),
      kmPerLiter: safeKmPerLiter,
      litersPer100Km: Number(litersPer100Km.toFixed(2)),
      monthlyLiters: Number(monthlyLiters.toFixed(1)),
      annualLiters: Number(annualLiters.toFixed(1)),
      fullTank50LCost: Number(fullTank50LCost.toFixed(2)),
      tanks50LPerMonth: Number(tanks50LPerMonth.toFixed(1)),
      tanks50LPerYear: Number(tanks50LPerYear.toFixed(1)),
      fuelPer100Km: Number(fuelPer100Km.toFixed(2)),
      fuelPerKm: Number(fuelPerKm.toFixed(3)),
      fuelDaily: Number(fuelDaily.toFixed(2)),
      fuelMonthly: Number(fuelMonthly.toFixed(2)),
      fuelAnnual: Number(fuelAnnual.toFixed(2)),
      maintenancePer100Km: Number(maintenancePer100Km.toFixed(2)),
      maintenanceMonthly: Number(maintenanceMonthly.toFixed(2)),
      maintenanceAnnual: Number(maintenanceAnnual.toFixed(2)),
      maintenanceBreakdown,
      bolloPer100Km: Number(bolloPer100Km.toFixed(2)),
      bolloMonthly: Number(bolloMonthly.toFixed(2)),
      bolloAnnual: Number(bolloAnnual.toFixed(2)),
      otherFixedPer100Km: Number(otherFixedPer100Km.toFixed(2)),
      otherFixedMonthly: Number(otherFixedMonthly.toFixed(2)),
      otherFixedAnnual: Number(otherFixedAnnual.toFixed(2)),
      fixedPer100Km: Number(fixedPer100Km.toFixed(2)),
      fixedMonthly: Number(fixedMonthly.toFixed(2)),
      fixedAnnual: Number(fixedAnnual.toFixed(2)),
      expensesPer100Km: Number(expensesPer100Km.toFixed(2)),
      expensesMonthly: Number(expensesMonthly.toFixed(2)),
      expensesAnnual: Number(expensesAnnual.toFixed(2)),
      totalPer100Km: Number(totalPer100Km.toFixed(2)),
      totalPerKm: Number(totalPerKm.toFixed(3)),
      totalDaily: Number(totalDaily.toFixed(2)),
      totalMonthly: Number(totalMonthly.toFixed(2)),
      totalAnnual: Number(totalAnnual.toFixed(2)),
      totalFiveYears: Number(totalFiveYears.toFixed(2)),
    };
  }, [state, resolvedFuel]);

  // Compute optional 2nd Car summary on the same annualKm
  const secondCarSummary = useMemo(() => {
    const sc = state.secondCar;
    const fuelResolved = officialPrices.resolveForType(sc.fuelType, sc.customFuelPriceEurL);
    const safeKmL = Math.max(1, sc.kmPerLiter);
    const liters100 = 100 / safeKmL;
    const annualKm = Math.max(0, state.annualKm);

    const fuelPer100Km = liters100 * fuelResolved.price;
    const fuelAnnual = (annualKm / 100) * fuelPer100Km;
    const fuelMonthly = fuelAnnual / 12;

    const tagliandoPer100 = sc.tagliandoKm > 0 ? (sc.tagliandoCost / sc.tagliandoKm) * 100 : 0;
    const tiresPer100 = sc.tiresKm > 0 ? (sc.tiresCost / sc.tiresKm) * 100 : 0;
    const maintPer100Km = state.includeMaintenance
      ? tagliandoPer100 + tiresPer100 + Math.max(0, sc.brakesExtraPer100Km)
      : 0;
    const maintAnnual = (annualKm / 100) * maintPer100Km;
    const maintMonthly = maintAnnual / 12;

    const bolloAnnual = state.includeBollo ? Math.max(0, sc.bolloAnnualEur) : 0;
    const otherFixedAnnual = state.includeInsuranceAndRevision
      ? Math.max(0, sc.insuranceAnnualEur) + Math.max(0, state.revisionBiennialEur) / 2
      : 0;
    const fixedAnnual = bolloAnnual + otherFixedAnnual;
    const fixedMonthly = fixedAnnual / 12;
    const fixedPer100Km = annualKm > 0 ? (fixedAnnual / annualKm) * 100 : 0;

    const totalPer100Km = fuelPer100Km + maintPer100Km + fixedPer100Km;
    const totalAnnual = fuelAnnual + maintAnnual + fixedAnnual;
    const totalMonthly = totalAnnual / 12;

    return {
      name: sc.name || '2ª Auto',
      fuelLabel: fuelResolved.label,
      fuelPriceEurL: fuelResolved.price,
      litersPer100Km: Number(liters100.toFixed(2)),
      fuelPer100Km: Number(fuelPer100Km.toFixed(2)),
      fuelMonthly: Number(fuelMonthly.toFixed(2)),
      fuelAnnual: Number(fuelAnnual.toFixed(2)),
      maintPer100Km: Number(maintPer100Km.toFixed(2)),
      maintMonthly: Number(maintMonthly.toFixed(2)),
      maintAnnual: Number(maintAnnual.toFixed(2)),
      fixedPer100Km: Number(fixedPer100Km.toFixed(2)),
      fixedMonthly: Number(fixedMonthly.toFixed(2)),
      fixedAnnual: Number(fixedAnnual.toFixed(2)),
      totalPer100Km: Number(totalPer100Km.toFixed(2)),
      totalMonthly: Number(totalMonthly.toFixed(2)),
      totalAnnual: Number(totalAnnual.toFixed(2)),
    };
  }, [
    state.secondCar,
    state.annualKm,
    state.includeMaintenance,
    state.includeBollo,
    state.includeInsuranceAndRevision,
    state.revisionBiennialEur,
    officialPrices,
  ]);

  useEffect(() => {
    onComputedSummaryChange?.(summary);
  }, [summary, onComputedSummaryChange]);

  // Comparison chart data across fuel types (and 2nd car if enabled)
  const fuelComparisonChartData = useMemo(() => {
    const { petrolSelf, dieselSelf, gpl } = officialPrices;
    const kmFactor = state.annualKm / 100;
    const liters100 = 100 / Math.max(1, state.kmPerLiter);

    const rows = [
      {
        name: state.carName || '1ª Auto (Attuale)',
        carburante: summary.fuelAnnual,
        manutenzione: summary.maintenanceAnnual,
        bolloEFissi: summary.fixedAnnual,
      },
    ];

    if (state.secondCar.enabled) {
      rows.push({
        name: secondCarSummary.name,
        carburante: secondCarSummary.fuelAnnual,
        manutenzione: secondCarSummary.maintAnnual,
        bolloEFissi: secondCarSummary.fixedAnnual,
      });
    }

    rows.push(
      {
        name: 'Stessa auto Benzina',
        carburante: Number((liters100 * petrolSelf * kmFactor).toFixed(2)),
        manutenzione: summary.maintenanceAnnual,
        bolloEFissi: summary.fixedAnnual,
      },
      {
        name: 'Equiv. Gasolio (+15% km/L)',
        carburante: Number(((100 / (state.kmPerLiter * 1.15)) * dieselSelf * kmFactor).toFixed(2)),
        manutenzione: Number((summary.maintenanceAnnual * 1.05).toFixed(2)),
        bolloEFissi: summary.fixedAnnual,
      },
      {
        name: 'Equiv. GPL (-18% km/L)',
        carburante: Number(((100 / (state.kmPerLiter * 0.82)) * gpl * kmFactor).toFixed(2)),
        manutenzione: Number((summary.maintenanceAnnual * 1.04).toFixed(2)),
        bolloEFissi: summary.fixedAnnual,
      }
    );
    return rows;
  }, [officialPrices, state.annualKm, state.kmPerLiter, state.carName, state.secondCar.enabled, summary, secondCarSummary]);

  const handleApplySegmentPreset = (preset: CarSegmentPreset) => {
    setState((prev) => ({
      ...prev,
      carSegmentId: preset.id,
      fuelType: preset.defaultFuelType,
      kmPerLiter: preset.kmPerLiter,
      maintenanceItems: buildDefaultMaintenanceItems(preset),
      bolloPowerKw: preset.powerKw,
      bolloAnnualEur: preset.bolloEur,
      insuranceAnnualEur: preset.insuranceEur,
    }));
  };

  const handleApplySecondCarPreset = (preset: CarSegmentPreset) => {
    setState((prev) => ({
      ...prev,
      secondCar: {
        ...prev.secondCar,
        name: `2ª Auto (${preset.label})`,
        segmentId: preset.id,
        fuelType: preset.defaultFuelType,
        kmPerLiter: preset.kmPerLiter,
        tagliandoCost: preset.tagliandoCost,
        tagliandoKm: preset.tagliandoKm,
        tiresCost: preset.tiresCost,
        tiresKm: preset.tiresKm,
        brakesExtraPer100Km: Number(
          (((preset.brakesCost / preset.brakesKm) + (preset.extraMaintCost / preset.extraMaintKm)) * 100).toFixed(2)
        ),
        bolloAnnualEur: preset.bolloEur,
        insuranceAnnualEur: preset.insuranceEur,
      },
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
      carName: 'La mia Auto (1ª Auto)',
      carSegmentId: defaultPreset.id,
      fuelType: defaultPreset.defaultFuelType,
      selectedRegion: 'national',
      customFuelPriceEurL: 1.75,
      annualKm: 15000,
      kmPerLiter: defaultPreset.kmPerLiter,
      includeMaintenance: true,
      maintenanceItems: buildDefaultMaintenanceItems(defaultPreset),
      includeBollo: true,
      bolloPowerKw: defaultPreset.powerKw,
      bolloAnnualEur: defaultPreset.bolloEur,
      includeInsuranceAndRevision: false,
      insuranceAnnualEur: defaultPreset.insuranceEur,
      revisionBiennialEur: 79,
      secondCar: buildDefaultSecondCar(),
    });
  };

  const litersPer100Input = Number((100 / Math.max(1, state.kmPerLiter)).toFixed(1));
  const tagliandoItem = summary.maintenanceBreakdown.find((i) => i.id === 'tagliando');
  const tiresItem = summary.maintenanceBreakdown.find((i) => i.id === 'tires');

  return (
    <div className="space-y-8">
      {/* Editorial 2-Column Hero Split */}
      <section
        id="simulatore-auto-panoramica"
        className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch"
      >
        <div className="lg:col-span-7 bg-gradient-to-br from-blue-50/50 via-white to-amber-50/30 border border-slate-200 border-l-4 border-l-blue-600 rounded-xl p-6 sm:p-8 flex flex-col justify-between gap-6 shadow-2xs">
          <div>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-blue-800">
              <span>Prezzi MIMIT &amp; MASE auto-aggiornati</span>
              <span aria-hidden="true">·</span>
              <span>
                {resolvedFuel.label}: {formatEurPerLiter(resolvedFuel.price)}
              </span>
              {mimit && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums text-slate-500">
                    Rilevazione {formatItDate(mimit.extractedDate)}
                  </span>
                </>
              )}
            </div>

            <h1 className="mt-3 text-2xl sm:text-4xl font-bold tracking-tight text-slate-900 text-balance leading-[1.12]">
              Simulatore Spesa Auto: 100 km, Mese, Anno, Tagliandi, Gomme e Bollo
            </h1>

            <p className="mt-3 text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl">
              Visualizza subito sia la spesa per <strong>100 km Solo Carburante</strong> sia la <strong>Spesa per 100 km Totale (Carburante + Tagliandi, Gomme, Freni e Bollo)</strong>, con il dettaglio di quanto spendi o devi mettere da parte <strong>ogni mese</strong> e <strong>ogni anno</strong> e la possibilità opzionale di confrontare una <strong>2ª Auto</strong>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() =>
                setState((prev) => ({
                  ...prev,
                  secondCar: {
                    ...prev.secondCar,
                    enabled: !prev.secondCar.enabled,
                  },
                }))
              }
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer shadow-xs ${
                state.secondCar.enabled
                  ? 'bg-gradient-to-r from-indigo-600 to-blue-700 text-white hover:from-indigo-700 hover:to-blue-800 shadow-blue-600/20'
                  : 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white hover:from-blue-700 hover:to-indigo-700 shadow-blue-600/20'
              }`}
            >
              {state.secondCar.enabled ? (
                <>
                  <ArrowRightLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  Confronto 2ª Auto attivo (Clicca per nascondere)
                </>
              ) : (
                <>
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  Confronta con una 2ª Auto (opzionale)
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-blue-900 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100/80 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-blue-700 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              Aggiorna prezzi carburante
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Ripristina valori medi
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 flex">
          <EditorialImage
            src={heroFuelImg}
            alt="Stazione di servizio moderna al tramonto"
            kicker="Costo chilometrico reale"
            caption="Carburante ufficiale MIMIT/MASE + tagliandi, usura gomme, freni e bollo"
            className="w-full min-h-[220px] lg:h-full"
          />
        </div>
      </section>

      {/* 4-Column Primary KPI Strip:
          1) 100 km TOTALE (Carburante + Spese) & Solo Carburante
          2) Spesa Mensile Tagliandi, Gomme & Bollo (Accantonamento)
          3) Spesa Media Mensile TOTALE (Carburante + Spese)
          4) Spesa Annua TOTALE (Carburante + Spese) */}
      <section
        aria-label="Indicatori principali spesa per 100 km, mensile e annua"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
      >
        {/* KPI 1: SPESA 100 KM TOTALE (Blue/Indigo Featured Card) */}
        <div className="bg-gradient-to-b from-blue-50/60 via-white to-white border border-blue-200 border-t-4 border-t-blue-600 rounded-xl p-5 flex flex-col justify-between shadow-xs hover:shadow-md transition-all duration-150">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-lg bg-gradient-to-br from-blue-600 to-indigo-700 text-white shadow-sm shadow-blue-500/25 inline-flex items-center justify-center shrink-0">
                  <Fuel className="w-4 h-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-sm font-bold text-slate-900 leading-tight">
                    Spesa 100 km · TOTALE
                  </h2>
                  <span className="text-[11px] font-medium text-blue-700">
                    Carburante + Tagliandi/Gomme + Bollo
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-3.5 flex items-baseline gap-2">
              <span className="text-3xl font-bold tracking-tight text-slate-900 font-mono tabular-nums">
                {formatEur(summary.totalPer100Km)}
              </span>
              <span className="text-xs font-medium text-slate-500">/ 100 km</span>
            </div>
            <p className="mt-1 text-xs text-slate-600 font-mono tabular-nums">
              Costo reale al km:{' '}
              <strong className="text-blue-900">
                {summary.totalPerKm.toLocaleString('it-IT', { minimumFractionDigits: 3 })} €/km
              </strong>
            </p>
          </div>

          <div className="mt-3 pt-2.5 border-t border-blue-100 space-y-1 text-xs">
            <div className="flex items-center justify-between text-sky-900 font-semibold">
              <span>Solo Carburante ({summary.litersPer100Km.toLocaleString('it-IT')} L):</span>
              <span className="font-mono tabular-nums">{formatEur(summary.fuelPer100Km)}</span>
            </div>
            <div className="flex items-center justify-between text-amber-800 font-medium">
              <span>Tagliandi, Gomme e Freni:</span>
              <span className="font-mono tabular-nums">+{formatEur(summary.maintenancePer100Km)}</span>
            </div>
            <div className="flex items-center justify-between text-violet-800">
              <span>Bollo{state.includeInsuranceAndRevision ? ' + RC/Rev.' : ''}:</span>
              <span className="font-mono tabular-nums">+{formatEur(summary.fixedPer100Km)}</span>
            </div>
          </div>
        </div>

        {/* KPI 2: SPESA MENSILE TAGLIANDI, GOMME & BOLLO (Amber/Orange Card) */}
        <div className="bg-gradient-to-b from-amber-50/60 via-white to-white border border-slate-200 border-t-4 border-t-amber-500 rounded-xl p-5 flex flex-col justify-between shadow-2xs hover:shadow-md transition-all duration-150">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-lg bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-sm shadow-amber-500/25 inline-flex items-center justify-center shrink-0">
                <Wrench className="w-4 h-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-sm font-bold text-slate-900 leading-tight">
                  Spese Mensili (Extra-Carb.)
                </h2>
                <span className="text-[11px] font-medium text-amber-700">
                  Quota mensile tagliandi, gomme e bollo
                </span>
              </div>
            </div>

            <div className="mt-3.5 flex items-baseline gap-2">
              <span className="text-3xl font-bold tracking-tight text-slate-900 font-mono tabular-nums">
                {formatEur(summary.expensesMonthly)}
              </span>
              <span className="text-xs text-slate-500">/ mese</span>
            </div>
            <p className="mt-1 text-xs text-slate-600 font-mono tabular-nums">
              Pari a <strong className="text-amber-900">{formatEur(summary.expensesAnnual)}/anno</strong> (
              <strong>{formatEur(summary.expensesPer100Km)}</strong>/100km)
            </p>
          </div>

          <div className="mt-3 pt-2.5 border-t border-amber-100 space-y-1 text-xs">
            <div className="flex items-center justify-between text-amber-900 font-semibold">
              <span>Solo Tagliandi, Gomme e Freni:</span>
              <span className="font-mono tabular-nums">{formatEur(summary.maintenanceMonthly)}/mese</span>
            </div>
            <div className="flex items-center justify-between text-violet-800">
              <span>Quota mensile Bollo Auto:</span>
              <span className="font-mono tabular-nums">{formatEur(summary.bolloMonthly)}/mese</span>
            </div>
            {state.includeInsuranceAndRevision && (
              <div className="flex items-center justify-between text-slate-600">
                <span>Quota RC Auto + Revisione:</span>
                <span className="font-mono tabular-nums">{formatEur(summary.otherFixedMonthly)}/mese</span>
              </div>
            )}
          </div>
        </div>

        {/* KPI 3: SPESA MEDIA MENSILE TOTALE (Emerald/Teal Card) */}
        <div className="bg-gradient-to-b from-emerald-50/60 via-white to-white border border-slate-200 border-t-4 border-t-emerald-500 rounded-xl p-5 flex flex-col justify-between shadow-2xs hover:shadow-md transition-all duration-150">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-sm shadow-emerald-500/25 inline-flex items-center justify-center shrink-0">
                <Gauge className="w-4 h-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-sm font-bold text-slate-900 leading-tight">
                  Spesa Mensile · TOTALE
                </h2>
                <span className="text-[11px] font-medium text-emerald-700">
                  Per {summary.monthlyKm.toLocaleString('it-IT')} km/mese ({summary.monthlyLiters.toLocaleString('it-IT')} L)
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
              Circa <strong className="text-emerald-900">{formatEur(summary.totalDaily)}/giorno</strong> tutto incluso
            </p>
          </div>

          <div className="mt-3 pt-2.5 border-t border-emerald-100 space-y-1 text-xs">
            <div className="flex items-center justify-between text-sky-900 font-semibold">
              <span>Carburante al mese:</span>
              <span className="font-mono tabular-nums">{formatEur(summary.fuelMonthly)}/mese</span>
            </div>
            <div className="flex items-center justify-between text-amber-800 font-medium">
              <span>Tagliandi e Gomme al mese:</span>
              <span className="font-mono tabular-nums">+{formatEur(summary.maintenanceMonthly)}/mese</span>
            </div>
            <div className="flex items-center justify-between text-violet-800">
              <span>Bollo{state.includeInsuranceAndRevision ? ' + RC/Rev.' : ''} al mese:</span>
              <span className="font-mono tabular-nums">+{formatEur(summary.fixedMonthly)}/mese</span>
            </div>
          </div>
        </div>

        {/* KPI 4: SPESA TOTALE ANNUA (Violet/Purple Card) */}
        <div className="bg-gradient-to-b from-violet-50/60 via-white to-white border border-slate-200 border-t-4 border-t-violet-600 rounded-xl p-5 flex flex-col justify-between shadow-2xs hover:shadow-md transition-all duration-150">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-lg bg-gradient-to-br from-violet-600 to-purple-700 text-white shadow-sm shadow-violet-500/25 inline-flex items-center justify-center shrink-0">
                <Car className="w-4 h-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-sm font-bold text-slate-900 leading-tight">
                  Spesa Annua · TOTALE
                </h2>
                <span className="text-[11px] font-medium text-violet-700">
                  Su {summary.annualKm.toLocaleString('it-IT')} km/anno ({summary.annualLiters.toLocaleString('it-IT')} L)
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
              In 5 anni: <strong className="text-violet-900">{formatEur(summary.totalFiveYears)}</strong>
            </p>
          </div>

          <div className="mt-3 pt-2.5 border-t border-violet-100 space-y-1 text-xs">
            <div className="flex items-center justify-between text-sky-900 font-semibold">
              <span>Solo Carburante annuo:</span>
              <span className="font-mono tabular-nums">{formatEur(summary.fuelAnnual)}</span>
            </div>
            <div className="flex items-center justify-between text-amber-800 font-medium">
              <span>Tagliandi, Gomme e Freni:</span>
              <span className="font-mono tabular-nums">+{formatEur(summary.maintenanceAnnual)}</span>
            </div>
            <div className="flex items-center justify-between text-violet-800">
              <span>Bollo{state.includeInsuranceAndRevision ? ' + RC/Rev.' : ''} annuo:</span>
              <span className="font-mono tabular-nums">+{formatEur(summary.fixedAnnual)}</span>
            </div>
          </div>
        </div>
      </section>

      {/* Practical Insights & Monthly/Annual Useful Info Panel */}
      <section
        aria-label="Dettaglio spese mensili, annuali e informazioni utili"
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 shadow-2xs"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Quadro Rapido Spesa Mensile, Annuale e Informazioni Pratiche
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Quanto incide ogni singola voce sul tuo budget mensile e ogni quanto tempo dovrai affrontare tagliando e cambio gomme
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-blue-900 bg-blue-50 border border-blue-200/80 px-3 py-1 rounded-lg">
            Percorrenza: <strong>{summary.monthlyKm.toLocaleString('it-IT')} km/mese</strong> (~{summary.dailyKm.toLocaleString('it-IT')} km/giorno)
          </span>
        </div>

        {/* Visual Proportion Bar (Carburante vs Tagliandi/Gomme vs Bollo/Fissi) */}
        {summary.totalAnnual > 0 && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-700">
                Ripartizione della tua spesa totale ({formatEur(summary.totalPer100Km)} ogni 100 km · {formatEur(summary.totalMonthly)}/mese):
              </span>
              <div className="flex flex-wrap items-center gap-4 text-xs font-mono tabular-nums font-medium">
                <span className="inline-flex items-center gap-1.5 text-sky-900">
                  <span className="w-3 h-3 rounded-xs bg-sky-600 inline-block" />
                  Carburante: {Math.round((summary.fuelAnnual / summary.totalAnnual) * 100)}%
                </span>
                <span className="inline-flex items-center gap-1.5 text-amber-900">
                  <span className="w-3 h-3 rounded-xs bg-amber-500 inline-block" />
                  Tagliandi &amp; Gomme: {Math.round((summary.maintenanceAnnual / summary.totalAnnual) * 100)}%
                </span>
                <span className="inline-flex items-center gap-1.5 text-violet-900">
                  <span className="w-3 h-3 rounded-xs bg-violet-600 inline-block" />
                  Bollo &amp; Fissi: {Math.round((summary.fixedAnnual / summary.totalAnnual) * 100)}%
                </span>
              </div>
            </div>
            <div className="h-3.5 w-full rounded-full bg-slate-100 overflow-hidden flex shadow-inner">
              <div
                style={{ width: `${(summary.fuelAnnual / summary.totalAnnual) * 100}%` }}
                className="bg-gradient-to-r from-sky-500 to-blue-600 h-full"
                title="Quota Carburante"
              />
              <div
                style={{ width: `${(summary.maintenanceAnnual / summary.totalAnnual) * 100}%` }}
                className="bg-gradient-to-r from-amber-400 to-orange-500 h-full"
                title="Quota Tagliandi, Gomme e Freni"
              />
              <div
                style={{ width: `${(summary.fixedAnnual / summary.totalAnnual) * 100}%` }}
                className="bg-gradient-to-r from-violet-500 to-purple-600 h-full"
                title="Quota Bollo e Spese Fisse"
              />
            </div>
          </div>
        )}

        {/* 4 Useful Monthly & Annual Info Cards (Color-Coded) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-1">
          {/* Info 1: Costo Pieno 50 L & Quanti pieni al mese/anno (Sky) */}
          <div className="bg-sky-50/60 border border-sky-200/80 rounded-xl p-4">
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-sky-800">
              <Fuel className="w-3.5 h-3.5 text-sky-600 shrink-0" aria-hidden="true" />
              <span>Pieni da 50 Litri (Mese &amp; Anno)</span>
            </div>
            <div className="mt-1.5 text-base font-bold font-mono tabular-nums text-sky-950">
              1 pieno = {formatEur(summary.fullTank50LCost)}
            </div>
            <p className="mt-1 text-xs text-sky-900/90 leading-relaxed">
              Con {summary.annualKm.toLocaleString('it-IT')} km/anno fai circa{' '}
              <strong className="font-mono tabular-nums text-sky-950">
                {summary.tanks50LPerMonth.toLocaleString('it-IT')} pieni/mese
              </strong>{' '}
              ({summary.tanks50LPerYear.toLocaleString('it-IT')} pieni/anno).
            </p>
          </div>

          {/* Info 2: Accantonamento Mensile Tagliandi + Gomme + Freni (Amber) */}
          <div className="bg-amber-50/70 border border-amber-200/90 rounded-xl p-4">
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-amber-800">
              <Wrench className="w-3.5 h-3.5 text-amber-600 shrink-0" aria-hidden="true" />
              <span>Salvadanaio Mensile Tagliandi</span>
            </div>
            <div className="mt-1.5 text-base font-bold font-mono tabular-nums text-amber-950">
              {formatEur(summary.maintenanceMonthly)} / mese
            </div>
            <p className="mt-1 text-xs text-amber-900/90 leading-relaxed">
              {summary.maintenanceBreakdown.length > 0 ? (
                <>
                  Include{' '}
                  {summary.maintenanceBreakdown.map((m, idx) => (
                    <span key={m.id}>
                      {idx > 0 ? ' + ' : ''}
                      <strong>{formatEur(m.monthly)}</strong> ({m.shortLabel.toLowerCase()})
                    </span>
                  ))}
                  .
                </>
              ) : (
                'Manutenzione disattivata nel calcolo.'
              )}
            </p>
          </div>

          {/* Info 3: Ogni quanto fai il Tagliando e cambi le Gomme (Emerald) */}
          <div className="bg-emerald-50/60 border border-emerald-200/80 rounded-xl p-4">
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-emerald-800">
              <Gauge className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
              <span>Frequenza Tagliando &amp; Gomme</span>
            </div>
            <div className="mt-1.5 text-sm font-bold text-emerald-950">
              Tagliando ogni{' '}
              <span className="font-mono tabular-nums">
                {tagliandoItem ? `${tagliandoItem.everyMonths.toLocaleString('it-IT')} mesi` : '—'}
              </span>
            </div>
            <p className="mt-1 text-xs text-emerald-900/90 leading-relaxed">
              Cambio gomme ogni{' '}
              <strong className="font-mono tabular-nums text-emerald-950">
                {tiresItem ? `${tiresItem.everyYears.toLocaleString('it-IT')} anni` : '—'}
              </strong>{' '}
              ({tiresItem ? `${tiresItem.intervalKm.toLocaleString('it-IT')} km` : '—'}).
            </p>
          </div>

          {/* Info 4: Incidenza Bollo Auto e Costo Giornaliero (Violet) */}
          <div className="bg-violet-50/60 border border-violet-200/80 rounded-xl p-4">
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-violet-800">
              <FileText className="w-3.5 h-3.5 text-violet-600 shrink-0" aria-hidden="true" />
              <span>Bollo Auto &amp; Costo Giornaliero</span>
            </div>
            <div className="mt-1.5 text-base font-bold font-mono tabular-nums text-violet-950">
              Bollo: {formatEur(summary.bolloMonthly)}/mese
            </div>
            <p className="mt-1 text-xs text-violet-900/90 leading-relaxed">
              Pari a <strong className="font-mono tabular-nums">{formatEur(summary.bolloAnnual)}/anno</strong> (
              {formatEur(summary.bolloPer100Km)}/100km). Spesa giornaliera auto:{' '}
              <strong className="font-mono tabular-nums text-violet-950">{formatEur(summary.totalDaily)}/gg</strong>.
            </p>
          </div>
        </div>
      </section>

      {/* Step 1: Vehicle Segment, Fuel Source & Annual Mileage */}
      <section
        id="simulatore-auto-parametri"
        aria-label="Parametri veicolo, carburante e percorrenza annua"
        className="bg-white border border-slate-200 rounded-xl p-6 shadow-2xs"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-slate-100">
          <div className="flex items-start gap-3">
            <span className="w-8 h-8 rounded-lg bg-blue-600 text-white font-bold text-sm inline-flex items-center justify-center shrink-0 mt-0.5 shadow-xs shadow-blue-600/20">
              1
            </span>
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Configura la tua Auto, il Carburante e i Chilometri Annui
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Seleziona una categoria per precompilare consumi, tagliandi, gomme e bollo medio, oppure personalizza ogni campo
              </p>
            </div>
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
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white border-blue-600 shadow-xs shadow-blue-600/20'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-blue-50/50 hover:border-blue-200 hover:text-blue-900'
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
              <NumericInput
                id="car-annual-km"
                min={500}
                max={150000}
                step={500}
                fallbackOnEmpty={15000}
                value={state.annualKm}
                onChange={(val) =>
                  setState((prev) => ({
                    ...prev,
                    annualKm: Math.max(0, val),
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
                <NumericInput
                  id="car-km-liter"
                  min={2}
                  max={50}
                  step={0.5}
                  fallbackOnEmpty={16.5}
                  value={state.kmPerLiter}
                  onChange={(val) => {
                    setState((prev) => ({ ...prev, kmPerLiter: Math.max(1, val) }));
                  }}
                  className="w-full pl-2.5 pr-11 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-slate-900"
                />
                <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[11px] text-slate-400 font-mono">
                  km/L
                </span>
              </div>
              <div className="relative">
                <NumericInput
                  ariaLabel="Consumo in litri per 100 km"
                  min={2}
                  max={40}
                  step={0.2}
                  fallbackOnEmpty={6.1}
                  value={litersPer100Input}
                  onChange={(l100) => {
                    const safeL100 = Math.max(1, l100);
                    setState((prev) => ({
                      ...prev,
                      kmPerLiter: Number((100 / safeL100).toFixed(2)),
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
              Inserisci <strong>km/L</strong> oppure <strong>L/100km</strong>: si convertono in automatico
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
              <option value="petrol_self">
                Benzina Self ({formatEurPerLiter(mimit?.national.petrolSelf ?? latestWeekly?.petrol)})
              </option>
              <option value="diesel_self">
                Gasolio Self ({formatEurPerLiter(mimit?.national.dieselSelf ?? latestWeekly?.diesel)})
              </option>
              <option value="gpl">
                GPL Auto ({formatEurPerLiter(mimit?.national.gpl ?? latestWeekly?.gpl)})
              </option>
              <option value="petrol_servito">
                Benzina Servito ({formatEurPerLiter(mimit?.national.petrolServito)})
              </option>
              <option value="diesel_servito">
                Gasolio Servito ({formatEurPerLiter(mimit?.national.dieselServito)})
              </option>
              <option value="custom">Prezzo personalizzato (€/L)</option>
            </select>

            {state.fuelType === 'custom' ? (
              <div className="mt-2 relative">
                <NumericInput
                  step={0.01}
                  min={0.3}
                  max={5}
                  fallbackOnEmpty={1.75}
                  value={state.customFuelPriceEurL}
                  onChange={(val) =>
                    setState((prev) => ({
                      ...prev,
                      customFuelPriceEurL: val,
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
                Prezzo applicato:{' '}
                <strong className="font-mono tabular-nums text-slate-800">
                  {formatEurPerLiter(resolvedFuel.price)}
                </strong>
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
                  {reg.region} (B: {reg.petrolSelf?.toFixed(3).replace('.', ',')} · D:{' '}
                  {reg.dieselSelf?.toFixed(3).replace('.', ',')} €)
                </option>
              ))}
            </select>
            <p className="text-[11px] text-slate-500 mt-1">
              Prezzi medi regionali rilevati ogni mattina alle 08:00
            </p>
          </div>
        </div>
      </section>

      {/* Step 2: Interactive Maintenance, Tire Wear & Bollo Auto */}
      <section
        id="simulatore-auto-manutenzione"
        aria-label="Calcolo tagliandi, pneumatici, manutenzione e bollo auto"
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-100">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              2. Tagliandi, Consumo Gomme, Freni e Bollo Auto
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Personalizza il costo e la frequenza in km di ogni intervento (es. <em>gomme 420 € ogni 50.000 km</em>) e l&apos;importo del <strong>Bollo Auto</strong> per vedere subito l&apos;impatto su 100 km, mese e anno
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
            <span>Includi Tagliandi e Gomme ({formatEur(summary.maintenanceMonthly)}/mese)</span>
          </label>
        </div>

        <div className="divide-y divide-slate-100">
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
            const everyMonths =
              state.annualKm > 0 && item.intervalKm > 0
                ? ((item.intervalKm / state.annualKm) * 12).toFixed(0)
                : '—';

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
                    <div className="text-[11px] text-slate-500">
                      {item.description} ·{' '}
                      <span className="text-slate-700 font-medium">
                        Con {state.annualKm.toLocaleString('it-IT')} km/anno: circa ogni {everyMonths} mesi
                      </span>
                    </div>
                  </div>
                </div>

                {/* Cost € every X km inputs (4 cols) */}
                <div className="lg:col-span-4 grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">
                      Costo intervento (€)
                    </label>
                    <div className="relative">
                      <NumericInput
                        min={0}
                        step={10}
                        disabled={!state.includeMaintenance || !item.enabled}
                        value={item.costEur}
                        onChange={(val) =>
                          handleUpdateMaintenanceItem(item.id, 'costEur', Math.max(0, val))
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
                      <NumericInput
                        min={1000}
                        step={5000}
                        fallbackOnEmpty={15000}
                        disabled={!state.includeMaintenance || !item.enabled}
                        value={item.intervalKm}
                        onChange={(val) =>
                          handleUpdateMaintenanceItem(
                            item.id,
                            'intervalKm',
                            Math.max(1000, val)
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
                    <div className="text-[11px] text-slate-400">Ogni 100 km</div>
                    <div className="font-semibold text-slate-800">{formatEur(per100Km)}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] text-slate-400">Al mese</div>
                    <div className="font-semibold text-amber-800">{formatEur(perMonth)}</div>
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

        {/* Dedicated Bollo Auto + Optional Insurance & Revision Section (Visible by default!) */}
        <div className="pt-5 border-t border-slate-200 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-slate-700" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-slate-900">
                Bollo Auto e Altre Spese Fisse Annue
              </h3>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-600">
              Incidenza Bollo + Fissi: <strong>{formatEur(summary.fixedPer100Km)}/100km</strong> ·{' '}
              <strong>{formatEur(summary.fixedMonthly)}/mese</strong> ·{' '}
              <strong>{formatEur(summary.fixedAnnual)}/anno</strong>
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            {/* Bollo Auto Box (7 cols) */}
            <div className="lg:col-span-7 bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={state.includeBollo}
                    onChange={(e) =>
                      setState((prev) => ({ ...prev, includeBollo: e.target.checked }))
                    }
                    className="rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                  />
                  <span>Includi Bollo Auto nel quadro spese</span>
                </label>
                {state.includeBollo && (
                  <span className="text-xs font-mono tabular-nums text-slate-700">
                    <strong>{formatEur(summary.bolloPer100Km)}</strong>/100km ·{' '}
                    <strong>{formatEur(summary.bolloMonthly)}</strong>/mese ·{' '}
                    <strong>{formatEur(summary.bolloAnnual)}</strong>/anno
                  </span>
                )}
              </div>

              <div className={`grid grid-cols-1 sm:grid-cols-3 gap-3 ${!state.includeBollo ? 'opacity-50' : ''}`}>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Importo Bollo Annuo (€/anno)
                  </label>
                  <div className="relative">
                    <NumericInput
                      min={0}
                      step={5}
                      disabled={!state.includeBollo}
                      value={state.bolloAnnualEur}
                      onChange={(val) =>
                        setState((prev) => ({
                          ...prev,
                          bolloAnnualEur: Math.max(0, val),
                        }))
                      }
                      className="w-full px-3 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-lg text-slate-900"
                    />
                    <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-slate-400 font-mono">
                      €/anno
                    </span>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Oppure calcola da Potenza (kW)
                  </label>
                  <div className="relative">
                    <NumericInput
                      min={10}
                      max={500}
                      step={1}
                      fallbackOnEmpty={85}
                      disabled={!state.includeBollo}
                      value={Math.round(state.bolloPowerKw)}
                      onChange={(kw) => {
                        setState((prev) => ({
                          ...prev,
                          bolloPowerKw: kw,
                          bolloAnnualEur: estimateBolloFromKw(kw),
                        }));
                      }}
                      className="w-full px-3 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-lg text-slate-900"
                    />
                    <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-slate-400 font-mono">
                      kW
                    </span>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Equivalente Cavalli (CV)
                  </label>
                  <div className="relative">
                    <NumericInput
                      min={15}
                      max={700}
                      step={1}
                      fallbackOnEmpty={116}
                      disabled={!state.includeBollo}
                      value={Math.round(state.bolloPowerKw * 1.35962)}
                      onChange={(cv) => {
                        const kw = Number((cv / 1.35962).toFixed(2));
                        setState((prev) => ({
                          ...prev,
                          bolloPowerKw: kw,
                          bolloAnnualEur: estimateBolloFromKw(kw),
                        }));
                      }}
                      className="w-full px-3 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-lg text-slate-900"
                    />
                    <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-slate-400 font-mono">
                      CV
                    </span>
                  </div>
                </div>
              </div>
              <p className="text-[11px] text-slate-500">
                Puoi digitare direttamente l&apos;importo in € del tuo bollo oppure inserire i <strong>kW</strong> o i <strong>CV</strong> del libretto (calcolo automatico tariffa standard 2,58 €/kW fino a 100 kW).
              </p>
            </div>

            {/* Assicurazione RC & Revisione Box (5 cols) */}
            <div className="lg:col-span-5 bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={state.includeInsuranceAndRevision}
                    onChange={(e) =>
                      setState((prev) => ({
                        ...prev,
                        includeInsuranceAndRevision: e.target.checked,
                      }))
                    }
                    className="rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                  />
                  <ShieldCheck className="w-4 h-4 text-slate-600" aria-hidden="true" />
                  <span>Aggiungi anche Assicurazione RC e Revisione</span>
                </label>
              </div>

              <div className={`grid grid-cols-2 gap-3 ${!state.includeInsuranceAndRevision ? 'opacity-50' : ''}`}>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Assicurazione RC (€/anno)
                  </label>
                  <NumericInput
                    min={0}
                    step={20}
                    disabled={!state.includeInsuranceAndRevision}
                    value={state.insuranceAnnualEur}
                    onChange={(val) =>
                      setState((prev) => ({
                        ...prev,
                        insuranceAnnualEur: Math.max(0, val),
                      }))
                    }
                    className="w-full px-3 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Revisione (€ ogni 2 anni)
                  </label>
                  <NumericInput
                    min={0}
                    step={5}
                    disabled={!state.includeInsuranceAndRevision}
                    value={state.revisionBiennialEur}
                    onChange={(val) =>
                      setState((prev) => ({
                        ...prev,
                        revisionBiennialEur: Math.max(0, val),
                      }))
                    }
                    className="w-full px-3 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <p className="text-[11px] text-slate-500">
                Opzionale: attivalo se vuoi includere nel costo mensile e per 100 km anche la polizza RC Auto e la revisione biennale.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Optional Step 2B: Second Car Comparison (Only rendered when user toggles it on, with a clean CTA banner when off) */}
      {!state.secondCar.enabled ? (
        <section
          aria-label="Attiva confronto opzionale con una seconda auto"
          className="bg-white border border-dashed border-slate-300 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start sm:items-center gap-3">
            <span className="w-9 h-9 rounded-lg bg-blue-50 border border-blue-100 text-blue-700 inline-flex items-center justify-center shrink-0">
              <ArrowRightLeft className="w-4 h-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Vuoi confrontare questa auto con una seconda auto o un&apos;altra alimentazione? (Opzionale)
              </h2>
              <p className="text-xs text-slate-500">
                Aggiungi una 2ª auto (es. GPL, Diesel, Ibrida o un modello diverso) per confrontare fianco a fianco spesa per 100 km, mensile e annua.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              setState((prev) => ({
                ...prev,
                secondCar: { ...prev.secondCar, enabled: true },
              }))
            }
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            Aggiungi 2ª Auto per confronto
          </button>
        </section>
      ) : (
        <section
          id="confronto-seconda-auto"
          aria-label="Confronto con seconda auto"
          className="bg-white border-2 border-blue-200 rounded-xl p-6 space-y-6"
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div>
              <div className="text-xs font-semibold text-blue-700 uppercase tracking-wider">
                Confronto Opzionale Attivo
              </div>
              <h2 className="text-lg font-semibold text-slate-900 mt-0.5">
                Confronto Diretto: {summary.carName} vs {secondCarSummary.name}
              </h2>
              <p className="text-xs text-slate-500">
                Stessa percorrenza di {summary.annualKm.toLocaleString('it-IT')} km/anno ({summary.monthlyKm.toLocaleString('it-IT')} km/mese)
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {CAR_SEGMENT_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleApplySecondCarPreset(preset)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                    state.secondCar.segmentId === preset.id
                      ? 'bg-blue-700 text-white border-blue-700'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() =>
                  setState((prev) => ({
                    ...prev,
                    secondCar: { ...prev.secondCar, enabled: false },
                  }))
                }
                className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 transition-colors whitespace-nowrap cursor-pointer ml-1"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                Rimuovi 2ª Auto
              </button>
            </div>
          </div>

          {/* 2nd Car Inputs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-800 mb-1">
                Nome 2ª Auto
              </label>
              <input
                type="text"
                value={state.secondCar.name}
                onChange={(e) =>
                  setState((prev) => ({
                    ...prev,
                    secondCar: { ...prev.secondCar, name: e.target.value },
                  }))
                }
                className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-800 mb-1">
                Carburante 2ª Auto
              </label>
              <select
                value={state.secondCar.fuelType}
                onChange={(e) =>
                  setState((prev) => ({
                    ...prev,
                    secondCar: {
                      ...prev.secondCar,
                      fuelType: e.target.value as CarFuelType,
                    },
                  }))
                }
                className="w-full px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-lg"
              >
                <option value="petrol_self">Benzina Self ({formatEurPerLiter(officialPrices.petrolSelf)})</option>
                <option value="diesel_self">Gasolio Self ({formatEurPerLiter(officialPrices.dieselSelf)})</option>
                <option value="gpl">GPL Auto ({formatEurPerLiter(officialPrices.gpl)})</option>
                <option value="petrol_servito">Benzina Servito ({formatEurPerLiter(officialPrices.petrolServito)})</option>
                <option value="diesel_servito">Gasolio Servito ({formatEurPerLiter(officialPrices.dieselServito)})</option>
                <option value="custom">Prezzo personalizzato (€/L)</option>
              </select>
              {state.secondCar.fuelType === 'custom' && (
                <div className="mt-1.5 relative">
                  <NumericInput
                    min={0.3}
                    max={5}
                    step={0.01}
                    fallbackOnEmpty={1.75}
                    value={state.secondCar.customFuelPriceEurL}
                    onChange={(val) =>
                      setState((prev) => ({
                        ...prev,
                        secondCar: { ...prev.secondCar, customFuelPriceEurL: val },
                      }))
                    }
                    className="w-full px-2.5 py-1 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-lg"
                  />
                  <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-slate-400 font-mono">
                    €/L
                  </span>
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-800 mb-1">
                Consumo 2ª Auto (km/L)
              </label>
              <NumericInput
                min={2}
                max={50}
                step={0.5}
                fallbackOnEmpty={15}
                value={state.secondCar.kmPerLiter}
                onChange={(val) =>
                  setState((prev) => ({
                    ...prev,
                    secondCar: {
                      ...prev.secondCar,
                      kmPerLiter: Math.max(1, val),
                    },
                  }))
                }
                className="w-full px-3 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-800 mb-1">
                Tagliando (€ / ogni km)
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                <NumericInput
                  min={0}
                  step={10}
                  value={state.secondCar.tagliandoCost}
                  onChange={(val) =>
                    setState((prev) => ({
                      ...prev,
                      secondCar: {
                        ...prev.secondCar,
                        tagliandoCost: Math.max(0, val),
                      },
                    }))
                  }
                  className="w-full px-2 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-lg"
                  title="Costo tagliando 2ª auto (€)"
                />
                <NumericInput
                  min={1000}
                  step={5000}
                  fallbackOnEmpty={15000}
                  value={state.secondCar.tagliandoKm}
                  onChange={(val) =>
                    setState((prev) => ({
                      ...prev,
                      secondCar: {
                        ...prev.secondCar,
                        tagliandoKm: Math.max(1000, val),
                      },
                    }))
                  }
                  className="w-full px-2 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-lg"
                  title="Frequenza tagliando 2ª auto (km)"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-800 mb-1">
                Gomme (€ / ogni km)
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                <NumericInput
                  min={0}
                  step={10}
                  value={state.secondCar.tiresCost}
                  onChange={(val) =>
                    setState((prev) => ({
                      ...prev,
                      secondCar: {
                        ...prev.secondCar,
                        tiresCost: Math.max(0, val),
                      },
                    }))
                  }
                  className="w-full px-2 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-lg"
                  title="Costo gomme 2ª auto (€)"
                />
                <NumericInput
                  min={5000}
                  step={5000}
                  fallbackOnEmpty={45000}
                  value={state.secondCar.tiresKm}
                  onChange={(val) =>
                    setState((prev) => ({
                      ...prev,
                      secondCar: {
                        ...prev.secondCar,
                        tiresKm: Math.max(5000, val),
                      },
                    }))
                  }
                  className="w-full px-2 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-lg"
                  title="Durata gomme 2ª auto (km)"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-800 mb-1">
                Bollo 2ª Auto (€/anno)
              </label>
              <NumericInput
                min={0}
                step={10}
                value={state.secondCar.bolloAnnualEur}
                onChange={(val) =>
                  setState((prev) => ({
                    ...prev,
                    secondCar: {
                      ...prev.secondCar,
                      bolloAnnualEur: Math.max(0, val),
                    },
                  }))
                }
                className="w-full px-3 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          {/* Side-by-side comparison cards: Auto 1 vs Auto 2 + Savings Verdict */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 pt-2">
            {/* Auto 1 Card */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900">{summary.carName}</span>
                <span className="text-[11px] text-slate-500 font-mono">
                  {state.kmPerLiter.toLocaleString('it-IT')} km/L · {summary.fuelLabel}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-1 text-xs font-mono tabular-nums">
                <div>
                  <div className="text-[10px] text-slate-500">100 km Totale</div>
                  <div className="text-sm font-bold text-slate-900">{formatEur(summary.totalPer100Km)}</div>
                  <div className="text-[10px] text-sky-800">Carb: {formatEur(summary.fuelPer100Km)}</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500">Al Mese</div>
                  <div className="text-sm font-bold text-slate-900">{formatEur(summary.totalMonthly)}</div>
                  <div className="text-[10px] text-amber-800">
                    Spese: {formatEur(summary.expensesMonthly)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500">All&apos;Anno</div>
                  <div className="text-sm font-bold text-slate-900">{formatEur(summary.totalAnnual)}</div>
                  <div className="text-[10px] text-sky-800">Carb: {formatEur(summary.fuelAnnual)}</div>
                </div>
              </div>
            </div>

            {/* Auto 2 Card */}
            <div className="bg-blue-50/50 border border-blue-200 rounded-xl p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-blue-950">{secondCarSummary.name}</span>
                <span className="text-[11px] text-blue-700 font-mono">
                  {state.secondCar.kmPerLiter.toLocaleString('it-IT')} km/L · {secondCarSummary.fuelLabel}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-1 text-xs font-mono tabular-nums">
                <div>
                  <div className="text-[10px] text-slate-500">100 km Totale</div>
                  <div className="text-sm font-bold text-blue-950">{formatEur(secondCarSummary.totalPer100Km)}</div>
                  <div className="text-[10px] text-sky-800">Carb: {formatEur(secondCarSummary.fuelPer100Km)}</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500">Al Mese</div>
                  <div className="text-sm font-bold text-blue-950">{formatEur(secondCarSummary.totalMonthly)}</div>
                  <div className="text-[10px] text-amber-800">
                    Spese: {formatEur(secondCarSummary.maintMonthly + secondCarSummary.fixedMonthly)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500">All&apos;Anno</div>
                  <div className="text-sm font-bold text-blue-950">{formatEur(secondCarSummary.totalAnnual)}</div>
                  <div className="text-[10px] text-sky-800">Carb: {formatEur(secondCarSummary.fuelAnnual)}</div>
                </div>
              </div>
            </div>

            {/* Savings Verdict Card */}
            {(() => {
              const diffAnnual = secondCarSummary.totalAnnual - summary.totalAnnual;
              const diffMonthly = secondCarSummary.totalMonthly - summary.totalMonthly;
              const diff100Km = secondCarSummary.totalPer100Km - summary.totalPer100Km;
              const secondIsCheaper = diffAnnual < 0;
              const absAnnual = Math.abs(diffAnnual);
              const absMonthly = Math.abs(diffMonthly);
              const abs100Km = Math.abs(diff100Km);

              return (
                <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-4 flex flex-col justify-between">
                  <div className="text-xs font-bold text-emerald-950">
                    {absAnnual < 1
                      ? 'Spesa annua equivalente tra le due auto'
                      : secondIsCheaper
                        ? `Con ${secondCarSummary.name} risparmi:`
                        : `Con ${summary.carName} risparmi:`}
                  </div>
                  <div className="my-1 flex items-baseline gap-3 font-mono tabular-nums">
                    <span className="text-2xl font-bold text-emerald-900">
                      {formatEur(absAnnual)}/anno
                    </span>
                    <span className="text-xs font-semibold text-emerald-800">
                      ({formatEur(absMonthly)}/mese)
                    </span>
                  </div>
                  <div className="text-[11px] text-emerald-900 font-mono tabular-nums">
                    Differenza ogni 100 km: <strong>{formatEur(abs100Km)}/100km</strong> · In 5 anni:{' '}
                    <strong>{formatEur(absAnnual * 5)}</strong>
                  </div>
                </div>
              );
            })()}
          </div>
        </section>
      )}

      {/* Step 3: Side-by-Side Comparison Table (Solo Carburante vs Completo) & Visual Chart */}
      <section
        id="simulatore-auto-riepilogo"
        aria-label="Riepilogo spesa per 100 km, mensile e annua"
        className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch"
      >
        {/* Left 7 cols: Complete Breakdown Table across 100 km, Mese, Anno */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-100">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">
                  Tabella Completa Spese: Ogni 100 km, Al Mese e All&apos;Anno
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tutte le voci di spesa della tua auto confrontate su <strong>100 km</strong>, <strong>Mese</strong> ({summary.monthlyKm.toLocaleString('it-IT')} km) e <strong>Anno</strong> ({summary.annualKm.toLocaleString('it-IT')} km)
                </p>
              </div>
              <Settings2 className="w-5 h-5 text-slate-400 shrink-0" aria-hidden="true" />
            </div>

            <div className="overflow-x-auto mt-3">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-600 font-semibold">
                    <th className="py-2.5 pr-3">Voce di spesa</th>
                    <th className="py-2.5 px-2 text-right whitespace-nowrap">Ogni 100 km</th>
                    <th className="py-2.5 px-2 text-right whitespace-nowrap">Al Mese</th>
                    <th className="py-2.5 pl-2 text-right whitespace-nowrap">
                      All&apos;Anno ({(summary.annualKm / 1000).toFixed(1)}k km)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {/* Row 1: Fuel Only */}
                  <tr className="bg-sky-50/60 font-semibold">
                    <td className="py-2.5 pr-3 text-sky-950">
                      1. Solo Carburante ({summary.fuelLabel})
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

                  {/* Individual Maintenance Rows */}
                  {summary.maintenanceBreakdown.map((m) => (
                    <tr key={m.id}>
                      <td className="py-2 pr-3 text-slate-600">
                        {m.label}{' '}
                        <span className="text-[11px] text-slate-400 font-mono">
                          ({m.costEur}€ ogni {(m.intervalKm / 1000).toFixed(0)}k km · ~{m.everyMonths} mesi)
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

                  {/* Subtotal Maintenance */}
                  <tr className="bg-amber-50/60 font-semibold">
                    <td className="py-2.5 pr-3 text-amber-950">
                      2. Subtotale Tagliandi, Gomme e Manutenzione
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

                  {/* Subtotal Carburante + Tagliandi/Gomme */}
                  <tr className="bg-slate-50 font-semibold">
                    <td className="py-2.5 pr-3 text-slate-800">
                      Carburante + Tagliandi e Gomme (Costo vivo d&apos;uso)
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-900">
                      {formatEur(summary.fuelPer100Km + summary.maintenancePer100Km)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-900">
                      {formatEur(summary.fuelMonthly + summary.maintenanceMonthly)}
                    </td>
                    <td className="py-2.5 pl-2 text-right font-mono tabular-nums text-slate-900">
                      {formatEur(summary.fuelAnnual + summary.maintenanceAnnual)}
                    </td>
                  </tr>

                  {/* Row 3: Bollo Auto */}
                  {state.includeBollo && (
                    <tr>
                      <td className="py-2 pr-3 text-slate-700 font-medium">
                        3. Bollo Auto ({state.bolloPowerKw} kW / {Math.round(state.bolloPowerKw * 1.35962)} CV)
                      </td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-700">
                        {formatEur(summary.bolloPer100Km)}
                      </td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-700">
                        {formatEur(summary.bolloMonthly)}
                      </td>
                      <td className="py-2 pl-2 text-right font-mono tabular-nums text-slate-800">
                        {formatEur(summary.bolloAnnual)}
                      </td>
                    </tr>
                  )}

                  {/* Row 4: Optional RC Auto + Revisione */}
                  {state.includeInsuranceAndRevision && (
                    <tr>
                      <td className="py-2 pr-3 text-slate-600">
                        4. Assicurazione RC Auto + Revisione biennale
                      </td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-700">
                        {formatEur(summary.otherFixedPer100Km)}
                      </td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-700">
                        {formatEur(summary.otherFixedMonthly)}
                      </td>
                      <td className="py-2 pl-2 text-right font-mono tabular-nums text-slate-800">
                        {formatEur(summary.otherFixedAnnual)}
                      </td>
                    </tr>
                  )}

                  {/* Grand Total Row */}
                  <tr className="border-t-2 border-slate-900 bg-slate-900 text-white font-bold text-sm">
                    <td className="py-3 pl-3 pr-3 rounded-bl-lg">
                      TOTALE COMPLESSIVO (Carburante + Spese)
                    </td>
                    <td className="py-3 px-2 text-right font-mono tabular-nums">
                      {formatEur(summary.totalPer100Km)}
                    </td>
                    <td className="py-3 px-2 text-right font-mono tabular-nums">
                      {formatEur(summary.totalMonthly)}
                    </td>
                    <td className="py-3 pl-2 pr-3 text-right font-mono tabular-nums rounded-br-lg">
                      {formatEur(summary.totalAnnual)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
              Incidenza spese extra-carburante (Tagliandi, Gomme e Bollo):
            </span>
            <strong className="font-mono tabular-nums text-slate-900">
              {formatEur(summary.expensesPer100Km)} ogni 100 km · {formatEur(summary.expensesMonthly)}/mese (
              {summary.totalAnnual > 0
                ? `${Math.round((summary.expensesAnnual / summary.totalAnnual) * 100)}% del totale`
                : '0%'}
              )
            </strong>
          </div>
        </div>

        {/* Right 5 cols: Visual Stacked Bar Chart Comparing Fuel vs Maintenance vs Bollo */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Confronto Annuo: Carburante + Tagliandi + Bollo
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              La tua auto{state.secondCar.enabled ? ` e la ${secondCarSummary.name}` : ''} a confronto con Benzina, Gasolio e GPL su{' '}
              {summary.annualKm.toLocaleString('it-IT')} km/anno
            </p>
          </div>

          <div className="h-[320px] w-full mt-4">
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
                  name="Solo Carburante"
                  stackId="a"
                  fill="#0284C7"
                  maxBarSize={46}
                />
                <Bar
                  dataKey="manutenzione"
                  name="Tagliandi, Gomme e Freni"
                  stackId="a"
                  fill="#D97706"
                  maxBarSize={46}
                />
                <Bar
                  dataKey="bolloEFissi"
                  name="Bollo e Costi Fissi"
                  stackId="a"
                  fill="#475569"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={46}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-3 pt-3 border-t border-slate-100 flex items-start gap-2 text-[11px] text-slate-500">
            <Info className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Passa il cursore sulle barre per leggere i singoli importi annui di <strong>Carburante</strong>, <strong>Tagliandi/Gomme</strong> e <strong>Bollo</strong>. Puoi esportare l&apos;intero prospetto con il pulsante <strong>Esporta CSV</strong> in alto a destra.
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}
