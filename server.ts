import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  getMaseWeeklySeries,
  getMimitDailySummary,
  getRealTimeOilMarket,
} from './server/fuelService.ts';
import {
  getEnergyMarketSummary,
  getMarketOffersCatalog,
} from './server/energyService.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_RANGES = new Set(['1mo', '3mo', '1y', '5y', '10y', 'max']);

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  app.disable('x-powered-by');

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  app.get('/api/fuel/weekly', async (req, res) => {
    try {
      const rawWeeks =
        req.query.weeks === 'all'
          ? 2500
          : typeof req.query.weeks === 'string'
            ? Number.parseInt(req.query.weeks, 10)
            : 2500;
      const weeks = Number.isFinite(rawWeeks) ? Math.min(Math.max(rawWeeks, 4), 2500) : 2500;
      const forceRefresh = req.query.refresh === '1';

      const data = await getMaseWeeklySeries(forceRefresh);
      const sliced = data.series.slice(-weeks);
      const latest = data.series[data.series.length - 1] ?? null;

      res.json({
        source: 'MASE / SISEN — Statistiche Energetiche e Minerarie',
        fetchedAt: data.fetchedAt,
        totalAvailableWeeks: data.series.length,
        latest,
        series: sliced,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Errore nel recupero dati MASE';
      res.status(502).json({ error: message });
    }
  });

  app.get('/api/fuel/daily-mimit', async (req, res) => {
    try {
      const forceRefresh = req.query.refresh === '1';
      const summary = await getMimitDailySummary(forceRefresh);
      res.json({
        source: 'MIMIT — Osservaprezzi Carburanti',
        ...summary,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Errore nel recupero dati MIMIT';
      res.status(502).json({ error: message });
    }
  });

  app.get('/api/oil/realtime', async (req, res) => {
    try {
      const rawRange = typeof req.query.range === 'string' ? req.query.range : '3mo';
      const range = ALLOWED_RANGES.has(rawRange) ? rawRange : '3mo';
      const forceRefresh = req.query.refresh === '1';

      const market = await getRealTimeOilMarket(range, forceRefresh);
      res.json({
        source: 'U.S. EIA (via FRED) & Banca Centrale Europea (BCE)',
        ...market,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Errore nel recupero quotazioni greggio';
      res.status(502).json({ error: message });
    }
  });

  app.get('/api/export/csv', async (_req, res) => {
    try {
      const data = await getMaseWeeklySeries(false);
      const header = [
        'Data_Rilevazione',
        'Benzina_EUR_L',
        'Var_Settimanale_Benzina_EUR_L',
        'Var_Settimanale_Benzina_Pct',
        'Benzina_Netto_Tasse_EUR_L',
        'Gasolio_EUR_L',
        'Var_Settimanale_Gasolio_EUR_L',
        'Var_Settimanale_Gasolio_Pct',
        'Gasolio_Netto_Tasse_EUR_L',
        'GPL_EUR_L',
      ].join(';');

      const lines = data.series
        .slice()
        .reverse()
        .map((row) =>
          [
            row.date,
            row.petrol.toFixed(4),
            row.petrolVar != null ? row.petrolVar.toFixed(4) : '',
            row.petrolVarPct != null ? row.petrolVarPct.toFixed(2) : '',
            row.petrolNet != null ? row.petrolNet.toFixed(4) : '',
            row.diesel.toFixed(4),
            row.dieselVar != null ? row.dieselVar.toFixed(4) : '',
            row.dieselVarPct != null ? row.dieselVarPct.toFixed(2) : '',
            row.dieselNet != null ? row.dieselNet.toFixed(4) : '',
            row.gpl != null ? row.gpl.toFixed(4) : '',
          ].join(';')
        );

      const csv = [header, ...lines].join('\n');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="prezzi_settimanali_carburanti_mase.csv"');
      res.send(csv);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Errore generazione export CSV';
      res.status(502).json({ error: message });
    }
  });

  app.get('/api/energy/market', async (req, res) => {
    try {
      const forceRefresh = req.query.refresh === '1';
      const summary = await getEnergyMarketSummary(forceRefresh);
      res.json(summary);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Errore nel recupero dati luce e gas';
      res.status(502).json({ error: message });
    }
  });

  app.get('/api/energy/offers', async (_req, res) => {
    try {
      const catalog = await getMarketOffersCatalog();
      res.json(catalog);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Errore nel recupero catalogo offerte';
      res.status(502).json({ error: message });
    }
  });

  app.get('/api/energy/export/csv', async (_req, res) => {
    try {
      const data = await getEnergyMarketSummary(false);
      const header = [
        'Settimana_Luce',
        'Luce_EUR_MWh',
        'Luce_EUR_kWh',
        'Var_Luce_EUR_MWh',
        'Var_Luce_Pct',
      ].join(';');

      const elecLines = data.electricity.weeklySeries
        .slice()
        .reverse()
        .map((row) =>
          [
            row.weekStart,
            row.eurPerMwh.toFixed(2),
            row.eurPerKwh.toFixed(4),
            row.varEurMwh != null ? row.varEurMwh.toFixed(2) : '',
            row.varPct != null ? row.varPct.toFixed(2) : '',
          ].join(';')
        );

      const gasHeader = [
        '',
        'Mese_Gas',
        'ARERA_CMEMm_EUR_Smc',
        'ARERA_CMEMm_EUR_MWh',
        'Var_ARERA_EUR_Smc',
        'TTF_EUR_MWh',
        'TTF_USD_MMBtu',
      ].join(';');

      const gasLines = data.gas.monthlySeries
        .slice()
        .reverse()
        .map((row) =>
          [
            row.month,
            row.areraEurPerSmc != null ? row.areraEurPerSmc.toFixed(4) : '',
            row.areraEurPerMwh != null ? row.areraEurPerMwh.toFixed(2) : '',
            row.areraVarSmc != null ? row.areraVarSmc.toFixed(4) : '',
            row.ttfEurPerMwh != null ? row.ttfEurPerMwh.toFixed(2) : '',
            row.ttfUsdPerMmbtu != null ? row.ttfUsdPerMmbtu.toFixed(2) : '',
          ].join(';')
        );

      const csv = [header, ...elecLines, gasHeader, ...gasLines].join('\n');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="prezzi_luce_e_gas_italia.csv"');
      res.send(csv);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Errore generazione export CSV energia';
      res.status(502).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Osservatorio Carburanti server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
