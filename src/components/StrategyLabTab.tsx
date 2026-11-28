import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Play,
  ShieldAlert,
  SlidersHorizontal,
} from 'lucide-react';
import type { CalculatorConfig, GoldMarketData } from '../types/gold';
import type {
  ExitReason,
  NeuraLibAgentConfig,
  PositionBacktestSummary,
  StrategyDirectionBias,
  StrategyId,
  StrategyTestResult,
} from '../types/strategy';
import { formatMoney, formatUsd } from '../utils/goldCalculations';
import { DEFAULT_NEURALIB_CONFIG, runNeuraLibAgent } from '../utils/neuraLibAgent';
import { MARKET_STRATEGIES, runStrategyBacktest } from '../utils/strategyBacktest';
import { NeuraLibAgentPanel } from './NeuraLibAgentPanel';

interface StrategyLabTabProps {
  market: GoldMarketData | null;
  config: CalculatorConfig;
  fxRate: number;
  onUpdateConfig: (patch: Partial<CalculatorConfig>) => void;
  onApplyStrategyToCalculator: (slDollars: number, tpDollars: number) => void;
}

function ExitReasonBadge({ reason }: { reason: ExitReason }) {
  if (reason === 'Take-Profit') {
    return <span className="text-xs font-semibold text-emerald-700">Take-Profit</span>;
  }
  if (reason === 'Broker Stop-Out') {
    return <span className="text-xs font-bold text-red-700">Broker Stop-Out</span>;
  }
  if (reason === 'Stop-Loss') {
    return <span className="text-xs font-semibold text-amber-700">Stop-Loss</span>;
  }
  return <span className="text-xs font-medium text-slate-600">{reason}</span>;
}

