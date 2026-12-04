import { Calculator, Car, Download, Flame, Fuel } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton.tsx';

export type ActivePage = 'fuel' | 'energy' | 'car-simulator' | 'simulator';

interface HeaderProps {
  activePage: ActivePage;
  onSelectPage: (page: ActivePage) => void;
  onExportCsv: () => void;
}

export function Header({ activePage, onSelectPage, onExportCsv }: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/90 shadow-xs">
      {/* Multi-spectrum energy top accent bar */}
      <div className="h-1 w-full bg-gradient-to-r from-emerald-500 via-sky-500 to-amber-500" />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <a
          href="#simulatore"
          onClick={(e) => {
            e.preventDefault();
            onSelectPage('simulator');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="inline-flex items-center gap-2.5 text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-slate-900"
        >
          <span className="w-8 h-8 rounded-lg bg-gradient-to-br from-emerald-500 via-teal-600 to-sky-600 text-white shadow-sm shadow-emerald-500/20 inline-flex items-center justify-center shrink-0">
            <Fuel className="w-4 h-4" aria-hidden="true" />
          </span>
          <span>Osservatorio Energia</span>
        </a>

        <nav className="hidden md:flex items-center gap-2 text-sm font-medium">
          <button
            type="button"
            onClick={() => {
              onSelectPage('simulator');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
              activePage === 'simulator'
                ? 'bg-violet-50 text-violet-950 border border-violet-200/90 font-semibold shadow-2xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80 border border-transparent'
            }`}
          >
            <Calculator
              className={`w-4 h-4 ${activePage === 'simulator' ? 'text-violet-600' : 'text-violet-500/80'}`}
              aria-hidden="true"
            />
            <span>Simulatore Bolletta</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onSelectPage('energy');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
              activePage === 'energy'
                ? 'bg-amber-50 text-amber-950 border border-amber-200/90 font-semibold shadow-2xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80 border border-transparent'
            }`}
          >
            <Flame
              className={`w-4 h-4 ${activePage === 'energy' ? 'text-amber-600' : 'text-amber-500/80'}`}
              aria-hidden="true"
            />
            <span>Luce &amp; Gas</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onSelectPage('fuel');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
              activePage === 'fuel'
                ? 'bg-emerald-50 text-emerald-900 border border-emerald-200/90 font-semibold shadow-2xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80 border border-transparent'
            }`}
          >
            <Fuel
              className={`w-4 h-4 ${activePage === 'fuel' ? 'text-emerald-600' : 'text-emerald-500/80'}`}
              aria-hidden="true"
            />
            <span>Carburanti</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onSelectPage('car-simulator');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
              activePage === 'car-simulator'
                ? 'bg-blue-50 text-blue-900 border border-blue-200/90 font-semibold shadow-2xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80 border border-transparent'
            }`}
          >
            <Car
              className={`w-4 h-4 ${activePage === 'car-simulator' ? 'text-blue-600' : 'text-blue-500/80'}`}
              aria-hidden="true"
            />
            <span>Simulatore Auto</span>
          </button>
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton />
          <button
            type="button"
            onClick={onExportCsv}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-emerald-600 to-teal-600 rounded-lg hover:from-emerald-700 hover:to-teal-700 shadow-xs shadow-emerald-600/20 active:scale-[0.99] transition-all duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Esporta</span> CSV
          </button>
        </div>
      </div>
    </header>
  );
}
