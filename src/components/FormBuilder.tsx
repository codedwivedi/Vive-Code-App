import React, { useState } from 'react';
import { FormDefinition, FormField, FormFieldType } from '../types';
import { THEME_GRADIENTS, getThemeGradient } from '../utils/themeGradients';
import {
  Plus,
  Trash2,
  Copy,
  ChevronUp,
  ChevronDown,
  Star,
  CheckSquare,
  CircleDot,
  Hash,
  Type,
  AlignLeft,
  Calendar,
  Sparkles,
  Eye,
  Check,
  X,
  Layers,
  Lock,
  Repeat,
  MessageSquare,
  Bell,
} from 'lucide-react';

interface FormBuilderProps {
  form: FormDefinition;
  onUpdateForm: (updated: FormDefinition) => void;
  onPreviewForm: () => void;
  onViewCharts: () => void;
  onLockPage?: () => void;
  onDeleteForm?: () => void;
  onOpenChatAlerts?: () => void;
}

const FIELD_TYPES: { type: FormFieldType; label: string; icon: React.FC<{ className?: string }>; desc: string }[] = [
  { type: 'bubble-select', label: 'Bubbles (Select)', icon: Layers, desc: 'Interactive selectable bubble chips' },
  { type: 'rating', label: 'Star Rating', icon: Star, desc: 'Score from 1 to 5 stars' },
  { type: 'single-choice', label: 'Choice (Pick One)', icon: CircleDot, desc: 'Multiple options, pick 1' },
  { type: 'multi-choice', label: 'Checkboxes', icon: CheckSquare, desc: 'Multiple options, pick many' },
  { type: 'number', label: 'Number', icon: Hash, desc: 'Hours, count, budget, age' },
  { type: 'text', label: 'Short Text', icon: Type, desc: 'Name, title, single sentence' },
  { type: 'textarea', label: 'Long Text', icon: AlignLeft, desc: 'Feedback, thoughts, notes' },
  { type: 'date', label: 'Date', icon: Calendar, desc: 'Day, deadline, schedule' },
];

const OPTION_PRESETS = [
  { label: 'Yes / No', options: ['Yes', 'No'] },
  { label: 'Interests', options: ['Design', 'Coding', 'Marketing', 'Data', 'Music', 'Fitness'] },
  { label: 'Agreement', options: ['Strongly Agree', 'Agree', 'Neutral', 'Disagree', 'Strongly Disagree'] },
  { label: 'Priority', options: ['High Priority', 'Medium Priority', 'Low Priority'] },
  { label: 'Frequency', options: ['Daily', 'Weekly', 'Monthly', 'Rarely'] },
];

