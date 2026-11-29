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

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const OUT_DIR = path.resolve(__dirname, '../public/data');

const OIL_RANGES = ['1mo', '3mo', '1y', '5y', '10y', 'max'] as const;

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });

  // 1. MASE Weekly Fuel Series
  try {
    console.log('Scaricamento dati ufficiali MASE (carburanti settimanali)...');
    const mase = await getMaseWeeklySeries(true);
    const weeklyPayload = {
      source: 'MASE / SISEN — Statistiche Energetiche e Minerarie',
      fetchedAt: mase.fetchedAt,
      totalAvailableWeeks: mase.series.length,
      latest: mase.series[mase.series.length - 1] ?? null,
      series: mase.series,
    };
    await fs.writeFile(
      path.join(OUT_DIR, 'fuel-weekly.json'),
      JSON.stringify(weeklyPayload),
      'utf-8'
    );
    console.log(`✓ fuel-weekly.json (${mase.series.length} settimane)`);
  } catch (err) {
    const target = path.join(OUT_DIR, 'fuel-weekly.json');
    if (await fileExists(target)) {
      console.warn(`⚠ MASE non raggiungibile (${(err as Error).message}): mantenuto fuel-weekly.json esistente.`);
    } else {
      throw err;
    }
  }

  // 2. MIMIT Daily & Regional Summary
  try {
    console.log('Scaricamento dati ufficiali MIMIT (medie giornaliere e regionali)...');
    const mimit = await getMimitDailySummary(true);
    const mimitPayload = {
      source: 'MIMIT — Osservaprezzi Carburanti',
      ...mimit,
    };
    await fs.writeFile(
      path.join(OUT_DIR, 'fuel-daily-mimit.json'),
      JSON.stringify(mimitPayload),
      'utf-8'
    );
    console.log(`✓ fuel-daily-mimit.json (${mimit.totalStations} impianti)`);
  } catch (err) {
    const target = path.join(OUT_DIR, 'fuel-daily-mimit.json');
    if (await fileExists(target)) {
      console.warn(`⚠ MIMIT non raggiungibile dal runner (${(err as Error).message}): mantenuto fuel-daily-mimit.json esistente.`);
    } else {
      throw err;
    }
  }

  // 3. EIA / FRED Crude Oil & ECB EUR/USD
  try {
    console.log('Scaricamento dati ufficiali Petrolio EIA / FRED & Cambio BCE...');
    for (const range of OIL_RANGES) {
      const market = await getRealTimeOilMarket(range, false);
      const oilPayload = {
        source: 'U.S. EIA (via FRED) & Banca Centrale Europea (BCE)',
        ...market,
      };
      await fs.writeFile(
        path.join(OUT_DIR, `oil-${range}.json`),
        JSON.stringify(oilPayload),
        'utf-8'
      );
      console.log(`✓ oil-${range}.json (${market.brent.history.length} punti)`);
    }
  } catch (err) {
    const target = path.join(OUT_DIR, 'oil-3mo.json');
    if (await fileExists(target)) {
      console.warn(`⚠ FRED/BCE non raggiungibile (${(err as Error).message}): mantenuti file oil-*.json esistenti.`);
    } else {
      throw err;
    }
  }

  // 4. Electricity & Natural Gas (Energy-Charts, ARERA, Eurostat, FRED) + Market Offers Catalog
  try {
    console.log('Scaricamento dati ufficiali Luce & Gas (Energy-Charts, ARERA, Eurostat, FRED)...');
    const energy = await getEnergyMarketSummary(true);
    await fs.writeFile(
      path.join(OUT_DIR, 'energy-market.json'),
      JSON.stringify(energy),
      'utf-8'
    );
    console.log(
      `✓ energy-market.json (${energy.electricity.weeklySeries.length} sett. luce, ${energy.gas.monthlySeries.length} mesi gas)`
    );

    const offersCatalog = await getMarketOffersCatalog(energy);
    await fs.writeFile(
      path.join(OUT_DIR, 'market-offers.json'),
      JSON.stringify(offersCatalog),
      'utf-8'
    );
    console.log(`✓ market-offers.json (${offersCatalog.offers.length} offerte luce & gas)`);
  } catch (err) {
    const target = path.join(OUT_DIR, 'energy-market.json');
    if (await fileExists(target)) {
      console.warn(`⚠ Fonti Luce/Gas non raggiungibili (${(err as Error).message}): mantenuto energy-market.json esistente.`);
    } else {
      throw err;
    }
  }

  console.log(`Dati statici pronti in ${OUT_DIR}`);
}

main().catch((err) => {
  console.error('Errore critico durante la generazione dei dati statici:', err);
  process.exit(1);
});
