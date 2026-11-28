# Osservatorio Carburanti, Greggio, Luce & Gas

Applicazione web full-stack (React + TypeScript + Express) per il monitoraggio dei prezzi medi ufficiali in Italia di **Benzina e Gasolio**, del **Petrolio Greggio (Brent e WTI)** e delle variazioni di **Energia Elettrica e Gas Naturale** da fonti **100% Open Data pubbliche** e senza chiavi API a pagamento.

## Funzionalità principali

- **Carburanti — Medie nazionali e variazioni settimanali (dal 2005):** grafico interattivo delle variazioni settimanali (`¢/L`), andamento dei prezzi (`€/L`), confronto con il petrolio Brent, scomposizione fiscale (netto industriale vs accise e IVA) ed esportazione in CSV.
- **Carburanti — Rilevazione giornaliera e medie regionali:** elaborazione dei dati ufficiali MIMIT su oltre 21.000 impianti attivi in Italia, con confronto **Self-Service / Servito**, ricerca per regione, ordinamento e scostamento rispetto alla media nazionale.
- **Petrolio greggio (Brent & WTI) e cambio EUR/USD:** serie storiche giornaliere ufficiali dal 1987 ad oggi ed equivalente in `€/barile` e `€/litro` al cambio ufficiale della Banca Centrale Europea.
- **Luce & Gas — Variazioni e storico tariffe:** pagina dedicata con le variazioni settimanali e l'andamento del prezzo elettrico all'ingrosso Italia Nord (`€/MWh` e `€/kWh` dal 2018 + prezzi giorno-prima), indice mensile **ARERA CMEM,m** (`€/Smc`, `€/MWh`), benchmark europeo **TTF** dal 1990 e prezzi finali in bolletta per famiglie italiane (netto vs imposte/oneri da **Eurostat**), con export CSV dedicato.
- **Simulatore Spesa Auto & Carburante (100 km, Mese, Anno e Manutenzione):** calcolo immediato della spesa **ogni 100 km**, **mensile** e **annua** in base alla percorrenza inserita dall'utente e ai prezzi ufficiali MIMIT nazionali o regionali (Benzina, Gasolio, GPL), con confronto **Solo Carburante** vs **Carburante + Manutenzione & Usura** (stime precompilate per categoria auto oppure inserimento libero di costo `€` e frequenza `ogni X km` per **tagliandi ordinari, cambio gomme, pastiglie/dischi freni e manutenzione straordinaria**).
- **Simulatore Bolletta Annua Luce & Gas:** pagina interattiva per confrontare una o più offerte (a prezzo fisso oppure indicizzate automaticamente agli indici ufficiali PUN/IT-North e ARERA CMEM,m) inserendo il nome del fornitore, i consumi annui in `kWh` e `Smc`, il prezzo della componente energia, le quote fisse, il trasporto e gli oneri di sistema, con calcolo automatico di **accise a scaglioni, perdite di rete (10%) e IVA (10%/22%)**.
- **Aggiornamento automatico e caching:** la pagina si aggiorna automaticamente ogni 30 minuti e il backend mantiene una cache in memoria per garantire risposte rapide e rispettare i limiti dei portali pubblici.

---

## Fonti dati ufficiali e licenze

Tutti i dati mostrati dall'applicazione provengono da portali pubblici ufficiali e sono liberamente pubblicabili rispettando l'attribuzione della fonte:

