import React, { useState, useEffect } from 'react';
import { FormDefinition, FormResponse, FormField } from '../types';
import { BarChart } from './charts/BarChart';
import { DonutChart } from './charts/DonutChart';
import { RatingBreakdown } from './charts/RatingBreakdown';
import { NumberStats } from './charts/NumberStats';
import { TimelineChart } from './charts/TimelineChart';
import { WordFrequency } from './charts/WordFrequency';
import { BubbleChart } from './charts/BubbleChart';
import { DuplicateTracker } from './charts/DuplicateTracker';
import { RadarChart } from './charts/RadarChart';
import { GaugeChart } from './charts/GaugeChart';
import { FunnelChart } from './charts/FunnelChart';
import { ActivityHeatmap } from './charts/ActivityHeatmap';
import { CorrelationMatrix } from './charts/CorrelationMatrix';
import {
  BarChart3,
  PieChart,
  Table,
  Download,
  Users,
  CheckCircle2,
  ArrowRight,
  TrendingUp,
  Clock,
  Layers,
  User,
  Calendar,
  SlidersHorizontal,
  X,
  RotateCcw,
  Eye,
  EyeOff,
  ChevronDown,
  ChevronUp,
  Lock,
  Repeat,
  Compass,
  Gauge,
  Filter,
  Flame,
  Grid3X3,
  Sparkles,
  Merge,
  MessageSquare,
} from 'lucide-react';
import { exportResponsesToCSV } from '../utils/storage';
import { PasswordPromptModal } from './PasswordPromptModal';
import { DateRangePicker, DateRangePreset, formatDisplayDate } from './DateRangePicker';
import { MergeDataFieldsModal } from './MergeDataFieldsModal';
import { getAggregatedChartData, getCombinedFieldsChartData } from '../utils/chartDataMerge';
import { MergedFieldGroup, FieldOptionMergeRule } from '../types';

interface VisualChartsProps {
  form: FormDefinition;
  responses: FormResponse[];
  onGoToFill: () => void;
  onUpdateForm?: (updatedForm: FormDefinition) => void;
  onOpenChatAlerts?: () => void;
}

type ChartViewType = 'bar' | 'donut' | 'table' | 'bubbles' | 'radar' | 'gauge' | 'funnel';
type AnalyticsInsightMode = 'questions' | 'temporal' | 'correlation';

