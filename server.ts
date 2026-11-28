import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface OhlcBar {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

interface YahooChartResponse {
  chart?: {
    result?: Array<{
      meta?: {
        symbol?: string;
        shortName?: string;
        exchangeName?: string;
        fullExchangeName?: string;
        currency?: string;
        regularMarketPrice?: number;
        previousClose?: number;
        chartPreviousClose?: number;
        regularMarketDayHigh?: number;
        regularMarketDayLow?: number;
        regularMarketVolume?: number;
        regularMarketTime?: number;
        fiftyTwoWeekHigh?: number;
        fiftyTwoWeekLow?: number;
      };
      timestamp?: number[];
      indicators?: {
        quote?: Array<{
          open?: Array<number | null>;
          high?: Array<number | null>;
          low?: Array<number | null>;
          close?: Array<number | null>;
          volume?: Array<number | null>;
        }>;
      };
    }>;
    error?: {
      code?: string;
      description?: string;
    };
  };
}

interface CachedMarketData {
  fetchedAt: number;
  payload: unknown;
}

let marketCache: CachedMarketData | null = null;
const CACHE_TTL_MS = 30_000;

async function fetchYahooChart(symbol: string, interval: string, range: string): Promise<YahooChartResponse> {
  const allowedSymbols = new Set(['GC=F', 'EURUSD=X', 'GBPUSD=X']);
  if (!allowedSymbols.has(symbol)) {
    throw new Error('Unsupported market symbol');
  }
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=${encodeURIComponent(interval)}&range=${encodeURIComponent(range)}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; BullionRisk/1.0)',
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`Market upstream status ${res.status}`);
    }
    return (await res.json()) as YahooChartResponse;
  } finally {
    clearTimeout(timeout);
  }
}

function extractBars(data: YahooChartResponse): OhlcBar[] {
  const result = data.chart?.result?.[0];
  if (!result?.timestamp || !result.indicators?.quote?.[0]) {
    return [];
  }
  const timestamps = result.timestamp;
  const q = result.indicators.quote[0];
  const bars: OhlcBar[] = [];

  for (let i = 0; i < timestamps.length; i += 1) {
    const open = q.open?.[i];
    const high = q.high?.[i];
    const low = q.low?.[i];
    const close = q.close?.[i];
    if (
      typeof open === 'number' &&
      typeof high === 'number' &&
      typeof low === 'number' &&
      typeof close === 'number' &&
      Number.isFinite(open) &&
      Number.isFinite(high) &&
      Number.isFinite(low) &&
      Number.isFinite(close)
    ) {
      bars.push({
        time: timestamps[i] * 1000,
        open,
        high,
        low,
        close,
        volume: typeof q.volume?.[i] === 'number' && Number.isFinite(q.volume[i]) ? (q.volume[i] as number) : 0,
      });
    }
  }
  return bars;
}

