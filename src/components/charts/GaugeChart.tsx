import React from 'react';

interface GaugeDataPoint {
  label: string;
  count: number;
  percentage: number;
}

interface GaugeChartProps {
  data: GaugeDataPoint[];
  title?: string;
  metricLabel?: string;
}

export const GaugeChart: React.FC<GaugeChartProps> = ({
  data,
  title,
  metricLabel = 'Top Share',
}) => {
  if (!data || data.length === 0) {
    return <div className="py-8 text-center text-xs text-slate-400">No responses recorded yet</div>;
  }

  const sorted = [...data].sort((a, b) => b.count - a.count);
  const leader = sorted[0];
  const runnerUp = sorted[1] || { label: 'None', count: 0, percentage: 0 };
  const leadMargin = leader ? leader.percentage - runnerUp.percentage : 0;
  const totalCount = sorted.reduce((sum, item) => sum + item.count, 0);

  // Score percentage for gauge: top choice share
  const percentage = leader ? leader.percentage : 0;

  // Semicircle geometry
  // Arc from 180 deg (left) to 0 deg (right)
  const cx = 150;
  const cy = 135;
  const r = 95;
  const strokeWidth = 18;

  // Arc path generator
  const polarToCartesian = (centerX: number, centerY: number, radius: number, angleInDegrees: number) => {
    const angleInRadians = ((angleInDegrees - 180) * Math.PI) / 180.0;
    return {
      x: centerX + radius * Math.cos(angleInRadians),
      y: centerY + radius * Math.sin(angleInRadians),
    };
  };

  const describeArc = (x: number, y: number, radius: number, startAngle: number, endAngle: number) => {
    const start = polarToCartesian(x, y, radius, endAngle);
    const end = polarToCartesian(x, y, radius, startAngle);
    const arcSweep = endAngle - startAngle <= 180 ? '0' : '1';
    return ['M', start.x, start.y, 'A', radius, radius, 0, arcSweep, 0, end.x, end.y].join(' ');
  };

  // Background full 180 deg track
  const backgroundArc = describeArc(cx, cy, r, 0, 180);

  // Active filled arc based on percentage (0 to 180 degrees)
  const activeDegrees = Math.min(180, Math.max(0, (percentage / 100) * 180));
  const activeArc = describeArc(cx, cy, r, 0, activeDegrees);

  // Needle angle: from 0 deg (left, 0%) to 180 deg (right, 100%)
  const needleAngle = (percentage / 100) * 180;
  const needleRad = ((needleAngle - 180) * Math.PI) / 180.0;
  const needleLen = r - 16;
  const needleEnd = {
    x: cx + needleLen * Math.cos(needleRad),
    y: cy + needleLen * Math.sin(needleRad),
  };

  // Status color determination
  const getThemeColor = (pct: number) => {
    if (pct >= 60) return { stroke: '#4f46e5', text: 'text-indigo-600', badge: 'bg-indigo-50 text-indigo-800 border-indigo-200' };
    if (pct >= 35) return { stroke: '#0284c7', text: 'text-sky-600', badge: 'bg-sky-50 text-sky-800 border-sky-200' };
    return { stroke: '#d97706', text: 'text-amber-600', badge: 'bg-amber-50 text-amber-800 border-amber-200' };
  };

  const theme = getThemeColor(percentage);

  // Consensus classification
  const consensusLevel =
    percentage >= 65
      ? 'High Consensus'
      : percentage >= 40
      ? 'Moderate Consensus'
      : 'Fragmented Opinion';

  return (
    <div className="bg-slate-50/70 border border-slate-200/80 rounded-2xl p-5 space-y-4">
      {title && (
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">{title}</h4>
          <span className="text-[11px] text-slate-500 font-mono">Total: {totalCount} answers</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
        {/* SVG Speedometer Gauge */}
        <div className="md:col-span-6 flex flex-col items-center justify-center relative">
          <svg viewBox="0 0 300 170" className="w-full max-w-[280px] overflow-visible select-none">
            <defs>
              <linearGradient id="gaugeGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#818cf8" />
                <stop offset="50%" stopColor="#6366f1" />
                <stop offset="100%" stopColor="#06b6d4" />
              </linearGradient>
            </defs>

            {/* Background Semicircle Track */}
            <path
              d={backgroundArc}
              fill="none"
              stroke="#e2e8f0"
              strokeWidth={strokeWidth}
              strokeLinecap="round"
            />

            {/* Scale Tick Marks */}
            {[0, 25, 50, 75, 100].map((tick) => {
              const tickAngle = (tick / 100) * 180;
              const tickRad = ((tickAngle - 180) * Math.PI) / 180.0;
              const innerP = {
                x: cx + (r - strokeWidth / 2 - 4) * Math.cos(tickRad),
                y: cy + (r - strokeWidth / 2 - 4) * Math.sin(tickRad),
              };
              const outerP = {
                x: cx + (r + strokeWidth / 2 + 4) * Math.cos(tickRad),
                y: cy + (r + strokeWidth / 2 + 4) * Math.sin(tickRad),
              };
              const labelP = {
                x: cx + (r - strokeWidth - 10) * Math.cos(tickRad),
                y: cy + (r - strokeWidth - 10) * Math.sin(tickRad),
              };
              return (
                <g key={tick}>
                  <line
                    x1={innerP.x}
                    y1={innerP.y}
                    x2={outerP.x}
                    y2={outerP.y}
                    stroke="#94a3b8"
                    strokeWidth="1.5"
                  />
                  <text
                    x={labelP.x}
                    y={labelP.y + 3}
                    textAnchor="middle"
                    fontSize="9"
                    fill="#64748b"
                    className="font-mono"
                  >
                    {tick}%
                  </text>
                </g>
              );
            })}

            {/* Active Colored Arc */}
            {activeDegrees > 0 && (
              <path
                d={activeArc}
                fill="none"
                stroke="url(#gaugeGradient)"
                strokeWidth={strokeWidth}
                strokeLinecap="round"
                className="transition-all duration-700 ease-out"
              />
            )}

            {/* Center Pivot Point */}
            <circle cx={cx} cy={cy} r="10" fill="#1e293b" stroke="#ffffff" strokeWidth="3" />

            {/* Needle Pointer */}
            <line
              x1={cx}
              y1={cy}
              x2={needleEnd.x}
              y2={needleEnd.y}
              stroke="#0f172a"
              strokeWidth="3.5"
              strokeLinecap="round"
              className="transition-all duration-700 ease-out"
            />
            <circle cx={needleEnd.x} cy={needleEnd.y} r="3.5" fill="#4f46e5" />
          </svg>

          {/* Primary Metric Readout Under Gauge */}
          <div className="text-center mt-[-10px] space-y-1">
            <div className="flex items-baseline justify-center gap-1">
              <span className="text-3xl font-extrabold font-mono text-slate-900">{percentage}%</span>
              <span className="text-xs font-semibold text-slate-500 uppercase">{metricLabel}</span>
            </div>
            <p className="text-xs font-medium text-slate-700 truncate max-w-[240px]" title={leader?.label}>
              Leading Choice: <strong className="text-indigo-700">{leader?.label || 'None'}</strong>
            </p>
          </div>
        </div>

        {/* Gauge Metric Cards & Lead Analysis */}
        <div className="md:col-span-6 space-y-3">
          <div className="p-3.5 bg-white rounded-xl border border-slate-200/90 shadow-2xs space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                Distribution Dial
              </span>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${theme.badge}`}>
                {consensusLevel}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-100">
              <div className="bg-slate-50 p-2 rounded-lg">
                <span className="text-[10px] text-slate-400 uppercase font-semibold block">Lead Margin</span>
                <span className="text-sm font-bold font-mono text-slate-800">
                  +{leadMargin}%
                </span>
                <p className="text-[10px] text-slate-500 truncate">vs runner-up</p>
              </div>

              <div className="bg-slate-50 p-2 rounded-lg">
                <span className="text-[10px] text-slate-400 uppercase font-semibold block">Total Options</span>
                <span className="text-sm font-bold font-mono text-slate-800">{sorted.length}</span>
                <p className="text-[10px] text-slate-500">Choices competing</p>
              </div>
            </div>
          </div>

          {/* Mini Top-3 Options List */}
          <div className="space-y-1.5">
            {sorted.slice(0, 3).map((item, idx) => (
              <div
                key={item.label}
                className="p-2 bg-white/80 rounded-lg border border-slate-100 flex items-center justify-between text-xs"
              >
                <div className="flex items-center gap-2 truncate pr-2">
                  <span
                    className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 ${
                      idx === 0
                        ? 'bg-indigo-600 text-white'
                        : idx === 1
                        ? 'bg-slate-200 text-slate-700'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {idx + 1}
                  </span>
                  <span className="font-medium text-slate-800 truncate">{item.label}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0 font-mono text-[11px]">
                  <span className="text-slate-500">{item.count}</span>
                  <span className="font-bold text-slate-900">{item.percentage}%</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
