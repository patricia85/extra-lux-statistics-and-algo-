import { useEffect, useMemo, useRef, useState } from 'react';
import type { CalculatorConfig, GoldMarketData, LadderLevel, PositionBreakdown } from '../types/gold';
import { formatUsd } from '../utils/goldCalculations';

interface GoldKeyLevelsChartProps {
  market: GoldMarketData | null;
  config: CalculatorConfig;
  posA: PositionBreakdown;
  posB: PositionBreakdown;
  ladder: LadderLevel[];
}

type ChartSource = 'yahoo' | 'tradingview';
type YahooZoom = 'focus' | 'full';
type TvSymbol = 'COMEX:GC1!' | 'OANDA:XAUUSD';

function TradingViewWidget({ symbol }: { symbol: TvSymbol }) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    el.innerHTML = '';

    const widgetHost = document.createElement('div');
    widgetHost.className = 'tradingview-widget-container__widget h-full w-full';
    el.appendChild(widgetHost);

    const script = document.createElement('script');
    script.src = 'https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js';
    script.type = 'text/javascript';
    script.async = true;
    script.innerHTML = JSON.stringify({
      autosize: true,
      symbol,
      interval: '60',
      timezone: 'Etc/UTC',
      theme: 'light',
      style: '1',
      locale: 'en',
      allow_symbol_change: true,
      calendar: false,
      support_host: 'https://www.tradingview.com',
    });
    el.appendChild(script);

    return () => {
      el.innerHTML = '';
    };
  }, [symbol]);

  return (
    <div className="relative h-[430px] w-full overflow-hidden rounded-lg border border-slate-200 bg-white">
      <div ref={containerRef} className="tradingview-widget-container h-full w-full" />
    </div>
  );
}

