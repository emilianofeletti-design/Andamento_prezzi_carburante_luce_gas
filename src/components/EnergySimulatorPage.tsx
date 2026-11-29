import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Bookmark,
  Calculator,
  Check,
  Copy,
  Download,
  Flame,
  FolderOpen,
  Link2,
  Plus,
  Receipt,
  RefreshCw,
  RotateCcw,
  Save,
  Star,
  Trash2,
  Upload,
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
import { NumericInput } from './NumericInput.tsx';

export type PricingType = 'indexed' | 'fixed';

export interface SimulatedOfferInput {
  id: string;
  providerName: string;
  offerName: string;
  pricingType: PricingType;
  isCurrentContract?: boolean;   // Indica "La Mia Offerta Attuale" usata come riferimento per il risparmio
  // Luce
  elecFixedPriceKwh: number;     // Usato se pricingType === 'fixed' (€/kWh)
  elecSpreadKwh: number;         // Usato se pricingType === 'indexed' (spread €/kWh su prezzo ingrosso)
  elecFixedFeeYear: number;      // Quota fissa vendita/commercializzazione (€/anno)
  elecTransportSystemYear: number; // Trasporto, gestione contatore e oneri di sistema (€/anno)
  autoElecTransport?: boolean;   // Se true (default), si aggiorna in automatico con tariffa regolata ARERA/Eurostat
  // Gas
  gasFixedPriceSmc: number;      // Usato se pricingType === 'fixed' (€/Smc)
  gasSpreadSmc: number;          // Usato se pricingType === 'indexed' (spread €/Smc su ARERA CMEM,m)
  gasFixedFeeYear: number;       // Quota fissa vendita gas (€/anno)
  gasTransportSystemYear: number; // Trasporto, distribuzione e oneri di sistema gas (€/anno)
  autoGasTransport?: boolean;    // Se true (default), si aggiorna in automatico con tariffa regolata ARERA/Eurostat
  // Sconto / bonus
  annualDiscountEur: number;     // Eventuale sconto/bonus annuo (€/anno)
}

export interface SimulatorSnapshotPayload {
  version: 1;
  savedAt: string;
  profileName: string;
  annualKwh: number;
  annualSmc: number;
  powerKw: number;
  isResident: boolean;
  includeNetworkLosses: boolean;
  offers: SimulatedOfferInput[];
}

