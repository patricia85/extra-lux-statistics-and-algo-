import { AlertCircle, ArrowDownRight, ArrowUpRight, CheckCircle2, ShieldAlert } from 'lucide-react';
import type { AccountCurrency, CalculatorConfig, PositionBreakdown } from '../types/gold';
import { formatMoney, formatUsd, getCurrencySymbol } from '../utils/goldCalculations';

interface CalculatorWorkbenchProps {
  config: CalculatorConfig;
  posA: PositionBreakdown;
  posB: PositionBreakdown;
  hourlyAtrUsd: number;
  onUpdateConfig: (patch: Partial<CalculatorConfig>) => void;
}

const LEVERAGE_PRESETS = [30, 100, 109, 200, 300];
const BALANCE_PRESETS = [100, 500, 1000, 5000];
const LOT_A_PRESETS = [0.01, 0.02, 0.03];
const LOT_B_PRESETS = [0.05, 0.08, 0.1, 0.2];

function SurvivalStatus({ pos, hourlyAtrUsd }: { pos: PositionBreakdown; hourlyAtrUsd: number }) {
  if (pos.insufficientMargin) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700">
        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
        <span>Insufficient Margin</span>
      </span>
    );
  }
  if (pos.stopOut.dollarMove < hourlyAtrUsd) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700">
        <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
        <span>Sub-ATR Danger (&lt;1h Noise)</span>
      </span>
    );
  }
  if (!pos.survivesDailyAtr) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
        <span>Intraday Buffer Only</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
      <span>Survives Daily ATR</span>
    </span>
  );
}

