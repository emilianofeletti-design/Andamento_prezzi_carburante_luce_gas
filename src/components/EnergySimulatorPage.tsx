import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Bookmark,
  Calculator,
  Check,
  Copy,
  Download,
  ExternalLink,
  Flame,
  FolderOpen,
  Info,
  Link2,
  Lock,
  Plus,
  Receipt,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  TrendingDown,
  TrendingUp,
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
import type {
  EnergyMarketResponse,
  MarketOfferCatalogItem,
  MarketOfferCategory,
  MarketOffersCatalogResponse,
} from '../types/market.ts';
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
  isVulnerableOnly?: boolean;    // Se true, riservata ai Clienti Vulnerabili ARERA
  offerUrl?: string;             // Link diretto ufficiale all'offerta o sito fornitore
}

export interface SimulatorSnapshotPayload {
  version: 1;
  savedAt: string;
  profileName: string;
  annualKwh: number;
  annualSmc: number;
  powerKw: number;
  isResident: boolean;
  isVulnerable?: boolean;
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
        isVulnerable: typeof parsed.isVulnerable === 'boolean' ? parsed.isVulnerable : false,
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

function sanitizeExternalUrl(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim().replace(/^"|"$/g, '');
  if (!trimmed) return undefined;
  const withScheme = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : /^www\.|^[a-z0-9-]+\.[a-z]{2,}/i.test(trimmed)
      ? `https://${trimmed}`
      : '';
  if (!withScheme) return undefined;
  try {
    const parsed = new URL(withScheme);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
}

const CLIENT_CATALOG_BLUEPRINTS: Array<
  Omit<MarketOfferCatalogItem, 'elecFixedPriceKwh' | 'gasFixedPriceSmc' | 'updatedAt'>
> = [
  {
    id: 'cat-arera-tutela-vulnerabili',
    providerName: 'ARERA — Servizio Tutela Vulnerabili',
    offerName: 'Condizioni Regolate ARERA (Maggior Tutela / Vulnerabili)',
    category: 'tutela-arera',
    categoryLabel: 'Solo Clienti Vulnerabili ARERA',
    pricingType: 'indexed',
    elecSpreadKwh: 0.0,
    elecFixedOverPunDeltaKwh: 0.0,
    elecFixedFeeYear: 58,
    gasSpreadSmc: 0.0,
    gasFixedOverPsvDeltaSmc: 0.0,
    gasFixedFeeYear: 63,
    annualDiscountEur: 0,
    contractDurationMonths: 12,
    requiresVulnerability: true,
    offerUrl: 'https://www.arera.it/consumatori/clienti-vulnerabili-e-servizio-tutele-graduali-1',
    highlightNote:
      'Attivabile SOLO con requisiti ARERA: età >75 anni, Bonus Sociale ISEE, Legge 104, apparecchi salvavita, abitazione di emergenza o isola minore.',
  },
  {
    id: 'cat-octopus-fissa-12m',
    providerName: 'Octopus Energy',
    offerName: 'Octopus Fissa 12M Dual',
    category: 'mercato-fisso',
    categoryLabel: 'Mercato Libero · Prezzo Fisso',
    pricingType: 'fixed',
    elecSpreadKwh: 0.012,
    elecFixedOverPunDeltaKwh: 0.014,
    elecFixedFeeYear: 96,
    gasSpreadSmc: 0.06,
    gasFixedOverPsvDeltaSmc: 0.065,
    gasFixedFeeYear: 96,
    annualDiscountEur: 0,
    contractDurationMonths: 12,
    offerUrl: 'https://octopusenergy.it/le-nostre-tariffe',
    highlightNote:
      'Prezzo materia prima bloccato 12 mesi e quota di commercializzazione tra le più basse del mercato libero (96 €/anno).',
  },
  {
    id: 'cat-octopus-flex',
    providerName: 'Octopus Energy',
    offerName: 'Octopus Flex (PUN + PSV)',
    category: 'mercato-indicizzato',
    categoryLabel: 'Mercato Libero · Indicizzata',
    pricingType: 'indexed',
    elecSpreadKwh: 0.011,
    elecFixedOverPunDeltaKwh: 0.011,
    elecFixedFeeYear: 96,
    gasSpreadSmc: 0.08,
    gasFixedOverPsvDeltaSmc: 0.08,
    gasFixedFeeYear: 96,
    annualDiscountEur: 0,
    contractDurationMonths: 12,
    offerUrl: 'https://octopusenergy.it/le-nostre-tariffe',
    highlightNote:
      'Tariffa indicizzata a PUN e PSV con spread ridotto (+0,011 €/kWh) e commercializzazione contenuta.',
  },
  {
    id: 'cat-nen-rata-costante',
    providerName: 'NeN (Gruppo A2A)',
    offerName: 'NeN Special Prezzo Fisso 12M',
    category: 'mercato-fisso',
    categoryLabel: 'Mercato Libero · Prezzo Fisso',
    pricingType: 'fixed',
    elecSpreadKwh: 0.016,
    elecFixedOverPunDeltaKwh: 0.016,
    elecFixedFeeYear: 96,
    gasSpreadSmc: 0.07,
    gasFixedOverPsvDeltaSmc: 0.07,
    gasFixedFeeYear: 96,
    annualDiscountEur: 36,
    contractDurationMonths: 12,
    offerUrl: 'https://nen.it/',
    highlightNote:
      'Prezzo bloccato 12 mesi in rata mensile costante con bonus benvenuto Dual Fuel di 36 €/anno.',
  },
  {
    id: 'cat-sorgenia-next-sunlight',
    providerName: 'Sorgenia',
    offerName: 'Next Energy Sunlight Dual',
    category: 'mercato-indicizzato',
    categoryLabel: 'Mercato Libero · Indicizzata',
    pricingType: 'indexed',
    elecSpreadKwh: 0.015,
    elecFixedOverPunDeltaKwh: 0.015,
    elecFixedFeeYear: 114,
    gasSpreadSmc: 0.08,
    gasFixedOverPsvDeltaSmc: 0.08,
    gasFixedFeeYear: 114,
    annualDiscountEur: 40,
    contractDurationMonths: 12,
    offerUrl: 'https://www.sorgenia.it/offerte-luce-e-gas-casa',
    highlightNote:
      'Indicizzata a PUN e PSV con sconto fedeltà e bonus benvenuto Dual Luce+Gas di 40 €/anno.',
  },
  {
    id: 'cat-edison-dynamic',
    providerName: 'Edison Energia',
    offerName: 'Edison Dynamic Luce e Gas',
    category: 'mercato-indicizzato',
    categoryLabel: 'Mercato Libero · Indicizzata',
    pricingType: 'indexed',
    elecSpreadKwh: 0.018,
    elecFixedOverPunDeltaKwh: 0.018,
    elecFixedFeeYear: 120,
    gasSpreadSmc: 0.085,
    gasFixedOverPsvDeltaSmc: 0.085,
    gasFixedFeeYear: 120,
    annualDiscountEur: 30,
    contractDurationMonths: 12,
    offerUrl: 'https://www.edisonenergia.it/edison/casa/luce-e-gas',
    highlightNote:
      'Offerta indicizzata con fascia di spread progressiva e bonus attivazione digitale.',
  },
  {
    id: 'cat-a2a-click-fisso',
    providerName: 'A2A Energia',
    offerName: 'A2A Click Prezzo Fisso 12M',
    category: 'mercato-fisso',
    categoryLabel: 'Mercato Libero · Prezzo Fisso',
    pricingType: 'fixed',
    elecSpreadKwh: 0.019,
    elecFixedOverPunDeltaKwh: 0.019,
    elecFixedFeeYear: 114,
    gasSpreadSmc: 0.075,
    gasFixedOverPsvDeltaSmc: 0.075,
    gasFixedFeeYear: 114,
    annualDiscountEur: 0,
    contractDurationMonths: 12,
    offerUrl: 'https://www.a2a.it/casa/luce-gas',
    highlightNote:
      'Prezzo fisso bloccato per 12 mesi attivabile online con quota fissa di 9,50 €/mese per fornitura.',
  },
  {
    id: 'cat-a2a-easy-ingrosso',
    providerName: 'A2A Energia',
    offerName: 'A2A Easy (Zero Spread)',
    category: 'mercato-indicizzato',
    categoryLabel: 'Mercato Libero · Indicizzata',
    pricingType: 'indexed',
    elecSpreadKwh: 0.0,
    elecFixedOverPunDeltaKwh: 0.0,
    elecFixedFeeYear: 150,
    gasSpreadSmc: 0.0,
    gasFixedOverPsvDeltaSmc: 0.0,
    gasFixedFeeYear: 150,
    annualDiscountEur: 0,
    contractDurationMonths: 12,
    offerUrl: 'https://www.a2a.it/casa/luce-gas',
    highlightNote:
      'Energia e gas al puro prezzo all’ingrosso (Zero Spread su PUN e PSV): ideale per chi ha consumi medio-alti.',
  },
  {
    id: 'cat-iren-self-fisso',
    providerName: 'Iren Mercato',
    offerName: 'Iren Self Luce e Gas Fisso',
    category: 'mercato-fisso',
    categoryLabel: 'Mercato Libero · Prezzo Fisso',
    pricingType: 'fixed',
    elecSpreadKwh: 0.02,
    elecFixedOverPunDeltaKwh: 0.02,
    elecFixedFeeYear: 120,
    gasSpreadSmc: 0.08,
    gasFixedOverPsvDeltaSmc: 0.08,
    gasFixedFeeYear: 120,
    annualDiscountEur: 20,
    contractDurationMonths: 12,
    offerUrl: 'https://www.irenlucegas.it/casa/offerte-luce/iren-web-self-prezzo-fisso-luce',
    highlightNote:
      'Tariffa web a prezzo fisso per 12 mesi con gestione digitale e addebito diretto.',
  },
  {
    id: 'cat-plenitude-fixa-time',
    providerName: 'Eni Plenitude',
    offerName: 'Fixa Time Web (Sconto RID)',
    category: 'mercato-fisso',
    categoryLabel: 'Mercato Libero · Prezzo Fisso',
    pricingType: 'fixed',
    elecSpreadKwh: 0.023,
    elecFixedOverPunDeltaKwh: 0.023,
    elecFixedFeeYear: 144,
    gasSpreadSmc: 0.09,
    gasFixedOverPsvDeltaSmc: 0.09,
    gasFixedFeeYear: 144,
    annualDiscountEur: 24,
    contractDurationMonths: 12,
    offerUrl: 'https://eniplenitude.com/offerta/casa/gas-e-luce',
    highlightNote:
      'Corrispettivi fissi per 12 mesi con sconto domiciliazione bancaria di 24 €/anno.',
  },
  {
    id: 'cat-plenitude-trend-casa',
    providerName: 'Eni Plenitude',
    offerName: 'Trend Casa Luce e Gas',
    category: 'mercato-indicizzato',
    categoryLabel: 'Mercato Libero · Indicizzata',
    pricingType: 'indexed',
    elecSpreadKwh: 0.022,
    elecFixedOverPunDeltaKwh: 0.022,
    elecFixedFeeYear: 144,
    gasSpreadSmc: 0.1,
    gasFixedOverPsvDeltaSmc: 0.1,
    gasFixedFeeYear: 144,
    annualDiscountEur: 24,
    contractDurationMonths: 12,
    offerUrl: 'https://eniplenitude.com/offerta/casa/gas-e-luce',
    highlightNote:
      'Offerta indicizzata a PUN e PSV di Eni Plenitude con sconto addebito diretto.',
  },
  {
    id: 'cat-enel-fix-web',
    providerName: 'Enel Energia',
    offerName: 'Enel Fix Web Luce & Gas',
    category: 'mercato-fisso',
    categoryLabel: 'Mercato Libero · Prezzo Fisso',
    pricingType: 'fixed',
    elecSpreadKwh: 0.025,
    elecFixedOverPunDeltaKwh: 0.025,
    elecFixedFeeYear: 144,
    gasSpreadSmc: 0.095,
    gasFixedOverPsvDeltaSmc: 0.095,
    gasFixedFeeYear: 144,
    annualDiscountEur: 0,
    contractDurationMonths: 12,
    offerUrl: 'https://www.enel.it/it-it/offerte-luce',
    highlightNote:
      'Prezzo componente energia e materia prima gas bloccato per 12 mesi con attivazione web.',
  },
  {
    id: 'cat-enel-flex',
    providerName: 'Enel Energia',
    offerName: 'Enel Flex Dual',
    category: 'mercato-indicizzato',
    categoryLabel: 'Mercato Libero · Indicizzata',
    pricingType: 'indexed',
    elecSpreadKwh: 0.024,
    elecFixedOverPunDeltaKwh: 0.024,
    elecFixedFeeYear: 144,
    gasSpreadSmc: 0.11,
    gasFixedOverPsvDeltaSmc: 0.11,
    gasFixedFeeYear: 144,
    annualDiscountEur: 0,
    contractDurationMonths: 12,
    offerUrl: 'https://www.enel.it/it-it/offerte-luce',
    highlightNote:
      'Prezzo indicizzato mensilmente al PUN e al PSV con contributo al consumo.',
  },
  {
    id: 'cat-hera-piu-controllo-flat',
    providerName: 'Hera Comm',
    offerName: 'Più Controllo Flat Active',
    category: 'mercato-fisso',
    categoryLabel: 'Mercato Libero · Prezzo Fisso',
    pricingType: 'fixed',
    elecSpreadKwh: 0.022,
    elecFixedOverPunDeltaKwh: 0.022,
    elecFixedFeeYear: 144,
    gasSpreadSmc: 0.088,
    gasFixedOverPsvDeltaSmc: 0.088,
    gasFixedFeeYear: 144,
    annualDiscountEur: 30,
    contractDurationMonths: 12,
    offerUrl: 'https://heracomm.gruppohera.it/casa/offerte-luce-gas',
    highlightNote:
      'Prezzo fisso 12 mesi con bonus benvenuto Dual di 30 €/anno.',
  },
  {
    id: 'cat-arera-placet-variabile',
    providerName: 'PLACET Variabile (Standard ARERA)',
    offerName: 'Offerta PLACET Domestici Variabile',
    category: 'placet-arera',
    categoryLabel: 'PLACET Standard ARERA',
    pricingType: 'indexed',
    elecSpreadKwh: 0.025,
    elecFixedOverPunDeltaKwh: 0.025,
    elecFixedFeeYear: 144,
    gasSpreadSmc: 0.095,
    gasFixedOverPsvDeltaSmc: 0.095,
    gasFixedFeeYear: 144,
    annualDiscountEur: 0,
    contractDurationMonths: 12,
    offerUrl: 'https://www.arera.it/consumatori/offerte-standard-per-i-clienti-finali-placet',
    highlightNote:
      'Condizioni contrattuali interamente fissate da ARERA (Delibera 555/2017/R/com) obbligatorie per tutti i venditori.',
  },
];

const BLUEPRINT_URL_BY_ID = new Map<string, string>(
  CLIENT_CATALOG_BLUEPRINTS.filter((bp) => Boolean(bp.offerUrl)).map((bp) => [
    bp.id,
    bp.offerUrl as string,
  ])
);

function recalibrateCatalogOffers(
  items: MarketOfferCatalogItem[],
  punKwh: number,
  psvSmc: number
): MarketOfferCatalogItem[] {
  return items.map((item) => ({
    ...item,
    offerUrl: sanitizeExternalUrl(item.offerUrl) ?? BLUEPRINT_URL_BY_ID.get(item.id),
    elecFixedPriceKwh:
      typeof item.elecFixedOverPunDeltaKwh === 'number'
        ? Number((punKwh + item.elecFixedOverPunDeltaKwh).toFixed(4))
        : item.elecFixedPriceKwh,
    gasFixedPriceSmc:
      typeof item.gasFixedOverPsvDeltaSmc === 'number'
        ? Number((psvSmc + item.gasFixedOverPsvDeltaSmc).toFixed(4))
        : item.gasFixedPriceSmc,
  }));
}

function parseAreraCsvOrJsonOffers(
  rawText: string,
  punKwh: number,
  psvSmc: number
): MarketOfferCatalogItem[] {
  const trimmed = rawText.trim();
  const nowIso = new Date().toISOString();

  // 1. JSON format (either MarketOffersCatalogResponse or array of offers)
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    const parsed = JSON.parse(trimmed) as
      | MarketOffersCatalogResponse
      | MarketOfferCatalogItem[];
    const list = Array.isArray(parsed) ? parsed : parsed.offers;
    if (Array.isArray(list) && list.length > 0) {
      const normalized = list.map((entry) => {
        const rawEntry = entry as MarketOfferCatalogItem & {
          url?: string;
          url_offerta?: string;
          URL_OFFERTA?: string;
          url_sito_venditore?: string;
          URL_SITO_VENDITORE?: string;
        };
        const resolvedUrl = sanitizeExternalUrl(
          rawEntry.offerUrl ??
            rawEntry.url_offerta ??
            rawEntry.URL_OFFERTA ??
            rawEntry.url ??
            rawEntry.url_sito_venditore ??
            rawEntry.URL_SITO_VENDITORE
        );
        return {
          ...entry,
          offerUrl: resolvedUrl,
        };
      });
      return recalibrateCatalogOffers(normalized, punKwh, psvSmc);
    }
  }

  // 2. Official ARERA Il Portale Offerte XML format (PO_Offerte_E/G/D_MLIBERO_*.xml)
  if (trimmed.startsWith('<')) {
    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(trimmed, 'application/xml');
    const offerNodes = Array.from(xmlDoc.getElementsByTagName('offerta'));
    if (offerNodes.length > 0) {
      const getTagText = (el: Element, tagName: string): string => {
        const found = el.getElementsByTagName(tagName)[0];
        return found?.textContent?.trim() ?? '';
      };

      const xmlOffers: MarketOfferCatalogItem[] = [];
      for (let i = 0; i < Math.min(offerNodes.length, 80); i++) {
        const node = offerNodes[i];
        const tipoCliente = getTagText(node, 'TIPO_CLIENTE');
        // Keep domestic offers ('01') or unspecified
        if (tipoCliente && tipoCliente !== '01') continue;

        const providerName =
          getTagText(node, 'DENOMINAZIONE_VENDITORE') ||
          getTagText(node, 'PIVA_UTENTE') ||
          `Fornitore ARERA ${i + 1}`;
        const offerName =
          getTagText(node, 'NOME_OFFERTA') ||
          getTagText(node, 'COD_OFFERTA') ||
          `Offerta ARERA ${i + 1}`;
        const tipoOfferta = getTagText(node, 'TIPO_OFFERTA'); // 01=Fisso, 02=Variabile
        const isFixed = tipoOfferta === '01';
        const pricingType: 'fixed' | 'indexed' = isFixed ? 'fixed' : 'indexed';

        const urlOfferta = sanitizeExternalUrl(getTagText(node, 'URL_OFFERTA'));
        const urlSito = sanitizeExternalUrl(getTagText(node, 'URL_SITO_VENDITORE'));
        const resolvedUrl = urlOfferta ?? urlSito;

        // Parse energy/gas unit price and fixed annual fee from ComponenteImpresa blocks
        let elecFee = 120;
        let gasFee = 120;
        let elecUnitPrice: number | null = null;
        let gasUnitPrice: number | null = null;

        const compNodes = Array.from(node.getElementsByTagName('ComponenteImpresa'));
        for (const comp of compNodes) {
          const tip = getTagText(comp, 'TIPOLOGIA'); // 01=Fissa, 02=Consumo
          const udm = getTagText(comp, 'UNITA_MISURA'); // 01=€/anno, 03=€/kWh, 04=€/Smc
          const rawVal = getTagText(comp, 'PREZZO').replace(',', '.');
          const val = Number.parseFloat(rawVal);
          if (!Number.isFinite(val)) continue;
          if (tip === '01' && udm === '01' && val > 0 && val < 500) {
            elecFee = Number(val.toFixed(2));
            gasFee = Number(val.toFixed(2));
          } else if (udm === '03' && val > 0 && val < 2) {
            elecUnitPrice = Number(val.toFixed(4));
          } else if (udm === '04' && val > 0 && val < 5) {
            gasUnitPrice = Number(val.toFixed(4));
          }
        }

        const elecSpread = isFixed
          ? 0.018
          : elecUnitPrice !== null && elecUnitPrice < 0.1
            ? elecUnitPrice
            : 0.018;
        const elecFixed =
          isFixed && elecUnitPrice !== null
            ? elecUnitPrice
            : Number((punKwh + elecSpread).toFixed(4));

        const gasSpread = isFixed
          ? 0.085
          : gasUnitPrice !== null && gasUnitPrice < 0.3
            ? gasUnitPrice
            : 0.085;
        const gasFixed =
          isFixed && gasUnitPrice !== null
            ? gasUnitPrice
            : Number((psvSmc + gasSpread).toFixed(4));

        xmlOffers.push({
          id: `imported-arera-xml-${Date.now()}-${i}`,
          providerName,
          offerName,
          category: isFixed ? 'mercato-fisso' : 'mercato-indicizzato',
          categoryLabel: isFixed ? 'ARERA XML · Prezzo Fisso' : 'ARERA XML · Indicizzata',
          pricingType,
          elecFixedPriceKwh: elecFixed,
          elecSpreadKwh: elecSpread,
          elecFixedOverPunDeltaKwh: Number((elecFixed - punKwh).toFixed(4)),
          elecFixedFeeYear: elecFee,
          gasFixedPriceSmc: gasFixed,
          gasSpreadSmc: gasSpread,
          gasFixedOverPsvDeltaSmc: Number((gasFixed - psvSmc).toFixed(4)),
          gasFixedFeeYear: gasFee,
          annualDiscountEur: 0,
          contractDurationMonths: 12,
          offerUrl: resolvedUrl,
          highlightNote: resolvedUrl
            ? 'Importata da Open Data XML ARERA con link diretto <URL_OFFERTA>.'
            : 'Importata da file Open Data XML ARERA Portale Offerte.',
          updatedAt: nowIso,
        });
      }
      if (xmlOffers.length > 0) return xmlOffers;
    }
  }

  // 3. CSV format (e.g. ARERA Il Portale Offerte CSV or custom CSV with semicolon/comma)
  const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];
  const sep = lines[0].includes(';') ? ';' : ',';
  const headers = lines[0]
    .split(sep)
    .map((h) => h.trim().toLowerCase().replace(/^"|"$/g, ''));

