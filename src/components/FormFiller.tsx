import React, { useState } from 'react';
import { FormDefinition, FormResponse } from '../types';
import {
  Star,
  CheckCircle2,
  Send,
  RotateCcw,
  BarChart3,
  Check,
  Repeat,
  FileSpreadsheet,
  Sparkles,
  MessageSquare,
  UserCheck,
  Copy,
  Plus,
  Minus,
} from 'lucide-react';
import { getThemeGradient } from '../utils/themeGradients';
import { soundEffects } from '../utils/soundEffects';

interface FormFillerProps {
  form: FormDefinition;
  onSubmitResponse: (response: FormResponse) => void;
  onDuplicateResponse?: (
    sourceResponse: FormResponse,
    count: number,
    options?: {
      answersOverride?: Record<string, any>;
      submittedAtOverride?: string;
      triggerChatAlerts?: boolean;
    }
  ) => Promise<void> | void;
  onViewCharts: () => void;
  existingResponses?: FormResponse[];
}

const RATING_LABELS: Record<number, string> = {
  1: 'Poor',
  2: 'Fair',
  3: 'Good',
  4: 'Very Good',
  5: 'Excellent',
};

export const FormFiller: React.FC<FormFillerProps> = ({
  form,
  onSubmitResponse,
  onDuplicateResponse,
  onViewCharts,
  existingResponses = [],
}) => {
  const [answers, setAnswers] = useState<Record<string, any>>({});
  const [hoveredStars, setHoveredStars] = useState<Record<string, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const [lastSubmittedResponse, setLastSubmittedResponse] = useState<FormResponse | null>(null);
  const [quickDupCountInput, setQuickDupCountInput] = useState<string>('1');
  const [duplicatedSoFar, setDuplicatedSoFar] = useState<number>(0);
  const [isDuplicating, setIsDuplicating] = useState<boolean>(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [activeFocusedField, setActiveFocusedField] = useState<string | null>(null);

  const theme = getThemeGradient(form.themeGradient);

  // Calculate completion percentage
  const totalFields = form.fields.length;
  const answeredFieldsCount = form.fields.filter((field) => {
    const val = answers[field.id];
    if (val === undefined || val === null || val === '') return false;
    if (Array.isArray(val) && val.length === 0) return false;
    return true;
  }).length;
  const completionPercent = totalFields > 0 ? Math.round((answeredFieldsCount / totalFields) * 100) : 0;

  // Helper to check and count previous entries for fields with duplicate tracking enabled
  const getDuplicateOccurrences = (fieldId: string, currentVal: any): number => {
    if (currentVal === undefined || currentVal === null || String(currentVal).trim() === '') return 0;
    const norm = String(currentVal).trim().toLowerCase().replace(/\/+$/, '');
    let count = 0;
    existingResponses.forEach((r) => {
      const prev = r.answers[fieldId];
      if (prev !== undefined && prev !== null && String(prev).trim() !== '') {
        if (Array.isArray(prev)) {
          if (prev.some((item) => String(item).trim().toLowerCase().replace(/\/+$/, '') === norm)) {
            count += 1;
          }
        } else if (String(prev).trim().toLowerCase().replace(/\/+$/, '') === norm) {
          count += 1;
        }
      }
    });
    return count;
  };

  const handleValueChange = (fieldId: string, value: any) => {
    setAnswers((prev) => ({ ...prev, [fieldId]: value }));
    if (errors[fieldId]) {
      setErrors((prev) => {
        const copy = { ...prev };
        delete copy[fieldId];
        return copy;
      });
    }
  };

  const handleCheckboxToggle = (fieldId: string, option: string) => {
    const current: string[] = answers[fieldId] || [];
    const updated = current.includes(option)
      ? current.filter((item) => item !== option)
      : [...current, option];
    handleValueChange(fieldId, updated);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    // Validate required fields
    const newErrors: Record<string, string> = {};
    form.fields.forEach((field) => {
      if (field.required) {
        const val = answers[field.id];
        if (
          val === undefined ||
          val === null ||
          val === '' ||
          (Array.isArray(val) && val.length === 0)
        ) {
          newErrors[field.id] = 'This question requires an answer';
        }
      }
    });

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      const firstErrorField = form.fields.find((f) => newErrors[f.id]);
      if (firstErrorField) {
        const el = document.getElementById(`field-container-${firstErrorField.id}`);
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      return;
    }

    const newResponse: FormResponse = {
      id: `resp-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      formId: form.id,
      submittedAt: new Date().toISOString(),
      answers,
    };

    soundEffects.playDuckSound();
    onSubmitResponse(newResponse);
    setLastSubmittedResponse(newResponse);
    setQuickDupCountInput('1');
    setDuplicatedSoFar(0);
    setSubmitted(true);
  };

  const handleResetAndSubmitAnother = () => {
    setAnswers({});
    setErrors({});
    setLastSubmittedResponse(null);
    setDuplicatedSoFar(0);
    setSubmitted(false);
  };

  const handleCloneAndEditAgain = () => {
    setErrors({});
    setDuplicatedSoFar(0);
    setSubmitted(false);
  };

  const parsedQuickDupCount = Math.max(
    1,
    Math.min(500, parseInt(quickDupCountInput, 10) || 1)
  );

  const handleQuickDuplicateNow = async () => {
    if (!lastSubmittedResponse || !onDuplicateResponse || isDuplicating) return;
    setIsDuplicating(true);
    try {
      await onDuplicateResponse(lastSubmittedResponse, parsedQuickDupCount);
      setDuplicatedSoFar((prev) => prev + parsedQuickDupCount);
    } finally {
      setIsDuplicating(false);
    }
  };

  if (submitted) {
    return (
      <div className="max-w-md mx-auto py-16 px-4 text-center animate-in fade-in zoom-in-95 duration-200">
        <div className="relative inline-block mb-4">
          <div className="w-16 h-16 bg-gradient-to-br from-emerald-50 to-teal-50 text-emerald-600 rounded-2xl flex items-center justify-center mx-auto border border-emerald-200/80 shadow-xs">
            <CheckCircle2 className="w-8 h-8 text-emerald-600" />
          </div>
          <button
            onClick={() => soundEffects.playDuckSound()}
            title="Play Duck Quack!"
            className="absolute -bottom-2 -right-2 p-1.5 bg-white hover:bg-amber-50 rounded-full border border-slate-200 shadow-sm transition-transform active:scale-90 cursor-pointer"
          >
            <span className="text-base leading-none">🦆</span>
          </button>
        </div>
        <h2 className="text-2xl font-bold text-slate-900 mb-2">Response Submitted!</h2>
        <p className="text-sm text-slate-600 mb-5 leading-relaxed">
          Thank you! Your entry has been recorded and immediately reflected in the live visual charts.
        </p>

        <div className="flex items-center justify-center gap-2 mb-6">
          <button
            type="button"
            onClick={() => soundEffects.playDuckSound()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200/80 rounded-full text-xs font-semibold transition-colors cursor-pointer"
          >
            <span>🦆</span>
            <span>Replay Quack</span>
          </button>
        </div>

        <div className="inline-flex flex-col sm:flex-row items-center justify-center gap-2 mb-8">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-medium">
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>Permanently synced to linked Google Sheet</span>
          </div>
          {form.chatNotificationRules &&
            form.chatNotificationRules.filter((r) => r.enabled).length > 0 && (
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 text-indigo-800 border border-indigo-200 rounded-xl text-xs font-medium">
                <MessageSquare className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                <span>Google Chat alert rules active</span>
              </div>
            )}
        </div>

        {/* Duplicate Record Section (Create as many identical copies or clone & edit) */}
        {onDuplicateResponse && lastSubmittedResponse && (
          <div className="mb-5 p-4 bg-emerald-50/70 border border-emerald-200/90 rounded-2xl text-left space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  <Copy className="w-3.5 h-3.5" />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-slate-900">
                    Duplicate This Record
                  </h3>
                  <p className="text-[11px] text-slate-600">
                    Add as many identical copies as you need right now
                  </p>
                </div>
              </div>
              {duplicatedSoFar > 0 && (
                <span className="text-[11px] font-bold text-emerald-800 bg-emerald-100 border border-emerald-300 px-2 py-0.5 rounded-lg">
                  +{duplicatedSoFar} added
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    setQuickDupCountInput(String(Math.max(1, parsedQuickDupCount - 1)))
                  }
                  className="w-7 h-8 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 flex items-center justify-center text-slate-700 cursor-pointer"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={quickDupCountInput}
                  onChange={(e) => setQuickDupCountInput(e.target.value)}
                  onBlur={() => setQuickDupCountInput(String(parsedQuickDupCount))}
                  className="w-16 h-8 text-center font-mono font-bold text-xs bg-white border border-emerald-400 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
                <button
                  type="button"
                  onClick={() =>
                    setQuickDupCountInput(String(Math.min(500, parsedQuickDupCount + 1)))
                  }
                  className="w-7 h-8 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 flex items-center justify-center text-slate-700 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>

              <div className="flex items-center gap-1">
                {[1, 2, 5, 10].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setQuickDupCountInput(String(preset))}
                    className={`px-2 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                      parsedQuickDupCount === preset
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-400'
                    }`}
                  >
                    {preset}×
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={isDuplicating}
                onClick={handleQuickDuplicateNow}
                className="flex-1 min-w-[140px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 h-8 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer shadow-2xs"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>
                  {isDuplicating
                    ? 'Duplicating...'
                    : `Duplicate ${parsedQuickDupCount}×`}
                </span>
              </button>
            </div>
          </div>
        )}

        <div className="space-y-2.5">
          <button
            onClick={onViewCharts}
            className={`w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 ${theme.buttonGradient} rounded-xl text-sm font-semibold transition-all cursor-pointer`}
          >
            <BarChart3 className="w-4 h-4" />
            See Updated Visual Charts
          </button>

          <button
            type="button"
            onClick={handleCloneAndEditAgain}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            Fill Again with Same Answers (Clone &amp; Edit)
          </button>

          <button
            onClick={handleResetAndSubmitAnother}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-medium transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Submit Another Response (Blank)
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6 pb-20">
      {/* Improvised Form Header Card with Minimalist Gradient Accent */}
      <div className={`relative overflow-hidden rounded-2xl border border-slate-200/90 ${theme.headerCardBg} shadow-xs transition-all`}>
        {/* Subtle Minimal Gradient Accent Top Hairline */}
        <div className={`h-1.5 w-full bg-gradient-to-r ${theme.headerBar}`} />

        {/* Ambient Subtle Corner Glow */}
        <div
          className="absolute -top-16 -right-16 w-44 h-44 bg-gradient-to-br from-indigo-500/10 via-purple-500/5 to-transparent rounded-full blur-2xl pointer-events-none"
          aria-hidden="true"
        />

        <div className="p-6 sm:p-7 relative z-10">
          <div className="flex items-center justify-between gap-3 mb-3 flex-wrap text-xs text-slate-500">
            <div className="flex items-center gap-2">
              <span className="font-semibold uppercase tracking-wider text-[11px] text-slate-600">
                Form Entry
              </span>
              <span aria-hidden="true">·</span>
              <span>{totalFields} {totalFields === 1 ? 'question' : 'questions'}</span>
            </div>

            {/* Live Completion Badge */}
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600">
              <span>{answeredFieldsCount} of {totalFields} answered</span>
              <span className="font-semibold text-slate-900 font-mono">({completionPercent}%)</span>
            </div>
          </div>

          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            {form.title}
          </h1>

          {form.description && (
            <p className="text-xs sm:text-sm text-slate-600 mt-2 leading-relaxed max-w-xl">
              {form.description}
            </p>
          )}

          {/* Minimalist Progress Bar */}
          <div className="mt-5 pt-4 border-t border-slate-200/60">
            <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
              <div
                className={`h-full ${theme.progressBar} transition-all duration-300 rounded-full`}
                style={{ width: `${completionPercent}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Form Questions */}
      <form onSubmit={handleSubmit} className="space-y-4">
        {form.fields.map((field, idx) => {
          const error = errors[field.id];
          const val = answers[field.id];
          const isFocused = activeFocusedField === field.id;

          return (
            <div
              key={field.id}
              id={`field-container-${field.id}`}
              onFocus={() => setActiveFocusedField(field.id)}
              onBlur={() => setActiveFocusedField(null)}
              className={`group bg-white rounded-2xl border transition-all duration-200 p-5 sm:p-6 shadow-2xs relative ${
                error
                  ? 'border-rose-400 bg-rose-50/20 ring-2 ring-rose-100'
                  : isFocused
                  ? 'border-slate-400/90 shadow-xs ring-2 ring-slate-100'
                  : 'border-slate-200/80 hover:border-slate-300'
              }`}
            >
              {/* Question Header */}
              <div className="mb-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <span className="w-6 h-6 rounded-lg bg-slate-100 text-slate-700 text-xs font-mono font-semibold flex items-center justify-center shrink-0 mt-0.5">
                      {idx + 1}
                    </span>
                    <div>
                      <label className="block text-sm font-semibold text-slate-900 leading-snug">
                        {field.label}
                        {field.required && (
                          <span className="text-rose-500 ml-1 text-sm font-bold" title="Required">*</span>
                        )}
                      </label>
                      {field.helpText && (
                        <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                          {field.helpText}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {field.id === form.dailyReportPersonFieldId && (
                      <span
                        className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-800 bg-emerald-50 border border-emerald-200/80 px-2 py-0.5 rounded-full"
                        title="Responses to this question are mapped to Staff Daily Reports"
                      >
                        <UserCheck className="w-2.5 h-2.5 text-emerald-600" />
                        Staff Member
                      </span>
                    )}

                    {field.trackDuplicates && (
                      <span
                        className="inline-flex items-center gap-1 text-[10px] font-medium text-amber-800 bg-amber-50 border border-amber-200/80 px-2 py-0.5 rounded-full"
                        title="Duplicate checking is active for this field"
                      >
                        <Repeat className="w-2.5 h-2.5 text-amber-600" />
                        Duplicate Check
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Input according to field type */}
              <div>
                {/* 1. Rating (1-5 stars with minimal hover glow & label) */}
                {field.type === 'rating' && (
                  <div className="pt-1 space-y-2">
                    <div className="flex items-center gap-2">
                      {[1, 2, 3, 4, 5].map((star) => {
                        const activeScore = hoveredStars[field.id] || val || 0;
                        const isFilled = star <= activeScore;

                        return (
                          <button
                            key={star}
                            type="button"
                            onClick={() => handleValueChange(field.id, star)}
                            onMouseEnter={() =>
                              setHoveredStars((prev) => ({ ...prev, [field.id]: star }))
                            }
                            onMouseLeave={() =>
                              setHoveredStars((prev) => ({ ...prev, [field.id]: 0 }))
                            }
                            className="p-1 rounded-xl transition-all duration-150 hover:scale-115 active:scale-95 focus:outline-none cursor-pointer"
                          >
                            <Star
                              className={`w-7 h-7 sm:w-8 sm:h-8 transition-colors ${
                                isFilled
                                  ? 'fill-amber-400 text-amber-400 drop-shadow-xs'
                                  : 'text-slate-200 fill-slate-50 hover:text-amber-300'
                              }`}
                            />
                          </button>
                        );
                      })}
                    </div>

                    {/* Dynamic Rating Label */}
                    <div className="text-xs font-medium text-slate-600 flex items-center gap-2 pt-0.5">
                      {val > 0 ? (
                        <>
                          <span className="font-semibold text-slate-900 font-mono">{val} of 5</span>
                          <span className="text-slate-300">·</span>
                          <span className="text-indigo-600 font-medium">
                            {RATING_LABELS[val] || ''}
                          </span>
                        </>
                      ) : (
                        <span className="text-slate-400 text-[11px]">Click a star to rate</span>
                      )}
                    </div>
                  </div>
                )}

                {/* 2. Single Choice (Radio) */}
                {field.type === 'single-choice' && (
                  <div className="space-y-2 pt-1">
                    {field.options?.map((opt) => {
                      const isChecked = val === opt;
                      return (
                        <label
                          key={opt}
                          className={`flex items-center gap-3 px-4 py-3 rounded-xl border text-xs font-medium cursor-pointer transition-all ${
                            isChecked
                              ? `${theme.radioChecked}`
                              : 'border-slate-200/90 hover:border-slate-300 bg-white hover:bg-slate-50/70 text-slate-700'
                          }`}
                        >
                          <div
                            className={`w-4 h-4 rounded-full border flex items-center justify-center transition-colors ${
                              isChecked
                                ? 'border-indigo-600 bg-indigo-600 text-white'
                                : 'border-slate-300 bg-white'
                            }`}
                          >
                            {isChecked && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                          </div>
                          <input
                            type="radio"
                            name={`radio-${field.id}`}
                            value={opt}
                            checked={isChecked}
                            onChange={() => handleValueChange(field.id, opt)}
                            className="sr-only"
                          />
                          <span className="flex-1 text-slate-800">{opt}</span>
                        </label>
                      );
                    })}
                  </div>
                )}

                {/* 2.5 Bubble Select (Selectable Bubbles with Minimalist Gradients) */}
                {field.type === 'bubble-select' && (
                  <div className="space-y-2 pt-1">
                    <div className="flex flex-wrap gap-2">
                      {field.options?.map((opt) => {
                        const isMultiple = field.bubbleMultiple !== false;
                        const isSelected = isMultiple
                          ? Array.isArray(val) && val.includes(opt)
                          : val === opt;

                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => {
                              if (isMultiple) {
                                handleCheckboxToggle(field.id, opt);
                              } else {
                                handleValueChange(field.id, isSelected ? '' : opt);
                              }
                            }}
                            className={`group relative inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium transition-all duration-150 cursor-pointer select-none active:scale-95 border ${
                              isSelected
                                ? `${theme.bubbleSelected}`
                                : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200/90 hover:border-slate-300'
                            }`}
                          >
                            <span
                              className={`w-3.5 h-3.5 rounded-md flex items-center justify-center transition-all ${
                                isSelected
                                  ? 'bg-white/20 text-white'
                                  : 'bg-white border border-slate-300 text-transparent group-hover:border-slate-400'
                              }`}
                            >
                              <Check className="w-2.5 h-2.5 stroke-[3]" />
                            </span>
                            <span>{opt}</span>
                          </button>
                        );
                      })}
                    </div>
                    <p className="text-[11px] text-slate-400">
                      {field.bubbleMultiple !== false
                        ? 'Tap bubbles to toggle (multi-select supported)'
                        : 'Tap a bubble to select your choice'}
                    </p>
                  </div>
                )}

                {/* 3. Multi Choice (Checkboxes) */}
                {field.type === 'multi-choice' && (
                  <div className="space-y-2 pt-1">
                    {field.options?.map((opt) => {
                      const isChecked = Array.isArray(val) && val.includes(opt);
                      return (
                        <label
                          key={opt}
                          className={`flex items-center gap-3 px-4 py-3 rounded-xl border text-xs font-medium cursor-pointer transition-all ${
                            isChecked
                              ? `${theme.radioChecked}`
                              : 'border-slate-200/90 hover:border-slate-300 bg-white hover:bg-slate-50/70 text-slate-700'
                          }`}
                        >
                          <div
                            className={`w-4 h-4 rounded-md border flex items-center justify-center transition-colors ${
                              isChecked
                                ? 'border-indigo-600 bg-indigo-600 text-white'
                                : 'border-slate-300 bg-white'
                            }`}
                          >
                            {isChecked && <Check className="w-3 h-3 text-white stroke-[3]" />}
                          </div>
                          <input
                            type="checkbox"
                            value={opt}
                            checked={isChecked}
                            onChange={() => handleCheckboxToggle(field.id, opt)}
                            className="sr-only"
                          />
                          <span className="flex-1 text-slate-800">{opt}</span>
                        </label>
                      );
                    })}
                  </div>
                )}

                {/* 4. Number Input */}
                {field.type === 'number' && (
                  <div className="flex items-center gap-2 pt-1 max-w-xs">
                    <input
                      type="number"
                      value={val !== undefined ? val : ''}
                      onChange={(e) =>
                        handleValueChange(
                          field.id,
                          e.target.value === '' ? '' : Number(e.target.value)
                        )
                      }
                      placeholder={field.placeholder || '0'}
                      min={field.min}
                      max={field.max}
                      className="w-full px-3.5 py-2.5 text-xs bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 font-mono transition-all"
                    />
                    {field.unit && (
                      <span className="text-xs text-slate-500 font-medium shrink-0 px-2.5 py-1.5 bg-slate-100 rounded-lg">
                        {field.unit}
                      </span>
                    )}
                  </div>
                )}

                {/* 5. Short Text Input */}
                {field.type === 'text' && (
                  <input
                    type="text"
                    value={val || ''}
                    onChange={(e) => handleValueChange(field.id, e.target.value)}
                    placeholder={field.placeholder || 'Type here...'}
                    className="w-full px-3.5 py-2.5 text-xs bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
                  />
                )}

                {/* 6. Long Text / Textarea */}
                {field.type === 'textarea' && (
                  <textarea
                    rows={3}
                    value={val || ''}
                    onChange={(e) => handleValueChange(field.id, e.target.value)}
                    placeholder={field.placeholder || 'Type your detailed answer here...'}
                    className="w-full px-3.5 py-2.5 text-xs bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 resize-y transition-all"
                  />
                )}

                {/* 7. Date Input */}
                {field.type === 'date' && (
                  <input
                    type="date"
                    value={val || ''}
                    onChange={(e) => handleValueChange(field.id, e.target.value)}
                    className="px-3.5 py-2.5 text-xs bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 font-mono transition-all"
                  />
                )}

                {/* Duplicate Check Real-time Feedback Banner */}
                {field.trackDuplicates && val !== undefined && val !== null && String(val).trim() !== '' && (() => {
                  const count = getDuplicateOccurrences(field.id, val);
                  if (count > 0) {
                    return (
                      <div className="mt-3 p-3 bg-gradient-to-r from-amber-50 to-orange-50/40 border border-amber-200 rounded-xl flex items-center gap-2.5 text-xs text-amber-900 shadow-2xs">
                        <Repeat className="w-4 h-4 text-amber-700 shrink-0" />
                        <span>
                          <strong>Duplicate Check:</strong> Found {count} previous matching {count === 1 ? 'submission' : 'submissions'} in the dataset.
                        </span>
                      </div>
                    );
                  }
                  return (
                    <div className="mt-3 p-2.5 bg-gradient-to-r from-emerald-50 to-teal-50/40 border border-emerald-200/80 rounded-xl flex items-center gap-2 text-xs text-emerald-800">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>Unique value: First time this entry is being recorded.</span>
                    </div>
                  );
                })()}
              </div>

              {/* Error Message */}
              {error && <p className="text-xs text-rose-500 mt-2.5 font-medium">{error}</p>}
            </div>
          );
        })}

        {/* Submit Bar with Minimalist Gradient CTA */}
        <div className="pt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <button
            type="submit"
            className={`inline-flex items-center justify-center gap-2 px-7 py-3 ${theme.buttonGradient} rounded-xl text-sm font-semibold transition-all active:scale-98 cursor-pointer`}
          >
            <Send className="w-4 h-4" />
            <span>Submit Response</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onViewCharts}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <BarChart3 className="w-3.5 h-3.5 text-slate-500" />
              <span>View Charts</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
