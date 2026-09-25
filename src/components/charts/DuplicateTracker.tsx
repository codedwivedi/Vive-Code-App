import React, { useState, useMemo } from 'react';
import { FormField, FormResponse } from '../../types';
import {
  Repeat,
  ExternalLink,
  Search,
  CheckCircle2,
  AlertTriangle,
  Layers,
  Copy,
  Check,
} from 'lucide-react';

interface DuplicateTrackerProps {
  field: FormField;
  responses: FormResponse[];
}

interface ValueFrequency {
  displayValue: string;
  normalizedValue: string;
  count: number;
  percentage: number;
  firstSubmittedAt: string;
  lastSubmittedAt: string;
  sampleResponses: FormResponse[];
}

export const DuplicateTracker: React.FC<DuplicateTrackerProps> = ({ field, responses }) => {
  const [filterMode, setFilterMode] = useState<'all' | 'duplicates'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedText, setCopiedText] = useState<string | null>(null);

  // Group and count occurrences
  const { frequencies, totalEntries, uniqueCount, duplicateCount, maxOccurrences } = useMemo(() => {
    const rawValues: { val: string; resp: FormResponse }[] = [];

    responses.forEach((r) => {
      const raw = r.answers[field.id];
      if (raw !== undefined && raw !== null && String(raw).trim() !== '') {
        if (Array.isArray(raw)) {
          raw.forEach((item) => {
            if (item !== undefined && item !== null && String(item).trim() !== '') {
              rawValues.push({ val: String(item).trim(), resp: r });
            }
          });
        } else {
          rawValues.push({ val: String(raw).trim(), resp: r });
        }
      }
    });

    const total = rawValues.length;
    const map = new Map<string, ValueFrequency>();

    rawValues.forEach(({ val, resp }) => {
      // Normalize: trim, lowercase, remove trailing slash for URLs
      let norm = val.toLowerCase();
      if (norm.startsWith('http://') || norm.startsWith('https://')) {
        norm = norm.replace(/\/+$/, '');
      }

      const existing = map.get(norm);
      if (existing) {
        existing.count += 1;
        existing.lastSubmittedAt = resp.submittedAt;
        existing.sampleResponses.push(resp);
      } else {
        map.set(norm, {
          displayValue: val,
          normalizedValue: norm,
          count: 1,
          percentage: 0,
          firstSubmittedAt: resp.submittedAt,
          lastSubmittedAt: resp.submittedAt,
          sampleResponses: [resp],
        });
      }
    });

    const list = Array.from(map.values()).map((item) => ({
      ...item,
      percentage: total > 0 ? Math.round((item.count / total) * 100) : 0,
    }));

    // Sort by count descending, then by most recent
    list.sort((a, b) => b.count - a.count || new Date(b.lastSubmittedAt).getTime() - new Date(a.lastSubmittedAt).getTime());

    const dupes = list.filter((i) => i.count > 1);
    const maxCount = list.length > 0 ? list[0].count : 0;

    return {
      frequencies: list,
      totalEntries: total,
      uniqueCount: list.length,
      duplicateCount: dupes.length,
      maxOccurrences: maxCount,
    };
  }, [field.id, responses]);

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedText(text);
    setTimeout(() => setCopiedText(null), 2000);
  };

  const isUrl = (val: string) => {
    return /^https?:\/\//i.test(val);
  };

  // Filtered by search and duplicate tab
  const filteredList = useMemo(() => {
    return frequencies.filter((item) => {
      if (filterMode === 'duplicates' && item.count <= 1) {
        return false;
      }
      if (searchQuery.trim()) {
        const query = searchQuery.trim().toLowerCase();
        return item.displayValue.toLowerCase().includes(query);
      }
      return true;
    });
  }, [frequencies, filterMode, searchQuery]);

  if (totalEntries === 0) {
    return (
      <div className="py-8 text-center text-xs text-slate-400">
        No entries submitted yet for duplicate checking.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Top Metrics Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3">
          <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider block">
            Total Entries
          </span>
          <span className="text-lg font-bold text-slate-900 mt-0.5 block font-mono">
            {totalEntries}
          </span>
          <span className="text-[10px] text-slate-400">Submissions received</span>
        </div>

        <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3">
          <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider block">
            Unique Values
          </span>
          <span className="text-lg font-bold text-indigo-700 mt-0.5 block font-mono">
            {uniqueCount}
          </span>
          <span className="text-[10px] text-slate-400">Distinct entries</span>
        </div>

        <div
          className={`border rounded-xl p-3 transition-colors ${
            duplicateCount > 0
              ? 'bg-amber-50/80 border-amber-200 text-amber-900'
              : 'bg-emerald-50/80 border-emerald-200 text-emerald-900'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-wider block opacity-80">
              Duplicate Values
            </span>
            <Repeat className="w-3.5 h-3.5" />
          </div>
          <span className="text-lg font-bold mt-0.5 block font-mono">
            {duplicateCount}
          </span>
          <span className="text-[10px] opacity-80">
            {duplicateCount === 1 ? 'Value repeated' : 'Values repeated 2+ times'}
          </span>
        </div>

        <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3">
          <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider block">
            Max Repetition
          </span>
          <span className="text-lg font-bold text-slate-900 mt-0.5 block font-mono">
            {maxOccurrences}×
          </span>
          <span className="text-[10px] text-slate-400">Highest entry count</span>
        </div>
      </div>

      {/* Duplicate Alert Banner */}
      {duplicateCount > 0 ? (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-amber-900">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              <strong>Duplicate check active:</strong> {duplicateCount} {duplicateCount === 1 ? 'value has' : 'values have'} been entered multiple times. The most repeated value was entered <strong>{maxOccurrences} times</strong>.
            </span>
          </div>
          <button
            onClick={() => setFilterMode(filterMode === 'duplicates' ? 'all' : 'duplicates')}
            className="shrink-0 px-2.5 py-1 bg-amber-100 hover:bg-amber-200 text-amber-900 font-semibold rounded-lg text-[11px] transition-colors cursor-pointer"
          >
            {filterMode === 'duplicates' ? 'Show All' : 'Show Duplicates Only'}
          </button>
        </div>
      ) : (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-2.5 flex items-center gap-2 text-xs text-emerald-800">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>All {uniqueCount} entries for this field are currently unique. No duplicates detected.</span>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="flex items-center justify-between gap-3 flex-wrap pt-1">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200/60 text-xs">
          <button
            type="button"
            onClick={() => setFilterMode('all')}
            className={`px-3 py-1 rounded-md font-medium transition-all cursor-pointer ${
              filterMode === 'all'
                ? 'bg-white text-slate-900 font-semibold shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All Entries ({frequencies.length})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('duplicates')}
            className={`px-3 py-1 rounded-md font-medium transition-all cursor-pointer flex items-center gap-1.5 ${
              filterMode === 'duplicates'
                ? 'bg-white text-amber-900 font-semibold shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Repeat className="w-3 h-3 text-amber-600" />
            <span>Duplicates ({duplicateCount})</span>
          </button>
        </div>

        {/* Search */}
        <div className="relative flex-1 sm:w-64 sm:flex-initial">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search links or values..."
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
        </div>
      </div>

      {/* Table of Entries & Counts */}
      <div className="border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200">
                <th className="py-2.5 px-3 w-10 text-center">#</th>
                <th className="py-2.5 px-4 min-w-[220px]">Entered Value / Link</th>
                <th className="py-2.5 px-3 text-center w-28">Times Entered</th>
                <th className="py-2.5 px-3 w-36">Frequency Share</th>
                <th className="py-2.5 px-3 text-right w-20">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {filteredList.map((item, idx) => {
                const isRepeated = item.count > 1;
                const isItemUrl = isUrl(item.displayValue);

                return (
                  <tr
                    key={item.normalizedValue}
                    className={`hover:bg-slate-50/80 transition-colors ${
                      isRepeated ? 'bg-amber-50/20' : ''
                    }`}
                  >
                    <td className="py-2.5 px-3 text-center font-mono text-slate-400 text-[11px]">
                      {idx + 1}
                    </td>

                    <td className="py-2.5 px-4">
                      <div className="flex items-center gap-2 max-w-lg">
                        {isItemUrl ? (
                          <a
                            href={item.displayValue}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-mono text-indigo-600 hover:text-indigo-800 hover:underline flex items-center gap-1 truncate text-xs"
                            title={item.displayValue}
                          >
                            <span className="truncate">{item.displayValue}</span>
                            <ExternalLink className="w-3 h-3 shrink-0" />
                          </a>
                        ) : (
                          <span className="text-slate-800 font-medium truncate" title={item.displayValue}>
                            {item.displayValue}
                          </span>
                        )}

                        {isRepeated && (
                          <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300 shrink-0">
                            Duplicate
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="py-2.5 px-3 text-center">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-mono text-xs font-bold ${
                          isRepeated
                            ? 'bg-amber-100 text-amber-900 border border-amber-300'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {isRepeated && <Repeat className="w-3 h-3 text-amber-700" />}
                        <span>{item.count}×</span>
                      </span>
                    </td>

                    <td className="py-2.5 px-3">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px] text-slate-500 font-mono">
                          <span>{item.percentage}%</span>
                          <span>{item.count} / {totalEntries}</span>
                        </div>
                        <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${
                              isRepeated ? 'bg-amber-500' : 'bg-indigo-500'
                            }`}
                            style={{ width: `${Math.max(item.percentage, 4)}%` }}
                          />
                        </div>
                      </div>
                    </td>

                    <td className="py-2.5 px-3 text-right">
                      <button
                        onClick={() => handleCopy(item.displayValue)}
                        title="Copy value to clipboard"
                        className="p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-md transition-colors cursor-pointer inline-flex items-center"
                      >
                        {copiedText === item.displayValue ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {filteredList.length === 0 && (
          <div className="py-6 text-center text-xs text-slate-400 bg-white">
            No entries match the current filter or search query.
          </div>
        )}
      </div>
    </div>
  );
};
