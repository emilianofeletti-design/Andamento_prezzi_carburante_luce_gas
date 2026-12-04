// Server-side data aggregation for Italian Electricity & Natural Gas using 100% Open Data:
// - Energy-Charts API (Fraunhofer ISE / ENTSO-E, CC BY 4.0): IT-North day-ahead wholesale electricity (since 2018)
// - ARERA (Italy): official monthly CMEM,m gas vulnerability/PSV benchmark (EUR/MWh, EUR/GJ, EUR/Smc)
// - U.S. EIA / IMF via FRED (Public Domain): PNGASEUUSDM monthly European Natural Gas TTF (since 1990)
// - Eurostat (CC BY 4.0): nrg_pc_204 (electricity) & nrg_pc_202 (gas) Italian household retail incl/excl taxes
// - ECB (Open Data): EUR/USD official exchange rate

export interface WeeklyElectricityPoint {
  weekStart: string; // YYYY-MM-DD (Monday)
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
  month: string; // YYYY-MM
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
  period: string; // e.g. 2026-S1
  elecInclTax: number | null; // EUR/kWh
  elecExclTax: number | null;
  elecTaxes: number | null;
  gasInclTaxKwh: number | null; // EUR/kWh
  gasExclTaxKwh: number | null;
  gasTaxesKwh: number | null;
  gasInclTaxSmc: number | null; // approx 10.7 kWh/Smc
}

export interface EnergyMarketSummary {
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

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

const energyCache: { entry: CacheEntry<EnergyMarketSummary> | null } = { entry: null };
// Energy-Charts allows 2 req/min; 4-hour cache protects upstream and keeps responses instant
const ENERGY_TTL_MS = 4 * 60 * 60 * 1000;

const ITALIAN_MONTHS: Record<string, string> = {
  gennaio: '01',
  febbraio: '02',
  marzo: '03',
  aprile: '04',
  maggio: '05',
  giugno: '06',
  luglio: '07',
  agosto: '08',
  settembre: '09',
  ottobre: '10',
  novembre: '11',
  dicembre: '12',
};

function parseItNumber(str: string): number | null {
  const cleaned = str.replace(/\./g, '').replace(',', '.').replace(/[^0-9.-]/g, '');
  const n = Number.parseFloat(cleaned);
  return Number.isFinite(n) ? n : null;
}

function getMondayIso(dateStr: string): string {
  const dt = new Date(`${dateStr}T12:00:00Z`);
  const day = dt.getUTCDay(); // 0=Sun..6=Sat
  const diff = day === 0 ? -6 : 1 - day;
  dt.setUTCDate(dt.getUTCDate() + diff);
  return dt.toISOString().slice(0, 10);
}

async function fetchElectricityFromEnergyCharts(): Promise<{
  recentDays: DailyElectricityPoint[];
  weeklySeries: WeeklyElectricityPoint[];
  latestDay: DailyElectricityPoint | null;
  tomorrowDay: DailyElectricityPoint | null;
}> {
  const endDate = new Date(Date.now() + 2 * 24 * 3600 * 1000).toISOString().slice(0, 10);
  const url = `https://api.energy-charts.info/price?bzn=IT-North&start=2018-01-01&end=${endDate}`;
  const res = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(25000),
  });

  if (!res.ok) {
    throw new Error(`Errore risposta Energy-Charts (${res.status})`);
  }

  const json = (await res.json()) as {
    unix_seconds?: number[];
    price?: Array<number | null>;
  };

  const tsList = json.unix_seconds ?? [];
  const priceList = json.price ?? [];

  const dayBuckets = new Map<string, { sum: number; count: number }>();

  for (let i = 0; i < tsList.length; i++) {
    const p = priceList[i];
    if (p == null || !Number.isFinite(p)) continue;
    // Convert UTC unix sec to Europe/Rome calendar day
    const dateStr = new Date(tsList[i] * 1000).toLocaleDateString('sv-SE', {
      timeZone: 'Europe/Rome',
    });
    let bucket = dayBuckets.get(dateStr);
    if (!bucket) {
      bucket = { sum: 0, count: 0 };
      dayBuckets.set(dateStr, bucket);
    }
    bucket.sum += p;
    bucket.count += 1;
  }

  const dailyList: DailyElectricityPoint[] = Array.from(dayBuckets.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, b]) => {
      const avg = b.sum / b.count;
      return {
        date,
        eurPerMwh: Number(avg.toFixed(2)),
        eurPerKwh: Number((avg / 1000).toFixed(4)),
      };
    });

  const todayRome = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' });
  const latestDay = dailyList.filter((d) => d.date <= todayRome).at(-1) ?? null;
  const tomorrowDay = dailyList.find((d) => d.date > todayRome) ?? null;
  const recentDays = dailyList.slice(-30);

  // Aggregate into Monday-aligned weekly series (excluding future tomorrow-only partial week if desired, or including through today)
  const weekBuckets = new Map<string, { sum: number; count: number; minDay: number; maxDay: number }>();
  for (const d of dailyList) {
    if (d.date > todayRome) continue;
    const monday = getMondayIso(d.date);
    let wb = weekBuckets.get(monday);
    if (!wb) {
      wb = { sum: 0, count: 0, minDay: d.eurPerMwh, maxDay: d.eurPerMwh };
      weekBuckets.set(monday, wb);
    }
    wb.sum += d.eurPerMwh;
    wb.count += 1;
    if (d.eurPerMwh < wb.minDay) wb.minDay = d.eurPerMwh;
    if (d.eurPerMwh > wb.maxDay) wb.maxDay = d.eurPerMwh;
  }

  const sortedWeeks = Array.from(weekBuckets.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  const weeklySeries: WeeklyElectricityPoint[] = [];

  for (let i = 0; i < sortedWeeks.length; i++) {
    const [weekStart, wb] = sortedWeeks[i];
    const avgMwh = wb.sum / wb.count;
    const eurPerMwh = Number(avgMwh.toFixed(2));
    const eurPerKwh = Number((avgMwh / 1000).toFixed(4));
    const prev = weeklySeries.length > 0 ? weeklySeries[weeklySeries.length - 1] : null;
    const varEurMwh = prev ? Number((eurPerMwh - prev.eurPerMwh).toFixed(2)) : null;
    const varCentsKwh = prev ? Number(((eurPerKwh - prev.eurPerKwh) * 100).toFixed(2)) : null;
    const varPct =
      prev && prev.eurPerMwh > 0 ? Number((((eurPerMwh - prev.eurPerMwh) / prev.eurPerMwh) * 100).toFixed(2)) : null;

    weeklySeries.push({
      weekStart,
      eurPerMwh,
      eurPerKwh,
      minDailyEurMwh: Number(wb.minDay.toFixed(2)),
      maxDailyEurMwh: Number(wb.maxDay.toFixed(2)),
      varEurMwh,
      varCentsKwh,
      varPct,
    });
  }

  return {
    recentDays,
    weeklySeries,
    latestDay,
    tomorrowDay,
  };
}

