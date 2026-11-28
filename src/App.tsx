import { useCallback, useEffect, useMemo, useState } from 'react';
import { CalculatorWorkbench } from './components/CalculatorWorkbench';
import { GoldKeyLevelsChart } from './components/GoldKeyLevelsChart';
import { LeverageAndStressSection } from './components/LeverageAndStressSection';
import { MarketOverviewBar } from './components/MarketOverviewBar';
import { RecommendationsPanel } from './components/RecommendationsPanel';
import { StrategyLabTab } from './components/StrategyLabTab';
import { TopBar } from './components/TopBar';
import type { CalculatorConfig, GoldMarketData, PriceMode } from './types/gold';
import {
  WORKED_EXAMPLE_GOLD_PRICE,
  buildKeyLevelsLadder,
  buildLeverageComparisonMatrix,
  buildStressScenarios,
  calculatePositionBreakdown,
  generateRecommendations,
} from './utils/goldCalculations';

export default function App() {
  const [activeTab, setActiveTab] = useState<'calculator' | 'strategies'>('calculator');
  const [market, setMarket] = useState<GoldMarketData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const [priceMode, setPriceMode] = useState<PriceMode>('live');
  const [customEntryPrice, setCustomEntryPrice] = useState<number>(WORKED_EXAMPLE_GOLD_PRICE);

  const [config, setConfig] = useState<CalculatorConfig>({
    balance: 100,
    currency: 'USD',
    leverage: 300,
    direction: 'long',
    entryPriceUsd: WORKED_EXAMPLE_GOLD_PRICE,
    spreadUsd: 0.3,
    includeSpreadInBuffer: false,
    stopOutPercent: 50,
    marginCallPercent: 100,
    lotA: 0.01,
    lotB: 0.08,
    targetStopLossDollars: 15,
    targetTakeProfitDollars: 35,
    maxRiskPercent: 2,
  });

  const fetchMarketData = useCallback(async (forceRefresh = false) => {
    if (forceRefresh) {
      setIsRefreshing(true);
    } else {
      setLoading(true);
    }
    try {
      const url = forceRefresh ? '/api/gold-market?refresh=1' : '/api/gold-market';
      const res = await fetch(url);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = (await res.json()) as GoldMarketData;
      setMarket(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch market feed');
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchMarketData(false);
  }, [fetchMarketData]);

  const effectiveEntryPriceUsd = useMemo(() => {
    if (priceMode === 'example') return WORKED_EXAMPLE_GOLD_PRICE;
    if (priceMode === 'custom') return customEntryPrice;
    return market?.price ?? WORKED_EXAMPLE_GOLD_PRICE;
  }, [priceMode, customEntryPrice, market]);

  const effectiveConfig = useMemo<CalculatorConfig>(
    () => ({
      ...config,
      entryPriceUsd: effectiveEntryPriceUsd,
    }),
    [config, effectiveEntryPriceUsd]
  );

  const fxRate = useMemo(() => {
    if (!market) {
      if (config.currency === 'EUR') return 1.08;
      if (config.currency === 'GBP') return 1.27;
      return 1;
    }
    return market.fxRates[config.currency] ?? 1;
  }, [market, config.currency]);

  const hourlyAtrUsd = market?.keyLevels.atr14Hourly ?? 9.5;
  const dailyAtrUsd = market?.keyLevels.atr14Daily ?? 48.0;

  const posA = useMemo(
    () =>
      calculatePositionBreakdown(
        'Position A',
        effectiveConfig.lotA,
        effectiveConfig,
        fxRate,
        hourlyAtrUsd,
        dailyAtrUsd
      ),
    [effectiveConfig, fxRate, hourlyAtrUsd, dailyAtrUsd]
  );

  const posB = useMemo(
    () =>
      calculatePositionBreakdown(
        'Position B',
        effectiveConfig.lotB,
        effectiveConfig,
        fxRate,
        hourlyAtrUsd,
        dailyAtrUsd
      ),
    [effectiveConfig, fxRate, hourlyAtrUsd, dailyAtrUsd]
  );

  const leverageMatrix = useMemo(
    () => buildLeverageComparisonMatrix(effectiveConfig, fxRate, hourlyAtrUsd, dailyAtrUsd),
    [effectiveConfig, fxRate, hourlyAtrUsd, dailyAtrUsd]
  );

  const stressScenarios = useMemo(
    () => buildStressScenarios(posA, posB, effectiveConfig, market),
    [posA, posB, effectiveConfig, market]
  );

  const keyLevelsLadder = useMemo(
    () => buildKeyLevelsLadder(posA, posB, effectiveConfig, market),
    [posA, posB, effectiveConfig, market]
  );

  const recommendations = useMemo(
    () => generateRecommendations(posA, posB, effectiveConfig, market, fxRate),
    [posA, posB, effectiveConfig, market, fxRate]
  );

  const handleUpdateConfig = useCallback((patch: Partial<CalculatorConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleNavigate = useCallback((tab: 'calculator' | 'strategies', sectionId?: string) => {
    setActiveTab(tab);
    if (sectionId) {
      requestAnimationFrame(() => {
        const el = document.getElementById(sectionId);
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const handleApplyStrategyToCalculator = useCallback((slDollars: number, tpDollars: number) => {
    setConfig((prev) => ({
      ...prev,
      targetStopLossDollars: slDollars,
      targetTakeProfitDollars: tpDollars,
    }));
    setActiveTab('calculator');
    requestAnimationFrame(() => {
      const el = document.getElementById('calculator');
      if (el) el.scrollIntoView({ behavior: 'smooth' });
    });
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <TopBar
        activeTab={activeTab}
        isRefreshing={isRefreshing}
        onRefresh={() => fetchMarketData(true)}
        onNavigate={handleNavigate}
      />

      {/* Workspace Mode Switcher */}
      <div className="border-b border-slate-200 bg-slate-100/70">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-6 py-2.5">
          <div className="inline-flex rounded-lg bg-slate-200/80 p-1">
            <button
              type="button"
              onClick={() => setActiveTab('calculator')}
              className={`whitespace-nowrap shrink-0 rounded-md px-4 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'calculator'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              1. Calculator &amp; Gold Key Levels
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('strategies')}
              className={`whitespace-nowrap shrink-0 rounded-md px-4 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'strategies'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              2. Market Strategies &amp; Backtest Lab
            </button>
          </div>

          <div className="text-xs text-slate-500 font-mono tabular-nums">
            Active Setup: {config.currency} {config.balance.toLocaleString()} · 1:{config.leverage} · Pos A {config.lotA.toFixed(2)} vs Pos B {config.lotB.toFixed(2)}
          </div>
        </div>
      </div>

      <main>
        {activeTab === 'calculator' ? (
          <>
            <MarketOverviewBar
              market={market}
              loading={loading}
              error={error}
              priceMode={priceMode}
              customEntryPrice={customEntryPrice}
              onChangePriceMode={setPriceMode}
              onChangeCustomPrice={setCustomEntryPrice}
            />

            <CalculatorWorkbench
              config={effectiveConfig}
              posA={posA}
              posB={posB}
              hourlyAtrUsd={hourlyAtrUsd}
              onUpdateConfig={handleUpdateConfig}
            />

            <GoldKeyLevelsChart
              market={market}
              config={effectiveConfig}
              posA={posA}
              posB={posB}
              ladder={keyLevelsLadder}
            />

            <LeverageAndStressSection
              config={effectiveConfig}
              posA={posA}
              posB={posB}
              matrix={leverageMatrix}
              scenarios={stressScenarios}
              market={market}
              onSelectLeverage={(lev) => handleUpdateConfig({ leverage: lev })}
            />

            <RecommendationsPanel
              config={effectiveConfig}
              recommendations={recommendations}
              onApplyPatch={handleUpdateConfig}
              onUpdateRiskPct={(pct) => handleUpdateConfig({ maxRiskPercent: pct })}
            />
          </>
        ) : (
          <StrategyLabTab
            market={market}
            config={effectiveConfig}
            fxRate={fxRate}
            onUpdateConfig={handleUpdateConfig}
            onApplyStrategyToCalculator={handleApplyStrategyToCalculator}
          />
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-6 py-5 text-xs text-slate-500">
          <span>
            BullionRisk · Calculations assume 1 standard Gold lot = 100 troy oz and broker margin/stop-out thresholds configurable above.
          </span>
          <span>
            Market reference via Yahoo Finance (GC=F) &amp; TradingView · Educational risk modeling only, not financial advice.
          </span>
        </div>
      </footer>
    </div>
  );
}