  const findCol = (patterns: RegExp[]) =>
    headers.findIndex((h) => patterns.some((p) => p.test(h)));

  const provIdx = findCol([/denominazione|venditore|fornitore|provider|ragione/i]);
  const nameIdx = findCol([/nome_offerta|offerta|offer_name|titolo/i]);
  const typeIdx = findCol([/tipo_prezzo|tipologia|pricing|fisso|variabile/i]);
  const elecPriceIdx = findCol([/prezzo_luce|prezzo_kwh|pe_fisso|elec_price|corrispettivo_luce/i]);
  const elecSpreadIdx = findCol([/spread_luce|spread_pun|alpha|elec_spread/i]);
  const elecFeeIdx = findCol([/quota_fissa_luce|pcv|commercializzazione_luce|elec_fee/i]);
  const gasPriceIdx = findCol([/prezzo_gas|prezzo_smc|gas_price|corrispettivo_gas/i]);
  const gasSpreadIdx = findCol([/spread_gas|spread_psv|gas_spread/i]);
  const gasFeeIdx = findCol([/quota_fissa_gas|qvd|commercializzazione_gas|gas_fee/i]);
  const discIdx = findCol([/sconto|bonus|discount/i]);
  const offerUrlIdx = findCol([/url_offerta|offer_url|link_offerta|scheda_url/i]);
  const siteUrlIdx = findCol([/url_sito|sito_venditore|website|link|url/i]);

  const parseNum = (val: string | undefined, fallback: number): number => {
    if (!val) return fallback;
    const cleaned = val.replace(/^"|"$/g, '').replace(',', '.').trim();
    const n = Number.parseFloat(cleaned);
    return Number.isFinite(n) ? n : fallback;
  };

