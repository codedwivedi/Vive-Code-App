import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Check,
  X,
  Clock,
  CalendarRange,
} from 'lucide-react';
import { FormResponse } from '../types';

export type DateRangePreset =
  | 'all'
  | 'today'
  | 'yesterday'
  | '7d'
  | '30d'
  | 'thisMonth'
  | 'lastMonth'
  | 'custom';

export interface DateRangePickerProps {
  value: DateRangePreset;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  onChange: (preset: DateRangePreset, start: string, end: string) => void;
  responses?: FormResponse[];
  totalCount?: number;
  filteredCount?: number;
}

interface PresetDef {
  id: DateRangePreset;
  label: string;
  badge?: string;
}

const PRESETS: PresetDef[] = [
  { id: 'all', label: 'All Time' },
  { id: 'today', label: 'Today' },
  { id: 'yesterday', label: 'Yesterday' },
  { id: '7d', label: 'Last 7 Days' },
  { id: '30d', label: 'Last 30 Days' },
  { id: 'thisMonth', label: 'This Month' },
  { id: 'lastMonth', label: 'Last Month' },
  { id: 'custom', label: 'Custom Range...' },
];

// Helper to format Date to YYYY-MM-DD
export const formatDateKey = (date: Date): string => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

// Format nice readable date
export const formatDisplayDate = (dateStr: string): string => {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
};

