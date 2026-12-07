import React, { useState } from 'react';
import {
  FormDefinition,
  FormField,
  FormResponse,
  MergedFieldGroup,
  FieldOptionMergeRule,
} from '../types';
import { getAllFieldValues, getAggregatedChartData, getCombinedFieldsChartData } from '../utils/chartDataMerge';
import {
  X,
  Layers,
  Merge,
  Sparkles,
  Plus,
  Trash2,
  Edit2,
  CheckCircle2,
  Eye,
  EyeOff,
  BarChart3,
  PieChart,
  Table,
  Check,
  RotateCcw,
} from 'lucide-react';

interface MergeDataFieldsModalProps {
  form: FormDefinition;
  responses: FormResponse[];
  initialFieldId?: string | null;
  onClose: () => void;
  onUpdateMerges: (
    mergedGroups: MergedFieldGroup[],
    optionMerges: FieldOptionMergeRule[]
  ) => void;
}

export const MergeDataFieldsModal: React.FC<MergeDataFieldsModalProps> = ({
  form,
  responses,
  initialFieldId,
  onClose,
  onUpdateMerges,
}) => {
  const [activeTab, setActiveTab] = useState<'combine-fields' | 'merge-options'>(
    initialFieldId ? 'merge-options' : 'combine-fields'
  );

  // Working state
  const [mergedGroups, setMergedGroups] = useState<MergedFieldGroup[]>(
    () => form.mergedFieldGroups || []
  );
  const [optionMerges, setOptionMerges] = useState<FieldOptionMergeRule[]>(
    () => form.fieldOptionMerges || []
  );

  // Editing state for Merged Field Groups (Tab 1)
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [groupTitle, setGroupTitle] = useState('');
  const [groupDescription, setGroupDescription] = useState('');
  const [selectedFieldIds, setSelectedFieldIds] = useState<string[]>(
    initialFieldId ? [initialFieldId] : []
  );
  const [hideSourceFields, setHideSourceFields] = useState(true);
  const [groupChartType, setGroupChartType] = useState<
    'bar' | 'donut' | 'bubbles' | 'radar' | 'gauge' | 'funnel' | 'table'
  >('bar');

  // Editing state for Option Merges (Tab 2)
  const [selectedOptionFieldId, setSelectedOptionFieldId] = useState<string>(
    initialFieldId || form.fields[0]?.id || ''
  );
  const [newOptionTargetLabel, setNewOptionTargetLabel] = useState('');
  const [selectedSourceValues, setSelectedSourceValues] = useState<string[]>([]);
  const [editingOptionRuleId, setEditingOptionRuleId] = useState<string | null>(null);

  const selectedField = form.fields.find((f) => f.id === selectedOptionFieldId) || form.fields[0];
  const allFieldValues = selectedField
    ? getAllFieldValues(selectedField, responses)
    : [];

  // Handle Tab 1: Group Save
  const handleSaveGroup = () => {
    if (!groupTitle.trim()) {
      return;
    }
    if (selectedFieldIds.length < 2) {
      return;
    }

    const newGroup: MergedFieldGroup = {
      id: editingGroupId || `merge_group_${Date.now()}`,
      title: groupTitle.trim(),
      description: groupDescription.trim() || undefined,
      sourceFieldIds: selectedFieldIds,
      hideSourceFields,
      preferredChartType: groupChartType,
      createdAt: new Date().toISOString(),
    };

    let updated: MergedFieldGroup[];
    if (editingGroupId) {
      updated = mergedGroups.map((g) => (g.id === editingGroupId ? newGroup : g));
    } else {
      updated = [...mergedGroups, newGroup];
    }

    setMergedGroups(updated);
    setEditingGroupId(null);
    setGroupTitle('');
    setGroupDescription('');
    setSelectedFieldIds([]);
  };

  const handleStartEditGroup = (group: MergedFieldGroup) => {
    setEditingGroupId(group.id);
    setGroupTitle(group.title);
    setGroupDescription(group.description || '');
    setSelectedFieldIds(group.sourceFieldIds);
    setHideSourceFields(group.hideSourceFields ?? true);
    setGroupChartType(group.preferredChartType || 'bar');
  };

  const handleDeleteGroup = (groupId: string) => {
    const updated = mergedGroups.filter((g) => g.id !== groupId);
    setMergedGroups(updated);
    if (editingGroupId === groupId) {
      setEditingGroupId(null);
    }
  };

  // Handle Tab 2: Option Merge Save
  const handleSaveOptionMerge = () => {
    if (!newOptionTargetLabel.trim() || selectedSourceValues.length === 0) {
      return;
    }

    const newRule: FieldOptionMergeRule = {
      id: editingOptionRuleId || `opt_merge_${Date.now()}`,
      fieldId: selectedOptionFieldId,
      targetLabel: newOptionTargetLabel.trim(),
      sourceValues: [...selectedSourceValues],
      createdAt: new Date().toISOString(),
    };

    let updated: FieldOptionMergeRule[];
    if (editingOptionRuleId) {
      updated = optionMerges.map((r) => (r.id === editingOptionRuleId ? newRule : r));
    } else {
      updated = [...optionMerges, newRule];
    }

    setOptionMerges(updated);
    setEditingOptionRuleId(null);
    setNewOptionTargetLabel('');
    setSelectedSourceValues([]);
  };

  const handleStartEditOptionRule = (rule: FieldOptionMergeRule) => {
    setEditingOptionRuleId(rule.id);
    setSelectedOptionFieldId(rule.fieldId);
    setNewOptionTargetLabel(rule.targetLabel);
    setSelectedSourceValues([...rule.sourceValues]);
  };

  const handleDeleteOptionRule = (ruleId: string) => {
    const updated = optionMerges.filter((r) => r.id !== ruleId);
    setOptionMerges(updated);
    if (editingOptionRuleId === ruleId) {
      setEditingOptionRuleId(null);
      setNewOptionTargetLabel('');
      setSelectedSourceValues([]);
    }
  };

  // Final Save to Form / Visual Charts
  const handleApplyChanges = () => {
    onUpdateMerges(mergedGroups, optionMerges);
    onClose();
  };

  // Reset all
  const handleResetAllMerges = () => {
    if (window.confirm('Are you sure you want to remove all field and option merges in Visual Charts?')) {
      setMergedGroups([]);
      setOptionMerges([]);
      onUpdateMerges([], []);
    }
  };

  // Compute live preview for group if editing or creating
  const previewGroupData = selectedFieldIds.length >= 2 ? (() => {
    const tempGroup: MergedFieldGroup = {
      id: 'temp_preview',
      title: groupTitle || 'Preview Merged Field',
      sourceFieldIds: selectedFieldIds,
      hideSourceFields,
    };
    return getCombinedFieldsChartData(tempGroup, form, responses, optionMerges);
  })() : null;

  // Compute live preview for option merge
  const previewOptionData = selectedField ? (() => {
    const activeRules = optionMerges.filter((r) => r.fieldId === selectedOptionFieldId);
    const tempRules = [...activeRules];
    if (newOptionTargetLabel.trim() && selectedSourceValues.length > 0) {
      tempRules.push({
        id: 'temp',
        fieldId: selectedOptionFieldId,
        targetLabel: newOptionTargetLabel.trim(),
        sourceValues: selectedSourceValues,
      });
    }
    return getAggregatedChartData(selectedField, responses, tempRules);
  })() : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl w-full max-w-4xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Modal Header */}
        <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-indigo-50/90 via-purple-50/40 to-slate-50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-xs">
              <Merge className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-slate-900">
                  Merge Data Fields &amp; Options
                </h3>
                <span className="text-[10px] font-bold uppercase tracking-wider bg-indigo-100 text-indigo-800 px-2 py-0.5 rounded-full border border-indigo-200">
                  Visual Charts Only
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Combine 3 or more fields or options into a single consolidated field in Visual Charts without altering raw responses.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Switcher */}
        <div className="px-5 pt-3 border-b border-slate-200/80 bg-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('combine-fields')}
              className={`flex items-center gap-2 px-3.5 py-2 text-xs font-bold border-b-2 transition-all cursor-pointer ${
                activeTab === 'combine-fields'
                  ? 'border-indigo-600 text-indigo-700 bg-indigo-50/40 rounded-t-lg'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Layers className="w-3.5 h-3.5 text-indigo-600" />
              <span>1. Combine Multiple Fields into One ({mergedGroups.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('merge-options')}
              className={`flex items-center gap-2 px-3.5 py-2 text-xs font-bold border-b-2 transition-all cursor-pointer ${
                activeTab === 'merge-options'
                  ? 'border-purple-600 text-purple-700 bg-purple-50/40 rounded-t-lg'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-purple-600" />
              <span>2. Merge Options / Values within a Field ({optionMerges.length})</span>
            </button>
          </div>

          {(mergedGroups.length > 0 || optionMerges.length > 0) && (
            <button
              type="button"
              onClick={handleResetAllMerges}
              className="text-[11px] text-rose-600 hover:text-rose-800 font-medium flex items-center gap-1 cursor-pointer"
              title="Remove all merged field groupings and option mappings"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset All Merges</span>
            </button>
          )}
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* TAB 1: COMBINE MULTIPLE FIELDS INTO ONE */}
          {activeTab === 'combine-fields' && (
            <div className="space-y-6">
              <div className="bg-indigo-50/70 border border-indigo-200/80 rounded-xl p-3.5 text-xs text-indigo-950 flex items-start gap-2.5">
                <Merge className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                <div>
                  <strong className="font-semibold block mb-0.5">Combine Multiple Questions/Fields into 1 Field Chart:</strong>
                  Even if all 3 fields contain the same type of data (or different iterations of questions), this option pools their responses together and presents them as one single unified field in Visual Charts instead of keeping them separate.
                </div>
              </div>

              {/* Existing Merged Field Groups */}
              {mergedGroups.length > 0 && !editingGroupId && (
                <div className="space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Active Merged Field Groups ({mergedGroups.length})
                  </h4>
                  <div className="grid grid-cols-1 gap-3">
                    {mergedGroups.map((group) => {
                      const srcFields = form.fields.filter((f) => group.sourceFieldIds.includes(f.id));
                      return (
                        <div
                          key={group.id}
                          className="p-4 rounded-xl border border-indigo-200 bg-white hover:border-indigo-300 shadow-2xs transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div>
                            <div className="flex items-center gap-2 mb-1 flex-wrap">
                              <span className="font-bold text-sm text-slate-900">{group.title}</span>
                              <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-[10px] font-semibold">
                                {group.sourceFieldIds.length} Questions Combined
                              </span>
                              {group.hideSourceFields ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-medium">
                                  <EyeOff className="w-3 h-3 text-slate-500" />
                                  Original fields hidden
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-medium border border-emerald-200">
                                  <Eye className="w-3 h-3 text-emerald-600" />
                                  Original fields also shown
                                </span>
                              )}
                            </div>
                            {group.description && (
                              <p className="text-xs text-slate-500 mb-2">{group.description}</p>
                            )}
                            <div className="flex items-center gap-1.5 flex-wrap text-xs text-slate-600">
                              <span className="font-medium text-slate-400">Merged from:</span>
                              {srcFields.map((f, i) => (
                                <span
                                  key={f.id}
                                  className="px-2 py-0.5 bg-slate-100 border border-slate-200 rounded-md text-[11px] font-medium text-slate-800"
                                >
                                  {i + 1}. {f.label}
                                </span>
                              ))}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
                            <button
                              type="button"
                              onClick={() => handleStartEditGroup(group)}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-indigo-600 hover:border-indigo-300 bg-white text-xs font-medium flex items-center gap-1 cursor-pointer"
                            >
                              <Edit2 className="w-3 h-3" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteGroup(group.id)}
                              className="p-1.5 rounded-lg border border-slate-200 text-slate-400 hover:text-rose-600 hover:border-rose-300 bg-white cursor-pointer"
                              title="Delete merged field group"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Group Creator / Editor Box */}
              <div className="bg-slate-50/80 border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                    <Plus className="w-3.5 h-3.5 text-indigo-600" />
                    <span>{editingGroupId ? 'Edit Merged Field Group' : 'Create New Merged Field (Combine 2+ Questions)'}</span>
                  </h4>
                  {editingGroupId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingGroupId(null);
                        setGroupTitle('');
                        setGroupDescription('');
                        setSelectedFieldIds([]);
                      }}
                      className="text-xs text-slate-500 hover:text-slate-800 underline cursor-pointer"
                    >
                      Cancel Edit
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Merged Field Name *
                    </label>
                    <input
                      type="text"
                      value={groupTitle}
                      onChange={(e) => setGroupTitle(e.target.value)}
                      placeholder="e.g. Combined Options Field, All Statuses, etc."
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Preferred Chart Type
                    </label>
                    <select
                      value={groupChartType}
                      onChange={(e) => setGroupChartType(e.target.value as any)}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                    >
                      <option value="bar">Distribution Bars</option>
                      <option value="donut">Donut Chart</option>
                      <option value="bubbles">Bubble Cluster</option>
                      <option value="radar">Radar / Spider Web</option>
                      <option value="gauge">Speedometer Dial Gauge</option>
                      <option value="funnel">Pipeline Funnel</option>
                      <option value="table">Data Table</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Select Questions / Data Fields to Merge Together (Select 2 or more) *
                  </label>
                  <p className="text-[11px] text-slate-500 mb-2">
                    Check the fields containing the data you want to pool into this single chart:
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto p-1 bg-white border border-slate-200 rounded-xl">
                    {form.fields.map((field, idx) => {
                      const isChecked = selectedFieldIds.includes(field.id);
                      return (
                        <label
                          key={field.id}
                          className={`flex items-start gap-2.5 p-2.5 rounded-lg border text-xs cursor-pointer transition-all ${
                            isChecked
                              ? 'bg-indigo-50/70 border-indigo-300 text-indigo-950 font-medium'
                              : 'bg-white border-slate-100 hover:bg-slate-50 text-slate-700'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedFieldIds([...selectedFieldIds, field.id]);
                              } else {
                                setSelectedFieldIds(selectedFieldIds.filter((id) => id !== field.id));
                              }
                            }}
                            className="mt-0.5 rounded text-indigo-600 focus:ring-indigo-500"
                          />
                          <div className="flex-1 min-w-0">
                            <span className="font-semibold block truncate">
                              {idx + 1}. {field.label}
                            </span>
                            <span className="text-[10px] text-slate-400 capitalize">
                              {field.type.replace('-', ' ')}
                              {field.options ? ` · ${field.options.length} options` : ''}
                            </span>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-2 flex items-center justify-between flex-wrap gap-3">
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={hideSourceFields}
                      onChange={(e) => setHideSourceFields(e.target.checked)}
                      className="rounded text-indigo-600 focus:ring-indigo-500"
                    />
                    <span className="font-medium">
                      Hide original separate fields in Visual Charts (show only this merged single field)
                    </span>
                  </label>

                  <button
                    type="button"
                    onClick={handleSaveGroup}
                    disabled={!groupTitle.trim() || selectedFieldIds.length < 2}
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-all cursor-pointer shadow-xs"
                  >
                    {editingGroupId ? 'Update Merged Field' : 'Save Merged Field Group'}
                  </button>
                </div>

                {/* Live Preview of Merged Group */}
                {previewGroupData && previewGroupData.chartData.length > 0 && (
                  <div className="mt-3 p-3.5 bg-white border border-indigo-200 rounded-xl">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-900 flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                        <span>Live Preview: {groupTitle || 'Combined Field'}</span>
                      </span>
                      <span className="text-[11px] text-slate-500 font-mono">
                        {previewGroupData.totalSelections} total pooled responses
                      </span>
                    </div>

                    <div className="space-y-1.5 max-h-40 overflow-y-auto">
                      {previewGroupData.chartData.slice(0, 6).map((item) => (
                        <div key={item.label} className="flex items-center justify-between text-xs">
                          <span className="font-medium text-slate-800 truncate mr-2">{item.label}</span>
                          <div className="flex items-center gap-2 shrink-0">
                            <div className="w-24 bg-slate-100 rounded-full h-2 overflow-hidden">
                              <div
                                className="bg-indigo-500 h-2 rounded-full"
                                style={{ width: `${item.percentage}%` }}
                              />
                            </div>
                            <span className="font-mono text-slate-600 text-[11px] w-12 text-right">
                              {item.count} ({item.percentage}%)
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: MERGE OPTIONS / VALUES WITHIN A FIELD */}
          {activeTab === 'merge-options' && (
            <div className="space-y-6">
              <div className="bg-purple-50/70 border border-purple-200/80 rounded-xl p-3.5 text-xs text-purple-950 flex items-start gap-2.5">
                <Sparkles className="w-4 h-4 text-purple-600 shrink-0 mt-0.5" />
                <div>
                  <strong className="font-semibold block mb-0.5">Merge Options &amp; Historical Values into One Field/Label:</strong>
                  If you previously had 3 options and later added more or removed one, or want to combine multiple options containing the same type of data into one single field in the charts, select the options below and provide a target label.
                </div>
              </div>

              {/* Field Selector */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Select Question to Configure Option Merges:
                </label>
                <select
                  value={selectedOptionFieldId}
                  onChange={(e) => {
                    setSelectedOptionFieldId(e.target.value);
                    setEditingOptionRuleId(null);
                    setNewOptionTargetLabel('');
                    setSelectedSourceValues([]);
                  }}
                  className="w-full sm:w-80 px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:ring-1 focus:ring-purple-500"
                >
                  {form.fields.map((f, i) => (
                    <option key={f.id} value={f.id}>
                      {i + 1}. {f.label} ({f.options?.length || 0} options)
                    </option>
                  ))}
                </select>
              </div>

              {/* Existing Option Merge Rules for this field */}
              {(() => {
                const rulesForField = optionMerges.filter((r) => r.fieldId === selectedOptionFieldId);
                return (
                  rulesForField.length > 0 && !editingOptionRuleId && (
                    <div className="space-y-3">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        Active Option Merges for this Question ({rulesForField.length})
                      </h4>
                      <div className="grid grid-cols-1 gap-2.5">
                        {rulesForField.map((rule) => (
                          <div
                            key={rule.id}
                            className="p-3.5 rounded-xl border border-purple-200 bg-white hover:border-purple-300 shadow-2xs transition-all flex items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-3 flex-wrap">
                              <span className="font-bold text-sm text-purple-950 bg-purple-50 px-2.5 py-1 rounded-lg border border-purple-200">
                                ➔ {rule.targetLabel}
                              </span>
                              <span className="text-xs text-slate-400">combined from:</span>
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {rule.sourceValues.map((v) => (
                                  <span
                                    key={v}
                                    className="px-2 py-0.5 bg-slate-100 border border-slate-200 rounded-md text-[11px] font-mono text-slate-700"
                                  >
                                    "{v}"
                                  </span>
                                ))}
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleStartEditOptionRule(rule)}
                                className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-purple-600 hover:border-purple-300 bg-white text-xs font-medium flex items-center gap-1 cursor-pointer"
                              >
                                <Edit2 className="w-3 h-3" />
                                <span>Edit</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteOptionRule(rule.id)}
                                className="p-1.5 rounded-lg border border-slate-200 text-slate-400 hover:text-rose-600 hover:border-rose-300 bg-white cursor-pointer"
                                title="Delete option merge rule"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )
                );
              })()}

              {/* Option Merge Rule Creator / Editor Box */}
              <div className="bg-slate-50/80 border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                    <Plus className="w-3.5 h-3.5 text-purple-600" />
                    <span>
                      {editingOptionRuleId
                        ? 'Edit Option Merge Rule'
                        : 'Merge Multiple Options / Past Values into 1 Unified Field Value'}
                    </span>
                  </h4>
                  {editingOptionRuleId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingOptionRuleId(null);
                        setNewOptionTargetLabel('');
                        setSelectedSourceValues([]);
                      }}
                      className="text-xs text-slate-500 hover:text-slate-800 underline cursor-pointer"
                    >
                      Cancel Edit
                    </button>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Combined Target Label (Displayed on the Chart) *
                  </label>
                  <input
                    type="text"
                    value={newOptionTargetLabel}
                    onChange={(e) => setNewOptionTargetLabel(e.target.value)}
                    placeholder="e.g. Merged Group, Consolidated Category, Unified Option, etc."
                    className="w-full sm:w-96 px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-purple-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Select the Options / Values to Merge into "{newOptionTargetLabel || 'Target Label'}" *
                  </label>
                  <p className="text-[11px] text-slate-500 mb-2">
                    Includes current options in the form plus historical submitted values from removed options:
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-52 overflow-y-auto p-1 bg-white border border-slate-200 rounded-xl">
                    {allFieldValues.length === 0 ? (
                      <div className="col-span-2 py-4 text-center text-xs text-slate-400">
                        No options or historical response values found for this question.
                      </div>
                    ) : (
                      allFieldValues.map((item) => {
                        const isChecked = selectedSourceValues.includes(item.value);
                        return (
                          <label
                            key={item.value}
                            className={`flex items-center justify-between p-2.5 rounded-lg border text-xs cursor-pointer transition-all ${
                              isChecked
                                ? 'bg-purple-50/70 border-purple-300 text-purple-950 font-medium'
                                : 'bg-white border-slate-100 hover:bg-slate-50 text-slate-700'
                            }`}
                          >
                            <div className="flex items-center gap-2 truncate mr-2">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setSelectedSourceValues([...selectedSourceValues, item.value]);
                                  } else {
                                    setSelectedSourceValues(
                                      selectedSourceValues.filter((v) => v !== item.value)
                                    );
                                  }
                                }}
                                className="rounded text-purple-600 focus:ring-purple-500"
                              />
                              <span className="truncate font-medium">{item.value}</span>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <span className="text-[10px] text-slate-400 font-mono">
                                {item.count} resp.
                              </span>
                              {!item.isCurrentOption && (
                                <span className="text-[9px] bg-amber-50 text-amber-800 border border-amber-200 px-1.5 py-0.2 rounded font-semibold">
                                  Removed Option
                                </span>
                              )}
                            </div>
                          </label>
                        );
                      })
                    )}
                  </div>
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    type="button"
                    onClick={handleSaveOptionMerge}
                    disabled={!newOptionTargetLabel.trim() || selectedSourceValues.length === 0}
                    className="px-4 py-2 bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-all cursor-pointer shadow-xs"
                  >
                    {editingOptionRuleId ? 'Update Option Merge' : 'Save Option Merge Rule'}
                  </button>
                </div>

                {/* Live Preview for Option Merge */}
                {previewOptionData && previewOptionData.chartData.length > 0 && (
                  <div className="mt-3 p-3.5 bg-white border border-purple-200 rounded-xl">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-purple-900 flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-purple-600" />
                        <span>Live Result for "{selectedField.label}":</span>
                      </span>
                      <span className="text-[11px] text-slate-500 font-mono">
                        {previewOptionData.totalSelections} total responses
                      </span>
                    </div>

                    <div className="space-y-1.5 max-h-40 overflow-y-auto">
                      {previewOptionData.chartData.map((item) => (
                        <div key={item.label} className="flex items-center justify-between text-xs">
                          <div className="flex items-center gap-1.5 truncate mr-2">
                            <span
                              className={`truncate font-medium ${
                                item.isMerged ? 'text-purple-900 font-bold' : 'text-slate-800'
                              }`}
                            >
                              {item.label}
                            </span>
                            {item.isMerged && (
                              <span className="px-1.5 py-0.2 bg-purple-100 text-purple-800 text-[10px] rounded font-semibold shrink-0">
                                Merged ({item.mergedSources?.length || 0})
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <div className="w-24 bg-slate-100 rounded-full h-2 overflow-hidden">
                              <div
                                className={`h-2 rounded-full ${
                                  item.isMerged ? 'bg-purple-600' : 'bg-slate-400'
                                }`}
                                style={{ width: `${item.percentage}%` }}
                              />
                            </div>
                            <span className="font-mono text-slate-600 text-[11px] w-12 text-right">
                              {item.count} ({item.percentage}%)
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 border-t border-slate-100 bg-slate-50 flex items-center justify-between gap-3">
          <div className="text-xs text-slate-500">
            <span>{mergedGroups.length} combined field{mergedGroups.length === 1 ? '' : 's'}</span>
            <span className="mx-1.5">·</span>
            <span>{optionMerges.length} option merge rule{optionMerges.length === 1 ? '' : 's'}</span>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-200 hover:bg-white text-slate-700 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleApplyChanges}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-xs transition-colors cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Apply to Visual Charts</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