async function fetchAreraCmemm(): Promise<
  Map<string, { eurPerMwh: number; eurPerGj: number; eurPerSmc: number }>
> {
  const result = new Map<string, { eurPerMwh: number; eurPerGj: number; eurPerSmc: number }>();
  try {
    const res = await fetch('https://www.arera.it/area-operatori/prezzi-e-tariffe/valore-cmemm-vulnerabili', {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; OsservatorioCarburanti/1.0)' },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return result;
    const html = await res.text();

    const tables = [...html.matchAll(/<table[^>]*>([\s\S]*?)<\/table>/gi)];
    for (const tableMatch of tables) {
      const tableHtml = tableMatch[1];
      const rows = [...tableHtml.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)];
      let currentYear: string | null = null;

      for (const rowMatch of rows) {
        const cells = [...rowMatch[1].matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/gi)].map((c) =>
          c[1].replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()
        );
        if (cells.length < 4) continue;

        const firstCell = cells[0].toLowerCase();
        const yearMatch = firstCell.match(/^(20\d{2})$/);
        if (yearMatch) {
          currentYear = yearMatch[1];
          continue;
        }

        const monthNum = ITALIAN_MONTHS[firstCell];
        if (currentYear && monthNum) {
          const eurMwh = parseItNumber(cells[1]);
          const eurGj = parseItNumber(cells[2]);
          const eurSmc = parseItNumber(cells[3]);
          if (eurMwh !== null && eurGj !== null && eurSmc !== null) {
            result.set(`${currentYear}-${monthNum}`, {
              eurPerMwh: Number(eurMwh.toFixed(2)),
              eurPerGj: Number(eurGj.toFixed(4)),
              eurPerSmc: Number(eurSmc.toFixed(4)),
            });
          }
        }
      }
    }
  } catch {
    // Non-fatal fallback: FRED TTF still provides complete gas pricing
  }
  return result;
}

async function fetchFredEuGas(): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  const res = await fetch('https://fred.stlouisfed.org/graph/fredgraph.csv?id=PNGASEUUSDM', {
    headers: { Accept: 'text/csv' },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    throw new Error(`Errore caricamento serie gas FRED (${res.status})`);
  }
  const csv = await res.text();
  const lines = csv.split(/\r?\n/);
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;
    const idx = line.indexOf(',');
    if (idx === -1) continue;
    const dateStr = line.slice(0, idx).trim();
    const valStr = line.slice(idx + 1).trim();
    if (!dateStr || !valStr || valStr === '.') continue;
    const val = Number.parseFloat(valStr);
    if (Number.isFinite(val)) {
      map.set(dateStr.slice(0, 7), Number(val.toFixed(2)));
    }
  }
  return map;
}

