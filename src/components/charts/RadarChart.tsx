import React, { useState } from 'react';

interface RadarDataPoint {
  label: string;
  count: number;
  percentage: number;
}

interface RadarChartProps {
  data: RadarDataPoint[];
  title?: string;
}

export const RadarChart: React.FC<RadarChartProps> = ({ data, title }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (!data || data.length === 0) {
    return <div className="py-8 text-center text-xs text-slate-400">No data points for radar</div>;
  }

  // Ensure at least 3 axes for a radar polygon
  const displayData = [...data];
  if (displayData.length === 1) {
    displayData.push({ label: 'Baseline', count: 0, percentage: 0 });
    displayData.push({ label: 'Average', count: 0, percentage: 0 });
  } else if (displayData.length === 2) {
    displayData.push({ label: 'Other', count: 0, percentage: 0 });
  }

  const numAxes = displayData.length;
  const cx = 160;
  const cy = 150;
  const radius = 100;
  const maxVal = Math.max(...displayData.map((d) => d.count), 1);

  // Compute angles for each axis
  const getCoordinates = (index: number, distance: number) => {
    // Start at top (-90 degrees)
    const angle = (Math.PI * 2 * index) / numAxes - Math.PI / 2;
    return {
      x: cx + distance * Math.cos(angle),
      y: cy + distance * Math.sin(angle),
    };
  };

  // Concentric polygon grid levels
  const levels = [0.25, 0.5, 0.75, 1.0];

  const gridPolygons = levels.map((lvl) => {
    return displayData
      .map((_, i) => {
        const { x, y } = getCoordinates(i, radius * lvl);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  });

  // Data polygon coordinates
  const dataPoints = displayData.map((d, i) => {
    const valRatio = maxVal > 0 ? Math.max(d.count / maxVal, 0.08) : 0.08;
    return getCoordinates(i, radius * valRatio);
  });

  const dataPolygonString = dataPoints
    .map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`)
    .join(' ');

  // Compute skew / balance index
  const counts = displayData.map((d) => d.count);
  const total = counts.reduce((a, b) => a + b, 0);
  const avg = total / Math.max(counts.length, 1);
  const variance = counts.reduce((a, b) => a + Math.pow(b - avg, 2), 0) / Math.max(counts.length, 1);
  const stdDev = Math.sqrt(variance);
  const balanceIndex = Math.max(0, Math.min(100, Math.round(100 - (stdDev / Math.max(maxVal, 1)) * 60)));

  const topPoint = [...data].sort((a, b) => b.count - a.count)[0];

  return (
    <div className="bg-slate-50/70 border border-slate-200/80 rounded-2xl p-5 space-y-4">
      {title && (
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">{title}</h4>
          <span className="text-[11px] text-slate-500 font-mono">Balance Score: {balanceIndex}%</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
        {/* SVG Polar Radar Display */}
        <div className="md:col-span-7 flex justify-center relative">
          <svg
            viewBox="0 0 320 300"
            className="w-full max-w-[320px] h-[280px] overflow-visible drop-shadow-2xs select-none"
          >
            <defs>
              <linearGradient id="radarAreaGradient" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#6366f1" stopOpacity="0.45" />
                <stop offset="100%" stopColor="#06b6d4" stopOpacity="0.25" />
              </linearGradient>
              <radialGradient id="radarRadialGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#818cf8" stopOpacity="0.2" />
                <stop offset="100%" stopColor="#818cf8" stopOpacity="0" />
              </radialGradient>
            </defs>

            {/* Ambient Background Glow */}
            <circle cx={cx} cy={cy} r={radius} fill="url(#radarRadialGlow)" />

            {/* Concentric Grid Polygons */}
            {gridPolygons.map((poly, idx) => (
              <polygon
                key={idx}
                points={poly}
                fill={idx === levels.length - 1 ? 'white' : 'none'}
                fillOpacity={0.6}
                stroke="#cbd5e1"
                strokeWidth={idx === levels.length - 1 ? 1.5 : 1}
                strokeDasharray={idx === levels.length - 1 ? undefined : '3,3'}
              />
            ))}

            {/* Radial Spokes from Center */}
            {displayData.map((_, i) => {
              const { x, y } = getCoordinates(i, radius);
              return (
                <line
                  key={i}
                  x1={cx}
                  y1={cy}
                  x2={x}
                  y2={y}
                  stroke="#cbd5e1"
                  strokeWidth="1"
                />
              );
            })}

            {/* Level percentage markers on top axis */}
            {levels.map((lvl) => {
              const { y } = getCoordinates(0, radius * lvl);
              return (
                <text
                  key={lvl}
                  x={cx + 6}
                  y={y + 3}
                  fontSize="8"
                  fill="#94a3b8"
                  className="font-mono"
                >
                  {Math.round((maxVal * lvl))}
                </text>
              );
            })}

            {/* Data Polygon Fill & Stroke */}
            <polygon
              points={dataPolygonString}
              fill="url(#radarAreaGradient)"
              stroke="#4f46e5"
              strokeWidth="2.5"
              strokeLinejoin="round"
              className="transition-all duration-300"
            />

            {/* Interactive Data Vertex Nodes */}
            {dataPoints.map((pt, i) => {
              const item = displayData[i];
              if (!item) return null;
              const isHovered = hoveredIdx === i;
              return (
                <g key={i} className="cursor-pointer" onMouseEnter={() => setHoveredIdx(i)} onMouseLeave={() => setHoveredIdx(null)}>
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={isHovered ? 7 : 4.5}
                    fill={isHovered ? '#4338ca' : '#6366f1'}
                    stroke="white"
                    strokeWidth="2"
                    className="transition-all duration-200"
                  />
                  {/* Outer Pulsing Ring if Active */}
                  {isHovered && (
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r="12"
                      fill="none"
                      stroke="#818cf8"
                      strokeWidth="1.5"
                      opacity="0.8"
                    />
                  )}
                </g>
              );
            })}

            {/* Axis Label Texts */}
            {displayData.map((d, i) => {
              const labelCoord = getCoordinates(i, radius + 22);
              const isHovered = hoveredIdx === i;
              const isRight = labelCoord.x > cx + 10;
              const isLeft = labelCoord.x < cx - 10;
              const textAnchor = isRight ? 'start' : isLeft ? 'end' : 'middle';

              return (
                <text
                  key={i}
                  x={labelCoord.x}
                  y={labelCoord.y + 4}
                  textAnchor={textAnchor}
                  fontSize="10"
                  fontWeight={isHovered ? '700' : '500'}
                  fill={isHovered ? '#1e1b4b' : '#475569'}
                  className="transition-colors cursor-pointer select-none"
                  onMouseEnter={() => setHoveredIdx(i)}
                  onMouseLeave={() => setHoveredIdx(null)}
                >
                  {d.label.length > 14 ? `${d.label.slice(0, 13)}…` : d.label}
                </text>
              );
            })}
          </svg>
        </div>

        {/* Radar Insights & Metric Breakdown */}
        <div className="md:col-span-5 space-y-3">
          <div className="p-3 bg-white rounded-xl border border-slate-200/90 shadow-2xs space-y-2">
            <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">
              Polar Profile Analysis
            </span>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-600">Peak Dominance:</span>
              <span className="font-semibold text-indigo-700 truncate max-w-[130px]" title={topPoint?.label}>
                {topPoint?.label || 'N/A'} ({topPoint?.count || 0})
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-600">Distribution Balance:</span>
              <span className={`font-semibold font-mono ${balanceIndex > 70 ? 'text-emerald-600' : 'text-amber-600'}`}>
                {balanceIndex > 70 ? 'High Symmetry' : 'Skewed'} ({balanceIndex}%)
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-600">Radial Axes:</span>
              <span className="font-mono text-slate-700">{data.length} dimensions</span>
            </div>
          </div>

          {/* Interactive Legend List */}
          <div className="space-y-1.5 max-h-[160px] overflow-y-auto pr-1">
            {data.map((item, idx) => {
              const isHovered = hoveredIdx === idx;
              return (
                <div
                  key={item.label}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  className={`p-2 rounded-lg text-xs flex items-center justify-between transition-colors cursor-pointer border ${
                    isHovered
                      ? 'bg-indigo-50/90 border-indigo-200 text-indigo-950 font-semibold'
                      : 'bg-white/70 border-slate-100 hover:bg-white text-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-2 truncate pr-2">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        isHovered ? 'bg-indigo-600 ring-2 ring-indigo-200' : 'bg-indigo-400'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 font-mono text-[11px]">
                    <span className="text-slate-500">{item.count}</span>
                    <span className="font-bold text-slate-900">{item.percentage}%</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