// Helper to provide a compact readable summary when visual charts are hidden
const getQuestionQuickSummary = (field: FormField, answers: any[]): string => {
  if (answers.length === 0) return 'No responses recorded in view';

  // If duplicate tracking is enabled, provide duplicate metrics in quick summary
  if (field.trackDuplicates) {
    const rawList: string[] = [];
    answers.forEach((ans) => {
      if (ans !== undefined && ans !== null && String(ans).trim() !== '') {
        if (Array.isArray(ans)) {
          ans.forEach((i) => rawList.push(String(i).trim().toLowerCase().replace(/\/+$/, '')));
        } else {
          rawList.push(String(ans).trim().toLowerCase().replace(/\/+$/, ''));
        }
      }
    });
    const map: Record<string, number> = {};
    rawList.forEach((item) => {
      map[item] = (map[item] || 0) + 1;
    });
    const dupCount = Object.values(map).filter((c) => c > 1).length;
    const maxRep = Math.max(0, ...Object.values(map));
    if (dupCount > 0) {
      return `Duplicate Check: ${dupCount} duplicate values detected (highest repetition: ${maxRep}×)`;
    }
    return `Duplicate Check: All ${rawList.length} entries are unique`;
  }

  if (field.type === 'rating') {
    const nums = answers.map(Number).filter((n) => !isNaN(n));
    if (nums.length === 0) return 'No rating data';
    const avg = (nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(1);
    return `Average Rating: ${avg} / ${field.max || 5} (${nums.length} ratings)`;
  }
  if (field.type === 'number') {
    const nums = answers.map(Number).filter((n) => !isNaN(n));
    if (nums.length === 0) return 'No numeric data';
    const avg = (nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(1);
    return `Average: ${avg} ${field.unit || ''}`.trim();
  }
  if (field.type === 'single-choice' || field.type === 'multi-choice' || field.type === 'bubble-select') {
    const counts: Record<string, number> = {};
    answers.forEach((ans) => {
      const list = Array.isArray(ans) ? ans : [ans];
      list.forEach((item) => {
        if (item) counts[item] = (counts[item] || 0) + 1;
      });
    });
    const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    if (sorted.length > 0 && sorted[0][1] > 0) {
      return `Top Selection: "${sorted[0][0]}" (${sorted[0][1]} picks)`;
    }
    return `${answers.length} choices submitted`;
  }
  if (field.type === 'date') {
    return `${answers.length} date entries recorded`;
  }
  return `${answers.length} responses recorded`;
};

export const VisualCharts: React.FC<VisualChartsProps> = ({
  form,
  responses,
  onGoToFill,
  onUpdateForm,
  onOpenChatAlerts,
}) => {
  // Chart view preference per choice question
  const [chartPreferences, setChartPreferences] = useState<Record<string, ChartViewType>>({});
  const [copiedSummary, setCopiedSummary] = useState(false);

  // Persistent Hide visual charts state (global toggle + per-question collapse)
  const getInitialHiddenIds = (): Record<string, boolean> => {
    const map: Record<string, boolean> = {};
    if (form.hiddenChartQuestionIds && Array.isArray(form.hiddenChartQuestionIds) && form.hiddenChartQuestionIds.length > 0) {
      form.hiddenChartQuestionIds.forEach((id) => {
        map[id] = true;
      });
      return map;
    }
    try {
      const local = localStorage.getItem(`peppy_hidden_charts_${form.id}`);
      if (local) {
        const parsed = JSON.parse(local);
        if (Array.isArray(parsed)) {
          parsed.forEach((id) => {
            map[id] = true;
          });
        }
      }
    } catch {}
    return map;
  };

  const getInitialHideAll = (): boolean => {
    if (form.hideAllVisualCharts !== undefined && form.hideAllVisualCharts !== null) {
      return Boolean(form.hideAllVisualCharts);
    }
    try {
      const local = localStorage.getItem(`peppy_hide_all_charts_${form.id}`);
      if (local !== null) return local === 'true';
    } catch {}
    return false;
  };

  const [hideAllCharts, setHideAllCharts] = useState<boolean>(getInitialHideAll);
  const [hiddenQuestionIds, setHiddenQuestionIds] = useState<Record<string, boolean>>(getInitialHiddenIds);

  // Keep state synchronized with form definition and storage
  useEffect(() => {
    setHideAllCharts(getInitialHideAll());
    setHiddenQuestionIds(getInitialHiddenIds());
  }, [form.id, form.hideAllVisualCharts, form.hiddenChartQuestionIds]);

  // Helper to persist hidden charts so they STAY hidden permanently until manually unhidden
  const persistHiddenState = (newHiddenMap: Record<string, boolean>, newHideAll: boolean) => {
    const hiddenIdsList = Object.keys(newHiddenMap).filter((id) => newHiddenMap[id]);
    try {
      localStorage.setItem(`peppy_hidden_charts_${form.id}`, JSON.stringify(hiddenIdsList));
      localStorage.setItem(`peppy_hide_all_charts_${form.id}`, String(newHideAll));
    } catch {}

    if (onUpdateForm) {
      onUpdateForm({
        ...form,
        hiddenChartQuestionIds: hiddenIdsList,
        hideAllVisualCharts: newHideAll,
        updatedAt: new Date().toISOString(),
      });
    }
  };

  // Visibility lock modal state (Password: Peppy)
  const [showVisibilityLockModal, setShowVisibilityLockModal] = useState(false);
  const [pendingVisibilityAction, setPendingVisibilityAction] = useState<(() => void) | null>(null);

  const requestVisibilityChange = (action: () => void) => {
    setPendingVisibilityAction(() => action);
    setShowVisibilityLockModal(true);
  };

  const toggleHideQuestion = (id: string) => {
    const next = {
      ...hiddenQuestionIds,
      [id]: !hiddenQuestionIds[id],
    };
    setHiddenQuestionIds(next);
    persistHiddenState(next, hideAllCharts);
  };

  const handleToggleHideAll = () => {
    const next = !hideAllCharts;
    setHideAllCharts(next);
    persistHiddenState(hiddenQuestionIds, next);
  };

  const handleUnhideAll = () => {
    setHideAllCharts(false);
    setHiddenQuestionIds({});
    persistHiddenState({}, false);
  };

  // Visual Charts Merged Data Fields & Option Merges (Only in Visual Charts)
  const getInitialMergedGroups = (): MergedFieldGroup[] => {
    if (form.mergedFieldGroups && Array.isArray(form.mergedFieldGroups)) {
      return form.mergedFieldGroups;
    }
    try {
      const local = localStorage.getItem(`peppy_merged_chart_fields_${form.id}`);
      if (local) {
        const parsed = JSON.parse(local);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  };

  const getInitialOptionMerges = (): FieldOptionMergeRule[] => {
    if (form.fieldOptionMerges && Array.isArray(form.fieldOptionMerges)) {
      return form.fieldOptionMerges;
    }
    try {
      const local = localStorage.getItem(`peppy_field_option_merges_${form.id}`);
      if (local) {
        const parsed = JSON.parse(local);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  };

  const [mergedFieldGroups, setMergedFieldGroups] = useState<MergedFieldGroup[]>(getInitialMergedGroups);
  const [fieldOptionMerges, setFieldOptionMerges] = useState<FieldOptionMergeRule[]>(getInitialOptionMerges);
  const [showMergeModal, setShowMergeModal] = useState(false);
  const [mergeModalInitialFieldId, setMergeModalInitialFieldId] = useState<string | null>(null);

  // Sync merges with form definition
  useEffect(() => {
    if (form.mergedFieldGroups) {
      setMergedFieldGroups(form.mergedFieldGroups);
    }
    if (form.fieldOptionMerges) {
      setFieldOptionMerges(form.fieldOptionMerges);
    }
  }, [form.id, form.mergedFieldGroups, form.fieldOptionMerges]);

  const handleUpdateMerges = (
    nextGroups: MergedFieldGroup[],
    nextOptionMerges: FieldOptionMergeRule[]
  ) => {
    setMergedFieldGroups(nextGroups);
    setFieldOptionMerges(nextOptionMerges);
    try {
      localStorage.setItem(`peppy_merged_chart_fields_${form.id}`, JSON.stringify(nextGroups));
      localStorage.setItem(`peppy_field_option_merges_${form.id}`, JSON.stringify(nextOptionMerges));
    } catch {}

    if (onUpdateForm) {
      onUpdateForm({
        ...form,
        mergedFieldGroups: nextGroups,
        fieldOptionMerges: nextOptionMerges,
        updatedAt: new Date().toISOString(),
      });
    }
  };

  // Perspective & Filtering
  const [insightMode, setInsightMode] = useState<AnalyticsInsightMode>('questions');
  const [perspectiveFieldId, setPerspectiveFieldId] = useState<string>(form.fields[0]?.id || '');
  const [selectedPerspectiveValue, setSelectedPerspectiveValue] = useState<string | null>(null);
  const [dateRangeOption, setDateRangeOption] = useState<DateRangePreset>('all');
  const [customStartDate, setCustomStartDate] = useState<string>('');
  const [customEndDate, setCustomEndDate] = useState<string>('');
  const [showNumericFilter, setShowNumericFilter] = useState(false);
  const [numericFilterFieldId, setNumericFilterFieldId] = useState<string>('');
  const [numericMin, setNumericMin] = useState<string>('');
  const [numericMax, setNumericMax] = useState<string>('');

  const formResponses = responses.filter((r) => r.formId === form.id);
  const perspectiveField = form.fields.find((f) => f.id === perspectiveFieldId) || form.fields[0];
  const numericFields = form.fields.filter((f) => f.type === 'number' || f.type === 'rating');

  // Extract distinct candidate values for the selected perspective field (options + submitted answers)
  const submittedPerspectiveValues = formResponses
    .map((r) => r.answers[perspectiveField?.id])
    .filter((v) => v !== undefined && v !== null && v !== '')
    .flatMap((v) => (Array.isArray(v) ? v : [v]))
    .map((v) => String(v).trim())
    .filter((v) => v.length > 0);

  const perspectiveValues = Array.from(
    new Set([
      ...(perspectiveField?.options || []),
      ...submittedPerspectiveValues,
    ])
  );

  // Multi-dimensional filtering: Perspective + Date Range + Numeric Range
  const filteredResponses = formResponses.filter((r) => {
    // 1. Perspective Filter (can be ANY question: Team member, Resource type, Rating, Category, etc.)
    if (selectedPerspectiveValue && perspectiveField) {
      const val = r.answers[perspectiveField.id];
      const matches = Array.isArray(val)
        ? val.map((v) => String(v).trim().toLowerCase()).includes(selectedPerspectiveValue.trim().toLowerCase())
        : String(val).trim().toLowerCase() === selectedPerspectiveValue.trim().toLowerCase();
      if (!matches) return false;
    }

    // 2. Date Range Filter
    const submittedTime = new Date(r.submittedAt).getTime();
    const now = Date.now();

    if (dateRangeOption === 'today') {
      const startOfToday = new Date();
      startOfToday.setHours(0, 0, 0, 0);
      if (submittedTime < startOfToday.getTime()) return false;
    } else if (dateRangeOption === 'yesterday') {
      const startOfYesterday = new Date();
      startOfYesterday.setDate(startOfYesterday.getDate() - 1);
      startOfYesterday.setHours(0, 0, 0, 0);
      const endOfYesterday = new Date();
      endOfYesterday.setDate(endOfYesterday.getDate() - 1);
      endOfYesterday.setHours(23, 59, 59, 999);
      if (submittedTime < startOfYesterday.getTime() || submittedTime > endOfYesterday.getTime()) return false;
    } else if (dateRangeOption === '7d') {
      const sevenDaysAgo = now - 7 * 24 * 60 * 60 * 1000;
      if (submittedTime < sevenDaysAgo) return false;
    } else if (dateRangeOption === '30d') {
      const thirtyDaysAgo = now - 30 * 24 * 60 * 60 * 1000;
      if (submittedTime < thirtyDaysAgo) return false;
    } else if (dateRangeOption === 'thisMonth') {
      const startOfMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime();
      if (submittedTime < startOfMonth) return false;
    } else if (dateRangeOption === 'lastMonth') {
      const nowD = new Date();
      const startOfLastMonth = new Date(nowD.getFullYear(), nowD.getMonth() - 1, 1).getTime();
      const endOfLastMonth = new Date(nowD.getFullYear(), nowD.getMonth(), 0, 23, 59, 59, 999).getTime();
      if (submittedTime < startOfLastMonth || submittedTime > endOfLastMonth) return false;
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

    // 3. Numeric Data Range Filter
    if (numericFilterFieldId) {
      const answerVal = Number(r.answers[numericFilterFieldId]);
      if (isNaN(answerVal)) return false;

      if (numericMin !== '') {
        const minNum = Number(numericMin);
        if (!isNaN(minNum) && answerVal < minNum) return false;
      }
      if (numericMax !== '') {
        const maxNum = Number(numericMax);
        if (!isNaN(maxNum) && answerVal > maxNum) return false;
      }
    }

    return true;
  });

  const totalFilteredCount = filteredResponses.length;

  const hasActiveFilters =
    selectedPerspectiveValue !== null ||
    dateRangeOption !== 'all' ||
    (numericFilterFieldId !== '' && (numericMin !== '' || numericMax !== ''));

  const handleResetAllFilters = () => {
    setSelectedPerspectiveValue(null);
    setDateRangeOption('all');
    setCustomStartDate('');
    setCustomEndDate('');
    setNumericFilterFieldId('');
    setNumericMin('');
    setNumericMax('');
  };

  // Set chart preference for a question
  const setQuestionChartView = (questionId: string, view: ChartViewType) => {
    setChartPreferences((prev) => ({ ...prev, [questionId]: view }));
  };

  // Compute completion stats for current view
  let totalFieldCountPossible = form.fields.length * totalFilteredCount;
  let totalFieldsFilled = 0;
  filteredResponses.forEach((resp) => {
    form.fields.forEach((field) => {
      const val = resp.answers[field.id];
      if (val !== undefined && val !== null && val !== '' && (!Array.isArray(val) || val.length > 0)) {
        totalFieldsFilled++;
      }
    });
  });

  const completionRate =
    totalFieldCountPossible > 0 ? Math.round((totalFieldsFilled / totalFieldCountPossible) * 100) : 100;

  // Latest submission in current view
  const latestResponse =
    filteredResponses.length > 0
      ? [...filteredResponses].sort(
          (a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime()
        )[0]
      : null;

  // Copy quick summary to clipboard
  const handleCopySummary = () => {
    let titlePrefix = `📊 ${form.title} - Visual Summary\n`;
    if (selectedPerspectiveValue) {
      titlePrefix += `Filtered by ${perspectiveField?.label}: ${selectedPerspectiveValue}\n`;
    }
    if (dateRangeOption !== 'all') {
      titlePrefix += `Date Range: ${dateRangeOption === 'today' ? 'Today' : dateRangeOption === '7d' ? 'Last 7 Days' : dateRangeOption === '30d' ? 'Last 30 Days' : `${customStartDate} to ${customEndDate}`}\n`;
    }

    let summaryText = `${titlePrefix}`;
    summaryText += `Responses: ${totalFilteredCount} of ${formResponses.length} total\n`;
    summaryText += `Completion Rate: ${completionRate}%\n\n`;

    form.fields.forEach((field, i) => {
      summaryText += `${i + 1}. ${field.label}\n`;
      const answers = filteredResponses
        .map((r) => r.answers[field.id])
        .filter((a) => a !== undefined && a !== null && a !== '');

      if (field.type === 'rating') {
        const nums = answers.map(Number).filter((n) => !isNaN(n));
        const avg = nums.length > 0 ? (nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(1) : 'N/A';
        summaryText += `   Average Rating: ${avg} / 5 (${nums.length} ratings)\n`;
      } else if (field.type === 'single-choice' || field.type === 'multi-choice' || field.type === 'bubble-select') {
        const counts: Record<string, number> = {};
        answers.forEach((ans) => {
          const list = Array.isArray(ans) ? ans : [ans];
          list.forEach((item) => {
            counts[item] = (counts[item] || 0) + 1;
          });
        });
        const topChoice = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
        if (topChoice) {
          summaryText += `   Top Choice: "${topChoice[0]}" with ${topChoice[1]} votes\n`;
        }
      } else if (field.type === 'number') {
        const nums = answers.map(Number).filter((n) => !isNaN(n));
        const avg = nums.length > 0 ? (nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(1) : 'N/A';
        summaryText += `   Average: ${avg} ${field.unit || ''}\n`;
      }
      summaryText += '\n';
    });

    navigator.clipboard.writeText(summaryText);
    setCopiedSummary(true);
    setTimeout(() => setCopiedSummary(false), 2200);
  };

  // If 0 responses exist at all across the form
  if (formResponses.length === 0) {
    return (
      <div className="max-w-2xl mx-auto py-16 px-4 text-center space-y-5">
        <div className="w-16 h-16 bg-indigo-50 text-indigo-600 rounded-2xl flex items-center justify-center mx-auto border border-indigo-100 shadow-xs">
          <BarChart3 className="w-8 h-8" />
        </div>
        <div>
          <h2 className="text-xl font-bold text-slate-900 mb-2">No responses recorded yet</h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Responses submitted through your form will automatically appear here as interactive charts, graphs, and summary metrics.
          </p>
        </div>

        {perspectiveValues.length > 0 && (
          <div className="p-4 bg-white rounded-2xl border border-slate-200/80 max-w-md mx-auto text-left shadow-2xs">
            <span className="text-xs font-semibold text-slate-700 block mb-2">
              Ready for {perspectiveField?.label} Insights:
            </span>
            <div className="flex flex-wrap gap-1.5">
              <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-medium flex items-center gap-1">
                <Users className="w-3 h-3 text-slate-500" />
                All ({perspectiveField?.label})
              </span>
              {perspectiveValues.map((name: string) => (
                <span
                  key={name}
                  className="px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200/60 text-xs font-medium flex items-center gap-1"
                >
                  <User className="w-3 h-3 text-indigo-500" />
                  {name}
                </span>
              ))}
            </div>
            <p className="text-[11px] text-slate-400 mt-2">
              Once responses are recorded, you can filter by any field as your perspective dimension.
            </p>
          </div>
        )}

        <div className="flex items-center justify-center pt-2">
          <button
            onClick={onGoToFill}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-sm font-medium transition-colors shadow-sm cursor-pointer"
          >
            Fill Out Form
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-16">
      {/* Top Banner & Action Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-500 mb-1 flex-wrap">
            <span>Visual Charts</span>
            <span aria-hidden="true">·</span>
            <span>Real-time Form Insights</span>
            {selectedPerspectiveValue && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-indigo-600">Perspective: {selectedPerspectiveValue}</span>
              </>
            )}
            {dateRangeOption !== 'all' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-indigo-600">
                  Range:{' '}
                  {dateRangeOption === 'today'
                    ? 'Today'
                    : dateRangeOption === 'yesterday'
                    ? 'Yesterday'
                    : dateRangeOption === '7d'
                    ? 'Last 7 Days'
                    : dateRangeOption === '30d'
                    ? 'Last 30 Days'
                    : dateRangeOption === 'thisMonth'
                    ? 'This Month'
                    : dateRangeOption === 'lastMonth'
                    ? 'Last Month'
                    : customStartDate && customEndDate
                    ? `${formatDisplayDate(customStartDate)} – ${formatDisplayDate(customEndDate)}`
                    : 'Custom Range'}
                </span>
              </>
            )}
          </div>
          <h2 className="text-xl font-bold text-slate-900">{form.title}</h2>
          <p className="text-xs text-slate-500 mt-0.5">{form.description || 'Live charts from your form data'}</p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Toggle Hide/Show All Charts (Password Protected) */}
          <button
            type="button"
            onClick={() => requestVisibilityChange(handleToggleHideAll)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-all cursor-pointer border ${
              hideAllCharts
                ? 'bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100 shadow-2xs'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
            title={hideAllCharts ? 'Show all visual charts (Password Protected)' : 'Hide all visual charts (Password Protected)'}
          >
            <Lock className="w-3 h-3 text-slate-400" />
            {hideAllCharts ? (
              <>
                <Eye className="w-3.5 h-3.5 text-amber-700" />
                <span className="font-semibold">Show Charts</span>
              </>
            ) : (
              <>
                <EyeOff className="w-3.5 h-3.5 text-slate-500" />
                <span>Hide Charts</span>
              </>
            )}
          </button>

          <button
            onClick={handleCopySummary}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
          >
            <TrendingUp className="w-3.5 h-3.5" />
            {copiedSummary ? 'Copied Summary!' : 'Copy Summary'}
          </button>

          <button
            onClick={() => exportResponsesToCSV(form, filteredResponses)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            {hasActiveFilters ? `Export Filtered CSV (${totalFilteredCount})` : 'Export CSV'}
          </button>
        </div>
      </div>

      {/* Admin Hidden Charts Banner (Persists until admin unhides) */}
      {(hideAllCharts || Object.values(hiddenQuestionIds).some(Boolean)) && (
        <div className="bg-amber-50/90 border border-amber-200/90 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-200/70 text-amber-900 flex items-center justify-center font-bold text-sm shrink-0">
              <Lock className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-bold text-amber-950 flex items-center gap-1.5">
                <span>Visual Charts Hidden by Admin</span>
                <span className="text-[10px] bg-amber-200 text-amber-900 font-extrabold px-1.5 py-0.2 rounded-full">
                  Locked Hidden
                </span>
              </div>
              <p className="text-[11px] text-amber-800">
                {hideAllCharts
                  ? 'All visual charts are hidden by admin. They will remain hidden across sessions until manually unhidden.'
                  : `${Object.values(hiddenQuestionIds).filter(Boolean).length} visual chart(s) hidden by admin. They will stay hidden until manually unhidden.`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => requestVisibilityChange(handleUnhideAll)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-semibold shadow-2xs transition-colors cursor-pointer self-start sm:self-auto shrink-0"
            title="Unhide all charts (Password Protected)"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Unhide All Charts</span>
          </button>
        </div>
      )}

      {/* Filter Control Dashboard (Perspective + Date Range + Value Range) */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-4">
        {/* Row 1: Perspective Dimension (Any Field: Team, Category, Resource, Rating, etc.) */}
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div
                className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                  selectedPerspectiveValue
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 text-slate-700'
                }`}
              >
                {selectedPerspectiveValue ? <Layers className="w-4 h-4" /> : <Users className="w-4 h-4" />}
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wide flex items-center gap-1.5">
                    <span>Perspective Dimension:</span>
                  </h4>

                  {/* Dropdown to select ANY field as the perspective */}
                  <div className="relative inline-flex items-center">
                    <select
                      value={perspectiveFieldId}
                      onChange={(e) => {
                        setPerspectiveFieldId(e.target.value);
                        setSelectedPerspectiveValue(null);
                      }}
                      className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200/80 border border-slate-200 text-xs font-semibold text-slate-800 rounded-lg cursor-pointer focus:outline-none focus:ring-2 focus:ring-indigo-500 pr-7"
                    >
                      {form.fields.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.label} ({f.type})
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-500 absolute right-2 pointer-events-none" />
                  </div>

                  {selectedPerspectiveValue ? (
                    <span className="text-[11px] font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 rounded-full">
                      Filtered: {selectedPerspectiveValue}
                    </span>
                  ) : (
                    <span className="text-[11px] font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-full">
                      Showing All
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {selectedPerspectiveValue
                    ? `Displaying numbers, charts, and answers strictly for "${selectedPerspectiveValue}" in "${perspectiveField?.label}"`
                    : `Displaying aggregated numbers across all values for "${perspectiveField?.label}" (${formResponses.length} entries)`}
                </p>
              </div>
            </div>

            {selectedPerspectiveValue && (
              <button
                type="button"
                onClick={() => setSelectedPerspectiveValue(null)}
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 px-3 py-1.5 rounded-xl transition-colors cursor-pointer self-start sm:self-auto flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                View All ({perspectiveField?.label})
              </button>
            )}
          </div>

          {/* Selectable Filter Pills for the Chosen Field */}
          <div className="flex items-center gap-2 flex-wrap pt-1">
            <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mr-1">
              Select {perspectiveField?.label}:
            </span>

            {/* View All Pill */}
            <button
              type="button"
              onClick={() => setSelectedPerspectiveValue(null)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-all cursor-pointer flex items-center gap-1.5 ${
                selectedPerspectiveValue === null
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>All ({perspectiveField?.label || 'Form'})</span>
              <span
                className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full ${
                  selectedPerspectiveValue === null ? 'bg-white/20 text-white' : 'bg-white text-slate-600'
                }`}
              >
                {formResponses.length}
              </span>
            </button>

            {/* Individual Value Pills (e.g. Any option or text answer) */}
            {perspectiveValues.map((valName) => {
              const isSelected = selectedPerspectiveValue === valName;
              const count = formResponses.filter((r) => {
                const val = r.answers[perspectiveField?.id];
                if (Array.isArray(val)) {
                  return val.map((v) => String(v).trim().toLowerCase()).includes(valName.trim().toLowerCase());
                }
                return String(val).trim().toLowerCase() === valName.trim().toLowerCase();
              }).length;

              return (
                <button
                  key={valName}
                  type="button"
                  onClick={() => setSelectedPerspectiveValue(isSelected ? null : valName)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-all cursor-pointer flex items-center gap-1.5 ${
                    isSelected
                      ? 'bg-indigo-600 text-white shadow-xs ring-2 ring-indigo-200'
                      : 'bg-indigo-50/70 hover:bg-indigo-100 text-indigo-900 border border-indigo-200/60'
                  }`}
                >
                  <span>{valName}</span>
                  <span
                    className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full ${
                      isSelected ? 'bg-white/25 text-white' : 'bg-white text-indigo-700 shadow-2xs'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Row 2: Date / Time Range Filter with interactive DateRangePicker */}
        <div className="pt-3 border-t border-slate-100 space-y-3">
          <DateRangePicker
            value={dateRangeOption}
            startDate={customStartDate}
            endDate={customEndDate}
            onChange={(preset, start, end) => {
              setDateRangeOption(preset);
              setCustomStartDate(start);
              setCustomEndDate(end);
            }}
            responses={formResponses}
            totalCount={formResponses.length}
            filteredCount={totalFilteredCount}
          />

          {/* Optional Numeric Data Range Filter (for ratings or numeric fields) */}
          {numericFields.length > 0 && (
            <div className="pt-2">
              <button
                type="button"
                onClick={() => setShowNumericFilter(!showNumericFilter)}
                className="text-xs text-slate-600 hover:text-indigo-600 font-medium flex items-center gap-1.5 cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Filter by Value / Data Range (Rating or Number)</span>
                <span className="text-[10px] text-slate-400">
                  {showNumericFilter ? '▲ Hide' : '▼ Expand'}
                </span>
                {numericFilterFieldId && (numericMin !== '' || numericMax !== '') && (
                  <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.2 rounded-full ml-1">
                    Value Filter Active
                  </span>
                )}
              </button>

              {showNumericFilter && (
                <div className="mt-2.5 p-3 bg-slate-50 rounded-xl border border-slate-200/80 flex items-center gap-3 flex-wrap text-xs">
                  <div className="flex items-center gap-2">
                    <span className="text-slate-500 font-medium">Field:</span>
                    <select
                      value={numericFilterFieldId}
                      onChange={(e) => setNumericFilterFieldId(e.target.value)}
                      className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                    >
                      <option value="">Select a numeric question...</option>
                      {numericFields.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.label} ({f.type === 'rating' ? 'Rating' : 'Number'})
                        </option>
                      ))}
                    </select>
                  </div>

                  {numericFilterFieldId && (
                    <>
                      <div className="flex items-center gap-1.5">
                        <span className="text-slate-500 font-medium">Min:</span>
                        <input
                          type="number"
                          placeholder="Min"
                          value={numericMin}
                          onChange={(e) => setNumericMin(e.target.value)}
                          className="w-20 px-2 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 font-mono"
                        />
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-slate-500 font-medium">Max:</span>
                        <input
                          type="number"
                          placeholder="Max"
                          value={numericMax}
                          onChange={(e) => setNumericMax(e.target.value)}
                          className="w-20 px-2 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 font-mono"
                        />
                      </div>
                      {(numericMin !== '' || numericMax !== '') && (
                        <button
                          type="button"
                          onClick={() => {
                            setNumericMin('');
                            setNumericMax('');
                          }}
                          className="text-[11px] text-slate-500 hover:text-slate-800 underline cursor-pointer"
                        >
                          Clear Range
                        </button>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Top Level Metric KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs font-medium">
              {selectedPerspectiveValue ? `Entries (${selectedPerspectiveValue})` : 'Responses in View'}
            </span>
            <Users className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-2xl font-bold font-mono text-slate-900">{totalFilteredCount}</div>
          <p className="text-[11px] text-slate-400 mt-0.5">
            {hasActiveFilters
              ? `${Math.round((totalFilteredCount / Math.max(formResponses.length, 1)) * 100)}% of ${formResponses.length} total entries`
              : 'All entries combined'}
          </p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs font-medium">Completion Rate</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold font-mono text-slate-900">{completionRate}%</div>
          <p className="text-[11px] text-slate-400 mt-0.5">Questions answered</p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs font-medium">Perspective Field</span>
            <Layers className="w-4 h-4 text-sky-600" />
          </div>
          <div className="text-sm font-bold text-slate-900 truncate" title={perspectiveField?.label}>
            {perspectiveField?.label}
          </div>
          <p className="text-[11px] text-slate-400 mt-0.5 font-mono">
            {perspectiveValues.length} distinct values
          </p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs font-medium">Latest Entry</span>
            <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-sm font-semibold text-slate-900 truncate">
            {latestResponse
              ? new Date(latestResponse.submittedAt).toLocaleDateString(undefined, {
                  month: 'short',
                  day: 'numeric',
                  hour: 'numeric',
                  minute: '2-digit',
                })
              : 'None'}
          </div>
          <p className="text-[11px] text-slate-400 mt-0.5">
            {selectedPerspectiveValue ? `For ${selectedPerspectiveValue}` : 'In current range'}
          </p>
        </div>
      </div>

      {/* Analytics Insight Mode Selector */}
      <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100/90 rounded-xl border border-slate-200/60 shadow-2xs">
          <button
            type="button"
            onClick={() => setInsightMode('questions')}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-all cursor-pointer ${
              insightMode === 'questions'
                ? 'bg-white text-indigo-700 font-semibold shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>Question Charts ({form.fields.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setInsightMode('temporal')}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-all cursor-pointer ${
              insightMode === 'temporal'
                ? 'bg-white text-emerald-700 font-semibold shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Flame className="w-3.5 h-3.5 text-emerald-600" />
            <span>Temporal Velocity Matrix</span>
          </button>

          <button
            type="button"
            onClick={() => setInsightMode('correlation')}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-all cursor-pointer ${
              insightMode === 'correlation'
                ? 'bg-white text-indigo-700 font-semibold shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Grid3X3 className="w-3.5 h-3.5 text-indigo-600" />
            <span>Cross-Question Heatmap</span>
          </button>
        </div>
      </div>

      {/* Mode 2: Temporal Activity Heatmap */}
      {insightMode === 'temporal' && (
        <ActivityHeatmap responses={filteredResponses} />
      )}

      {/* Mode 3: Correlation Matrix */}
      {insightMode === 'correlation' && (
        <CorrelationMatrix form={form} responses={filteredResponses} />
      )}

      {/* Mode 1: Per Question Chart Cards */}
      {insightMode === 'questions' && (totalFilteredCount === 0 ? (
        <div className="bg-white p-8 rounded-2xl border border-slate-200 text-center space-y-3 shadow-xs">
          <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center mx-auto">
            <Calendar className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-slate-900">No responses match the selected range</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            There are no submissions matching your current filter criteria ({formResponses.length} total entries exist).
          </p>
          <div className="flex items-center justify-center gap-2 pt-2">
            <button
              onClick={handleResetAllFilters}
              className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold cursor-pointer"
            >
              Reset All Filters
            </button>
            <button
              onClick={onGoToFill}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold cursor-pointer"
            >
              Submit New Response
            </button>
          </div>
        </div>
      ) : (
        /* Per Question Chart Cards */
        <div className="space-y-6">
          {/* Section Header with Hide All Charts / Show All Charts Option and Merge Data Fields */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-indigo-600" />
              <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                {hideAllCharts ? 'Question Summaries' : 'Visual Charts & Graphs'} ({form.fields.length})
              </h3>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {/* Webhooks & Alerts Button */}
              {onOpenChatAlerts && (
                <button
                  type="button"
                  onClick={onOpenChatAlerts}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 shadow-2xs transition-all cursor-pointer"
                  title="Configure and save Google Chat Webhook URLs and Instant Alerts"
                >
                  <MessageSquare className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Webhooks &amp; Alerts</span>
                  {form.chatNotificationRules &&
                    form.chatNotificationRules.filter((r) => r.enabled).length > 0 && (
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    )}
                </button>
              )}

              {/* Merge Data Fields Button (Visual Charts Only) */}
              <button
                type="button"
                onClick={() => {
                  setMergeModalInitialFieldId(null);
                  setShowMergeModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 shadow-2xs transition-all cursor-pointer"
                title="Combine 2+ fields or merge options into a single field (Visual Charts Only)"
              >
                <Merge className="w-3.5 h-3.5 text-indigo-600" />
                <span>Merge Data Fields</span>
                {(mergedFieldGroups.length > 0 || fieldOptionMerges.length > 0) && (
                  <span className="px-1.5 py-0.2 bg-indigo-600 text-white rounded-full text-[10px] font-bold">
                    {mergedFieldGroups.length + fieldOptionMerges.length}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => requestVisibilityChange(() => setHideAllCharts(!hideAllCharts))}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  hideAllCharts
                    ? 'bg-amber-50 text-amber-900 border border-amber-300 hover:bg-amber-100'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
                title="Toggle all charts visibility (Password Protected)"
              >
                <Lock className="w-3 h-3 text-slate-400" />
                {hideAllCharts ? (
                  <>
                    <Eye className="w-3.5 h-3.5 text-amber-700" />
                    <span>Show All Charts</span>
                  </>
                ) : (
                  <>
                    <EyeOff className="w-3.5 h-3.5 text-slate-500" />
                    <span>Hide All Charts</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Banner shown when all visual charts are hidden */}
          {hideAllCharts && (
            <div className="bg-amber-50/80 border border-amber-200/90 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                  <EyeOff className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-xs font-bold text-amber-950 block">
                    Visual Charts are Hidden
                  </span>
                  <span className="text-[11px] text-amber-800/80">
                    Displaying compact summary statistics. High-level KPIs, perspective switcher, and date range filters remain active.
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  requestVisibilityChange(() => {
                    setHideAllCharts(false);
                    persistHiddenState(hiddenQuestionIds, false);
                  })
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold shadow-xs transition-colors cursor-pointer self-start sm:self-auto shrink-0"
              >
                <Lock className="w-3.5 h-3.5 text-amber-400" />
                <Eye className="w-3.5 h-3.5" />
                Show All Charts
              </button>
            </div>
          )}

          {/* Combined Merged Field Groups (Visual Charts Only) */}
          {mergedFieldGroups.map((group) => {
            const isGroupHidden = hideAllCharts || !!hiddenQuestionIds[group.id];
            const combinedData = getCombinedFieldsChartData(
              group,
              form,
              filteredResponses,
              fieldOptionMerges
            );
            const currentView = chartPreferences[group.id] || group.preferredChartType || 'bar';

            return (
              <div
                key={group.id}
                className="bg-white rounded-2xl border-2 border-indigo-200/90 shadow-xs overflow-hidden p-6 transition-all hover:border-indigo-300"
              >
                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-indigo-100">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-slate-500 mb-1 flex-wrap">
                      <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-[10px] font-bold flex items-center gap-1">
                        <Merge className="w-3 h-3 text-indigo-600" />
                        Merged Field Group
                      </span>
                      <span>·</span>
                      <span className="font-semibold text-slate-700">
                        {group.sourceFieldIds.length} Questions Combined into One
                      </span>
                      <span>·</span>
                      <span>
                        {combinedData.totalSelections} total responses pooled
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                      <span>{group.title}</span>
                    </h3>
                    {group.description && (
                      <p className="text-xs text-slate-500 mt-0.5">{group.description}</p>
                    )}
                    <div className="flex items-center gap-1.5 flex-wrap mt-1.5 text-xs text-slate-500">
                      <span className="text-[11px] font-medium text-slate-400">Combined from:</span>
                      {combinedData.sourceFields.map((sf, idx) => (
                        <span
                          key={sf.id}
                          className="px-2 py-0.5 bg-slate-100 border border-slate-200 rounded-md text-[11px] font-medium text-slate-800"
                        >
                          {idx + 1}. {sf.label}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
                    {/* View switcher */}
                    {!isGroupHidden && (
                      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg flex-wrap">
                        <button
                          onClick={() => setQuestionChartView(group.id, 'bubbles')}
                          className={`px-2.5 py-1 text-xs font-medium rounded-md transition-all cursor-pointer flex items-center gap-1 ${
                            currentView === 'bubbles'
                              ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          <Layers className="w-3.5 h-3.5 text-indigo-600" />
                          Bubbles
                        </button>
                        <button
                          onClick={() => setQuestionChartView(group.id, 'bar')}
                          className={`px-2.5 py-1 text-xs font-medium rounded-md transition-all cursor-pointer flex items-center gap-1 ${
                            currentView === 'bar'
                              ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          <BarChart3 className="w-3.5 h-3.5" />
                          Bars
                        </button>
                        <button
                          onClick={() => setQuestionChartView(group.id, 'donut')}
                          className={`px-2.5 py-1 text-xs font-medium rounded-md transition-all cursor-pointer flex items-center gap-1 ${
                            currentView === 'donut'
                              ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          <PieChart className="w-3.5 h-3.5" />
                          Donut
                        </button>
                        <button
                          onClick={() => setQuestionChartView(group.id, 'radar')}
                          className={`px-2.5 py-1 text-xs font-medium rounded-md transition-all cursor-pointer flex items-center gap-1 ${
                            currentView === 'radar'
                              ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          <Compass className="w-3.5 h-3.5 text-purple-600" />
                          Radar
                        </button>
                        <button
                          onClick={() => setQuestionChartView(group.id, 'table')}
                          className={`px-2.5 py-1 text-xs font-medium rounded-md transition-all cursor-pointer flex items-center gap-1 ${
                            currentView === 'table'
                              ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          <Table className="w-3.5 h-3.5" />
                          Table
                        </button>
                      </div>
                    )}

                    {/* Edit Merge Configuration */}
                    <button
                      type="button"
                      onClick={() => {
                        setMergeModalInitialFieldId(group.sourceFieldIds[0] || null);
                        setShowMergeModal(true);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 transition-all cursor-pointer"
                    >
                      <Merge className="w-3 h-3 text-indigo-600" />
                      <span>Edit Merge</span>
                    </button>
                  </div>
                </div>

                {/* Group Chart Body */}
                {isGroupHidden ? (
                  <div className="mt-4 p-4 bg-slate-50 rounded-xl border border-dashed border-slate-200 text-xs text-slate-500">
                    Chart for this combined field is hidden.
                  </div>
                ) : combinedData.chartData.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-400">
                    No answers recorded across the merged fields in the selected range.
                  </div>
                ) : (
                  <div className="mt-4">
                    {currentView === 'bubbles' && <BubbleChart data={combinedData.chartData} />}
                    {currentView === 'donut' && <DonutChart data={combinedData.chartData} />}
                    {currentView === 'radar' && <RadarChart data={combinedData.chartData} />}
                    {currentView === 'table' && (
                      <div className="overflow-x-auto pt-2">
                        <table className="w-full text-xs text-left">
                          <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-100">
                            <tr>
                              <th className="py-2.5 px-3">Option / Choice (Combined)</th>
                              <th className="py-2.5 px-3 text-right">Responses</th>
                              <th className="py-2.5 px-3 text-right">Percentage</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {combinedData.chartData.map((row) => (
                              <tr key={row.label} className="hover:bg-slate-50/50">
                                <td className="py-2.5 px-3 font-medium text-slate-800">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span>{row.label}</span>
                                    {row.isMerged && (
                                      <span className="px-1.5 py-0.2 bg-purple-100 text-purple-800 text-[10px] rounded font-semibold">
                                        Merged ({row.mergedSources?.length || 0} options)
                                      </span>
                                    )}
                                  </div>
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono text-slate-600">
                                  {row.count}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono font-medium text-slate-900">
                                  {row.percentage}%
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                    {currentView !== 'bubbles' && currentView !== 'donut' && currentView !== 'radar' && currentView !== 'table' && (
                      <BarChart data={combinedData.chartData} horizontal={combinedData.chartData.length > 5} />
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {(() => {
            const hiddenByMergeFieldIds = new Set<string>();
            mergedFieldGroups.forEach((g) => {
              if (g.hideSourceFields) {
                g.sourceFieldIds.forEach((id) => hiddenByMergeFieldIds.add(id));
              }
            });

            return form.fields.map((field, qIndex) => {
              // If field is hidden because it was merged into a combined single field
              if (hiddenByMergeFieldIds.has(field.id)) {
                const parentGroup = mergedFieldGroups.find((g) => g.sourceFieldIds.includes(field.id));
                return (
                  <div
                    key={field.id}
                    className="bg-slate-50/80 rounded-2xl border border-dashed border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
                        <Merge className="w-3.5 h-3.5" />
                      </div>
                      <div>
                        <span className="font-semibold text-slate-800 block">
                          Question {qIndex + 1}: {field.label}
                        </span>
                        <span className="text-[11px] text-slate-500">
                          This field's data is merged into <strong>"{parentGroup?.title || 'Merged Field'}"</strong> above instead of displaying as a separate chart.
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setMergeModalInitialFieldId(field.id);
                        setShowMergeModal(true);
                      }}
                      className="text-xs text-indigo-600 hover:text-indigo-800 font-semibold underline cursor-pointer self-start sm:self-auto"
                    >
                      Configure Field Merge
                    </button>
                  </div>
                );
              }
            const isFilterField = field.id === perspectiveField?.id;
            const isQuestionHidden = hideAllCharts || !!hiddenQuestionIds[field.id];

            // Extract answers for this field
            const rawAnswers = filteredResponses.map((r) => r.answers[field.id]);
            const validAnswers = rawAnswers.filter(
              (a) => a !== undefined && a !== null && a !== '' && (!Array.isArray(a) || a.length > 0)
            );
            const answerCount = validAnswers.length;

            const defaultView: ChartViewType = field.type === 'bubble-select' ? 'bubbles' : 'bar';
            const currentView = chartPreferences[field.id] || defaultView;

            return (
              <div
                key={field.id}
                className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden p-6 transition-all hover:border-slate-300"
              >
                {/* Question Header */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-100">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-slate-500 mb-1 flex-wrap">
                      <span className="font-semibold text-indigo-600">Question {qIndex + 1}</span>
                      <span aria-hidden="true">·</span>
                      <span className="capitalize">{field.type.replace('-', ' ')}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {answerCount} of {totalFilteredCount}{' '}
                        {selectedPerspectiveValue ? `matching "${selectedPerspectiveValue}"` : 'answered'}
                      </span>

                      {isFilterField && selectedPerspectiveValue && (
                        <span className="px-2 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-700 text-[11px] font-semibold">
                          Perspective: {selectedPerspectiveValue}
                        </span>
                      )}

                      {field.trackDuplicates && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-900 text-[11px] font-semibold">
                          <Repeat className="w-3 h-3 text-amber-600" />
                          Duplicate Tracker Active
                        </span>
                      )}
                    </div>
                    <h3 className="text-base font-semibold text-slate-900">{field.label}</h3>
                    {field.helpText && <p className="text-xs text-slate-500 mt-0.5">{field.helpText}</p>}
                  </div>

                  <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
                    {/* View switcher for Choice questions (Bubbles, Bars, Donut, Radar, Gauge, Funnel, Table) */}
                    {!isQuestionHidden && (field.type === 'single-choice' || field.type === 'multi-choice' || field.type === 'bubble-select') && (
                      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg flex-wrap">
                        <button
                          onClick={() => setQuestionChartView(field.id, 'bubbles')}
                          className={`px-2.5 py-1 text-xs font-medium rounded-md transition-all cursor-pointer flex items-center gap-1 ${
                            currentView === 'bubbles'
                              ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                          title="Bubble Cluster Visualization"
                        >
                          <Layers className="w-3.5 h-3.5 text-indigo-600" />
                          Bubbles
                        </button>
                        <button
                          onClick={() => setQuestionChartView(field.id, 'bar')}
                          className={`px-2.5 py-1 text-xs font-medium rounded-md transition-all cursor-pointer flex items-center gap-1 ${
                            currentView === 'bar'
                              ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                          title="Distribution Bars"
                        >
                          <BarChart3 className="w-3.5 h-3.5" />
                          Bars
                        </button>
                        <button
                          onClick={() => setQuestionChartView(field.id, 'donut')}
                          className={`px-2.5 py-1 text-xs font-medium rounded-md transition-all cursor-pointer flex items-center gap-1 ${
                            currentView === 'donut'
                              ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                          title="Proportional Donut Breakdown"
                        >
                          <PieChart className="w-3.5 h-3.5" />
                          Donut
                        </button>
                        <button
                          onClick={() => setQuestionChartView(field.id, 'radar')}
                          className={`px-2.5 py-1 text-xs font-medium rounded-md transition-all cursor-pointer flex items-center gap-1 ${
                            currentView === 'radar'
                              ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                          title="Multi-dimensional Radar / Spider Web"
                        >
                          <Compass className="w-3.5 h-3.5 text-purple-600" />
                          Radar
                        </button>
                        <button
                          onClick={() => setQuestionChartView(field.id, 'gauge')}
                          className={`px-2.5 py-1 text-xs font-medium rounded-md transition-all cursor-pointer flex items-center gap-1 ${
                            currentView === 'gauge'
                              ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                          title="Speedometer Consensus Dial Gauge"
                        >
                          <Gauge className="w-3.5 h-3.5 text-emerald-600" />
                          Gauge
                        </button>
                        <button
                          onClick={() => setQuestionChartView(field.id, 'funnel')}
                          className={`px-2.5 py-1 text-xs font-medium rounded-md transition-all cursor-pointer flex items-center gap-1 ${
                            currentView === 'funnel'
                              ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                          title="Stage-based Conversion Pipeline Funnel"
                        >
                          <Filter className="w-3.5 h-3.5 text-amber-600" />
                          Funnel
                        </button>
                        <button
                          onClick={() => setQuestionChartView(field.id, 'table')}
                          className={`px-2.5 py-1 text-xs font-medium rounded-md transition-all cursor-pointer flex items-center gap-1 ${
                            currentView === 'table'
                              ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                          title="Tabular Raw Counts & Percentages"
                        >
                          <Table className="w-3.5 h-3.5" />
                          Table
                        </button>
                      </div>
                    )}

                    {/* Quick Merge Action for this Question (Visual Charts Only) */}
                    <button
                      type="button"
                      onClick={() => {
                        setMergeModalInitialFieldId(field.id);
                        setShowMergeModal(true);
                      }}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                        fieldOptionMerges.some((r) => r.fieldId === field.id)
                          ? 'bg-purple-50 hover:bg-purple-100 text-purple-800 border border-purple-200 font-semibold shadow-2xs'
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                      }`}
                      title="Merge options or combine this question with another field (Visual Charts Only)"
                    >
                      <Merge className="w-3 h-3 text-purple-600" />
                      <span>
                        {fieldOptionMerges.some((r) => r.fieldId === field.id)
                          ? `Merged (${fieldOptionMerges.filter((r) => r.fieldId === field.id).length})`
                          : 'Merge'}
                      </span>
                    </button>

                    {/* Per-Question Hide/Show Chart Button (Password Protected) */}
                    <button
                      type="button"
                      onClick={() => {
                        requestVisibilityChange(() => {
                          if (hideAllCharts) {
                            setHideAllCharts(false);
                            const newHidden: Record<string, boolean> = {};
                            form.fields.forEach((f) => {
                              if (f.id !== field.id) newHidden[f.id] = true;
                            });
                            setHiddenQuestionIds(newHidden);
                            persistHiddenState(newHidden, false);
                          } else {
                            toggleHideQuestion(field.id);
                          }
                        });
                      }}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                        isQuestionHidden
                          ? 'bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 font-semibold'
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                      }`}
                      title={isQuestionHidden ? 'Show chart for this question (Password Protected)' : 'Hide chart for this question (Password Protected)'}
                    >
                      <Lock className="w-3 h-3 text-slate-400" />
                      {isQuestionHidden ? (
                        <>
                          <Eye className="w-3.5 h-3.5 text-amber-700" />
                          <span>Show Chart</span>
                        </>
                      ) : (
                        <>
                          <EyeOff className="w-3.5 h-3.5 text-slate-400" />
                          <span>Hide</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Question Visualization Body or Compact Hidden State */}
                {isQuestionHidden ? (
                  <div className="mt-4 p-4 bg-slate-50/90 rounded-xl border border-dashed border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-400 shrink-0 shadow-2xs">
                        <EyeOff className="w-4 h-4" />
                      </div>
                      <div>
                        <span className="font-semibold text-slate-900 block text-xs">
                          {getQuestionQuickSummary(field, validAnswers)}
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {answerCount} of {totalFilteredCount} answered ({totalFilteredCount > 0 ? Math.round((answerCount / totalFilteredCount) * 100) : 0}%) · Visual chart hidden
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        requestVisibilityChange(() => {
                          if (hideAllCharts) {
                            setHideAllCharts(false);
                            const newHidden: Record<string, boolean> = {};
                            form.fields.forEach((f) => {
                              if (f.id !== field.id) newHidden[f.id] = true;
                            });
                            setHiddenQuestionIds(newHidden);
                          } else {
                            toggleHideQuestion(field.id);
                          }
                        });
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-300 text-slate-700 border border-slate-200 rounded-lg text-xs font-semibold shadow-2xs transition-colors cursor-pointer self-start sm:self-auto"
                      title="Show chart for this question (Password Protected)"
                    >
                      <Lock className="w-3 h-3 text-slate-400" />
                      <Eye className="w-3.5 h-3.5 text-indigo-600" />
                      <span>Show Chart</span>
                    </button>
                  </div>
                ) : (
                  <div className="mt-4">
                    {answerCount === 0 ? (
                      <div className="py-8 text-center text-xs text-slate-400">
                        No answers recorded in the selected range.
                      </div>
                    ) : field.trackDuplicates ? (
                      /* Duplicate Check & Count Tracker */
                      <DuplicateTracker field={field} responses={filteredResponses} />
                    ) : (
                      <>
                      {/* 1. Rating Question */}
                      {field.type === 'rating' && (
                        <RatingBreakdown
                          ratings={validAnswers.map(Number).filter((n) => !isNaN(n))}
                          maxRating={field.max || 5}
                        />
                      )}

                      {/* 2. Single Choice, Multi Choice, & Bubble Select */}
                      {(field.type === 'single-choice' || field.type === 'multi-choice' || field.type === 'bubble-select') && (() => {
                        const { chartData } = getAggregatedChartData(
                          field,
                          filteredResponses,
                          fieldOptionMerges
                        );

                        if (currentView === 'bubbles') {
                          return <BubbleChart data={chartData} />;
                        }

                        if (currentView === 'donut') {
                          return <DonutChart data={chartData} />;
                        }

                        if (currentView === 'radar') {
                          return <RadarChart data={chartData} />;
                        }

                        if (currentView === 'gauge') {
                          return <GaugeChart data={chartData} title={field.label} />;
                        }

                        if (currentView === 'funnel') {
                          return <FunnelChart data={chartData} />;
                        }

                        if (currentView === 'table') {
                          return (
                            <div className="overflow-x-auto pt-2">
                              <table className="w-full text-xs text-left">
                                <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-100">
                                  <tr>
                                    <th className="py-2.5 px-3">Option / Choice</th>
                                    <th className="py-2.5 px-3 text-right">Responses</th>
                                    <th className="py-2.5 px-3 text-right">Percentage</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                  {chartData.map((row) => (
                                    <tr key={row.label} className="hover:bg-slate-50/50">
                                      <td className="py-2.5 px-3 font-medium text-slate-800">
                                        <div className="flex items-center gap-1.5 flex-wrap">
                                          <span>{row.label}</span>
                                          {row.isMerged && (
                                            <span className="px-1.5 py-0.2 bg-purple-100 text-purple-800 text-[10px] rounded font-semibold">
                                              Merged ({row.mergedSources?.length || 0} options)
                                            </span>
                                          )}
                                        </div>
                                      </td>
                                      <td className="py-2.5 px-3 text-right font-mono text-slate-600">
                                        {row.count}
                                      </td>
                                      <td className="py-2.5 px-3 text-right font-mono font-medium text-slate-900">
                                        {row.percentage}%
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          );
                        }

                        // Default: Horizontal bar for multi-choice or many options; vertical for single-choice with <= 5 options
                        const isHorizontal = field.type === 'multi-choice' || chartData.length > 5;
                        return <BarChart data={chartData} horizontal={isHorizontal} />;
                      })()}

                      {/* 3. Number Question */}
                      {field.type === 'number' && (
                        <NumberStats
                          numbers={validAnswers.map(Number).filter((n) => !isNaN(n))}
                          unit={field.unit}
                        />
                      )}

                      {/* 4. Date Question */}
                      {field.type === 'date' && (
                        <TimelineChart dates={validAnswers.map(String)} />
                      )}

                      {/* 5. Text / Textarea Question */}
                      {(field.type === 'text' || field.type === 'textarea') && (
                        <WordFrequency texts={validAnswers.map(String)} />
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          );
        });
      })()}
        </div>
      ))}

      {/* Merge Data Fields Modal (Visual Charts Only) */}
      {showMergeModal && (
        <MergeDataFieldsModal
          form={form}
          responses={responses}
          initialFieldId={mergeModalInitialFieldId}
          onClose={() => {
            setShowMergeModal(false);
            setMergeModalInitialFieldId(null);
          }}
          onUpdateMerges={handleUpdateMerges}
        />
      )}

      {/* Password Prompt Modal for Visibility Changes */}
      <PasswordPromptModal
        isOpen={showVisibilityLockModal}
        title="Password Required to Change Chart Visibility"
        description="Hiding or unhiding visual charts is locked. Enter password (Peppy) to proceed."
        actionButtonLabel="Unlock & Change"
        onConfirm={() => {
          if (pendingVisibilityAction) {
            pendingVisibilityAction();
            setPendingVisibilityAction(null);
          }
        }}
        onClose={() => {
          setShowVisibilityLockModal(false);
          setPendingVisibilityAction(null);
        }}
      />
    </div>
  );
};
