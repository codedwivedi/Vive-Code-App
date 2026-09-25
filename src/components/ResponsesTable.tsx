import React, { useState, useMemo } from 'react';
import { FormDefinition, FormResponse } from '../types';
import {
  Search,
  Download,
  Trash2,
  Calendar,
  FileSpreadsheet,
  User,
  Users,
  Lock,
  Repeat,
  ExternalLink,
} from 'lucide-react';
import { exportResponsesToCSV } from '../utils/storage';
import { PasswordPromptModal } from './PasswordPromptModal';

interface ResponsesTableProps {
  form: FormDefinition;
  responses: FormResponse[];
  onDeleteResponse: (responseId: string) => void;
  onClearAllResponses: () => void;
  onGoToFill: () => void;
}

type DateRangePreset = 'all' | 'today' | '7d' | '30d' | 'custom';

export const ResponsesTable: React.FC<ResponsesTableProps> = ({
  form,
  responses,
  onDeleteResponse,
  onClearAllResponses,
  onGoToFill,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedResponse, setSelectedResponse] = useState<FormResponse | null>(null);
  const [selectedIndividual, setSelectedIndividual] = useState<string | null>(null);
  const [dateRangeOption, setDateRangeOption] = useState<DateRangePreset>('all');
  const [customStartDate, setCustomStartDate] = useState<string>('');
  const [customEndDate, setCustomEndDate] = useState<string>('');
  const [onlyShowDuplicates, setOnlyShowDuplicates] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<
    { type: 'single'; responseId: string } | { type: 'clear-all' } | null
  >(null);

  const formResponses = responses.filter((r) => r.formId === form.id);
  const firstField = form.fields[0];
  const hasDuplicateTrackedFields = form.fields.some((f) => f.trackDuplicates);

  // Precompute duplicate counts per field across all responses for this form
  const duplicateFrequencyMap = useMemo(() => {
    const map: Record<string, Record<string, number>> = {};
    form.fields.forEach((f) => {
      if (f.trackDuplicates) {
        const fieldCounts: Record<string, number> = {};
        formResponses.forEach((r) => {
          const raw = r.answers[f.id];
          if (raw !== undefined && raw !== null && String(raw).trim() !== '') {
            const items = Array.isArray(raw) ? raw : [raw];
            items.forEach((item) => {
              let norm = String(item).trim().toLowerCase();
              if (norm.startsWith('http://') || norm.startsWith('https://')) {
                norm = norm.replace(/\/+$/, '');
              }
              fieldCounts[norm] = (fieldCounts[norm] || 0) + 1;
            });
          }
        });
        map[f.id] = fieldCounts;
      }
    });
    return map;
  }, [form.fields, formResponses]);

  const hasDuplicateValueInResponse = (resp: FormResponse): boolean => {
    return form.fields.some((f) => {
      if (!f.trackDuplicates) return false;
      const raw = resp.answers[f.id];
      if (raw === undefined || raw === null || String(raw).trim() !== '') return false;
      const items = Array.isArray(raw) ? raw : [raw];
      return items.some((item) => {
        let norm = String(item).trim().toLowerCase();
        if (norm.startsWith('http://') || norm.startsWith('https://')) {
          norm = norm.replace(/\/+$/, '');
        }
        return (duplicateFrequencyMap[f.id]?.[norm] || 0) > 1;
      });
    });
  };

  // Extract candidate names from first question
  const submittedFirstFieldValues = formResponses
    .map((r) => r.answers[firstField?.id])
    .filter((v) => v !== undefined && v !== null && v !== '')
    .flatMap((v) => (Array.isArray(v) ? v : [v]))
    .map((v) => String(v).trim())
    .filter((v) => v.length > 0);

  const individualNames = Array.from(
    new Set([
      ...(firstField?.options || []),
      ...submittedFirstFieldValues,
    ])
  );

  // Filter responses by individual, date range, and search query
  const filtered = formResponses.filter((resp) => {
    // Individual filter
    if (selectedIndividual) {
      const val = resp.answers[firstField?.id];
      const matches = Array.isArray(val)
        ? val.map((v) => String(v).trim().toLowerCase()).includes(selectedIndividual.trim().toLowerCase())
        : String(val).trim().toLowerCase() === selectedIndividual.trim().toLowerCase();
      if (!matches) return false;
    }

    // Date range filter
    const submittedTime = new Date(resp.submittedAt).getTime();
    const now = Date.now();

    // Only show duplicates filter
    if (onlyShowDuplicates && !hasDuplicateValueInResponse(resp)) {
      return false;
    }

    if (dateRangeOption === 'today') {
      const startOfToday = new Date();
      startOfToday.setHours(0, 0, 0, 0);
      if (submittedTime < startOfToday.getTime()) return false;
    } else if (dateRangeOption === '7d') {
      const sevenDaysAgo = now - 7 * 24 * 60 * 60 * 1000;
      if (submittedTime < sevenDaysAgo) return false;
    } else if (dateRangeOption === '30d') {
      const thirtyDaysAgo = now - 30 * 24 * 60 * 60 * 1000;
      if (submittedTime < thirtyDaysAgo) return false;
    } else if (dateRangeOption === 'custom') {
      if (customStartDate) {
        const start = new Date(customStartDate);
        start.setHours(0, 0, 0, 0);
        if (submittedTime < start.getTime()) return false;
      }
      if (customEndDate) {
        const end = new Date(customEndDate);
        end.setHours(23, 59, 59, 999);
        if (submittedTime > end.getTime()) return false;
      }
    }

    if (!searchQuery.trim()) return true;
    const query = searchQuery.toLowerCase();

    // Check date
    if (new Date(resp.submittedAt).toLocaleString().toLowerCase().includes(query)) return true;

    // Check all answers
    return Object.values(resp.answers).some((val) => {
      if (val === undefined || val === null) return false;
      if (Array.isArray(val)) {
        return val.some((item) => String(item).toLowerCase().includes(query));
      }
      return String(val).toLowerCase().includes(query);
    });
  });

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-20">
      {/* Top Header Card */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
            <span>Raw Data</span>
            <span aria-hidden="true">·</span>
            <span>{formResponses.length} {formResponses.length === 1 ? 'Entry' : 'Entries'}</span>
          </div>
          <h2 className="text-xl font-bold text-slate-900">{form.title} Data</h2>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => exportResponsesToCSV(form, formResponses)}
            disabled={formResponses.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Download CSV
          </button>

          {formResponses.length > 0 && (
            <button
              onClick={() => setDeleteTarget({ type: 'clear-all' })}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer border border-rose-200/60"
              title="Clear all responses (Password Protected)"
            >
              <Lock className="w-3 h-3 text-rose-500" />
              <Trash2 className="w-3.5 h-3.5" />
              Clear All
            </button>
          )}
        </div>
      </div>

      {/* Filter Bar: Team/Individual Level + Date Range Options */}
      {formResponses.length > 0 && (
        <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-xs space-y-3">
          {/* Individual Pills */}
          {individualNames.length > 0 && (
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mr-1">
                  Perspective:
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedIndividual(null)}
                  className={`px-3 py-1 rounded-full text-xs font-medium transition-all cursor-pointer flex items-center gap-1.5 ${
                    selectedIndividual === null
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>Team Level (All)</span>
                  <span
                    className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full ${
                      selectedIndividual === null ? 'bg-white/20 text-white' : 'bg-white text-slate-600'
                    }`}
                  >
                    {formResponses.length}
                  </span>
                </button>

                {individualNames.map((name) => {
                  const isSelected = selectedIndividual === name;
                  const count = formResponses.filter((r) => {
                    const val = r.answers[firstField?.id];
                    if (Array.isArray(val)) {
                      return val.map((v) => String(v).trim().toLowerCase()).includes(name.trim().toLowerCase());
                    }
                    return String(val).trim().toLowerCase() === name.trim().toLowerCase();
                  }).length;

                  return (
                    <button
                      key={name}
                      type="button"
                      onClick={() => setSelectedIndividual(isSelected ? null : name)}
                      className={`px-3 py-1 rounded-full text-xs font-medium transition-all cursor-pointer flex items-center gap-1.5 ${
                        isSelected
                          ? 'bg-indigo-600 text-white shadow-xs ring-2 ring-indigo-200'
                          : 'bg-indigo-50/70 hover:bg-indigo-100 text-indigo-900 border border-indigo-200/60'
                      }`}
                    >
                      <User className="w-3.5 h-3.5" />
                      <span>{name}</span>
                      <span
                        className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full ${
                          isSelected ? 'bg-white/25 text-white' : 'bg-white text-indigo-700'
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Date Range Options */}
          <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 flex-wrap">
              <Calendar className="w-3.5 h-3.5 text-slate-400 mr-1" />
              <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mr-1">
                Date Range:
              </span>
              {(
                [
                  { id: 'all', label: 'All Time' },
                  { id: 'today', label: 'Today' },
                  { id: '7d', label: 'Last 7 Days' },
                  { id: '30d', label: 'Last 30 Days' },
                  { id: 'custom', label: 'Custom...' },
                ] as { id: DateRangePreset; label: string }[]
              ).map((preset) => {
                const isActive = dateRangeOption === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setDateRangeOption(preset.id)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                      isActive
                        ? 'bg-slate-900 text-white font-semibold'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            {hasDuplicateTrackedFields && (
              <button
                type="button"
                onClick={() => setOnlyShowDuplicates(!onlyShowDuplicates)}
                className={`px-3 py-1 text-xs font-semibold rounded-lg border transition-all cursor-pointer flex items-center gap-1.5 ${
                  onlyShowDuplicates
                    ? 'bg-amber-100 text-amber-900 border-amber-300 shadow-2xs'
                    : 'bg-white text-slate-600 hover:text-slate-900 border-slate-200'
                }`}
                title="Filter responses to show only those containing duplicate entries"
              >
                <Repeat className="w-3.5 h-3.5 text-amber-600" />
                <span>Show Duplicates Only</span>
              </button>
            )}

            {(selectedIndividual !== null || dateRangeOption !== 'all' || onlyShowDuplicates) && (
              <button
                onClick={() => {
                  setSelectedIndividual(null);
                  setDateRangeOption('all');
                  setOnlyShowDuplicates(false);
                  setCustomStartDate('');
                  setCustomEndDate('');
                }}
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 underline cursor-pointer"
              >
                Reset Filters
              </button>
            )}
          </div>

          {/* Custom Date Picker Inputs */}
          {dateRangeOption === 'custom' && (
            <div className="flex items-center gap-3 pt-2 text-xs">
              <div className="flex items-center gap-1.5">
                <span className="text-slate-500 font-medium">From:</span>
                <input
                  type="date"
                  value={customStartDate}
                  onChange={(e) => setCustomStartDate(e.target.value)}
                  className="px-2 py-1 bg-white border border-slate-200 rounded-lg text-xs font-mono"
                />
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-slate-500 font-medium">To:</span>
                <input
                  type="date"
                  value={customEndDate}
                  onChange={(e) => setCustomEndDate(e.target.value)}
                  className="px-2 py-1 bg-white border border-slate-200 rounded-lg text-xs font-mono"
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Search Bar */}
      <div className="relative">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search through answers, choices, or dates..."
          className="w-full pl-9 pr-4 py-2.5 text-xs bg-white border border-slate-200 rounded-xl shadow-2xs focus:outline-none focus:ring-1 focus:ring-indigo-500"
        />
      </div>

      {/* Table Container */}
      {formResponses.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-12 text-center shadow-xs">
          <FileSpreadsheet className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-slate-900 mb-1">No responses yet</h3>
          <p className="text-xs text-slate-500 mb-4 max-w-sm mx-auto">
            Once responses are submitted, they will appear here in a clean table ready for inspection or CSV download.
          </p>
          <div className="flex items-center justify-center">
            <button
              onClick={onGoToFill}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-medium cursor-pointer"
            >
              Fill Out Form
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50/80 text-slate-500 font-semibold border-b border-slate-200">
                  <th className="py-3 px-4 w-12 text-center">#</th>
                  <th className="py-3 px-4 min-w-[140px]">Date Submitted</th>
                  {form.fields.map((field) => (
                    <th key={field.id} className="py-3 px-4 min-w-[160px] font-semibold text-slate-700">
                      <div className="flex items-center gap-1.5">
                        <span>{field.label}</span>
                        {field.trackDuplicates && (
                          <span
                            title="Duplicate tracking and count active for this field"
                            className="inline-flex items-center text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded-full text-[10px] font-semibold"
                          >
                            <Repeat className="w-2.5 h-2.5 mr-0.5 text-amber-600" />
                            Count
                          </span>
                        )}
                      </div>
                    </th>
                  ))}
                  <th className="py-3 px-4 w-16 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((resp, rowIdx) => {
                  const dateStr = new Date(resp.submittedAt).toLocaleDateString(undefined, {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  });

                  return (
                    <tr
                      key={resp.id}
                      onClick={() => setSelectedResponse(resp)}
                      className="hover:bg-slate-50/70 transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-4 text-center font-mono text-slate-400 text-[11px]">
                        {rowIdx + 1}
                      </td>
                      <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-slate-400" />
                          <span>{dateStr}</span>
                        </div>
                      </td>

                      {/* Values for each field */}
                      {form.fields.map((field) => {
                        const val = resp.answers[field.id];
                        let rendered: React.ReactNode = '-';

                        if (val !== undefined && val !== null && val !== '') {
                          if (field.type === 'bubble-select') {
                            const items = Array.isArray(val) ? val : [val];
                            rendered = (
                              <div className="flex flex-wrap gap-1">
                                {items.map((b: string) => (
                                  <span
                                    key={b}
                                    className="px-2 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-800 text-[11px] font-medium"
                                  >
                                    {b}
                                  </span>
                                ))}
                              </div>
                            );
                          } else if (field.type === 'rating') {
                            rendered = (
                              <span className="font-mono font-medium text-amber-600">
                                {val} ★
                              </span>
                            );
                          } else if (Array.isArray(val)) {
                            rendered = (
                              <span className="text-slate-700">{val.join(', ')}</span>
                            );
                          } else if (field.type === 'number') {
                            rendered = (
                              <span className="font-mono text-slate-800">
                                {val} {field.unit || ''}
                              </span>
                            );
                          } else {
                            const valStr = String(val);
                            let norm = valStr.trim().toLowerCase();
                            if (norm.startsWith('http://') || norm.startsWith('https://')) {
                              norm = norm.replace(/\/+$/, '');
                            }
                            const dupCount = duplicateFrequencyMap[field.id]?.[norm] || 0;
                            const isUrl = /^https?:\/\//i.test(valStr.trim());

                            rendered = (
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {isUrl ? (
                                  <a
                                    href={valStr.trim()}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={(e) => e.stopPropagation()}
                                    className="font-mono text-indigo-600 hover:text-indigo-800 hover:underline inline-flex items-center gap-1 truncate max-w-[200px]"
                                    title={valStr}
                                  >
                                    <span className="truncate">{valStr}</span>
                                    <ExternalLink className="w-3 h-3 shrink-0" />
                                  </a>
                                ) : (
                                  <span className="text-slate-700 line-clamp-2" title={valStr}>
                                    {valStr}
                                  </span>
                                )}

                                {field.trackDuplicates && dupCount > 1 && (
                                  <span
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300 shrink-0"
                                    title={`Entered ${dupCount} times across submissions`}
                                  >
                                    <Repeat className="w-2.5 h-2.5 text-amber-700" />
                                    {dupCount}×
                                  </span>
                                )}
                              </div>
                            );
                          }
                        }

                        return (
                          <td key={field.id} className="py-3 px-4 max-w-xs">
                            {rendered}
                          </td>
                        );
                      })}

                      {/* Delete row action (Locked with Password) */}
                      <td className="py-3 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                        <button
                          onClick={() => setDeleteTarget({ type: 'single', responseId: resp.id })}
                          title="Delete response (Password Protected)"
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Table Footer */}
          <div className="p-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            <span>
              Showing {filtered.length} of {formResponses.length} {formResponses.length === 1 ? 'response' : 'responses'}
            </span>
            <span>Click any row to inspect detail</span>
          </div>
        </div>
      )}

      {/* Response Detail Modal */}
      {selectedResponse && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setSelectedResponse(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-slate-200 space-y-4 max-h-[85vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <span className="text-xs text-slate-500">Response Detail</span>
                <h3 className="text-base font-bold text-slate-900">
                  {new Date(selectedResponse.submittedAt).toLocaleString()}
                </h3>
              </div>
              <button
                onClick={() => setSelectedResponse(null)}
                className="text-xs text-slate-400 hover:text-slate-700 px-2 py-1 rounded cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="space-y-3">
              {form.fields.map((f, i) => {
                const answer = selectedResponse.answers[f.id];
                return (
                  <div key={f.id} className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-[11px] font-semibold text-slate-500">
                        {i + 1}. {f.label}
                      </span>
                      {f.trackDuplicates && answer !== undefined && answer !== null && String(answer).trim() !== '' && (() => {
                        let norm = String(answer).trim().toLowerCase();
                        if (norm.startsWith('http://') || norm.startsWith('https://')) {
                          norm = norm.replace(/\/+$/, '');
                        }
                        const dupCount = duplicateFrequencyMap[f.id]?.[norm] || 0;
                        return (
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              dupCount > 1
                                ? 'bg-amber-100 text-amber-900 border border-amber-300'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            <Repeat className="w-2.5 h-2.5 text-amber-700" />
                            {dupCount > 1 ? `Entered ${dupCount}× total` : 'Unique (1×)'}
                          </span>
                        );
                      })()}
                    </div>
                    <div className="text-xs font-medium text-slate-800">
                      {answer === undefined || answer === null || answer === '' ? (
                        <span className="text-slate-400 italic">No answer provided</span>
                      ) : f.type === 'bubble-select' ? (
                        <div className="flex flex-wrap gap-1.5 mt-1">
                          {(Array.isArray(answer) ? answer : [answer]).map((b: string) => (
                            <span
                              key={b}
                              className="px-2.5 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-800 text-xs font-medium"
                            >
                              {b}
                            </span>
                          ))}
                        </div>
                      ) : Array.isArray(answer) ? (
                        answer.join(', ')
                      ) : f.type === 'rating' ? (
                        `${answer} ★ / 5`
                      ) : typeof answer === 'string' && /^https?:\/\//i.test(answer.trim()) ? (
                        <a
                          href={answer.trim()}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-mono text-indigo-600 hover:underline inline-flex items-center gap-1 text-xs break-all"
                        >
                          <span>{answer}</span>
                          <ExternalLink className="w-3 h-3 shrink-0" />
                        </a>
                      ) : (
                        `${answer} ${f.unit || ''}`
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="pt-2 flex justify-end">
              <button
                onClick={() => {
                  setDeleteTarget({ type: 'single', responseId: selectedResponse.id });
                }}
                className="px-3 py-1.5 text-xs text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5"
                title="Delete response (Password Protected)"
              >
                <Lock className="w-3.5 h-3.5" />
                <Trash2 className="w-3.5 h-3.5" />
                Delete Response
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Password Prompt Modal for Deletions */}
      <PasswordPromptModal
        isOpen={deleteTarget !== null}
        title={
          deleteTarget?.type === 'clear-all'
            ? 'Password Required to Clear All Responses'
            : 'Password Required to Delete Response'
        }
        description={
          deleteTarget?.type === 'clear-all'
            ? 'Clearing all responses is locked. Enter password (Peppy) to permanently erase all responses.'
            : 'Deleting responses is locked. Enter password (Peppy) to confirm deletion.'
        }
        actionButtonLabel="Confirm Delete"
        onConfirm={() => {
          if (!deleteTarget) return;
          if (deleteTarget.type === 'single') {
            onDeleteResponse(deleteTarget.responseId);
            if (selectedResponse?.id === deleteTarget.responseId) {
              setSelectedResponse(null);
            }
          } else if (deleteTarget.type === 'clear-all') {
            onClearAllResponses();
            setSelectedResponse(null);
          }
          setDeleteTarget(null);
        }}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
};
