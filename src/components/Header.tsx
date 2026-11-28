import { Download } from 'lucide-react';

export type ActivePage = 'fuel' | 'energy' | 'simulator';

interface HeaderProps {
  activePage: ActivePage;
  onSelectPage: (page: ActivePage) => void;
  onExportCsv: () => void;
}

export function Header({ activePage, onSelectPage, onExportCsv }: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        <a
          href="#panoramica"
          onClick={(e) => {
            e.preventDefault();
            onSelectPage('fuel');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-slate-900"
        >
          Osservatorio Carburanti
        </a>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          <button
            type="button"
            onClick={() => {
              onSelectPage('fuel');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className={`transition-colors duration-150 whitespace-nowrap shrink-0 py-1 border-b-2 cursor-pointer ${
              activePage === 'fuel'
                ? 'text-slate-900 border-slate-900 font-semibold'
                : 'border-transparent hover:text-slate-900 hover:border-slate-300'
            }`}
          >
            Carburanti
          </button>
          <button
            type="button"
            onClick={() => {
              onSelectPage('energy');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className={`transition-colors duration-150 whitespace-nowrap shrink-0 py-1 border-b-2 cursor-pointer ${
              activePage === 'energy'
                ? 'text-slate-900 border-slate-900 font-semibold'
                : 'border-transparent hover:text-slate-900 hover:border-slate-300'
            }`}
          >
            Luce &amp; Gas
          </button>
          <button
            type="button"
            onClick={() => {
              onSelectPage('simulator');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className={`transition-colors duration-150 whitespace-nowrap shrink-0 py-1 border-b-2 cursor-pointer ${
              activePage === 'simulator'
                ? 'text-slate-900 border-slate-900 font-semibold'
                : 'border-transparent hover:text-slate-900 hover:border-slate-300'
            }`}
          >
            Simulatore Bolletta
          </button>

          {activePage === 'fuel' ? (
            <>
              <a
                href="#variazioni-settimanali"
                className="hover:text-slate-900 transition-colors duration-150 whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent hover:border-slate-300"
              >
                Variazioni
              </a>
              <a
                href="#petrolio-greggio"
                className="hover:text-slate-900 transition-colors duration-150 whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent hover:border-slate-300"
              >
                Greggio
              </a>
            </>
          ) : activePage === 'energy' ? (
            <>
              <a
                href="#energia-variazioni"
                className="hover:text-slate-900 transition-colors duration-150 whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent hover:border-slate-300"
              >
                Variazioni
              </a>
              <a
                href="#energia-storico"
                className="hover:text-slate-900 transition-colors duration-150 whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent hover:border-slate-300"
              >
                Storico
              </a>
            </>
          ) : (
            <>
              <a
                href="#simulatore-offerte"
                className="hover:text-slate-900 transition-colors duration-150 whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent hover:border-slate-300"
              >
                Offerte
              </a>
              <a
                href="#simulatore-confronto"
                className="hover:text-slate-900 transition-colors duration-150 whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent hover:border-slate-300"
              >
                Confronto
              </a>
            </>
          )}
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onExportCsv}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 active:scale-[0.99] transition-all duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Esporta CSV
          </button>
        </div>
      </div>
    </header>
  );
}