function DualEquityChart({
  posA,
  posB,
  config,
}: {
  posA: PositionBacktestSummary;
  posB: PositionBacktestSummary;
  config: CalculatorConfig;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const curveA = posA.equityCurve;
  const curveB = posB.equityCurve;

  // Merge timestamps across both curves onto a unified timeline
  const points = useMemo(() => {
    const timeMap = new Map<number, { time: number; eqA: number; eqB: number; price: number }>();
    let lastA = config.balance;
    let lastB = config.balance;

    const allTimes = Array.from(
      new Set([...curveA.map((p) => p.time), ...curveB.map((p) => p.time)])
    ).sort((a, b) => a - b);

    const mapA = new Map(curveA.map((p) => [p.time, p]));
    const mapB = new Map(curveB.map((p) => [p.time, p]));

    for (const t of allTimes) {
      const a = mapA.get(t);
      const b = mapB.get(t);
      if (a) lastA = a.equity;
      if (b) lastB = b.equity;
      timeMap.set(t, {
        time: t,
        eqA: lastA,
        eqB: lastB,
        price: a?.price ?? b?.price ?? config.entryPriceUsd,
      });
    }
    return Array.from(timeMap.values());
  }, [curveA, curveB, config.balance, config.entryPriceUsd]);

  const width = 760;
  const height = 270;
  const padL = 62;
  const padR = 20;
  const padT = 18;
  const padB = 28;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const { minEq, maxEq } = useMemo(() => {
    const vals = [
      config.balance,
      0,
      ...points.map((p) => p.eqA),
      ...points.map((p) => p.eqB),
    ];
    const lo = Math.min(...vals);
    const hi = Math.max(...vals);
    const pad = Math.max((hi - lo) * 0.12, config.balance * 0.1);
    return { minEq: Math.max(0, lo - pad * 0.25), maxEq: hi + pad };
  }, [points, config.balance]);

  const xOf = (idx: number) =>
    points.length > 1 ? padL + (idx / (points.length - 1)) * plotW : padL + plotW / 2;
  const yOf = (eq: number) =>
    padT + ((maxEq - eq) / Math.max(maxEq - minEq, 1)) * plotH;

  const pathA = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOf(p.eqA).toFixed(1)}`)
    .join(' ');
  const pathB = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOf(p.eqB).toFixed(1)}`)
    .join(' ');

  const activePoint = hoverIdx !== null ? points[hoverIdx] : points[points.length - 1];

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums">
          {activePoint ? (
            <>
              <span className="font-sans text-slate-500">
                {new Date(activePoint.time).toLocaleString([], {
                  month: 'short',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
              <span className="text-slate-700">Gold {formatUsd(activePoint.price)}</span>
              <span className="font-semibold text-emerald-700">
                Pos A: {formatMoney(activePoint.eqA, config.currency)}
              </span>
              <span className="font-semibold text-amber-700">
                Pos B: {formatMoney(activePoint.eqB, config.currency)}
              </span>
            </>
          ) : (
            <span className="text-slate-500">No equity curve points</span>
          )}
        </div>

        <div className="flex items-center gap-4 text-[11px] font-medium text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-3.5 bg-emerald-600" />
            Pos A ({posA.lotSize.toFixed(2)} lot)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-3.5 bg-amber-600" />
            Pos B ({posB.lotSize.toFixed(2)} lot)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-3.5 border-t border-dashed border-slate-400" />
            Start ({formatMoney(config.balance, config.currency, 0)})
          </span>
        </div>
      </div>

      <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-50/50">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-[250px] w-full select-none"
          onMouseLeave={() => setHoverIdx(null)}
        >
          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const eq = maxEq - t * (maxEq - minEq);
            const y = padT + t * plotH;
            return (
              <g key={t}>
                <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="#e2e8f0" strokeWidth="1" />
                <text
                  x={padL - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  fontSize="10"
                  fontFamily="JetBrains Mono, monospace"
                  fill="#64748b"
                >
                  {formatMoney(eq, config.currency, 0)}
                </text>
              </g>
            );
          })}

          {/* Baseline starting balance */}
          <line
            x1={padL}
            y1={yOf(config.balance)}
            x2={width - padR}
            y2={yOf(config.balance)}
            stroke="#94a3b8"
            strokeWidth="1.2"
            strokeDasharray="4 4"
          />

          {/* Equity curves */}
          {points.length > 1 && (
            <>
              <path d={pathB} fill="none" stroke="#d97706" strokeWidth="2" />
              <path d={pathA} fill="none" stroke="#059669" strokeWidth="2.2" />
            </>
          )}

          {/* Hover bands */}
          {points.map((p, idx) => {
            const sliceW = points.length > 1 ? plotW / points.length : plotW;
            const x = xOf(idx) - sliceW / 2;
            return (
              <rect
                key={p.time}
                x={Math.max(padL, x)}
                y={padT}
                width={Math.max(4, sliceW)}
                height={plotH}
                fill="transparent"
                onMouseEnter={() => setHoverIdx(idx)}
                className="cursor-crosshair"
              />
            );
          })}

          {hoverIdx !== null && activePoint && (
            <g>
              <line
                x1={xOf(hoverIdx)}
                y1={padT}
                x2={xOf(hoverIdx)}
                y2={height - padB}
                stroke="#64748b"
                strokeWidth="1"
                strokeDasharray="2 2"
              />
              <circle cx={xOf(hoverIdx)} cy={yOf(activePoint.eqA)} r="4" fill="#059669" />
              <circle cx={xOf(hoverIdx)} cy={yOf(activePoint.eqB)} r="4" fill="#d97706" />
            </g>
          )}
        </svg>
      </div>
    </div>
  );
}

