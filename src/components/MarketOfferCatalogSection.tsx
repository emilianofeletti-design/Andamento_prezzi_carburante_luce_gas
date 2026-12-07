import { useMemo, useRef } from 'react';
import {
  Award,
  ExternalLink,
  Lock,
  ShieldCheck,
  Sparkles,
  Star,
  Upload,
} from 'lucide-react';
import type {
  MarketOfferCatalogItem,
  MarketOfferCategory,
} from '../types/market.ts';
import {
  formatEur,
  formatEurPerKwh,
  formatEurPerSmc,
  formatItDate,
} from '../utils/formatters.ts';
import type {
  CalculatedOfferResult,
  SimulatedOfferInput,
} from './EnergySimulatorPage.tsx';

interface MarketOfferCatalogSectionProps {
  liveCalibratedCatalog: MarketOfferCatalogItem[];
  catalogCategoryFilter: 'all' | MarketOfferCategory;
  setCatalogCategoryFilter: (cat: 'all' | MarketOfferCategory) => void;
  catalogFetchedAt: string;
  annualKwh: number;
  annualSmc: number;
  officialElecKwh: number;
  officialGasSmc: number;
  defaultElecTransportYear: number;
  defaultGasTransportYear: number;
  isVulnerable: boolean;
  setIsVulnerable: React.Dispatch<React.SetStateAction<boolean>>;
  setShowVulnerableInfo: React.Dispatch<React.SetStateAction<boolean>>;
  offers: SimulatedOfferInput[];
  setOffers: React.Dispatch<React.SetStateAction<SimulatedOfferInput[]>>;
  bestUserResult: CalculatedOfferResult | null;
  currentContractResult: CalculatedOfferResult | null;
  computeSingleOfferResult: (
    offer: SimulatedOfferInput,
    baseElecKwh: number,
    baseGasSmc: number
  ) => CalculatedOfferResult;
  onImportCatalogFile: (text: string, fileName: string) => void;
  showTempMessage: (msg: string) => void;
}