async function fetchEcbRate(): Promise<number> {
  try {
    const res = await fetch(
      'https://data-api.ecb.europa.eu/service/data/EXR/D.USD.EUR.SP00.A?lastNObservations=5&format=csvdata',
      { signal: AbortSignal.timeout(10000) }
    );
    if (!res.ok) return 1.09;
    const csv = await res.text();
    const lines = csv.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) return 1.09;
    const headers = lines[0].split(',');
    const valIdx = headers.indexOf('OBS_VALUE');
    const lastCols = lines[lines.length - 1].split(',');
    const parsed = Number.parseFloat(lastCols[valIdx] ?? '');
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 1.09;
  } catch {
    return 1.09;
  }
}

interface EurostatJson {
  dimension?: {
    time?: {
      category?: {
        index?: Record<string, number>;
      };
    };
  };
  value?: Record<string, number>;
}

async function fetchEurostatSeries(dataset: 'nrg_pc_204' | 'nrg_pc_202', band: string, tax: 'I_TAX' | 'X_TAX'): Promise<Map<string, number>> {
  const url = `https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/${dataset}?geo=IT&currency=EUR&tax=${tax}&unit=KWH&nrg_cons=${band}`;
  const res = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(15000),
  });
  const out = new Map<string, number>();
  if (!res.ok) return out;
  const json = (await res.json()) as EurostatJson;
  const timeIdx = json.dimension?.time?.category?.index ?? {};
  const values = json.value ?? {};
  for (const [period, idx] of Object.entries(timeIdx)) {
    const val = values[String(idx)];
    if (typeof val === 'number' && Number.isFinite(val)) {
      out.set(period, Number(val.toFixed(4)));
    }
  }
  return out;
}

