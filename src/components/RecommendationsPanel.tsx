import { AlertTriangle, CheckCircle2, ShieldAlert, Wrench } from 'lucide-react';
import type { CalculatorConfig, RecommendationItem } from '../types/gold';

interface RecommendationsPanelProps {
  config: CalculatorConfig;
  recommendations: RecommendationItem[];
  onApplyPatch: (patch: Partial<CalculatorConfig>) => void;
  onUpdateRiskPct: (pct: number) => void;
}

export function RecommendationsPanel({
  config,
  recommendations,
  onApplyPatch,
  onUpdateRiskPct,
}: RecommendationsPanelProps) {
  return (
    <section id="recommendations" className="mx-auto max-w-[1440px] px-6 pb-14 pt-4">
      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Recommended Improvements &amp; Risk Optimization
            </h2>
            <p className="mt-0.5 text-sm text-slate-600">
              Calculated automatically from your account balance, spread, stop-loss distance, and live Yahoo Finance Gold ATR volatility.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-600">Max Risk Rule:</span>
            <div className="inline-flex rounded-lg bg-slate-100 p-1">
              {[1, 2, 5].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => onUpdateRiskPct(pct)}
                  className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1 font-mono text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                    config.maxRiskPercent === pct
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {pct}%
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {recommendations.map((rec) => {
            const Icon =
              rec.severity === 'critical'
                ? ShieldAlert
                : rec.severity === 'warning'
                ? AlertTriangle
                : CheckCircle2;

            const iconColor =
              rec.severity === 'critical'
                ? 'text-red-700'
                : rec.severity === 'warning'
                ? 'text-amber-700'
                : 'text-emerald-700';

            const severityLabel =
              rec.severity === 'critical'
                ? 'Critical Risk'
                : rec.severity === 'warning'
                ? 'Margin Drag'
                : 'Optimization';

            return (
              <article
                key={rec.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/50 p-5 space-y-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${iconColor}`}>
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{severityLabel}</span>
                    </span>
                    <span className="font-mono text-xs font-medium text-slate-600 tabular-nums">
                      {rec.metricImpact}
                    </span>
                  </div>

                  <h3 className="text-sm font-bold text-slate-900 leading-snug">{rec.title}</h3>

                  <p className="text-xs leading-relaxed text-slate-600">{rec.diagnosis}</p>
                  <p className="text-xs leading-relaxed text-slate-800 font-medium">
                    {rec.recommendation}
                  </p>
                </div>

                {rec.applyLabel && rec.patch && (
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => onApplyPatch(rec.patch!)}
                      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-900 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 cursor-pointer"
                    >
                      <Wrench className="h-3.5 w-3.5 text-amber-700" />
                      <span>{rec.applyLabel}</span>
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