  const imported: MarketOfferCatalogItem[] = [];
  for (let i = 1; i < Math.min(lines.length, 60); i++) {
    const cols = lines[i].split(sep).map((c) => c.trim().replace(/^"|"$/g, ''));
    const providerName = (provIdx >= 0 ? cols[provIdx] : cols[0]) || `Fornitore ${i}`;
    const offerName = (nameIdx >= 0 ? cols[nameIdx] : cols[1]) || `Offerta ${i}`;
    const rawType = (typeIdx >= 0 ? cols[typeIdx] : '').toLowerCase();
    const isFixed = rawType.includes('fiss') || rawType === 'fixed' || rawType === '01';
    const pricingType: 'fixed' | 'indexed' = isFixed ? 'fixed' : 'indexed';

    const elecSpread = parseNum(elecSpreadIdx >= 0 ? cols[elecSpreadIdx] : undefined, 0.018);
    const elecFixed = parseNum(
      elecPriceIdx >= 0 ? cols[elecPriceIdx] : undefined,
      Number((punKwh + elecSpread).toFixed(4))
    );
    const elecFee = parseNum(elecFeeIdx >= 0 ? cols[elecFeeIdx] : undefined, 120);

    const gasSpread = parseNum(gasSpreadIdx >= 0 ? cols[gasSpreadIdx] : undefined, 0.085);
    const gasFixed = parseNum(
      gasPriceIdx >= 0 ? cols[gasPriceIdx] : undefined,
      Number((psvSmc + gasSpread).toFixed(4))
    );
    const gasFee = parseNum(gasFeeIdx >= 0 ? cols[gasFeeIdx] : undefined, 114);
    const discount = parseNum(discIdx >= 0 ? cols[discIdx] : undefined, 0);
    const resolvedUrl =
      sanitizeExternalUrl(offerUrlIdx >= 0 ? cols[offerUrlIdx] : undefined) ??
      sanitizeExternalUrl(siteUrlIdx >= 0 ? cols[siteUrlIdx] : undefined);

    imported.push({
      id: `imported-arera-${Date.now()}-${i}`,
      providerName,
      offerName,
      category: isFixed ? 'mercato-fisso' : 'mercato-indicizzato',
      categoryLabel: isFixed ? 'Importata · Prezzo Fisso' : 'Importata · Indicizzata',
      pricingType,
      elecFixedPriceKwh: elecFixed,
      elecSpreadKwh: elecSpread,
      elecFixedOverPunDeltaKwh: Number((elecFixed - punKwh).toFixed(4)),
      elecFixedFeeYear: elecFee,
      gasFixedPriceSmc: gasFixed,
      gasSpreadSmc: gasSpread,
      gasFixedOverPsvDeltaSmc: Number((gasFixed - psvSmc).toFixed(4)),
      gasFixedFeeYear: gasFee,
      annualDiscountEur: discount,
      contractDurationMonths: 12,
      offerUrl: resolvedUrl,
      highlightNote: resolvedUrl
        ? 'Offerta caricata da CSV/Open Data ARERA con link diretto all’offerta.'
        : 'Offerta caricata da file CSV/Open Data ARERA Portale Offerte.',
      updatedAt: nowIso,
    });
  }

  return imported;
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
  const [isVulnerable, setIsVulnerable] = useState<boolean>(false);
  const [showVulnerableInfo, setShowVulnerableInfo] = useState<boolean>(false);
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
  const areraCatalogInputRef = useRef<HTMLInputElement | null>(null);

  const [catalogCategoryFilter, setCatalogCategoryFilter] = useState<'all' | MarketOfferCategory>('all');
  const [rawCatalogItems, setRawCatalogItems] = useState<MarketOfferCatalogItem[]>(() =>
    CLIENT_CATALOG_BLUEPRINTS.map((bp) => ({
      ...bp,
      elecFixedPriceKwh: Number((officialElecKwh + bp.elecFixedOverPunDeltaKwh).toFixed(4)),
      gasFixedPriceSmc: Number((officialGasSmc + bp.gasFixedOverPsvDeltaSmc).toFixed(4)),
      updatedAt: new Date().toISOString(),
    }))
  );
  const [catalogFetchedAt, setCatalogFetchedAt] = useState<string>(new Date().toISOString());

  // Automatically load the Market Offers Catalog on app open (works both via live API, static JSON, or instant browser blueprint without requiring GitHub Actions)
  useEffect(() => {
    let active = true;
    async function loadCatalogOnOpen() {
      try {
        const res = await fetch('/api/energy/offers');
        const ct = res.headers.get('content-type') ?? '';
        if (res.ok && ct.includes('application/json')) {
          const json = (await res.json()) as MarketOffersCatalogResponse;
          if (active && Array.isArray(json.offers) && json.offers.length > 0) {
            setRawCatalogItems(json.offers);
            setCatalogFetchedAt(json.fetchedAt);
            return;
          }
        }
      } catch {
        // Fallback to static or client-calibrated catalog
      }

      try {
        const staticRes = await fetch('./data/market-offers.json');
        if (staticRes.ok) {
          const json = (await staticRes.json()) as MarketOffersCatalogResponse;
          if (active && Array.isArray(json.offers) && json.offers.length > 0) {
            setRawCatalogItems(json.offers);
            setCatalogFetchedAt(json.fetchedAt);
          }
        }
      } catch {
        // Client-side blueprint is already active and auto-calibrated
      }
    }
    void loadCatalogOnOpen();
    return () => {
      active = false;
    };
  }, []);

