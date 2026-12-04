export interface WeeklyFuelPoint {
  date: string;
  petrol: number;
  diesel: number;
  gpl: number | null;
  petrolNet: number | null;
  dieselNet: number | null;
  petrolTaxes: number | null;
  dieselTaxes: number | null;
  petrolVar: number | null;
  dieselVar: number | null;
  petrolVarPct: number | null;
  dieselVarPct: number | null;
}

export interface WeeklyFuelResponse {
  source: string;
  fetchedAt: string;
  totalAvailableWeeks: number;
  latest: WeeklyFuelPoint | null;
  series: WeeklyFuelPoint[];
}

export interface RegionalFuelAverage {
  region: string;
  stationsCount: number;
  petrolSelf: number | null;
  dieselSelf: number | null;
  petrolServito: number | null;
  dieselServito: number | null;
  petrolSpreadVsNational: number | null;
  dieselSpreadVsNational: number | null;
}

export interface MimitDailyResponse {
  source: string;
  extractedDate: string;
  fetchedAt: string;
  totalStations: number;
  totalObservations: number;
  national: {
    petrolSelf: number | null;
    petrolSelfCount: number;
    petrolServito: number | null;
    petrolServitoCount: number;
    dieselSelf: number | null;
    dieselSelfCount: number;
    dieselServito: number | null;
    dieselServitoCount: number;
    gpl: number | null;
    gplCount: number;
  };
  regions: RegionalFuelAverage[];
}

export interface CrudePoint {
  timestamp: number;
  dateLabel: string;
  isoDate: string;
  close: number;
}

export interface CrudeQuote {
  symbol: 'DCOILBRENTEU' | 'DCOILWTICO';
  name: string;
  exchange: string;
  currency: string;
  price: number;
  previousClose: number;
  change: number;
  changePercent: number;
  periodChangePercent: number;
  fiftyTwoWeekHigh: number | null;
  fiftyTwoWeekLow: number | null;
  marketTime: string;
  latestDate: string;
  history: CrudePoint[];
}

export interface OilMarketResponse {
  source: string;
  fetchedAt: string;
  range: string;
  eurUsd: number;
  eurUsdChangePct: number;
  eurUsdDate: string;
  brent: CrudeQuote;
  wti: CrudeQuote;
  brentEurPerBarrel: number;
  brentEurPerLiter: number;
  wtiEurPerBarrel: number;
  brentWtiSpreadUsd: number;
}

export interface WeeklyElectricityPoint {
  weekStart: string;
  eurPerMwh: number;
  eurPerKwh: number;
  minDailyEurMwh: number;
  maxDailyEurMwh: number;
  varEurMwh: number | null;
  varCentsKwh: number | null;
  varPct: number | null;
}

export interface DailyElectricityPoint {
  date: string;
  eurPerMwh: number;
  eurPerKwh: number;
}

export interface MonthlyGasPoint {
  month: string;
  areraEurPerMwh: number | null;
  areraEurPerGj: number | null;
  areraEurPerSmc: number | null;
  areraVarSmc: number | null;
  areraVarPct: number | null;
  ttfUsdPerMmbtu: number | null;
  ttfEurPerMwh: number | null;
  ttfEurPerSmc: number | null;
  ttfVarPct: number | null;
}

export interface EurostatHalfYearPoint {
  period: string;
  elecInclTax: number | null;
  elecExclTax: number | null;
  elecTaxes: number | null;
  gasInclTaxKwh: number | null;
  gasExclTaxKwh: number | null;
  gasTaxesKwh: number | null;
  gasInclTaxSmc: number | null;
}

export interface EnergyMarketResponse {
  fetchedAt: string;
  eurUsd: number;
  electricity: {
    source: string;
    zone: string;
    latestDay: DailyElectricityPoint | null;
    tomorrowDay: DailyElectricityPoint | null;
    latestWeek: WeeklyElectricityPoint | null;
    recentDays: DailyElectricityPoint[];
    weeklySeries: WeeklyElectricityPoint[];
  };
  gas: {
    areraSource: string;
    ttfSource: string;
    latestArera: MonthlyGasPoint | null;
    latestTtf: MonthlyGasPoint | null;
    monthlySeries: MonthlyGasPoint[];
  };
  retailEurostat: {
    source: string;
    latest: EurostatHalfYearPoint | null;
    series: EurostatHalfYearPoint[];
  };
}

export type MarketOfferCategory = 'tutela-arera' | 'placet-arera' | 'mercato-fisso' | 'mercato-indicizzato';

export interface MarketOfferCatalogItem {
  id: string;
  providerName: string;
  offerName: string;
  category: MarketOfferCategory;
  categoryLabel: string;
  pricingType: 'indexed' | 'fixed';
  // Parametri Luce
  elecFixedPriceKwh: number;
  elecSpreadKwh: number;
  elecFixedOverPunDeltaKwh: number; // Delta sul PUN per ricalcolo live in apertura app anche senza GitHub Action
  elecFixedFeeYear: number;
  // Parametri Gas
  gasFixedPriceSmc: number;
  gasSpreadSmc: number;
  gasFixedOverPsvDeltaSmc: number;  // Delta sul PSV/CMEMm per ricalcolo live in apertura app
  gasFixedFeeYear: number;
  // Bonus / Condizioni
  annualDiscountEur: number;
  contractDurationMonths: number;
  requiresVulnerability?: boolean;
  offerUrl?: string;
  highlightNote: string;
  updatedAt: string;
}

export interface MarketOffersCatalogResponse {
  source: string;
  fetchedAt: string;
  referenceElecPunKwh: number;
  referenceGasPsvSmc: number;
  offers: MarketOfferCatalogItem[];
}