export function CalculatorWorkbench({
  config,
  posA,
  posB,
  hourlyAtrUsd,
  onUpdateConfig,
}: CalculatorWorkbenchProps) {
  const sym = getCurrencySymbol(config.currency);
  const bufferRatio =
    !posA.insufficientMargin && !posB.insufficientMargin && posB.marginCall.dollarMove > 0
      ? posA.marginCall.dollarMove / posB.marginCall.dollarMove
      : null;

  return (
    <section id="calculator" className="mx-auto max-w-[1440px] px-6 py-8">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Left: Interactive Parameters */}
        <div className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-5 space-y-5">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-base font-bold text-slate-900">Account &amp; Position Parameters</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Adjust account equity, leverage tier, and two lot sizes to compare key levels.
            </p>
          </div>

          {/* Account Balance + Currency */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label htmlFor="balance-input" className="text-xs font-semibold text-slate-700">
                Account Balance ({config.currency})
              </label>
              <div className="inline-flex rounded-md bg-slate-100 p-0.5">
                {(['USD', 'EUR', 'GBP'] as AccountCurrency[]).map((curr) => (
                  <button
                    key={curr}
                    type="button"
                    onClick={() => onUpdateConfig({ currency: curr })}
                    className={`whitespace-nowrap shrink-0 rounded px-2 py-0.5 text-xs font-semibold transition-colors cursor-pointer ${
                      config.currency === curr
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {curr}
                  </button>
                ))}
              </div>
            </div>

            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-sm font-semibold text-slate-500">
                {sym}
              </span>
              <input
                id="balance-input"
                type="number"
                min="1"
                step="10"
                value={config.balance}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  if (Number.isFinite(val) && val >= 0) onUpdateConfig({ balance: val });
                }}
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-7 pr-3 font-mono text-sm font-semibold text-slate-900 tabular-nums focus:border-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-600/20"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {BALANCE_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => onUpdateConfig({ balance: preset })}
                  className={`whitespace-nowrap shrink-0 rounded-md border px-2.5 py-1 font-mono text-xs font-medium tabular-nums transition-colors cursor-pointer ${
                    config.balance === preset
                      ? 'border-amber-600 bg-amber-50 text-amber-900'
                      : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {sym}
                  {preset.toLocaleString()}
                </button>
              ))}
            </div>
          </div>

          {/* Leverage Selector */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label htmlFor="leverage-input" className="text-xs font-semibold text-slate-700">
                Broker Leverage Ratio
              </label>
              <span className="font-mono text-xs text-slate-500 tabular-nums">
                Margin Req: {((1 / config.leverage) * 100).toFixed(2)}%
              </span>
            </div>

            <div className="grid grid-cols-5 gap-1 rounded-lg bg-slate-100 p-1">
              {LEVERAGE_PRESETS.map((lev) => (
                <button
                  key={lev}
                  type="button"
                  onClick={() => onUpdateConfig({ leverage: lev })}
                  className={`whitespace-nowrap shrink-0 rounded-md py-1.5 font-mono text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                    config.leverage === lev
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  1:{lev}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500 whitespace-nowrap">Custom 1:</span>
              <input
                id="leverage-input"
                type="number"
                min="1"
                max="3000"
                step="1"
                value={config.leverage}
                onChange={(e) => {
                  const val = parseInt(e.target.value, 10);
                  if (Number.isFinite(val) && val >= 1) onUpdateConfig({ leverage: val });
                }}
                className="w-28 rounded-md border border-slate-300 bg-white px-2.5 py-1 font-mono text-xs font-semibold text-slate-900 tabular-nums focus:border-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-600/20"
              />
              {config.leverage === 109 && (
                <span className="text-xs text-slate-500">Dynamic equity tier</span>
              )}
            </div>
          </div>

          {/* Direction */}
          <div className="space-y-1.5">
            <span className="text-xs font-semibold text-slate-700">Trade Direction</span>
            <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => onUpdateConfig({ direction: 'long' })}
                className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  config.direction === 'long'
                    ? 'bg-white text-emerald-800 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ArrowUpRight className="h-3.5 w-3.5" />
                <span>Long (Buy Gold)</span>
              </button>
              <button
                type="button"
                onClick={() => onUpdateConfig({ direction: 'short' })}
                className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  config.direction === 'short'
                    ? 'bg-white text-red-800 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ArrowDownRight className="h-3.5 w-3.5" />
                <span>Short (Sell Gold)</span>
              </button>
            </div>
          </div>

          {/* Position A & Position B Lot Sizes */}
          <div className="grid grid-cols-2 gap-3 border-t border-slate-100 pt-4">
            <div className="space-y-1.5">
              <label htmlFor="lot-a-input" className="text-xs font-semibold text-slate-700">
                Position A (Lots)
              </label>
              <input
                id="lot-a-input"
                type="number"
                min="0.01"
                max="100"
                step="0.01"
                value={config.lotA}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  if (Number.isFinite(val) && val >= 0.001) onUpdateConfig({ lotA: val });
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-sm font-semibold text-slate-900 tabular-nums focus:border-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-600/20"
              />
              <div className="flex flex-wrap gap-1">
                {LOT_A_PRESETS.map((lot) => (
                  <button
                    key={lot}
                    type="button"
                    onClick={() => onUpdateConfig({ lotA: lot })}
                    className={`rounded border px-1.5 py-0.5 font-mono text-[11px] tabular-nums cursor-pointer ${
                      config.lotA === lot
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-900 font-semibold'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {lot.toFixed(2)}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="lot-b-input" className="text-xs font-semibold text-slate-700">
                Position B (Lots)
              </label>
              <input
                id="lot-b-input"
                type="number"
                min="0.01"
                max="100"
                step="0.01"
                value={config.lotB}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  if (Number.isFinite(val) && val >= 0.001) onUpdateConfig({ lotB: val });
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-sm font-semibold text-slate-900 tabular-nums focus:border-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-600/20"
              />
              <div className="flex flex-wrap gap-1">
                {LOT_B_PRESETS.map((lot) => (
                  <button
                    key={lot}
                    type="button"
                    onClick={() => onUpdateConfig({ lotB: lot })}
                    className={`rounded border px-1.5 py-0.5 font-mono text-[11px] tabular-nums cursor-pointer ${
                      config.lotB === lot
                        ? 'border-amber-600 bg-amber-50 text-amber-900 font-semibold'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {lot.toFixed(2)}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Broker Rules: Spread & Stop-Out */}
          <div className="grid grid-cols-2 gap-3 border-t border-slate-100 pt-4">
            <div className="space-y-1">
              <label htmlFor="spread-input" className="text-xs font-semibold text-slate-700">
                Broker Spread ($/oz)
              </label>
              <input
                id="spread-input"
                type="number"
                min="0"
                max="10"
                step="0.05"
                value={config.spreadUsd}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  if (Number.isFinite(val) && val >= 0) onUpdateConfig({ spreadUsd: val });
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-sm font-semibold text-slate-900 tabular-nums focus:border-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-600/20"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="stopout-input" className="text-xs font-semibold text-slate-700">
                Stop-Out Level (%)
              </label>
              <input
                id="stopout-input"
                type="number"
                min="0"
                max="99"
                step="5"
                value={config.stopOutPercent}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  if (Number.isFinite(val) && val >= 0 && val < 100) {
                    onUpdateConfig({ stopOutPercent: val });
                  }
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-sm font-semibold text-slate-900 tabular-nums focus:border-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-600/20"
              />
            </div>
          </div>

          <label className="flex items-start gap-2.5 cursor-pointer select-none pt-1">
            <input
              type="checkbox"
              checked={config.includeSpreadInBuffer}
              onChange={(e) => onUpdateConfig({ includeSpreadInBuffer: e.target.checked })}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-amber-700 focus:ring-amber-600"
            />
            <span className="text-xs leading-snug text-slate-600">
              Deduct immediate entry spread from Day-0 free margin when calculating trigger levels
            </span>
          </label>

          {/* Target Stop-Loss & Take-Profit */}
          <div className="grid grid-cols-2 gap-3 border-t border-slate-100 pt-4">
            <div className="space-y-1">
              <label htmlFor="sl-input" className="text-xs font-semibold text-slate-700">
                Target Stop-Loss ($/oz)
              </label>
              <input
                id="sl-input"
                type="number"
                min="0.5"
                step="0.5"
                value={config.targetStopLossDollars}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  if (Number.isFinite(val) && val > 0) onUpdateConfig({ targetStopLossDollars: val });
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-sm font-semibold text-slate-900 tabular-nums focus:border-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-600/20"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="tp-input" className="text-xs font-semibold text-slate-700">
                Target Take-Profit ($/oz)
              </label>
              <input
                id="tp-input"
                type="number"
                min="0.5"
                step="0.5"
                value={config.targetTakeProfitDollars}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  if (Number.isFinite(val) && val > 0) onUpdateConfig({ targetTakeProfitDollars: val });
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-sm font-semibold text-slate-900 tabular-nums focus:border-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-600/20"
              />
            </div>
          </div>
        </div>

        {/* Right: Between-Position Comparison Matrix */}
        <div className="lg:col-span-8 space-y-6">
          {/* Summary Comparison Header Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {[
              { pos: posA, accent: 'emerald', tag: 'Position A' },
              { pos: posB, accent: 'amber', tag: 'Position B' },
            ].map(({ pos, tag }) => (
              <div
                key={tag}
                className="rounded-xl border border-slate-200 bg-white p-5 space-y-3"
              >
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-medium text-slate-500">
                      {tag} · {pos.ounces.toFixed(1)} troy oz · 1:{pos.effectiveLeverage.toFixed(1)} effective
                    </div>
                    <div className="mt-0.5 font-mono text-xl font-bold text-slate-900 tabular-nums">
                      {pos.lotSize.toFixed(2)} Lots
                    </div>
                  </div>
                  <SurvivalStatus pos={pos} hourlyAtrUsd={hourlyAtrUsd} />
                </div>

                <div className="grid grid-cols-3 gap-3 border-t border-slate-100 pt-3">
                  <div>
                    <div className="text-[11px] font-medium text-slate-500">Used Margin</div>
                    <div className="mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                      {formatMoney(pos.usedMarginAccount, config.currency)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-medium text-slate-500">Free Buffer</div>
                    <div
                      className={`mt-0.5 font-mono text-sm font-semibold tabular-nums ${
                        pos.insufficientMargin
                          ? 'text-red-700'
                          : pos.freeMarginEffectiveAccount < pos.usedMarginAccount * 0.25
                          ? 'text-amber-700'
                          : 'text-emerald-700'
                      }`}
                    >
                      {formatMoney(pos.freeMarginEffectiveAccount, config.currency)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-medium text-slate-500">Margin Level</div>
                    <div className="mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                      {pos.effectiveMarginLevelPct.toFixed(1)}%
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs">
                  <span className="font-medium text-slate-600">
                    {config.stopOutPercent}% Stop-Out Trigger Price
                  </span>
                  <span className="font-mono font-bold text-slate-900 tabular-nums">
                    {pos.insufficientMargin
                      ? 'Cannot Open'
                      : `${formatUsd(pos.stopOut.triggerPriceUsd)} (${
                          config.direction === 'long' ? '-' : '+'
                        }$${pos.stopOut.dollarMove.toFixed(2)}/oz)`}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* Side-by-Side Detailed Key Levels & Pip Convention Table */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Between-Position Key Levels Comparison
                </h2>
                <p className="text-xs text-slate-500">
                  Entry baseline {formatUsd(config.entryPriceUsd)}/oz · {config.direction === 'long' ? 'Long (Buy)' : 'Short (Sell)'} · 1:{config.leverage} leverage
                  {bufferRatio !== null && bufferRatio > 1.05
                    ? ` · ${posA.lotSize.toFixed(2)} lot expands margin-call buffer by ${bufferRatio.toFixed(1)}x`
                    : ''}
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="px-5 py-3">Key Metric / Price Level</th>
                    <th className="px-4 py-3 text-right font-mono tabular-nums">
                      Pos A ({posA.lotSize.toFixed(2)} lot)
                    </th>
                    <th className="px-4 py-3 text-right font-mono tabular-nums">
                      Pos B ({posB.lotSize.toFixed(2)} lot)
                    </th>
                    <th className="px-5 py-3 text-right font-mono tabular-nums">Difference (A vs B)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  <tr className="hover:bg-slate-50/60">
                    <td className="px-5 py-2.5 text-slate-700 font-medium">Total Position Exposure</td>
                    <td className="px-4 py-2.5 text-right font-mono text-slate-900 tabular-nums">
                      {formatMoney(posA.notionalAccount, config.currency)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-slate-900 tabular-nums">
                      {formatMoney(posB.notionalAccount, config.currency)}
                    </td>
                    <td className="px-5 py-2.5 text-right font-mono text-xs text-slate-500 tabular-nums">
                      {(posB.lotSize / posA.lotSize).toFixed(1)}x exposure
                    </td>
                  </tr>

                  <tr className="hover:bg-slate-50/60">
                    <td className="px-5 py-2.5 text-slate-700 font-medium">Effective Account Leverage</td>
                    <td className="px-4 py-2.5 text-right font-mono text-slate-900 tabular-nums">
                      1:{posA.effectiveLeverage.toFixed(1)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-slate-900 tabular-nums">
                      1:{posB.effectiveLeverage.toFixed(1)}
                    </td>
                    <td className="px-5 py-2.5 text-right font-mono text-xs text-slate-500 tabular-nums">
                      {formatMoney(posB.usedMarginAccount - posA.usedMarginAccount, config.currency)} more margin
                    </td>
                  </tr>

                  <tr className="hover:bg-slate-50/60">
                    <td className="px-5 py-2.5 text-slate-700 font-medium">Required Used Margin</td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold text-slate-900 tabular-nums">
                      {formatMoney(posA.usedMarginAccount, config.currency)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold text-slate-900 tabular-nums">
                      {formatMoney(posB.usedMarginAccount, config.currency)}
                    </td>
                    <td className="px-5 py-2.5 text-right font-mono text-xs text-slate-500 tabular-nums">
                      {formatMoney(posB.usedMarginAccount - posA.usedMarginAccount, config.currency)}
                    </td>
                  </tr>

                  <tr className="hover:bg-slate-50/60">
                    <td className="px-5 py-2.5 text-slate-700 font-medium">
                      Free Margin Buffer {config.includeSpreadInBuffer ? '(After Spread)' : '(Gross)'}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold text-emerald-700 tabular-nums">
                      {formatMoney(posA.freeMarginEffectiveAccount, config.currency)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold text-amber-700 tabular-nums">
                      {formatMoney(posB.freeMarginEffectiveAccount, config.currency)}
                    </td>
                    <td className="px-5 py-2.5 text-right font-mono text-xs text-slate-600 tabular-nums">
                      {formatMoney(posA.freeMarginEffectiveAccount - posB.freeMarginEffectiveAccount, config.currency)} extra cushion
                    </td>
                  </tr>

                  <tr className="hover:bg-slate-50/60">
                    <td className="px-5 py-2.5 text-slate-700 font-medium">Immediate Spread Cost (${config.spreadUsd.toFixed(2)}/oz)</td>
                    <td className="px-4 py-2.5 text-right font-mono text-slate-900 tabular-nums">
                      -{formatMoney(posA.spreadCostAccount, config.currency)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-slate-900 tabular-nums">
                      -{formatMoney(posB.spreadCostAccount, config.currency)}
                    </td>
                    <td className="px-5 py-2.5 text-right font-mono text-xs text-slate-500 tabular-nums">
                      {formatMoney(posB.spreadCostAccount - posA.spreadCostAccount, config.currency)} Day-0 drag
                    </td>
                  </tr>

                  <tr className="hover:bg-slate-50/60">
                    <td className="px-5 py-2.5 text-slate-700 font-medium">
                      Value per $1.00 / Pip ($0.10) / Point ($0.01)
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs text-slate-900 tabular-nums">
                      {formatMoney(posA.valuePer1MoveAccount, config.currency)} / {formatMoney(posA.valuePerPipAccount, config.currency)} / {formatMoney(posA.valuePerPointAccount, config.currency)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs text-slate-900 tabular-nums">
                      {formatMoney(posB.valuePer1MoveAccount, config.currency)} / {formatMoney(posB.valuePerPipAccount, config.currency)} / {formatMoney(posB.valuePerPointAccount, config.currency)}
                    </td>
                    <td className="px-5 py-2.5 text-right font-mono text-xs text-slate-500 tabular-nums">
                      {(posB.valuePer1MoveAccount / posA.valuePer1MoveAccount).toFixed(1)}x P&amp;L speed
                    </td>
                  </tr>

                  <tr className="bg-amber-50/40 hover:bg-amber-50/70">
                    <td className="px-5 py-3 font-semibold text-slate-900">
                      {config.marginCallPercent}% Margin Call Price &amp; Move
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      <div className="font-bold text-slate-900">
                        {posA.insufficientMargin ? 'N/A' : formatUsd(posA.marginCall.triggerPriceUsd)}
                      </div>
                      <div className="text-xs text-slate-600">
                        {posA.insufficientMargin
                          ? 'Insufficient Margin'
                          : `$${posA.marginCall.dollarMove.toFixed(2)} (${posA.marginCall.standardPips.toFixed(1)} pips · ${posA.marginCall.points.toFixed(0)} pts)`}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      <div className="font-bold text-amber-800">
                        {posB.insufficientMargin ? 'N/A' : formatUsd(posB.marginCall.triggerPriceUsd)}
                      </div>
                      <div className="text-xs text-amber-800">
                        {posB.insufficientMargin
                          ? 'Insufficient Margin'
                          : `$${posB.marginCall.dollarMove.toFixed(2)} (${posB.marginCall.standardPips.toFixed(1)} pips · ${posB.marginCall.points.toFixed(0)} pts)`}
                      </div>
                    </td>
                    <td className="px-5 py-3 text-right font-mono text-xs font-semibold text-slate-700 tabular-nums">
                      {!posA.insufficientMargin && !posB.insufficientMargin
                        ? `+${(posA.marginCall.standardPips - posB.marginCall.standardPips).toFixed(1)} pips`
                        : '—'}
                    </td>
                  </tr>

                  <tr className="bg-red-50/40 hover:bg-red-50/70">
                    <td className="px-5 py-3 font-semibold text-slate-900">
                      {config.stopOutPercent}% Automatic Stop-Out Price
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      <div className="font-bold text-slate-900">
                        {posA.insufficientMargin ? 'N/A' : formatUsd(posA.stopOut.triggerPriceUsd)}
                      </div>
                      <div className="text-xs text-slate-600">
                        {posA.insufficientMargin
                          ? 'Insufficient Margin'
                          : `$${posA.stopOut.dollarMove.toFixed(2)} (${posA.stopOut.standardPips.toFixed(1)} pips · -${posA.stopOut.percentMove.toFixed(2)}%)`}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      <div className="font-bold text-red-700">
                        {posB.insufficientMargin ? 'N/A' : formatUsd(posB.stopOut.triggerPriceUsd)}
                      </div>
                      <div className="text-xs text-red-700">
                        {posB.insufficientMargin
                          ? 'Insufficient Margin'
                          : `$${posB.stopOut.dollarMove.toFixed(2)} (${posB.stopOut.standardPips.toFixed(1)} pips · -${posB.stopOut.percentMove.toFixed(2)}%)`}
                      </div>
                    </td>
                    <td className="px-5 py-3 text-right font-mono text-xs font-semibold text-slate-700 tabular-nums">
                      {!posA.insufficientMargin && !posB.insufficientMargin
                        ? `+$${(posA.stopOut.dollarMove - posB.stopOut.dollarMove).toFixed(2)}/oz`
                        : '—'}
                    </td>
                  </tr>

                  <tr className="hover:bg-slate-50/60">
                    <td className="px-5 py-2.5 font-medium text-slate-700">0% Total Account Wipeout</td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs text-slate-900 tabular-nums">
                      {formatUsd(posA.wipeout.triggerPriceUsd)} (${posA.wipeout.dollarMove.toFixed(2)} / -{posA.wipeout.percentMove.toFixed(2)}%)
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs text-slate-900 tabular-nums">
                      {formatUsd(posB.wipeout.triggerPriceUsd)} (${posB.wipeout.dollarMove.toFixed(2)} / -{posB.wipeout.percentMove.toFixed(2)}%)
                    </td>
                    <td className="px-5 py-2.5 text-right font-mono text-xs text-slate-500 tabular-nums">
                      +${(posA.wipeout.dollarMove - posB.wipeout.dollarMove).toFixed(2)}/oz
                    </td>
                  </tr>

                  <tr className="hover:bg-slate-50/60">
                    <td className="px-5 py-2.5 font-medium text-slate-700">
                      Planned SL Risk (${config.targetStopLossDollars.toFixed(1)}/oz) / R:R
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs text-slate-900 tabular-nums">
                      -{formatMoney(posA.stopLossRiskAccount, config.currency)} ({posA.stopLossRiskPct.toFixed(1)}%) · {posA.riskRewardRatio.toFixed(2)}R
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs text-slate-900 tabular-nums">
                      -{formatMoney(posB.stopLossRiskAccount, config.currency)} ({posB.stopLossRiskPct.toFixed(1)}%) · {posB.riskRewardRatio.toFixed(2)}R
                    </td>
                    <td className="px-5 py-2.5 text-right font-mono text-xs text-slate-500 tabular-nums">
                      SL @ {formatUsd(posA.stopLossPriceUsd)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