  // Dynamically recalibrate all catalog offers in real time whenever officialElecKwh or officialGasSmc changes on app open
  const liveCalibratedCatalog = useMemo<MarketOfferCatalogItem[]>(
    () => recalibrateCatalogOffers(rawCatalogItems, officialElecKwh, officialGasSmc),
    [rawCatalogItems, officialElecKwh, officialGasSmc]
  );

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
        setIsVulnerable(Boolean(decoded.isVulnerable));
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
          isVulnerable?: boolean;
          includeNetworkLosses?: boolean;
        };
        if (typeof parsed.annualKwh === 'number') setAnnualKwh(parsed.annualKwh);
        if (typeof parsed.annualSmc === 'number') setAnnualSmc(parsed.annualSmc);
        if (typeof parsed.powerKw === 'number') setPowerKw(parsed.powerKw);
        if (typeof parsed.isResident === 'boolean') setIsResident(parsed.isResident);
        if (typeof parsed.isVulnerable === 'boolean') setIsVulnerable(parsed.isVulnerable);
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
          isVulnerable,
          includeNetworkLosses,
          offers,
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [annualKwh, annualSmc, powerKw, isResident, isVulnerable, includeNetworkLosses, offers]);

  // Persist named profiles library to localStorage
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(STORAGE_KEY_SAVED_PROFILES, JSON.stringify(savedProfiles));
    } catch {
      // Ignore
    }
  }, [savedProfiles]);

  const computeSingleOfferResult = (
    offer: SimulatedOfferInput,
    baseElecKwh: number,
    baseGasSmc: number
  ): CalculatedOfferResult => {
    const lossFactor = includeNetworkLosses ? 1.1 : 1.0; // Perdite di rete standard ARERA BT (10%)

    const effectiveElecUnitKwh =
      offer.pricingType === 'indexed'
        ? baseElecKwh * lossFactor + offer.elecSpreadKwh
        : offer.elecFixedPriceKwh * lossFactor;

    const hasElec = annualKwh > 0;
    const hasGas = annualSmc > 0;

    // Split annual discount across active utilities (100% on the only active one if Solo Luce / Solo Gas)
    const totalDiscount = Math.max(0, offer.annualDiscountEur);
    const elecDiscount = hasElec ? (hasGas ? totalDiscount / 2 : totalDiscount) : 0;
    const gasDiscount = hasGas ? (hasElec ? totalDiscount / 2 : totalDiscount) : 0;

    const elecEnergyCost = hasElec ? Math.max(0, annualKwh * effectiveElecUnitKwh) : 0;
    const elecFixedCost = hasElec ? Math.max(0, offer.elecFixedFeeYear) : 0;
    const elecTransportAndSystem = hasElec ? Math.max(0, offer.elecTransportSystemYear) : 0;
    const elecExciseTax = hasElec
      ? calculateItalianElectricityExcise(annualKwh, powerKw, isResident)
      : 0;

    const elecSubTotalBeforeVat = hasElec
      ? Math.max(
          0,
          elecEnergyCost + elecFixedCost + elecTransportAndSystem + elecExciseTax - elecDiscount
        )
      : 0;
    // IVA Luce usi domestici = 10%
    const elecVat = elecSubTotalBeforeVat * 0.1;
    const elecTotalYear = elecSubTotalBeforeVat + elecVat;
    const elecTotalMonth = elecTotalYear / 12;

    // Gas calculation
    const effectiveGasUnitSmc =
      offer.pricingType === 'indexed'
        ? baseGasSmc + offer.gasSpreadSmc
        : offer.gasFixedPriceSmc;

    const gasEnergyCost = hasGas ? Math.max(0, annualSmc * effectiveGasUnitSmc) : 0;
    const gasFixedCost = hasGas ? Math.max(0, offer.gasFixedFeeYear) : 0;
    const gasTransportAndSystem = hasGas ? Math.max(0, offer.gasTransportSystemYear) : 0;
    const gasExciseTax = hasGas ? calculateItalianGasExcise(annualSmc) : 0;

    const gasVariableBeforeVat = hasGas
      ? Math.max(0, gasEnergyCost + gasTransportAndSystem * 0.65 + gasExciseTax)
      : 0;
    const gasFixedBeforeVat = hasGas
      ? Math.max(0, gasFixedCost + gasTransportAndSystem * 0.35 - gasDiscount)
      : 0;
    const gasSubTotalBeforeVat = hasGas ? Math.max(0, gasVariableBeforeVat + gasFixedBeforeVat) : 0;
    const gasVat = hasGas
      ? calculateItalianGasVat(annualSmc, gasVariableBeforeVat, gasFixedBeforeVat)
      : 0;
    const gasTotalYear = gasSubTotalBeforeVat + gasVat;
    const gasTotalMonth = gasTotalYear / 12;

    const combinedEnergyMatter = elecEnergyCost + gasEnergyCost;
    const combinedFixedAndNetwork =
      elecFixedCost +
      elecTransportAndSystem +
      gasFixedCost +
      gasTransportAndSystem -
      (elecDiscount + gasDiscount);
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
  };

  const calculatedResults = useMemo<CalculatedOfferResult[]>(() => {
    return offers.map((offer) =>
      computeSingleOfferResult(offer, officialElecKwh, officialGasSmc)
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
    const eligible = calculatedResults.filter(
      (r) =>
        isVulnerable ||
        r.offer.isCurrentContract ||
        (!r.offer.isVulnerableOnly &&
          !r.offer.id.startsWith('cat-arera-tutela-vulnerabili'))
    );
    const pool = eligible.length > 0 ? eligible : calculatedResults;
    return pool.reduce((min, cur) =>
      cur.combinedTotalYear < min.combinedTotalYear ? cur : min
    );
  }, [calculatedResults, isVulnerable]);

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

  // 3-Month Historical Trend Analysis & +3-Month Bill Projection Engine ("Consigliere Intelligente Offerta")
  const advisorAnalysis = useMemo(() => {
    // 1. Compute 3-month (13-week) Electricity trend from official ENTSO-E / Energy-Charts weekly series
    const elecWeekly = data?.electricity.weeklySeries ?? [];
    let elec3mAgoKwh = officialElecKwh;
    let elec3mAgoDateLabel = '3 mesi fa';
    if (elecWeekly.length >= 4) {
      const window13 = elecWeekly.slice(-13);
      const startChunk = window13.slice(0, Math.min(3, Math.ceil(window13.length / 3)));
      elec3mAgoKwh = Number(
        (
          startChunk.reduce((acc, item) => acc + item.eurPerKwh, 0) / startChunk.length
        ).toFixed(4)
      );
      elec3mAgoDateLabel = formatItDate(window13[0].weekStart);
    }
    const rawElecPct3m =
      elec3mAgoKwh > 0
        ? Number((((officialElecKwh - elec3mAgoKwh) / elec3mAgoKwh) * 100).toFixed(1))
        : 0;
    const clampedElecPct3m = Math.max(-35, Math.min(35, rawElecPct3m));
    const projectedElecKwh3m = Number(
      Math.max(0.03, officialElecKwh * (1 + clampedElecPct3m / 100)).toFixed(4)
    );
    const elecDirection: 'up' | 'down' | 'stable' =
      rawElecPct3m > 2 ? 'up' : rawElecPct3m < -2 ? 'down' : 'stable';

    // 2. Compute 3-month Natural Gas trend from official ARERA CMEM,m / TTF monthly series
    const gasMonthly = (data?.gas.monthlySeries ?? []).filter(
      (m) => (m.areraEurPerSmc ?? m.ttfEurPerSmc) !== null
    );
    let gas3mAgoSmc = officialGasSmc;
    let gas3mAgoDateLabel = '3 mesi fa';
    if (gasMonthly.length >= 2) {
      const idx3m = Math.max(0, gasMonthly.length - 4);
      const pt3m = gasMonthly[idx3m];
      gas3mAgoSmc = Number(
        (pt3m.areraEurPerSmc ?? pt3m.ttfEurPerSmc ?? officialGasSmc).toFixed(4)
      );
      gas3mAgoDateLabel = formatMonthLabel(pt3m.month);
    }
    const rawGasPct3m =
      gas3mAgoSmc > 0
        ? Number((((officialGasSmc - gas3mAgoSmc) / gas3mAgoSmc) * 100).toFixed(1))
        : 0;
    const clampedGasPct3m = Math.max(-35, Math.min(35, rawGasPct3m));
    const projectedGasSmc3m = Number(
      Math.max(0.15, officialGasSmc * (1 + clampedGasPct3m / 100)).toFixed(4)
    );
    const gasDirection: 'up' | 'down' | 'stable' =
      rawGasPct3m > 2 ? 'up' : rawGasPct3m < -2 ? 'down' : 'stable';

    // 3. Project every offer Today vs in +3 Months
    const projections = offers.map((offer) => {
      const now = computeSingleOfferResult(offer, officialElecKwh, officialGasSmc);
      const in3m = computeSingleOfferResult(offer, projectedElecKwh3m, projectedGasSmc3m);
      const delta3mYear = Number((in3m.combinedTotalYear - now.combinedTotalYear).toFixed(2));
      const delta3mMonth = Number((in3m.combinedTotalMonth - now.combinedTotalMonth).toFixed(2));
      const delta3mPct =
        now.combinedTotalYear > 0
          ? Number(((delta3mYear / now.combinedTotalYear) * 100).toFixed(1))
          : 0;
      return {
        offer,
        now,
        in3m,
        delta3mYear,
        delta3mMonth,
        delta3mPct,
      };
    });

    if (projections.length === 0) return null;

    const currentProj =
      projections.find((p) => p.offer.isCurrentContract) ?? projections[0];
    // Exclude vulnerable-only offers from recommended switch targets if the user is NOT a vulnerable customer
    const eligibleProjections = projections.filter(
      (p) =>
        isVulnerable ||
        p.offer.isCurrentContract ||
        !(
          p.offer.isVulnerableOnly ||
          p.offer.id.includes('cat-arera-tutela-vulnerabili')
        )
    );
    const pool = eligibleProjections.length > 0 ? eligibleProjections : projections;

    const bestNowProj = pool.reduce((min, cur) =>
      cur.now.combinedTotalYear < min.now.combinedTotalYear ? cur : min
    );
    const bestIn3mProj = pool.reduce((min, cur) =>
      cur.in3m.combinedTotalYear < min.in3m.combinedTotalYear ? cur : min
    );

    const alternativesNow = pool
      .filter((p) => p.offer.id !== currentProj.offer.id)
      .sort((a, b) => a.now.combinedTotalYear - b.now.combinedTotalYear);
    const secondBestAlternative = alternativesNow[0] ?? null;

    const formatSignedPct = (pct: number) => `${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%`;
    const elecTrendSummary = `Luce ${formatSignedPct(rawElecPct3m)}`;
    const gasTrendSummary = `Gas ${formatSignedPct(rawGasPct3m)}`;

    const savingsNowYear = Number(
      (currentProj.now.combinedTotalYear - bestNowProj.now.combinedTotalYear).toFixed(2)
    );
    const savingsNowMonth = Number((savingsNowYear / 12).toFixed(2));
    const savingsIn3mYear = Number(
      (currentProj.in3m.combinedTotalYear - bestIn3mProj.in3m.combinedTotalYear).toFixed(2)
    );

    const isCurrentAlreadyBestNow =
      currentProj.offer.id === bestNowProj.offer.id || savingsNowYear <= 2;
    const isCurrentAlreadyBestIn3m =
      currentProj.offer.id === bestIn3mProj.offer.id || savingsIn3mYear <= 2;

    let tone: 'stay' | 'warning-rising' | 'switch-favorable' | 'switch-fixed' = 'stay';
    let badgeLabel = 'Consiglio Intelligente';
    let headline = '';
    let mainAdvice = '';
    let trendDetail = '';
    let recommendedOfferId = bestIn3mProj.offer.id;

    if (isCurrentAlreadyBestNow && isCurrentAlreadyBestIn3m) {
      // CASE 1: User already has the best offer both today and in 3 months -> Don't switch!
      tone = 'stay';
      recommendedOfferId = currentProj.offer.id;
      badgeLabel = 'Mantieni la Tua Offerta Attuale';
      headline = `Hai già l'offerta più conveniente (${currentProj.offer.providerName}): al momento NON conviene cambiare`;

      const extraCostText = secondBestAlternative
        ? ` Passare all'altra offerta (${secondBestAlternative.offer.providerName} — ${secondBestAlternative.offer.offerName}) ti farebbe spendere ${formatEur(secondBestAlternative.now.combinedTotalYear - currentProj.now.combinedTotalYear)}/anno in più (${formatEur((secondBestAlternative.now.combinedTotalYear - currentProj.now.combinedTotalYear) / 12)}/mese in più).`
        : '';

      mainAdvice = `La tua offerta attuale "${currentProj.offer.providerName} (${currentProj.offer.offerName})" è già la più economica con una spesa di ${formatEur(currentProj.now.combinedTotalYear)}/anno (${formatEur(currentProj.now.combinedTotalMonth)}/mese).${extraCostText}`;

      if (currentProj.offer.pricingType === 'fixed') {
        trendDetail = `Essendo un contratto a Prezzo Fisso bloccato, la tua spesa non subisce le oscillazioni del mercato: anche tra 3 mesi continuerai a spendere esattamente ${formatEur(currentProj.in3m.combinedTotalYear)}/anno (${formatEur(currentProj.in3m.combinedTotalMonth)}/mese).`;
      } else if (currentProj.delta3mYear > 6) {
        trendDetail = `Nota sul trend a 3 mesi (${elecTrendSummary}, ${gasTrendSummary}): poiché la tua offerta attuale è indicizzata e il trend degli ultimi 3 mesi è in rialzo, oggi spendi ${formatEur(currentProj.now.combinedTotalYear)}/anno (${formatEur(currentProj.now.combinedTotalMonth)}/mese), ma se il trend prosegue tra 3 mesi la spesa stimata salirebbe a circa ${formatEur(currentProj.in3m.combinedTotalYear)}/anno (${formatEur(currentProj.in3m.combinedTotalMonth)}/mese, +${formatEur(currentProj.delta3mYear)}/anno), pur restando più conveniente delle alternative inserite.`;
      } else if (currentProj.delta3mYear < -6) {
        trendDetail = `Vantaggio aggiuntivo dal trend a 3 mesi (${elecTrendSummary}, ${gasTrendSummary}): poiché la tua offerta è indicizzata e i prezzi negli ultimi 3 mesi sono scesi, se il trend prosegue tra 3 mesi la tua spesa scenderebbe da ${formatEur(currentProj.now.combinedTotalYear)}/anno a circa ${formatEur(currentProj.in3m.combinedTotalYear)}/anno (${formatEur(currentProj.in3m.combinedTotalMonth)}/mese, -${formatEur(Math.abs(currentProj.delta3mYear))}/anno).`;
      } else {
        trendDetail = `Con il trend degli ultimi 3 mesi sostanzialmente stabile (${elecTrendSummary}, ${gasTrendSummary}), la spesa stimata tra 3 mesi per la tua offerta resta intorno a ${formatEur(currentProj.in3m.combinedTotalYear)}/anno (${formatEur(currentProj.in3m.combinedTotalMonth)}/mese).`;
      }
    } else if (isCurrentAlreadyBestNow && !isCurrentAlreadyBestIn3m) {
      // CASE 2: User's current offer wins today (indexed), but rising 3-month trend causes another offer (e.g. Fixed) to beat it in 3 months!
      tone = 'warning-rising';
      recommendedOfferId = bestIn3mProj.offer.id;
      badgeLabel = 'Allerta Sorpasso a 3 Mesi';
      headline = `Oggi la tua offerta è la più bassa, ma visto il trend in rialzo tra 3 mesi conviene ${bestIn3mProj.offer.providerName}`;
      mainAdvice = `Oggi con la tua offerta indicizzata "${currentProj.offer.providerName}" spendi ${formatEur(currentProj.now.combinedTotalYear)}/anno (${formatEur(currentProj.now.combinedTotalMonth)}/mese), ma gli indici degli ultimi 3 mesi sono in rialzo (${elecTrendSummary}, ${gasTrendSummary}): se il trend continua, tra 3 mesi arriveresti a spendere circa ${formatEur(currentProj.in3m.combinedTotalYear)}/anno (${formatEur(currentProj.in3m.combinedTotalMonth)}/mese, +${formatEur(currentProj.delta3mYear)}/anno).`;
      trendDetail = `Per proteggerti dal rialzo ti conviene valutare "${bestIn3mProj.offer.providerName} (${bestIn3mProj.offer.offerName})": tra 3 mesi ti farebbe spendere ${formatEur(bestIn3mProj.in3m.combinedTotalYear)}/anno (${formatEur(bestIn3mProj.in3m.combinedTotalMonth)}/mese), facendoti risparmiare ${formatEur(currentProj.in3m.combinedTotalYear - bestIn3mProj.in3m.combinedTotalYear)}/anno rispetto alla proiezione della tua offerta attuale.`;
    } else if (bestNowProj.offer.pricingType === 'indexed') {
      // CASE 3: An INDEXED offer is the cheapest today (different from current offer)
      if (bestNowProj.delta3mYear > 6) {
        // Subcase 3A: Indexed offer is cheapest today, BUT the 3-month trend is RISING
        tone = 'warning-rising';
        if (bestIn3mProj.offer.id !== bestNowProj.offer.id) {
          // Another offer (typically Fixed) overtakes it in 3 months!
          recommendedOfferId = bestIn3mProj.offer.id;
          badgeLabel = 'Trend in Rialzo · Consigliato Prezzo Fisso';
          headline = `Attenzione al trend: oggi vince l'indicizzata ${bestNowProj.offer.providerName}, ma tra 3 mesi conviene ${bestIn3mProj.offer.providerName}`;
          mainAdvice = `Oggi l'offerta indicizzata "${bestNowProj.offer.providerName} (${bestNowProj.offer.offerName})" è la più economica con ${formatEur(bestNowProj.now.combinedTotalYear)}/anno (${formatEur(bestNowProj.now.combinedTotalMonth)}/mese), ma attenzione al trend in rialzo degli ultimi 3 mesi (${elecTrendSummary}, ${gasTrendSummary}): tra 3 mesi la sua spesa salirebbe a circa ${formatEur(bestNowProj.in3m.combinedTotalYear)}/anno (${formatEur(bestNowProj.in3m.combinedTotalMonth)}/mese, +${formatEur(bestNowProj.delta3mYear)}/anno).`;
          trendDetail = `Visto il trend rialzista, la scelta più prudente e conveniente a 3 mesi è "${bestIn3mProj.offer.providerName} (${bestIn3mProj.offer.offerName})" (${bestIn3mProj.offer.pricingType === 'fixed' ? 'Prezzo Fisso bloccato' : 'Indicizzata'}): tra 3 mesi spenderesti ${formatEur(bestIn3mProj.in3m.combinedTotalYear)}/anno (${formatEur(bestIn3mProj.in3m.combinedTotalMonth)}/mese), risparmiando ${formatEur(bestNowProj.in3m.combinedTotalYear - bestIn3mProj.in3m.combinedTotalYear)}/anno rispetto all'indicizzata in salita.`;
        } else {
          // Indexed offer stays cheapest even in 3 months, but warn user that bill will increase in 3 months
          recommendedOfferId = bestNowProj.offer.id;
          badgeLabel = 'Conviene Oggi · Avviso Trend in Rialzo';
          headline = `Conviene ${bestNowProj.offer.providerName} (${bestNowProj.offer.offerName}), ma attenzione al trend in rialzo a 3 mesi`;
          mainAdvice = `Passando a "${bestNowProj.offer.providerName} (${bestNowProj.offer.offerName})" oggi spendi ${formatEur(bestNowProj.now.combinedTotalYear)}/anno (${formatEur(bestNowProj.now.combinedTotalMonth)}/mese), risparmiando subito ${formatEur(savingsNowYear)}/anno (${formatEur(savingsNowMonth)}/mese) rispetto alla tua offerta attuale.`;
          trendDetail = `Avviso trend ultimi 3 mesi (${elecTrendSummary}, ${gasTrendSummary}): poiché si tratta di un'offerta a prezzo indicizzato e il mercato è in salita, tieni presente che oggi spendi ${formatEur(bestNowProj.now.combinedTotalYear)}/anno, ma se il trend prosegue tra 3 mesi la spesa stimata salirebbe a circa ${formatEur(bestNowProj.in3m.combinedTotalYear)}/anno (${formatEur(bestNowProj.in3m.combinedTotalMonth)}/mese, +${formatEur(bestNowProj.delta3mYear)}/anno), pur restando la più conveniente del confronto.`;
        }
      } else if (bestNowProj.delta3mYear < -6) {
        // Subcase 3B: Indexed offer is cheapest today AND the 3-month trend is FALLING
        tone = 'switch-favorable';
        recommendedOfferId = bestNowProj.offer.id;
        badgeLabel = 'Offerta Consigliata · Trend in Ribasso';
        headline = `Consigliata: ${bestNowProj.offer.providerName} (${bestNowProj.offer.offerName}) — Risparmi oggi e ancora di più tra 3 mesi`;
        mainAdvice = `Passando all'offerta indicizzata "${bestNowProj.offer.providerName} (${bestNowProj.offer.offerName})" oggi spendi ${formatEur(bestNowProj.now.combinedTotalYear)}/anno (${formatEur(bestNowProj.now.combinedTotalMonth)}/mese), con un risparmio immediato di ${formatEur(savingsNowYear)}/anno (${formatEur(savingsNowMonth)}/mese) rispetto alla tua offerta attuale.`;
        trendDetail = `Proiezione favorevole a 3 mesi (${elecTrendSummary}, ${gasTrendSummary}): poiché il trend degli ultimi 3 mesi è in ribasso, se il calo prosegue tra 3 mesi la spesa con questa offerta scenderebbe ulteriormente a circa ${formatEur(bestNowProj.in3m.combinedTotalYear)}/anno (${formatEur(bestNowProj.in3m.combinedTotalMonth)}/mese, altri ${formatEur(Math.abs(bestNowProj.delta3mYear))}/anno in meno rispetto a oggi).`;
      } else {
        // Subcase 3C: Indexed offer is cheapest today and 3-month trend is STABLE
        tone = 'switch-favorable';
        recommendedOfferId = bestNowProj.offer.id;
        badgeLabel = 'Offerta Consigliata · Trend Stabile';
        headline = `Consigliata: ${bestNowProj.offer.providerName} (${bestNowProj.offer.offerName}) — Risparmi ${formatEur(savingsNowYear)}/anno`;
        mainAdvice = `Passando a "${bestNowProj.offer.providerName} (${bestNowProj.offer.offerName})" oggi spendi ${formatEur(bestNowProj.now.combinedTotalYear)}/anno (${formatEur(bestNowProj.now.combinedTotalMonth)}/mese), risparmiando ${formatEur(savingsNowYear)}/anno (${formatEur(savingsNowMonth)}/mese) rispetto alla tua offerta attuale.`;
        trendDetail = `Il trend degli ultimi 3 mesi è stabile (${elecTrendSummary}, ${gasTrendSummary}): la spesa stimata tra 3 mesi si conferma attorno a ${formatEur(bestNowProj.in3m.combinedTotalYear)}/anno (${formatEur(bestNowProj.in3m.combinedTotalMonth)}/mese).`;
      }
    } else {
      // CASE 4: A FIXED-PRICE offer is the cheapest today (different from current offer)
      if (bestIn3mProj.offer.id !== bestNowProj.offer.id && bestIn3mProj.offer.pricingType === 'indexed') {
        // Subcase 4A: Fixed wins today, but strong downward trend makes an indexed offer cheaper in 3 months
        tone = 'switch-fixed';
        recommendedOfferId = bestNowProj.offer.id;
        badgeLabel = 'Prezzo Fisso vs Trend in Ribasso';
        headline = `Oggi conviene il Prezzo Fisso ${bestNowProj.offer.providerName}, ma col trend in ribasso tra 3 mesi l'indicizzata ${bestIn3mProj.offer.providerName} scenderebbe sotto`;
        mainAdvice = `Oggi l'offerta a Prezzo Fisso "${bestNowProj.offer.providerName} (${bestNowProj.offer.offerName})" è la più bassa con ${formatEur(bestNowProj.now.combinedTotalYear)}/anno (${formatEur(bestNowProj.now.combinedTotalMonth)}/mese) bloccati, facendoti risparmiare subito ${formatEur(savingsNowYear)}/anno rispetto alla tua offerta attuale.`;
        trendDetail = `Occhio però al trend in ribasso degli ultimi 3 mesi (${elecTrendSummary}, ${gasTrendSummary}): l'offerta indicizzata "${bestIn3mProj.offer.providerName} (${bestIn3mProj.offer.offerName})" oggi costa ${formatEur(bestIn3mProj.now.combinedTotalYear)}/anno, ma se il calo prosegue tra 3 mesi scenderebbe a circa ${formatEur(bestIn3mProj.in3m.combinedTotalYear)}/anno (${formatEur(bestIn3mProj.in3m.combinedTotalMonth)}/mese). Scegli il Fisso se vuoi certezza assoluta, oppure l'Indicizzata se vuoi sfruttare il calo dei mercati.`;
      } else {
        // Subcase 4B: Fixed-price offer wins both today and in 3 months!
        tone = 'switch-fixed';
        recommendedOfferId = bestNowProj.offer.id;
        badgeLabel = 'Offerta Consigliata · Prezzo Fisso Bloccato';
        headline = `Consigliata: ${bestNowProj.offer.providerName} (${bestNowProj.offer.offerName}) — Risparmi ${formatEur(savingsNowYear)}/anno a Prezzo Fisso`;
        mainAdvice = `L'offerta a Prezzo Fisso "${bestNowProj.offer.providerName} (${bestNowProj.offer.offerName})" è la più conveniente sia oggi sia nella proiezione a 3 mesi: spendi ${formatEur(bestNowProj.now.combinedTotalYear)}/anno (${formatEur(bestNowProj.now.combinedTotalMonth)}/mese), risparmiando subito ${formatEur(savingsNowYear)}/anno (${formatEur(savingsNowMonth)}/mese) rispetto alla tua offerta attuale.`;

        const anyIndexedRising = projections.find(
          (p) => p.offer.pricingType === 'indexed' && p.delta3mYear > 6
        );
        if (anyIndexedRising) {
          trendDetail = `Protezione dal trend in rialzo (${elecTrendSummary}, ${gasTrendSummary}): mentre le offerte indicizzate tra 3 mesi salirebbero (es. "${anyIndexedRising.offer.providerName}" passerebbe da ${formatEur(anyIndexedRising.now.combinedTotalYear)}/anno a circa ${formatEur(anyIndexedRising.in3m.combinedTotalYear)}/anno), con questo Prezzo Fisso la tua spesa tra 3 mesi resta bloccata a ${formatEur(bestNowProj.in3m.combinedTotalYear)}/anno.`;
        } else {
          trendDetail = `Essendo a Prezzo Fisso bloccato, non corri alcun rischio di rincaro: anche tra 3 mesi la tua spesa rimarrà esattamente ${formatEur(bestNowProj.in3m.combinedTotalYear)}/anno (${formatEur(bestNowProj.in3m.combinedTotalMonth)}/mese).`;
        }
      }
    }

    return {
      elec3mAgoKwh,
      elec3mAgoDateLabel,
      rawElecPct3m,
      projectedElecKwh3m,
      elecDirection,
      gas3mAgoSmc,
      gas3mAgoDateLabel,
      rawGasPct3m,
      projectedGasSmc3m,
      gasDirection,
      projections,
      currentProj,
      bestNowProj,
      bestIn3mProj,
      recommendedOfferId,
      tone,
      badgeLabel,
      headline,
      mainAdvice,
      trendDetail,
      isCurrentAlreadyBestNow,
      isCurrentAlreadyBestIn3m,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    data,
    offers,
    annualKwh,
    annualSmc,
    powerKw,
    isResident,
    isVulnerable,
    includeNetworkLosses,
    officialElecKwh,
    officialGasSmc,
  ]);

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
    isVulnerable,
    includeNetworkLosses,
    offers,
  });

  const applySnapshotPayload = (payload: SimulatorSnapshotPayload, sourceLabel: string) => {
    setAnnualKwh(payload.annualKwh);
    setAnnualSmc(payload.annualSmc);
    setPowerKw(payload.powerKw);
    setIsResident(payload.isResident);
    setIsVulnerable(Boolean(payload.isVulnerable));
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
              isVulnerable: typeof parsed.isVulnerable === 'boolean' ? parsed.isVulnerable : false,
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
    setIsVulnerable(false);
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
              Luce{' '}
              <strong className="text-sky-900">
                {bestResult ? formatEur(bestResult.elecTotalYear) : '—'}
              </strong>{' '}
              · Gas{' '}
              <strong className="text-amber-900">
                {bestResult ? formatEur(bestResult.gasTotalYear) : '—'}
              </strong>
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 font-mono tabular-nums">
              Totale{' '}
              {annualKwh > 0 && annualSmc > 0
                ? 'Luce + Gas'
                : annualKwh > 0
                  ? 'Solo Luce'
                  : 'Solo Gas'}
              :{' '}
              <strong className="text-emerald-900">
                {bestResult ? formatEur(bestResult.combinedTotalMonth) : '—'}
              </strong>
              /mese (IVA incl.)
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
                  Eurostat ({eurostatBenchmarkYear?.period ?? '—'}) ·{' '}
                  {annualKwh > 0 && annualSmc > 0
                    ? 'Luce + Gas'
                    : annualKwh > 0
                      ? 'Solo Luce'
                      : 'Solo Gas'}
                </span>
              </div>
            </div>
            <div className="mt-3.5 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
                {eurostatBenchmarkYear ? `${formatEur(eurostatBenchmarkYear.totalYear)}/anno` : '—'}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-600 font-mono tabular-nums">
              Luce{' '}
              <strong className="text-sky-900">
                {eurostatBenchmarkYear ? formatEur(eurostatBenchmarkYear.elecYear) : '—'}
              </strong>{' '}
              · Gas{' '}
              <strong className="text-amber-900">
                {eurostatBenchmarkYear ? formatEur(eurostatBenchmarkYear.gasYear) : '—'}
              </strong>
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 font-mono tabular-nums">
              Pari a{' '}
              <strong className="text-violet-900">
                {eurostatBenchmarkYear ? formatEur(eurostatBenchmarkYear.totalMonth) : '—'}
              </strong>
              /mese (tasse e IVA incl.)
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

          {/* Residenza, Perdite di rete & Requisiti Vulnerabilità ARERA */}
          <div className="flex flex-col justify-between">
            <div>
              <span className="block text-xs font-semibold text-slate-800 mb-1.5">
                Agevolazioni, Rete e Requisiti ARERA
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
                <div className="pt-1 border-t border-slate-100">
                  <label className="flex items-center gap-2 cursor-pointer text-violet-900 font-medium">
                    <input
                      type="checkbox"
                      checked={isVulnerable}
                      onChange={(e) => setIsVulnerable(e.target.checked)}
                      className="rounded border-violet-300 text-violet-700 focus:ring-violet-600"
                    />
                    <span>Sono Cliente Vulnerabile ARERA</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowVulnerableInfo((v) => !v)}
                    className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-violet-700 hover:text-violet-900 cursor-pointer"
                  >
                    <Info className="w-3 h-3" aria-hidden="true" />
                    {showVulnerableInfo
                      ? 'Nascondi requisiti di legge ARERA'
                      : 'Chi può attivare la Tutela Vulnerabili?'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Collapsible ARERA Vulnerability Legal Criteria Panel */}
        {showVulnerableInfo && (
          <div className="mt-4 p-4 rounded-xl bg-violet-50/75 border border-violet-200 text-xs text-violet-950 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <strong className="font-bold text-sm text-violet-950">
                Requisiti di legge ARERA per Cliente Vulnerabile (Maggior Tutela Luce / Tutela Vulnerabilità Gas)
              </strong>
              <span className="px-2 py-0.5 text-[10px] font-semibold bg-violet-200/80 text-violet-900 rounded">
                Basta possedere almeno 1 requisito
              </span>
            </div>
            <p className="text-violet-900/90 leading-relaxed">
              Dopo la fine del mercato tutelato standard, le condizioni regolate ARERA non sono più attivabili da tutti i clienti domestici, ma <strong>solo da chi possiede almeno uno di questi 6 requisiti</strong> (con modulo di autocertificazione al fornitore, tranne l&apos;età &gt;75 anni che è automatica):
            </p>
            <ul className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-1.5 list-disc pl-5 text-[11px] text-violet-950">
              <li>
                <strong>Età superiore a 75 anni</strong> (riconosciuta in automatico da anagrafica).
              </li>
              <li>
                <strong>Disagio economico</strong>: titolari del <em>Bonus Sociale</em> luce/gas (soglia ISEE).
              </li>
              <li>
                <strong>Disabilità</strong> riconosciuta ai sensi dell&apos;<strong>art. 3 della Legge 104/1992</strong>.
              </li>
              <li>
                <strong>Gravi condizioni di salute</strong> con apparecchiature medico-terapeutiche salvavita (solo Luce).
              </li>
              <li>
                <strong>Abitazione di emergenza</strong> a seguito di eventi calamitosi.
              </li>
              <li>
                <strong>Isola minore non interconnessa</strong> alla rete elettrica nazionale (solo Luce).
              </li>
            </ul>
          </div>
        )}
      </section>

      {/* Live Offer Catalog Loaded Automatically on App Open (ARERA, PLACET & Mercato Libero) */}
      <section
        id="simulatore-catalogo-offerte"
        aria-label="Catalogo offerte Luce e Gas caricato in apertura app"
        className="bg-white border border-slate-200 border-t-4 border-t-emerald-600 rounded-xl p-6 shadow-2xs space-y-5"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-slate-900">
                Catalogo Offerte Luce &amp; Gas (Auto-Caricato in Apertura App)
              </h2>
              <span className="px-2.5 py-0.5 text-[11px] font-semibold bg-emerald-100 text-emerald-900 rounded-md">
                {liveCalibratedCatalog.length} Offerte Ricalcolate Live · Zero GitHub Action Richiesta
              </span>
            </div>
            <p className="text-xs text-slate-600 mt-1">
              Elenco delle principali offerte <strong>Mercato Libero (Fisse e Indicizzate)</strong>, <strong>PLACET ARERA</strong> e <strong>Tutela Vulnerabili</strong> ricalcolate in automatico all&apos;apertura dell&apos;app sui tuoi consumi (<strong>{annualKwh} kWh</strong> e <strong>{annualSmc} Smc</strong>) e sugli indici ufficiali attuali. Clicca su un&apos;offerta per aggiungerla al confronto o impostarla come tua offerta attuale.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                // Keep user's current contract and load #1 Best Fixed + #1 Best Indexed from catalog
                const evaluated = liveCalibratedCatalog.map((cat) => {
                  const simOffer: SimulatedOfferInput = {
                    id: cat.id,
                    providerName: cat.providerName,
                    offerName: cat.offerName,
                    pricingType: cat.pricingType,
                    isCurrentContract: false,
                    isVulnerableOnly: Boolean(
                      cat.requiresVulnerability || cat.category === 'tutela-arera'
                    ),
                    elecFixedPriceKwh: cat.elecFixedPriceKwh,
                    elecSpreadKwh: cat.elecSpreadKwh,
                    elecFixedFeeYear: cat.elecFixedFeeYear,
                    elecTransportSystemYear: defaultElecTransportYear,
                    autoElecTransport: true,
                    gasFixedPriceSmc: cat.gasFixedPriceSmc,
                    gasSpreadSmc: cat.gasSpreadSmc,
                    gasFixedFeeYear: cat.gasFixedFeeYear,
                    gasTransportSystemYear: defaultGasTransportYear,
                    autoGasTransport: true,
                    annualDiscountEur: cat.annualDiscountEur,
                    offerUrl: cat.offerUrl,
                  };
                  const bill = computeSingleOfferResult(
                    simOffer,
                    officialElecKwh,
                    officialGasSmc
                  );
                  return { cat, simOffer, bill };
                });

                const bestFixed = evaluated
                  .filter(
                    (e) =>
                      e.simOffer.pricingType === 'fixed' &&
                      (isVulnerable ||
                        (!e.cat.requiresVulnerability &&
                          e.cat.category !== 'tutela-arera'))
                  )
                  .sort((a, b) => a.bill.combinedTotalYear - b.bill.combinedTotalYear)[0];
                const bestIndexed = evaluated
                  .filter(
                    (e) =>
                      e.simOffer.pricingType === 'indexed' &&
                      (isVulnerable ||
                        (!e.cat.requiresVulnerability &&
                          e.cat.category !== 'tutela-arera'))
                  )
                  .sort((a, b) => a.bill.combinedTotalYear - b.bill.combinedTotalYear)[0];

                setOffers((prev) => {
                  const currentContract =
                    prev.find((o) => o.isCurrentContract) ?? {
                      ...prev[0],
                      isCurrentContract: true,
                    };
                  const next: SimulatedOfferInput[] = [currentContract];
                  if (bestFixed) {
                    next.push({
                      ...bestFixed.simOffer,
                      id: `${bestFixed.simOffer.id}-${Date.now()}-fix`,
                    });
                  }
                  if (bestIndexed) {
                    next.push({
                      ...bestIndexed.simOffer,
                      id: `${bestIndexed.simOffer.id}-${Date.now()}-idx`,
                    });
                  }
                  return next;
                });
                showTempMessage(
                  isVulnerable
                    ? 'Caricate la Migliore Offerta Fissa e la Migliore Indicizzata (inclusa Tutela Vulnerabili ARERA) accanto alla tua offerta attuale!'
                    : 'Caricate la Migliore Offerta Fissa e la Migliore Indicizzata del Mercato Libero attivabili da tutti accanto alla tua offerta attuale!'
                );
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 rounded-lg shadow-2xs transition-all cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              Confronta Subito Top Fissa + Top Indicizzata
            </button>

            <button
              type="button"
              onClick={() => areraCatalogInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-50 border border-slate-300 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
              Importa XML/CSV/JSON Portale Offerte ARERA
            </button>
            <input
              ref={areraCatalogInputRef}
              type="file"
              accept=".xml,.csv,.json,application/xml,text/xml,text/csv,application/json"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => {
                  try {
                    const text = String(reader.result ?? '');
                    const imported = parseAreraCsvOrJsonOffers(
                      text,
                      officialElecKwh,
                      officialGasSmc
                    );
                    if (imported.length > 0) {
                      const withLinks = imported.filter((o) => Boolean(o.offerUrl)).length;
                      setRawCatalogItems((prev) => [...imported, ...prev]);
                      showTempMessage(
                        withLinks > 0
                          ? `Importate ${imported.length} offerte da "${file.name}" (${withLinks} con link diretto ufficiale)!`
                          : `Importate ${imported.length} offerte da "${file.name}" nel catalogo!`
                      );
                    } else {
                      showTempMessage(
                        'Nessuna offerta trovata nel file. Usa un XML/CSV del Portale Offerte ARERA o un JSON con Fornitore, Offerta, Prezzo/Spread e URL.'
                      );
                    }
                  } catch {
                    showTempMessage('Errore durante la lettura del file XML/CSV/JSON.');
                  }
                  if (areraCatalogInputRef.current) {
                    areraCatalogInputRef.current.value = '';
                  }
                };
                reader.readAsText(file);
              }}
              className="hidden"
            />
          </div>
        </div>

        {/* Eligibility Status Banner for ARERA Tutela Vulnerabili */}
        <div
          className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 rounded-xl border text-xs ${
            isVulnerable
              ? 'bg-violet-50 border-violet-200 text-violet-950'
              : 'bg-slate-50 border-slate-200 text-slate-700'
          }`}
        >
          <div className="flex items-start sm:items-center gap-2.5">
            <ShieldCheck
              className={`w-4 h-4 shrink-0 mt-0.5 sm:mt-0 ${
                isVulnerable ? 'text-violet-700' : 'text-slate-500'
              }`}
              aria-hidden="true"
            />
            <div>
              {isVulnerable ? (
                <span>
                  <strong>Modalità Cliente Vulnerabile ARERA attiva:</strong> il{' '}
                  <em>Servizio Tutela Vulnerabili ARERA</em> è sbloccato, selezionabile e incluso nella classifica delle offerte attivabili.
                </span>
              ) : (
                <span>
                  <strong>Utente Standard (Mercato Libero):</strong> il{' '}
                  <em>Servizio Tutela Vulnerabili ARERA</em> è riservato a over 75, Bonus Sociale ISEE, Legge 104, apparecchi salvavita o emergenza/isole minori. Resta visibile solo come riferimento, ma è escluso dal podio <strong>#1 Attivabile</strong>.
                </span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsVulnerable((v) => !v)}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                isVulnerable
                  ? 'bg-white border-violet-300 text-violet-900 hover:bg-violet-100'
                  : 'bg-violet-600 border-violet-600 text-white hover:bg-violet-700'
              }`}
            >
              {isVulnerable ? 'Torna a Utente Standard' : 'Ho i requisiti Vulnerabile ARERA'}
            </button>
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: `Tutte (${liveCalibratedCatalog.length})` },
                { id: 'mercato-fisso', label: 'Prezzo Fisso Bloccato' },
                { id: 'mercato-indicizzato', label: 'Indicizzate PUN / PSV' },
                {
                  id: 'tutela-arera',
                  label: isVulnerable
                    ? 'Tutela Vulnerabili ARERA (Attivabile)'
                    : 'Tutela Vulnerabili (Solo requisiti)',
                },
                { id: 'placet-arera', label: 'PLACET ARERA' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCatalogCategoryFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                  catalogCategoryFilter === tab.id
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <span className="text-[11px] text-slate-500 font-mono tabular-nums">
            Graduatoria ordinata per spesa annua crescente · Indici:{' '}
            {formatEurPerKwh(officialElecKwh, 4)} / {formatEurPerSmc(officialGasSmc, 4)} (
            {formatItDate(catalogFetchedAt.slice(0, 10))})
          </span>
        </div>

        {/* Ranked Catalog Table */}
        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-semibold">
                <th className="py-2.5 px-3">Fornitore e Offerta</th>
                <th className="py-2.5 px-2.5">Categoria</th>
                <th className="py-2.5 px-2.5 text-right">Condizioni Luce &amp; Gas</th>
                <th className="py-2.5 px-2.5 text-right">Quote Fisse / Bonus</th>
                <th className="py-2.5 px-3 text-right">Spesa Annua Stimata</th>
                <th className="py-2.5 px-3 text-right">Vs Tua Offerta Attuale</th>
                <th className="py-2.5 px-3 text-right">Azioni Rapide (1-Click)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(() => {
                const rankedRows = liveCalibratedCatalog
                  .filter(
                    (item) =>
                      catalogCategoryFilter === 'all' ||
                      item.category === catalogCategoryFilter
                  )
                  .map((item) => {
                    const isRestrictedForUser = Boolean(
                      (item.requiresVulnerability || item.category === 'tutela-arera') &&
                        !isVulnerable
                    );
                    const simulatedInput: SimulatedOfferInput = {
                      id: item.id,
                      providerName: item.providerName,
                      offerName: item.offerName,
                      pricingType: item.pricingType,
                      isCurrentContract: false,
                      isVulnerableOnly: Boolean(
                        item.requiresVulnerability || item.category === 'tutela-arera'
                      ),
                      elecFixedPriceKwh: item.elecFixedPriceKwh,
                      elecSpreadKwh: item.elecSpreadKwh,
                      elecFixedFeeYear: item.elecFixedFeeYear,
                      elecTransportSystemYear: defaultElecTransportYear,
                      autoElecTransport: true,
                      gasFixedPriceSmc: item.gasFixedPriceSmc,
                      gasSpreadSmc: item.gasSpreadSmc,
                      gasFixedFeeYear: item.gasFixedFeeYear,
                      gasTransportSystemYear: defaultGasTransportYear,
                      autoGasTransport: true,
                      annualDiscountEur: item.annualDiscountEur,
                      offerUrl: item.offerUrl,
                    };
                    const billNow = computeSingleOfferResult(
                      simulatedInput,
                      officialElecKwh,
                      officialGasSmc
                    );
                    return { item, simulatedInput, billNow, isRestrictedForUser };
                  })
                  .sort((a, b) => {
                    // Put eligible offers first when viewing "Tutte", keeping restricted ARERA benchmark clearly separated below or sorted by price within eligible group
                    if (a.isRestrictedForUser !== b.isRestrictedForUser) {
                      return a.isRestrictedForUser ? 1 : -1;
                    }
                    return a.billNow.combinedTotalYear - b.billNow.combinedTotalYear;
                  });

                const bestEligibleId = rankedRows.find((r) => !r.isRestrictedForUser)?.item.id;

                return rankedRows.map(({ item, simulatedInput, billNow, isRestrictedForUser }) => {
                  const isTopEligible = bestEligibleId === item.id;
                  const alreadyInSimulator = offers.some(
                    (o) =>
                      o.providerName.toLowerCase() === item.providerName.toLowerCase() &&
                      o.offerName.toLowerCase() === item.offerName.toLowerCase()
                  );
                  const diffVsCurrent = currentContractResult
                    ? Number(
                        (
                          billNow.combinedTotalYear -
                          currentContractResult.combinedTotalYear
                        ).toFixed(2)
                      )
                    : 0;

                  return (
                    <tr
                      key={item.id}
                      className={
                        isRestrictedForUser
                          ? 'bg-violet-50/35 text-slate-600'
                          : isTopEligible
                            ? 'bg-emerald-50/35 hover:bg-emerald-50/60'
                            : 'hover:bg-slate-50/80'
                      }
                    >
                      <td className="py-3 px-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`font-bold ${
                              isRestrictedForUser ? 'text-slate-700' : 'text-slate-900'
                            }`}
                          >
                            {item.providerName}
                          </span>
                          {isTopEligible && (
                            <span className="px-1.5 py-0.5 text-[10px] font-bold bg-emerald-600 text-white rounded">
                              #1 Più Economica Attivabile Oggi
                            </span>
                          )}
                          {isRestrictedForUser && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-bold bg-violet-100 text-violet-900 border border-violet-300 rounded">
                              <Lock className="w-2.5 h-2.5" aria-hidden="true" />
                              Solo Clienti Vulnerabili (Non attivabile)
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] font-medium text-slate-700">
                          {item.offerName}
                        </div>
                        <div className="text-[10px] text-slate-500 mt-0.5 max-w-xs">
                          {item.highlightNote}
                        </div>
                        {item.offerUrl && (
                          <a
                            href={item.offerUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 mt-1.5 text-[11px] font-semibold text-sky-700 hover:text-sky-900 hover:underline"
                          >
                            <ExternalLink className="w-3 h-3" aria-hidden="true" />
                            Vai alla pagina ufficiale dell&apos;offerta
                          </a>
                        )}
                      </td>

                      <td className="py-3 px-2.5">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold ${
                            item.category === 'tutela-arera'
                              ? 'bg-violet-100 text-violet-900'
                              : item.pricingType === 'fixed'
                                ? 'bg-slate-100 text-slate-800'
                                : 'bg-sky-50 text-sky-800 border border-sky-200'
                          }`}
                        >
                          {item.pricingType === 'fixed' || item.category === 'tutela-arera' ? (
                            <Lock className="w-3 h-3" aria-hidden="true" />
                          ) : null}
                          {item.categoryLabel}
                        </span>
                      </td>

                      <td className="py-3 px-2.5 text-right font-mono tabular-nums text-[11px]">
                        <div className="text-slate-900">
                          Luce:{' '}
                          <strong>
                            {item.pricingType === 'fixed'
                              ? formatEurPerKwh(item.elecFixedPriceKwh, 4)
                              : `PUN + ${formatEurPerKwh(item.elecSpreadKwh, 3)}`}
                          </strong>
                        </div>
                        <div className="text-slate-700 mt-0.5">
                          Gas:{' '}
                          <strong>
                            {item.pricingType === 'fixed'
                              ? formatEurPerSmc(item.gasFixedPriceSmc, 4)
                              : `PSV + ${formatEurPerSmc(item.gasSpreadSmc, 3)}`}
                          </strong>
                        </div>
                      </td>

                      <td className="py-3 px-2.5 text-right font-mono tabular-nums text-[11px]">
                        <div className="text-slate-800">
                          {item.elecFixedFeeYear}€ + {item.gasFixedFeeYear}€/a
                        </div>
                        {item.annualDiscountEur > 0 ? (
                          <div className="text-emerald-700 font-semibold">
                            Bonus -{item.annualDiscountEur}€/anno
                          </div>
                        ) : (
                          <div className="text-slate-400">Nessun bonus</div>
                        )}
                      </td>

                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        <div className="font-bold text-slate-900 text-sm">
                          {formatEur(billNow.combinedTotalYear)}/anno
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {formatEur(billNow.combinedTotalMonth)}/mese
                        </div>
                      </td>

                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        {isRestrictedForUser ? (
                          <span className="text-[11px] font-sans text-violet-800 font-medium">
                            Solo riferimento ARERA
                          </span>
                        ) : diffVsCurrent < -2 ? (
                          <span className="text-emerald-700 font-bold">
                            Risparmi {formatEur(Math.abs(diffVsCurrent))}/a
                            <span className="block text-[10px] font-normal text-emerald-600">
                              (-{formatEur(Math.abs(diffVsCurrent) / 12)}/mese)
                            </span>
                          </span>
                        ) : diffVsCurrent > 2 ? (
                          <span className="text-amber-800 font-semibold">
                            +{formatEur(diffVsCurrent)}/anno
                          </span>
                        ) : (
                          <span className="text-slate-500">Allineata (~0 €)</span>
                        )}
                      </td>

                      <td className="py-3 px-3 text-right">
                        {isRestrictedForUser ? (
                          <div className="inline-flex flex-col items-end gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setIsVulnerable(true);
                                showTempMessage(
                                  'Requisiti Cliente Vulnerabile ARERA attivati: ora puoi confrontare anche il Servizio Tutela Vulnerabili.'
                                );
                              }}
                              className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-violet-900 bg-violet-100 border border-violet-300 hover:bg-violet-200 transition-colors cursor-pointer"
                            >
                              Sblocca (Ho i requisiti)
                            </button>
                            <button
                              type="button"
                              onClick={() => setShowVulnerableInfo(true)}
                              className="text-[10px] font-medium text-violet-700 hover:underline cursor-pointer"
                            >
                              Vedi requisiti ARERA
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            <button
                              type="button"
                              disabled={alreadyInSimulator}
                              onClick={() => {
                                setOffers((prev) => [
                                  ...prev,
                                  {
                                    ...simulatedInput,
                                    id: `${item.id}-${Date.now()}`,
                                  },
                                ]);
                                showTempMessage(
                                  `Offerta "${item.providerName} — ${item.offerName}" aggiunta al confronto!`
                                );
                              }}
                              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                                alreadyInSimulator
                                  ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                                  : 'bg-emerald-600 text-white hover:bg-emerald-700'
                              }`}
                            >
                              {alreadyInSimulator ? 'Già nel confronto' : '+ Confronta'}
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setOffers((prev) => {
                                  const rest = prev.map((o) => ({
                                    ...o,
                                    isCurrentContract: false,
                                  }));
                                  return [
                                    {
                                      ...simulatedInput,
                                      id: `current-${item.id}-${Date.now()}`,
                                      isCurrentContract: true,
                                    },
                                    ...rest.slice(1),
                                  ];
                                });
                                showTempMessage(
                                  `"${item.providerName} — ${item.offerName}" impostata come La Mia Offerta Attuale!`
                                );
                              }}
                              title="Imposta questa offerta come il tuo contratto attuale"
                              className="px-2 py-1.5 rounded-lg text-[11px] font-semibold text-indigo-800 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 transition-colors cursor-pointer"
                            >
                              È la mia attuale
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                });
              })()}
            </tbody>
          </table>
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

                  <div className="flex flex-wrap items-center gap-1.5">
                    {Boolean(
                      offer.isVulnerableOnly ||
                        offer.id.startsWith('cat-arera-tutela-vulnerabili')
                    ) &&
                      !isVulnerable &&
                      !isCurrent && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-violet-50 border border-violet-200 text-xs font-semibold text-violet-800">
                          <Lock className="w-3 h-3" aria-hidden="true" />
                          Solo Vulnerabili ARERA
                        </span>
                      )}
                    {isBest && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-700">
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        Più conveniente
                      </span>
                    )}
                    {offer.offerUrl && (
                      <a
                        href={offer.offerUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-sky-50 border border-sky-200 text-[11px] font-semibold text-sky-800 hover:bg-sky-100 transition-colors"
                      >
                        <ExternalLink className="w-3 h-3" aria-hidden="true" />
                        Vedi offerta
                      </a>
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

      {/* Step 3: Smart Offer Advisor & 3-Month Trend Projection Module */}
      {advisorAnalysis && (
        <section
          id="simulatore-consigliere"
          aria-label="Consigliere intelligente offerta migliore e proiezione trend a 3 mesi"
          className="bg-white border border-slate-200 rounded-xl p-6 shadow-2xs space-y-6"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div className="flex items-start gap-3">
              <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-600 to-teal-600 text-white shadow-sm shadow-emerald-600/25 inline-flex items-center justify-center shrink-0 mt-0.5">
                <Sparkles className="w-5 h-5" aria-hidden="true" />
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-bold text-slate-900">
                    3. Consigliere Intelligente Offerta &amp; Proiezione Trend a 3 Mesi
                  </h2>
                  <span className="px-2.5 py-0.5 text-[11px] font-semibold bg-emerald-100 text-emerald-800 rounded-md">
                    Analisi Fisso vs Indicizzato su Trend Reale 3M
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-0.5">
                  Valuta se ti conviene cambiare fornitore confrontando la spesa di <strong>oggi</strong> con la <strong>stima tra 3 mesi</strong> calcolata sul trend reale degli ultimi 3 mesi di Luce (PUN IT-North) e Gas (ARERA CMEM,m).
                </p>
              </div>
            </div>
          </div>

          {/* Main Advisor Verdict Banner */}
          <div
            className={`rounded-xl p-5 border-l-4 border ${
              advisorAnalysis.tone === 'stay'
                ? 'bg-gradient-to-br from-indigo-50/70 via-white to-emerald-50/40 border-indigo-200 border-l-indigo-600'
                : advisorAnalysis.tone === 'warning-rising'
                  ? 'bg-gradient-to-br from-amber-50/75 via-white to-orange-50/40 border-amber-300 border-l-amber-500'
                  : 'bg-gradient-to-br from-emerald-50/75 via-white to-teal-50/40 border-emerald-300 border-l-emerald-600'
            }`}
          >
            <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
              <div className="space-y-2.5 max-w-4xl">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold ${
                      advisorAnalysis.tone === 'stay'
                        ? 'bg-indigo-600 text-white'
                        : advisorAnalysis.tone === 'warning-rising'
                          ? 'bg-amber-600 text-white'
                          : 'bg-emerald-600 text-white'
                    }`}
                  >
                    {advisorAnalysis.tone === 'stay' ? (
                      <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : advisorAnalysis.tone === 'warning-rising' ? (
                      <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <Award className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    {advisorAnalysis.badgeLabel}
                  </span>

                  {advisorAnalysis.isCurrentAlreadyBestNow &&
                    advisorAnalysis.isCurrentAlreadyBestIn3m && (
                      <span className="px-2.5 py-0.5 text-xs font-semibold bg-emerald-100 text-emerald-900 rounded-md">
                        Nessun cambio consigliato
                      </span>
                    )}
                </div>

                <h3 className="text-base sm:text-xl font-bold text-slate-900 leading-snug">
                  {advisorAnalysis.headline}
                </h3>

                <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                  {advisorAnalysis.mainAdvice}
                </p>

                <div
                  className={`p-3.5 rounded-lg border text-xs leading-relaxed ${
                    advisorAnalysis.tone === 'warning-rising'
                      ? 'bg-amber-100/60 border-amber-300 text-amber-950'
                      : advisorAnalysis.tone === 'stay'
                        ? 'bg-indigo-50/70 border-indigo-200 text-indigo-950'
                        : 'bg-emerald-100/50 border-emerald-200 text-emerald-950'
                  }`}
                >
                  <strong className="font-semibold">Analisi Proiezione a 3 Mesi: </strong>
                  {advisorAnalysis.trendDetail}
                </div>
              </div>

              {/* Quick Numbers Summary Pill Box */}
              <div className="lg:w-72 shrink-0 bg-white/90 border border-slate-200 rounded-xl p-4 space-y-3 self-stretch flex flex-col justify-between">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Offerta Consigliata
                  </div>
                  {(() => {
                    const rec =
                      advisorAnalysis.projections.find(
                        (p) => p.offer.id === advisorAnalysis.recommendedOfferId
                      ) ?? advisorAnalysis.bestIn3mProj;
                    return (
                      <>
                        <div className="text-sm font-bold text-slate-900 mt-1">
                          {rec.offer.providerName}
                        </div>
                        <div className="text-xs text-slate-600">{rec.offer.offerName}</div>
                        <div className="mt-3 pt-2.5 border-t border-slate-100 grid grid-cols-2 gap-2">
                          <div>
                            <div className="text-[11px] text-slate-500">Spesa Oggi</div>
                            <div className="text-sm font-bold font-mono tabular-nums text-slate-900">
                              {formatEur(rec.now.combinedTotalYear)}
                            </div>
                            <div className="text-[11px] font-mono tabular-nums text-slate-500">
                              {formatEur(rec.now.combinedTotalMonth)}/mese
                            </div>
                          </div>
                          <div>
                            <div className="text-[11px] text-slate-500">Stima tra 3 Mesi</div>
                            <div className="text-sm font-bold font-mono tabular-nums text-slate-900">
                              {formatEur(rec.in3m.combinedTotalYear)}
                            </div>
                            <div className="text-[11px] font-mono tabular-nums text-slate-500">
                              {formatEur(rec.in3m.combinedTotalMonth)}/mese
                            </div>
                          </div>
                        </div>
                        {rec.offer.offerUrl && (
                          <a
                            href={rec.offer.offerUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-3 w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-sky-50 border border-sky-200 text-xs font-semibold text-sky-800 hover:bg-sky-100 transition-colors"
                          >
                            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                            Apri pagina ufficiale fornitore
                          </a>
                        )}
                      </>
                    );
                  })()}
                </div>
                <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-500 flex items-center justify-between">
                  <span>Tipo tariffa:</span>
                  <span className="font-semibold text-slate-800">
                    {advisorAnalysis.projections.find(
                      (p) => p.offer.id === advisorAnalysis.recommendedOfferId
                    )?.offer.pricingType === 'fixed'
                      ? 'Prezzo Fisso Bloccato'
                      : 'Indicizzato Ufficiale'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* 3-Month Historical Trend Cards (Electricity 13-week trend & Gas 3-month trend) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Electricity 3-Month Trend Card */}
            <div className="bg-slate-50/80 border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="w-8 h-8 rounded-lg bg-sky-100 text-sky-700 inline-flex items-center justify-center shrink-0">
                    <Zap className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <div>
                    <h4 className="text-xs font-bold text-slate-900">
                      Trend Ultimi 3 Mesi Luce (Ingrosso IT-North)
                    </h4>
                    <span className="text-[11px] text-slate-500">
                      Confronto da {advisorAnalysis.elec3mAgoDateLabel} a oggi
                    </span>
                  </div>
                </div>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold font-mono tabular-nums ${
                    advisorAnalysis.elecDirection === 'up'
                      ? 'bg-amber-100 text-amber-900 border border-amber-300'
                      : advisorAnalysis.elecDirection === 'down'
                        ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                        : 'bg-slate-200 text-slate-800'
                  }`}
                >
                  {advisorAnalysis.elecDirection === 'up' ? (
                    <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : advisorAnalysis.elecDirection === 'down' ? (
                    <TrendingDown className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : null}
                  {advisorAnalysis.rawElecPct3m >= 0 ? '+' : ''}
                  {advisorAnalysis.rawElecPct3m.toFixed(1)}% (3M)
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200/80 text-xs font-mono tabular-nums">
                <div>
                  <div className="text-[11px] font-sans text-slate-500">3 Mesi fa</div>
                  <div className="font-semibold text-slate-700 mt-0.5">
                    {formatEurPerKwh(advisorAnalysis.elec3mAgoKwh, 4)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-sans text-slate-500">Indice Oggi</div>
                  <div className="font-bold text-slate-900 mt-0.5">
                    {formatEurPerKwh(officialElecKwh, 4)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-sans text-sky-700 font-semibold">
                    Stima tra 3 Mesi
                  </div>
                  <div className="font-bold text-sky-900 mt-0.5">
                    {formatEurPerKwh(advisorAnalysis.projectedElecKwh3m, 4)}
                  </div>
                </div>
              </div>
            </div>

            {/* Natural Gas 3-Month Trend Card */}
            <div className="bg-slate-50/80 border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="w-8 h-8 rounded-lg bg-amber-100 text-amber-700 inline-flex items-center justify-center shrink-0">
                    <Flame className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <div>
                    <h4 className="text-xs font-bold text-slate-900">
                      Trend Ultimi 3 Mesi Gas (ARERA CMEM,m / PSV)
                    </h4>
                    <span className="text-[11px] text-slate-500">
                      Confronto da {advisorAnalysis.gas3mAgoDateLabel} a oggi
                    </span>
                  </div>
                </div>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold font-mono tabular-nums ${
                    advisorAnalysis.gasDirection === 'up'
                      ? 'bg-amber-100 text-amber-900 border border-amber-300'
                      : advisorAnalysis.gasDirection === 'down'
                        ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                        : 'bg-slate-200 text-slate-800'
                  }`}
                >
                  {advisorAnalysis.gasDirection === 'up' ? (
                    <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : advisorAnalysis.gasDirection === 'down' ? (
                    <TrendingDown className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : null}
                  {advisorAnalysis.rawGasPct3m >= 0 ? '+' : ''}
                  {advisorAnalysis.rawGasPct3m.toFixed(1)}% (3M)
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200/80 text-xs font-mono tabular-nums">
                <div>
                  <div className="text-[11px] font-sans text-slate-500">3 Mesi fa</div>
                  <div className="font-semibold text-slate-700 mt-0.5">
                    {formatEurPerSmc(advisorAnalysis.gas3mAgoSmc, 4)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-sans text-slate-500">Indice Oggi</div>
                  <div className="font-bold text-slate-900 mt-0.5">
                    {formatEurPerSmc(officialGasSmc, 4)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-sans text-amber-800 font-semibold">
                    Stima tra 3 Mesi
                  </div>
                  <div className="font-bold text-amber-950 mt-0.5">
                    {formatEurPerSmc(advisorAnalysis.projectedGasSmc3m, 4)}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Forecast Comparison Table: Spesa Oggi vs Stima tra 3 Mesi */}
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-semibold">
                  <th className="py-3 px-4">Fornitore e Offerta</th>
                  <th className="py-3 px-3">Tipo Prezzo</th>
                  <th className="py-3 px-3 text-right">Spesa Oggi (Anno / Mese)</th>
                  <th className="py-3 px-3 text-right">Stima tra 3 Mesi (Trend 3M)</th>
                  <th className="py-3 px-3 text-right">Effetto Trend a 3 Mesi</th>
                  <th className="py-3 px-4 text-right">Valutazione Consigliere</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {advisorAnalysis.projections.map((proj) => {
                  const isRecommended =
                    proj.offer.id === advisorAnalysis.recommendedOfferId;
                  const isCurrent = Boolean(proj.offer.isCurrentContract);
                  const isCheapestNow =
                    proj.offer.id === advisorAnalysis.bestNowProj.offer.id;

                  return (
                    <tr
                      key={proj.offer.id}
                      className={
                        isRecommended
                          ? 'bg-emerald-50/45'
                          : isCurrent
                            ? 'bg-indigo-50/30'
                            : 'bg-white'
                      }
                    >
                      <td className="py-3 px-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-bold text-slate-900">
                            {proj.offer.providerName}
                          </span>
                          {isCurrent && (
                            <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-indigo-100 text-indigo-800 rounded">
                              La Mia Offerta Attuale
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {proj.offer.offerName}
                        </div>
                      </td>

                      <td className="py-3 px-3">
                        {proj.offer.pricingType === 'fixed' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-slate-800 font-medium text-[11px]">
                            <Lock className="w-3 h-3 text-slate-600" aria-hidden="true" />
                            Prezzo Fisso
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-50 text-sky-800 border border-sky-200 font-medium text-[11px]">
                            Indicizzato PUN/ARERA
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        <div className="font-bold text-slate-900">
                          {formatEur(proj.now.combinedTotalYear)}/anno
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {formatEur(proj.now.combinedTotalMonth)}/mese
                        </div>
                      </td>

                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        <div className="font-bold text-slate-900">
                          {formatEur(proj.in3m.combinedTotalYear)}/anno
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {formatEur(proj.in3m.combinedTotalMonth)}/mese
                        </div>
                      </td>

                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        {proj.offer.pricingType === 'fixed' ? (
                          <span className="text-slate-600 font-medium">
                            Bloccato (0,00 €)
                          </span>
                        ) : proj.delta3mYear > 2 ? (
                          <span className="text-amber-800 font-semibold">
                            +{formatEur(proj.delta3mYear)}/anno
                            <span className="block text-[10px] text-amber-700">
                              (+{formatEur(proj.delta3mMonth)}/mese)
                            </span>
                          </span>
                        ) : proj.delta3mYear < -2 ? (
                          <span className="text-emerald-700 font-semibold">
                            {formatEur(proj.delta3mYear)}/anno
                            <span className="block text-[10px] text-emerald-600">
                              ({formatEur(proj.delta3mMonth)}/mese)
                            </span>
                          </span>
                        ) : (
                          <span className="text-slate-600">Stabile (~0 €)</span>
                        )}
                      </td>

                      <td className="py-3 px-4 text-right">
                        {isRecommended && isCurrent ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-indigo-600 text-white font-semibold text-[11px]">
                            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                            Mantieni (Già la più conveniente)
                          </span>
                        ) : isRecommended ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 text-white font-semibold text-[11px]">
                            <Check className="w-3.5 h-3.5" aria-hidden="true" />
                            Offerta Consigliata
                          </span>
                        ) : isCheapestNow && proj.delta3mYear > 6 ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-100 text-amber-900 border border-amber-300 font-semibold text-[11px]">
                            <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                            Conviene oggi ma sale tra 3M
                          </span>
                        ) : (
                          <span className="text-[11px] font-mono tabular-nums text-slate-500">
                            +{formatEur(
                              proj.in3m.combinedTotalYear -
                                advisorAnalysis.bestIn3mProj.in3m.combinedTotalYear
                            )}
                            /anno vs migliore 3M
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Step 4: Visual Comparison Chart & Detailed Breakdown Table */}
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
