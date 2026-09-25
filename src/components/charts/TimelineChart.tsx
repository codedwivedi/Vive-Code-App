import React, { useState } from 'react';

interface TimelineChartProps {
  dates: string[];
}

export const TimelineChart: React.FC<TimelineChartProps> = ({ dates }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (dates.length === 0) {
    return <div className="py-8 text-center text-sm text-slate-400">No date entries recorded yet</div>;
  }

  // Count by date string (YYYY-MM-DD)
  const dateCounts: Record<string, number> = {};
  dates.forEach((d) => {
    if (!d) return;
    const key = d.includes('T') ? d.split('T')[0] : d;
    dateCounts[key] = (dateCounts[key] || 0) + 1;
  });

  const sortedDates = Object.keys(dateCounts).sort();

  if (sortedDates.length === 0) {
    return <div className="py-8 text-center text-sm text-slate-400">No valid dates recorded</div>;
  }

  const data = sortedDates.map((dateStr) => {
    // Format human-friendly: e.g. "Sep 21"
    let display = dateStr;
    try {
      const parts = dateStr.split('-');
      if (parts.length === 3) {
        const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
        display = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
      }
    } catch {
      // keep fallback
    }

    return {
      raw: dateStr,
      display,
      count: dateCounts[dateStr],
    };
  });

  const maxCount = Math.max(...data.map((d) => d.count), 1);

  return (
    <div className="pt-3">
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-semibold text-slate-600">Responses Over Time</span>
        <span className="text-xs font-mono text-slate-400">
          {data.length} active {data.length === 1 ? 'day' : 'days'}
        </span>
      </div>

      <div className="flex items-end justify-between gap-2 h-36 border-b border-slate-200 pb-2 px-2">
        {data.map((item, idx) => {
          const heightPercent = (item.count / maxCount) * 100;
          const isHovered = hoveredIdx === idx;

          return (
            <div
              key={item.raw}
              className="flex-1 flex flex-col items-center justify-end h-full relative cursor-pointer group min-w-[2rem]"
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
            >
              {isHovered && (
                <div className="absolute -top-10 z-20 bg-slate-900 text-white text-xs px-2.5 py-1 rounded shadow-lg whitespace-nowrap pointer-events-none">
                  <span className="font-semibold">{item.display}: </span>
                  <span>{item.count} {item.count === 1 ? 'response' : 'responses'}</span>
                </div>
              )}

              <span
                className={`text-[11px] font-mono mb-1 transition-colors ${
                  isHovered ? 'text-teal-600 font-bold' : 'text-slate-500'
                }`}
              >
                {item.count}
              </span>

              <div
                className="w-full max-w-[3rem] rounded-t-md transition-all duration-300 ease-out"
                style={{
                  height: `${Math.max((heightPercent / 100) * 90, 8)}px`,
                  backgroundColor: isHovered ? '#0f766e' : '#14b8a6',
                  opacity: hoveredIdx !== null && !isHovered ? 0.4 : 1,
                }}
              />
            </div>
          );
        })}
      </div>

      <div className="flex justify-between gap-2 pt-2 px-2 overflow-x-auto">
        {data.map((item, idx) => (
          <div key={item.raw} className="flex-1 text-center min-w-[2rem]">
            <span
              className={`text-xs whitespace-nowrap ${
                hoveredIdx === idx ? 'text-slate-900 font-semibold' : 'text-slate-500'
              }`}
            >
              {item.display}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};
