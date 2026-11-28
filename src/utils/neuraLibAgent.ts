import type { OhlcBar } from '../types/gold';
import type { NeuraLibAgentConfig, NeuraLibAgentReport, NeuraLibBarPoint } from '../types/strategy';

const EPS = 1e-9;
const FEATURE_COUNT = 3;
const CLASS_COUNT = 3;

export const DEFAULT_NEURALIB_CONFIG: NeuraLibAgentConfig = {
  maLen: 34,
  maFast: 4,
  maSlow: 60,
  volLen: 30,
  horizon: 8,
  neutralThreshold: 0.6,
  temperature: 1.0,
  sequenceLen: 20,
  hiddenUnits: 12,
  learningRate: 0.003,
  seed: 13,
  maxTrainingRows: 250,
  minTrainingRows: 50,
  trainStride: 10,
  trainWindow: 400,
  smooth: 6,
  overbought: 65.0,
  oversold: 18.0,
};

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function next(): number {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussianRng(rand: () => number): () => number {
  return () => {
    const u1 = Math.max(1e-7, rand());
    const u2 = rand();
    return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
  };
}

interface DenseLayer {
  inDim: number;
  outDim: number;
  relu: boolean;
  w: Float64Array;
  b: Float64Array;
  mw: Float64Array;
  vw: Float64Array;
  mb: Float64Array;
  vb: Float64Array;
}

function createDenseLayer(inDim: number, outDim: number, relu: boolean, randNorm: () => number): DenseLayer {
  const scale = relu ? Math.sqrt(2.0 / inDim) : Math.sqrt(1.0 / inDim);
  const w = new Float64Array(inDim * outDim);
  for (let i = 0; i < w.length; i += 1) {
    w[i] = randNorm() * scale;
  }
  return {
    inDim,
    outDim,
    relu,
    w,
    b: new Float64Array(outDim),
    mw: new Float64Array(inDim * outDim),
    vw: new Float64Array(inDim * outDim),
    mb: new Float64Array(outDim),
    vb: new Float64Array(outDim),
  };
}

class NeuraLibMlp {
  private layers: DenseLayer[];
  private step = 0;
  private lr: number;

  constructor(inputDim: number, hiddenUnits: number, lr: number, seed: number) {
    const rand = mulberry32(seed);
    const randNorm = gaussianRng(rand);
    this.lr = lr;
    this.layers = [
      createDenseLayer(inputDim, hiddenUnits, true, randNorm),
      createDenseLayer(hiddenUnits, hiddenUnits, true, randNorm),
      createDenseLayer(hiddenUnits, CLASS_COUNT, false, randNorm),
    ];
  }

  predictLogits(x: Float64Array): Float64Array {
    let curr = x;
    for (const layer of this.layers) {
      const next = new Float64Array(layer.outDim);
      for (let o = 0; o < layer.outDim; o += 1) {
        let sum = layer.b[o];
        const base = o * layer.inDim;
        for (let k = 0; k < layer.inDim; k += 1) {
          sum += layer.w[base + k] * curr[k];
        }
        next[o] = layer.relu ? (sum > 0 ? sum : 0) : sum;
      }
      curr = next;
    }
    return curr;
  }

  trainOnBatch(inputs: Float64Array[], targets: Float64Array[]): number {
    const n = inputs.length;
    if (n === 0) return 0;

    const gradW = this.layers.map((l) => new Float64Array(l.w.length));
    const gradB = this.layers.map((l) => new Float64Array(l.b.length));
    let correct = 0;

    for (let r = 0; r < n; r += 1) {
      const activations: Float64Array[] = [inputs[r]];
      const preActivations: Float64Array[] = [];

      let curr = inputs[r];
      for (const layer of this.layers) {
        const z = new Float64Array(layer.outDim);
        const a = new Float64Array(layer.outDim);
        for (let o = 0; o < layer.outDim; o += 1) {
          let sum = layer.b[o];
          const base = o * layer.inDim;
          for (let k = 0; k < layer.inDim; k += 1) {
            sum += layer.w[base + k] * curr[k];
          }
          z[o] = sum;
          a[o] = layer.relu ? (sum > 0 ? sum : 0) : sum;
        }
        preActivations.push(z);
        activations.push(a);
        curr = a;
      }

      // Softmax + cross-entropy gradient
      const logits = curr;
      const maxL = Math.max(logits[0], logits[1], logits[2]);
      const e0 = Math.exp(logits[0] - maxL);
      const e1 = Math.exp(logits[1] - maxL);
      const e2 = Math.exp(logits[2] - maxL);
      const sumE = e0 + e1 + e2 + EPS;
      const probs = [e0 / sumE, e1 / sumE, e2 / sumE];

      const predCls = probs[0] >= probs[1] && probs[0] >= probs[2] ? 0 : probs[1] >= probs[2] ? 1 : 2;
      const tgt = targets[r];
      const tgtCls = tgt[0] >= tgt[1] && tgt[0] >= tgt[2] ? 0 : tgt[1] >= tgt[2] ? 1 : 2;
      if (predCls === tgtCls) correct += 1;

      let delta = new Float64Array([
        (probs[0] - tgt[0]) / n,
        (probs[1] - tgt[1]) / n,
        (probs[2] - tgt[2]) / n,
      ]);

      for (let li = this.layers.length - 1; li >= 0; li -= 1) {
        const layer = this.layers[li];
        const prevA = activations[li];
        const z = preActivations[li];
        const gw = gradW[li];
        const gb = gradB[li];

        const nextDelta = li > 0 ? new Float64Array(layer.inDim) : null;

        for (let o = 0; o < layer.outDim; o += 1) {
          const d = layer.relu && z[o] <= 0 ? 0 : delta[o];
          gb[o] += d;
          const base = o * layer.inDim;
          for (let k = 0; k < layer.inDim; k += 1) {
            gw[base + k] += d * prevA[k];
            if (nextDelta) {
              nextDelta[k] += d * layer.w[base + k];
            }
          }
        }
        if (nextDelta) {
          delta = nextDelta;
        }
      }
    }

    // Global gradient norm clipping (clipNorm = 1.0)
    let normSq = 0;
    for (let li = 0; li < this.layers.length; li += 1) {
      for (const v of gradW[li]) normSq += v * v;
      for (const v of gradB[li]) normSq += v * v;
    }
    const norm = Math.sqrt(normSq);
    const clipScale = norm > 1.0 ? 1.0 / norm : 1.0;

    // AdamW step
    this.step += 1;
    const beta1 = 0.9;
    const beta2 = 0.999;
    const adamEps = 1e-8;
    const weightDecay = 0.01;
    const bc1 = 1 - Math.pow(beta1, this.step);
    const bc2 = 1 - Math.pow(beta2, this.step);

    for (let li = 0; li < this.layers.length; li += 1) {
      const layer = this.layers[li];
      const gw = gradW[li];
      const gb = gradB[li];
      for (let idx = 0; idx < layer.w.length; idx += 1) {
        const g = gw[idx] * clipScale;
        layer.mw[idx] = beta1 * layer.mw[idx] + (1 - beta1) * g;
        layer.vw[idx] = beta2 * layer.vw[idx] + (1 - beta2) * g * g;
        const mHat = layer.mw[idx] / bc1;
        const vHat = layer.vw[idx] / bc2;
        layer.w[idx] -= this.lr * (mHat / (Math.sqrt(vHat) + adamEps) + weightDecay * layer.w[idx]);
      }
      for (let idx = 0; idx < layer.b.length; idx += 1) {
        const g = gb[idx] * clipScale;
        layer.mb[idx] = beta1 * layer.mb[idx] + (1 - beta1) * g;
        layer.vb[idx] = beta2 * layer.vb[idx] + (1 - beta2) * g * g;
        const mHat = layer.mb[idx] / bc1;
        const vHat = layer.vb[idx] / bc2;
        layer.b[idx] -= this.lr * (mHat / (Math.sqrt(vHat) + adamEps));
      }
    }

    return (correct / n) * 100;
  }
}

function percentChange(previous: number, current: number): number | null {
  if (Math.abs(previous) <= EPS) return null;
  return (100.0 * (current - previous)) / Math.abs(previous);
}

export function runNeuraLibAgent(
  bars: OhlcBar[],
  cfg: NeuraLibAgentConfig = DEFAULT_NEURALIB_CONFIG
): NeuraLibAgentReport {
  const n = bars.length;
  const seqLen = Math.max(5, Math.min(60, cfg.sequenceLen));
  const modelInputCount = seqLen * FEATURE_COUNT;
  const fastLength = Math.min(cfg.maFast, cfg.maSlow - 1);
  const slowLength = Math.max(cfg.maSlow, fastLength + 1);
  const fastAlpha = 2.0 / (fastLength + 1.0);
  const slowAlpha = 2.0 / (slowLength + 1.0);

  const closes = bars.map((b) => b.close);
  const diffs = new Float64Array(n);
  const stepVol = new Array<number | null>(n).fill(null);
  const adaptiveMA = new Float64Array(n);

  for (let i = 0; i < n; i += 1) {
    diffs[i] = i === 0 ? 0 : closes[i] - closes[i - 1];

    if (i >= cfg.volLen) {
      let mean = 0;
      for (let k = i - cfg.volLen + 1; k <= i; k += 1) mean += diffs[k];
      mean /= cfg.volLen;
      let varSum = 0;
      for (let k = i - cfg.volLen + 1; k <= i; k += 1) {
        const d = diffs[k] - mean;
        varSum += d * d;
      }
      stepVol[i] = Math.sqrt(varSum / cfg.volLen);
    }

    if (i === 0) {
      adaptiveMA[i] = closes[i];
    } else if (i < cfg.maLen) {
      adaptiveMA[i] = adaptiveMA[i - 1] + slowAlpha * (closes[i] - adaptiveMA[i - 1]);
    } else {
      let maPath = 0;
      for (let k = i - cfg.maLen + 1; k <= i; k += 1) {
        maPath += Math.abs(closes[k] - closes[k - 1]);
      }
      const maMove = Math.abs(closes[i] - closes[i - cfg.maLen]);
      const efficiency = maMove / Math.max(maPath, EPS);
      const adaptiveAlpha = Math.pow(efficiency * (fastAlpha - slowAlpha) + slowAlpha, 2.0);
      adaptiveMA[i] = adaptiveMA[i - 1] + adaptiveAlpha * (closes[i] - adaptiveMA[i - 1]);
    }
  }

  // Feature arrays
  const priceReturn = new Array<number | null>(n).fill(null);
  const maSlope = new Array<number | null>(n).fill(null);
  const maDistance = new Array<number | null>(n).fill(null);

  for (let i = 0; i < n; i += 1) {
    if (i >= 1) {
      priceReturn[i] = percentChange(closes[i - 1], closes[i]);
      maSlope[i] = percentChange(adaptiveMA[i - 1], adaptiveMA[i]);
    }
    maDistance[i] = percentChange(adaptiveMA[i], closes[i]);
  }

  const stateReady = (idx: number): boolean => {
    if (idx - (seqLen - 1) < 1) return false;
    for (let k = idx - seqLen + 1; k <= idx; k += 1) {
      if (priceReturn[k] === null || maSlope[k] === null || maDistance[k] === null) {
        return false;
      }
    }
    return true;
  };

  const buildStateRow = (idx: number): Float64Array => {
    const row = new Float64Array(modelInputCount);
    let ptr = 0;
    for (let k = idx - seqLen + 1; k <= idx; k += 1) {
      row[ptr++] = priceReturn[k] as number;
      row[ptr++] = maSlope[k] as number;
      row[ptr++] = maDistance[k] as number;
    }
    return row;
  };

  // Rolling WindowDataset with Z-score input scaling
  const datasetInputs: Float64Array[] = [];
  const datasetTargets: Float64Array[] = [];
  let scalerMean = new Float64Array(modelInputCount);
  let scalerStd = new Float64Array(modelInputCount).fill(1);

  const recomputeScaler = () => {
    const rows = datasetInputs.length;
    if (rows === 0) return;
    scalerMean = new Float64Array(modelInputCount);
    scalerStd = new Float64Array(modelInputCount);
    for (const row of datasetInputs) {
      for (let c = 0; c < modelInputCount; c += 1) scalerMean[c] += row[c];
    }
    for (let c = 0; c < modelInputCount; c += 1) scalerMean[c] /= rows;
    for (const row of datasetInputs) {
      for (let c = 0; c < modelInputCount; c += 1) {
        const d = row[c] - scalerMean[c];
        scalerStd[c] += d * d;
      }
    }
    for (let c = 0; c < modelInputCount; c += 1) {
      scalerStd[c] = Math.max(Math.sqrt(scalerStd[c] / rows), 1e-6);
    }
  };

  const scaleVector = (v: Float64Array): Float64Array => {
    const out = new Float64Array(v.length);
    for (let c = 0; c < v.length; c += 1) {
      out[c] = (v[c] - scalerMean[c]) / scalerStd[c];
    }
    return out;
  };

  const model = new NeuraLibMlp(modelInputCount, cfg.hiddenUnits, cfg.learningRate, cfg.seed);
  let modelReady = false;
  let lastAccuracy: number | null = null;

  // Adapt minTrainingRows gracefully if bar count is modest, while honoring default 50 when enough history exists
  const warmupBars = Math.max(cfg.maLen, cfg.volLen);
  const availableTrainable = Math.max(0, n - (warmupBars + cfg.horizon + seqLen + 5));
  const effectiveMinRows = Math.min(cfg.minTrainingRows, Math.max(20, Math.floor(availableTrainable * 0.35)));
  const lastBarIndex = Math.max(0, n - 1);

  const emaAlpha = 2.0 / (Math.max(1, cfg.smooth) + 1.0);
  let prevGaugeEma: number | null = null;
  const gaugeSeries: Array<number | null> = new Array(n).fill(null);

  const points: NeuraLibBarPoint[] = [];

  for (let i = 0; i < n; i += 1) {
    const historyReady = i > warmupBars + cfg.horizon + seqLen + 5;

    if (historyReady && i - cfg.horizon >= 0 && stateReady(i - cfg.horizon)) {
      const baseIdx = i - cfg.horizon;
      const histMove = percentChange(closes[baseIdx], closes[i]);
      const histVol = stepVol[baseIdx];
      if (histMove !== null && histVol !== null) {
        const volBasis =
          (100.0 * histVol * Math.sqrt(cfg.horizon)) / Math.max(Math.abs(closes[baseIdx]), EPS);
        if (volBasis > EPS) {
          const score = histMove / volBasis;
          const target =
            score > cfg.neutralThreshold
              ? new Float64Array([0, 0, 1])
              : score < -cfg.neutralThreshold
              ? new Float64Array([1, 0, 0])
              : new Float64Array([0, 1, 0]);
          datasetInputs.push(buildStateRow(baseIdx));
          datasetTargets.push(target);
          if (datasetInputs.length > cfg.maxTrainingRows) {
            datasetInputs.shift();
            datasetTargets.shift();
          }
        }
      }
    }

    const trainingZone = i >= lastBarIndex - cfg.trainWindow;
    const trainingDue = trainingZone && i % cfg.trainStride === 0;
    if (trainingDue && datasetInputs.length >= effectiveMinRows) {
      recomputeScaler();
      const scaledBatch = datasetInputs.map(scaleVector);
      for (let epoch = 0; epoch < 8; epoch += 1) {
        lastAccuracy = model.trainOnBatch(scaledBatch, datasetTargets);
      }
      modelReady = true;
    }

    let pBear: number | null = null;
    let pNeutral: number | null = null;
    let pBull: number | null = null;
    let trendGauge: number | null = null;
    let confidence: number | null = null;

    if (modelReady && stateReady(i)) {
      const scaled = scaleVector(buildStateRow(i));
      const logits = model.predictLogits(scaled);
      const maxLogit = Math.max(logits[0], logits[1], logits[2]);
      const temp = Math.max(0.1, cfg.temperature);
      const expBear = Math.exp((logits[0] - maxLogit) / temp);
      const expNeutral = Math.exp((logits[1] - maxLogit) / temp);
      const expBull = Math.exp((logits[2] - maxLogit) / temp);
      const total = expBear + expNeutral + expBull;
      if (total > EPS) {
        pBear = (100.0 * expBear) / total;
        pNeutral = (100.0 * expNeutral) / total;
        pBull = (100.0 * expBull) / total;
        const rawGauge = 50.0 + 0.5 * (pBear - pBull);
        prevGaugeEma =
          prevGaugeEma === null ? rawGauge : prevGaugeEma + emaAlpha * (rawGauge - prevGaugeEma);
        trendGauge = prevGaugeEma;
        confidence = Math.max(pBear, pBull);
      }
    }

    gaugeSeries[i] = trendGauge;

    // Pine Script Section 10 Signal Generation:
    // crossOutOversold = ta.crossover(trendGauge, oversoldInput)
    // crossOutOverbought = ta.crossunder(trendGauge, overboughtInput)
    // bullishRotation = pivotlow(trendGauge, 1, 2) <= oversoldInput
    // bearishRotation = pivothigh(trendGauge, 1, 2) >= overboughtInput
    const prevGauge = i > 0 ? gaugeSeries[i - 1] : null;
    const crossOutOversold =
      trendGauge !== null &&
      prevGauge !== null &&
      prevGauge <= cfg.oversold &&
      trendGauge > cfg.oversold;
    const crossOutOverbought =
      trendGauge !== null &&
      prevGauge !== null &&
      prevGauge >= cfg.overbought &&
      trendGauge < cfg.overbought;

    let bullishRotation = false;
    let bearishRotation = false;
    if (i >= 3) {
      const gL = gaugeSeries[i - 3];
      const gC = gaugeSeries[i - 2];
      const gR1 = gaugeSeries[i - 1];
      const gR2 = gaugeSeries[i];
      if (gL !== null && gC !== null && gR1 !== null && gR2 !== null) {
        if (gC < gL && gC < gR1 && gC < gR2 && gC <= cfg.oversold) {
          bullishRotation = true;
        }
        if (gC > gL && gC > gR1 && gC > gR2 && gC >= cfg.overbought) {
          bearishRotation = true;
        }
      }
    }

    const buySignal = crossOutOversold || bullishRotation;
    const sellSignal = crossOutOverbought || bearishRotation;

    points.push({
      time: bars[i].time,
      close: closes[i],
      adaptiveMA: adaptiveMA[i],
      pBear,
      pNeutral,
      pBull,
      trendGauge,
      confidence,
      buySignal,
      sellSignal,
      modelReady,
    });
  }

  const last = points[points.length - 1];
  const latestOsc = last?.trendGauge ?? null;
  const stateText =
    latestOsc === null
      ? 'INITIALISING'
      : latestOsc <= cfg.oversold
      ? 'OVERSOLD'
      : latestOsc >= cfg.overbought
      ? 'OVERBOUGHT'
      : 'BALANCED';

  const directionText =
    latestOsc === null || last?.pBull === null || last?.pBear === null
      ? 'Waiting for model'
      : last.pBull > last.pBear
      ? 'BULLISH'
      : last.pBear > last.pBull
      ? 'BEARISH'
      : 'NEUTRAL';

  return {
    points,
    latest: {
      stateText,
      directionText,
      oscillator: latestOsc,
      confidence: last?.confidence ?? null,
      pBear: last?.pBear ?? null,
      pNeutral: last?.pNeutral ?? null,
      pBull: last?.pBull ?? null,
      adaptiveMA: last?.adaptiveMA ?? 0,
      modelReady,
      trainingRows: datasetInputs.length,
      categoricalAccuracyPct: lastAccuracy,
    },
  };
}
