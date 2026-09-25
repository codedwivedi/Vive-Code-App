import React, { useState } from 'react';
import { Calendar, Clock, Flame, Zap, Award } from 'lucide-react';
import { FormResponse } from '../../types';

interface ActivityHeatmapProps {
  responses: FormResponse[];
}

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const TIME_SLOTS = [
  { label: 'Night', sub: '00:00 - 06:00', start: 0, end: 6 },
  { label: 'Morning', sub: '06:00 - 12:00', start: 6, end: 12 },
  { label: 'Afternoon', sub: '12:00 - 18:00', start: 12, end: 18 },
  { label: 'Evening', sub: '18:00 - 24:00', start: 18, end: 24 },
];

export const ActivityHeatmap: React.FC<ActivityHeatmapProps> = ({ responses }) => {
  const [selectedCell, setSelectedCell] = useState<{ day: string; slot: string; count: number } | null>(null);

  // 7 days x 4 time slots matrix
  // Matrix indexing: dayIndex (0 = Mon, 6 = Sun), slotIndex (0 = Night, 3 = Evening)
  const matrix: number[][] = Array(7)
    .fill(0)
    .map(() => Array(4).fill(0));

  const dayTotals: number[] = Array(7).fill(0);
  const slotTotals: number[] = Array(4).fill(0);

  responses.forEach((resp) => {
    const d = new Date(resp.submittedAt);
    if (isNaN(d.getTime())) return;

    // JavaScript: 0 = Sun, 1 = Mon ... 6 = Sat
    // Convert to Mon = 0 ... Sun = 6
    const jsDay = d.getDay();
    const dayIdx = jsDay === 0 ? 6 : jsDay - 1;

    const hours = d.getHours();
    let slotIdx = 0;
    if (hours >= 6 && hours < 12) slotIdx = 1;
    else if (hours >= 12 && hours < 18) slotIdx = 2;
    else if (hours >= 18) slotIdx = 3;

    matrix[dayIdx][slotIdx] += 1;
    dayTotals[dayIdx] += 1;
    slotTotals[slotIdx] += 1;
  });

  const maxCellCount = Math.max(...matrix.flatMap((row) => row), 1);

  // Color gradient helper for intensity
  const getCellBg = (count: number) => {
    if (count === 0) return 'bg-slate-100/70 border-slate-200/60 hover:bg-slate-200/80 text-slate-400';
    const ratio = count / maxCellCount;
    if (ratio > 0.75) return 'bg-emerald-600 text-white border-emerald-700 shadow-xs hover:bg-emerald-700';
    if (ratio > 0.45) return 'bg-emerald-500 text-white border-emerald-600 hover:bg-emerald-600';
    if (ratio > 0.2) return 'bg-emerald-300 text-emerald-950 border-emerald-400 hover:bg-emerald-400';
    return 'bg-emerald-100 text-emerald-900 border-emerald-200 hover:bg-emerald-200';
  };

  // Find peak day and peak slot
  let peakDayIdx = 0;
  let peakDayMax = 0;
  dayTotals.forEach((total, idx) => {
    if (total > peakDayMax) {
      peakDayMax = total;
      peakDayIdx = idx;
    }
  });

  let peakSlotIdx = 0;
  let peakSlotMax = 0;
  slotTotals.forEach((total, idx) => {
    if (total > peakSlotMax) {
      peakSlotMax = total;
      peakSlotIdx = idx;
    }
  });

  return (
    <div className="bg-white border border-slate-200/90 rounded-2xl p-6 space-y-6 shadow-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center">
            <Flame className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-slate-900">
              Temporal Activity Matrix &amp; Velocity Heatmap
            </h4>
            <p className="text-xs text-slate-500">
              Submission density across days of the week &amp; time of day
            </p>
          </div>
        </div>

        {/* Highlight badge */}
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-semibold text-slate-500">Peak Window:</span>
          <span className="text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg">
            {DAYS[peakDayIdx]} · {TIME_SLOTS[peakSlotIdx].label}
          </span>
        </div>
      </div>

      {/* 2D Heatmap Grid */}
      <div className="overflow-x-auto pb-2">
        <div className="min-w-[540px]">
          {/* Header Time Slots */}
          <div className="grid grid-cols-5 gap-2 mb-2">
            <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider flex items-center pl-2">
              Day / Time
            </div>
            {TIME_SLOTS.map((slot) => (
              <div key={slot.label} className="text-center p-1.5 bg-slate-50 rounded-lg">
                <span className="text-xs font-bold text-slate-800 block">{slot.label}</span>
                <span className="text-[10px] text-slate-400 font-mono">{slot.sub}</span>
              </div>
            ))}
          </div>

          {/* Matrix Rows (Days) */}
          <div className="space-y-2">
            {DAYS.map((day, dayIdx) => (
              <div key={day} className="grid grid-cols-5 gap-2 items-center">
                {/* Day Label + Day Total */}
                <div className="flex items-center justify-between pl-2 pr-1">
                  <span className="text-xs font-bold text-slate-800">{day}</span>
                  <span className="text-[11px] font-mono text-slate-400">
                    {dayTotals[dayIdx]} total
                  </span>
                </div>

                {/* 4 Time Slots Cells */}
                {TIME_SLOTS.map((slot, slotIdx) => {
                  const count = matrix[dayIdx][slotIdx];
                  const isSelected =
                    selectedCell?.day === day && selectedCell?.slot === slot.label;

                  return (
                    <button
                      key={slot.label}
                      type="button"
                      onClick={() =>
                        setSelectedCell({
                          day,
                          slot: slot.label,
                          count,
                        })
                      }
                      className={`h-11 rounded-xl border text-xs font-mono font-bold transition-all cursor-pointer flex flex-col items-center justify-center relative ${getCellBg(
                        count
                      )} ${
                        isSelected ? 'ring-2 ring-indigo-500 scale-[1.03] z-10' : ''
                      }`}
                      title={`${day} ${slot.label}: ${count} submissions`}
                    >
                      <span>{count}</span>
                      {count > 0 && (
                        <span className="text-[9px] opacity-75 font-sans font-normal">
                          {Math.round((count / Math.max(responses.length, 1)) * 100)}%
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>

          {/* Time Slot Column Totals */}
          <div className="grid grid-cols-5 gap-2 mt-3 pt-3 border-t border-slate-100 items-center">
            <div className="text-xs font-bold text-slate-500 pl-2">Time Totals:</div>
            {TIME_SLOTS.map((slot, slotIdx) => (
              <div key={slot.label} className="text-center font-mono text-xs font-bold text-slate-700">
                {slotTotals[slotIdx]}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Heatmap Legend & Summary Cards */}
      <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs border-t border-slate-100">
        <div className="flex items-center gap-1.5">
          <span className="text-slate-400 text-[11px] uppercase font-semibold mr-1">Activity:</span>
          <span className="w-5 h-5 rounded-md bg-slate-100 border border-slate-200 text-[10px] text-slate-400 flex items-center justify-center font-mono">
            0
          </span>
          <span className="w-5 h-5 rounded-md bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] flex items-center justify-center font-mono">
            Low
          </span>
          <span className="w-5 h-5 rounded-md bg-emerald-300 text-emerald-950 border border-emerald-400 text-[10px] flex items-center justify-center font-mono">
            Mid
          </span>
          <span className="w-5 h-5 rounded-md bg-emerald-500 text-white text-[10px] flex items-center justify-center font-mono">
            High
          </span>
          <span className="w-5 h-5 rounded-md bg-emerald-600 text-white text-[10px] flex items-center justify-center font-mono">
            Peak
          </span>
        </div>

        {selectedCell && (
          <div className="text-xs text-slate-700 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200">
            Selected: <strong className="text-emerald-700">{selectedCell.day} {selectedCell.slot}</strong> ({selectedCell.count} submissions)
          </div>
        )}
      </div>
    </div>
  );
};
