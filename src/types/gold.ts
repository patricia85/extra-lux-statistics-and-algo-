export type AccountCurrency = 'USD' | 'EUR' | 'GBP';
export type TradeDirection = 'long' | 'short';
export type PriceMode = 'live' | 'example' | 'custom';

export interface OhlcBar {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface GoldKeyLevels {
  r2: number;
  r1: number;
  pivot: number;
  s1: number;
  s2: number;
  sma20: number;
  fiveDayHigh: number;
  fiveDayLow: number;
  fib382: number;
  fib500: number;
  fib618: number;
  atr14Daily: number;
  atr14Hourly: number;
  dayRange: number;
}

export interface GoldMarketData {
  source: string;
  symbol: string;
  shortName: string;
  exchangeName: string;
  currency: string;
  price: number;
  previousClose: number;
  open: number;
  dayHigh: number;
  dayLow: number;
  change: number;
  changePercent: number;
  volume: number;
  fiftyTwoWeekHigh: number;
  fiftyTwoWeekLow: number;
  marketTime: number;
  fetchedAt: number;
  keyLevels: GoldKeyLevels;
  hourlyBars: OhlcBar[];
  dailyBars: OhlcBar[];
  fxRates: Record<AccountCurrency, number>;
  stale?: boolean;
  warning?: string;
}

export interface CalculatorConfig {
  balance: number;
  currency: AccountCurrency;
  leverage: number;
  direction: TradeDirection;
  entryPriceUsd: number;
  spreadUsd: number;
  includeSpreadInBuffer: boolean;
  stopOutPercent: number;
  marginCallPercent: number;
  lotA: number;
  lotB: number;
  targetStopLossDollars: number;
  targetTakeProfitDollars: number;
  maxRiskPercent: number;
}

export interface PositionLevelResult {
  dollarMove: number;
  percentMove: number;
  standardPips: number;
  points: number;
  triggerPriceUsd: number;
  equityAtLevel: number;
  lossInAccount: number;
}

export interface PositionBreakdown {
  label: string;
  lotSize: number;
  ounces: number;
  notionalUsd: number;
  notionalAccount: number;
  effectiveLeverage: number;
  usedMarginAccount: number;
  freeMarginRawAccount: number;
  spreadCostAccount: number;
  startingEquityAfterSpread: number;
  freeMarginEffectiveAccount: number;
  startingMarginLevelPct: number;
  effectiveMarginLevelPct: number;
  dollarPer1MoveUsd: number;
  valuePer1MoveAccount: number;
  valuePerPipAccount: number;
  valuePerPointAccount: number;
  insufficientMargin: boolean;
  maxAllowedLotAtLeverage: number;
  marginCall: PositionLevelResult;
  stopOut: PositionLevelResult;
  wipeout: PositionLevelResult;
  stopLossPriceUsd: number;
  takeProfitPriceUsd: number;
  stopLossRiskAccount: number;
  stopLossRiskPct: number;
  takeProfitRewardAccount: number;
  riskRewardRatio: number;
  survivesHourlyAtr: boolean;
  survivesDailyAtr: boolean;
}

export interface LeverageTierRow {
  leverage: number;
  label: string;
  note: string;
  marginPct: number;
  posA: PositionBreakdown;
  posB: PositionBreakdown;
}

export interface StressScenarioRow {
  id: string;
  label: string;
  adverseMoveUsd: number;
  adverseMovePct: number;
  posALossAccount: number;
  posAEquity: number;
  posAMarginLevelPct: number;
  posAStatus: 'Safe' | 'Margin Call' | 'Stop-Out' | 'Wipeout' | 'Insufficient Margin';
  posBLossAccount: number;
  posBEquity: number;
  posBMarginLevelPct: number;
  posBStatus: 'Safe' | 'Margin Call' | 'Stop-Out' | 'Wipeout' | 'Insufficient Margin';
}

export interface LadderLevel {
  id: string;
  priceUsd: number;
  label: string;
  category: 'market-resistance' | 'entry' | 'market-support' | 'posA' | 'posB' | 'target';
  detail: string;
}

export interface RecommendationItem {
  id: string;
  severity: 'critical' | 'warning' | 'optimization';
  title: string;
  diagnosis: string;
  recommendation: string;
  metricImpact: string;
  applyLabel?: string;
  patch?: Partial<CalculatorConfig>;
}
