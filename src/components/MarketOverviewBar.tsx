import { AlertTriangle, TrendingDown, TrendingUp } from 'lucide-react';
import type { GoldMarketData, PriceMode } from '../types/gold';
import { WORKED_EXAMPLE_GOLD_PRICE, formatUsd } from '../utils/goldCalculations';

interface MarketOverviewBarProps {
  market: GoldMarketData | null;
  loading: boolean;
  error: string | null;
  priceMode: PriceMode;
  customEntryPrice: number;
  onChangePriceMode: (mode: PriceMode) => void;
  onChangeCustomPrice: (price: number) => void;
}

export function MarketOverviewBar({
  market,
  loading,
  error,
  priceMode,
  customEntryPrice,
  onChangePriceMode,
  onChangeCustomPrice,
}: MarketOverviewBarProps) {
  const isUp = (market?.change ?? 0) >= 0;

  return (
    <section
      id="top"
      className="border-b border-slate-200 bg-white"
    >
      <div className="mx-auto max-w-[1440px] px-6 py-6">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500">
              <span>{market ? market.source : 'Yahoo Finance (COMEX Gold GC=F)'}</span>
              <span aria-hidden="true">·</span>
              <span>1 Standard Lot = 100 troy oz</span>
              <span aria-hidden="true">·</span>
              <span>
                {market
                  ? `Updated ${new Date(market.fetchedAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}`
                  : 'Connecting to feed'}
              </span>
            </div>

            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl [text-wrap:balance]">
              Gold Position Sizing &amp; Key Levels Workbench
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-slate-600">
              Compare margin call, stop-out, and pip survival distances between micro and multi-micro positions directly against live COMEX Gold support, resistance, and ATR volatility.
            </p>
          </div>

          <div className="flex flex-col items-start gap-2 lg:items-end">
            <span className="text-xs font-medium text-slate-500">Entry Price Baseline</span>
            <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => onChangePriceMode('live')}
                className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  priceMode === 'live'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Live Yahoo {market ? formatUsd(market.price) : ''}
              </button>
              <button
                type="button"
                onClick={() => onChangePriceMode('example')}
                className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  priceMode === 'example'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Worked Example ({formatUsd(WORKED_EXAMPLE_GOLD_PRICE)})
              </button>
              <button
                type="button"
                onClick={() => onChangePriceMode('custom')}
                className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  priceMode === 'custom'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Custom Price
              </button>
            </div>

            {priceMode === 'custom' && (
              <div className="flex items-center gap-2 pt-1">
                <label htmlFor="custom-gold-price" className="text-xs font-medium text-slate-600">
                  Entry ($/oz):
                </label>
                <input
                  id="custom-gold-price"
                  type="number"
                  step="0.10"
                  min="100"
                  value={customEntryPrice}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    if (Number.isFinite(v) && v > 0) onChangeCustomPrice(v);
                  }}
                  className="w-32 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-sm font-semibold text-slate-900 tabular-nums focus:border-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-600/20"
                />
              </div>
            )}
          </div>
        </div>

        {error && !market && (
          <div className="mt-5 flex items-center gap-2.5 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
            <span>
              Live Yahoo Finance feed could not be reached ({error}). Using baseline $3,517.30/oz for calculations until connection restores.
            </span>
          </div>
        )}

        <div className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 sm:grid-cols-3 lg:grid-cols-6">
          <div className="bg-white px-4 py-3.5">
            <div className="text-xs font-medium text-slate-500">Live Gold (GC=F)</div>
            {loading && !market ? (
              <div className="mt-1.5 h-6 w-24 animate-pulse rounded bg-slate-100" />
            ) : (
              <div className="mt-1 flex items-baseline gap-2">
                <span className="font-mono text-lg font-bold text-slate-900 tabular-nums">
                  {formatUsd(market?.price ?? WORKED_EXAMPLE_GOLD_PRICE)}
                </span>
              </div>
            )}
          </div>

          <div className="bg-white px-4 py-3.5">
            <div className="text-xs font-medium text-slate-500">Session Change</div>
            {loading && !market ? (
              <div className="mt-1.5 h-6 w-24 animate-pulse rounded bg-slate-100" />
            ) : (
              <div
                className={`mt-1 flex items-center gap-1 font-mono text-base font-semibold tabular-nums ${
                  isUp ? 'text-emerald-700' : 'text-red-700'
                }`}
              >
                {isUp ? (
                  <TrendingUp className="h-4 w-4 shrink-0" />
                ) : (
                  <TrendingDown className="h-4 w-4 shrink-0" />
                )}
                <span>
                  {isUp ? '+' : ''}
                  {formatUsd(market?.change ?? 0)} ({isUp ? '+' : ''}
                  {(market?.changePercent ?? 0).toFixed(2)}%)
                </span>
              </div>
            )}
          </div>

          <div className="bg-white px-4 py-3.5">
            <div className="text-xs font-medium text-slate-500">Day High / Low</div>
            {loading && !market ? (
              <div className="mt-1.5 h-6 w-28 animate-pulse rounded bg-slate-100" />
            ) : (
              <div className="mt-1 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                {formatUsd(market?.dayHigh ?? 3638.1)} / {formatUsd(market?.dayLow ?? 3502.9)}
              </div>
            )}
          </div>

          <div className="bg-white px-4 py-3.5">
            <div className="text-xs font-medium text-slate-500">Prev Close / Open</div>
            {loading && !market ? (
              <div className="mt-1.5 h-6 w-28 animate-pulse rounded bg-slate-100" />
            ) : (
              <div className="mt-1 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                {formatUsd(market?.previousClose ?? 3685.5)} / {formatUsd(market?.open ?? 3633.8)}
              </div>
            )}
          </div>

          <div className="bg-white px-4 py-3.5">
            <div className="text-xs font-medium text-slate-500">14-Hour ATR (Noise)</div>
            {loading && !market ? (
              <div className="mt-1.5 h-6 w-20 animate-pulse rounded bg-slate-100" />
            ) : (
              <div className="mt-1 font-mono text-base font-semibold text-amber-800 tabular-nums">
                {formatUsd(market?.keyLevels.atr14Hourly ?? 9.5)}/oz
              </div>
            )}
          </div>

          <div className="bg-white px-4 py-3.5">
            <div className="text-xs font-medium text-slate-500">14-Day ATR (Swing)</div>
            {loading && !market ? (
              <div className="mt-1.5 h-6 w-20 animate-pulse rounded bg-slate-100" />
            ) : (
              <div className="mt-1 font-mono text-base font-semibold text-slate-900 tabular-nums">
                {formatUsd(market?.keyLevels.atr14Daily ?? 48.0)}/oz
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