| Dato | Ente / Fonte | Endpoint utilizzato | Frequenza aggiornamento | Licenza |
| :--- | :--- | :--- | :--- | :--- |
| **Prezzi medi settimanali carburanti (dal 2005)** | **MASE / SISEN** (Ministero dell'Ambiente e della Sicurezza Energetica) | `sisen.mase.gov.it/dgsaie/api/v1/weekly-prices/report` | Settimanale (martedì) | [IODL 2.0](https://www.dati.gov.it/content/italian-open-data-license-v20) |
| **Prezzi giornalieri impianti & anagrafica** | **MIMIT** (Ministero delle Imprese e del Made in Italy — Osservaprezzi Carburanti) | `www.mimit.gov.it/images/exportCSV/prezzo_alle_8.csv` & `anagrafica_impianti_attivi.csv` | Giornaliera (ore 08:00) | [IODL 2.0](https://www.dati.gov.it/content/italian-open-data-license-v20) |
| **Energia Elettrica Italia Nord (dal 2018)** | **Energy-Charts / ENTSO-E** (Fraunhofer ISE / SMARD) | `api.energy-charts.info/price?bzn=IT-North` | Giornaliera (Day-Ahead) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| **Gas Naturale Italia (CMEM,m)** | **ARERA** (Autorità di Regolazione per Energia Reti e Ambiente) | `www.arera.it/area-operatori/prezzi-e-tariffe/valore-cmemm-vulnerabili` | Mensile | Dati pubblici istituzionali |
| **Bollette domestiche Italia (Luce & Gas)** | **Eurostat** (`nrg_pc_204`, `nrg_pc_202`) | `ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/` | Semestrale | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| **Petrolio Brent/WTI (dal 1986/87) & Gas TTF (dal 1990)** | **U.S. EIA / IMF** via **FRED** (Federal Reserve Bank of St. Louis) | `fred.stlouisfed.org/graph/fredgraph.csv?id=DCOILBRENTEU`, `DCOILWTICO`, `PNGASEUUSDM` | Giornaliera / Mensile | **Public Domain** (U.S. Gov.) |
| **Tasso di cambio EUR/USD** | **Banca Centrale Europea (BCE / ECB Data Portal)** | `data-api.ecb.europa.eu/service/data/EXR/D.USD.EUR.SP00.A` | Giornaliera (giorni lavorativi CET) | Open Data BCE |

---

## Requisiti e avvio in locale

- **Node.js** `>= 22.6` (consigliato Node 22 LTS)
- **npm** `>= 10`

```bash
# 1. Clona il repository
git clone https://github.com/<tuo-utente>/osservatorio-carburanti.git
cd osservatorio-carburanti

# 2. Installa le dipendenze
npm install

# 3. Avvia in modalità sviluppo (Express + Vite sulla porta 3000)
npm run dev
```

Apri il browser su `http://localhost:3000`.

### Build e avvio in produzione

```bash
npm run build
NODE_ENV=production npm start
```

---

## Pubblicazione gratuita su GitHub Pages

Il repository è già pronto per **GitHub Pages** in modalità 100% statica (con dati ufficiali pre-generati in `public/data/` e cartella `docs/` già pronta, più export CSV lato browser):

### Opzione A — Pubblicazione automatica con aggiornamento giornaliero (Consigliata)
1. Carica il progetto su un repository pubblico su **GitHub**.
2. Vai su **Settings → Pages → Build and deployment → Source** e seleziona **GitHub Actions**.
3. Il workflow `.github/workflows/deploy-pages.yml` scarica automaticamente ogni giorno alle `09:00 UTC` gli Open Data aggiornati (MASE, MIMIT, U.S. EIA/FRED, BCE, Energy-Charts, ARERA, Eurostat), compila l'app e pubblica il sito su `https://<tuo-utente>.github.io/<nome-repo>/`.

### Opzione B — Avvio immediato dalla cartella `/docs` (senza configurare Actions)
1. Carica il progetto su **GitHub**.
2. Vai su **Settings → Pages → Build and deployment → Source** → **Deploy from a branch**, seleziona il branch `main` e la cartella **`/docs`**, poi salva.
3. Il sito sarà subito online con l'ultima build già inclusa nella cartella `docs/`. Per rigenerare in locale dati e build statica esegui `npm run build:pages`.

*(In alternativa, per eseguire anche il server Node.js live `/api/*` su richiesta, puoi usare piani gratuiti come Render, Koyeb o Fly.io con `npm install && npm run build` e `NODE_ENV=production npm start`.)*

---

## Endpoint API interni (modalità server)

Quando avviato con `server.ts`, il server Express espone le seguenti rotte JSON/CSV con caching in memoria (su GitHub Pages il frontend usa automaticamente gli snapshot JSON generati in `public/data/`):

- `GET /api/fuel/weekly?weeks=all` — Serie storica settimanale MASE dal 2005 (prezzi finali, netto industriale, imposte e variazioni).
- `GET /api/fuel/daily-mimit` — Medie giornaliere nazionali (Self/Servito) e regionali elaborate dai CSV MIMIT.
- `GET /api/oil/realtime?range=3mo` — Serie ufficiali Brent/WTI (U.S. EIA via FRED) e cambio EUR/USD BCE (`1mo`, `3mo`, `1y`, `5y`, `10y`, `max`).
- `GET /api/export/csv` — Esportazione CSV delle rilevazioni settimanali carburanti MASE.
- `GET /api/energy/market` — Dati aggregati luce (Energy-Charts / ENTSO-E dal 2018), gas (ARERA CMEM,m + FRED TTF dal 1990) e bollette domestiche Eurostat.
- `GET /api/energy/export/csv` — Esportazione CSV delle serie settimanali luce e mensili gas.

---

## Struttura del progetto

```text
├── .github/workflows/
│   └── deploy-pages.yml            # Workflow GitHub Actions (aggiornamento dati giornaliero + deploy Pages)
├── docs/                           # Build statica pronta per GitHub Pages ("Deploy from a branch -> /docs")
├── public/data/                    # Snapshot JSON degli Open Data ufficiali per uso statico
├── scripts/
│   └── generate-static-data.ts     # Generatore snapshot Open Data in public/data/
├── server.ts                       # Server Express (API REST + Vite dev middleware / static prod)
├── server/
│   ├── fuelService.ts              # Client e cache per MASE, MIMIT, U.S. EIA (FRED) e BCE
│   └── energyService.ts            # Client e cache per Energy-Charts, ARERA, Eurostat e FRED Gas
├── src/
│   ├── App.tsx                     # Layout principale, fallback statico GitHub Pages ed export CSV
│   ├── types/market.ts             # Tipi TypeScript condivisi
│   ├── utils/formatters.ts         # Formattazione numerica e date in italiano
│   └── components/
│       ├── Header.tsx              # Barra superiore (navigazione pagine ed export CSV)
│       ├── KpiStrip.tsx            # Schede KPI Carburanti & Greggio
│       ├── WeeklyFuelChart.tsx     # Grafici variazioni/andamento carburanti e struttura fiscale
│       ├── CrudeOilSection.tsx     # Grafici Brent/WTI e trasmissione greggio -> pompa
│       ├── RegionalAndHistorySection.tsx # Tabella medie regionali MIMIT e storico MASE
│       ├── EnergyPage.tsx          # Pagina dedicata Luce & Gas (KPI e layout)
│       ├── EnergyCharts.tsx        # Grafici variazioni luce, gas ARERA/TTF e struttura bolletta
│       └── EnergyHistoryTable.tsx  # Tabelle storiche luce, gas e bollette Eurostat
├── LICENSE                         # Licenza MIT per il codice sorgente
└── README.md
```

---

## Licenza e Note Legali

- **Codice sorgente:** rilasciato sotto licenza **MIT** (vedi file `LICENSE`).
- **Dati:** restano di proprietà e sotto le rispettive licenze aperte dei relativi enti emittenti (MASE, MIMIT, Energy-Charts / ENTSO-E, ARERA, Eurostat, U.S. EIA / FRED, BCE).
- **Disclaimer:** i dati e i grafici presenti in questa applicazione sono forniti esclusivamente a scopo informativo e statistico e non costituiscono consulenza finanziaria, fiscale o commerciale.
