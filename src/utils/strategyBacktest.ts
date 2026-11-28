import type { CalculatorConfig, GoldMarketData, OhlcBar } from '../types/gold';
import type {
  EquityPoint,
  ExitReason,
  NeuraLibAgentConfig,
  NeuraLibAgentReport,
  PositionBacktestSummary,
  SimulatedTrade,
  StrategyDirectionBias,
  StrategyTestResult,
  TradingStrategySpec,
} from '../types/strategy';
import { OUNCES_PER_STANDARD_LOT } from './goldCalculations';
import { DEFAULT_NEURALIB_CONFIG, runNeuraLibAgent } from './neuraLibAgent';

export const MARKET_STRATEGIES: TradingStrategySpec[] = [
  {
    id: 'neuralib-ai-trend-pro',
    name: 'AI Trend Detector PRO | NeuraLib Agent',
    category: 'Neural Network Agent',
    timeframe: '1h',
    regime: 'Adaptive MLP · 3-Class Softmax Classifier',
    summary:
      'On-bar 2-layer ReLU neural network (AdamW + Z-score window) trained on 20-step Adaptive MA return, slope, and distance features to predict Bull/Neutral/Bear probabilities.',
    entryRule:
      'Buy on confirmed oversold crossover/pivot rotation (oscillator ≤ 18); Short on overbought rotation (oscillator ≥ 65).',
    exitRule:
      'Stop-Loss at 1.1× 14h ATR; Take-Profit at 2.3× 14h ATR or 8-hour prediction horizon exit.',
    slAtrMultiplier: 1.1,
    tpAtrMultiplier: 2.3,
    maxHoldBars: 12,
    recommendedMaxEffectiveLeverage: 25,
  },
  {
    id: 'london-ny-breakout',
    name: 'London / NY Session Range Breakout',
    category: 'Intraday Momentum',
    timeframe: '1h',
    regime: 'Trending & High-Liquidity Open',
    summary:
      'Captures directional expansion when Gold breaks above or below the preceding 6-hour consolidation high/low during active COMEX/London overlap.',
    entryRule:
      'Buy on close above trailing 6-bar High (Short below 6-bar Low) with positive directional bar close.',
    exitRule:
      'Stop-Loss at 1.0× 14h ATR; Take-Profit at 2.2× 14h ATR (2.2R) or 12-hour time stop.',
    slAtrMultiplier: 1.0,
    tpAtrMultiplier: 2.2,
    maxHoldBars: 12,
    recommendedMaxEffectiveLeverage: 25,
  },
  {
    id: 'pivot-mean-reversion',
    name: 'Floor Pivot & Band Mean Reversion',
    category: 'Mean Reversion',
    timeframe: '1h',
    regime: 'Range-Bound & Post-Spike Pullbacks',
    summary:
      'Fades overextended hourly stretches away from the rolling 20-hour mean (≥ 1.1× ATR), targeting reversion back toward session equilibrium.',
    entryRule:
      'Buy when price stretches ≥ 1.1× 14h ATR below 20h SMA and closes bullish; Short when stretched ≥ 1.1× ATR above 20h SMA.',
    exitRule:
      'Stop-Loss at 1.1× 14h ATR; Take-Profit at 1.8× 14h ATR toward mean equilibrium.',
    slAtrMultiplier: 1.1,
    tpAtrMultiplier: 1.8,
    maxHoldBars: 10,
    recommendedMaxEffectiveLeverage: 20,
  },
  {
    id: 'sma-trend-pullback',
    name: 'Moving Average Pullback Continuation',
    category: 'Trend Following',
    timeframe: '1h',
    regime: 'Sustained Intraday Trend',
    summary:
      'Follows the dominant 20-hour SMA slope, buying shallow dips back toward the moving average rather than chasing breakouts.',
    entryRule:
      'When 20h SMA slopes upward and price dips to touch/reclaim the 20h SMA with a bullish candle, enter Long (inverse for Short).',
    exitRule:
      'Stop-Loss at 1.2× 14h ATR below pullback; Take-Profit at 2.5× 14h ATR.',
    slAtrMultiplier: 1.2,
    tpAtrMultiplier: 2.5,
    maxHoldBars: 16,
    recommendedMaxEffectiveLeverage: 20,
  },
  {
    id: 'atr-momentum-expansion',
    name: 'ATR Volatility Expansion Impulse',
    category: 'Volatility Breakout',
    timeframe: '1h',
    regime: 'Macro Catalyst & Impulse Waves',
    summary:
      'Enters immediately following an institutional impulse candle whose true range exceeds 1.25× 14h ATR, riding follow-through momentum.',
    entryRule:
      'Enter in candle direction after an hourly bar closes in its top/bottom 25% with range > 1.25× 14h ATR.',
    exitRule:
      'Stop-Loss at 1.0× 14h ATR; Take-Profit at 2.0× 14h ATR.',
    slAtrMultiplier: 1.0,
    tpAtrMultiplier: 2.0,
    maxHoldBars: 8,
    recommendedMaxEffectiveLeverage: 25,
  },
  {
    id: 'liquidity-sweep-reversal',
    name: 'Session Sweep & Reclaim Reversal',
    category: 'Liquidity / Stop-Hunt',
    timeframe: '1h',
    regime: 'False Breakouts Around Key Levels',
    summary:
      'Waits for Gold to wick beyond the 8-hour high/low to clear retail stops, then enters on the immediate close back inside the prior range.',
    entryRule:
      'Buy when candle wicks below 8-bar Low but closes back above it; Short when candle wicks above 8-bar High and closes back inside.',
    exitRule:
      'Tight structural Stop-Loss at 0.85× 14h ATR; asymmetric 2.4× 14h ATR target.',
    slAtrMultiplier: 0.85,
    tpAtrMultiplier: 2.4,
    maxHoldBars: 12,
    recommendedMaxEffectiveLeverage: 30,
  },
  {
    id: 'core-swing-trend',
    name: 'Daily Swing Trend Rider (Low Leverage)',
    category: 'Multi-Day Swing',
    timeframe: '1d',
    regime: 'Macro Gold Cycle (Daily Bars)',
    summary:
      'Trades multi-day Gold directional swings on daily candles using 10-day SMA alignment and full daily-ATR risk buffers.',
    entryRule:
      'Buy daily closes above 10-day SMA after a 2-bar pullback; Short daily closes below 10-day SMA after a bounce.',
    exitRule:
      'Wide Stop-Loss at 1.0× 14-Day ATR; Take-Profit at 2.2× 14-Day ATR.',
    slAtrMultiplier: 1.0,
    tpAtrMultiplier: 2.2,
    maxHoldBars: 10,
    recommendedMaxEffectiveLeverage: 10,
  },
];

