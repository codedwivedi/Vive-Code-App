import React, { useState } from 'react';

interface BubbleChartProps {
  data: { label: string; count: number; percentage: number }[];
}

const BUBBLE_COLORS = [
  { bg: 'bg-indigo-50 border-indigo-200 text-indigo-900', active: 'bg-indigo-600 text-white border-indigo-600', dot: 'bg-indigo-500' },
  { bg: 'bg-teal-50 border-teal-200 text-teal-900', active: 'bg-teal-600 text-white border-teal-600', dot: 'bg-teal-500' },
  { bg: 'bg-amber-50 border-amber-200 text-amber-900', active: 'bg-amber-600 text-white border-amber-600', dot: 'bg-amber-500' },
  { bg: 'bg-sky-50 border-sky-200 text-sky-900', active: 'bg-sky-600 text-white border-sky-600', dot: 'bg-sky-500' },
  { bg: 'bg-purple-50 border-purple-200 text-purple-900', active: 'bg-purple-600 text-white border-purple-600', dot: 'bg-purple-500' },
  { bg: 'bg-rose-50 border-rose-200 text-rose-900', active: 'bg-rose-600 text-white border-rose-600', dot: 'bg-rose-500' },
  { bg: 'bg-emerald-50 border-emerald-200 text-emerald-900', active: 'bg-emerald-600 text-white border-emerald-600', dot: 'bg-emerald-500' },
];

export const BubbleChart: React.FC<BubbleChartProps> = ({ data }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (!data || data.length === 0) {
    return <div className="py-8 text-center text-sm text-slate-400">No responses recorded yet</div>;
  }

  const maxCount = Math.max(...data.map((d) => d.count), 1);
  const totalVotes = data.reduce((acc, curr) => acc + curr.count, 0);

  return (
    <div className="space-y-6 pt-2">
      {/* Interactive Visual Bubble Cluster */}
      <div className="bg-slate-50/70 border border-slate-200/80 rounded-2xl p-6 min-h-[160px] flex flex-wrap items-center justify-center gap-3 relative overflow-hidden">
        {data.map((item, idx) => {
          const colorPair = BUBBLE_COLORS[idx % BUBBLE_COLORS.length];
          const isHovered = hoveredIdx === idx;
          const ratio = maxCount > 0 ? item.count / maxCount : 0;

          // Compute responsive scale multiplier based on votes
          // Minimum padding for 0 votes, larger presence for popular bubbles
          const paddingClass =
            item.count === 0
              ? 'px-3 py-1.5 text-xs'
              : ratio > 0.6
              ? 'px-5 py-3 text-sm font-semibold'
              : 'px-4 py-2 text-xs font-medium';

          return (
            <div
              key={item.label}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className={`rounded-full border transition-all duration-300 cursor-pointer flex items-center gap-2 shadow-2xs select-none ${
                paddingClass
              } ${
                isHovered
                  ? `${colorPair.active} shadow-md scale-105 ring-4 ring-indigo-100`
                  : item.count > 0
                  ? `${colorPair.bg} hover:border-slate-300`
                  : 'bg-white/80 border-slate-200 text-slate-400 opacity-60'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  isHovered ? 'bg-white' : colorPair.dot
                }`}
              />
              <span>{item.label}</span>
              <span
                className={`text-[11px] font-mono px-2 py-0.5 rounded-full transition-colors ${
                  isHovered
                    ? 'bg-white/25 text-white'
                    : 'bg-white text-slate-700 shadow-2xs border border-slate-100'
                }`}
              >
                {item.count} {item.count === 1 ? 'vote' : 'votes'} ({item.percentage}%)
              </span>
            </div>
          );
        })}
      </div>

      {/* Breakdown ranking list */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
          <span>Bubble Ranking Breakdown</span>
          <span className="font-mono text-slate-400">{totalVotes} total votes recorded</span>
        </div>

        {data.map((item, idx) => {
          const isHovered = hoveredIdx === idx;
          return (
            <div
              key={item.label}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className={`p-2.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                isHovered ? 'bg-slate-100 border-slate-300' : 'bg-white border-slate-100 hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-5 h-5 rounded-full bg-slate-100 text-slate-600 font-mono text-[11px] font-bold flex items-center justify-center shrink-0">
                  {idx + 1}
                </span>
                <span className={`text-xs truncate ${isHovered ? 'font-bold text-slate-900' : 'text-slate-700'}`}>
                  {item.label}
                </span>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <div className="w-24 sm:w-36 h-2.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-indigo-600 rounded-full transition-all duration-500"
                    style={{ width: `${item.percentage}%` }}
                  />
                </div>
                <span className="text-xs font-mono font-medium text-slate-700 w-16 text-right">
                  {item.count} ({item.percentage}%)
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
