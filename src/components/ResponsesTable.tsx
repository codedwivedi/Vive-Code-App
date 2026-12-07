import React, { useState, useMemo, useEffect } from 'react';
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
  Edit3,
  GitMerge,
  Check,
  RotateCcw,
  Filter,
  Layers,
  X,
  Sparkles,
  Copy,
  Plus,
  Minus,
  Clock,
  MessageSquare,
} from 'lucide-react';
import { exportResponsesToCSV } from '../utils/storage';
import { PasswordPromptModal } from './PasswordPromptModal';

interface ResponsesTableProps {
  form: FormDefinition;
  responses: FormResponse[];
  onDeleteResponse: (responseId: string) => void;
  onClearAllResponses: () => void;
  onGoToFill: () => void;
  onUpdateResponse?: (
    responseId: string,
    updatedAnswers: Record<string, any>,
    options?: { merge?: boolean }
  ) => void;
  onDuplicateResponse?: (
    sourceResponse: FormResponse,
    count: number,
    options?: {
      answersOverride?: Record<string, any>;
      submittedAtOverride?: string;
      triggerChatAlerts?: boolean;
    }
  ) => Promise<void> | void;
  onUpdateForm?: (updated: FormDefinition) => void;
}

type DateRangePreset = 'all' | 'today' | '7d' | '30d' | 'custom';

interface PersistedResponsesFilter {
  searchQuery?: string;
  selectedIndividual?: string | null;
  dateRangeOption?: DateRangePreset;
  customStartDate?: string;
  customEndDate?: string;
  onlyShowDuplicates?: boolean;
  filterFieldId?: string;
  filterFieldValue?: string;
}

const getSavedFilter = (formId: string): PersistedResponsesFilter => {
  try {
    const raw = typeof window !== 'undefined' ? localStorage.getItem(`peppy_responses_filter_${formId}`) : null;
    if (raw) return JSON.parse(raw);
  } catch {}
  return {};
};

