import React, { useState } from 'react';

interface BarChartProps {
  data: { label: string; count: number; percentage: number }[];
  colorTheme?: 'indigo' | 'emerald' | 'amber' | 'sky';
  horizontal?: boolean;
}

const PALETTE = [
  '#4f46e5', // indigo-600
  '#0d9488', // teal-600
  '#ea580c', // orange-600
  '#0284c7', // sky-600
  '#8b5cf6', // violet-600
  '#16a34a', // green-600
  '#d97706', // amber-600
  '#e11d48', // rose-600
];

export const BarChart: React.FC<BarChartProps> = ({ data, horizontal = false }) => {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  if (!data || data.length === 0) {
    return <div className="py-8 text-center text-sm text-slate-400">No responses recorded yet</div>;
  }

  const maxCount = Math.max(...data.map((d) => d.count), 1);

  if (horizontal) {
    return (
      <div className="space-y-3 pt-2">
        {data.map((item, idx) => {
          const barColor = PALETTE[idx % PALETTE.length];
          const isHovered = hoveredIndex === idx;

          return (
            <div
              key={item.label}
              className="group cursor-pointer"
              onMouseEnter={() => setHoveredIndex(idx)}
              onMouseLeave={() => setHoveredIndex(null)}
            >
              <div className="flex items-center justify-between text-xs mb-1">
                <span className={`font-medium transition-colors ${isHovered ? 'text-slate-900 font-semibold' : 'text-slate-700'}`}>
                  {item.label}
                </span>
                <span className="text-slate-500 font-mono">
                  {item.count} {item.count === 1 ? 'vote' : 'votes'} ({item.percentage}%)
                </span>
              </div>
              <div className="h-4 w-full bg-slate-100 rounded-md overflow-hidden relative">
                <div
                  className="h-full rounded-md transition-all duration-500 ease-out"
                  style={{
                    width: `${Math.max(item.percentage, item.count > 0 ? 3 : 0)}%`,
                    backgroundColor: barColor,
                    opacity: hoveredIndex !== null && !isHovered ? 0.45 : 1,
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  // Vertical Bar Chart
  const chartHeight = 180;

  return (
    <div className="pt-4">
      <div className="flex items-end justify-around gap-2 h-44 border-b border-slate-200 pb-2 px-2">
        {data.map((item, idx) => {
          const heightPercent = maxCount > 0 ? (item.count / maxCount) * 100 : 0;
          const barHeightPx = (heightPercent / 100) * (chartHeight - 40);
          const barColor = PALETTE[idx % PALETTE.length];
          const isHovered = hoveredIndex === idx;

          return (
            <div
              key={item.label}
              className="flex-1 flex flex-col items-center justify-end h-full group relative cursor-pointer min-w-[2.5rem] max-w-[5rem]"
              onMouseEnter={() => setHoveredIndex(idx)}
              onMouseLeave={() => setHoveredIndex(null)}
            >
              {/* Tooltip */}
              {isHovered && (
                <div className="absolute -top-10 z-20 bg-slate-900 text-white text-xs px-2.5 py-1 rounded shadow-lg whitespace-nowrap pointer-events-none transform -translate-y-1">
                  <div className="font-semibold">{item.label}</div>
                  <div className="text-slate-300">
                    {item.count} {item.count === 1 ? 'response' : 'responses'} ({item.percentage}%)
                  </div>
                </div>
              )}

              {/* Value indicator above bar */}
              <span
                className={`text-xs font-mono font-medium mb-1 transition-colors ${
                  isHovered ? 'text-slate-900 font-bold' : 'text-slate-500'
                }`}
              >
                {item.count}
              </span>

              {/* Bar */}
              <div
                className="w-full rounded-t-md transition-all duration-300 ease-out"
                style={{
                  height: `${Math.max(barHeightPx, item.count > 0 ? 8 : 2)}px`,
                  backgroundColor: barColor,
                  opacity: hoveredIndex !== null && !isHovered ? 0.4 : 1,
                  transform: isHovered ? 'scaleY(1.02)' : 'scaleY(1)',
                  transformOrigin: 'bottom',
                }}
              />
            </div>
          );
        })}
      </div>

      {/* X-Axis labels */}
      <div className="flex justify-around gap-2 pt-2 px-2">
        {data.map((item, idx) => (
          <div
            key={item.label}
            className="flex-1 text-center min-w-[2.5rem] max-w-[5rem]"
            title={item.label}
          >
            <p
              className={`text-xs truncate transition-colors ${
                hoveredIndex === idx ? 'text-slate-900 font-semibold' : 'text-slate-600'
              }`}
            >
              {item.label}
            </p>
            <p className="text-[11px] text-slate-400 font-mono">{item.percentage}%</p>
          </div>
        ))}
      </div>
    </div>
  );
};