export function MarketOfferCatalogSection({
  liveCalibratedCatalog,
  catalogCategoryFilter,
  setCatalogCategoryFilter,
  catalogFetchedAt,
  annualKwh,
  annualSmc,
  officialElecKwh,
  officialGasSmc,
  defaultElecTransportYear,
  defaultGasTransportYear,
  isVulnerable,
  setIsVulnerable,
  setShowVulnerableInfo,
  offers,
  setOffers,
  bestUserResult,
  currentContractResult,
  computeSingleOfferResult,
  onImportCatalogFile,
  showTempMessage,
}: MarketOfferCatalogSectionProps) {
  const areraCatalogInputRef = useRef<HTMLInputElement | null>(null);

  const rankedRows = useMemo(() => {
    return liveCalibratedCatalog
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
        if (a.isRestrictedForUser !== b.isRestrictedForUser) {
          return a.isRestrictedForUser ? 1 : -1;
        }
        return a.billNow.combinedTotalYear - b.billNow.combinedTotalYear;
      });
  }, [
    liveCalibratedCatalog,
    catalogCategoryFilter,
    isVulnerable,
    defaultElecTransportYear,
    defaultGasTransportYear,
    computeSingleOfferResult,
    officialElecKwh,
    officialGasSmc,
  ]);

  const topEligibleCatalogRow = useMemo(
    () => rankedRows.find((r) => !r.isRestrictedForUser) ?? null,
    [rankedRows]
  );

  // Check if the user's own best simulated offer (either "La Mia Offerta Attuale" or a custom offer entered in Step 2)
  // is ALREADY cheaper than the cheapest eligible offer in the catalog
  const userBeatsCatalog = Boolean(
    bestUserResult &&
      topEligibleCatalogRow &&
      bestUserResult.combinedTotalYear <
        topEligibleCatalogRow.billNow.combinedTotalYear - 0.5
  );

  const catalogBeatsUser = Boolean(
    bestUserResult &&
      topEligibleCatalogRow &&
      topEligibleCatalogRow.billNow.combinedTotalYear <
        bestUserResult.combinedTotalYear - 0.5
  );

  // Check if bestUserResult is already identical to the top catalog row (e.g. user clicked "+ Confronta" on it)
  const userBestIsSameAsTopCatalog = Boolean(
    bestUserResult &&
      topEligibleCatalogRow &&
      bestUserResult.offer.providerName.toLowerCase() ===
        topEligibleCatalogRow.item.providerName.toLowerCase() &&
      bestUserResult.offer.offerName.toLowerCase() ===
        topEligibleCatalogRow.item.offerName.toLowerCase()
  );

  const handleLoadTopFixedAndIndexed = () => {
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
            (!e.cat.requiresVulnerability && e.cat.category !== 'tutela-arera'))
      )
      .sort((a, b) => a.bill.combinedTotalYear - b.bill.combinedTotalYear)[0];

    const bestIndexed = evaluated
      .filter(
        (e) =>
          e.simOffer.pricingType === 'indexed' &&
          (isVulnerable ||
            (!e.cat.requiresVulnerability && e.cat.category !== 'tutela-arera'))
      )
      .sort((a, b) => a.bill.combinedTotalYear - b.bill.combinedTotalYear)[0];

    setOffers((prev) => {
      const currentContract = prev.find((o) => o.isCurrentContract) ?? {
        ...prev[0],
        isCurrentContract: true,
      };

      // Preserve user's custom manually-entered offers (only replace untouched default placeholder or older auto-added catalog cards)
      const preservedCustomOffers = prev.filter(
        (o) =>
          o.id !== currentContract.id &&
          !o.id.startsWith('cat-') &&
          !(
            o.id === 'offer-fixed-market' &&
            o.providerName === 'Nuova Offerta Confronto'
          )
      );

      const next: SimulatedOfferInput[] = [
        currentContract,
        ...preservedCustomOffers,
      ];

      const isAlreadyPresent = (candidate: SimulatedOfferInput) =>
        next.some(
          (existing) =>
            existing.providerName.toLowerCase() ===
              candidate.providerName.toLowerCase() &&
            existing.offerName.toLowerCase() ===
              candidate.offerName.toLowerCase()
        );

      if (bestFixed && !isAlreadyPresent(bestFixed.simOffer)) {
        next.push({
          ...bestFixed.simOffer,
          id: `${bestFixed.simOffer.id}-${Date.now()}-fix`,
        });
      }
      if (bestIndexed && !isAlreadyPresent(bestIndexed.simOffer)) {
        next.push({
          ...bestIndexed.simOffer,
          id: `${bestIndexed.simOffer.id}-${Date.now()}-idx`,
        });
      }
      return next;
    });

    showTempMessage(
      isVulnerable
        ? 'Aggiunte la Migliore Offerta Fissa e la Migliore Indicizzata del catalogo (inclusa Tutela Vulnerabili ARERA) mantenendo le tue offerte inserite!'
        : 'Aggiunte la Migliore Offerta Fissa e la Migliore Indicizzata del catalogo Mercato Libero mantenendo le tue offerte inserite!'
    );
  };

  return (
    <section
      id="simulatore-catalogo-offerte"
      aria-label="Catalogo offerte Luce e Gas ARERA e Mercato Libero"
      className="bg-white border border-slate-200 border-t-4 border-t-emerald-600 rounded-xl p-6 shadow-2xs space-y-5"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-bold text-slate-900">
              3. Catalogo Offerte Luce &amp; Gas (ARERA, PLACET &amp; Mercato Libero)
            </h2>
            <span className="px-2.5 py-0.5 text-[11px] font-semibold bg-emerald-100 text-emerald-900 rounded-md">
              {liveCalibratedCatalog.length} Offerte Ricalcolate Live
            </span>
          </div>
          <p className="text-xs text-slate-600 mt-1">
            Confronta la tua offerta attuale con le principali offerte{' '}
            <strong>Mercato Libero (Fisse e Indicizzate)</strong>,{' '}
            <strong>PLACET ARERA</strong> e{' '}
            <strong>Tutela Vulnerabili</strong> ricalcolate sui tuoi consumi (
            <strong>{annualKwh} kWh</strong> e <strong>{annualSmc} Smc</strong>)
            e sugli indici ufficiali attuali.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleLoadTopFixedAndIndexed}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 rounded-lg shadow-2xs transition-all cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            Aggiungi Top Fissa + Top Indicizzata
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
                onImportCatalogFile(String(reader.result ?? ''), file.name);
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

      {/* Dynamic Verdict Banner: User's Inserted Offer vs Best Catalog Offer */}
      {bestUserResult && topEligibleCatalogRow && (
        <div
          className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 rounded-xl border text-xs ${
            userBeatsCatalog
              ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
              : catalogBeatsUser
                ? 'bg-sky-50 border-sky-200 text-sky-950'
                : 'bg-slate-50 border-slate-200 text-slate-700'
          }`}
        >
          <div className="flex items-start sm:items-center gap-2.5">
            <Award
              className={`w-4 h-4 shrink-0 mt-0.5 sm:mt-0 ${
                userBeatsCatalog
                  ? 'text-emerald-700'
                  : catalogBeatsUser
                    ? 'text-sky-700'
                    : 'text-slate-500'
              }`}
              aria-hidden="true"
            />
            <div>
              {userBeatsCatalog ? (
                <span>
                  <strong>
                    La tua offerta è già la più economica di tutto il catalogo!
                  </strong>{' '}
                  <strong>
                    {bestUserResult.offer.providerName} (
                    {bestUserResult.offer.offerName})
                  </strong>{' '}
                  costa{' '}
                  <strong className="font-mono tabular-nums">
                    {formatEur(bestUserResult.combinedTotalYear)}/anno
                  </strong>{' '}
                  ({formatEur(bestUserResult.combinedTotalMonth)}/mese): la
                  migliore del catalogo ({topEligibleCatalogRow.item.providerName}
                  ) costa{' '}
                  <strong className="font-mono tabular-nums">
                    +
                    {formatEur(
                      topEligibleCatalogRow.billNow.combinedTotalYear -
                        bestUserResult.combinedTotalYear
                    )}
                    /anno in più
                  </strong>
                  .
                </span>
              ) : catalogBeatsUser ? (
                <span>
                  <strong>Offerta più economica nel catalogo:</strong>{' '}
                  <strong>
                    {topEligibleCatalogRow.item.providerName} (
                    {topEligibleCatalogRow.item.offerName})
                  </strong>{' '}
                  a{' '}
                  <strong className="font-mono tabular-nums">
                    {formatEur(topEligibleCatalogRow.billNow.combinedTotalYear)}
                    /anno
                  </strong>{' '}
                  — risparmi{' '}
                  <strong className="font-mono tabular-nums text-emerald-800">
                    {formatEur(
                      bestUserResult.combinedTotalYear -
                        topEligibleCatalogRow.billNow.combinedTotalYear
                    )}
                    /anno
                  </strong>{' '}
                  rispetto alla migliore offerta inserita sopra (
                  {bestUserResult.offer.providerName}).
                </span>
              ) : (
                <span>
                  La migliore offerta che hai inserito (
                  <strong>{bestUserResult.offer.providerName}</strong> ·{' '}
                  <span className="font-mono tabular-nums font-semibold">
                    {formatEur(bestUserResult.combinedTotalYear)}/anno
                  </span>
                  ) è allineata con la migliore del catalogo (
                  <strong>{topEligibleCatalogRow.item.providerName}</strong>).
                </span>
              )}
            </div>
          </div>
        </div>
      )}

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
                <em>Servizio Tutela Vulnerabili ARERA</em> è sbloccato,
                selezionabile e incluso nella classifica delle offerte
                attivabili.
              </span>
            ) : (
              <span>
                <strong>Utente Standard (Mercato Libero):</strong> il{' '}
                <em>Servizio Tutela Vulnerabili ARERA</em> è riservato a over
                75, Bonus Sociale ISEE, Legge 104, apparecchi salvavita o
                emergenza/isole minori. Resta visibile solo come riferimento, ma
                è escluso dal podio <strong>#1 Attivabile</strong>.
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
            {isVulnerable
              ? 'Torna a Utente Standard'
              : 'Ho i requisiti Vulnerabile ARERA'}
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
          {formatEurPerKwh(officialElecKwh, 4)} /{' '}
          {formatEurPerSmc(officialGasSmc, 4)} (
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
              <th className="py-2.5 px-2.5 text-right">
                Condizioni Luce &amp; Gas
              </th>
              <th className="py-2.5 px-2.5 text-right">Quote Fisse / Bonus</th>
              <th className="py-2.5 px-3 text-right">Spesa Annua Stimata</th>
              <th className="py-2.5 px-3 text-right">Vs Tua Offerta Attuale</th>
              <th className="py-2.5 px-3 text-right">Azioni Rapide (1-Click)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {/* Pinned #1 Row when User's Own Inserted Offer Beats the Entire Catalog */}
            {userBeatsCatalog && bestUserResult && (
              <tr className="bg-emerald-50/75 border-b-2 border-emerald-200">
                <td className="py-3 px-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-bold text-slate-900">
                      {bestUserResult.offer.providerName}
                    </span>
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-bold bg-emerald-600 text-white rounded">
                      <Award className="w-2.5 h-2.5" aria-hidden="true" />
                      #1 Più Economica Oggi (Tua Offerta)
                    </span>
                    {bestUserResult.offer.isCurrentContract && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold bg-indigo-100 text-indigo-900 rounded">
                        <Star className="w-2.5 h-2.5 fill-indigo-600 text-indigo-600" aria-hidden="true" />
                        La Mia Attuale
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] font-medium text-slate-700">
                    {bestUserResult.offer.offerName}
                  </div>
                  <div className="text-[10px] text-emerald-800 mt-0.5">
                    Offerta configurata nella Sezione 2 — più conveniente di
                    tutte le offerte attivabili del catalogo.
                  </div>
                </td>

                <td className="py-3 px-2.5">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-indigo-100 text-indigo-900">
                    {bestUserResult.offer.pricingType === 'fixed'
                      ? 'Tua Offerta · Fisso'
                      : 'Tua Offerta · Indicizzata'}
                  </span>
                </td>

                <td className="py-3 px-2.5 text-right font-mono tabular-nums text-[11px]">
                  <div className="text-slate-900">
                    Luce:{' '}
                    <strong>
                      {bestUserResult.offer.pricingType === 'fixed'
                        ? formatEurPerKwh(bestUserResult.offer.elecFixedPriceKwh, 4)
                        : `PUN + ${formatEurPerKwh(bestUserResult.offer.elecSpreadKwh, 3)}`}
                    </strong>
                  </div>
                  <div className="text-slate-700 mt-0.5">
                    Gas:{' '}
                    <strong>
                      {bestUserResult.offer.pricingType === 'fixed'
                        ? formatEurPerSmc(bestUserResult.offer.gasFixedPriceSmc, 4)
                        : `PSV + ${formatEurPerSmc(bestUserResult.offer.gasSpreadSmc, 3)}`}
                    </strong>
                  </div>
                </td>

                <td className="py-3 px-2.5 text-right font-mono tabular-nums text-[11px]">
                  <div className="text-slate-800">
                    {bestUserResult.offer.elecFixedFeeYear}€ +{' '}
                    {bestUserResult.offer.gasFixedFeeYear}€/a
                  </div>
                  {bestUserResult.offer.annualDiscountEur > 0 ? (
                    <div className="text-emerald-700 font-semibold">
                      Bonus -{bestUserResult.offer.annualDiscountEur}€/anno
                    </div>
                  ) : (
                    <div className="text-slate-400">Nessun bonus</div>
                  )}
                </td>

                <td className="py-3 px-3 text-right font-mono tabular-nums">
                  <div className="font-bold text-emerald-950 text-sm">
                    {formatEur(bestUserResult.combinedTotalYear)}/anno
                  </div>
                  <div className="text-[11px] text-emerald-800">
                    {formatEur(bestUserResult.combinedTotalMonth)}/mese
                  </div>
                </td>

                <td className="py-3 px-3 text-right font-mono tabular-nums">
                  {bestUserResult.offer.isCurrentContract ||
                  !currentContractResult ? (
                    <span className="text-indigo-800 font-semibold font-sans text-[11px]">
                      Riferimento attuale
                    </span>
                  ) : (
                    <span className="text-emerald-700 font-bold">
                      Risparmi{' '}
                      {formatEur(
                        Math.max(
                          0,
                          currentContractResult.combinedTotalYear -
                            bestUserResult.combinedTotalYear
                        )
                      )}
                      /a
                    </span>
                  )}
                </td>

                <td className="py-3 px-3 text-right">
                  <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-emerald-100 text-emerald-900 border border-emerald-300">
                    Già nel tuo confronto
                  </span>
                </td>
              </tr>
            )}

            {rankedRows.map(
              ({ item, simulatedInput, billNow, isRestrictedForUser }) => {
                const isTopCatalogOffer =
                  topEligibleCatalogRow?.item.id === item.id;
                // Only award "#1 Più Economica Attivabile Oggi" when this catalog offer is genuinely the overall cheapest (not beaten by user's own offer!)
                const isTrueOverallCheapest =
                  isTopCatalogOffer &&
                  (!userBeatsCatalog || userBestIsSameAsTopCatalog);

                const alreadyInSimulator = offers.some(
                  (o) =>
                    o.providerName.toLowerCase() ===
                      item.providerName.toLowerCase() &&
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

                const diffVsBestUser =
                  bestUserResult &&
                  currentContractResult &&
                  bestUserResult.offer.id !== currentContractResult.offer.id
                    ? Number(
                        (
                          billNow.combinedTotalYear -
                          bestUserResult.combinedTotalYear
                        ).toFixed(2)
                      )
                    : null;

                return (
                  <tr
                    key={item.id}
                    className={
                      isRestrictedForUser
                        ? 'bg-violet-50/35 text-slate-600'
                        : isTrueOverallCheapest
                          ? 'bg-emerald-50/35 hover:bg-emerald-50/60'
                          : 'hover:bg-slate-50/80'
                    }
                  >
                    <td className="py-3 px-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`font-bold ${
                            isRestrictedForUser
                              ? 'text-slate-700'
                              : 'text-slate-900'
                          }`}
                        >
                          {item.providerName}
                        </span>
                        {isTrueOverallCheapest && (
                          <span className="px-1.5 py-0.5 text-[10px] font-bold bg-emerald-600 text-white rounded">
                            #1 Più Economica Attivabile Oggi
                          </span>
                        )}
                        {isTopCatalogOffer && !isTrueOverallCheapest && (
                          <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-slate-200 text-slate-800 rounded">
                            #1 del Catalogo (più cara della tua)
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
                          <ExternalLink
                            className="w-3 h-3"
                            aria-hidden="true"
                          />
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
                        {item.pricingType === 'fixed' ||
                        item.category === 'tutela-arera' ? (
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
                      ) : (
                        <div>
                          {diffVsCurrent < -2 ? (
                            <span className="text-emerald-700 font-bold">
                              Risparmi {formatEur(Math.abs(diffVsCurrent))}/a
                              <span className="block text-[10px] font-normal text-emerald-600">
                                (-{formatEur(Math.abs(diffVsCurrent) / 12)}
                                /mese)
                              </span>
                            </span>
                          ) : diffVsCurrent > 2 ? (
                            <span className="text-amber-800 font-semibold">
                              +{formatEur(diffVsCurrent)}/anno
                            </span>
                          ) : (
                            <span className="text-slate-500">
                              Allineata (~0 €)
                            </span>
                          )}
                          {diffVsBestUser !== null && diffVsBestUser > 2 && (
                            <span className="block text-[10px] text-slate-500 mt-0.5">
                              +{formatEur(diffVsBestUser)}/a vs tua migliore
                            </span>
                          )}
                        </div>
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
                            {alreadyInSimulator
                              ? 'Già nel confronto'
                              : '+ Confronta'}
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setOffers((prev) => {
                                const rest = prev
                                  .filter((o) => !o.isCurrentContract)
                                  .map((o) => ({
                                    ...o,
                                    isCurrentContract: false,
                                  }));
                                return [
                                  {
                                    ...simulatedInput,
                                    id: `current-${item.id}-${Date.now()}`,
                                    isCurrentContract: true,
                                  },
                                  ...rest,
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
              }
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
