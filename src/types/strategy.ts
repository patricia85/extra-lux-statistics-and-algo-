export type StrategyId =
  | 'neuralib-ai-trend-pro'
  | 'london-ny-breakout'
  | 'pivot-mean-reversion'
  | 'sma-trend-pullback'
  | 'atr-momentum-expansion'
  | 'liquidity-sweep-reversal'
  | 'core-swing-trend';

export type StrategyTimeframe = '1h' | '1d';
export type StrategyDirectionBias = 'auto' | 'long' | 'short';

export interface NeuraLibAgentConfig {
  maLen: number;
  maFast: number;
  maSlow: number;
  volLen: number;
  horizon: number;
  neutralThreshold: number;
  temperature: number;
  sequenceLen: number;
  hiddenUnits: number;
  learningRate: number;
  seed: number;
  maxTrainingRows: number;
  minTrainingRows: number;
  trainStride: number;
  trainWindow: number;
  smooth: number;
  overbought: number;
  oversold: number;
}

export interface NeuraLibBarPoint {
  time: number;
  close: number;
  adaptiveMA: number;
  pBear: number | null;
  pNeutral: number | null;
  pBull: number | null;
  trendGauge: number | null;
  confidence: number | null;
  buySignal: boolean;
  sellSignal: boolean;
  modelReady: boolean;
}

export interface NeuraLibAgentReport {
  points: NeuraLibBarPoint[];
  latest: {
    stateText: 'INITIALISING' | 'OVERSOLD' | 'OVERBOUGHT' | 'BALANCED';
    directionText: 'BULLISH' | 'BEARISH' | 'NEUTRAL' | 'Waiting for model';
    oscillator: number | null;
    confidence: number | null;
    pBear: number | null;
    pNeutral: number | null;
    pBull: number | null;
    adaptiveMA: number;
    modelReady: boolean;
    trainingRows: number;
    categoricalAccuracyPct: number | null;
  };
}

export interface TradingStrategySpec {
  id: StrategyId;
  name: string;
  category: string;
  timeframe: StrategyTimeframe;
  regime: string;
  summary: string;
  entryRule: string;
  exitRule: string;
  slAtrMultiplier: number;
  tpAtrMultiplier: number;
  maxHoldBars: number;
  recommendedMaxEffectiveLeverage: number;
}

export type ExitReason =
  | 'Take-Profit'
  | 'Stop-Loss'
  | 'Broker Stop-Out'
  | 'Time Exit'
  | 'End of Window';

export interface SimulatedTrade {
  tradeNumber: number;
  side: 'long' | 'short';
  entryTime: number;
  exitTime: number;
  entryPrice: number;
  exitPrice: number;
  slPrice: number;
  tpPrice: number;
  stopOutTriggerPrice: number;
  exitReason: ExitReason;
  pnlAccount: number;
  returnPct: number;
  equityAfter: number;
  hitMarginCall: boolean;
}

export interface EquityPoint {
  time: number;
  equity: number;
  price: number;
}

export interface PositionBacktestSummary {
  label: string;
  lotSize: number;
  startingBalance: number;
  endingEquity: number;
  netPnlAccount: number;
  netReturnPct: number;
  totalTrades: number;
  skippedInsufficientMargin: number;
  wins: number;
  losses: number;
  stopOuts: number;
  marginCallTouches: number;
  winRatePct: number;
  profitFactor: number;
  maxDrawdownPct: number;
  trades: SimulatedTrade[];
  equityCurve: EquityPoint[];
  survivedAllTrades: boolean;
}

export interface StrategyTestResult {
  strategy: TradingStrategySpec;
  barsTested: number;
  periodStart: number;
  periodEnd: number;
  atrUsedUsd: number;
  proposedSlDollars: number;
  proposedTpDollars: number;
  posAResult: PositionBacktestSummary;
  posBResult: PositionBacktestSummary;
  neuraLibReport?: NeuraLibAgentReport;
}