function computeRollingSma(bars: OhlcBar[], endIdx: number, period: number): number {
  const start = Math.max(0, endIdx - period + 1);
  let sum = 0;
  let count = 0;
  for (let i = start; i <= endIdx; i += 1) {
    sum += bars[i].close;
    count += 1;
  }
  return count > 0 ? sum / count : bars[endIdx].close;
}

function computeRollingAtr(bars: OhlcBar[], endIdx: number, period: number): number {
  const start = Math.max(1, endIdx - period + 1);
  let sum = 0;
  let count = 0;
  for (let i = start; i <= endIdx; i += 1) {
    const curr = bars[i];
    const prevClose = bars[i - 1].close;
    const tr = Math.max(
      curr.high - curr.low,
      Math.abs(curr.high - prevClose),
      Math.abs(curr.low - prevClose)
    );
    sum += tr;
    count += 1;
  }
  return count > 0 ? sum / count : Math.max(bars[endIdx].high - bars[endIdx].low, 5);
}

function detectSignalAtBar(
  strategy: TradingStrategySpec,
  bars: OhlcBar[],
  i: number,
  bias: StrategyDirectionBias,
  neuraLibReport?: NeuraLibAgentReport
): 'long' | 'short' | null {
  let signal: 'long' | 'short' | null = null;

  if (strategy.id === 'neuralib-ai-trend-pro') {
    const pt = neuraLibReport?.points[i];
    if (!pt || !pt.modelReady) return null;
    if (pt.buySignal && !pt.sellSignal) signal = 'long';
    else if (pt.sellSignal && !pt.buySignal) signal = 'short';
    else if (pt.buySignal && pt.sellSignal) {
      signal = (pt.pBull ?? 0) >= (pt.pBear ?? 0) ? 'long' : 'short';
    }
    if (!signal) return null;
    if (bias === 'long' && signal !== 'long') return null;
    if (bias === 'short' && signal !== 'short') return null;
    return signal;
  }

  if (i < 10) return null;
  const curr = bars[i];
  const prev = bars[i - 1];
  const atr = computeRollingAtr(bars, i, 14);
  const sma20 = computeRollingSma(bars, i, Math.min(20, i + 1));
  const smaPrev = computeRollingSma(bars, Math.max(0, i - 3), Math.min(20, i - 2));

  switch (strategy.id) {
    case 'london-ny-breakout': {
      const lookback = bars.slice(Math.max(0, i - 6), i);
      const hi = Math.max(...lookback.map((b) => b.high));
      const lo = Math.min(...lookback.map((b) => b.low));
      if (curr.close > hi && curr.close > curr.open) signal = 'long';
      else if (curr.close < lo && curr.close < curr.open) signal = 'short';
      break;
    }
    case 'pivot-mean-reversion': {
      const dist = curr.close - sma20;
      if (dist <= -1.1 * atr && curr.close > curr.open) signal = 'long';
      else if (dist >= 1.1 * atr && curr.close < curr.open) signal = 'short';
      break;
    }
    case 'sma-trend-pullback': {
      const trendUp = sma20 > smaPrev;
      const trendDown = sma20 < smaPrev;
      if (trendUp && curr.low <= sma20 * 1.001 && curr.close > sma20 && curr.close > curr.open) {
        signal = 'long';
      } else if (trendDown && curr.high >= sma20 * 0.999 && curr.close < sma20 && curr.close < curr.open) {
        signal = 'short';
      }
      break;
    }
    case 'atr-momentum-expansion': {
      const range = curr.high - curr.low;
      if (range >= 1.25 * atr && range > 0) {
        const closePos = (curr.close - curr.low) / range;
        if (closePos >= 0.72) signal = 'long';
        else if (closePos <= 0.28) signal = 'short';
      }
      break;
    }
    case 'liquidity-sweep-reversal': {
      const lookback = bars.slice(Math.max(0, i - 8), i);
      const hi = Math.max(...lookback.map((b) => b.high));
      const lo = Math.min(...lookback.map((b) => b.low));
      if (curr.low < lo && curr.close > lo && curr.close > curr.open) signal = 'long';
      else if (curr.high > hi && curr.close < hi && curr.close < curr.open) signal = 'short';
      break;
    }
    case 'core-swing-trend': {
      const sma10 = computeRollingSma(bars, i, 10);
      if (prev.close < sma10 && curr.close > sma10 && curr.close > curr.open) signal = 'long';
      else if (prev.close > sma10 && curr.close < sma10 && curr.close < curr.open) signal = 'short';
      break;
    }
  }

  if (!signal) return null;
  if (bias === 'long' && signal !== 'long') return null;
  if (bias === 'short' && signal !== 'short') return null;
  return signal;
}

