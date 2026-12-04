import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  getMaseWeeklySeries,
  getMimitDailySummary,
  getRealTimeOilMarket,
} from '../server/fuelService.ts';
import {
  getEnergyMarketSummary,
  getMarketOffersCatalog,
} from '../server/energyService.ts';
import type {
  CrudePoint,
  DailyElectricityPoint,
  EnergyMarketResponse,
  EurostatHalfYearPoint,
  MimitDailyResponse,
  MonthlyGasPoint,
  OilMarketResponse,
  WeeklyElectricityPoint,
  WeeklyFuelPoint,
  WeeklyFuelResponse,
} from '../src/types/market.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const OUT_DIR = path.resolve(__dirname, '../public/data');

const OIL_RANGES = ['1mo', '3mo', '1y', '5y', '10y', 'max'] as const;

interface MimitDailyHistoryPoint {
  date: string; // extractedDate (YYYY-MM-DD or DD/MM/YYYY normalized)
  fetchedAt: string;
  totalStations: number;
  petrolSelf: number | null;
  petrolServito: number | null;
  dieselSelf: number | null;
  dieselServito: number | null;
  gpl: number | null;
}

interface MimitDailyHistoryArchive {
  source: string;
  updatedAt: string;
  totalDays: number;
  series: MimitDailyHistoryPoint[];
}

