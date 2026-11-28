import type {
  AccountCurrency,
  CalculatorConfig,
  GoldMarketData,
  LadderLevel,
  LeverageTierRow,
  PositionBreakdown,
  PositionLevelResult,
  RecommendationItem,
  StressScenarioRow,
} from '../types/gold';

export const OUNCES_PER_STANDARD_LOT = 100;
export const WORKED_EXAMPLE_GOLD_PRICE = 3517.3;

export function getCurrencySymbol(currency: AccountCurrency): string {
  switch (currency) {
    case 'EUR':
      return '€';
    case 'GBP':
      return '£';
    default:
      return '$';
  }
}

export function formatMoney(amount: number, currency: AccountCurrency, decimals = 2): string {
  const sym = getCurrencySymbol(currency);
  const abs = Math.abs(amount);
  const formatted = abs.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return amount < 0 ? `-${sym}${formatted}` : `${sym}${formatted}`;
}

export function formatUsd(amount: number, decimals = 2): string {
  const abs = Math.abs(amount);
  const formatted = abs.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return amount < 0 ? `-$${formatted}` : `$${formatted}`;
}

export function formatNumber(n: number, decimals = 2): string {
  return n.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function buildAdverseLevel(
  entryPriceUsd: number,
  direction: 'long' | 'short',
  lossAllowedAccount: number,
  valuePer1MoveAccount: number,
  equityAtLevel: number
): PositionLevelResult {
  const safeDollarMove = valuePer1MoveAccount > 0 ? Math.max(0, lossAllowedAccount / valuePer1MoveAccount) : 0;
  const triggerPriceUsd =
    direction === 'long'
      ? Math.max(0, entryPriceUsd - safeDollarMove)
      : entryPriceUsd + safeDollarMove;
  const percentMove = entryPriceUsd > 0 ? (safeDollarMove / entryPriceUsd) * 100 : 0;
  return {
    dollarMove: safeDollarMove,
    percentMove,
    standardPips: safeDollarMove * 10,
    points: safeDollarMove * 100,
    triggerPriceUsd,
    equityAtLevel,
    lossInAccount: Math.max(0, lossAllowedAccount),
  };
}

export function calculatePositionBreakdown(
  label: string,
  lotSize: number,
  config: CalculatorConfig,
  fxUsdPerAccountUnit: number,
  hourlyAtrUsd: number,
  dailyAtrUsd: number,
  overrideLeverage?: number
): PositionBreakdown {
  const leverage = Math.max(1, overrideLeverage ?? config.leverage);
  const safeLot = Math.max(0.001, lotSize);
  const ounces = safeLot * OUNCES_PER_STANDARD_LOT;
  const entry = Math.max(1, config.entryPriceUsd);
  const balance = Math.max(0, config.balance);
  const fx = fxUsdPerAccountUnit > 0 ? fxUsdPerAccountUnit : 1;

  const notionalUsd = ounces * entry;
  const notionalAccount = notionalUsd / fx;
  const effectiveLeverage = balance > 0 ? notionalAccount / balance : 0;
  const usedMarginAccount = notionalAccount / leverage;
  const freeMarginRawAccount = balance - usedMarginAccount;

  const dollarPer1MoveUsd = ounces;
  const valuePer1MoveAccount = ounces / fx;
  const valuePerPipAccount = valuePer1MoveAccount * 0.1;
  const valuePerPointAccount = valuePer1MoveAccount * 0.01;

  const spreadCostAccount = (ounces * Math.max(0, config.spreadUsd)) / fx;
  const effectiveStartingEquity = config.includeSpreadInBuffer
    ? balance - spreadCostAccount
    : balance;
  const freeMarginEffectiveAccount = effectiveStartingEquity - usedMarginAccount;

  const startingMarginLevelPct =
    usedMarginAccount > 0 ? (balance / usedMarginAccount) * 100 : 0;
  const effectiveMarginLevelPct =
    usedMarginAccount > 0 ? (effectiveStartingEquity / usedMarginAccount) * 100 : 0;

  const insufficientMargin = usedMarginAccount > balance;
  const maxAllowedLotAtLeverage =
    entry > 0 ? (balance * fx * leverage) / (entry * OUNCES_PER_STANDARD_LOT) : 0;

  const mcThreshold = Math.max(0, config.marginCallPercent) / 100;
  const soThreshold = Math.max(0, config.stopOutPercent) / 100;

  const mcEquityTarget = usedMarginAccount * mcThreshold;
  const soEquityTarget = usedMarginAccount * soThreshold;

  const mcLossAllowed = Math.max(0, effectiveStartingEquity - mcEquityTarget);
  const soLossAllowed = Math.max(0, effectiveStartingEquity - soEquityTarget);
  const wipeoutLossAllowed = Math.max(0, effectiveStartingEquity);

  const marginCall = buildAdverseLevel(
    entry,
    config.direction,
    mcLossAllowed,
    valuePer1MoveAccount,
    mcEquityTarget
  );
  const stopOut = buildAdverseLevel(
    entry,
    config.direction,
    soLossAllowed,
    valuePer1MoveAccount,
    soEquityTarget
  );
  const wipeout = buildAdverseLevel(
    entry,
    config.direction,
    wipeoutLossAllowed,
    valuePer1MoveAccount,
    0
  );

  const slDist = Math.max(0.1, config.targetStopLossDollars);
  const tpDist = Math.max(0.1, config.targetTakeProfitDollars);
  const stopLossPriceUsd =
    config.direction === 'long' ? Math.max(0, entry - slDist) : entry + slDist;
  const takeProfitPriceUsd =
    config.direction === 'long' ? entry + tpDist : Math.max(0, entry - tpDist);

  const stopLossRiskAccount = slDist * valuePer1MoveAccount + (config.includeSpreadInBuffer ? spreadCostAccount : 0);
  const stopLossRiskPct = balance > 0 ? (stopLossRiskAccount / balance) * 100 : 0;
  const takeProfitRewardAccount = Math.max(0, tpDist * valuePer1MoveAccount - (config.includeSpreadInBuffer ? spreadCostAccount : 0));
  const riskRewardRatio = stopLossRiskAccount > 0 ? takeProfitRewardAccount / stopLossRiskAccount : 0;

  return {
    label,
    lotSize: safeLot,
    ounces,
    notionalUsd,
    notionalAccount,
    effectiveLeverage,
    usedMarginAccount,
    freeMarginRawAccount,
    spreadCostAccount,
    startingEquityAfterSpread: effectiveStartingEquity,
    freeMarginEffectiveAccount,
    startingMarginLevelPct,
    effectiveMarginLevelPct,
    dollarPer1MoveUsd,
    valuePer1MoveAccount,
    valuePerPipAccount,
    valuePerPointAccount,
    insufficientMargin,
    maxAllowedLotAtLeverage,
    marginCall,
    stopOut,
    wipeout,
    stopLossPriceUsd,
    takeProfitPriceUsd,
    stopLossRiskAccount,
    stopLossRiskPct,
    takeProfitRewardAccount,
    riskRewardRatio,
    survivesHourlyAtr: !insufficientMargin && stopOut.dollarMove > hourlyAtrUsd,
    survivesDailyAtr: !insufficientMargin && stopOut.dollarMove > dailyAtrUsd,
  };
}

export function buildLeverageComparisonMatrix(
  config: CalculatorConfig,
  fxRate: number,
  hourlyAtrUsd: number,
  dailyAtrUsd: number
): LeverageTierRow[] {
  const tiers: Array<{ leverage: number; label: string; note: string }> = [
    { leverage: 30, label: '1:30', note: 'ESMA / EU Retail Standard Cap' },
    { leverage: 100, label: '1:100', note: 'Standard Institutional Tier (1.00%)' },
    { leverage: 109, label: '1:109', note: 'Dynamic Equity Tier (0.92%)' },
    { leverage: 200, label: '1:200', note: 'High Margin Tier (0.50%)' },
    { leverage: 300, label: '1:300', note: 'Pro / Offshore Tier (0.33%)' },
  ];

  return tiers.map((t) => ({
    leverage: t.leverage,
    label: t.label,
    note: t.note,
    marginPct: (1 / t.leverage) * 100,
    posA: calculatePositionBreakdown('Position A', config.lotA, config, fxRate, hourlyAtrUsd, dailyAtrUsd, t.leverage),
    posB: calculatePositionBreakdown('Position B', config.lotB, config, fxRate, hourlyAtrUsd, dailyAtrUsd, t.leverage),
  }));
}

function classifyEquityStatus(
  insufficientMargin: boolean,
  equity: number,
  marginLevelPct: number,
  marginCallPct: number,
  stopOutPct: number
): 'Safe' | 'Margin Call' | 'Stop-Out' | 'Wipeout' | 'Insufficient Margin' {
  if (insufficientMargin) return 'Insufficient Margin';
  if (equity <= 0) return 'Wipeout';
  if (marginLevelPct <= stopOutPct) return 'Stop-Out';
  if (marginLevelPct <= marginCallPct) return 'Margin Call';
  return 'Safe';
}

export function buildStressScenarios(
  posA: PositionBreakdown,
  posB: PositionBreakdown,
  config: CalculatorConfig,
  market: GoldMarketData | null
): StressScenarioRow[] {
  const hourlyAtr = market?.keyLevels.atr14Hourly ?? 9.5;
  const dailyAtr = market?.keyLevels.atr14Daily ?? 48.0;
  const dayRange = market?.keyLevels.dayRange ?? 35.0;

  const rawMoves: Array<{ id: string; label: string; move: number }> = [
    { id: 'posB-mc', label: `Pos B Margin Call (-$${posB.marginCall.dollarMove.toFixed(2)})`, move: posB.marginCall.dollarMove },
    { id: 'move-3', label: 'Minor Pullback ($3.00/oz)', move: 3.0 },
    { id: 'posB-so', label: `Pos B Stop-Out (-$${posB.stopOut.dollarMove.toFixed(2)})`, move: posB.stopOut.dollarMove },
    { id: 'atr-1h', label: `14-Hour ATR Swing ($${hourlyAtr.toFixed(2)}/oz)`, move: hourlyAtr },
    { id: 'posB-wipe', label: `Pos B Wipeout (-$${posB.wipeout.dollarMove.toFixed(2)})`, move: posB.wipeout.dollarMove },
    { id: 'day-range', label: `Current Day Range ($${dayRange.toFixed(2)}/oz)`, move: dayRange },
    { id: 'atr-1d', label: `14-Day ATR Swing ($${dailyAtr.toFixed(2)}/oz)`, move: dailyAtr },
    { id: 'posA-mc', label: `Pos A Margin Call (-$${posA.marginCall.dollarMove.toFixed(2)})`, move: posA.marginCall.dollarMove },
  ];

  // Deduplicate very close moves and sort ascending
  const sorted = rawMoves
    .filter((m) => m.move > 0.05)
    .sort((a, b) => a.move - b.move);

  return sorted.map((item) => {
    const move = item.move;
    const pct = config.entryPriceUsd > 0 ? (move / config.entryPriceUsd) * 100 : 0;

    const aLoss = move * posA.valuePer1MoveAccount + (config.includeSpreadInBuffer ? posA.spreadCostAccount : 0);
    const aEquity = Math.max(0, config.balance - aLoss);
    const aMarginLvl = posA.usedMarginAccount > 0 ? (aEquity / posA.usedMarginAccount) * 100 : 0;

    const bLoss = move * posB.valuePer1MoveAccount + (config.includeSpreadInBuffer ? posB.spreadCostAccount : 0);
    const bEquity = Math.max(0, config.balance - bLoss);
    const bMarginLvl = posB.usedMarginAccount > 0 ? (bEquity / posB.usedMarginAccount) * 100 : 0;

    return {
      id: item.id,
      label: item.label,
      adverseMoveUsd: move,
      adverseMovePct: pct,
      posALossAccount: aLoss,
      posAEquity: aEquity,
      posAMarginLevelPct: aMarginLvl,
      posAStatus: classifyEquityStatus(
        posA.insufficientMargin,
        aEquity,
        aMarginLvl,
        config.marginCallPercent,
        config.stopOutPercent
      ),
      posBLossAccount: bLoss,
      posBEquity: bEquity,
      posBMarginLevelPct: bMarginLvl,
      posBStatus: classifyEquityStatus(
        posB.insufficientMargin,
        bEquity,
        bMarginLvl,
        config.marginCallPercent,
        config.stopOutPercent
      ),
    };
  });
}

export function buildKeyLevelsLadder(
  posA: PositionBreakdown,
  posB: PositionBreakdown,
  config: CalculatorConfig,
  market: GoldMarketData | null
): LadderLevel[] {
  const levels: LadderLevel[] = [];

  levels.push({
    id: 'entry',
    priceUsd: config.entryPriceUsd,
    label: `Entry Price (${config.direction === 'long' ? 'Long / Buy' : 'Short / Sell'})`,
    category: 'entry',
    detail: `100 oz/lot · Spread $${config.spreadUsd.toFixed(2)}`,
  });

  if (!posA.insufficientMargin) {
    levels.push({
      id: 'posA-mc',
      priceUsd: posA.marginCall.triggerPriceUsd,
      label: `Pos A (${posA.lotSize.toFixed(2)} lot) Margin Call (${config.marginCallPercent}%)`,
      category: 'posA',
      detail: `${posA.marginCall.dollarMove.toFixed(2)}/oz (${posA.marginCall.standardPips.toFixed(1)} pips) away`,
    });
    levels.push({
      id: 'posA-so',
      priceUsd: posA.stopOut.triggerPriceUsd,
      label: `Pos A (${posA.lotSize.toFixed(2)} lot) Stop-Out (${config.stopOutPercent}%)`,
      category: 'posA',
      detail: `${posA.stopOut.dollarMove.toFixed(2)}/oz (${posA.stopOut.standardPips.toFixed(1)} pips) away`,
    });
  }

  if (!posB.insufficientMargin) {
    levels.push({
      id: 'posB-mc',
      priceUsd: posB.marginCall.triggerPriceUsd,
      label: `Pos B (${posB.lotSize.toFixed(2)} lot) Margin Call (${config.marginCallPercent}%)`,
      category: 'posB',
      detail: `${posB.marginCall.dollarMove.toFixed(2)}/oz (${posB.marginCall.standardPips.toFixed(1)} pips) away`,
    });
    levels.push({
      id: 'posB-so',
      priceUsd: posB.stopOut.triggerPriceUsd,
      label: `Pos B (${posB.lotSize.toFixed(2)} lot) Stop-Out (${config.stopOutPercent}%)`,
      category: 'posB',
      detail: `${posB.stopOut.dollarMove.toFixed(2)}/oz (${posB.stopOut.standardPips.toFixed(1)} pips) away`,
    });
  }

  levels.push({
    id: 'target-sl',
    priceUsd: posA.stopLossPriceUsd,
    label: `Planned Stop-Loss ($${config.targetStopLossDollars.toFixed(2)}/oz)`,
    category: 'target',
    detail: `Risk ${formatMoney(posA.stopLossRiskAccount, config.currency)} on Pos A`,
  });

  levels.push({
    id: 'target-tp',
    priceUsd: posA.takeProfitPriceUsd,
    label: `Planned Take-Profit ($${config.targetTakeProfitDollars.toFixed(2)}/oz)`,
    category: 'target',
    detail: `R:R ${posA.riskRewardRatio.toFixed(2)}x on Pos A`,
  });

  if (market) {
    const kl = market.keyLevels;
    levels.push(
      { id: 'mkt-r2', priceUsd: kl.r2, label: 'Pivot R2 Resistance', category: 'market-resistance', detail: 'Yahoo Finance Daily Floor Pivot' },
      { id: 'mkt-r1', priceUsd: kl.r1, label: 'Pivot R1 Resistance', category: 'market-resistance', detail: 'Yahoo Finance Daily Floor Pivot' },
      { id: 'mkt-dh', priceUsd: market.dayHigh, label: 'Session Day High', category: 'market-resistance', detail: 'Live COMEX GC=F' },
      { id: 'mkt-pp', priceUsd: kl.pivot, label: 'Daily Central Pivot (PP)', category: 'entry', detail: 'Equilibrium Key Level' },
      { id: 'mkt-dl', priceUsd: market.dayLow, label: 'Session Day Low', category: 'market-support', detail: 'Live COMEX GC=F' },
      { id: 'mkt-s1', priceUsd: kl.s1, label: 'Pivot S1 Support', category: 'market-support', detail: 'Yahoo Finance Daily Floor Pivot' },
      { id: 'mkt-s2', priceUsd: kl.s2, label: 'Pivot S2 Support', category: 'market-support', detail: 'Yahoo Finance Daily Floor Pivot' }
    );
  }

  return levels.sort((a, b) => b.priceUsd - a.priceUsd);
}

export function generateRecommendations(
  posA: PositionBreakdown,
  posB: PositionBreakdown,
  config: CalculatorConfig,
  market: GoldMarketData | null,
  fxRate: number
): RecommendationItem[] {
  const recs: RecommendationItem[] = [];
  const hourlyAtr = market?.keyLevels.atr14Hourly ?? 9.5;
  const dailyAtr = market?.keyLevels.atr14Daily ?? 48.0;
  const sym = getCurrencySymbol(config.currency);

  const largerPos = posB.lotSize >= posA.lotSize ? posB : posA;
  const smallerPos = posB.lotSize >= posA.lotSize ? posA : posB;

  // 1. Sub-ATR survival hazard on larger position
  if (largerPos.insufficientMargin) {
    recs.push({
      id: 'insufficient-margin',
      severity: 'critical',
      title: `${largerPos.label} (${largerPos.lotSize.toFixed(2)} lot) exceeds available account margin`,
      diagnosis: `Required margin (${formatMoney(largerPos.usedMarginAccount, config.currency)}) is higher than your ${formatMoney(config.balance, config.currency)} balance at 1:${config.leverage} leverage.`,
      recommendation: `Reduce lot size to ${Math.max(0.01, Math.floor(largerPos.maxAllowedLotAtLeverage * 100) / 100).toFixed(2)} lots or lower, or fund the account to cover used margin plus a volatility buffer.`,
      metricImpact: `Max feasible lot at 1:${config.leverage}: ${largerPos.maxAllowedLotAtLeverage.toFixed(3)} lot`,
      applyLabel: 'Cap to 0.01 Micro Lot',
      patch: { lotB: 0.01 },
    });
  } else if (largerPos.stopOut.dollarMove < hourlyAtr) {
    const bufferMultiple =
      smallerPos.stopOut.dollarMove > 0 && largerPos.stopOut.dollarMove > 0
        ? smallerPos.stopOut.dollarMove / largerPos.stopOut.dollarMove
        : 1;
    recs.push({
      id: 'hourly-noise-stopout',
      severity: 'critical',
      title: `${largerPos.label} (${largerPos.lotSize.toFixed(2)} lot) liquidates inside normal 1-hour Gold noise`,
      diagnosis: `Your ${config.stopOutPercent}% Stop-Out triggers after just $${largerPos.stopOut.dollarMove.toFixed(2)}/oz (${largerPos.stopOut.standardPips.toFixed(1)} pips), while Gold's live 14-hour ATR is $${hourlyAtr.toFixed(2)}/oz and 14-day ATR is $${dailyAtr.toFixed(2)}/oz.`,
      recommendation: `Step down to ${smallerPos.lotSize.toFixed(2)} lot (or keep effective leverage below 1:35) so normal intraday swings cannot liquidate your margin before your thesis plays out.`,
      metricImpact: `${bufferMultiple.toFixed(1)}x wider survival distance ($${smallerPos.stopOut.dollarMove.toFixed(2)}/oz vs $${largerPos.stopOut.dollarMove.toFixed(2)}/oz)`,
      applyLabel: `Match ${smallerPos.lotSize.toFixed(2)} Lot Size`,
      patch: { lotB: smallerPos.lotSize },
    });
  }

  // 2. Immediate Spread Erosion check
  const spreadToFreeMarginRatio =
    largerPos.freeMarginRawAccount > 0 ? largerPos.spreadCostAccount / largerPos.freeMarginRawAccount : 1;
  if (!largerPos.insufficientMargin && spreadToFreeMarginRatio > 0.15) {
    const pct = Math.min(999, spreadToFreeMarginRatio * 100);
    recs.push({
      id: 'spread-erosion',
      severity: 'warning',
      title: `Entry spread immediately consumes ${pct.toFixed(0)}% of ${largerPos.label} free margin`,
      diagnosis: `A $${config.spreadUsd.toFixed(2)}/oz broker spread on ${largerPos.ounces.toFixed(1)} oz costs ${formatMoney(largerPos.spreadCostAccount, config.currency)} the instant the order fills—leaving only ${formatMoney(Math.max(0, largerPos.freeMarginRawAccount - largerPos.spreadCostAccount), config.currency)} before Margin Call.`,
      recommendation: `Enable "Include entry spread in buffer" so key levels reflect true Day-0 equity, and trade a raw-spread / ECN Gold account or cut lot size so spread is <5% of free margin.`,
      metricImpact: `Day-0 margin level drops from ${largerPos.startingMarginLevelPct.toFixed(1)}% to ${largerPos.effectiveMarginLevelPct.toFixed(1)}%`,
      applyLabel: config.includeSpreadInBuffer ? undefined : 'Include Spread in Calculation',
      patch: config.includeSpreadInBuffer ? undefined : { includeSpreadInBuffer: true },
    });
  }

  // 3. 1%–2% Rule Position Sizing & Required Capital Math
  const riskBudgetAccount = config.balance * (config.maxRiskPercent / 100);
  const slDollars = Math.max(1, config.targetStopLossDollars);
  const riskPerLotAccount = (slDollars * OUNCES_PER_STANDARD_LOT) / fxRate;
  const idealLotForRisk = riskPerLotAccount > 0 ? riskBudgetAccount / riskPerLotAccount : 0;
  const requiredBalanceForLotB =
    (slDollars * posB.ounces) / fxRate / (config.maxRiskPercent / 100);

  if (idealLotForRisk < 0.01) {
    recs.push({
      id: 'micro-lot-account-floor',
      severity: 'warning',
      title: `Even 0.01 lot exceeds your ${config.maxRiskPercent}% risk rule on a ${formatMoney(config.balance, config.currency)} balance`,
      diagnosis: `With a $${slDollars.toFixed(2)}/oz stop-loss, 0.01 lot (1 oz) risks ${formatMoney(posA.stopLossRiskAccount, config.currency)} (${posA.stopLossRiskPct.toFixed(1)}% of equity), whereas ${config.maxRiskPercent}% of ${formatMoney(config.balance, config.currency)} is ${formatMoney(riskBudgetAccount, config.currency)}.`,
      recommendation: `To trade ${posB.lotSize.toFixed(2)} lots while risking ${config.maxRiskPercent}% on a $${slDollars.toFixed(2)}/oz stop, you need ${formatMoney(requiredBalanceForLotB, config.currency)}. For ${formatMoney(config.balance, config.currency)}, use 0.01 lot with a tighter $${(riskBudgetAccount * fxRate).toFixed(2)}/oz stop or a cent/fractional broker.`,
      metricImpact: `Target equity for ${posB.lotSize.toFixed(2)} lot @ ${config.maxRiskPercent}% risk: ${formatMoney(requiredBalanceForLotB, config.currency)}`,
      applyLabel: `Simulate ${sym}${Math.ceil(requiredBalanceForLotB)} Account`,
      patch: { balance: Math.ceil(requiredBalanceForLotB) },
    });
  } else if (posB.lotSize > idealLotForRisk * 1.1) {
    const roundedSafeLot = Math.max(0.01, Math.floor(idealLotForRisk * 100) / 100);
    recs.push({
      id: 'optimal-lot-sizing',
      severity: 'optimization',
      title: `Optimal ${config.maxRiskPercent}% risk size is ${roundedSafeLot.toFixed(2)} lots for a $${slDollars.toFixed(2)}/oz stop`,
      diagnosis: `At ${posB.lotSize.toFixed(2)} lots, a $${slDollars.toFixed(2)}/oz stop costs ${formatMoney(posB.stopLossRiskAccount, config.currency)} (${posB.stopLossRiskPct.toFixed(1)}% of account).`,
      recommendation: `Set Position B to ${roundedSafeLot.toFixed(2)} lots so a full stop-out at your planned Stop-Loss stays strictly inside your ${config.maxRiskPercent}% drawdown budget.`,
      metricImpact: `Cuts stop-loss drawdown from ${posB.stopLossRiskPct.toFixed(1)}% to ~${config.maxRiskPercent.toFixed(1)}%`,
      applyLabel: `Apply ${roundedSafeLot.toFixed(2)} Lots`,
      patch: { lotB: roundedSafeLot },
    });
  }

  // 4. Structural Stop-Loss & ATR-Based Target Upgrade
  if (market) {
    const recommendedSl = Math.max(8, Math.round(hourlyAtr * 1.5 * 10) / 10);
    const recommendedTp = Math.round(recommendedSl * 2.2 * 10) / 10;
    const nearestSupport = market.keyLevels.s1;
    const nearestResistance = market.keyLevels.r1;
    const structuralDist =
      config.direction === 'long'
        ? Math.max(5, config.entryPriceUsd - nearestSupport + 2)
        : Math.max(5, nearestResistance - config.entryPriceUsd + 2);

    recs.push({
      id: 'atr-structural-levels',
      severity: 'optimization',
      title: `Align Stop-Loss with live Gold 1.5× 14h ATR ($${recommendedSl.toFixed(2)}/oz) and key levels`,
      diagnosis: `Yahoo Finance GC=F shows ${config.direction === 'long' ? `S1 Support at $${nearestSupport.toFixed(2)}` : `R1 Resistance at $${nearestResistance.toFixed(2)}`} ($${structuralDist.toFixed(2)}/oz from entry) and 14-hour ATR of $${hourlyAtr.toFixed(2)}/oz.`,
      recommendation: `Place stops outside 1.5× hourly ATR ($${recommendedSl.toFixed(2)}/oz) and target at least 2.2R ($${recommendedTp.toFixed(2)}/oz) near ${config.direction === 'long' ? `R1 ($${nearestResistance.toFixed(2)})` : `S1 ($${nearestSupport.toFixed(2)})`} so winners outpace spread and overnight swap fees.`,
      metricImpact: `Improves planned R:R to 2.2:1 beyond intraday noise`,
      applyLabel: `Set $${recommendedSl.toFixed(1)} SL / $${recommendedTp.toFixed(1)} TP`,
      patch: {
        targetStopLossDollars: recommendedSl,
        targetTakeProfitDollars: recommendedTp,
      },
    });
  }

  return recs;
}
