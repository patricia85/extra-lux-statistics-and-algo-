import { useMemo, useState } from 'react';
import type { CalculatorConfig, GoldMarketData, LeverageTierRow, PositionBreakdown, StressScenarioRow } from '../types/gold';
import { formatMoney, formatUsd } from '../utils/goldCalculations';

interface LeverageAndStressSectionProps {
  config: CalculatorConfig;
  posA: PositionBreakdown;
  posB: PositionBreakdown;
  matrix: LeverageTierRow[];
  scenarios: StressScenarioRow[];
  market: GoldMarketData | null;
  onSelectLeverage: (lev: number) => void;
}

function StatusLabel({ status }: { status: StressScenarioRow['posAStatus'] }) {
  const styles: Record<StressScenarioRow['posAStatus'], string> = {
    Safe: 'text-emerald-700',
    'Margin Call': 'text-amber-700',
    'Stop-Out': 'text-red-700',
    Wipeout: 'text-red-900 font-bold',
    'Insufficient Margin': 'text-slate-500',
  };
  return <span className={`text-xs font-semibold ${styles[status]}`}>{status}</span>;
}

export function LeverageAndStressSection({
  config,
  posA,
  posB,
  matrix,
  scenarios,
  market,
  onSelectLeverage,
}: LeverageAndStressSectionProps) {
  const [customMoveUsd, setCustomMoveUsd] = useState<number>(6.64);

  const customSim = useMemo(() => {
    const aLoss = customMoveUsd * posA.valuePer1MoveAccount + (config.includeSpreadInBuffer ? posA.spreadCostAccount : 0);
    const aEq = Math.max(0, config.balance - aLoss);
    const aMl = posA.usedMarginAccount > 0 ? (aEq / posA.usedMarginAccount) * 100 : 0;

    const bLoss = customMoveUsd * posB.valuePer1MoveAccount + (config.includeSpreadInBuffer ? posB.spreadCostAccount : 0);
    const bEq = Math.max(0, config.balance - bLoss);
    const bMl = posB.usedMarginAccount > 0 ? (bEq / posB.usedMarginAccount) * 100 : 0;

    const getStatus = (insuff: boolean, eq: number, ml: number): StressScenarioRow['posAStatus'] => {
      if (insuff) return 'Insufficient Margin';
      if (eq <= 0) return 'Wipeout';
      if (ml <= config.stopOutPercent) return 'Stop-Out';
      if (ml <= config.marginCallPercent) return 'Margin Call';
      return 'Safe';
    };

    return {
      aLoss,
      aEq,
      aMl,
      aStatus: getStatus(posA.insufficientMargin, aEq, aMl),
      bLoss,
      bEq,
      bMl,
      bStatus: getStatus(posB.insufficientMargin, bEq, bMl),
    };
  }, [config, customMoveUsd, posA, posB]);

  return (
    <section id="leverage-matrix" className="mx-auto max-w-[1440px] px-6 py-6 space-y-6">
      {/* Leverage Tiers Comparison */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Leverage Tiers Matrix (1:30 · 1:100 · 1:109 · 1:200 · 1:300)
            </h2>
            <p className="text-xs text-slate-500">
              Click any tier row to apply it. Note: 1:100 is standard; 1:109 typically reflects a dynamic equity-adjusted broker tier, while 1:30 is the EU/ESMA retail cap.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="px-5 py-3">Leverage Tier</th>
                <th className="px-4 py-3 text-right">Margin %</th>
                <th className="px-4 py-3 text-right">Pos A ({posA.lotSize.toFixed(2)}) Margin</th>
                <th className="px-4 py-3 text-right">Pos A Stop-Out Move</th>
                <th className="px-4 py-3 text-right">Pos B ({posB.lotSize.toFixed(2)}) Margin</th>
                <th className="px-5 py-3 text-right">Pos B Stop-Out Move</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {matrix.map((row) => {
                const isActive = config.leverage === row.leverage;
                return (
                  <tr
                    key={row.leverage}
                    onClick={() => onSelectLeverage(row.leverage)}
                    className={`cursor-pointer transition-colors ${
                      isActive ? 'bg-amber-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="px-5 py-3">
                      <div className="font-mono font-bold text-slate-900">{row.label}</div>
                      <div className="text-xs text-slate-500">{row.note}</div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-700 tabular-nums">
                      {row.marginPct.toFixed(2)}%
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-900 tabular-nums">
                      {formatMoney(row.posA.usedMarginAccount, config.currency)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                      {row.posA.insufficientMargin ? (
                        <span className="font-semibold text-red-700">Insufficient Margin</span>
                      ) : (
                        <span className="text-slate-900">
                          ${row.posA.stopOut.dollarMove.toFixed(2)}/oz ({row.posA.stopOut.standardPips.toFixed(0)} pips)
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-900 tabular-nums">
                      {formatMoney(row.posB.usedMarginAccount, config.currency)}
                    </td>
                    <td className="px-5 py-3 text-right font-mono text-xs tabular-nums">
                      {row.posB.insufficientMargin ? (
                        <span className="font-semibold text-red-700">Insufficient Margin</span>
                      ) : (
                        <span className="text-slate-900">
                          ${row.posB.stopOut.dollarMove.toFixed(2)}/oz ({row.posB.stopOut.standardPips.toFixed(0)} pips)
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Adverse Price Move Stress-Test Simulator */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Adverse Gold Move Stress-Test Simulator
              </h2>
              <p className="text-xs text-slate-500">
                Drag the adverse move slider to test how far Gold can drop (or rise for Shorts) before Margin Call and {config.stopOutPercent}% Stop-Out.
              </p>
            </div>
            <div className="text-right font-mono text-sm font-bold text-slate-900 tabular-nums">
              Adverse Move: -${customMoveUsd.toFixed(2)}/oz ({(customMoveUsd * 10).toFixed(1)} pips)
              <span className="ml-2 text-xs font-normal text-slate-500">
                → Gold @{' '}
                {formatUsd(
                  config.direction === 'long'
                    ? Math.max(0, config.entryPriceUsd - customMoveUsd)
                    : config.entryPriceUsd + customMoveUsd
                )}
              </span>
            </div>
          </div>

          <div className="space-y-3">
            <input
              type="range"
              min="0"
              max={Math.max(120, Math.ceil((market?.keyLevels.atr14Daily ?? 60) * 2.2))}
              step="0.1"
              value={customMoveUsd}
              onChange={(e) => setCustomMoveUsd(parseFloat(e.target.value))}
              aria-label="Adverse Gold price move in dollars per ounce"
              className="w-full accent-amber-700 cursor-pointer"
            />

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs">
                <div>
                  <div className="font-semibold text-slate-900">
                    Pos A ({posA.lotSize.toFixed(2)} lot)
                  </div>
                  <div className="font-mono text-slate-600 tabular-nums">
                    Equity {formatMoney(customSim.aEq, config.currency)} · Margin Level {customSim.aMl.toFixed(1)}%
                  </div>
                </div>
                <StatusLabel status={customSim.aStatus} />
              </div>

              <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs">
                <div>
                  <div className="font-semibold text-slate-900">
                    Pos B ({posB.lotSize.toFixed(2)} lot)
                  </div>
                  <div className="font-mono text-slate-600 tabular-nums">
                    Equity {formatMoney(customSim.bEq, config.currency)} · Margin Level {customSim.bMl.toFixed(1)}%
                  </div>
                </div>
                <StatusLabel status={customSim.bStatus} />
              </div>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="px-5 py-3">Gold Adverse Scenario</th>
                <th className="px-4 py-3 text-right">Move ($ / %)</th>
                <th className="px-4 py-3 text-right">Pos A Equity &amp; Margin Lvl</th>
                <th className="px-4 py-3">Pos A Status</th>
                <th className="px-4 py-3 text-right">Pos B Equity &amp; Margin Lvl</th>
                <th className="px-5 py-3">Pos B Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {scenarios.map((row) => (
                <tr
                  key={row.id}
                  onClick={() => setCustomMoveUsd(Math.round(row.adverseMoveUsd * 100) / 100)}
                  className="cursor-pointer hover:bg-slate-50 transition-colors"
                >
                  <td className="px-5 py-2.5 font-medium text-slate-800">{row.label}</td>
                  <td className="px-4 py-2.5 text-right font-mono text-xs text-slate-700 tabular-nums">
                    -${row.adverseMoveUsd.toFixed(2)} (-{row.adverseMovePct.toFixed(2)}%)
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-xs text-slate-900 tabular-nums">
                    {formatMoney(row.posAEquity, config.currency)} ({row.posAMarginLevelPct.toFixed(1)}%)
                  </td>
                  <td className="px-4 py-2.5">
                    <StatusLabel status={row.posAStatus} />
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-xs text-slate-900 tabular-nums">
                    {formatMoney(row.posBEquity, config.currency)} ({row.posBMarginLevelPct.toFixed(1)}%)
                  </td>
                  <td className="px-5 py-2.5">
                    <StatusLabel status={row.posBStatus} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