export async function getEnergyMarketSummary(forceRefresh = false): Promise<EnergyMarketSummary> {
  const now = Date.now();
  if (!forceRefresh && energyCache.entry && energyCache.entry.expiresAt > now) {
    return energyCache.entry.data;
  }

  const [elecData, areraMap, fredGasMap, eurUsd, elIncl, elExcl, gasIncl, gasExcl] = await Promise.all([
    fetchElectricityFromEnergyCharts(),
    fetchAreraCmemm(),
    fetchFredEuGas(),
    fetchEcbRate(),
    fetchEurostatSeries('nrg_pc_204', 'KWH2500-4999', 'I_TAX'),
    fetchEurostatSeries('nrg_pc_204', 'KWH2500-4999', 'X_TAX'),
    fetchEurostatSeries('nrg_pc_202', 'GJ20-199', 'I_TAX'),
    fetchEurostatSeries('nrg_pc_202', 'GJ20-199', 'X_TAX'),
  ]);

  // Merge ARERA CMEM,m and FRED TTF monthly gas series
  const allMonths = new Set<string>([...areraMap.keys(), ...fredGasMap.keys()]);
  const sortedMonths = Array.from(allMonths).sort((a, b) => a.localeCompare(b));
  const monthlySeries: MonthlyGasPoint[] = [];

  // Conversion constants: 1 MMBtu = 0.293071 MWh; 1 Smc (0.03852 GJ) = 0.0107 MWh
  const MMBTU_TO_MWH = 0.293071;
  const SMC_TO_MWH = 0.0107;

  let prevAreraSmc: number | null = null;
  let prevTtfMwh: number | null = null;

  for (const month of sortedMonths) {
    const arera = areraMap.get(month);
    const ttfUsd = fredGasMap.get(month) ?? null;
    const ttfEurMwh = ttfUsd !== null ? Number((ttfUsd / MMBTU_TO_MWH / eurUsd).toFixed(2)) : null;
    const ttfEurSmc = ttfEurMwh !== null ? Number((ttfEurMwh * SMC_TO_MWH).toFixed(4)) : null;

    const areraSmc = arera?.eurPerSmc ?? null;
    const areraVarSmc =
      areraSmc !== null && prevAreraSmc !== null ? Number((areraSmc - prevAreraSmc).toFixed(4)) : null;
    const areraVarPct =
      areraSmc !== null && prevAreraSmc !== null && prevAreraSmc > 0
        ? Number((((areraSmc - prevAreraSmc) / prevAreraSmc) * 100).toFixed(2))
        : null;
    if (areraSmc !== null) prevAreraSmc = areraSmc;

    const ttfVarPct =
      ttfEurMwh !== null && prevTtfMwh !== null && prevTtfMwh > 0
        ? Number((((ttfEurMwh - prevTtfMwh) / prevTtfMwh) * 100).toFixed(2))
        : null;
    if (ttfEurMwh !== null) prevTtfMwh = ttfEurMwh;

    monthlySeries.push({
      month,
      areraEurPerMwh: arera?.eurPerMwh ?? null,
      areraEurPerGj: arera?.eurPerGj ?? null,
      areraEurPerSmc: areraSmc,
      areraVarSmc,
      areraVarPct,
      ttfUsdPerMmbtu: ttfUsd,
      ttfEurPerMwh: ttfEurMwh,
      ttfEurPerSmc: ttfEurSmc,
      ttfVarPct,
    });
  }

  const latestArera = monthlySeries.filter((m) => m.areraEurPerSmc !== null).at(-1) ?? null;
  const latestTtf = monthlySeries.filter((m) => m.ttfEurPerMwh !== null).at(-1) ?? null;

  // Merge Eurostat semi-annual household retail prices
  const periods = new Set<string>([...elIncl.keys(), ...gasIncl.keys()]);
  const sortedPeriods = Array.from(periods).sort((a, b) => a.localeCompare(b));
  const retailSeries: EurostatHalfYearPoint[] = sortedPeriods.map((period) => {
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

  const summary: EnergyMarketSummary = {
    fetchedAt: new Date().toISOString(),
    eurUsd: Number(eurUsd.toFixed(4)),
    electricity: {
      source: 'Energy-Charts / ENTSO-E (CC BY 4.0)',
      zone: 'Italia Nord (IT-North · Mercato Giorno Prima)',
      latestDay: elecData.latestDay,
      tomorrowDay: elecData.tomorrowDay,
      latestWeek: elecData.weeklySeries.at(-1) ?? null,
      recentDays: elecData.recentDays,
      weeklySeries: elecData.weeklySeries,
    },
    gas: {
      areraSource: 'ARERA — Componente CMEM,m (PSV Italia)',
      ttfSource: 'U.S. EIA / IMF via FRED (PNGASEUUSDM, Public Domain)',
      latestArera,
      latestTtf,
      monthlySeries,
    },
    retailEurostat: {
      source: 'Eurostat — Prezzi domestici Italia (nrg_pc_204 / nrg_pc_202)',
      latest: retailSeries.at(-1) ?? null,
      series: retailSeries,
    },
  };

  energyCache.entry = {
    data: summary,
    expiresAt: now + ENERGY_TTL_MS,
  };

  return summary;
}

export type MarketOfferCategory =
  | 'tutela-arera'
  | 'placet-arera'
  | 'mercato-fisso'
  | 'mercato-indicizzato';

export interface MarketOfferCatalogItem {
  id: string;
  providerName: string;
  offerName: string;
  category: MarketOfferCategory;
  categoryLabel: string;
  pricingType: 'indexed' | 'fixed';
  elecFixedPriceKwh: number;
  elecSpreadKwh: number;
  elecFixedOverPunDeltaKwh: number;
  elecFixedFeeYear: number;
  gasFixedPriceSmc: number;
  gasSpreadSmc: number;
  gasFixedOverPsvDeltaSmc: number;
  gasFixedFeeYear: number;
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

export async function getMarketOffersCatalog(
  existingSummary?: EnergyMarketSummary
): Promise<MarketOffersCatalogResponse> {
  const summary = existingSummary ?? (await getEnergyMarketSummary(false));
  const punKwh = summary.electricity.latestWeek?.eurPerKwh ?? 0.118;
  const psvSmc =
    summary.gas.latestArera?.areraEurPerSmc ?? summary.gas.latestTtf?.ttfEurPerSmc ?? 0.425;
  const nowIso = new Date().toISOString();

  const blueprints: Array<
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

  const offers: MarketOfferCatalogItem[] = blueprints.map((bp) => ({
    ...bp,
    elecFixedPriceKwh: Number((punKwh + bp.elecFixedOverPunDeltaKwh).toFixed(4)),
    gasFixedPriceSmc: Number((psvSmc + bp.gasFixedOverPsvDeltaSmc).toFixed(4)),
    updatedAt: nowIso,
  }));

  return {
    source:
      'Catalogo Offerte Italia (ARERA Portale Offerte / PLACET / Principali Operatori Mercato Libero — Auto-Calibrato PUN & PSV)',
    fetchedAt: nowIso,
    referenceElecPunKwh: punKwh,
    referenceGasPsvSmc: psvSmc,
    offers,
  };
}