export interface SavedSimulatorProfile extends SimulatorSnapshotPayload {
  id: string;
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
const STORAGE_KEY_SAVED_PROFILES = 'osservatorio_energy_saved_profiles_v1';

function encodeSnapshotToBase64(payload: SimulatorSnapshotPayload): string {
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window.btoa(binary);
}

function decodeSnapshotFromBase64(encoded: string): SimulatorSnapshotPayload | null {
  try {
    const binary = window.atob(encoded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json) as Partial<SimulatorSnapshotPayload>;
    if (
      parsed &&
      typeof parsed.annualKwh === 'number' &&
      typeof parsed.annualSmc === 'number' &&
      Array.isArray(parsed.offers) &&
      parsed.offers.length > 0
    ) {
      return {
        version: 1,
        savedAt: parsed.savedAt ?? new Date().toISOString(),
        profileName: parsed.profileName ?? 'Profilo Condiviso',
        annualKwh: parsed.annualKwh,
        annualSmc: parsed.annualSmc,
        powerKw: typeof parsed.powerKw === 'number' ? parsed.powerKw : 3,
        isResident: typeof parsed.isResident === 'boolean' ? parsed.isResident : true,
        includeNetworkLosses:
          typeof parsed.includeNetworkLosses === 'boolean' ? parsed.includeNetworkLosses : true,
        offers: parsed.offers,
      };
    }
  } catch {
    // Ignore malformed base64
  }
  return null;
}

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

// Calcolo automatico Tariffa Regolata ARERA / Eurostat per Trasporto, Gestione Contatore e Oneri di Sistema LUCE (TD + ASOS + ARIM)
function calculateRegulatedElecTransportAndSystem(
  annualKwh: number,
  powerKw: number,
  isResident: boolean,
  eurostatElecExclTax: number | null | undefined,
  officialElecKwh: number
): number {
  const FIXED_POINT_EUR_YEAR = 22.8; // Quota fissa trasporto e misura ARERA (€/POD/anno)
  const POWER_QUOTA_EUR_KW_YEAR = 22.56; // Quota potenza ARERA (€/kW/anno)
  const NON_RESIDENT_ASOS_FIXED_YEAR = isResident ? 0 : 91.0; // Quota fissa ASOS non residenti ARERA

  // Calibrazione quota variabile rete + oneri di sistema (ASOS/ARIM) dai dati ufficiali Eurostat (prezzo netto tasse meno materia prima e quota fissa)
  let variableNetworkRateKwh = 0.0368; // Parametro regolato ARERA base (€/kWh)
  if (typeof eurostatElecExclTax === 'number' && eurostatElecExclTax > officialElecKwh) {
    const impliedVar =
      eurostatElecExclTax - officialElecKwh * 1.1 - (120 + FIXED_POINT_EUR_YEAR + 3 * POWER_QUOTA_EUR_KW_YEAR) / 2700;
    if (impliedVar >= 0.028 && impliedVar <= 0.055) {
      variableNetworkRateKwh = Number(impliedVar.toFixed(4));
    }
  }

  const total =
    FIXED_POINT_EUR_YEAR +
    powerKw * POWER_QUOTA_EUR_KW_YEAR +
    NON_RESIDENT_ASOS_FIXED_YEAR +
    Math.max(0, annualKwh) * variableNetworkRateKwh;

  return Math.round(total);
}

// Calcolo automatico Tariffa Regolata ARERA / Eurostat per Trasporto, Distribuzione, Contatore e Oneri di Sistema GAS
function calculateRegulatedGasTransportAndSystem(
  annualSmc: number,
  eurostatGasExclTaxKwh: number | null | undefined,
  officialGasSmc: number
): number {
  const FIXED_GAS_DIST_EUR_YEAR = 69.6; // Quota fissa distribuzione e misura gas ARERA (€/PDR/anno)

  let variableGasNetworkSmc = 0.122; // Parametro regolato ARERA medio nazionale (€/Smc per trasporto, distribuzione e oneri RE/UG)
  if (typeof eurostatGasExclTaxKwh === 'number' && eurostatGasExclTaxKwh > 0) {
    const eurostatGasExclTaxSmc = eurostatGasExclTaxKwh * 10.7;
    const impliedVar =
      eurostatGasExclTaxSmc - officialGasSmc - (100 + FIXED_GAS_DIST_EUR_YEAR) / 1200;
    if (impliedVar >= 0.095 && impliedVar <= 0.165) {
      variableGasNetworkSmc = Number(impliedVar.toFixed(4));
    }
  }

  const total = FIXED_GAS_DIST_EUR_YEAR + Math.max(0, annualSmc) * variableGasNetworkSmc;
  return Math.round(total);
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
      providerName: 'La Mia Offerta Attuale',
      offerName: 'Contratto in corso (PUN / ARERA + Spread)',
      pricingType: 'indexed',
      isCurrentContract: true,
      elecFixedPriceKwh: Number((officialElecKwh + 0.025).toFixed(4)),
      elecSpreadKwh: 0.025,
      elecFixedFeeYear: 120,
      elecTransportSystemYear: defaultElecTransportYear,
      autoElecTransport: true,
      gasFixedPriceSmc: Number((officialGasSmc + 0.1).toFixed(4)),
      gasSpreadSmc: 0.1,
      gasFixedFeeYear: 108,
      gasTransportSystemYear: defaultGasTransportYear,
      autoGasTransport: true,
      annualDiscountEur: 0,
    },
    {
      id: 'offer-fixed-market',
      providerName: 'Nuova Offerta Confronto',
      offerName: 'Prezzo Fisso Bloccato 12 Mesi',
      pricingType: 'fixed',
      isCurrentContract: false,
      elecFixedPriceKwh: Number((officialElecKwh + 0.015).toFixed(4)),
      elecSpreadKwh: 0.015,
      elecFixedFeeYear: 96,
      elecTransportSystemYear: defaultElecTransportYear,
      autoElecTransport: true,
      gasFixedPriceSmc: Number((officialGasSmc + 0.065).toFixed(4)),
      gasSpreadSmc: 0.065,
      gasFixedFeeYear: 84,
      gasTransportSystemYear: defaultGasTransportYear,
      autoGasTransport: true,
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

  const [annualKwh, setAnnualKwh] = useState<number>(2700);
  const [annualSmc, setAnnualSmc] = useState<number>(1200);
  const [powerKw, setPowerKw] = useState<number>(3);
  const [isResident, setIsResident] = useState<boolean>(true);
  const [includeNetworkLosses, setIncludeNetworkLosses] = useState<boolean>(true);

  // Live auto-calculated regulated ARERA/Eurostat transport + meter + system charges
  const defaultElecTransportYear = useMemo(
    () =>
      calculateRegulatedElecTransportAndSystem(
        annualKwh,
        powerKw,
        isResident,
        retailEurostat?.elecExclTax,
        officialElecKwh
      ),
    [annualKwh, powerKw, isResident, retailEurostat?.elecExclTax, officialElecKwh]
  );

  const defaultGasTransportYear = useMemo(
    () =>
      calculateRegulatedGasTransportAndSystem(
        annualSmc,
        retailEurostat?.gasExclTaxKwh,
        officialGasSmc
      ),
    [annualSmc, retailEurostat?.gasExclTaxKwh, officialGasSmc]
  );

  const [profileNameInput, setProfileNameInput] = useState<string>('Casa Principale 2026');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [savedProfiles, setSavedProfiles] = useState<SavedSimulatorProfile[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY_SAVED_PROFILES);
        if (raw) {
          const parsed = JSON.parse(raw) as SavedSimulatorProfile[];
          if (Array.isArray(parsed)) return parsed;
        }
      } catch {
        // Ignore
      }
    }
    return [];
  });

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
            const hasCurrent = parsed.offers.some((o) => o.isCurrentContract);
            return parsed.offers.map((o, idx) => ({
              ...o,
              isCurrentContract: hasCurrent ? o.isCurrentContract : idx === 0,
              autoElecTransport:
                typeof o.autoElecTransport === 'boolean' ? o.autoElecTransport : true,
              autoGasTransport:
                typeof o.autoGasTransport === 'boolean' ? o.autoGasTransport : true,
            }));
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

  // Automatically sync regulated transport & system charges on page open and whenever kWh, Smc, kW, residency, or official Eurostat/ARERA data changes
  useEffect(() => {
    setOffers((prev) =>
      prev.map((o) => {
        const nextElec =
          o.autoElecTransport !== false ? defaultElecTransportYear : o.elecTransportSystemYear;
        const nextGas =
          o.autoGasTransport !== false ? defaultGasTransportYear : o.gasTransportSystemYear;
        if (
          nextElec === o.elecTransportSystemYear &&
          nextGas === o.gasTransportSystemYear
        ) {
          return o;
        }
        return {
          ...o,
          elecTransportSystemYear: nextElec,
          gasTransportSystemYear: nextGas,
        };
      })
    );
  }, [defaultElecTransportYear, defaultGasTransportYear]);

  const showTempMessage = (msg: string) => {
    setStatusMessage(msg);
    window.setTimeout(() => {
      setStatusMessage((prev) => (prev === msg ? null : prev));
    }, 4500);
  };

  // Load saved consumption state or URL ?sim= parameter on mount
  useEffect(() => {
    if (typeof window === 'undefined') return;

    // 1. Check if URL contains ?sim= shared snapshot
    const params = new URLSearchParams(window.location.search);
    const simParam = params.get('sim');
    if (simParam) {
      const decoded = decodeSnapshotFromBase64(simParam);
      if (decoded) {
        setAnnualKwh(decoded.annualKwh);
        setAnnualSmc(decoded.annualSmc);
        setPowerKw(decoded.powerKw);
        setIsResident(decoded.isResident);
        setIncludeNetworkLosses(decoded.includeNetworkLosses);
        setOffers(decoded.offers);
        if (decoded.profileName) setProfileNameInput(decoded.profileName);
        showTempMessage(`Dati caricati dal link personale (${decoded.profileName})`);
        return;
      }
    }

    // 2. Otherwise load from browser localStorage
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY_SIMULATOR);
      if (saved) {
        const parsed = JSON.parse(saved) as {
          annualKwh?: number;
          annualSmc?: number;
          powerKw?: number;
          isResident?: boolean;
          includeNetworkLosses?: boolean;
        };
        if (typeof parsed.annualKwh === 'number') setAnnualKwh(parsed.annualKwh);
        if (typeof parsed.annualSmc === 'number') setAnnualSmc(parsed.annualSmc);
        if (typeof parsed.powerKw === 'number') setPowerKw(parsed.powerKw);
        if (typeof parsed.isResident === 'boolean') setIsResident(parsed.isResident);
        if (typeof parsed.includeNetworkLosses === 'boolean') {
          setIncludeNetworkLosses(parsed.includeNetworkLosses);
        }
      }
    } catch {
      // Ignore
    }
  }, []);

  // Persist changes to localStorage automatically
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
          includeNetworkLosses,
          offers,
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [annualKwh, annualSmc, powerKw, isResident, includeNetworkLosses, offers]);

  // Persist named profiles library to localStorage
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(STORAGE_KEY_SAVED_PROFILES, JSON.stringify(savedProfiles));
    } catch {
      // Ignore
    }
  }, [savedProfiles]);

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

  const currentContractResult = useMemo(() => {
    return (
      calculatedResults.find((r) => r.offer.isCurrentContract) ??
      calculatedResults[0] ??
      null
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

  const handleSetCurrentContract = (id: string) => {
    setOffers((prev) =>
      prev.map((o) => ({
        ...o,
        isCurrentContract: o.id === id,
      }))
    );
    showTempMessage('Offerta impostata come "La Mia Offerta Attuale" di riferimento');
  };

  const buildCurrentSnapshot = (): SimulatorSnapshotPayload => ({
    version: 1,
    savedAt: new Date().toISOString(),
    profileName: profileNameInput.trim() || 'La Mia Fornitura Luce & Gas',
    annualKwh,
    annualSmc,
    powerKw,
    isResident,
    includeNetworkLosses,
    offers,
  });

  const applySnapshotPayload = (payload: SimulatorSnapshotPayload, sourceLabel: string) => {
    setAnnualKwh(payload.annualKwh);
    setAnnualSmc(payload.annualSmc);
    setPowerKw(payload.powerKw);
    setIsResident(payload.isResident);
    setIncludeNetworkLosses(payload.includeNetworkLosses);
    setOffers(payload.offers);
    if (payload.profileName) {
      setProfileNameInput(payload.profileName);
    }
    showTempMessage(sourceLabel);
  };

  const handleSaveProfileToBrowser = () => {
    const snap = buildCurrentSnapshot();
    const existingIdx = savedProfiles.findIndex(
      (p) => p.profileName.toLowerCase() === snap.profileName.toLowerCase()
    );
    if (existingIdx >= 0) {
      const updated = [...savedProfiles];
      updated[existingIdx] = { ...snap, id: updated[existingIdx].id };
      setSavedProfiles(updated);
      showTempMessage(`Profilo "${snap.profileName}" aggiornato nella memoria del browser`);
    } else {
      const newProfile: SavedSimulatorProfile = {
        ...snap,
        id: `prof-${Date.now()}`,
      };
      setSavedProfiles((prev) => [newProfile, ...prev]);
      showTempMessage(`Profilo "${snap.profileName}" salvato nel browser`);
    }
  };

  const handleDeleteSavedProfile = (id: string, name: string) => {
    setSavedProfiles((prev) => prev.filter((p) => p.id !== id));
    showTempMessage(`Profilo "${name}" rimosso`);
  };

  const handleDownloadJsonFile = () => {
    const snap = buildCurrentSnapshot();
    const safeSlug = snap.profileName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    const filename = `offerta-luce-gas-${safeSlug || 'dati'}.json`;
    const blob = new Blob([JSON.stringify(snap, null, 2)], {
      type: 'application/json;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showTempMessage(`File "${filename}" scaricato sul tuo dispositivo`);
  };

  const handleImportJsonFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = String(reader.result ?? '');
        const parsed = JSON.parse(text) as Partial<SimulatorSnapshotPayload>;
        if (
          parsed &&
          typeof parsed.annualKwh === 'number' &&
          typeof parsed.annualSmc === 'number' &&
          Array.isArray(parsed.offers) &&
          parsed.offers.length > 0
        ) {
          applySnapshotPayload(
            {
              version: 1,
              savedAt: parsed.savedAt ?? new Date().toISOString(),
              profileName: parsed.profileName ?? file.name.replace(/\.json$/i, ''),
              annualKwh: parsed.annualKwh,
              annualSmc: parsed.annualSmc,
              powerKw: typeof parsed.powerKw === 'number' ? parsed.powerKw : 3,
              isResident: typeof parsed.isResident === 'boolean' ? parsed.isResident : true,
              includeNetworkLosses:
                typeof parsed.includeNetworkLosses === 'boolean'
                  ? parsed.includeNetworkLosses
                  : true,
              offers: parsed.offers,
            },
            `File "${file.name}" caricato con successo!`
          );
        } else {
          showTempMessage('Il file selezionato non contiene dati validi del simulatore.');
        }
      } catch {
        showTempMessage('Errore nella lettura del file JSON.');
      }
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    };
    reader.readAsText(file);
  };

  const handleCopyShareableLink = async () => {
    try {
      const snap = buildCurrentSnapshot();
      const encoded = encodeSnapshotToBase64(snap);
      const url = new URL(window.location.href);
      url.searchParams.set('sim', encoded);
      url.hash = '#simulatore';
      const shareUrl = url.toString();
      window.history.replaceState(null, '', shareUrl);
      await navigator.clipboard.writeText(shareUrl);
      showTempMessage(
        'Link personale copiato! Salvalo nei Preferiti o inviatelo su WhatsApp/Email per ritrovare tutti i tuoi dati.'
      );
    } catch {
      showTempMessage('Link aggiornato nella barra degli indirizzi del browser.');
    }
  };

  const handleAddOffer = () => {
    const idx = offers.length + 1;
    const newOffer: SimulatedOfferInput = {
      id: `offer-${Date.now()}`,
      providerName: `Fornitore ${idx}`,
      offerName: `Offerta ${idx}`,
      pricingType: 'fixed',
      isCurrentContract: false,
      elecFixedPriceKwh: Number((officialElecKwh + 0.025).toFixed(4)),
      elecSpreadKwh: 0.02,
      elecFixedFeeYear: 114,
      elecTransportSystemYear: defaultElecTransportYear,
      autoElecTransport: true,
      gasFixedPriceSmc: Number((officialGasSmc + 0.09).toFixed(4)),
      gasSpreadSmc: 0.09,
      gasFixedFeeYear: 100,
      gasTransportSystemYear: defaultGasTransportYear,
      autoGasTransport: true,
      annualDiscountEur: 0,
    };
    setOffers((prev) => [...prev, newOffer]);
  };

  const handleDuplicateOffer = (offer: SimulatedOfferInput) => {
    const copy: SimulatedOfferInput = {
      ...offer,
      id: `offer-${Date.now()}`,
      offerName: `${offer.offerName} (Copia)`,
      isCurrentContract: false,
    };
    setOffers((prev) => [...prev, copy]);
  };

  const handleRemoveOffer = (id: string) => {
    if (offers.length <= 1) return;
    setOffers((prev) => {
      const filtered = prev.filter((o) => o.id !== id);
      if (!filtered.some((o) => o.isCurrentContract) && filtered.length > 0) {
        filtered[0] = { ...filtered[0], isCurrentContract: true };
      }
      return filtered;
    });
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
    showTempMessage('Valori predefiniti ripristinati');
  };

  return (
    <div className="space-y-8">
      {/* Editorial 2-Column Hero Split */}
      <section
        id="simulatore-panoramica"
        className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch"
      >
        <div className="lg:col-span-7 bg-gradient-to-br from-violet-50/45 via-white to-amber-50/35 border border-slate-200 border-l-4 border-l-violet-600 rounded-xl p-6 sm:p-8 flex flex-col justify-between gap-6 shadow-2xs">
          <div>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-violet-800">
              <span>Dati ufficiali auto-aggiornati</span>
              <span aria-hidden="true">·</span>
              <span>Luce IT-North: {formatEurPerKwh(officialElecKwh, 4)}</span>
              <span aria-hidden="true">·</span>
              <span>Gas ARERA CMEM,m: {formatEurPerSmc(officialGasSmc, 4)}</span>
              {data && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums text-slate-500">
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
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-gradient-to-r from-violet-600 to-indigo-600 rounded-lg hover:from-violet-700 hover:to-indigo-700 shadow-xs shadow-violet-600/20 transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              Aggiungi offerta da confrontare
            </button>
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-violet-900 bg-violet-50 border border-violet-200 rounded-lg hover:bg-violet-100/80 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-violet-700 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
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
        {/* Card 1: Indice Ufficiale Luce (Sky Accent) */}
        <div className="bg-gradient-to-b from-sky-50/55 via-white to-white border border-slate-200 border-t-4 border-t-sky-500 rounded-xl p-5 flex flex-col justify-between shadow-2xs hover:shadow-md transition-all duration-150">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-lg bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-sm shadow-sky-500/25 inline-flex items-center justify-center shrink-0">
                <Zap className="w-4 h-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-sm font-bold text-slate-900 leading-tight">
                  Indice Ufficiale Luce
                </h2>
                <span className="text-[11px] font-medium text-sky-700">Ingrosso IT-North (ENTSO-E)</span>
              </div>
            </div>
            <div className="mt-3.5 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
                {formatEurPerKwh(officialElecKwh, 4)}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-600">
              Con perdite di rete (+10%):{' '}
              <strong className="font-mono tabular-nums text-sky-900">
                {formatEurPerKwh(officialElecKwh * 1.1, 4)}
              </strong>
            </p>
          </div>
          <div className="mt-3 pt-2.5 border-t border-sky-100 text-[11px] text-slate-500 flex items-center justify-between">
            <span>Usato per offerte indicizzate</span>
            <span className="font-mono tabular-nums">
              {data?.electricity.latestWeek ? formatItDate(data.electricity.latestWeek.weekStart) : 'Live'}
            </span>
          </div>
        </div>

        {/* Card 2: Indice Ufficiale Gas ARERA (Amber Accent) */}
        <div className="bg-gradient-to-b from-amber-50/55 via-white to-white border border-slate-200 border-t-4 border-t-amber-500 rounded-xl p-5 flex flex-col justify-between shadow-2xs hover:shadow-md transition-all duration-150">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-lg bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-sm shadow-amber-500/25 inline-flex items-center justify-center shrink-0">
                <Flame className="w-4 h-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-sm font-bold text-slate-900 leading-tight">
                  Indice Ufficiale Gas
                </h2>
                <span className="text-[11px] font-medium text-amber-700">ARERA CMEM,m (PSV Italia)</span>
              </div>
            </div>
            <div className="mt-3.5 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
                {formatEurPerSmc(officialGasSmc, 4)}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-600">
              TTF Europa equiv.:{' '}
              <strong className="font-mono tabular-nums text-amber-900">
                {formatEurPerSmc(data?.gas.latestTtf?.ttfEurPerSmc, 3)}
              </strong>
            </p>
          </div>
          <div className="mt-3 pt-2.5 border-t border-amber-100 text-[11px] text-slate-500 flex items-center justify-between">
            <span>Materia gas naturale</span>
            <span className="font-mono tabular-nums">
              {data?.gas.latestArera ? formatMonthLabel(data.gas.latestArera.month) : 'Live'}
            </span>
          </div>
        </div>

        {/* Card 3: Offerta Più Conveniente (Emerald Accent) */}
        <div className="bg-gradient-to-b from-emerald-50/60 via-white to-white border border-emerald-200 border-t-4 border-t-emerald-500 rounded-xl p-5 flex flex-col justify-between shadow-2xs hover:shadow-md transition-all duration-150">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-sm shadow-emerald-500/25 inline-flex items-center justify-center shrink-0">
                <Award className="w-4 h-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-slate-900 leading-tight truncate">
                  {bestResult ? bestResult.offer.providerName : 'Migliore Offerta'}
                </h2>
                <span className="text-[11px] text-emerald-700 font-semibold truncate block">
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
              pari a <strong className="text-emerald-900">{bestResult ? formatEur(bestResult.combinedTotalMonth) : '—'}</strong> /mese (IVA incl.)
            </p>
          </div>
          <div className="mt-3 pt-2.5 border-t border-emerald-100 text-[11px] text-emerald-800 font-semibold flex items-center justify-between">
            <span>
              {bestResult && worstResult && calculatedResults.length > 1
                ? `Risparmio max: ${formatEur(worstResult.combinedTotalYear - bestResult.combinedTotalYear)}/anno`
                : 'Offerta attiva'}
            </span>
          </div>
        </div>

        {/* Card 4: Confronto Media Nazionale Eurostat (Violet Accent) */}
        <div className="bg-gradient-to-b from-violet-50/55 via-white to-white border border-slate-200 border-t-4 border-t-violet-500 rounded-xl p-5 flex flex-col justify-between shadow-2xs hover:shadow-md transition-all duration-150">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-lg bg-gradient-to-br from-violet-500 to-purple-600 text-white shadow-sm shadow-violet-500/25 inline-flex items-center justify-center shrink-0">
                <Receipt className="w-4 h-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-sm font-bold text-slate-900 leading-tight">
                  Media Bollette Italia
                </h2>
                <span className="text-[11px] font-medium text-violet-700">
                  Eurostat ({eurostatBenchmarkYear?.period ?? '—'})
                </span>
              </div>
            </div>
            <div className="mt-3.5 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
                {eurostatBenchmarkYear ? `${formatEur(eurostatBenchmarkYear.totalYear)}/anno` : '—'}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-600 font-mono tabular-nums">
              Luce {eurostatBenchmarkYear ? formatEur(eurostatBenchmarkYear.elecYear) : '—'} · Gas{' '}
              {eurostatBenchmarkYear ? formatEur(eurostatBenchmarkYear.gasYear) : '—'}
            </p>
          </div>
          <div className="mt-3 pt-2.5 border-t border-violet-100 text-[11px] text-slate-500 flex items-center justify-between">
            <span>A parità di {annualKwh} kWh e {annualSmc} Smc</span>
          </div>
        </div>
      </section>

      {/* Zero-Database Personal Save & Load Hub (Browser Profiles + JSON File + Shareable URL) */}
      <section
        id="simulatore-salvataggio"
        aria-label="Salva e ricarica la tua offerta attuale senza database"
        className="bg-gradient-to-br from-indigo-50/55 via-white to-violet-50/45 border border-indigo-200 border-l-4 border-l-indigo-600 rounded-xl p-5 sm:p-6 shadow-2xs space-y-4"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm shadow-indigo-500/25 inline-flex items-center justify-center shrink-0 mt-0.5">
              <Bookmark className="w-5 h-5" aria-hidden="true" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-bold text-slate-900">
                  Salva e Ricarica la Tua Offerta Attuale
                </h2>
                <span className="px-2 py-0.5 text-[11px] font-semibold bg-indigo-100 text-indigo-800 rounded-md">
                  Zero-Database · 100% Privato su GitHub Pages
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-1">
                I tuoi dati sono salvati in automatico nel browser. In più puoi salvare più profili (es. <em>Casa</em>, <em>Seconda Casa</em>), scaricare un file <strong>.json</strong> sul dispositivo o generare un <strong>link personale</strong> da salvare nei Preferiti senza alcun database o chiave segreta.
              </p>
            </div>
          </div>

          {/* 3 Action Methods: Save in Browser, Download/Upload JSON, Copy Personal Link */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 bg-white border border-slate-300 rounded-lg px-2.5 py-1.5">
              <input
                type="text"
                value={profileNameInput}
                onChange={(e) => setProfileNameInput(e.target.value)}
                placeholder="Nome profilo (es. Contratto Enel 2026)"
                aria-label="Nome del profilo da salvare"
                className="text-xs font-medium text-slate-900 bg-transparent focus:outline-none w-44 sm:w-52"
              />
              <button
                type="button"
                onClick={handleSaveProfileToBrowser}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-md transition-colors cursor-pointer shrink-0"
              >
                <Save className="w-3.5 h-3.5" aria-hidden="true" />
                Salva nel Browser
              </button>
            </div>

            <button
              type="button"
              onClick={handleDownloadJsonFile}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-indigo-600" aria-hidden="true" />
              Scarica File (.json)
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
              Carica File (.json)
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleImportJsonFile}
              className="hidden"
            />

            <button
              type="button"
              onClick={handleCopyShareableLink}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-violet-900 bg-violet-100/80 border border-violet-300 hover:bg-violet-200/70 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Link2 className="w-3.5 h-3.5 text-violet-700" aria-hidden="true" />
              Copia Link con i miei dati
            </button>
          </div>
        </div>

        {/* Status Toast / Feedback */}
        {statusMessage && (
          <div className="flex items-center gap-2 px-3.5 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900">
            <Check className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
            <span>{statusMessage}</span>
          </div>
        )}

        {/* Saved Profiles List in Browser */}
        {savedProfiles.length > 0 && (
          <div className="pt-3 border-t border-indigo-100 flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 mr-1">
              <FolderOpen className="w-3.5 h-3.5 text-indigo-600" aria-hidden="true" />
              I tuoi profili salvati ({savedProfiles.length}):
            </span>
            {savedProfiles.map((prof) => (
              <div
                key={prof.id}
                className="inline-flex items-center gap-1.5 bg-white border border-indigo-200 rounded-lg pl-2.5 pr-1.5 py-1 shadow-2xs"
              >
                <button
                  type="button"
                  onClick={() =>
                    applySnapshotPayload(
                      prof,
                      `Profilo "${prof.profileName}" caricato (${prof.annualKwh} kWh · ${prof.annualSmc} Smc)`
                    )
                  }
                  className="text-xs font-semibold text-indigo-950 hover:text-indigo-700 cursor-pointer flex items-center gap-1.5"
                >
                  <span>{prof.profileName}</span>
                  <span className="text-[11px] font-mono text-slate-500">
                    ({prof.annualKwh} kWh · {prof.annualSmc} Smc)
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteSavedProfile(prof.id, prof.profileName)}
                  title="Elimina profilo salvato"
                  aria-label={`Elimina profilo ${prof.profileName}`}
                  className="p-1 text-slate-400 hover:text-red-600 rounded transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        )}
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
              <NumericInput
                id="sim-annual-kwh"
                min={0}
                max={50000}
                step={50}
                fallbackOnEmpty={2700}
                value={annualKwh}
                onChange={(val) => setAnnualKwh(Math.max(0, val))}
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
              <NumericInput
                id="sim-annual-smc"
                min={0}
                max={30000}
                step={25}
                fallbackOnEmpty={1200}
                value={annualSmc}
                onChange={(val) => setAnnualSmc(Math.max(0, val))}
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
              2. La Tua Offerta Attuale e Offerte da Confrontare ({offers.length})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Inserisci i dati della tua bolletta attuale nella scheda contrassegnata con la stella e confrontala con una o più nuove offerte
            </p>
          </div>
          <button
            type="button"
            onClick={handleAddOffer}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            Nuova offerta da confrontare
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {calculatedResults.map((res) => {
            const { offer } = res;
            const isBest =
              bestResult &&
              calculatedResults.length > 1 &&
              bestResult.offer.id === offer.id;
            const isCurrent = Boolean(offer.isCurrentContract);
            const diffVsCurrentYear =
              currentContractResult && !isCurrent
                ? Number((res.combinedTotalYear - currentContractResult.combinedTotalYear).toFixed(2))
                : null;

            return (
              <div
                key={offer.id}
                className={`bg-white rounded-xl p-6 border transition-colors ${
                  isCurrent
                    ? 'border-indigo-500 border-t-4 border-t-indigo-600 shadow-xs'
                    : isBest
                      ? 'border-emerald-600 border-t-4 border-t-emerald-500 shadow-xs'
                      : 'border-slate-200'
                }`}
              >
                {/* Top Role Bar: La Mia Offerta Attuale vs Offerta Confronto */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-100">
                  <button
                    type="button"
                    onClick={() => handleSetCurrentContract(offer.id)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                      isCurrent
                        ? 'bg-indigo-600 text-white shadow-2xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-indigo-50 hover:text-indigo-700'
                    }`}
                  >
                    <Star
                      className={`w-3.5 h-3.5 ${isCurrent ? 'fill-amber-300 text-amber-300' : ''}`}
                      aria-hidden="true"
                    />
                    {isCurrent ? 'La Mia Offerta Attuale (Riferimento)' : 'Imposta come Mia Offerta Attuale'}
                  </button>

                  <div className="flex items-center gap-1.5">
                    {isBest && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-700">
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        Più conveniente
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDuplicateOffer(offer)}
                      title="Duplica offerta"
                      aria-label="Duplica offerta"
                      className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    {offers.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveOffer(offer.id)}
                        title="Rimuovi offerta"
                        aria-label="Rimuovi offerta"
                        className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>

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
                          <NumericInput
                            step={0.001}
                            min={0}
                            value={offer.elecSpreadKwh}
                            onChange={(val) =>
                              handleUpdateOffer(offer.id, 'elecSpreadKwh', val)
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
                          <NumericInput
                            step={0.005}
                            min={0}
                            value={offer.elecFixedPriceKwh}
                            onChange={(val) =>
                              handleUpdateOffer(offer.id, 'elecFixedPriceKwh', val)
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
                        <NumericInput
                          step={6}
                          min={0}
                          value={offer.elecFixedFeeYear}
                          onChange={(val) =>
                            handleUpdateOffer(offer.id, 'elecFixedFeeYear', val)
                          }
                          className="w-full px-3 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-slate-900"
                        />
                        <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-slate-400 font-mono">
                          €/anno
                        </span>
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <label className="block text-[11px] text-slate-600">
                          Trasporto, Contatore e Oneri Sistema Luce
                        </label>
                        {offer.autoElecTransport !== false ? (
                          <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-sky-50 text-sky-700 border border-sky-200 rounded">
                            Auto ARERA
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setOffers((prev) =>
                                prev.map((o) =>
                                  o.id === offer.id
                                    ? {
                                        ...o,
                                        autoElecTransport: true,
                                        elecTransportSystemYear: defaultElecTransportYear,
                                      }
                                    : o
                                )
                              );
                            }}
                            className="text-[10px] font-semibold text-sky-700 hover:underline cursor-pointer"
                          >
                            Ricalcola Auto ARERA
                          </button>
                        )}
                      </div>
                      <div className="relative">
                        <NumericInput
                          step={5}
                          min={0}
                          value={offer.elecTransportSystemYear}
                          onChange={(val) => {
                            setOffers((prev) =>
                              prev.map((o) =>
                                o.id === offer.id
                                  ? {
                                      ...o,
                                      elecTransportSystemYear: val,
                                      autoElecTransport: val === defaultElecTransportYear,
                                    }
                                  : o
                              )
                            );
                          }}
                          className="w-full px-3 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-slate-900"
                        />
                        <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-slate-400 font-mono">
                          €/anno
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-500 mt-1">
                        Fisso 22,8€ + Potenza {powerKw} kW + Oneri su {annualKwh} kWh
                      </p>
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
                          <NumericInput
                            step={0.01}
                            min={0}
                            value={offer.gasSpreadSmc}
                            onChange={(val) =>
                              handleUpdateOffer(offer.id, 'gasSpreadSmc', val)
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
                          <NumericInput
                            step={0.01}
                            min={0}
                            value={offer.gasFixedPriceSmc}
                            onChange={(val) =>
                              handleUpdateOffer(offer.id, 'gasFixedPriceSmc', val)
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
                        <NumericInput
                          step={6}
                          min={0}
                          value={offer.gasFixedFeeYear}
                          onChange={(val) =>
                            handleUpdateOffer(offer.id, 'gasFixedFeeYear', val)
                          }
                          className="w-full px-3 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-slate-900"
                        />
                        <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-slate-400 font-mono">
                          €/anno
                        </span>
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <label className="block text-[11px] text-slate-600">
                          Trasporto, Distribuzione e Oneri Gas
                        </label>
                        {offer.autoGasTransport !== false ? (
                          <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 rounded">
                            Auto ARERA
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setOffers((prev) =>
                                prev.map((o) =>
                                  o.id === offer.id
                                    ? {
                                        ...o,
                                        autoGasTransport: true,
                                        gasTransportSystemYear: defaultGasTransportYear,
                                      }
                                    : o
                                )
                              );
                            }}
                            className="text-[10px] font-semibold text-amber-700 hover:underline cursor-pointer"
                          >
                            Ricalcola Auto ARERA
                          </button>
                        )}
                      </div>
                      <div className="relative">
                        <NumericInput
                          step={5}
                          min={0}
                          value={offer.gasTransportSystemYear}
                          onChange={(val) => {
                            setOffers((prev) =>
                              prev.map((o) =>
                                o.id === offer.id
                                  ? {
                                      ...o,
                                      gasTransportSystemYear: val,
                                      autoGasTransport: val === defaultGasTransportYear,
                                    }
                                  : o
                              )
                            );
                          }}
                          className="w-full px-3 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-slate-900"
                        />
                        <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-slate-400 font-mono">
                          €/anno
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-500 mt-1">
                        Fisso 69,6€ + Rete/Oneri su {annualSmc} Smc
                      </p>
                    </div>
                  </div>
                </div>

                {/* Optional Annual Discount Row */}
                <div className="py-3 border-t border-slate-100 flex items-center justify-between gap-4">
                  <label className="text-xs text-slate-600">
                    Sconto / Bonus annuo in bolletta (opzionale):
                  </label>
                  <div className="relative w-36">
                    <NumericInput
                      step={5}
                      min={0}
                      value={offer.annualDiscountEur}
                      onChange={(val) =>
                        handleUpdateOffer(offer.id, 'annualDiscountEur', val)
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

                  {/* Direct Comparison Banner against "La Mia Offerta Attuale" */}
                  {diffVsCurrentYear !== null && currentContractResult && (
                    <div
                      className={`mt-2 px-3.5 py-2.5 rounded-lg border text-xs flex items-center justify-between gap-2 ${
                        diffVsCurrentYear < 0
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                          : diffVsCurrentYear > 0
                            ? 'bg-amber-50 border-amber-200 text-amber-950'
                            : 'bg-slate-50 border-slate-200 text-slate-700'
                      }`}
                    >
                      <span className="font-medium">
                        Rispetto a <strong>{currentContractResult.offer.providerName}</strong>:
                      </span>
                      <span className="font-mono font-bold tabular-nums">
                        {diffVsCurrentYear < 0
                          ? `Risparmi ${formatEur(Math.abs(diffVsCurrentYear))}/anno (${formatEur(Math.abs(diffVsCurrentYear) / 12)}/mese)`
                          : diffVsCurrentYear > 0
                            ? `+${formatEur(diffVsCurrentYear)}/anno (+${formatEur(diffVsCurrentYear / 12)}/mese)`
                            : 'Stessa spesa annua'}
                      </span>
                    </div>
                  )}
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
