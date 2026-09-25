import React, { useState } from 'react';
import { ArrowDown, Filter } from 'lucide-react';

interface FunnelDataPoint {
  label: string;
  count: number;
  percentage: number;
}

interface FunnelChartProps {
  data: FunnelDataPoint[];
  title?: string;
}

export const FunnelChart: React.FC<FunnelChartProps> = ({ data, title }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (!data || data.length === 0) {
    return <div className="py-8 text-center text-xs text-slate-400">No responses recorded yet</div>;
  }

  // Sort choices from highest to lowest volume
  const sorted = [...data].sort((a, b) => b.count - a.count);
  const baselineCount = sorted[0]?.count || 1;
  const totalVotes = sorted.reduce((sum, item) => sum + item.count, 0);

  // Gradient colors for stages
  const STAGE_GRADIENTS = [
    'from-indigo-600 to-indigo-700 text-white',
    'from-indigo-500 to-indigo-600 text-white',
    'from-sky-500 to-sky-600 text-white',
    'from-teal-500 to-teal-600 text-white',
    'from-emerald-500 to-emerald-600 text-white',
    'from-slate-500 to-slate-600 text-white',
  ];

  return (
    <div className="bg-slate-50/70 border border-slate-200/80 rounded-2xl p-5 space-y-4">
      {title && (
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-indigo-600" />
            <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">{title}</h4>
          </div>
          <span className="text-[11px] text-slate-500 font-mono">
            {sorted.length} Stages · {totalVotes} Total
          </span>
        </div>
      )}

      {/* Funnel Pipeline Visual Rows */}
      <div className="space-y-3 pt-1">
        {sorted.map((item, idx) => {
          const isHovered = hoveredIdx === idx;
          // Width ratio against highest stage (minimum 25% for readability)
          const ratio = baselineCount > 0 ? item.count / baselineCount : 0;
          const stageWidthPct = Math.max(25, Math.round(ratio * 100));

          // Drop-off from previous step
          const prevCount = idx > 0 ? sorted[idx - 1].count : null;
          const dropOffPct = prevCount && prevCount > 0
            ? Math.round(((prevCount - item.count) / prevCount) * 100)
            : 0;

          const gradClass = STAGE_GRADIENTS[idx % STAGE_GRADIENTS.length];

          return (
            <div
              key={item.label}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="space-y-1.5 cursor-pointer"
            >
              {/* Drop-off connector bridge between stages */}
              {idx > 0 && (
                <div className="flex items-center justify-center gap-1.5 py-0.5 text-[10px] text-slate-400 font-mono">
                  <ArrowDown className="w-3 h-3 text-slate-400" />
                  <span>
                    {dropOffPct > 0 ? `-${dropOffPct}% drop-off from Stage ${idx}` : 'Equal volume'}
                  </span>
                </div>
              )}

              {/* Centered Funnel Stage Trapezoid Block */}
              <div className="flex justify-center">
                <div
                  style={{ width: `${stageWidthPct}%` }}
                  className={`relative rounded-xl p-3 bg-gradient-to-r ${gradClass} shadow-2xs transition-all duration-300 ${
                    isHovered
                      ? 'scale-[1.02] shadow-md ring-4 ring-indigo-200/70 z-10'
                      : 'hover:opacity-95'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2 truncate">
                      <span className="w-5 h-5 rounded-full bg-white/20 text-white font-mono text-[10px] font-bold flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <span className="font-semibold truncate">{item.label}</span>
                    </div>

                    <div className="flex items-center gap-2 font-mono text-[11px] shrink-0">
                      <span className="bg-black/20 px-2 py-0.5 rounded-full">
                        {item.count} {item.count === 1 ? 'vote' : 'votes'}
                      </span>
                      <span className="font-extrabold text-white">{item.percentage}%</span>
                    </div>
                  </div>

                  {/* Relative retention ratio */}
                  <div className="mt-1 flex items-center justify-between text-[10px] text-white/80 font-mono">
                    <span>Stage Depth: Level {idx + 1}</span>
                    <span>
                      {idx === 0
                        ? '100% Baseline'
                        : `${Math.round((item.count / baselineCount) * 100)}% of Top Choice`}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Funnel Summary Takeaway */}
      <div className="pt-3 border-t border-slate-200/80 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-600">
        <div>
          <span>Top Funnel Choice: </span>
          <strong className="text-indigo-700">{sorted[0]?.label}</strong>
          <span className="text-slate-400"> ({sorted[0]?.percentage}%)</span>
        </div>
        <div className="font-mono text-[11px] text-slate-500">
          Conversion Spread: {(sorted[0]?.percentage || 0) - (sorted[sorted.length - 1]?.percentage || 0)}%
        </div>
      </div>
    </div>
  );
};
