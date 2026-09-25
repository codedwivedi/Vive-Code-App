import React, { useState } from 'react';

interface DonutChartProps {
  data: { label: string; count: number; percentage: number }[];
  size?: number;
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

export const DonutChart: React.FC<DonutChartProps> = ({ data, size = 180 }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const total = data.reduce((acc, curr) => acc + curr.count, 0);

  if (total === 0) {
    return <div className="py-8 text-center text-sm text-slate-400">No responses recorded yet</div>;
  }

  const radius = size / 2;
  const strokeWidth = 28;
  const innerRadius = radius - strokeWidth;
  const circumference = 2 * Math.PI * innerRadius;

  // Compute stroke offsets for each segment
  let accumulatedPercent = 0;
  const slices = data
    .filter((d) => d.count > 0)
    .map((item, idx) => {
      const percent = total > 0 ? item.count / total : 0;
      const strokeDasharray = `${percent * circumference} ${circumference}`;
      const strokeDashoffset = -accumulatedPercent * circumference;
      accumulatedPercent += percent;

      return {
        ...item,
        color: PALETTE[idx % PALETTE.length],
        strokeDasharray,
        strokeDashoffset,
        idx,
      };
    });

  const activeItem = hoveredIdx !== null ? slices.find((s) => s.idx === hoveredIdx) : null;

  return (
    <div className="flex flex-col sm:flex-row items-center justify-center gap-6 py-2">
      {/* SVG Donut */}
      <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="transform -rotate-90 origin-center"
        >
          {/* Background circle */}
          <circle
            cx={radius}
            cy={radius}
            r={innerRadius}
            fill="transparent"
            stroke="#f1f5f9"
            strokeWidth={strokeWidth}
          />
          {/* Segments */}
          {slices.map((slice) => {
            const isHovered = hoveredIdx === slice.idx;
            return (
              <circle
                key={slice.label}
                cx={radius}
                cy={radius}
                r={innerRadius}
                fill="transparent"
                stroke={slice.color}
                strokeWidth={isHovered ? strokeWidth + 4 : strokeWidth}
                strokeDasharray={slice.strokeDasharray}
                strokeDashoffset={slice.strokeDashoffset}
                strokeLinecap="round"
                className="transition-all duration-300 cursor-pointer"
                onMouseEnter={() => setHoveredIdx(slice.idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                style={{
                  opacity: hoveredIdx !== null && !isHovered ? 0.4 : 1,
                }}
              />
            );
          })}
        </svg>

        {/* Center Text */}
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center">
          {activeItem ? (
            <>
              <span className="text-xs font-semibold text-slate-900 max-w-[90px] truncate px-1">
                {activeItem.label}
              </span>
              <span className="text-base font-bold font-mono text-slate-800">
                {activeItem.count}
              </span>
              <span className="text-[11px] text-slate-500 font-mono">
                {activeItem.percentage}%
              </span>
            </>
          ) : (
            <>
              <span className="text-2xl font-bold font-mono text-slate-800">{total}</span>
              <span className="text-xs text-slate-500 font-medium">Total Votes</span>
            </>
          )}
        </div>
      </div>

      {/* Legend */}
      <div className="flex-1 max-w-xs space-y-1.5 w-full">
        {data.map((item, idx) => {
          const color = PALETTE[idx % PALETTE.length];
          const isHovered = hoveredIdx === idx;

          return (
            <div
              key={item.label}
              className={`flex items-center justify-between text-xs py-1 px-1.5 rounded transition-colors cursor-pointer ${
                isHovered ? 'bg-slate-100' : 'hover:bg-slate-50'
              }`}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
            >
              <div className="flex items-center gap-2 truncate">
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
                <span
                  className={`truncate ${
                    isHovered ? 'font-semibold text-slate-900' : 'text-slate-700'
                  }`}
                >
                  {item.label}
                </span>
              </div>
              <div className="flex items-center gap-2 text-slate-500 font-mono shrink-0 pl-2">
                <span>{item.count}</span>
                <span className="text-slate-400 text-[11px]">({item.percentage}%)</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