export function GoldKeyLevelsChart({
  market,
  config,
  posA,
  posB,
  ladder,
}: GoldKeyLevelsChartProps) {
  const [chartSource, setChartSource] = useState<ChartSource>('yahoo');
  const [yahooZoom, setYahooZoom] = useState<YahooZoom>('focus');
  const [tvSymbol, setTvSymbol] = useState<TvSymbol>('OANDA:XAUUSD');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const bars = useMemo(() => {
    if (market?.hourlyBars && market.hourlyBars.length > 0) {
      return market.hourlyBars.slice(-120);
    }
    return [];
  }, [market]);

  const { minY, maxY } = useMemo(() => {
    const keyPrices = [config.entryPriceUsd];
    if (!posA.insufficientMargin) {
      keyPrices.push(posA.marginCall.triggerPriceUsd, posA.stopOut.triggerPriceUsd);
    }
    if (!posB.insufficientMargin) {
      keyPrices.push(posB.marginCall.triggerPriceUsd, posB.stopOut.triggerPriceUsd);
    }
    if (market) {
      keyPrices.push(market.keyLevels.r1, market.keyLevels.s1);
    }

    if (yahooZoom === 'focus') {
      const span = Math.max(
        40,
        posA.insufficientMargin ? 80 : posA.stopOut.dollarMove * 1.25,
        market?.keyLevels.atr14Daily ?? 50
      );
      const low = config.entryPriceUsd - span;
      const high = config.entryPriceUsd + span;
      return { minY: low, maxY: high };
    }

    const barPrices = bars.flatMap((b) => [b.high, b.low]);
    const all = [...keyPrices, ...barPrices];
    const lo = Math.min(...all);
    const hi = Math.max(...all);
    const pad = Math.max((hi - lo) * 0.08, 12);
    return { minY: lo - pad, maxY: hi + pad };
  }, [bars, config.entryPriceUsd, market, posA, posB, yahooZoom]);

  const chartWidth = 820;
  const chartHeight = 410;
  const padLeft = 16;
  const padRight = 92;
  const padTop = 20;
  const padBottom = 30;
  const plotW = chartWidth - padLeft - padRight;
  const plotH = chartHeight - padTop - padBottom;

  const priceToY = (p: number) => {
    const ratio = (maxY - p) / Math.max(maxY - minY, 0.01);
    return padTop + ratio * plotH;
  };

  const overlayLines = useMemo(() => {
    const items: Array<{
      id: string;
      label: string;
      price: number;
      color: string;
      dash?: string;
    }> = [];

    if (market) {
      items.push(
        { id: 'r1', label: `R1 ${formatUsd(market.keyLevels.r1)}`, price: market.keyLevels.r1, color: '#64748b', dash: '3 4' },
        { id: 'pp', label: `Pivot ${formatUsd(market.keyLevels.pivot)}`, price: market.keyLevels.pivot, color: '#94a3b8', dash: '2 4' },
        { id: 's1', label: `S1 ${formatUsd(market.keyLevels.s1)}`, price: market.keyLevels.s1, color: '#64748b', dash: '3 4' }
      );
    }

    items.push({
      id: 'entry',
      label: `Entry ${formatUsd(config.entryPriceUsd)}`,
      price: config.entryPriceUsd,
      color: '#0f172a',
    });

    if (!posB.insufficientMargin) {
      items.push(
        {
          id: 'posB-mc',
          label: `Pos B (${posB.lotSize.toFixed(2)}) MC ${formatUsd(posB.marginCall.triggerPriceUsd)}`,
          price: posB.marginCall.triggerPriceUsd,
          color: '#d97706',
          dash: '4 3',
        },
        {
          id: 'posB-so',
          label: `Pos B SO ${formatUsd(posB.stopOut.triggerPriceUsd)}`,
          price: posB.stopOut.triggerPriceUsd,
          color: '#dc2626',
          dash: '5 3',
        }
      );
    }

    if (!posA.insufficientMargin) {
      items.push(
        {
          id: 'posA-mc',
          label: `Pos A (${posA.lotSize.toFixed(2)}) MC ${formatUsd(posA.marginCall.triggerPriceUsd)}`,
          price: posA.marginCall.triggerPriceUsd,
          color: '#059669',
          dash: '4 3',
        },
        {
          id: 'posA-so',
          label: `Pos A SO ${formatUsd(posA.stopOut.triggerPriceUsd)}`,
          price: posA.stopOut.triggerPriceUsd,
          color: '#047857',
          dash: '2 2',
        }
      );
    }

    return items.filter((l) => l.price >= minY && l.price <= maxY);
  }, [config.entryPriceUsd, market, maxY, minY, posA, posB]);

  const hoveredBar = hoveredIdx !== null ? bars[hoveredIdx] : bars[bars.length - 1];

  return (
    <section id="key-levels" className="mx-auto max-w-[1440px] px-6 py-4">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
        {/* Left 8 Columns: Market Chart */}
        <div className="lg:col-span-8 flex flex-col rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Gold Market Data &amp; Position Key Levels Map
              </h2>
              <p className="text-xs text-slate-500">
                See where each position&apos;s Margin Call and Stop-Out sit relative to COMEX Gold candlesticks and Pivot levels.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setChartSource('yahoo')}
                  className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                    chartSource === 'yahoo'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Yahoo Finance Overlay
                </button>
                <button
                  type="button"
                  onClick={() => setChartSource('tradingview')}
                  className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                    chartSource === 'tradingview'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  TradingView Live Chart
                </button>
              </div>

              {chartSource === 'yahoo' ? (
                <div className="inline-flex rounded-lg bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => setYahooZoom('focus')}
                    className={`whitespace-nowrap shrink-0 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                      yahooZoom === 'focus'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Zoom Around Entry
                  </button>
                  <button
                    type="button"
                    onClick={() => setYahooZoom('full')}
                    className={`whitespace-nowrap shrink-0 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                      yahooZoom === 'full'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    5-Day Full Range
                  </button>
                </div>
              ) : (
                <div className="inline-flex rounded-lg bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => setTvSymbol('OANDA:XAUUSD')}
                    className={`whitespace-nowrap shrink-0 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                      tvSymbol === 'OANDA:XAUUSD'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    XAU/USD
                  </button>
                  <button
                    type="button"
                    onClick={() => setTvSymbol('COMEX:GC1!')}
                    className={`whitespace-nowrap shrink-0 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                      tvSymbol === 'COMEX:GC1!'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    COMEX GC1!
                  </button>
                </div>
              )}
            </div>
          </div>

          {chartSource === 'tradingview' ? (
            <div className="mt-4 space-y-2">
              <TradingViewWidget symbol={tvSymbol} />
              <p className="text-xs text-slate-500">
                TradingView live chart for {tvSymbol}. Switch back to Yahoo Finance Overlay to see your exact Margin Call and Stop-Out lines plotted across the live candlesticks.
              </p>
            </div>
          ) : (
            <div className="mt-4 flex flex-1 flex-col justify-between space-y-3">
              {/* Bar readout bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums">
                  {hoveredBar ? (
                    <>
                      <span className="font-sans font-medium text-slate-500">
                        {new Date(hoveredBar.time).toLocaleString([], {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                      <span>O {formatUsd(hoveredBar.open)}</span>
                      <span>H {formatUsd(hoveredBar.high)}</span>
                      <span>L {formatUsd(hoveredBar.low)}</span>
                      <span className="font-semibold text-slate-900">C {formatUsd(hoveredBar.close)}</span>
                    </>
                  ) : (
                    <span>Loading hourly GC=F candlestick history</span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-4 text-[11px] font-medium text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-0.5 w-3 bg-slate-900 inline-block" /> Entry
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-0.5 w-3 bg-red-600 inline-block" /> Pos B Stop-Out
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-0.5 w-3 bg-emerald-700 inline-block" /> Pos A Stop-Out
                  </span>
                </div>
              </div>

              {/* SVG Interactive Chart */}
              <div className="relative w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-50/50">
                <svg
                  viewBox={`0 0 ${chartWidth} ${chartHeight}`}
                  className="h-[360px] w-full select-none"
                  onMouseLeave={() => setHoveredIdx(null)}
                >
                  {/* Gridlines */}
                  {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                    const y = padTop + t * plotH;
                    const price = maxY - t * (maxY - minY);
                    return (
                      <g key={t}>
                        <line
                          x1={padLeft}
                          y1={y}
                          x2={chartWidth - padRight}
                          y2={y}
                          stroke="#e2e8f0"
                          strokeWidth="1"
                        />
                        <text
                          x={chartWidth - padRight + 8}
                          y={y + 4}
                          fontSize="10"
                          fontFamily="JetBrains Mono, monospace"
                          fill="#64748b"
                        >
                          ${price.toFixed(0)}
                        </text>
                      </g>
                    );
                  })}

                  {/* Survival Corridor shading between Entry and Pos B Stop-Out */}
                  {!posB.insufficientMargin && (
                    <rect
                      x={padLeft}
                      y={Math.min(
                        priceToY(config.entryPriceUsd),
                        priceToY(posB.stopOut.triggerPriceUsd)
                      )}
                      width={plotW}
                      height={Math.max(
                        2,
                        Math.abs(
                          priceToY(posB.stopOut.triggerPriceUsd) - priceToY(config.entryPriceUsd)
                        )
                      )}
                      fill="rgba(220, 38, 38, 0.08)"
                    />
                  )}

                  {/* Candlesticks from Yahoo Finance 1h bars */}
                  {bars.length > 0 &&
                    bars.map((bar, i) => {
                      const step = plotW / bars.length;
                      const cx = padLeft + i * step + step / 2;
                      const candleW = Math.max(2, Math.min(7, step * 0.6));
                      const yHigh = priceToY(bar.high);
                      const yLow = priceToY(bar.low);
                      const yOpen = priceToY(bar.open);
                      const yClose = priceToY(bar.close);
                      const isGreen = bar.close >= bar.open;
                      const bodyTop = Math.min(yOpen, yClose);
                      const bodyH = Math.max(1.5, Math.abs(yClose - yOpen));

                      // Clip inside plot area visually
                      if (yLow < padTop - 20 || yHigh > chartHeight - padBottom + 20) {
                        return null;
                      }

                      return (
                        <g
                          key={bar.time}
                          onMouseEnter={() => setHoveredIdx(i)}
                          className="cursor-crosshair"
                        >
                          <line
                            x1={cx}
                            y1={Math.max(padTop, Math.min(chartHeight - padBottom, yHigh))}
                            x2={cx}
                            y2={Math.max(padTop, Math.min(chartHeight - padBottom, yLow))}
                            stroke={isGreen ? '#15803d' : '#b91c1c'}
                            strokeWidth="1.2"
                            opacity={hoveredIdx === i ? 1 : 0.85}
                          />
                          <rect
                            x={cx - candleW / 2}
                            y={Math.max(padTop, Math.min(chartHeight - padBottom, bodyTop))}
                            width={candleW}
                            height={bodyH}
                            fill={isGreen ? '#16a34a' : '#dc2626'}
                            opacity={hoveredIdx === i ? 1 : 0.85}
                            rx="0.5"
                          />
                          <rect
                            x={padLeft + i * step}
                            y={padTop}
                            width={step}
                            height={plotH}
                            fill="transparent"
                          />
                        </g>
                      );
                    })}

                  {/* Overlay Horizontal Key Level Lines */}
                  {overlayLines.map((line) => {
                    const y = priceToY(line.price);
                    return (
                      <g key={line.id}>
                        <line
                          x1={padLeft}
                          y1={y}
                          x2={chartWidth - padRight}
                          y2={y}
                          stroke={line.color}
                          strokeWidth={line.id === 'entry' ? '1.8' : '1.3'}
                          strokeDasharray={line.dash}
                        />
                        <rect
                          x={padLeft + 6}
                          y={y - 14}
                          width={Math.min(220, line.label.length * 6.3 + 10)}
                          height={15}
                          rx="3"
                          fill="rgba(255,255,255,0.9)"
                        />
                        <text
                          x={padLeft + 10}
                          y={y - 3}
                          fontSize="10"
                          fontWeight="600"
                          fontFamily="JetBrains Mono, monospace"
                          fill={line.color}
                        >
                          {line.label}
                        </text>
                      </g>
                    );
                  })}

                  {/* Hovered vertical line */}
                  {hoveredIdx !== null && bars.length > 0 && (
                    <line
                      x1={padLeft + hoveredIdx * (plotW / bars.length) + plotW / bars.length / 2}
                      y1={padTop}
                      x2={padLeft + hoveredIdx * (plotW / bars.length) + plotW / bars.length / 2}
                      y2={chartHeight - padBottom}
                      stroke="#94a3b8"
                      strokeWidth="1"
                      strokeDasharray="2 2"
                    />
                  )}
                </svg>
              </div>
            </div>
          )}
        </div>

        {/* Right 4 Columns: Unified Key Levels Ladder */}
        <div className="lg:col-span-4 flex flex-col rounded-xl border border-slate-200 bg-white p-5">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-base font-bold text-slate-900">Unified Gold Key Levels Ladder</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Market pivots and position liquidation triggers ranked from high to low.
            </p>
          </div>

          <div className="mt-3 flex-1 divide-y divide-slate-100 overflow-y-auto max-h-[430px] pr-1">
            {ladder.map((item) => {
              const dist = item.priceUsd - config.entryPriceUsd;
              const styleMap: Record<LadderLevel['category'], string> = {
                'market-resistance': 'text-slate-700',
                entry: 'text-slate-900 font-bold bg-slate-50 -mx-2 px-2 rounded',
                'market-support': 'text-slate-700',
                posB: 'text-red-700 bg-red-50/50 -mx-2 px-2 rounded',
                posA: 'text-emerald-800 bg-emerald-50/50 -mx-2 px-2 rounded',
                target: 'text-amber-800',
              };

              return (
                <div
                  key={item.id}
                  className={`flex items-center justify-between gap-3 py-2.5 text-xs ${styleMap[item.category]}`}
                >
                  <div className="min-w-0">
                    <div className="font-semibold truncate">{item.label}</div>
                    <div className="text-[11px] text-slate-500 truncate">{item.detail}</div>
                  </div>
                  <div className="text-right font-mono shrink-0 tabular-nums">
                    <div className="font-bold">{formatUsd(item.priceUsd)}</div>
                    <div className="text-[11px] text-slate-500">
                      {dist === 0 ? 'Entry' : `${dist > 0 ? '+' : ''}${dist.toFixed(2)}`}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