export const DateRangePicker: React.FC<DateRangePickerProps> = ({
  value,
  startDate,
  endDate,
  onChange,
  responses = [],
  totalCount = 0,
  filteredCount = 0,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Month being viewed in the interactive calendar (defaults to today or selected date)
  const initialDate = useMemo(() => {
    if (startDate) {
      const [y, m] = startDate.split('-').map(Number);
      if (y && m) return new Date(y, m - 1, 1);
    }
    return new Date();
  }, [startDate]);

  const [viewDate, setViewDate] = useState<Date>(initialDate);

  // Temporary selection state when calendar popover is open
  const [draftStart, setDraftStart] = useState<string>(startDate);
  const [draftEnd, setDraftEnd] = useState<string>(endDate);
  const [selectingStep, setSelectingStep] = useState<'start' | 'end'>('start');

  // Close popover when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  // Keep draft in sync with props
  useEffect(() => {
    setDraftStart(startDate);
    setDraftEnd(endDate);
  }, [startDate, endDate]);

  // Map each submission to its YYYY-MM-DD date key for heat dots on the calendar
  const responsesPerDate = useMemo(() => {
    const map: Record<string, number> = {};
    responses.forEach((r) => {
      if (r.submittedAt) {
        const d = new Date(r.submittedAt);
        if (!isNaN(d.getTime())) {
          const key = formatDateKey(d);
          map[key] = (map[key] || 0) + 1;
        }
      }
    });
    return map;
  }, [responses]);

  // Helper to compute dates for presets
  const applyPreset = (preset: DateRangePreset) => {
    const now = new Date();
    const todayStr = formatDateKey(now);

    if (preset === 'all') {
      onChange('all', '', '');
      setIsOpen(false);
      return;
    }

    if (preset === 'today') {
      onChange('today', todayStr, todayStr);
      setIsOpen(false);
      return;
    }

    if (preset === 'yesterday') {
      const yest = new Date();
      yest.setDate(yest.getDate() - 1);
      const yestStr = formatDateKey(yest);
      onChange('yesterday', yestStr, yestStr);
      setIsOpen(false);
      return;
    }

    if (preset === '7d') {
      const past7 = new Date();
      past7.setDate(past7.getDate() - 6);
      onChange('7d', formatDateKey(past7), todayStr);
      setIsOpen(false);
      return;
    }

    if (preset === '30d') {
      const past30 = new Date();
      past30.setDate(past30.getDate() - 29);
      onChange('30d', formatDateKey(past30), todayStr);
      setIsOpen(false);
      return;
    }

    if (preset === 'thisMonth') {
      const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
      const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0);
      onChange('thisMonth', formatDateKey(firstDay), formatDateKey(lastDay));
      setIsOpen(false);
      return;
    }

    if (preset === 'lastMonth') {
      const firstDay = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const lastDay = new Date(now.getFullYear(), now.getMonth(), 0);
      onChange('lastMonth', formatDateKey(firstDay), formatDateKey(lastDay));
      setIsOpen(false);
      return;
    }

    if (preset === 'custom') {
      setDraftStart(startDate || todayStr);
      setDraftEnd(endDate || todayStr);
      setSelectingStep('start');
      setIsOpen(true);
    }
  };

  // Calendar navigation
  const prevMonth = () => {
    setViewDate(new Date(viewDate.getFullYear(), viewDate.getMonth() - 1, 1));
  };

  const nextMonth = () => {
    setViewDate(new Date(viewDate.getFullYear(), viewDate.getMonth() + 1, 1));
  };

  // Build grid of days for the month view
  const calendarDays = useMemo(() => {
    const year = viewDate.getFullYear();
    const month = viewDate.getMonth();

    const firstDayIndex = new Date(year, month, 1).getDay(); // 0 is Sunday
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const prevMonthDays = new Date(year, month, 0).getDate();

    const days: {
      date: Date;
      dateKey: string;
      dayNumber: number;
      isCurrentMonth: boolean;
      isToday: boolean;
      count: number;
    }[] = [];

    const todayStr = formatDateKey(new Date());

    // Previous month padding
    for (let i = firstDayIndex - 1; i >= 0; i--) {
      const d = new Date(year, month - 1, prevMonthDays - i);
      const key = formatDateKey(d);
      days.push({
        date: d,
        dateKey: key,
        dayNumber: prevMonthDays - i,
        isCurrentMonth: false,
        isToday: key === todayStr,
        count: responsesPerDate[key] || 0,
      });
    }

    // Current month days
    for (let i = 1; i <= daysInMonth; i++) {
      const d = new Date(year, month, i);
      const key = formatDateKey(d);
      days.push({
        date: d,
        dateKey: key,
        dayNumber: i,
        isCurrentMonth: true,
        isToday: key === todayStr,
        count: responsesPerDate[key] || 0,
      });
    }

    // Next month padding to fill out 42 grid cells (6 rows)
    const remaining = 42 - days.length;
    for (let i = 1; i <= remaining; i++) {
      const d = new Date(year, month + 1, i);
      const key = formatDateKey(d);
      days.push({
        date: d,
        dateKey: key,
        dayNumber: i,
        isCurrentMonth: false,
        isToday: key === todayStr,
        count: responsesPerDate[key] || 0,
      });
    }

    return days;
  }, [viewDate, responsesPerDate]);

  // Handle day click
  const handleDayClick = (dateKey: string) => {
    if (selectingStep === 'start' || !draftStart) {
      setDraftStart(dateKey);
      setDraftEnd('');
      setSelectingStep('end');
    } else {
      // Step is 'end'
      if (dateKey < draftStart) {
        // User clicked an earlier date, flip start and end
        setDraftEnd(draftStart);
        setDraftStart(dateKey);
      } else {
        setDraftEnd(dateKey);
      }
      setSelectingStep('start');
    }
  };

  const handleApplyCustom = () => {
    if (!draftStart) return;
    const finalEnd = draftEnd || draftStart;
    onChange('custom', draftStart, finalEnd);
    setIsOpen(false);
  };

  const handleReset = () => {
    onChange('all', '', '');
    setDraftStart('');
    setDraftEnd('');
    setIsOpen(false);
  };

  // Label text for active selection
  const activeLabel = useMemo(() => {
    if (value === 'all') return 'All Time';
    if (value === 'today') return 'Today';
    if (value === 'yesterday') return 'Yesterday';
    if (value === '7d') return 'Last 7 Days';
    if (value === '30d') return 'Last 30 Days';
    if (value === 'thisMonth') return 'This Month';
    if (value === 'lastMonth') return 'Last Month';
    if (value === 'custom') {
      if (startDate && endDate) {
        if (startDate === endDate) return formatDisplayDate(startDate);
        return `${formatDisplayDate(startDate)} – ${formatDisplayDate(endDate)}`;
      }
      if (startDate) return `From ${formatDisplayDate(startDate)}`;
      return 'Custom Range';
    }
    return 'Date Filter';
  }, [value, startDate, endDate]);

  return (
    <div className="relative" ref={containerRef}>
      {/* Date Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {/* Quick Presets Segmented Buttons */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <div className="flex items-center gap-1.5 text-xs text-slate-500 mr-1">
            <CalendarRange className="w-3.5 h-3.5 text-indigo-600" />
            <span className="font-semibold text-slate-800">Timeframe:</span>
          </div>

          <div className="inline-flex items-center p-0.5 bg-slate-100/90 rounded-xl border border-slate-200/60 shadow-2xs">
            {(
              [
                { id: 'all', label: 'All Time' },
                { id: 'today', label: 'Today' },
                { id: '7d', label: '7 Days' },
                { id: '30d', label: '30 Days' },
                { id: 'thisMonth', label: 'This Month' },
              ] as { id: DateRangePreset; label: string }[]
            ).map((p) => {
              const isActive = value === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyPreset(p.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                    isActive
                      ? 'bg-white text-slate-900 shadow-xs font-semibold'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}

            {/* Custom Range Popover Trigger Button */}
            <button
              type="button"
              onClick={() => {
                if (isOpen) {
                  setIsOpen(false);
                } else {
                  setDraftStart(startDate || formatDateKey(new Date()));
                  setDraftEnd(endDate || formatDateKey(new Date()));
                  setIsOpen(true);
                }
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer flex items-center gap-1.5 ${
                value === 'custom' || isOpen
                  ? 'bg-indigo-600 text-white shadow-xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
              }`}
            >
              <CalendarIcon className="w-3 h-3" />
              <span>{value === 'custom' ? activeLabel : 'Custom Range...'}</span>
            </button>
          </div>
        </div>

        {/* Status & Reset Action */}
        <div className="flex items-center gap-2 self-start sm:self-auto text-xs">
          {value !== 'all' ? (
            <div className="flex items-center gap-2">
              <span className="text-slate-500 font-medium">
                Showing <strong className="text-slate-900">{filteredCount}</strong> of{' '}
                {totalCount} responses
              </span>
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1 px-2 py-1 text-slate-500 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors cursor-pointer"
                title="Reset date filter"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </button>
            </div>
          ) : (
            <span className="text-slate-400 text-[11px]">
              Displaying all {totalCount} total entries
            </span>
          )}
        </div>
      </div>

      {/* Interactive Calendar Popover */}
      {isOpen && (
        <div className="absolute left-0 sm:left-auto sm:right-0 mt-2 z-50 w-full sm:w-[460px] bg-white rounded-2xl border border-slate-200/90 shadow-xl p-4 sm:p-5 animate-in fade-in slide-in-from-top-2">
          {/* Header */}
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wide flex items-center gap-1.5">
                <CalendarRange className="w-3.5 h-3.5 text-indigo-600" />
                <span>Filter by Submission Date</span>
              </h4>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {selectingStep === 'start'
                  ? 'Click a day to choose the start date'
                  : 'Click a second day to complete the timeframe'}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Preset Chips */}
          <div className="py-3 border-b border-slate-100 flex items-center gap-1.5 flex-wrap">
            <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider mr-1">
              Presets:
            </span>
            {PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyPreset(p.id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  value === p.id
                    ? 'bg-indigo-600 text-white font-semibold shadow-2xs'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* Month Navigation */}
          <div className="flex items-center justify-between pt-3 pb-2">
            <button
              type="button"
              onClick={prevMonth}
              className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              title="Previous month"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <span className="text-xs font-bold text-slate-900">
              {viewDate.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
            </span>

            <button
              type="button"
              onClick={nextMonth}
              className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              title="Next month"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Weekday Labels */}
          <div className="grid grid-cols-7 text-center text-[10px] font-semibold text-slate-400 py-1">
            <span>Su</span>
            <span>Mo</span>
            <span>Tu</span>
            <span>We</span>
            <span>Th</span>
            <span>Fr</span>
            <span>Sa</span>
          </div>

          {/* Calendar Days Grid */}
          <div className="grid grid-cols-7 gap-1 pt-1 pb-3">
            {calendarDays.map((d) => {
              const isStart = draftStart === d.dateKey;
              const isEnd = draftEnd === d.dateKey;
              const inRange =
                draftStart &&
                draftEnd &&
                d.dateKey >= draftStart &&
                d.dateKey <= draftEnd &&
                !isStart &&
                !isEnd;

              return (
                <button
                  key={d.dateKey}
                  type="button"
                  onClick={() => handleDayClick(d.dateKey)}
                  className={`relative h-8 rounded-lg text-xs flex flex-col items-center justify-center transition-all cursor-pointer font-medium select-none ${
                    isStart || isEnd
                      ? 'bg-indigo-600 text-white font-bold shadow-xs scale-105 z-10'
                      : inRange
                      ? 'bg-indigo-50 text-indigo-900 rounded-none'
                      : d.isCurrentMonth
                      ? 'text-slate-800 hover:bg-slate-100'
                      : 'text-slate-300 hover:bg-slate-50'
                  } ${d.isToday && !isStart && !isEnd ? 'border border-indigo-400 font-bold' : ''}`}
                >
                  <span>{d.dayNumber}</span>

                  {/* Submission indicator dot */}
                  {d.count > 0 && (
                    <span
                      className={`w-1 h-1 rounded-full absolute bottom-1 ${
                        isStart || isEnd ? 'bg-white' : 'bg-indigo-600'
                      }`}
                      title={`${d.count} submission${d.count > 1 ? 's' : ''}`}
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* Exact Manual Input and Selected Range Display */}
          <div className="pt-3 border-t border-slate-100 space-y-3">
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Start Date
                </label>
                <input
                  type="date"
                  value={draftStart}
                  onChange={(e) => setDraftStart(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  End Date
                </label>
                <input
                  type="date"
                  value={draftEnd}
                  onChange={(e) => setDraftEnd(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono"
                />
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={handleReset}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                Clear Filter
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  onClick={handleApplyCustom}
                  disabled={!draftStart}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-lg text-xs font-semibold transition-colors shadow-xs cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Apply Range</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