export const ResponsesTable: React.FC<ResponsesTableProps> = ({
  form,
  responses,
  onDeleteResponse,
  onClearAllResponses,
  onGoToFill,
  onUpdateResponse,
  onDuplicateResponse,
  onUpdateForm,
}) => {
  const initialFilter = useMemo(() => getSavedFilter(form.id), [form.id]);

  const [searchQuery, setSearchQuery] = useState(initialFilter.searchQuery || '');
  const [selectedResponse, setSelectedResponse] = useState<FormResponse | null>(null);
  const [selectedIndividual, setSelectedIndividual] = useState<string | null>(
    initialFilter.selectedIndividual !== undefined ? initialFilter.selectedIndividual : null
  );
  const [dateRangeOption, setDateRangeOption] = useState<DateRangePreset>(
    initialFilter.dateRangeOption || 'all'
  );
  const [customStartDate, setCustomStartDate] = useState<string>(initialFilter.customStartDate || '');
  const [customEndDate, setCustomEndDate] = useState<string>(initialFilter.customEndDate || '');
  const [onlyShowDuplicates, setOnlyShowDuplicates] = useState(
    initialFilter.onlyShowDuplicates || false
  );
  const [filterFieldId, setFilterFieldId] = useState<string>(initialFilter.filterFieldId || '');
  const [filterFieldValue, setFilterFieldValue] = useState<string>(initialFilter.filterFieldValue || '');

  // Edit & Merge State
  const [editingResponse, setEditingResponse] = useState<FormResponse | null>(null);
  const [editDraftAnswers, setEditDraftAnswers] = useState<Record<string, any>>({});
  const [mergeOption, setMergeOption] = useState<boolean>(true); // true = merge updated data with existing data; false = overwrite
  const [appendMultiChoices, setAppendMultiChoices] = useState<boolean>(true);

  // Duplicate Record State
  const [duplicatingResponse, setDuplicatingResponse] = useState<FormResponse | null>(null);
  const [duplicateCountInput, setDuplicateCountInput] = useState<string>('1');
  const [duplicateTimestampMode, setDuplicateTimestampMode] = useState<'now' | 'original' | 'custom'>('now');
  const [customDuplicateDateTime, setCustomDuplicateDateTime] = useState<string>('');
  const [customizeDuplicateFields, setCustomizeDuplicateFields] = useState<boolean>(false);
  const [duplicateDraftAnswers, setDuplicateDraftAnswers] = useState<Record<string, any>>({});
  const [triggerDuplicateChatAlerts, setTriggerDuplicateChatAlerts] = useState<boolean>(false);
  const [isDuplicating, setIsDuplicating] = useState<boolean>(false);

  // Keep this filter in Responses across sessions, page changes, and tabs
  useEffect(() => {
    try {
      const dataToSave: PersistedResponsesFilter = {
        searchQuery,
        selectedIndividual,
        dateRangeOption,
        customStartDate,
        customEndDate,
        onlyShowDuplicates,
        filterFieldId,
        filterFieldValue,
      };
      localStorage.setItem(`peppy_responses_filter_${form.id}`, JSON.stringify(dataToSave));
    } catch {}
  }, [
    form.id,
    searchQuery,
    selectedIndividual,
    dateRangeOption,
    customStartDate,
    customEndDate,
    onlyShowDuplicates,
    filterFieldId,
    filterFieldValue,
  ]);

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedIndividual(null);
    setDateRangeOption('all');
    setCustomStartDate('');
    setCustomEndDate('');
    setOnlyShowDuplicates(false);
    setFilterFieldId('');
    setFilterFieldValue('');
    try {
      localStorage.removeItem(`peppy_responses_filter_${form.id}`);
    } catch {}
  };

  const isFilterActive =
    Boolean(searchQuery.trim()) ||
    selectedIndividual !== null ||
    dateRangeOption !== 'all' ||
    onlyShowDuplicates ||
    Boolean(filterFieldId && filterFieldValue.trim());

  const handleStartEditResponse = (resp: FormResponse) => {
    setEditingResponse(resp);
    setEditDraftAnswers({ ...resp.answers });
    setMergeOption(true);
    setAppendMultiChoices(true);
  };

  const handleSaveEditResponse = () => {
    if (!editingResponse || !onUpdateResponse) return;

    let finalAnswers: Record<string, any> = {};

    if (mergeOption) {
      // Merge with existing data: preserve untouched fields, merge modified fields
      finalAnswers = { ...editingResponse.answers };

      form.fields.forEach((field) => {
        const draftVal = editDraftAnswers[field.id];
        const existingVal = editingResponse.answers[field.id];

        if (draftVal !== undefined && JSON.stringify(draftVal) !== JSON.stringify(existingVal)) {
          if (
            appendMultiChoices &&
            (field.type === 'multi-choice' || field.type === 'bubble-select') &&
            Array.isArray(draftVal) &&
            Array.isArray(existingVal)
          ) {
            finalAnswers[field.id] = Array.from(new Set([...existingVal, ...draftVal]));
          } else {
            finalAnswers[field.id] = draftVal;
          }
        }
      });
    } else {
      // Overwrite all data
      finalAnswers = { ...editDraftAnswers };
    }

    onUpdateResponse(editingResponse.id, finalAnswers, { merge: mergeOption });

    if (selectedResponse?.id === editingResponse.id) {
      setSelectedResponse({ ...editingResponse, answers: finalAnswers });
    }

    setEditingResponse(null);
  };

  const toLocalDateTimeInput = (isoOrDate: string | Date) => {
    const d = new Date(isoOrDate);
    if (isNaN(d.getTime())) return '';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const handleStartDuplicateResponse = (resp: FormResponse) => {
    setDuplicatingResponse(resp);
    setDuplicateCountInput('1');
    setDuplicateTimestampMode('now');
    setCustomDuplicateDateTime(toLocalDateTimeInput(new Date()));
    setCustomizeDuplicateFields(false);
    setDuplicateDraftAnswers(JSON.parse(JSON.stringify(resp.answers || {})));
    setTriggerDuplicateChatAlerts(false);
  };

  const parsedDuplicateCount = Math.max(
    1,
    Math.min(500, parseInt(duplicateCountInput, 10) || 1)
  );

  const handleConfirmDuplicateResponse = async () => {
    if (!duplicatingResponse || !onDuplicateResponse || isDuplicating) return;
    setIsDuplicating(true);
    try {
      let submittedAtOverride: string | undefined;
      if (duplicateTimestampMode === 'original') {
        submittedAtOverride = duplicatingResponse.submittedAt;
      } else if (duplicateTimestampMode === 'custom' && customDuplicateDateTime) {
        const customDate = new Date(customDuplicateDateTime);
        if (!isNaN(customDate.getTime())) {
          submittedAtOverride = customDate.toISOString();
        }
      }

      await onDuplicateResponse(duplicatingResponse, parsedDuplicateCount, {
        answersOverride: customizeDuplicateFields ? duplicateDraftAnswers : undefined,
        submittedAtOverride,
        triggerChatAlerts: triggerDuplicateChatAlerts,
      });
      setDuplicatingResponse(null);
    } finally {
      setIsDuplicating(false);
    }
  };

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

    // Specific Question/Field Filter
    if (filterFieldId && filterFieldValue.trim()) {
      const fieldAns = resp.answers[filterFieldId];
      if (fieldAns === undefined || fieldAns === null) return false;
      const term = filterFieldValue.trim().toLowerCase();
      if (Array.isArray(fieldAns)) {
        if (!fieldAns.some((item) => String(item).toLowerCase().includes(term))) {
          return false;
        }
      } else if (!String(fieldAns).toLowerCase().includes(term)) {
        return false;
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

            {isFilterActive && (
              <button
                onClick={handleResetFilters}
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

          {/* Question / Field Filter Row */}
          <div className="pt-2.5 border-t border-slate-100 flex items-center gap-2 flex-wrap text-xs">
            <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mr-1 flex items-center gap-1">
              <Filter className="w-3 h-3 text-slate-400" />
              <span>Field Filter:</span>
            </span>

            <select
              value={filterFieldId}
              onChange={(e) => {
                setFilterFieldId(e.target.value);
                setFilterFieldValue('');
              }}
              className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1 text-slate-700 text-xs focus:ring-1 focus:ring-indigo-500"
            >
              <option value="">All Questions (No field filter)</option>
              {form.fields.map((f, i) => (
                <option key={f.id} value={f.id}>
                  {i + 1}. {f.label}
                </option>
              ))}
            </select>

            {filterFieldId && (
              <div className="flex items-center gap-1.5 flex-1 min-w-[200px]">
                {(() => {
                  const selField = form.fields.find((f) => f.id === filterFieldId);
                  if (selField?.options && selField.options.length > 0) {
                    return (
                      <select
                        value={filterFieldValue}
                        onChange={(e) => setFilterFieldValue(e.target.value)}
                        className="bg-white border border-slate-300 rounded-lg px-2.5 py-1 text-slate-800 text-xs flex-1 focus:ring-1 focus:ring-indigo-500"
                      >
                        <option value="">Select option to filter...</option>
                        {selField.options.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    );
                  }
                  return (
                    <input
                      type="text"
                      value={filterFieldValue}
                      onChange={(e) => setFilterFieldValue(e.target.value)}
                      placeholder="Type answer to filter..."
                      className="bg-white border border-slate-300 rounded-lg px-2.5 py-1 text-slate-800 text-xs flex-1 focus:ring-1 focus:ring-indigo-500"
                    />
                  );
                })()}

                {filterFieldValue && (
                  <button
                    type="button"
                    onClick={() => setFilterFieldValue('')}
                    className="p-1 text-slate-400 hover:text-slate-600 rounded cursor-pointer"
                    title="Clear field value"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Persistent Filter Notification Banner (Kept in Responses) */}
      {isFilterActive && (
        <div className="bg-indigo-50/80 border border-indigo-200/80 rounded-xl px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs shadow-2xs">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-indigo-500 animate-pulse" />
            <span className="font-semibold text-indigo-950">
              Filter Active &amp; Retained:
            </span>
            <span className="text-indigo-800">
              Showing <strong>{filtered.length}</strong> of <strong>{formResponses.length}</strong> responses.
              Filters stay kept in Responses across visits until cleared.
            </span>
          </div>

          <button
            type="button"
            onClick={handleResetFilters}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white hover:bg-indigo-100 text-indigo-900 border border-indigo-200 rounded-lg text-xs font-semibold transition-colors cursor-pointer self-start sm:self-auto shrink-0 shadow-2xs"
          >
            <RotateCcw className="w-3 h-3 text-indigo-600" />
            <span>Reset Filters</span>
          </button>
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
                  <th className="py-3 px-4 w-28 text-right">Action</th>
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

                      {/* Actions: Duplicate, Edit & Merge, Delete row */}
                      <td className="py-3 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1">
                          {onDuplicateResponse && (
                            <button
                              type="button"
                              onClick={() => handleStartDuplicateResponse(resp)}
                              title="Duplicate Record (Create 1 or as many copies as you want)"
                              className="p-1.5 text-emerald-600 hover:text-emerald-800 hover:bg-emerald-50 rounded-md transition-colors cursor-pointer"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleStartEditResponse(resp)}
                            title="Edit & Merge Response Data"
                            className="p-1.5 text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50 rounded-md transition-colors cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget({ type: 'single', responseId: resp.id })}
                            title="Delete response (Password Protected)"
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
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

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2 flex-wrap">
                {onDuplicateResponse && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = selectedResponse;
                      setSelectedResponse(null);
                      handleStartDuplicateResponse(target);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold shadow-2xs transition-colors cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Duplicate Record</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const target = selectedResponse;
                    setSelectedResponse(null);
                    handleStartEditResponse(target);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold shadow-2xs transition-colors cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Edit &amp; Merge Data</span>
                </button>
              </div>

              <button
                onClick={() => {
                  setDeleteTarget({ type: 'single', responseId: selectedResponse.id });
                }}
                className="px-3 py-1.5 text-xs text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5"
                title="Delete response (Password Protected)"
              >
                <Lock className="w-3.5 h-3.5" />
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Response</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit & Merge Data Modal */}
      {editingResponse && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in"
          onClick={() => setEditingResponse(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center">
                  <GitMerge className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Edit Response Data &amp; Merge
                  </h3>
                  <p className="text-xs text-slate-500">
                    Update fields and choose whether to merge changes into the existing record or replace it.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setEditingResponse(null)}
                className="text-xs text-slate-400 hover:text-slate-700 p-1.5 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Merge Strategy Selector */}
            <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/90 space-y-2.5">
              <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider block">
                Update Strategy:
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <label
                  className={`p-3 rounded-xl border cursor-pointer transition-all flex items-start gap-2.5 ${
                    mergeOption
                      ? 'bg-indigo-50 border-indigo-300 ring-2 ring-indigo-500/20 shadow-2xs'
                      : 'bg-white border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="mergeStrategy"
                    checked={mergeOption}
                    onChange={() => setMergeOption(true)}
                    className="mt-0.5 text-indigo-600 focus:ring-indigo-500"
                  />
                  <div>
                    <span className="font-bold text-slate-900 block flex items-center gap-1.5">
                      <GitMerge className="w-3.5 h-3.5 text-indigo-600" />
                      Merge with Existing Data
                    </span>
                    <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                      Safely preserves all other fields and history. Only updates modified fields.
                    </p>
                  </div>
                </label>

                <label
                  className={`p-3 rounded-xl border cursor-pointer transition-all flex items-start gap-2.5 ${
                    !mergeOption
                      ? 'bg-indigo-50 border-indigo-300 ring-2 ring-indigo-500/20 shadow-2xs'
                      : 'bg-white border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="mergeStrategy"
                    checked={!mergeOption}
                    onChange={() => setMergeOption(false)}
                    className="mt-0.5 text-indigo-600 focus:ring-indigo-500"
                  />
                  <div>
                    <span className="font-bold text-slate-900 block flex items-center gap-1.5">
                      <RotateCcw className="w-3.5 h-3.5 text-slate-600" />
                      Overwrite All Data
                    </span>
                    <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                      Completely replaces all fields with the values below.
                    </p>
                  </div>
                </label>
              </div>

              {mergeOption && (
                <label className="flex items-center gap-2 cursor-pointer pt-1 text-[11px] text-slate-700 font-medium">
                  <input
                    type="checkbox"
                    checked={appendMultiChoices}
                    onChange={(e) => setAppendMultiChoices(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>
                    For multi-choice / bubble fields: <strong>Union/append</strong> new choices to existing choices (instead of replacing)
                  </span>
                </label>
              )}
            </div>

            {/* Editable Fields Form */}
            <div className="space-y-3.5 pt-1">
              {form.fields.map((field, i) => {
                const currentDraftVal = editDraftAnswers[field.id];
                const originalVal = editingResponse.answers[field.id];
                const isModified = JSON.stringify(currentDraftVal) !== JSON.stringify(originalVal);

                return (
                  <div
                    key={field.id}
                    className={`p-3 rounded-xl border transition-all ${
                      isModified
                        ? 'bg-indigo-50/40 border-indigo-300/80 shadow-2xs'
                        : 'bg-slate-50/70 border-slate-200/70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                        <span>{i + 1}. {field.label}</span>
                        {field.unit && <span className="text-[11px] font-normal text-slate-400">({field.unit})</span>}
                      </label>
                      {isModified ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-indigo-700 bg-indigo-100 px-2 py-0.5 rounded-full">
                          <Sparkles className="w-2.5 h-2.5" />
                          Modified (will merge)
                        </span>
                      ) : (
                        <span className="text-[10px] text-slate-400 font-medium">
                          Unchanged
                        </span>
                      )}
                    </div>

                    {/* Input according to field type */}
                    {field.type === 'single-choice' || (field.options && field.options.length > 0 && field.type !== 'multi-choice' && field.type !== 'bubble-select') ? (
                      <select
                        value={currentDraftVal || ''}
                        onChange={(e) =>
                          setEditDraftAnswers({ ...editDraftAnswers, [field.id]: e.target.value })
                        }
                        className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 focus:ring-1 focus:ring-indigo-500"
                      >
                        <option value="">(None / Empty)</option>
                        {field.options?.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    ) : field.type === 'multi-choice' || field.type === 'bubble-select' ? (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {field.options?.map((opt) => {
                          const currentArr = Array.isArray(currentDraftVal)
                            ? currentDraftVal
                            : currentDraftVal
                            ? [currentDraftVal]
                            : [];
                          const isChecked = currentArr.includes(opt);
                          return (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => {
                                const next = isChecked
                                  ? currentArr.filter((item: string) => item !== opt)
                                  : [...currentArr, opt];
                                setEditDraftAnswers({ ...editDraftAnswers, [field.id]: next });
                              }}
                              className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-all cursor-pointer flex items-center gap-1 ${
                                isChecked
                                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              {isChecked && <Check className="w-3 h-3 text-white" />}
                              <span>{opt}</span>
                            </button>
                          );
                        })}
                      </div>
                    ) : field.type === 'textarea' ? (
                      <textarea
                        rows={2}
                        value={currentDraftVal || ''}
                        onChange={(e) =>
                          setEditDraftAnswers({ ...editDraftAnswers, [field.id]: e.target.value })
                        }
                        className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 focus:ring-1 focus:ring-indigo-500"
                      />
                    ) : field.type === 'number' || field.type === 'rating' ? (
                      <input
                        type="number"
                        value={currentDraftVal !== undefined ? currentDraftVal : ''}
                        onChange={(e) =>
                          setEditDraftAnswers({
                            ...editDraftAnswers,
                            [field.id]: e.target.value === '' ? '' : Number(e.target.value),
                          })
                        }
                        className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 font-mono focus:ring-1 focus:ring-indigo-500"
                      />
                    ) : field.type === 'date' ? (
                      <input
                        type="date"
                        value={currentDraftVal || ''}
                        onChange={(e) =>
                          setEditDraftAnswers({ ...editDraftAnswers, [field.id]: e.target.value })
                        }
                        className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 font-mono focus:ring-1 focus:ring-indigo-500"
                      />
                    ) : (
                      <input
                        type="text"
                        value={currentDraftVal !== undefined && currentDraftVal !== null ? currentDraftVal : ''}
                        onChange={(e) =>
                          setEditDraftAnswers({ ...editDraftAnswers, [field.id]: e.target.value })
                        }
                        className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 focus:ring-1 focus:ring-indigo-500"
                      />
                    )}
                  </div>
                );
              })}
            </div>

            {/* Modal Footer with Merge Save Button */}
            <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setEditingResponse(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleSaveEditResponse}
                className="inline-flex items-center gap-1.5 px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all shadow-sm cursor-pointer"
              >
                <GitMerge className="w-4 h-4" />
                <span>{mergeOption ? 'Save & Merge Data' : 'Save & Overwrite'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Duplicate Record Modal (Create 1 or as many copies as desired) */}
      {duplicatingResponse && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in"
          onClick={() => !isDuplicating && setDuplicatingResponse(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                  <Copy className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Duplicate Record
                  </h3>
                  <p className="text-xs text-slate-500">
                    Create as many copies of this entry as you want. Syncs automatically to database &amp; Google Sheets.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isDuplicating}
                onClick={() => setDuplicatingResponse(null)}
                className="text-slate-400 hover:text-slate-700 p-1.5 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Source Record Preview */}
            <div className="bg-slate-50 rounded-xl border border-slate-200/80 p-3 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span className="font-semibold uppercase tracking-wider text-slate-400">Source Record</span>
                <span>Original: {new Date(duplicatingResponse.submittedAt).toLocaleString()}</span>
              </div>
              <div className="flex flex-wrap gap-2 pt-0.5">
                {form.fields.slice(0, 4).map((f) => {
                  const v = duplicatingResponse.answers[f.id];
                  if (v === undefined || v === null || v === '') return null;
                  const display = Array.isArray(v) ? v.join(', ') : String(v);
                  return (
                    <span
                      key={f.id}
                      className="inline-flex items-center gap-1 px-2 py-0.5 bg-white border border-slate-200 rounded-md text-[11px] text-slate-700 max-w-[220px] truncate"
                      title={`${f.label}: ${display}`}
                    >
                      <strong className="text-slate-900">{f.label}:</strong>
                      <span className="truncate">{display}</span>
                    </span>
                  );
                })}
              </div>
            </div>

            {/* Number of Copies Selector */}
            <div className="bg-emerald-50/60 border border-emerald-200/80 rounded-xl p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <label className="text-xs font-bold text-slate-900 block">
                    Number of Duplicate Copies
                  </label>
                  <span className="text-[11px] text-slate-600">
                    Enter any number (1 – 500 per batch) or pick a quick preset
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const next = Math.max(1, parsedDuplicateCount - 1);
                      setDuplicateCountInput(String(next));
                    }}
                    className="w-8 h-8 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 flex items-center justify-center text-slate-700 cursor-pointer"
                    title="Decrease copies"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={duplicateCountInput}
                    onChange={(e) => setDuplicateCountInput(e.target.value)}
                    onBlur={() => setDuplicateCountInput(String(parsedDuplicateCount))}
                    className="w-20 h-8 text-center font-mono font-bold text-sm bg-white border-2 border-emerald-500 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const next = Math.min(500, parsedDuplicateCount + 1);
                      setDuplicateCountInput(String(next));
                    }}
                    className="w-8 h-8 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 flex items-center justify-center text-slate-700 cursor-pointer"
                    title="Increase copies"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Quick Count Presets */}
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 mr-1">
                  Quick Select:
                </span>
                {[1, 2, 3, 5, 10, 25, 50].map((preset) => {
                  const isActive = parsedDuplicateCount === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setDuplicateCountInput(String(preset))}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer border ${
                        isActive
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-400 hover:bg-emerald-50'
                      }`}
                    >
                      {preset}×
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Timestamp Strategy */}
            <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3.5 space-y-2.5">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                <Clock className="w-3.5 h-3.5 text-slate-500" />
                <span>Timestamp for Duplicated Copies</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                <label
                  className={`p-2.5 rounded-lg border cursor-pointer transition-all flex items-center gap-2 ${
                    duplicateTimestampMode === 'now'
                      ? 'bg-white border-emerald-500 ring-1 ring-emerald-500/30 font-semibold text-slate-900'
                      : 'bg-white/70 border-slate-200 text-slate-600 hover:bg-white'
                  }`}
                >
                  <input
                    type="radio"
                    name="dupTimestampMode"
                    checked={duplicateTimestampMode === 'now'}
                    onChange={() => setDuplicateTimestampMode('now')}
                    className="text-emerald-600 focus:ring-emerald-500"
                  />
                  <span>Current Time (Now)</span>
                </label>

                <label
                  className={`p-2.5 rounded-lg border cursor-pointer transition-all flex items-center gap-2 ${
                    duplicateTimestampMode === 'original'
                      ? 'bg-white border-emerald-500 ring-1 ring-emerald-500/30 font-semibold text-slate-900'
                      : 'bg-white/70 border-slate-200 text-slate-600 hover:bg-white'
                  }`}
                >
                  <input
                    type="radio"
                    name="dupTimestampMode"
                    checked={duplicateTimestampMode === 'original'}
                    onChange={() => setDuplicateTimestampMode('original')}
                    className="text-emerald-600 focus:ring-emerald-500"
                  />
                  <span>Original Timestamp</span>
                </label>

                <label
                  className={`p-2.5 rounded-lg border cursor-pointer transition-all flex items-center gap-2 ${
                    duplicateTimestampMode === 'custom'
                      ? 'bg-white border-emerald-500 ring-1 ring-emerald-500/30 font-semibold text-slate-900'
                      : 'bg-white/70 border-slate-200 text-slate-600 hover:bg-white'
                  }`}
                >
                  <input
                    type="radio"
                    name="dupTimestampMode"
                    checked={duplicateTimestampMode === 'custom'}
                    onChange={() => setDuplicateTimestampMode('custom')}
                    className="text-emerald-600 focus:ring-emerald-500"
                  />
                  <span>Custom Date/Time</span>
                </label>
              </div>

              {duplicateTimestampMode === 'custom' && (
                <div className="pt-1">
                  <input
                    type="datetime-local"
                    value={customDuplicateDateTime}
                    onChange={(e) => setCustomDuplicateDateTime(e.target.value)}
                    className="w-full sm:w-auto px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-mono text-slate-800 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
              )}
            </div>

            {/* Optional: Modify Fields Before Duplicating */}
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <button
                type="button"
                onClick={() => setCustomizeDuplicateFields(!customizeDuplicateFields)}
                className="w-full px-3.5 py-2.5 bg-slate-50 hover:bg-slate-100 flex items-center justify-between text-xs font-semibold text-slate-700 transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Edit3 className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Modify field values for the duplicated copies (optional)</span>
                </span>
                <span className="text-[11px] text-indigo-600 font-bold">
                  {customizeDuplicateFields ? 'Hide Fields' : 'Edit Fields'}
                </span>
              </button>

              {customizeDuplicateFields && (
                <div className="p-3.5 space-y-3 bg-white border-t border-slate-200 max-h-64 overflow-y-auto">
                  {form.fields.map((field, i) => {
                    const currentVal = duplicateDraftAnswers[field.id];
                    return (
                      <div key={field.id} className="space-y-1">
                        <label className="text-[11px] font-bold text-slate-700 block">
                          {i + 1}. {field.label}
                        </label>
                        {field.type === 'single-choice' ||
                        (field.options &&
                          field.options.length > 0 &&
                          field.type !== 'multi-choice' &&
                          field.type !== 'bubble-select') ? (
                          <select
                            value={currentVal || ''}
                            onChange={(e) =>
                              setDuplicateDraftAnswers({
                                ...duplicateDraftAnswers,
                                [field.id]: e.target.value,
                              })
                            }
                            className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-800"
                          >
                            <option value="">(None / Empty)</option>
                            {field.options?.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        ) : field.type === 'multi-choice' || field.type === 'bubble-select' ? (
                          <div className="flex flex-wrap gap-1.5">
                            {field.options?.map((opt) => {
                              const currentArr = Array.isArray(currentVal)
                                ? currentVal
                                : currentVal
                                ? [currentVal]
                                : [];
                              const isChecked = currentArr.includes(opt);
                              return (
                                <button
                                  key={opt}
                                  type="button"
                                  onClick={() => {
                                    const next = isChecked
                                      ? currentArr.filter((item: string) => item !== opt)
                                      : [...currentArr, opt];
                                    setDuplicateDraftAnswers({
                                      ...duplicateDraftAnswers,
                                      [field.id]: next,
                                    });
                                  }}
                                  className={`px-2 py-1 rounded-lg text-[11px] font-medium border cursor-pointer ${
                                    isChecked
                                      ? 'bg-emerald-600 text-white border-emerald-600'
                                      : 'bg-slate-50 text-slate-700 border-slate-200'
                                  }`}
                                >
                                  {opt}
                                </button>
                              );
                            })}
                          </div>
                        ) : field.type === 'textarea' ? (
                          <textarea
                            rows={2}
                            value={currentVal || ''}
                            onChange={(e) =>
                              setDuplicateDraftAnswers({
                                ...duplicateDraftAnswers,
                                [field.id]: e.target.value,
                              })
                            }
                            className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-800"
                          />
                        ) : field.type === 'number' || field.type === 'rating' ? (
                          <input
                            type="number"
                            value={currentVal !== undefined ? currentVal : ''}
                            onChange={(e) =>
                              setDuplicateDraftAnswers({
                                ...duplicateDraftAnswers,
                                [field.id]: e.target.value === '' ? '' : Number(e.target.value),
                              })
                            }
                            className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 font-mono"
                          />
                        ) : field.type === 'date' ? (
                          <input
                            type="date"
                            value={currentVal || ''}
                            onChange={(e) =>
                              setDuplicateDraftAnswers({
                                ...duplicateDraftAnswers,
                                [field.id]: e.target.value,
                              })
                            }
                            className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 font-mono"
                          />
                        ) : (
                          <input
                            type="text"
                            value={currentVal !== undefined && currentVal !== null ? currentVal : ''}
                            onChange={(e) =>
                              setDuplicateDraftAnswers({
                                ...duplicateDraftAnswers,
                                [field.id]: e.target.value,
                              })
                            }
                            className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-800"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Optional Google Chat Instant Alerts Toggle (when rules exist) */}
            {form.chatNotificationRules &&
              form.chatNotificationRules.filter((r) => r.enabled).length > 0 && (
                <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer bg-slate-50 px-3 py-2 rounded-lg border border-slate-200">
                  <input
                    type="checkbox"
                    checked={triggerDuplicateChatAlerts}
                    onChange={(e) => setTriggerDuplicateChatAlerts(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                  <MessageSquare className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                  <span>
                    Also trigger Google Chat instant alerts for duplicated records
                    {parsedDuplicateCount > 5 && ' (will send multiple messages)'}
                  </span>
                </label>
              )}

            {/* Modal Footer */}
            <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
              <button
                type="button"
                disabled={isDuplicating}
                onClick={() => setDuplicatingResponse(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                Cancel
              </button>

              <button
                type="button"
                disabled={isDuplicating}
                onClick={handleConfirmDuplicateResponse}
                className="inline-flex items-center gap-1.5 px-5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-all shadow-sm cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>
                  {isDuplicating
                    ? 'Duplicating...'
                    : `Create ${parsedDuplicateCount} Duplicate ${parsedDuplicateCount === 1 ? 'Record' : 'Records'}`}
                </span>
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
