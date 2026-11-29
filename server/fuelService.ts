// Server-side data aggregation using 100% public Open Data sources:
// - MASE / SISEN (Italy): official weekly fuel prices & net-of-tax series (IODL 2.0)
// - MIMIT Osservaprezzi (Italy): daily station prices & registry (IODL 2.0)
// - U.S. EIA via FRED: official daily Brent & WTI spot prices (Public Domain)
// - European Central Bank (ECB): official daily EUR/USD reference rate (Open Data)

export interface WeeklyFuelPoint {
  date: string;
  petrol: number;        // EUR/L incl. taxes
  diesel: number;        // EUR/L incl. taxes
  gpl: number | null;    // EUR/L incl. taxes
  petrolNet: number | null;
  dieselNet: number | null;
  petrolTaxes: number | null;
  dieselTaxes: number | null;
  petrolVar: number | null;     // EUR/L weekly change
  dieselVar: number | null;     // EUR/L weekly change
  petrolVarPct: number | null;  // % weekly change
  dieselVarPct: number | null;  // % weekly change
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

export interface MimitDailySummary {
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

export interface OilMarketData {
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

const PROVINCE_TO_REGION: Record<string, string> = {
  AQ: 'Abruzzo', CH: 'Abruzzo', PE: 'Abruzzo', TE: 'Abruzzo',
  MT: 'Basilicata', PZ: 'Basilicata',
  CS: 'Calabria', CZ: 'Calabria', KR: 'Calabria', RC: 'Calabria', VV: 'Calabria',
  AV: 'Campania', BN: 'Campania', CE: 'Campania', NA: 'Campania', SA: 'Campania',
  BO: 'Emilia-Romagna', FC: 'Emilia-Romagna', FE: 'Emilia-Romagna', MO: 'Emilia-Romagna',
  PC: 'Emilia-Romagna', PR: 'Emilia-Romagna', RA: 'Emilia-Romagna', RE: 'Emilia-Romagna', RN: 'Emilia-Romagna',
  GO: 'Friuli-Venezia Giulia', PN: 'Friuli-Venezia Giulia', TS: 'Friuli-Venezia Giulia', UD: 'Friuli-Venezia Giulia',
  FR: 'Lazio', LT: 'Lazio', RI: 'Lazio', RM: 'Lazio', VT: 'Lazio',
  GE: 'Liguria', IM: 'Liguria', SP: 'Liguria', SV: 'Liguria',
  BG: 'Lombardia', BS: 'Lombardia', CO: 'Lombardia', CR: 'Lombardia', LC: 'Lombardia',
  LO: 'Lombardia', MB: 'Lombardia', MI: 'Lombardia', MN: 'Lombardia', PV: 'Lombardia',
  SO: 'Lombardia', VA: 'Lombardia',
  AN: 'Marche', AP: 'Marche', FM: 'Marche', MC: 'Marche', PU: 'Marche',
  CB: 'Molise', IS: 'Molise',
  AL: 'Piemonte', AT: 'Piemonte', BI: 'Piemonte', CN: 'Piemonte',
  NO: 'Piemonte', TO: 'Piemonte', VB: 'Piemonte', VC: 'Piemonte',
  BA: 'Puglia', BR: 'Puglia', BT: 'Puglia', FG: 'Puglia', LE: 'Puglia', TA: 'Puglia',
  CA: 'Sardegna', NU: 'Sardegna', OR: 'Sardegna', SS: 'Sardegna', SU: 'Sardegna',
  CI: 'Sardegna', VS: 'Sardegna', OG: 'Sardegna', OT: 'Sardegna',
  AG: 'Sicilia', CL: 'Sicilia', CT: 'Sicilia', EN: 'Sicilia', ME: 'Sicilia',
  PA: 'Sicilia', RG: 'Sicilia', SR: 'Sicilia', TP: 'Sicilia',
  AR: 'Toscana', FI: 'Toscana', GR: 'Toscana', LI: 'Toscana', LU: 'Toscana',
  MS: 'Toscana', PI: 'Toscana', PO: 'Toscana', PT: 'Toscana', SI: 'Toscana',
  BZ: 'Trentino-Alto Adige', TN: 'Trentino-Alto Adige',
  PG: 'Umbria', TR: 'Umbria',
  AO: "Valle d'Aosta",
  BL: 'Veneto', PD: 'Veneto', RO: 'Veneto', TV: 'Veneto', VE: 'Veneto', VI: 'Veneto', VR: 'Veneto',
};

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

interface RawOilCache {
  fetchedAt: string;
  brentAll: Array<{ date: string; close: number }>;
  wtiAll: Array<{ date: string; close: number }>;
  eurUsd: number;
  eurUsdChangePct: number;
  eurUsdDate: string;
}

const maseCache: { entry: CacheEntry<{ fetchedAt: string; series: WeeklyFuelPoint[] }> | null } = { entry: null };
const mimitCache: { entry: CacheEntry<MimitDailySummary> | null } = { entry: null };
const rawOilCache: { entry: CacheEntry<RawOilCache> | null } = { entry: null };

const MASE_TTL_MS = 15 * 60 * 1000;   // 15 minutes
const MIMIT_TTL_MS = 30 * 60 * 1000;  // 30 minutes
const OIL_TTL_MS = 30 * 60 * 1000;    // 30 minutes (official daily EIA/FRED + ECB)

interface MaseRawRow {
  date: string;
  petrol: string | null;
  carDiesel: string | null;
  gpl: string | null;
}

function parseMaseNum(val: string | null | undefined): number | null {
  if (val == null || val === '') return null;
  const n = Number.parseFloat(val);
  return Number.isFinite(n) ? n / 1000 : null;
}

export async function getMaseWeeklySeries(forceRefresh = false): Promise<{ fetchedAt: string; series: WeeklyFuelPoint[] }> {
  const now = Date.now();
  if (!forceRefresh && maseCache.entry && maseCache.entry.expiresAt > now) {
    return maseCache.entry.data;
  }

  const [grossRes, netRes] = await Promise.all([
    fetch('https://sisen.mase.gov.it/dgsaie/api/v1/weekly-prices/report?years=2026', {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(15000),
    }),
    fetch('https://sisen.mase.gov.it/dgsaie/api/v1/weekly-prices/report?type=NET&years=2026', {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(15000),
    }),
  ]);

  if (!grossRes.ok) {
    throw new Error(`Errore risposta MASE (${grossRes.status})`);
  }

  const grossRows = (await grossRes.json()) as MaseRawRow[];
  const netRows = netRes.ok ? ((await netRes.json()) as MaseRawRow[]) : [];

  const netMap = new Map<string, MaseRawRow>();
  for (const row of netRows) {
    netMap.set(row.date, row);
  }

  const validGross = grossRows
    .filter((r) => r.date && r.petrol != null && r.carDiesel != null)
    .sort((a, b) => a.date.localeCompare(b.date));

  const series: WeeklyFuelPoint[] = [];
  for (let i = 0; i < validGross.length; i++) {
    const row = validGross[i];
    const petrol = parseMaseNum(row.petrol);
    const diesel = parseMaseNum(row.carDiesel);
    if (petrol === null || diesel === null) continue;

    const gpl = parseMaseNum(row.gpl);
    const netRow = netMap.get(row.date);
    const petrolNet = parseMaseNum(netRow?.petrol);
    const dieselNet = parseMaseNum(netRow?.carDiesel);

    const prev = series.length > 0 ? series[series.length - 1] : null;
    const petrolVar = prev ? Number((petrol - prev.petrol).toFixed(5)) : null;
    const dieselVar = prev ? Number((diesel - prev.diesel).toFixed(5)) : null;
    const petrolVarPct = prev && prev.petrol > 0 ? Number((((petrol - prev.petrol) / prev.petrol) * 100).toFixed(3)) : null;
    const dieselVarPct = prev && prev.diesel > 0 ? Number((((diesel - prev.diesel) / prev.diesel) * 100).toFixed(3)) : null;

    series.push({
      date: row.date,
      petrol: Number(petrol.toFixed(4)),
      diesel: Number(diesel.toFixed(4)),
      gpl: gpl !== null ? Number(gpl.toFixed(4)) : null,
      petrolNet: petrolNet !== null ? Number(petrolNet.toFixed(4)) : null,
      dieselNet: dieselNet !== null ? Number(dieselNet.toFixed(4)) : null,
      petrolTaxes: petrolNet !== null ? Number((petrol - petrolNet).toFixed(4)) : null,
      dieselTaxes: dieselNet !== null ? Number((diesel - dieselNet).toFixed(4)) : null,
      petrolVar,
      dieselVar,
      petrolVarPct,
      dieselVarPct,
    });
  }

  const payload = {
    fetchedAt: new Date().toISOString(),
    series,
  };

  maseCache.entry = {
    data: payload,
    expiresAt: now + MASE_TTL_MS,
  };

  return payload;
}

function addAccum(acc: { sum: number; count: number }, value: number) {
  acc.sum += value;
  acc.count += 1;
}

export async function getMimitDailySummary(forceRefresh = false): Promise<MimitDailySummary> {
  const now = Date.now();
  if (!forceRefresh && mimitCache.entry && mimitCache.entry.expiresAt > now) {
    return mimitCache.entry.data;
  }

  let anagText = '';
  let prezziText = '';

  try {
    const reqHeaders = {
      'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      'Accept': 'text/csv,text/plain,*/*;q=0.9',
      'Accept-Language': 'it-IT,it;q=0.9,en-US;q=0.8,en;q=0.7',
    };
    const [anagRes, prezziRes] = await Promise.all([
      fetch('https://www.mimit.gov.it/images/exportCSV/anagrafica_impianti_attivi.csv', {
        headers: reqHeaders,
        signal: AbortSignal.timeout(25000),
      }),
      fetch('https://www.mimit.gov.it/images/exportCSV/prezzo_alle_8.csv', {
        headers: reqHeaders,
        signal: AbortSignal.timeout(25000),
      }),
    ]);

    if (!anagRes.ok || !prezziRes.ok) {
      throw new Error(`Errore download CSV MIMIT (${anagRes.status}/${prezziRes.status})`);
    }

    [anagText, prezziText] = await Promise.all([anagRes.text(), prezziRes.text()]);
  } catch (err) {
    // Fallback to pre-generated static snapshot if MIMIT geo-blocks or times out (e.g. from US GitHub Actions runners)
    const fs = await import('node:fs/promises');
    const path = await import('node:path');
    const fallbackPath = path.resolve(process.cwd(), 'public/data/fuel-daily-mimit.json');
    const rawJson = await fs.readFile(fallbackPath, 'utf-8');
    const cachedSummary = JSON.parse(rawJson) as MimitDailySummary;
    mimitCache.entry = {
      data: cachedSummary,
      expiresAt: now + MIMIT_TTL_MS,
    };
    return cachedSummary;
  }

  const stationRegion = new Map<string, string>();
  const anagLines = anagText.split(/\r?\n/);
  for (let i = 2; i < anagLines.length; i++) {
    const line = anagLines[i];
    if (!line) continue;
    const cols = line.split('|');
    if (cols.length < 8) continue;
    const id = cols[0].trim();
    const prov = cols[7].trim().toUpperCase();
    const region = PROVINCE_TO_REGION[prov];
    if (id && region) {
      stationRegion.set(id, region);
    }
  }

  const prezziLines = prezziText.split(/\r?\n/);
  let extractedDate = '';
  const firstLine = prezziLines[0] || '';
  const dateMatch = firstLine.match(/(\d{4}-\d{2}-\d{2})/);
  if (dateMatch) {
    extractedDate = dateMatch[1];
  }

  const nat = {
    petrolSelf: { sum: 0, count: 0 },
    petrolServito: { sum: 0, count: 0 },
    dieselSelf: { sum: 0, count: 0 },
    dieselServito: { sum: 0, count: 0 },
    gpl: { sum: 0, count: 0 },
  };

  interface RegionBucket {
    stations: Set<string>;
    petrolSelf: { sum: number; count: number };
    dieselSelf: { sum: number; count: number };
    petrolServito: { sum: number; count: number };
    dieselServito: { sum: number; count: number };
  }

  const regionMap = new Map<string, RegionBucket>();
  const seenStations = new Set<string>();
  let totalObservations = 0;

  for (let i = 2; i < prezziLines.length; i++) {
    const line = prezziLines[i];
    if (!line) continue;
    const cols = line.split('|');
    if (cols.length < 4) continue;

    const id = cols[0].trim();
    const desc = cols[1].trim().toLowerCase();
    const price = Number.parseFloat(cols[2].trim().replace(',', '.'));
    const isSelf = cols[3].trim() === '1';

    if (!Number.isFinite(price) || price < 0.4 || price > 4.5) continue;

    totalObservations += 1;
    seenStations.add(id);

    const region = stationRegion.get(id);
    let bucket: RegionBucket | undefined;
    if (region) {
      bucket = regionMap.get(region);
      if (!bucket) {
        bucket = {
          stations: new Set<string>(),
          petrolSelf: { sum: 0, count: 0 },
          dieselSelf: { sum: 0, count: 0 },
          petrolServito: { sum: 0, count: 0 },
          dieselServito: { sum: 0, count: 0 },
        };
        regionMap.set(region, bucket);
      }
      bucket.stations.add(id);
    }

    if (desc === 'benzina') {
      if (isSelf) {
        addAccum(nat.petrolSelf, price);
        if (bucket) addAccum(bucket.petrolSelf, price);
      } else {
        addAccum(nat.petrolServito, price);
        if (bucket) addAccum(bucket.petrolServito, price);
      }
    } else if (desc === 'gasolio') {
      if (isSelf) {
        addAccum(nat.dieselSelf, price);
        if (bucket) addAccum(bucket.dieselSelf, price);
      } else {
        addAccum(nat.dieselServito, price);
        if (bucket) addAccum(bucket.dieselServito, price);
      }
    } else if (desc === 'gpl') {
      addAccum(nat.gpl, price);
    }
  }

  const avgOrNull = (b: { sum: number; count: number }) =>
    b.count > 0 ? Number((b.sum / b.count).toFixed(3)) : null;

  const natPetrolSelf = avgOrNull(nat.petrolSelf);
  const natDieselSelf = avgOrNull(nat.dieselSelf);

  const regions: RegionalFuelAverage[] = Array.from(regionMap.entries())
    .map(([region, b]) => {
      const pSelf = avgOrNull(b.petrolSelf);
      const dSelf = avgOrNull(b.dieselSelf);
      return {
        region,
        stationsCount: b.stations.size,
        petrolSelf: pSelf,
        dieselSelf: dSelf,
        petrolServito: avgOrNull(b.petrolServito),
        dieselServito: avgOrNull(b.dieselServito),
        petrolSpreadVsNational:
          pSelf !== null && natPetrolSelf !== null
            ? Number((pSelf - natPetrolSelf).toFixed(3))
            : null,
        dieselSpreadVsNational:
          dSelf !== null && natDieselSelf !== null
            ? Number((dSelf - natDieselSelf).toFixed(3))
            : null,
      };
    })
    .sort((a, b) => a.region.localeCompare(b.region, 'it'));

  const summary: MimitDailySummary = {
    extractedDate: extractedDate || new Date().toISOString().slice(0, 10),
    fetchedAt: new Date().toISOString(),
    totalStations: seenStations.size,
    totalObservations,
    national: {
      petrolSelf: natPetrolSelf,
      petrolSelfCount: nat.petrolSelf.count,
      petrolServito: avgOrNull(nat.petrolServito),
      petrolServitoCount: nat.petrolServito.count,
      dieselSelf: natDieselSelf,
      dieselSelfCount: nat.dieselSelf.count,
      dieselServito: avgOrNull(nat.dieselServito),
      dieselServitoCount: nat.dieselServito.count,
      gpl: avgOrNull(nat.gpl),
      gplCount: nat.gpl.count,
    },
    regions,
  };

  mimitCache.entry = {
    data: summary,
    expiresAt: now + MIMIT_TTL_MS,
  };

  return summary;
}

const FRED_SERIES_URLS = {
  DCOILBRENTEU: 'https://fred.stlouisfed.org/graph/fredgraph.csv?id=DCOILBRENTEU',
  DCOILWTICO: 'https://fred.stlouisfed.org/graph/fredgraph.csv?id=DCOILWTICO',
} as const;

async function fetchFredSeries(seriesId: keyof typeof FRED_SERIES_URLS): Promise<Array<{ date: string; close: number }>> {
  const url = FRED_SERIES_URLS[seriesId];
  const res = await fetch(url, {
    headers: { Accept: 'text/csv' },
    signal: AbortSignal.timeout(15000),
  });

  if (!res.ok) {
    throw new Error(`Errore caricamento serie ufficiale ${seriesId} (${res.status})`);
  }

  const csv = await res.text();
  const lines = csv.split(/\r?\n/);
  const rows: Array<{ date: string; close: number }> = [];

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;
    const commaIdx = line.indexOf(',');
    if (commaIdx === -1) continue;
    const date = line.slice(0, commaIdx).trim();
    const valStr = line.slice(commaIdx + 1).trim();
    if (!date || !valStr || valStr === '.') continue;
    const close = Number.parseFloat(valStr);
    if (!Number.isFinite(close)) continue;
    rows.push({ date, close: Number(close.toFixed(2)) });
  }

  return rows;
}

async function fetchEcbEurUsd(): Promise<{ rate: number; changePct: number; date: string }> {
  const url = 'https://data-api.ecb.europa.eu/service/data/EXR/D.USD.EUR.SP00.A?lastNObservations=10&format=csvdata';
  const res = await fetch(url, {
    headers: { Accept: 'text/csv' },
    signal: AbortSignal.timeout(12000),
  });

  if (!res.ok) {
    throw new Error(`Errore risposta BCE cambio EUR/USD (${res.status})`);
  }

  const csv = await res.text();
  const lines = csv.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    throw new Error('Dati cambio BCE non disponibili');
  }

  const headers = lines[0].split(',');
  const dateIdx = headers.indexOf('TIME_PERIOD');
  const valIdx = headers.indexOf('OBS_VALUE');
  if (dateIdx === -1 || valIdx === -1) {
    throw new Error('Formato CSV BCE non riconosciuto');
  }

  const rates: Array<{ date: string; rate: number }> = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',');
    const date = cols[dateIdx]?.trim();
    const val = Number.parseFloat(cols[valIdx]?.trim() ?? '');
    if (date && Number.isFinite(val)) {
      rates.push({ date, rate: val });
    }
  }

  if (rates.length === 0) {
    throw new Error('Nessun tasso EUR/USD valido dalla BCE');
  }

  rates.sort((a, b) => a.date.localeCompare(b.date));
  const latest = rates[rates.length - 1];
  const prev = rates.length >= 2 ? rates[rates.length - 2] : latest;
  const changePct = prev.rate > 0 ? Number((((latest.rate - prev.rate) / prev.rate) * 100).toFixed(2)) : 0;

  return {
    rate: Number(latest.rate.toFixed(4)),
    changePct,
    date: latest.date,
  };
}

async function getRawOilData(forceRefresh = false): Promise<RawOilCache> {
  const now = Date.now();
  if (!forceRefresh && rawOilCache.entry && rawOilCache.entry.expiresAt > now) {
    return rawOilCache.entry.data;
  }

  const [brentAll, wtiAll, fx] = await Promise.all([
    fetchFredSeries('DCOILBRENTEU'),
    fetchFredSeries('DCOILWTICO'),
    fetchEcbEurUsd(),
  ]);

  const raw: RawOilCache = {
    fetchedAt: new Date().toISOString(),
    brentAll,
    wtiAll,
    eurUsd: fx.rate,
    eurUsdChangePct: fx.changePct,
    eurUsdDate: fx.date,
  };

  rawOilCache.entry = {
    data: raw,
    expiresAt: now + OIL_TTL_MS,
  };

  return raw;
}

const RANGE_DAYS: Record<string, number> = {
  '1mo': 31,
  '3mo': 92,
  '1y': 366,
  '5y': 365 * 5 + 2,
  '10y': 365 * 10 + 3,
  'max': 365 * 45,
};

function formatCrudeLabel(isoDate: string, rangeKey: string): string {
  const dt = new Date(`${isoDate}T12:00:00Z`);
  if (rangeKey === '5y' || rangeKey === '10y' || rangeKey === 'max') {
    return dt.toLocaleDateString('it-IT', { month: 'short', year: '2-digit', timeZone: 'Europe/Rome' });
  }
  return dt.toLocaleDateString('it-IT', { day: '2-digit', month: 'short', timeZone: 'Europe/Rome' });
}

function downsampleSeries(
  rows: Array<{ date: string; close: number }>,
  rangeKey: string
): Array<{ date: string; close: number }> {
  if (rows.length <= 320) return rows;

  // For multi-year views (>320 points), keep weekly Friday/last-of-week or monthly samples for crisp rendering
  const step = rangeKey === 'max' ? 21 : rangeKey === '10y' ? 5 : 4;
  const sampled: Array<{ date: string; close: number }> = [];
  for (let i = 0; i < rows.length; i++) {
    if (i % step === 0 || i === rows.length - 1) {
      sampled.push(rows[i]);
    }
  }
  return sampled;
}

function buildCrudeQuote(
  allRows: Array<{ date: string; close: number }>,
  symbol: 'DCOILBRENTEU' | 'DCOILWTICO',
  name: string,
  rangeKey: string
): CrudeQuote {
  if (allRows.length === 0) {
    throw new Error(`Dati ufficiali mancanti per ${symbol}`);
  }

  const latest = allRows[allRows.length - 1];
  const prev = allRows.length >= 2 ? allRows[allRows.length - 2] : latest;
  const latestMs = new Date(`${latest.date}T12:00:00Z`).getTime();

  // Compute 52-week high/low over the last 366 days
  const cutoff52w = latestMs - 366 * 24 * 3600 * 1000;
  let high52: number | null = null;
  let low52: number | null = null;
  for (let i = allRows.length - 1; i >= 0; i--) {
    const ms = new Date(`${allRows[i].date}T12:00:00Z`).getTime();
    if (ms < cutoff52w) break;
    const c = allRows[i].close;
    if (high52 === null || c > high52) high52 = c;
    if (low52 === null || c < low52) low52 = c;
  }

  const days = RANGE_DAYS[rangeKey] ?? 92;
  const cutoffRange = latestMs - days * 24 * 3600 * 1000;
  const filtered = allRows.filter((r) => new Date(`${r.date}T12:00:00Z`).getTime() >= cutoffRange);
  const periodFirst = filtered.length > 0 ? filtered[0] : latest;
  const periodChangePercent =
    periodFirst.close > 0 ? Number((((latest.close - periodFirst.close) / periodFirst.close) * 100).toFixed(2)) : 0;

  const sampled = downsampleSeries(filtered, rangeKey);
  const history: CrudePoint[] = sampled.map((r) => ({
    timestamp: Math.floor(new Date(`${r.date}T12:00:00Z`).getTime() / 1000),
    dateLabel: formatCrudeLabel(r.date, rangeKey),
    isoDate: r.date,
    close: r.close,
  }));

  const change = Number((latest.close - prev.close).toFixed(2));
  const changePercent = prev.close > 0 ? Number((((latest.close - prev.close) / prev.close) * 100).toFixed(2)) : 0;

  return {
    symbol,
    name,
    exchange: 'U.S. EIA via FRED (Public Domain)',
    currency: 'USD',
    price: latest.close,
    previousClose: prev.close,
    change,
    changePercent,
    periodChangePercent,
    fiftyTwoWeekHigh: high52,
    fiftyTwoWeekLow: low52,
    marketTime: `${latest.date}T12:00:00Z`,
    latestDate: latest.date,
    history,
  };
}

export async function getRealTimeOilMarket(rangeKey = '3mo', forceRefresh = false): Promise<OilMarketData> {
  const safeRangeKey = RANGE_DAYS[rangeKey] ? rangeKey : '3mo';
  const raw = await getRawOilData(forceRefresh);

  const brent = buildCrudeQuote(raw.brentAll, 'DCOILBRENTEU', 'Brent Europe Spot (EIA)', safeRangeKey);
  const wti = buildCrudeQuote(raw.wtiAll, 'DCOILWTICO', 'WTI Cushing Spot (EIA)', safeRangeKey);

  const brentEurPerBarrel = Number((brent.price / raw.eurUsd).toFixed(2));
  const wtiEurPerBarrel = Number((wti.price / raw.eurUsd).toFixed(2));
  const brentEurPerLiter = Number((brentEurPerBarrel / 158.9873).toFixed(3));
  const brentWtiSpreadUsd = Number((brent.price - wti.price).toFixed(2));

  return {
    fetchedAt: raw.fetchedAt,
    range: safeRangeKey,
    eurUsd: raw.eurUsd,
    eurUsdChangePct: raw.eurUsdChangePct,
    eurUsdDate: raw.eurUsdDate,
    brent,
    wti,
    brentEurPerBarrel,
    brentEurPerLiter,
    wtiEurPerBarrel,
    brentWtiSpreadUsd,
  };
}
