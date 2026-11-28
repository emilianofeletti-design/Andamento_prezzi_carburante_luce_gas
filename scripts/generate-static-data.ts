import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  getMaseWeeklySeries,
  getMimitDailySummary,
  getRealTimeOilMarket,
} from '../server/fuelService.ts';
import { getEnergyMarketSummary } from '../server/energyService.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const OUT_DIR = path.resolve(__dirname, '../public/data');

const OIL_RANGES = ['1mo', '3mo', '1y', '5y', '10y', 'max'] as const;

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });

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

  console.log(`Dati statici generati correttamente in ${OUT_DIR}`);
}

main().catch((err) => {
  console.error('Errore durante la generazione dei dati statici:', err);
  process.exit(1);
});