function computeATR(bars: OhlcBar[], period: number): number {
  if (bars.length < 2) return 0;
  const trueRanges: number[] = [];
  for (let i = 1; i < bars.length; i += 1) {
    const curr = bars[i];
    const prevClose = bars[i - 1].close;
    const tr = Math.max(
      curr.high - curr.low,
      Math.abs(curr.high - prevClose),
      Math.abs(curr.low - prevClose)
    );
    trueRanges.push(tr);
  }
  const slice = trueRanges.slice(-period);
  if (slice.length === 0) return 0;
  return slice.reduce((acc, v) => acc + v, 0) / slice.length;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

async function buildGoldMarketPayload() {
  const [hourlyRes, dailyRes, eurRes, gbpRes] = await Promise.allSettled([
    fetchYahooChart('GC=F', '1h', '3mo'),
    fetchYahooChart('GC=F', '1d', '6mo'),
    fetchYahooChart('EURUSD=X', '1d', '2d'),
    fetchYahooChart('GBPUSD=X', '1d', '2d'),
  ]);

  if (hourlyRes.status === 'rejected' && dailyRes.status === 'rejected') {
    throw new Error('Unable to retrieve Gold futures market data from Yahoo Finance');
  }

  const hourlyData = hourlyRes.status === 'fulfilled' ? hourlyRes.value : null;
  const dailyData = dailyRes.status === 'fulfilled' ? dailyRes.value : null;

  const meta = dailyData?.chart?.result?.[0]?.meta ?? hourlyData?.chart?.result?.[0]?.meta;
  if (!meta || typeof meta.regularMarketPrice !== 'number') {
    throw new Error('Yahoo Finance response missing gold market quote');
  }

  const hourlyBars = hourlyData ? extractBars(hourlyData) : [];
  const dailyBars = dailyData ? extractBars(dailyData) : [];

  const price = round2(meta.regularMarketPrice);
  const previousClose = round2(meta.previousClose ?? meta.chartPreviousClose ?? price);
  const lastDaily = dailyBars[dailyBars.length - 1];
  const prevDaily = dailyBars.length >= 2 ? dailyBars[dailyBars.length - 2] : lastDaily;

  const dayOpen = round2(lastDaily?.open ?? previousClose);
  const dayHigh = round2(meta.regularMarketDayHigh ?? lastDaily?.high ?? price);
  const dayLow = round2(meta.regularMarketDayLow ?? lastDaily?.low ?? price);
  const change = round2(price - previousClose);
  const changePercent = previousClose > 0 ? round2((change / previousClose) * 100) : 0;

  // Classic Floor Pivot Points from prior completed daily bar
  const pivotBase = prevDaily ?? { high: dayHigh, low: dayLow, close: previousClose };
  const pivot = round2((pivotBase.high + pivotBase.low + pivotBase.close) / 3);
  const r1 = round2(2 * pivot - pivotBase.low);
  const r2 = round2(pivot + (pivotBase.high - pivotBase.low));
  const s1 = round2(2 * pivot - pivotBase.high);
  const s2 = round2(pivot - (pivotBase.high - pivotBase.low));

  // 20-Day SMA
  const recent20 = dailyBars.slice(-20);
  const sma20 =
    recent20.length > 0
      ? round2(recent20.reduce((sum, b) => sum + b.close, 0) / recent20.length)
      : price;

  // 5-Day Swing High / Low & Fib levels
  const recent5d = hourlyBars.length > 0 ? hourlyBars.slice(-120) : dailyBars.slice(-5);
  const fiveDayHigh = round2(
    recent5d.length > 0 ? Math.max(...recent5d.map((b) => b.high)) : dayHigh
  );
  const fiveDayLow = round2(
    recent5d.length > 0 ? Math.min(...recent5d.map((b) => b.low)) : dayLow
  );
  const swingSpan = Math.max(fiveDayHigh - fiveDayLow, 0.01);
  const fib382 = round2(fiveDayHigh - swingSpan * 0.382);
  const fib500 = round2(fiveDayHigh - swingSpan * 0.5);
  const fib618 = round2(fiveDayHigh - swingSpan * 0.618);

  const atr14Daily = round2(computeATR(dailyBars, 14) || Math.max(dayHigh - dayLow, 35));
  const atr14Hourly = round2(computeATR(hourlyBars, 14) || Math.max(atr14Daily / 5, 8));

  const eurUsd =
    eurRes.status === 'fulfilled' && typeof eurRes.value.chart?.result?.[0]?.meta?.regularMarketPrice === 'number'
      ? eurRes.value.chart.result[0].meta.regularMarketPrice
      : 1.08;
  const gbpUsd =
    gbpRes.status === 'fulfilled' && typeof gbpRes.value.chart?.result?.[0]?.meta?.regularMarketPrice === 'number'
      ? gbpRes.value.chart.result[0].meta.regularMarketPrice
      : 1.27;

  return {
    source: 'Yahoo Finance (COMEX Gold GC=F)',
    symbol: meta.symbol ?? 'GC=F',
    shortName: meta.shortName ?? 'Gold Futures',
    exchangeName: meta.fullExchangeName ?? meta.exchangeName ?? 'COMEX',
    currency: meta.currency ?? 'USD',
    price,
    previousClose,
    open: dayOpen,
    dayHigh,
    dayLow,
    change,
    changePercent,
    volume: meta.regularMarketVolume ?? lastDaily?.volume ?? 0,
    fiftyTwoWeekHigh: round2(meta.fiftyTwoWeekHigh ?? fiveDayHigh),
    fiftyTwoWeekLow: round2(meta.fiftyTwoWeekLow ?? fiveDayLow),
    marketTime: (meta.regularMarketTime ?? Math.floor(Date.now() / 1000)) * 1000,
    fetchedAt: Date.now(),
    keyLevels: {
      r2,
      r1,
      pivot,
      s1,
      s2,
      sma20,
      fiveDayHigh,
      fiveDayLow,
      fib382,
      fib500,
      fib618,
      atr14Daily,
      atr14Hourly,
      dayRange: round2(dayHigh - dayLow),
    },
    hourlyBars: hourlyBars.slice(-750),
    dailyBars: dailyBars.slice(-120),
    fxRates: {
      USD: 1,
      EUR: eurUsd,
      GBP: gbpUsd,
    },
  };
}

async function createServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, timestamp: Date.now() });
  });

  app.get('/api/gold-market', async (req: Request, res: Response) => {
    const forceRefresh = req.query.refresh === '1';
    try {
      if (!forceRefresh && marketCache && Date.now() - marketCache.fetchedAt < CACHE_TTL_MS) {
        return res.json(marketCache.payload);
      }
      const payload = await buildGoldMarketPayload();
      marketCache = { fetchedAt: Date.now(), payload };
      return res.json(payload);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Market feed unavailable';
      if (marketCache) {
        return res.json({
          ...(marketCache.payload as Record<string, unknown>),
          stale: true,
          warning: message,
        });
      }
      return res.status(502).json({ error: message });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`BullionRisk server listening on http://0.0.0.0:${port}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
