import React, { useState } from 'react';

interface NumberStatsProps {
  numbers: number[];
  unit?: string;
}

export const NumberStats: React.FC<NumberStatsProps> = ({ numbers, unit = '' }) => {
  const [hoveredBin, setHoveredBin] = useState<number | null>(null);

  if (numbers.length === 0) {
    return <div className="py-8 text-center text-sm text-slate-400">No numeric responses yet</div>;
  }

  const count = numbers.length;
  const sorted = [...numbers].sort((a, b) => a - b);
  const min = sorted[0];
  const max = sorted[sorted.length - 1];
  const sum = numbers.reduce((acc, curr) => acc + curr, 0);
  const avg = (sum / count).toFixed(1);

  // Median
  const mid = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 !== 0 ? sorted[mid] : ((sorted[mid - 1] + sorted[mid]) / 2).toFixed(1);

  // Create 4 to 5 distribution bins
  const range = max - min;
  const binCount = range <= 4 ? Math.max(range + 1, 1) : 4;
  const binSize = Math.max(Math.ceil((range + 1) / binCount), 1);

  const bins: { label: string; count: number; minVal: number; maxVal: number }[] = [];

  if (range === 0) {
    bins.push({
      label: `${min}${unit ? ' ' + unit : ''}`,
      count: count,
      minVal: min,
      maxVal: max,
    });
  } else {
    for (let i = 0; i < binCount; i++) {
      const bMin = min + i * binSize;
      const bMax = i === binCount - 1 ? max : min + (i + 1) * binSize - 1;
      if (bMin <= max) {
        const binItems = numbers.filter((n) => n >= bMin && (i === binCount - 1 ? n <= bMax : n <= bMax));
        bins.push({
          label: bMin === bMax ? `${bMin}` : `${bMin} - ${bMax}`,
          count: binItems.length,
          minVal: bMin,
          maxVal: bMax,
        });
      }
    }
  }

  const maxBinCount = Math.max(...bins.map((b) => b.count), 1);

  return (
    <div className="space-y-6 pt-2">
      {/* 4 Summary Metric Boxes */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-slate-50 p-3 rounded-xl border border-slate-100 text-center">
          <span className="text-[11px] font-medium text-slate-500 uppercase tracking-wider block mb-0.5">
            Average
          </span>
          <span className="text-xl font-bold font-mono text-indigo-600">
            {avg}
            {unit && <span className="text-xs font-normal text-slate-500 ml-1">{unit}</span>}
          </span>
        </div>

        <div className="bg-slate-50 p-3 rounded-xl border border-slate-100 text-center">
          <span className="text-[11px] font-medium text-slate-500 uppercase tracking-wider block mb-0.5">
            Typical (Median)
          </span>
          <span className="text-xl font-bold font-mono text-slate-800">
            {median}
            {unit && <span className="text-xs font-normal text-slate-500 ml-1">{unit}</span>}
          </span>
        </div>

        <div className="bg-slate-50 p-3 rounded-xl border border-slate-100 text-center">
          <span className="text-[11px] font-medium text-slate-500 uppercase tracking-wider block mb-0.5">
            Lowest
          </span>
          <span className="text-xl font-bold font-mono text-slate-800">
            {min}
            {unit && <span className="text-xs font-normal text-slate-500 ml-1">{unit}</span>}
          </span>
        </div>

        <div className="bg-slate-50 p-3 rounded-xl border border-slate-100 text-center">
          <span className="text-[11px] font-medium text-slate-500 uppercase tracking-wider block mb-0.5">
            Highest
          </span>
          <span className="text-xl font-bold font-mono text-slate-800">
            {max}
            {unit && <span className="text-xs font-normal text-slate-500 ml-1">{unit}</span>}
          </span>
        </div>
      </div>

      {/* Distribution Histogram */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold text-slate-600">
            Number Range Distribution {unit ? `(${unit})` : ''}
          </span>
          <span className="text-[11px] text-slate-400 font-mono">
            {count} total entries
          </span>
        </div>

        <div className="flex items-end justify-between gap-3 h-36 border-b border-slate-200 pb-2 px-3">
          {bins.map((bin, idx) => {
            const heightPercent = (bin.count / maxBinCount) * 100;
            const isHovered = hoveredBin === idx;
            const pct = Math.round((bin.count / count) * 100);

            return (
              <div
                key={bin.label}
                className="flex-1 flex flex-col items-center justify-end h-full relative cursor-pointer group"
                onMouseEnter={() => setHoveredBin(idx)}
                onMouseLeave={() => setHoveredBin(null)}
              >
                {/* Tooltip */}
                {isHovered && (
                  <div className="absolute -top-10 z-20 bg-slate-900 text-white text-xs px-2.5 py-1 rounded shadow-lg whitespace-nowrap pointer-events-none">
                    <span className="font-semibold">{bin.label} {unit}: </span>
                    <span>{bin.count} {bin.count === 1 ? 'entry' : 'entries'} ({pct}%)</span>
                  </div>
                )}

                <span
                  className={`text-xs font-mono font-medium mb-1 transition-colors ${
                    isHovered ? 'text-indigo-600 font-bold' : 'text-slate-500'
                  }`}
                >
                  {bin.count}
                </span>

                <div
                  className="w-full max-w-[4rem] rounded-t-md transition-all duration-300 ease-out"
                  style={{
                    height: `${Math.max((heightPercent / 100) * 90, bin.count > 0 ? 8 : 2)}px`,
                    backgroundColor: isHovered ? '#4338ca' : '#4f46e5',
                    opacity: hoveredBin !== null && !isHovered ? 0.4 : 1,
                  }}
                />
              </div>
            );
          })}
        </div>

        {/* X-axis labels */}
        <div className="flex justify-between gap-3 pt-2 px-3">
          {bins.map((bin, idx) => (
            <div key={bin.label} className="flex-1 text-center">
              <span
                className={`text-xs block truncate ${
                  hoveredBin === idx ? 'text-slate-900 font-semibold' : 'text-slate-600'
                }`}
              >
                {bin.label}
              </span>
              <span className="text-[10px] text-slate-400 font-mono">
                {Math.round((bin.count / count) * 100)}%
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
