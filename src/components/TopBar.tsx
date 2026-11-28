import { RefreshCw } from 'lucide-react';

interface TopBarProps {
  activeTab: 'calculator' | 'strategies';
  isRefreshing: boolean;
  onRefresh: () => void;
  onNavigate: (tab: 'calculator' | 'strategies', sectionId?: string) => void;
}

export function TopBar({ activeTab, isRefreshing, onRefresh, onNavigate }: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-8 px-6 py-3.5">
        <button
          type="button"
          onClick={() => onNavigate('calculator', 'top')}
          className="whitespace-nowrap shrink-0 text-lg font-bold tracking-tight text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 rounded-sm cursor-pointer"
        >
          BullionRisk
        </button>

        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
          <button
            type="button"
            onClick={() => onNavigate('calculator', 'calculator')}
            className={`whitespace-nowrap shrink-0 hover:text-slate-900 hover:underline underline-offset-4 transition-colors cursor-pointer ${
              activeTab === 'calculator' ? 'text-slate-900 font-semibold' : ''
            }`}
          >
            Calculator
          </button>
          <button
            type="button"
            onClick={() => onNavigate('calculator', 'key-levels')}
            className="whitespace-nowrap shrink-0 hover:text-slate-900 hover:underline underline-offset-4 transition-colors cursor-pointer"
          >
            Key Levels
          </button>
          <button
            type="button"
            onClick={() => onNavigate('calculator', 'leverage-matrix')}
            className="whitespace-nowrap shrink-0 hover:text-slate-900 hover:underline underline-offset-4 transition-colors cursor-pointer"
          >
            Leverage &amp; Stress
          </button>
          <button
            type="button"
            onClick={() => onNavigate('strategies')}
            className={`whitespace-nowrap shrink-0 hover:text-slate-900 hover:underline underline-offset-4 transition-colors cursor-pointer ${
              activeTab === 'strategies' ? 'text-amber-800 font-semibold underline' : ''
            }`}
          >
            Strategy Lab
          </button>
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 focus-visible:ring-offset-2 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>{isRefreshing ? 'Updating Feed' : 'Refresh Market'}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
