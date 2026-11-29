import { useState } from 'react';
import { CheckCircle2, MonitorSmartphone, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  // Hide the install button when already running as an installed standalone PWA
  if (isInstalled) {
    return null;
  }

  const handleInstallClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuideModal(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleInstallClick}
        title="Installa Osservatorio Energia come App sul tuo dispositivo"
        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-indigo-900 bg-indigo-50 border border-indigo-200/90 rounded-lg hover:bg-indigo-100/80 active:scale-[0.99] transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Smartphone className="w-3.5 h-3.5 text-indigo-600" aria-hidden="true" />
        <span>Installa App</span>
      </button>

      {showGuideModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 p-6 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white inline-flex items-center justify-center shrink-0">
                  <MonitorSmartphone className="w-5 h-5" aria-hidden="true" />
                </span>
                <div>
                  <h3 id="pwa-guide-title" className="text-base font-bold text-slate-900">
                    Installa Osservatorio Energia (PWA)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Accesso rapido da schermata Home o Desktop, anche offline
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                aria-label="Chiudi finestra"
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {isIOS ? (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3 text-xs text-slate-700">
                <p className="font-semibold text-slate-900 flex items-center gap-1.5">
                  <Share className="w-4 h-4 text-indigo-600" aria-hidden="true" />
                  Come installare su iPhone / iPad (Safari):
                </p>
                <ol className="list-decimal list-inside space-y-2 leading-relaxed">
                  <li>
                    Tocca il pulsante <strong>Condividi</strong> (icona con quadrato e freccia verso l&apos;alto) nella barra di Safari.
                  </li>
                  <li>
                    Scorri il menu e seleziona <strong>Aggiungi alla schermata Home</strong>.
                  </li>
                  <li>
                    Tocca <strong>Aggiungi</strong> in alto a destra: l&apos;app apparirà sulla tua Home come un&apos;app nativa.
                  </li>
                </ol>
              </div>
            ) : (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3 text-xs text-slate-700">
                <p className="font-semibold text-slate-900 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                  Come installare su Android, Windows, Mac o Chrome:
                </p>
                <ol className="list-decimal list-inside space-y-2 leading-relaxed">
                  <li>
                    Assicurati di aver aperto il sito in una scheda diretta del browser (es. <strong>GitHub Pages</strong> o URL diretto, non dentro un riquadro di anteprima).
                  </li>
                  <li>
                    Su <strong>Chrome / Edge / Brave</strong>, clicca sull&apos;icona <strong>Installa</strong> nella barra degli indirizzi (a destra dell&apos;URL) oppure apri il menu <strong>⋮ &rarr; Installa app / Aggiungi a schermata Home</strong>.
                  </li>
                  <li>
                    Su <strong>iPhone / iPad (Safari)</strong>, tocca <strong>Condividi &rarr; Aggiungi alla schermata Home</strong>.
                  </li>
                </ol>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
              >
                Ho capito
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