async function readJsonIfExists<T>(filePath: string): Promise<T | null> {
  try {
    const raw = await fs.readFile(filePath, 'utf-8');
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

/**
 * Merges two time-series arrays by key without losing historical records.
 * Incoming records overwrite matching keys, while older keys not present in incoming are preserved.
 */
function mergeSeriesByKey<T>(
  existing: T[] | undefined,
  incoming: T[] | undefined,
  getKey: (item: T) => string,
  mergeItem?: (prev: T, next: T) => T
): T[] {
  const map = new Map<string, T>();
  for (const item of existing ?? []) {
    const key = getKey(item);
    if (key) map.set(key, item);
  }
  for (const item of incoming ?? []) {
    const key = getKey(item);
    if (!key) continue;
    const prev = map.get(key);
    map.set(key, prev && mergeItem ? mergeItem(prev, item) : item);
  }
  return Array.from(map.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([, val]) => val);
}

/**
 * Field-level non-null merge so temporary upstream nulls (e.g. FRED or ARERA missing one month)
 * never erase previously persisted historical values.
 */
function mergeNonNullFields<T extends object>(prev: T, next: T): T {
  const result = { ...(prev as Record<string, unknown>) };
  for (const [k, v] of Object.entries(next as Record<string, unknown>)) {
    if (v !== null && v !== undefined) {
      result[k] = v;
    }
  }
  return result as unknown as T;
}

function normalizeDateKey(rawDate: string): string {
  const trimmed = rawDate.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    return trimmed.slice(0, 10);
  }
  const itMatch = trimmed.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (itMatch) {
    return `${itMatch[3]}-${itMatch[2]}-${itMatch[1]}`;
  }
  return trimmed;
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });
  const nowIso = new Date().toISOString();

  // 1. MASE Weekly Fuel Series (Incremental Merge by week date)
  let fuelWeeklyCount = 0;
  let fuelWeeklyRange: [string | null, string | null] = [null, null];
  const weeklyPath = path.join(OUT_DIR, 'fuel-weekly.json');
  const existingWeekly = await readJsonIfExists<WeeklyFuelResponse>(weeklyPath);

  try {
    console.log('Scaricamento dati ufficiali MASE (carburanti settimanali)...');
    const mase = await getMaseWeeklySeries(true);
    const mergedSeries = mergeSeriesByKey<WeeklyFuelPoint>(
      existingWeekly?.series,
      mase.series,
      (p) => p.date,
      mergeNonNullFields
    );
    const addedCount = Math.max(0, mergedSeries.length - (existingWeekly?.series.length ?? 0));
    const weeklyPayload: WeeklyFuelResponse = {
      source: 'MASE / SISEN — Statistiche Energetiche e Minerarie',
      fetchedAt: mase.fetchedAt,
      totalAvailableWeeks: mergedSeries.length,
      latest: mergedSeries[mergedSeries.length - 1] ?? null,
      series: mergedSeries,
    };
    await fs.writeFile(weeklyPath, JSON.stringify(weeklyPayload), 'utf-8');
    fuelWeeklyCount = mergedSeries.length;
    fuelWeeklyRange = [mergedSeries[0]?.date ?? null, mergedSeries.at(-1)?.date ?? null];
    console.log(
      `✓ fuel-weekly.json (${mergedSeries.length} settimane in archivio, +${addedCount} nuove)`
    );
  } catch (err) {
    if (existingWeekly) {
      fuelWeeklyCount = existingWeekly.series.length;
      fuelWeeklyRange = [
        existingWeekly.series[0]?.date ?? null,
        existingWeekly.series.at(-1)?.date ?? null,
      ];
      console.warn(
        `⚠ MASE non raggiungibile (${(err as Error).message}): mantenuto fuel-weekly.json esistente (${fuelWeeklyCount} settimane).`
      );
    } else {
      throw err;
    }
  }

  // 2. MIMIT Daily & Regional Summary + Incremental Daily National History Archive
  let mimitStations = 0;
  let mimitHistoryDays = 0;
  const mimitPath = path.join(OUT_DIR, 'fuel-daily-mimit.json');
  const mimitHistoryPath = path.join(OUT_DIR, 'fuel-daily-mimit-history.json');
  const existingMimit = await readJsonIfExists<MimitDailyResponse>(mimitPath);
  const existingMimitHistory = await readJsonIfExists<MimitDailyHistoryArchive>(mimitHistoryPath);
  let activeMimit: MimitDailyResponse | null = existingMimit;

  try {
    console.log('Scaricamento dati ufficiali MIMIT (medie giornaliere e regionali)...');
    const mimit = await getMimitDailySummary(true);
    const mimitPayload: MimitDailyResponse = {
      source: 'MIMIT — Osservaprezzi Carburanti',
      ...mimit,
    };
    await fs.writeFile(mimitPath, JSON.stringify(mimitPayload), 'utf-8');
    activeMimit = mimitPayload;
    mimitStations = mimit.totalStations;
    console.log(`✓ fuel-daily-mimit.json (${mimit.totalStations} impianti)`);
  } catch (err) {
    if (existingMimit) {
      mimitStations = existingMimit.totalStations;
      console.warn(
        `⚠ MIMIT non raggiungibile dal runner (${(err as Error).message}): mantenuto fuel-daily-mimit.json esistente.`
      );
    } else {
      throw err;
    }
  }

  // Append/merge active MIMIT national snapshot into incremental daily history JSON
  if (activeMimit && activeMimit.extractedDate) {
    const dayPoint: MimitDailyHistoryPoint = {
      date: normalizeDateKey(activeMimit.extractedDate),
      fetchedAt: activeMimit.fetchedAt,
      totalStations: activeMimit.totalStations,
      petrolSelf: activeMimit.national.petrolSelf,
      petrolServito: activeMimit.national.petrolServito,
      dieselSelf: activeMimit.national.dieselSelf,
      dieselServito: activeMimit.national.dieselServito,
      gpl: activeMimit.national.gpl,
    };
    const mergedHistory = mergeSeriesByKey<MimitDailyHistoryPoint>(
      existingMimitHistory?.series,
      [dayPoint],
      (p) => p.date,
      mergeNonNullFields
    );
    const historyPayload: MimitDailyHistoryArchive = {
      source: 'MIMIT — Archivio Incrementale Medie Giornaliere Nazionali',
      updatedAt: nowIso,
      totalDays: mergedHistory.length,
      series: mergedHistory,
    };
    await fs.writeFile(mimitHistoryPath, JSON.stringify(historyPayload), 'utf-8');
    mimitHistoryDays = mergedHistory.length;
    console.log(
      `✓ fuel-daily-mimit-history.json (${mergedHistory.length} giorni in archivio storico)`
    );
  }

  // 3. EIA / FRED Crude Oil & ECB EUR/USD (Incremental Merge for oil-max and safe fallback for rolling ranges)
  let oilMaxCount = 0;
  try {
    console.log('Scaricamento dati ufficiali Petrolio EIA / FRED & Cambio BCE...');
    for (const range of OIL_RANGES) {
      const oilPath = path.join(OUT_DIR, `oil-${range}.json`);
      const existingOil = await readJsonIfExists<OilMarketResponse>(oilPath);
      const market = await getRealTimeOilMarket(range, false);

      // For 'max', merge cumulatively so historical points are never lost even if FRED trims older dates.
      const mergedBrentHistory =
        range === 'max'
          ? mergeSeriesByKey<CrudePoint>(
              existingOil?.brent.history,
              market.brent.history,
              (p) => p.isoDate
            )
          : market.brent.history.length > 0
            ? market.brent.history
            : (existingOil?.brent.history ?? []);

      const mergedWtiHistory =
        range === 'max'
          ? mergeSeriesByKey<CrudePoint>(
              existingOil?.wti.history,
              market.wti.history,
              (p) => p.isoDate
            )
          : market.wti.history.length > 0
            ? market.wti.history
            : (existingOil?.wti.history ?? []);

      const oilPayload: OilMarketResponse = {
        source: 'U.S. EIA (via FRED) & Banca Centrale Europea (BCE)',
        ...market,
        brent: {
          ...market.brent,
          history: mergedBrentHistory,
        },
        wti: {
          ...market.wti,
          history: mergedWtiHistory,
        },
      };

      await fs.writeFile(oilPath, JSON.stringify(oilPayload), 'utf-8');
      if (range === 'max') oilMaxCount = mergedBrentHistory.length;
      console.log(`✓ oil-${range}.json (${mergedBrentHistory.length} punti)`);
    }
  } catch (err) {
    const fallbackOil = await readJsonIfExists<OilMarketResponse>(path.join(OUT_DIR, 'oil-max.json'));
    if (fallbackOil) {
      oilMaxCount = fallbackOil.brent.history.length;
      console.warn(
        `⚠ FRED/BCE non raggiungibile (${(err as Error).message}): mantenuti file oil-*.json esistenti.`
      );
    } else {
      throw err;
    }
  }

  // 4. Electricity & Natural Gas (Incremental Merge on all series + Market Offers Catalog)
  const energyPath = path.join(OUT_DIR, 'energy-market.json');
  const existingEnergy = await readJsonIfExists<EnergyMarketResponse>(energyPath);
  let activeEnergy: EnergyMarketResponse | null = existingEnergy;

  try {
    console.log('Scaricamento dati ufficiali Luce & Gas (Energy-Charts, ARERA, Eurostat, FRED)...');
    const energy = await getEnergyMarketSummary(true);

    const mergedElecWeekly = mergeSeriesByKey<WeeklyElectricityPoint>(
      existingEnergy?.electricity.weeklySeries,
      energy.electricity.weeklySeries,
      (p) => p.weekStart,
      mergeNonNullFields
    );
    const mergedElecRecentDays = mergeSeriesByKey<DailyElectricityPoint>(
      existingEnergy?.electricity.recentDays,
      energy.electricity.recentDays,
      (p) => p.date
    ).slice(-120);

    const mergedGasMonthly = mergeSeriesByKey<MonthlyGasPoint>(
      existingEnergy?.gas.monthlySeries,
      energy.gas.monthlySeries,
      (p) => p.month,
      mergeNonNullFields
    );

    const mergedEurostat = mergeSeriesByKey<EurostatHalfYearPoint>(
      existingEnergy?.retailEurostat.series,
      energy.retailEurostat.series,
      (p) => p.period,
      mergeNonNullFields
    );

    const latestArera =
      [...mergedGasMonthly].reverse().find((m) => m.areraEurPerSmc !== null) ??
      energy.gas.latestArera;
    const latestTtf =
      [...mergedGasMonthly].reverse().find((m) => m.ttfEurPerMwh !== null) ??
      energy.gas.latestTtf;

    const mergedEnergy: EnergyMarketResponse = {
      ...energy,
      electricity: {
        ...energy.electricity,
        latestDay: energy.electricity.latestDay ?? mergedElecRecentDays.at(-1) ?? null,
        latestWeek: mergedElecWeekly.at(-1) ?? energy.electricity.latestWeek,
        recentDays: mergedElecRecentDays,
        weeklySeries: mergedElecWeekly,
      },
      gas: {
        ...energy.gas,
        latestArera,
        latestTtf,
        monthlySeries: mergedGasMonthly,
      },
      retailEurostat: {
        ...energy.retailEurostat,
        latest: mergedEurostat.at(-1) ?? energy.retailEurostat.latest,
        series: mergedEurostat,
      },
    };

    await fs.writeFile(energyPath, JSON.stringify(mergedEnergy), 'utf-8');
    activeEnergy = mergedEnergy;
    console.log(
      `✓ energy-market.json (${mergedElecWeekly.length} sett. luce, ${mergedGasMonthly.length} mesi gas, ${mergedEurostat.length} sem. Eurostat)`
    );
  } catch (err) {
    if (existingEnergy) {
      console.warn(
        `⚠ Fonti Luce/Gas non raggiungibili (${(err as Error).message}): mantenuto energy-market.json esistente.`
      );
    } else {
      throw err;
    }
  }

  // Always recalibrate market offers catalog from the freshest available merged energy snapshot
  let offersCount = 0;
  if (activeEnergy) {
    const offersCatalog = await getMarketOffersCatalog(activeEnergy);
    await fs.writeFile(
      path.join(OUT_DIR, 'market-offers.json'),
      JSON.stringify(offersCatalog),
      'utf-8'
    );
    offersCount = offersCatalog.offers.length;
    console.log(`✓ market-offers.json (${offersCount} offerte luce & gas)`);
  }

  // 5. Write Mini-DB Metadata Summary
  const metadata = {
    schemaVersion: 1,
    storageMode: 'incremental-git-json',
    updatedAt: nowIso,
    datasets: {
      fuelWeekly: {
        records: fuelWeeklyCount,
        from: fuelWeeklyRange[0],
        to: fuelWeeklyRange[1],
      },
      fuelDailyMimit: {
        extractedDate: activeMimit?.extractedDate ?? null,
        totalStations: mimitStations,
        archivedDays: mimitHistoryDays,
      },
      oilMax: {
        records: oilMaxCount,
      },
      energy: {
        electricityWeeks: activeEnergy?.electricity.weeklySeries.length ?? 0,
        electricityRecentDays: activeEnergy?.electricity.recentDays.length ?? 0,
        gasMonths: activeEnergy?.gas.monthlySeries.length ?? 0,
        eurostatSemesters: activeEnergy?.retailEurostat.series.length ?? 0,
      },
      marketOffers: {
        records: offersCount,
      },
    },
  };
  await fs.writeFile(
    path.join(OUT_DIR, 'db-metadata.json'),
    JSON.stringify(metadata, null, 2),
    'utf-8'
  );
  console.log(`✓ db-metadata.json aggiornato — Mini-DB incrementale pronto in ${OUT_DIR}`);
}

main().catch((err) => {
  console.error('Errore critico durante la generazione dei dati statici:', err);
  process.exit(1);
});
