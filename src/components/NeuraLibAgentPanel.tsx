import { useMemo, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import type { NeuraLibAgentConfig, NeuraLibAgentReport } from '../types/strategy';
import { formatUsd } from '../utils/goldCalculations';
import { DEFAULT_NEURALIB_CONFIG } from '../utils/neuraLibAgent';

interface NeuraLibAgentPanelProps {
  report: NeuraLibAgentReport;
  agentConfig: NeuraLibAgentConfig;
  onUpdateAgentConfig: (patch: Partial<NeuraLibAgentConfig>) => void;
  onResetAgentConfig: () => void;
}

export function NeuraLibAgentPanel({
  report,
  agentConfig,
  onUpdateAgentConfig,
  onResetAgentConfig,
}: NeuraLibAgentPanelProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [showParams, setShowParams] = useState<boolean>(false);

  const trainedPoints = useMemo(() => {
    return report.points.filter((p) => p.trendGauge !== null);
  }, [report.points]);

  const width = 760;
  const height = 210;
  const padL = 44;
  const padR = 20;
  const padT = 16;
  const padB = 24;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const xOf = (idx: number) =>
    trainedPoints.length > 1
      ? padL + (idx / (trainedPoints.length - 1)) * plotW
      : padL + plotW / 2;
  const yOf = (val: number) => padT + ((100 - Math.max(0, Math.min(100, val))) / 100) * plotH;

  const gaugePath = trainedPoints
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOf(p.trendGauge ?? 50).toFixed(1)}`)
    .join(' ');

  const confPath = trainedPoints
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOf(p.confidence ?? 50).toFixed(1)}`)
    .join(' ');

  const activePoint =
    hoverIdx !== null ? trainedPoints[hoverIdx] : trainedPoints[trainedPoints.length - 1];

  const { latest } = report;
  const dirColor =
    latest.directionText === 'BULLISH'
      ? 'text-emerald-700'
      : latest.directionText === 'BEARISH'
      ? 'text-red-700'
      : 'text-slate-700';

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-xs font-medium text-slate-500">
            NeuraLib MLP Agent ({agentConfig.sequenceLen}×3 inputs → {agentConfig.hiddenUnits} → {agentConfig.hiddenUnits} → 3 Softmax)
          </div>
          <h3 className="text-sm font-bold text-slate-900">
            AI Trend Detector PRO — Live Agent Inference &amp; Oscillator
          </h3>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowParams((s) => !s)}
            className="whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            {showParams ? 'Hide Agent Inputs' : 'Tune Agent Inputs'}
          </button>
          <button
            type="button"
            onClick={onResetAgentConfig}
            className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
            title="Reset NeuraLib defaults"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* Dashboard Telemetry Grid (Section 13 of Pine Script) */}
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-slate-200 bg-slate-200 sm:grid-cols-3 lg:grid-cols-6">
        <div className="bg-white px-3 py-2.5">
          <div className="text-[11px] font-medium text-slate-500">Regime State</div>
          <div className="mt-0.5 font-mono text-xs font-bold text-slate-900">{latest.stateText}</div>
        </div>
        <div className="bg-white px-3 py-2.5">
          <div className="text-[11px] font-medium text-slate-500">Bias Direction</div>
          <div className={`mt-0.5 font-mono text-xs font-bold ${dirColor}`}>
            {latest.directionText}
          </div>
        </div>
        <div className="bg-white px-3 py-2.5">
          <div className="text-[11px] font-medium text-slate-500">Oscillator</div>
          <div className="mt-0.5 font-mono text-xs font-bold text-slate-900 tabular-nums">
            {latest.oscillator !== null ? latest.oscillator.toFixed(1) : '—'}
          </div>
        </div>
        <div className="bg-white px-3 py-2.5">
          <div className="text-[11px] font-medium text-slate-500">Confidence</div>
          <div className="mt-0.5 font-mono text-xs font-bold text-slate-900 tabular-nums">
            {latest.confidence !== null ? `${latest.confidence.toFixed(1)}%` : '—'}
          </div>
        </div>
        <div className="bg-white px-3 py-2.5">
          <div className="text-[11px] font-medium text-slate-500">Adaptive MA ({agentConfig.maLen})</div>
          <div className="mt-0.5 font-mono text-xs font-bold text-slate-900 tabular-nums">
            {formatUsd(latest.adaptiveMA)}
          </div>
        </div>
        <div className="bg-white px-3 py-2.5">
          <div className="text-[11px] font-medium text-slate-500">Model Status</div>
          <div className="mt-0.5 font-mono text-xs font-bold text-slate-900 tabular-nums">
            {latest.modelReady
              ? `TRAINED · ${
                  latest.categoricalAccuracyPct !== null
                    ? `${latest.categoricalAccuracyPct.toFixed(0)}% acc`
                    : `${latest.trainingRows} rows`
                }`
              : `LEARNING (${latest.trainingRows})`}
          </div>
        </div>
      </div>

      {/* Probability Breakdown Bar */}
      {latest.pBull !== null && latest.pNeutral !== null && latest.pBear !== null && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-mono tabular-nums">
            <span className="font-semibold text-emerald-700">
              Bullish {latest.pBull.toFixed(1)}%
            </span>
            <span className="text-slate-600">Neutral {latest.pNeutral.toFixed(1)}%</span>
            <span className="font-semibold text-red-700">Bearish {latest.pBear.toFixed(1)}%</span>
          </div>
          <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-200">
            <div style={{ width: `${latest.pBull}%` }} className="bg-emerald-600" />
            <div style={{ width: `${latest.pNeutral}%` }} className="bg-slate-400" />
            <div style={{ width: `${latest.pBear}%` }} className="bg-red-600" />
          </div>
        </div>
      )}

      {/* Collapsible Hyperparameter Controls */}
      {showParams && (
        <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-white p-3.5 sm:grid-cols-4">
          <div className="space-y-1">
            <label className="block text-[11px] font-semibold text-slate-600">
              Adaptive MA Len ({DEFAULT_NEURALIB_CONFIG.maLen})
            </label>
            <input
              type="number"
              min="5"
              max="200"
              value={agentConfig.maLen}
              onChange={(e) => {
                const v = parseInt(e.target.value, 10);
                if (Number.isFinite(v) && v >= 5 && v <= 200) onUpdateAgentConfig({ maLen: v });
              }}
              className="w-full rounded border border-slate-300 px-2 py-1 font-mono text-xs tabular-nums"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] font-semibold text-slate-600">
              Horizon Bars ({DEFAULT_NEURALIB_CONFIG.horizon})
            </label>
            <input
              type="number"
              min="1"
              max="60"
              value={agentConfig.horizon}
              onChange={(e) => {
                const v = parseInt(e.target.value, 10);
                if (Number.isFinite(v) && v >= 1 && v <= 60) onUpdateAgentConfig({ horizon: v });
              }}
              className="w-full rounded border border-slate-300 px-2 py-1 font-mono text-xs tabular-nums"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] font-semibold text-slate-600">
              Neutral Thresh ({DEFAULT_NEURALIB_CONFIG.neutralThreshold})
            </label>
            <input
              type="number"
              min="0.1"
              max="3.0"
              step="0.05"
              value={agentConfig.neutralThreshold}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                if (Number.isFinite(v) && v >= 0.05 && v <= 3.0) {
                  onUpdateAgentConfig({ neutralThreshold: v });
                }
              }}
              className="w-full rounded border border-slate-300 px-2 py-1 font-mono text-xs tabular-nums"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] font-semibold text-slate-600">
              Hidden Neurons ({DEFAULT_NEURALIB_CONFIG.hiddenUnits})
            </label>
            <input
              type="number"
              min="4"
              max="32"
              value={agentConfig.hiddenUnits}
              onChange={(e) => {
                const v = parseInt(e.target.value, 10);
                if (Number.isFinite(v) && v >= 4 && v <= 32) {
                  onUpdateAgentConfig({ hiddenUnits: v });
                }
              }}
              className="w-full rounded border border-slate-300 px-2 py-1 font-mono text-xs tabular-nums"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] font-semibold text-slate-600">
              Feature Window ({DEFAULT_NEURALIB_CONFIG.sequenceLen})
            </label>
            <input
              type="number"
              min="5"
              max="40"
              value={agentConfig.sequenceLen}
              onChange={(e) => {
                const v = parseInt(e.target.value, 10);
                if (Number.isFinite(v) && v >= 5 && v <= 40) {
                  onUpdateAgentConfig({ sequenceLen: v });
                }
              }}
              className="w-full rounded border border-slate-300 px-2 py-1 font-mono text-xs tabular-nums"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] font-semibold text-slate-600">
              Oversold Lvl ({DEFAULT_NEURALIB_CONFIG.oversold})
            </label>
            <input
              type="number"
              min="1"
              max="45"
              step="1"
              value={agentConfig.oversold}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                if (Number.isFinite(v) && v >= 1 && v < 50) {
                  onUpdateAgentConfig({ oversold: v });
                }
              }}
              className="w-full rounded border border-slate-300 px-2 py-1 font-mono text-xs tabular-nums"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] font-semibold text-slate-600">
              Overbought Lvl ({DEFAULT_NEURALIB_CONFIG.overbought})
            </label>
            <input
              type="number"
              min="55"
              max="99"
              step="1"
              value={agentConfig.overbought}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                if (Number.isFinite(v) && v > 50 && v <= 99) {
                  onUpdateAgentConfig({ overbought: v });
                }
              }}
              className="w-full rounded border border-slate-300 px-2 py-1 font-mono text-xs tabular-nums"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] font-semibold text-slate-600">
              Smoothing EMA ({DEFAULT_NEURALIB_CONFIG.smooth})
            </label>
            <input
              type="number"
              min="1"
              max="30"
              value={agentConfig.smooth}
              onChange={(e) => {
                const v = parseInt(e.target.value, 10);
                if (Number.isFinite(v) && v >= 1 && v <= 30) {
                  onUpdateAgentConfig({ smooth: v });
                }
              }}
              className="w-full rounded border border-slate-300 px-2 py-1 font-mono text-xs tabular-nums"
            />
          </div>
        </div>
      )}

      {/* AI Trend Oscillator Plot */}
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums">
            {activePoint ? (
              <>
                <span className="font-sans text-slate-500">
                  {new Date(activePoint.time).toLocaleString([], {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
                <span>Gold {formatUsd(activePoint.close)}</span>
                <span>AMA {formatUsd(activePoint.adaptiveMA)}</span>
                <span className="font-semibold text-slate-900">
                  Osc {(activePoint.trendGauge ?? 50).toFixed(1)}
                </span>
                <span className="text-slate-600">
                  Conf {(activePoint.confidence ?? 0).toFixed(1)}%
                </span>
              </>
            ) : (
              <span className="text-slate-500">Waiting for training warmup</span>
            )}
          </div>

          <div className="flex items-center gap-3 text-[11px] text-slate-600">
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-0.5 w-3 bg-slate-900" /> Oscillator
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-0.5 w-3 border-t border-dashed border-slate-400" /> Confidence
            </span>
            <span className="font-semibold text-emerald-700">▲ Buy ({agentConfig.oversold})</span>
            <span className="font-semibold text-red-700">▼ Sell ({agentConfig.overbought})</span>
          </div>
        </div>

        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="h-[195px] w-full select-none"
            onMouseLeave={() => setHoverIdx(null)}
          >
            {/* Overbought & Oversold bands */}
            <rect
              x={padL}
              y={padT}
              width={plotW}
              height={Math.max(0, yOf(agentConfig.overbought) - padT)}
              fill="rgba(220, 38, 38, 0.05)"
            />
            <rect
              x={padL}
              y={yOf(agentConfig.oversold)}
              width={plotW}
              height={Math.max(0, padT + plotH - yOf(agentConfig.oversold))}
              fill="rgba(5, 150, 105, 0.06)"
            />

            {[100, agentConfig.overbought, 50, agentConfig.oversold, 0].map((lvl) => {
              const y = yOf(lvl);
              const stroke =
                lvl === agentConfig.overbought
                  ? '#dc2626'
                  : lvl === agentConfig.oversold
                  ? '#059669'
                  : '#cbd5e1';
              return (
                <g key={lvl}>
                  <line
                    x1={padL}
                    y1={y}
                    x2={width - padR}
                    y2={y}
                    stroke={stroke}
                    strokeWidth="1"
                    strokeDasharray={lvl === 50 || lvl === 100 || lvl === 0 ? '2 3' : '4 3'}
                    opacity={0.75}
                  />
                  <text
                    x={padL - 6}
                    y={y + 3.5}
                    textAnchor="end"
                    fontSize="10"
                    fontFamily="JetBrains Mono, monospace"
                    fill="#64748b"
                  >
                    {lvl.toFixed(0)}
                  </text>
                </g>
              );
            })}

            {trainedPoints.length > 1 && (
              <>
                <path
                  d={confPath}
                  fill="none"
                  stroke="#94a3b8"
                  strokeWidth="1.2"
                  strokeDasharray="3 3"
                />
                <path d={gaugePath} fill="none" stroke="#0f172a" strokeWidth="1.9" />
              </>
            )}

            {/* Buy / Sell triangle signals */}
            {trainedPoints.map((p, idx) => {
              const cx = xOf(idx);
              const cy = yOf(p.trendGauge ?? 50);
              return (
                <g key={p.time}>
                  {p.buySignal && (
                    <polygon
                      points={`${cx},${cy + 5} ${cx - 4.5},${cy + 13} ${cx + 4.5},${cy + 13}`}
                      fill="#059669"
                    />
                  )}
                  {p.sellSignal && (
                    <polygon
                      points={`${cx},${cy - 5} ${cx - 4.5},${cy - 13} ${cx + 4.5},${cy - 13}`}
                      fill="#dc2626"
                    />
                  )}
                </g>
              );
            })}

            {/* Hover hit targets */}
            {trainedPoints.map((p, idx) => {
              const sliceW = trainedPoints.length > 1 ? plotW / trainedPoints.length : plotW;
              return (
                <rect
                  key={`hit-${p.time}`}
                  x={Math.max(padL, xOf(idx) - sliceW / 2)}
                  y={padT}
                  width={Math.max(3, sliceW)}
                  height={plotH}
                  fill="transparent"
                  onMouseEnter={() => setHoverIdx(idx)}
                  className="cursor-crosshair"
                />
              );
            })}

            {hoverIdx !== null && activePoint && (
              <line
                x1={xOf(hoverIdx)}
                y1={padT}
                x2={xOf(hoverIdx)}
                y2={height - padB}
                stroke="#64748b"
                strokeWidth="1"
                strokeDasharray="2 2"
              />
            )}
          </svg>
        </div>
      </div>
    </div>
  );
}