function buildFallbackSyntheticBars(anchorPrice: number, count: number, stepMs: number, stepAtr: number): OhlcBar[] {
  const bars: OhlcBar[] = [];
  let price = anchorPrice - stepAtr * 0.8;
  const now = Date.now();
  for (let i = 0; i < count; i += 1) {
    const wave = Math.sin(i * 0.45) * (stepAtr * 0.65) + Math.cos(i * 0.21) * (stepAtr * 0.4);
    const open = price;
    const close = Math.max(500, anchorPrice + wave);
    const wick = Math.abs(Math.sin(i * 1.1)) * (stepAtr * 0.45) + stepAtr * 0.2;
    const high = Math.max(open, close) + wick;
    const low = Math.min(open, close) - wick;
    bars.push({
      time: now - (count - i) * stepMs,
      open,
      high,
      low,
      close,
      volume: 10000,
    });
    price = close;
  }
  return bars;
}

function simulateSinglePosition(
  label: string,
  lotSize: number,
  strategy: TradingStrategySpec,
  bars: OhlcBar[],
  config: CalculatorConfig,
  fxRate: number,
  bias: StrategyDirectionBias,
  neuraLibReport?: NeuraLibAgentReport
): PositionBacktestSummary {
  const safeLot = Math.max(0.001, lotSize);
  const ounces = safeLot * OUNCES_PER_STANDARD_LOT;
  const valuePer1MoveAccount = ounces / (fxRate > 0 ? fxRate : 1);
  const spreadCostAccount = (ounces * Math.max(0, config.spreadUsd)) / (fxRate > 0 ? fxRate : 1);
  const leverage = Math.max(1, config.leverage);
  const stopOutFactor = Math.max(0, config.stopOutPercent) / 100;
  const marginCallFactor = Math.max(0, config.marginCallPercent) / 100;

  let equity = Math.max(0, config.balance);
  let peakEquity = equity;
  let maxDrawdownPct = 0;

  const trades: SimulatedTrade[] = [];
  const equityCurve: EquityPoint[] = bars.length > 0 ? [{ time: bars[0].time, equity, price: bars[0].close }] : [];

  let skippedInsufficientMargin = 0;
  let stopOuts = 0;
  let marginCallTouches = 0;

  let i = 10;
  while (i < bars.length - 1) {
    const signal = detectSignalAtBar(strategy, bars, i, bias, neuraLibReport);
    if (!signal) {
      equityCurve.push({ time: bars[i].time, equity, price: bars[i].close });
      i += 1;
      continue;
    }

    const entryBar = bars[i];
    const entryPrice = entryBar.close;
    const notionalAccount = (ounces * entryPrice) / (fxRate > 0 ? fxRate : 1);
    const usedMargin = notionalAccount / leverage;

    const effectiveEquityAtEntry = config.includeSpreadInBuffer ? equity - spreadCostAccount : equity;

    if (equity <= 0 || usedMargin > equity || effectiveEquityAtEntry <= usedMargin * stopOutFactor) {
      skippedInsufficientMargin += 1;
      equityCurve.push({ time: bars[i].time, equity, price: bars[i].close });
      i += 1;
      continue;
    }

    const barAtr = computeRollingAtr(bars, i, 14);
    const slDollars = Math.max(1.5, barAtr * strategy.slAtrMultiplier);
    const tpDollars = Math.max(2.0, barAtr * strategy.tpAtrMultiplier);

    const slPrice = signal === 'long' ? entryPrice - slDollars : entryPrice + slDollars;
    const tpPrice = signal === 'long' ? entryPrice + tpDollars : entryPrice - tpDollars;

    // Exact broker Stop-Out and Margin Call triggers given current equity
    const soLossAllowed = Math.max(0, effectiveEquityAtEntry - usedMargin * stopOutFactor);
    const soMoveDollars = valuePer1MoveAccount > 0 ? soLossAllowed / valuePer1MoveAccount : 0;
    const stopOutTriggerPrice =
      signal === 'long' ? Math.max(0, entryPrice - soMoveDollars) : entryPrice + soMoveDollars;

    const mcLossAllowed = Math.max(0, effectiveEquityAtEntry - usedMargin * marginCallFactor);
    const mcMoveDollars = valuePer1MoveAccount > 0 ? mcLossAllowed / valuePer1MoveAccount : 0;
    const marginCallTriggerPrice =
      signal === 'long' ? Math.max(0, entryPrice - mcMoveDollars) : entryPrice + mcMoveDollars;

    let exitIdx = Math.min(bars.length - 1, i + strategy.maxHoldBars);
    let exitPrice = bars[exitIdx].close;
    let exitReason: ExitReason = exitIdx === bars.length - 1 ? 'End of Window' : 'Time Exit';
    let hitMarginCall = false;

    for (let j = i + 1; j <= Math.min(bars.length - 1, i + strategy.maxHoldBars); j += 1) {
      const b = bars[j];
      if (signal === 'long') {
        if (b.low <= marginCallTriggerPrice) hitMarginCall = true;
        // Check broker stop-out and strategy SL conservatively before TP if intrabar low breaches
        if (b.low <= stopOutTriggerPrice && stopOutTriggerPrice >= slPrice) {
          exitIdx = j;
          exitPrice = stopOutTriggerPrice;
          exitReason = 'Broker Stop-Out';
          break;
        }
        if (b.low <= slPrice) {
          if (slPrice <= stopOutTriggerPrice) {
            exitIdx = j;
            exitPrice = stopOutTriggerPrice;
            exitReason = 'Broker Stop-Out';
          } else {
            exitIdx = j;
            exitPrice = slPrice;
            exitReason = 'Stop-Loss';
          }
          break;
        }
        if (b.high >= tpPrice) {
          exitIdx = j;
          exitPrice = tpPrice;
          exitReason = 'Take-Profit';
          break;
        }
      } else {
        if (b.high >= marginCallTriggerPrice) hitMarginCall = true;
        if (b.high >= stopOutTriggerPrice && stopOutTriggerPrice <= slPrice) {
          exitIdx = j;
          exitPrice = stopOutTriggerPrice;
          exitReason = 'Broker Stop-Out';
          break;
        }
        if (b.high >= slPrice) {
          if (slPrice >= stopOutTriggerPrice) {
            exitIdx = j;
            exitPrice = stopOutTriggerPrice;
            exitReason = 'Broker Stop-Out';
          } else {
            exitIdx = j;
            exitPrice = slPrice;
            exitReason = 'Stop-Loss';
          }
          break;
        }
        if (b.low <= tpPrice) {
          exitIdx = j;
          exitPrice = tpPrice;
          exitReason = 'Take-Profit';
          break;
        }
      }
    }

    const priceDiff = signal === 'long' ? exitPrice - entryPrice : entryPrice - exitPrice;
    const rawPnlAccount = priceDiff * valuePer1MoveAccount - spreadCostAccount;
    const prevEquity = equity;
    equity = Math.max(0, equity + rawPnlAccount);
    const actualPnl = equity - prevEquity;

    if (exitReason === 'Broker Stop-Out') stopOuts += 1;
    if (hitMarginCall) marginCallTouches += 1;

    if (equity > peakEquity) peakEquity = equity;
    if (peakEquity > 0) {
      const dd = ((peakEquity - equity) / peakEquity) * 100;
      if (dd > maxDrawdownPct) maxDrawdownPct = dd;
    }

    trades.push({
      tradeNumber: trades.length + 1,
      side: signal,
      entryTime: entryBar.time,
      exitTime: bars[exitIdx].time,
      entryPrice,
      exitPrice,
      slPrice,
      tpPrice,
      stopOutTriggerPrice,
      exitReason,
      pnlAccount: actualPnl,
      returnPct: prevEquity > 0 ? (actualPnl / prevEquity) * 100 : 0,
      equityAfter: equity,
      hitMarginCall,
    });

    equityCurve.push({ time: bars[exitIdx].time, equity, price: bars[exitIdx].close });
    i = exitIdx + 1;
  }

  const wins = trades.filter((t) => t.pnlAccount > 0).length;
  const losses = trades.filter((t) => t.pnlAccount <= 0).length;
  const grossWin = trades.filter((t) => t.pnlAccount > 0).reduce((s, t) => s + t.pnlAccount, 0);
  const grossLoss = Math.abs(
    trades.filter((t) => t.pnlAccount < 0).reduce((s, t) => s + t.pnlAccount, 0)
  );
  const netPnlAccount = equity - config.balance;
  const netReturnPct = config.balance > 0 ? (netPnlAccount / config.balance) * 100 : 0;

  return {
    label,
    lotSize: safeLot,
    startingBalance: config.balance,
    endingEquity: equity,
    netPnlAccount,
    netReturnPct,
    totalTrades: trades.length,
    skippedInsufficientMargin,
    wins,
    losses,
    stopOuts,
    marginCallTouches,
    winRatePct: trades.length > 0 ? (wins / trades.length) * 100 : 0,
    profitFactor: grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? 99 : 0,
    maxDrawdownPct,
    trades,
    equityCurve,
    survivedAllTrades: stopOuts === 0 && equity > 0 && skippedInsufficientMargin === 0,
  };
}