export function StrategyLabTab({
  market,
  config,
  fxRate,
  onUpdateConfig,
  onApplyStrategyToCalculator,
}: StrategyLabTabProps) {
  const [selectedStrategyId, setSelectedStrategyId] = useState<StrategyId>('neuralib-ai-trend-pro');
  const [directionBias, setDirectionBias] = useState<StrategyDirectionBias>('auto');
  const [ledgerPosition, setLedgerPosition] = useState<'A' | 'B'>('A');
  const [neuraLibConfig, setNeuraLibConfig] = useState<NeuraLibAgentConfig>(DEFAULT_NEURALIB_CONFIG);

  const neuraLibReport = useMemo(() => {
    const bars = market?.hourlyBars;
    if (!bars || bars.length < 20) return undefined;
    return runNeuraLibAgent(bars, neuraLibConfig);
  }, [market?.hourlyBars, neuraLibConfig]);

  const allResults = useMemo<StrategyTestResult[]>(() => {
    return MARKET_STRATEGIES.map((strategy) =>
      runStrategyBacktest(
        strategy,
        market,
        config,
        fxRate,
        directionBias,
        neuraLibConfig,
        strategy.id === 'neuralib-ai-trend-pro' ? neuraLibReport : undefined
      )
    );
  }, [market, config, fxRate, directionBias, neuraLibConfig, neuraLibReport]);

  const rankedResults = useMemo(() => {
    return [...allResults].sort(
      (a, b) => b.posAResult.netReturnPct - a.posAResult.netReturnPct
    );
  }, [allResults]);

  const activeResult = useMemo(() => {
    return (
      allResults.find((r) => r.strategy.id === selectedStrategyId) ?? allResults[0]
    );
  }, [allResults, selectedStrategyId]);

  const activeTrades =
    ledgerPosition === 'A'
      ? activeResult.posAResult.trades
      : activeResult.posBResult.trades;

  return (
    <section className="mx-auto max-w-[1440px] px-6 py-8 space-y-6">
      {/* Inherited Options Control Strip */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
              <span>Live Strategy Testing Lab</span>
              <span aria-hidden="true">·</span>
              <span>Yahoo Finance GC=F Historical Candles</span>
              <span aria-hidden="true">·</span>
              <span>Dual-Position Margin &amp; Stop-Out Simulation</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
              Best-Performing Gold Strategies &amp; Live Position Tester
            </h1>
            <p className="max-w-3xl text-sm text-slate-600">
              Select any strategy below to test it bar-by-bar against your active Calculator settings and compare how your two proposed positions ({config.lotA.toFixed(2)} lot vs {config.lotB.toFixed(2)} lot) hold up under real intrabar Gold volatility.
            </p>
          </div>

          <div className="flex flex-col items-start gap-1.5 sm:items-end">
            <span className="text-xs font-semibold text-slate-600">Signal Direction Filter</span>
            <div className="inline-flex rounded-lg bg-slate-100 p-1">
              {(
                [
                  { id: 'auto', label: 'Long & Short' },
                  { id: 'long', label: 'Long Only' },
                  { id: 'short', label: 'Short Only' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDirectionBias(opt.id)}
                  className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    directionBias === opt.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Editable Active Parameters Bar synced with Calculator */}
        <div className="grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-3 lg:grid-cols-6">
          <div className="space-y-1">
            <label htmlFor="lab-balance" className="flex items-center gap-1 text-[11px] font-semibold text-slate-500">
              <SlidersHorizontal className="h-3 w-3" /> Balance ({config.currency})
            </label>
            <input
              id="lab-balance"
              type="number"
              min="1"
              step="10"
              value={config.balance}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                if (Number.isFinite(v) && v >= 0) onUpdateConfig({ balance: v });
              }}
              className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs font-bold text-slate-900 tabular-nums focus:border-amber-600 focus:outline-none"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="lab-leverage" className="block text-[11px] font-semibold text-slate-500">
              Leverage Tier
            </label>
            <select
              id="lab-leverage"
              value={config.leverage}
              onChange={(e) => onUpdateConfig({ leverage: Number(e.target.value) })}
              className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs font-bold text-slate-900 focus:border-amber-600 focus:outline-none"
            >
              {[30, 100, 109, 200, 300].includes(config.leverage) ? null : (
                <option value={config.leverage}>1:{config.leverage} (Custom)</option>
              )}
              <option value={30}>1:30 (EU Retail)</option>
              <option value={100}>1:100</option>
              <option value={109}>1:109</option>
              <option value={200}>1:200</option>
              <option value={300}>1:300</option>
            </select>
          </div>

          <div className="space-y-1">
            <label htmlFor="lab-lot-a" className="block text-[11px] font-semibold text-emerald-800">
              Proposed Position A (Lots)
            </label>
            <input
              id="lab-lot-a"
              type="number"
              min="0.01"
              step="0.01"
              value={config.lotA}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                if (Number.isFinite(v) && v >= 0.001) onUpdateConfig({ lotA: v });
              }}
              className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs font-bold text-slate-900 tabular-nums focus:border-amber-600 focus:outline-none"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="lab-lot-b" className="block text-[11px] font-semibold text-amber-800">
              Proposed Position B (Lots)
            </label>
            <input
              id="lab-lot-b"
              type="number"
              min="0.01"
              step="0.01"
              value={config.lotB}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                if (Number.isFinite(v) && v >= 0.001) onUpdateConfig({ lotB: v });
              }}
              className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs font-bold text-slate-900 tabular-nums focus:border-amber-600 focus:outline-none"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="lab-spread" className="block text-[11px] font-semibold text-slate-500">
              Spread ($/oz)
            </label>
            <input
              id="lab-spread"
              type="number"
              min="0"
              step="0.05"
              value={config.spreadUsd}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                if (Number.isFinite(v) && v >= 0) onUpdateConfig({ spreadUsd: v });
              }}
              className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs font-bold text-slate-900 tabular-nums focus:border-amber-600 focus:outline-none"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="lab-stopout" className="block text-[11px] font-semibold text-slate-500">
              Broker Stop-Out (%)
            </label>
            <input
              id="lab-stopout"
              type="number"
              min="0"
              max="95"
              step="5"
              value={config.stopOutPercent}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                if (Number.isFinite(v) && v >= 0 && v < 100) {
                  onUpdateConfig({ stopOutPercent: v });
                }
              }}
              className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs font-bold text-slate-900 tabular-nums focus:border-amber-600 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Main Split: Left Strategy List + Right Interactive Testing Window */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Left 4 cols: Ranked Market Strategies List */}
        <div className="lg:col-span-4 space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-sm font-bold text-slate-900">
              Top Market Strategies (Ranked by Pos A Return)
            </h2>
            <span className="text-xs text-slate-500">Click to test</span>
          </div>

          <div className="space-y-2.5">
            {rankedResults.map((res, idx) => {
              const isSelected = res.strategy.id === activeResult.strategy.id;
              const aRet = res.posAResult.netReturnPct;
              const bRet = res.posBResult.netReturnPct;
              const bStopped = res.posBResult.stopOuts > 0 || res.posBResult.skippedInsufficientMargin > 0;

              return (
                <button
                  key={res.strategy.id}
                  type="button"
                  onClick={() => setSelectedStrategyId(res.strategy.id)}
                  className={`w-full text-left rounded-xl border p-4 transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-amber-600 bg-white ring-1 ring-amber-600'
                      : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-slate-500">
                    <span>
                      0{idx + 1}. {res.strategy.category} · {res.strategy.timeframe} Bars
                    </span>
                    <span className="font-mono tabular-nums">
                      {res.posAResult.totalTrades} trades
                    </span>
                  </div>

                  <div className="mt-1 flex items-start justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-900 leading-snug">
                      {res.strategy.name}
                    </h3>
                    <Play
                      className={`h-3.5 w-3.5 shrink-0 mt-0.5 ${
                        isSelected ? 'text-amber-700' : 'text-slate-400'
                      }`}
                    />
                  </div>

                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600 line-clamp-2">
                    {res.strategy.summary}
                  </p>

                  <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-100 pt-2.5 text-xs font-mono tabular-nums">
                    <div>
                      <span className="font-sans text-[11px] text-slate-500">
                        Pos A ({config.lotA.toFixed(2)}):{' '}
                      </span>
                      <span className={aRet >= 0 ? 'font-bold text-emerald-700' : 'font-bold text-red-700'}>
                        {aRet >= 0 ? '+' : ''}
                        {aRet.toFixed(1)}%
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="font-sans text-[11px] text-slate-500">
                        Pos B ({config.lotB.toFixed(2)}):{' '}
                      </span>
                      <span className={bStopped ? 'font-bold text-red-700' : bRet >= 0 ? 'font-bold text-emerald-700' : 'font-bold text-red-700'}>
                        {bStopped
                          ? `${res.posBResult.stopOuts} Stop-Out`
                          : `${bRet >= 0 ? '+' : ''}${bRet.toFixed(1)}%`}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right 8 cols: Interactive Strategy Testing Window */}
        <div className="lg:col-span-8 space-y-6">
          {/* Strategy Spec & Proposed Calculator Sync */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500">
                  <span>{activeResult.strategy.category}</span>
                  <span aria-hidden="true">·</span>
                  <span>Timeframe: {activeResult.strategy.timeframe} ({activeResult.barsTested} Yahoo GC=F bars)</span>
                  <span aria-hidden="true">·</span>
                  <span>Regime: {activeResult.strategy.regime}</span>
                </div>
                <h2 className="text-lg font-bold text-slate-900">
                  {activeResult.strategy.name} — Live Backtest Window
                </h2>
              </div>

              <button
                type="button"
                onClick={() =>
                  onApplyStrategyToCalculator(
                    activeResult.proposedSlDollars,
                    activeResult.proposedTpDollars
                  )
                }
                className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 cursor-pointer"
              >
                <span>
                  Use ${activeResult.proposedSlDollars.toFixed(1)} SL / ${activeResult.proposedTpDollars.toFixed(1)} TP in Calculator
                </span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 space-y-1">
                <div className="font-semibold text-slate-900">Entry Trigger Rule</div>
                <p className="leading-relaxed text-slate-600">{activeResult.strategy.entryRule}</p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 space-y-1">
                <div className="font-semibold text-slate-900">
                  Exit &amp; Risk Rule (ATR ${activeResult.atrUsedUsd.toFixed(2)}/oz)
                </div>
                <p className="leading-relaxed text-slate-600">{activeResult.strategy.exitRule}</p>
              </div>
            </div>

            {/* NeuraLib Neural Network Agent Oscillator & Controls (when NeuraLib Agent is active) */}
            {activeResult.neuraLibReport && (
              <NeuraLibAgentPanel
                report={activeResult.neuraLibReport}
                agentConfig={neuraLibConfig}
                onUpdateAgentConfig={(patch) =>
                  setNeuraLibConfig((prev) => ({ ...prev, ...patch }))
                }
                onResetAgentConfig={() => setNeuraLibConfig(DEFAULT_NEURALIB_CONFIG)}
              />
            )}

            {/* Dual-Position Equity Curve */}
            <DualEquityChart
              posA={activeResult.posAResult}
              posB={activeResult.posBResult}
              config={config}
            />

            {/* Side-by-Side Backtest Performance Comparison */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 pt-1">
              {[
                { summary: activeResult.posAResult, tag: 'Position A' },
                { summary: activeResult.posBResult, tag: 'Position B' },
              ].map(({ summary, tag }) => {
                const isProfitable = summary.netPnlAccount >= 0;
                return (
                  <div
                    key={tag}
                    className="rounded-xl border border-slate-200 bg-slate-50/40 p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-medium text-slate-500">
                          {tag} · {summary.lotSize.toFixed(2)} lots
                        </div>
                        <div className="font-mono text-lg font-bold text-slate-900 tabular-nums">
                          {formatMoney(summary.endingEquity, config.currency)}{' '}
                          <span
                            className={`text-xs font-semibold ${
                              isProfitable ? 'text-emerald-700' : 'text-red-700'
                            }`}
                          >
                            ({isProfitable ? '+' : ''}
                            {summary.netReturnPct.toFixed(1)}%)
                          </span>
                        </div>
                      </div>

                      {summary.stopOuts > 0 ? (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-red-700">
                          <ShieldAlert className="h-4 w-4 shrink-0" />
                          <span>{summary.stopOuts} Stop-Out{summary.stopOuts > 1 ? 's' : ''}</span>
                        </span>
                      ) : summary.skippedInsufficientMargin > 0 ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
                          <AlertTriangle className="h-4 w-4 shrink-0" />
                          <span>{summary.skippedInsufficientMargin} Skipped (Margin)</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="h-4 w-4 shrink-0" />
                          <span>Zero Stop-Outs</span>
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-4 gap-2 border-t border-slate-200/80 pt-2.5 text-xs">
                      <div>
                        <div className="text-[11px] text-slate-500">Trades</div>
                        <div className="font-mono font-semibold text-slate-900 tabular-nums">
                          {summary.totalTrades} ({summary.wins}W/{summary.losses}L)
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500">Win Rate</div>
                        <div className="font-mono font-semibold text-slate-900 tabular-nums">
                          {summary.winRatePct.toFixed(0)}%
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500">Profit Factor</div>
                        <div className="font-mono font-semibold text-slate-900 tabular-nums">
                          {summary.profitFactor >= 99 ? '∞' : summary.profitFactor.toFixed(2)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500">Max DD</div>
                        <div className="font-mono font-semibold text-red-700 tabular-nums">
                          -{summary.maxDrawdownPct.toFixed(1)}%
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Trade-by-Trade Execution Ledger */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Simulated Trade Execution Log
                </h3>
                <p className="text-xs text-slate-500">
                  Every signal checked intrabar against Stop-Loss, Take-Profit, and your {config.stopOutPercent}% Broker Stop-Out trigger.
                </p>
              </div>

              <div className="inline-flex rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setLedgerPosition('A')}
                  className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                    ledgerPosition === 'A'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Pos A ({config.lotA.toFixed(2)} lot · {activeResult.posAResult.trades.length})
                </button>
                <button
                  type="button"
                  onClick={() => setLedgerPosition('B')}
                  className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                    ledgerPosition === 'B'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Pos B ({config.lotB.toFixed(2)} lot · {activeResult.posBResult.trades.length})
                </button>
              </div>
            </div>

            {activeTrades.length === 0 ? (
              <div className="px-5 py-8 text-center text-sm text-slate-500">
                No trades could be executed in this window for Position {ledgerPosition} (either no directional triggers matched the current filter, or equity/margin was insufficient to open).
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                      <th className="px-4 py-2.5">#</th>
                      <th className="px-4 py-2.5">Entry Time</th>
                      <th className="px-3 py-2.5">Side</th>
                      <th className="px-3 py-2.5 text-right">Entry</th>
                      <th className="px-3 py-2.5 text-right">Exit</th>
                      <th className="px-3 py-2.5 text-right">Stop-Out Lvl</th>
                      <th className="px-4 py-2.5">Exit Reason</th>
                      <th className="px-3 py-2.5 text-right">Net P&amp;L</th>
                      <th className="px-4 py-2.5 text-right">Equity After</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {activeTrades.map((tr) => (
                      <tr key={tr.tradeNumber} className="hover:bg-slate-50/70">
                        <td className="px-4 py-2 font-mono text-slate-500 tabular-nums">
                          {tr.tradeNumber}
                        </td>
                        <td className="px-4 py-2 font-mono text-slate-700 whitespace-nowrap tabular-nums">
                          {new Date(tr.entryTime).toLocaleString([], {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </td>
                        <td className="px-3 py-2 font-semibold uppercase">
                          <span className={tr.side === 'long' ? 'text-emerald-700' : 'text-red-700'}>
                            {tr.side}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-slate-900 tabular-nums">
                          {formatUsd(tr.entryPrice)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-slate-900 tabular-nums">
                          {formatUsd(tr.exitPrice)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-slate-500 tabular-nums">
                          {formatUsd(tr.stopOutTriggerPrice)}
                        </td>
                        <td className="px-4 py-2 whitespace-nowrap">
                          <ExitReasonBadge reason={tr.exitReason} />
                        </td>
                        <td
                          className={`px-3 py-2 text-right font-mono font-semibold tabular-nums ${
                            tr.pnlAccount >= 0 ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {tr.pnlAccount >= 0 ? '+' : ''}
                          {formatMoney(tr.pnlAccount, config.currency)}
                        </td>
                        <td className="px-4 py-2 text-right font-mono font-bold text-slate-900 tabular-nums">
                          {formatMoney(tr.equityAfter, config.currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