export const FormBuilder: React.FC<FormBuilderProps> = ({
  form,
  onUpdateForm,
  onPreviewForm,
  onViewCharts,
  onLockPage,
  onDeleteForm,
  onOpenChatAlerts,
}) => {
  const [activeFieldId, setActiveFieldId] = useState<string | null>(form.fields[0]?.id || null);
  const [newOptionTexts, setNewOptionTexts] = useState<Record<string, string>>({});
  const [savedBadge, setSavedBadge] = useState(false);

  const notifyChange = (updated: FormDefinition) => {
    onUpdateForm({
      ...updated,
      updatedAt: new Date().toISOString(),
    });
    setSavedBadge(true);
    setTimeout(() => setSavedBadge(false), 1500);
  };

  // Form title/description
  const updateHeader = (key: 'title' | 'description', value: string) => {
    notifyChange({
      ...form,
      [key]: value,
    });
  };

  // Add Question
  const handleAddField = (type: FormFieldType) => {
    const defaultLabels: Record<FormFieldType, string> = {
      'bubble-select': 'Tap the bubbles that apply to you',
      rating: 'How would you rate this?',
      'single-choice': 'Which option best fits you?',
      'multi-choice': 'Select all that apply',
      number: 'Enter a number or amount',
      text: 'Your answer',
      textarea: 'Any additional feedback or thoughts?',
      date: 'Select a date',
    };

    const isChoiceType = type === 'single-choice' || type === 'multi-choice' || type === 'bubble-select';
    const newField: FormField = {
      id: `field_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      label: defaultLabels[type],
      type,
      required: false,
      ...(isChoiceType ? { options: ['Option 1', 'Option 2', 'Option 3'] } : {}),
      ...(type === 'bubble-select' ? { bubbleMultiple: true } : {}),
      ...(type === 'number' ? { unit: '' } : {}),
    };

    const updatedFields = [...form.fields, newField];
    notifyChange({ ...form, fields: updatedFields });
    setActiveFieldId(newField.id);
  };

  // Update Field
  const updateField = (fieldId: string, partial: Partial<FormField>) => {
    const updatedFields = form.fields.map((f) => {
      if (f.id !== fieldId) return f;
      return { ...f, ...partial };
    });
    notifyChange({ ...form, fields: updatedFields });
  };

  // Delete Field
  const deleteField = (fieldId: string) => {
    if (form.fields.length <= 1) {
      return;
    }
    const updatedFields = form.fields.filter((f) => f.id !== fieldId);
    notifyChange({ ...form, fields: updatedFields });
    if (activeFieldId === fieldId) {
      setActiveFieldId(updatedFields[0]?.id || null);
    }
  };

  // Duplicate Field
  const duplicateField = (fieldId: string) => {
    const original = form.fields.find((f) => f.id === fieldId);
    if (!original) return;

    const copy: FormField = {
      ...original,
      id: `field_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      label: `${original.label} (Copy)`,
      ...(original.options ? { options: [...original.options] } : {}),
    };

    const originalIdx = form.fields.findIndex((f) => f.id === fieldId);
    const updated = [...form.fields];
    updated.splice(originalIdx + 1, 0, copy);
    notifyChange({ ...form, fields: updated });
    setActiveFieldId(copy.id);
  };

  // Move Field Up / Down
  const moveField = (fieldId: string, direction: 'up' | 'down') => {
    const index = form.fields.findIndex((f) => f.id === fieldId);
    if (index < 0) return;
    if (direction === 'up' && index === 0) return;
    if (direction === 'down' && index === form.fields.length - 1) return;

    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    const newFields = [...form.fields];
    const [moved] = newFields.splice(index, 1);
    newFields.splice(targetIndex, 0, moved);
    notifyChange({ ...form, fields: newFields });
  };

  // Add Option to choice field
  const handleAddOption = (fieldId: string) => {
    const field = form.fields.find((f) => f.id === fieldId);
    if (!field) return;
    const text = (newOptionTexts[fieldId] || '').trim();
    if (!text) return;

    const currentOptions = field.options || [];
    if (currentOptions.includes(text)) {
      return;
    }

    updateField(fieldId, {
      options: [...currentOptions, text],
    });

    setNewOptionTexts((prev) => ({ ...prev, [fieldId]: '' }));
  };

  // Remove Option
  const handleRemoveOption = (fieldId: string, optionToRemove: string) => {
    const field = form.fields.find((f) => f.id === fieldId);
    if (!field || !field.options) return;
    if (field.options.length <= 1) {
      return;
    }
    updateField(fieldId, {
      options: field.options.filter((opt) => opt !== optionToRemove),
    });
  };

  // Apply Option Preset
  const applyPreset = (fieldId: string, options: string[]) => {
    updateField(fieldId, { options: [...options] });
  };

  const currentTheme = getThemeGradient(form.themeGradient);

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-20">
      {/* Top Header Card: Form Title & Description with Minimal Gradient Accent */}
      <div className={`rounded-2xl border border-slate-200/80 shadow-xs p-6 relative overflow-hidden ${currentTheme.headerCardBg}`}>
        {/* Subtle Minimal Gradient Accent Top Hairline */}
        <div className={`h-1.5 w-full bg-gradient-to-r ${currentTheme.headerBar} absolute top-0 left-0 right-0`} />

        <div className="flex items-center justify-between gap-4 mb-3 pt-1">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span>Form Builder</span>
            <span aria-hidden="true">·</span>
            <span>{form.fields.length} {form.fields.length === 1 ? 'Question' : 'Questions'}</span>
          </div>

          <div className="flex items-center gap-2">
            {savedBadge && (
              <span className="text-xs text-emerald-600 font-medium flex items-center gap-1 transition-opacity">
                <Check className="w-3.5 h-3.5" /> Auto-saved
              </span>
            )}
            {onLockPage && (
              <button
                type="button"
                onClick={onLockPage}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg transition-colors cursor-pointer"
                title="Lock Form Builder with password"
              >
                <Lock className="w-3.5 h-3.5 text-amber-600" />
                Lock Page
              </button>
            )}
            {onOpenChatAlerts && (
              <button
                type="button"
                onClick={onOpenChatAlerts}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200/90 rounded-lg transition-colors cursor-pointer shadow-2xs"
                title="Configure Google Chat notifications when options (e.g. Yes/No) are selected"
              >
                <MessageSquare className="w-3.5 h-3.5 text-emerald-600" />
                <span>Webhooks &amp; Alerts</span>
                {form.chatNotificationRules &&
                  form.chatNotificationRules.filter((r) => r.enabled).length > 0 && (
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  )}
              </button>
            )}
            <button
              onClick={onPreviewForm}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              Preview & Fill
            </button>
            <button
              onClick={onViewCharts}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-colors cursor-pointer"
            >
              View Charts
            </button>
            {onDeleteForm && (
              <button
                type="button"
                onClick={() => {
                  if (
                    window.confirm(
                      `Completely delete form "${form.title}"?\n\nThis will permanently delete this form, all its responses, and unlink/delete any connected Google Sheet.`
                    )
                  ) {
                    onDeleteForm();
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors cursor-pointer"
                title="Completely delete this form, responses, and linked Google Sheet"
              >
                <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                Delete Form
              </button>
            )}
          </div>
        </div>

        {/* Title Input */}
        <input
          type="text"
          value={form.title}
          onChange={(e) => updateHeader('title', e.target.value)}
          placeholder="Form Title (e.g. Event RSVP, Product Feedback)"
          className="w-full text-2xl font-bold text-slate-900 border-b border-transparent hover:border-slate-200 focus:border-indigo-500 focus:outline-none py-1 transition-colors bg-transparent"
        />

        {/* Description Input */}
        <input
          type="text"
          value={form.description}
          onChange={(e) => updateHeader('description', e.target.value)}
          placeholder="Add a simple note or instructions for people filling this out..."
          className="w-full text-xs text-slate-600 mt-2 border-b border-transparent hover:border-slate-200 focus:border-indigo-500 focus:outline-none py-1 transition-colors bg-transparent"
        />

        {/* Minimal Gradient Theme Palette Picker */}
        <div className="flex items-center gap-2 pt-4 mt-4 border-t border-slate-200/60 flex-wrap">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
            Minimal Gradient Accent:
          </span>
          <div className="flex items-center gap-1.5 flex-wrap">
            {Object.values(THEME_GRADIENTS).map((t) => {
              const isSelected = (form.themeGradient || 'indigo-slate') === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => notifyChange({ ...form, themeGradient: t.id })}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer border ${
                    isSelected
                      ? 'border-slate-900 bg-slate-900 text-white shadow-2xs font-semibold'
                      : 'border-slate-200 bg-white/80 hover:bg-white text-slate-700 hover:border-slate-300'
                  }`}
                >
                  <span className={`w-2.5 h-2.5 rounded-full bg-gradient-to-r ${t.swatch} shrink-0`} />
                  <span>{t.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Questions List */}
      <div className="space-y-4">
        {form.fields.map((field, idx) => {
          const isSelected = activeFieldId === field.id;
          const TypeIcon = FIELD_TYPES.find((t) => t.type === field.type)?.icon || Type;

          return (
            <div
              key={field.id}
              onClick={() => setActiveFieldId(field.id)}
              className={`bg-white rounded-2xl border transition-all duration-200 shadow-xs ${
                isSelected
                  ? 'border-indigo-500 ring-2 ring-indigo-500/10'
                  : 'border-slate-200/80 hover:border-slate-300'
              }`}
            >
              {/* Question Header Row */}
              <div className="p-5">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-2.5 flex-1">
                    <span className="w-6 h-6 rounded-full bg-slate-100 text-slate-700 text-xs font-bold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>

                    <input
                      type="text"
                      value={field.label}
                      onChange={(e) => updateField(field.id, { label: e.target.value })}
                      placeholder="Type your question here..."
                      className="w-full text-base font-semibold text-slate-900 focus:outline-none border-b border-transparent focus:border-indigo-400 py-0.5"
                    />

                    {field.trackDuplicates && (
                      <span
                        className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full shrink-0"
                        title="Duplicate check and count is active for this field"
                      >
                        <Repeat className="w-2.5 h-2.5 text-amber-600" />
                        <span className="hidden sm:inline">Duplicate Check</span>
                      </span>
                    )}
                  </div>

                  {/* Type Selector Dropdown */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <div className="relative">
                      <select
                        value={field.type}
                        onChange={(e) => {
                          const newType = e.target.value as FormFieldType;
                          const updates: Partial<FormField> = { type: newType };
                          if (
                            (newType === 'single-choice' || newType === 'multi-choice' || newType === 'bubble-select') &&
                            (!field.options || field.options.length === 0)
                          ) {
                            updates.options = ['Option 1', 'Option 2', 'Option 3'];
                          }
                          if (newType === 'bubble-select' && field.bubbleMultiple === undefined) {
                            updates.bubbleMultiple = true;
                          }
                          updateField(field.id, updates);
                        }}
                        className="text-xs bg-slate-50 border border-slate-200 text-slate-700 rounded-lg px-2.5 py-1.5 font-medium focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
                      >
                        {FIELD_TYPES.map((ft) => (
                          <option key={ft.type} value={ft.type}>
                            {ft.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Move Up */}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        moveField(field.id, 'up');
                      }}
                      disabled={idx === 0}
                      title="Move up"
                      className="p-1.5 text-slate-400 hover:text-slate-700 disabled:opacity-30 disabled:cursor-not-allowed rounded-md hover:bg-slate-100 cursor-pointer"
                    >
                      <ChevronUp className="w-4 h-4" />
                    </button>

                    {/* Move Down */}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        moveField(field.id, 'down');
                      }}
                      disabled={idx === form.fields.length - 1}
                      title="Move down"
                      className="p-1.5 text-slate-400 hover:text-slate-700 disabled:opacity-30 disabled:cursor-not-allowed rounded-md hover:bg-slate-100 cursor-pointer"
                    >
                      <ChevronDown className="w-4 h-4" />
                    </button>

                    {/* Duplicate */}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        duplicateField(field.id);
                      }}
                      title="Duplicate question"
                      className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md hover:bg-slate-100 cursor-pointer"
                    >
                      <Copy className="w-4 h-4" />
                    </button>

                    {/* Delete */}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteField(field.id);
                      }}
                      title="Delete question"
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Optional Helper Hint */}
                <div className="mt-2 pl-8">
                  <input
                    type="text"
                    value={field.helpText || ''}
                    onChange={(e) => updateField(field.id, { helpText: e.target.value })}
                    placeholder="Optional hint or instruction (e.g. Choose only your top favorite)"
                    className="w-full text-xs text-slate-500 placeholder-slate-400 border-b border-transparent focus:border-slate-300 focus:outline-none py-0.5"
                  />
                </div>

                {/* Choice / Bubble Options Editor */}
                {(field.type === 'single-choice' || field.type === 'multi-choice' || field.type === 'bubble-select') && (
                  <div className="mt-4 pl-8 space-y-3">
                    {/* Bubble Mode Switcher */}
                    {field.type === 'bubble-select' && (
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 bg-indigo-50/70 border border-indigo-100 rounded-xl text-xs">
                        <div>
                          <span className="font-semibold text-indigo-950">Bubble Selection Style:</span>
                          <p className="text-[11px] text-indigo-700">
                            {field.bubbleMultiple !== false
                              ? 'Checkbox mode: respondents can tap multiple bubbles'
                              : 'Single select: respondents tap only one bubble'}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 bg-white/80 p-1 rounded-lg border border-indigo-100/80 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              updateField(field.id, { bubbleMultiple: true });
                            }}
                            className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer ${
                              field.bubbleMultiple !== false
                                ? 'bg-indigo-600 text-white shadow-2xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            Checkboxes (Many)
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              updateField(field.id, { bubbleMultiple: false });
                            }}
                            className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer ${
                              field.bubbleMultiple === false
                                ? 'bg-indigo-600 text-white shadow-2xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            Single (Pick 1)
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-600">
                        {field.type === 'bubble-select' ? 'Bubble Options:' : 'Choices / Options:'}
                      </span>
                      {/* Presets */}
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[11px] text-slate-400">Presets:</span>
                        {OPTION_PRESETS.map((p) => (
                          <button
                            key={p.label}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              applyPreset(field.id, p.options);
                            }}
                            className="text-[11px] text-indigo-600 hover:text-indigo-800 hover:underline cursor-pointer"
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Existing Options */}
                    <div className="space-y-1.5">
                      {field.options?.map((opt, optIdx) => (
                        <div key={optIdx} className="flex items-center gap-2 text-xs">
                          <span className="w-4 text-center text-slate-400 font-mono text-[11px]">
                            {optIdx + 1}.
                          </span>
                          <input
                            type="text"
                            value={opt}
                            onChange={(e) => {
                              const newOpts = [...(field.options || [])];
                              newOpts[optIdx] = e.target.value;
                              updateField(field.id, { options: newOpts });
                            }}
                            className="flex-1 px-2.5 py-1 text-xs bg-slate-50 border border-slate-200 rounded-md focus:bg-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                          />
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRemoveOption(field.id, opt);
                            }}
                            title="Remove choice"
                            className="p-1 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>

                    {/* Add New Option input */}
                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="text"
                        value={newOptionTexts[field.id] || ''}
                        onChange={(e) =>
                          setNewOptionTexts((prev) => ({ ...prev, [field.id]: e.target.value }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddOption(field.id);
                          }
                        }}
                        placeholder="Add another option (press Enter)..."
                        className="flex-1 px-2.5 py-1 text-xs border border-dashed border-slate-300 rounded-md focus:border-indigo-500 focus:outline-none"
                      />
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleAddOption(field.id);
                        }}
                        className="px-2.5 py-1 text-xs font-medium text-indigo-600 hover:bg-indigo-50 rounded-md border border-indigo-200 transition-colors cursor-pointer"
                      >
                        + Add
                      </button>
                    </div>
                  </div>
                )}

                {/* Number field unit setting */}
                {field.type === 'number' && (
                  <div className="mt-3 pl-8 flex items-center gap-3 text-xs">
                    <span className="text-slate-500 font-medium">Unit label (optional):</span>
                    <input
                      type="text"
                      value={field.unit || ''}
                      onChange={(e) => updateField(field.id, { unit: e.target.value })}
                      placeholder="e.g. hours, $, people, km"
                      className="px-2.5 py-1 text-xs bg-slate-50 border border-slate-200 rounded-md w-36 focus:bg-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                    />
                  </div>
                )}

                {/* Bottom footer of question: Required toggle + Check Duplicates & count */}
                <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 pl-8">
                  <div className="flex items-center gap-4 flex-wrap">
                    <label className="flex items-center gap-2 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={field.required}
                        onChange={(e) => updateField(field.id, { required: e.target.checked })}
                        className="rounded text-indigo-600 focus:ring-indigo-500 h-3.5 w-3.5"
                      />
                      <span className="font-medium text-slate-700">Required answer</span>
                    </label>

                    {/* Option to choose which specific fields have duplicate check and count */}
                    <label
                      className={`flex items-center gap-1.5 cursor-pointer select-none px-2.5 py-1 rounded-lg border transition-all ${
                        field.trackDuplicates
                          ? 'bg-amber-50 text-amber-900 border-amber-300 font-semibold shadow-2xs'
                          : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                      }`}
                      title="Check if the same link or text was entered before and show how many times it was added"
                    >
                      <input
                        type="checkbox"
                        checked={!!field.trackDuplicates}
                        onChange={(e) => updateField(field.id, { trackDuplicates: e.target.checked })}
                        className="rounded text-amber-600 focus:ring-amber-500 h-3.5 w-3.5"
                      />
                      <Repeat className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <span>Check duplicates & show count</span>
                    </label>
                  </div>

                  <span className="text-[11px] text-slate-400">
                    {field.trackDuplicates ? (
                      <span className="text-amber-700 font-medium">
                        Tracks duplicate entries & frequency counts
                      </span>
                    ) : field.type === 'bubble-select'
                      ? 'Graphs as: Interactive Bubble Cloud & Rankings'
                      : field.type === 'rating'
                      ? 'Graphs as: Average score & Star breakdown'
                      : field.type === 'number'
                      ? 'Graphs as: Key averages & Number range bars'
                      : field.type === 'single-choice' || field.type === 'multi-choice'
                      ? 'Graphs as: Bar chart & Donut distribution'
                      : field.type === 'date'
                      ? 'Graphs as: Timeline trend'
                      : 'Graphs as: Word frequency & quote list'}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add New Question Bar */}
      <div className="bg-slate-50 border-2 border-dashed border-slate-200 rounded-2xl p-6 text-center">
        <h4 className="text-xs font-semibold text-slate-600 uppercase tracking-wider mb-3">
          Add A New Question
        </h4>
        <div className="flex flex-wrap items-center justify-center gap-2">
          {FIELD_TYPES.map((ft) => {
            const Icon = ft.icon;
            return (
              <button
                key={ft.type}
                onClick={() => handleAddField(ft.type)}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-indigo-50 hover:border-indigo-300 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 hover:text-indigo-700 transition-all shadow-2xs cursor-pointer"
              >
                <Icon className="w-3.5 h-3.5 text-indigo-500" />
                {ft.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Danger Zone: Delete Form */}
      {onDeleteForm && (
        <div className="bg-rose-50/60 border border-rose-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h5 className="text-xs font-bold text-rose-950 flex items-center gap-1.5">
              <Trash2 className="w-4 h-4 text-rose-600" />
              Completely Delete This Form
            </h5>
            <p className="text-[11px] text-rose-800 mt-0.5">
              Permanently remove this form, clear all its responses, and unlink &amp; delete any linked Google Sheet.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (
                window.confirm(
                  `Completely delete form "${form.title}"?\n\nThis will permanently delete this form, all its responses, and unlink/delete any connected Google Sheet.`
                )
              ) {
                onDeleteForm();
              }
            }}
            className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-semibold cursor-pointer transition-colors shadow-2xs inline-flex items-center gap-1.5 shrink-0 self-start sm:self-auto"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Delete This Form
          </button>
        </div>
      )}
    </div>
  );
};