export function runStrategyBacktest(
  strategy: TradingStrategySpec,
  market: GoldMarketData | null,
  config: CalculatorConfig,
  fxRate: number,
  bias: StrategyDirectionBias,
  neuraLibConfig: NeuraLibAgentConfig = DEFAULT_NEURALIB_CONFIG,
  precomputedNeuraLibReport?: NeuraLibAgentReport
): StrategyTestResult {
  const useDaily = strategy.timeframe === '1d';
  const rawBars = useDaily ? market?.dailyBars : market?.hourlyBars;
  const bars =
    rawBars && rawBars.length >= 20
      ? rawBars
      : buildFallbackSyntheticBars(
          config.entryPriceUsd,
          useDaily ? 90 : 300,
          useDaily ? 86_400_000 : 3_600_000,
          useDaily ? 42 : 11
        );

  const neuraLibReport =
    strategy.id === 'neuralib-ai-trend-pro'
      ? precomputedNeuraLibReport ?? runNeuraLibAgent(bars, neuraLibConfig)
      : undefined;

  const atrUsedUsd = computeRollingAtr(bars, bars.length - 1, 14);
  const proposedSlDollars = Math.round(atrUsedUsd * strategy.slAtrMultiplier * 10) / 10;
  const proposedTpDollars = Math.round(atrUsedUsd * strategy.tpAtrMultiplier * 10) / 10;

  const posAResult = simulateSinglePosition(
    `Position A (${config.lotA.toFixed(2)} lot)`,
    config.lotA,
    strategy,
    bars,
    config,
    fxRate,
    bias,
    neuraLibReport
  );

  const posBResult = simulateSinglePosition(
    `Position B (${config.lotB.toFixed(2)} lot)`,
    config.lotB,
    strategy,
    bars,
    config,
    fxRate,
    bias,
    neuraLibReport
  );

  return {
    strategy,
    barsTested: bars.length,
    periodStart: bars[0]?.time ?? Date.now(),
    periodEnd: bars[bars.length - 1]?.time ?? Date.now(),
    atrUsedUsd,
    proposedSlDollars,
    proposedTpDollars,
    posAResult,
    posBResult,
    neuraLibReport,
  };
}
