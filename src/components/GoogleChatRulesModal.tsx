import React, { useState, useEffect } from 'react';
import {
  Bell,
  MessageSquare,
  Plus,
  Trash2,
  Send,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  ChevronDown,
  ChevronUp,
  X,
  Palette,
  ArrowLeft,
  AtSign,
  Tag,
  Layout,
  Sliders,
  Sparkles,
  Calendar,
  Lock,
  Unlock,
  Copy,
  Edit3,
  Check,
  RotateCcw,
  AlignLeft,
} from 'lucide-react';
import {
  FormDefinition,
  ChatNotificationRule,
  ChatTriggerCondition,
  ChatMessageDesign,
  ChatCardLayout,
} from '../types';
import {
  sendTestGoogleChatMessage,
  resolveTemplateTokens,
  getChatIconUrl,
} from '../services/googleChatService';

interface GoogleChatRulesModalProps {
  isOpen: boolean;
  onClose: () => void;
  form: FormDefinition;
  onUpdateForm: (updated: FormDefinition) => void;
  showToast: (msg: string) => void;
  spreadsheetUrl?: string;
  onOpenDailyReports?: () => void;
  initialTab?: 'rules' | 'designer';
}

const PRESET_ICONS = [
  { emoji: '🔔', label: 'Bell', desc: 'General Alert' },
  { emoji: '🚨', label: 'Siren', desc: 'Urgent Action' },
  { emoji: '✅', label: 'Check', desc: 'Success / Completed' },
  { emoji: '⭐', label: 'Star', desc: 'Featured / Highlight' },
  { emoji: '🔥', label: 'Fire', desc: 'High Priority' },
  { emoji: '🦆', label: 'Duck', desc: 'Peppy Duck' },
  { emoji: '💼', label: 'Briefcase', desc: 'Business / Deal' },
  { emoji: '💬', label: 'Chat', desc: 'Direct Message' },
];

const ACCENT_COLORS = [
  { name: 'Emerald', value: '#059669', bgClass: 'bg-emerald-600' },
  { name: 'Indigo', value: '#4f46e5', bgClass: 'bg-indigo-600' },
  { name: 'Rose', value: '#e11d48', bgClass: 'bg-rose-600' },
  { name: 'Amber', value: '#d97706', bgClass: 'bg-amber-600' },
  { name: 'Blue', value: '#2563eb', bgClass: 'bg-blue-600' },
  { name: 'Purple', value: '#7c3aed', bgClass: 'bg-purple-600' },
  { name: 'Slate', value: '#334155', bgClass: 'bg-slate-700' },
];

export const GoogleChatRulesModal: React.FC<GoogleChatRulesModalProps> = ({
  isOpen,
  onClose,
  form,
  onUpdateForm,
  showToast,
  spreadsheetUrl,
  onOpenDailyReports,
  initialTab = 'rules',
}) => {
  const [rules, setRules] = useState<ChatNotificationRule[]>(
    () => form.chatNotificationRules || []
  );
  const [activeTab, setActiveTab] = useState<'rules' | 'designer'>(initialTab);

  useEffect(() => {
    if (isOpen && initialTab) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);
  const [selectedRuleId, setSelectedRuleId] = useState<string | null>(() => {
    return form.chatNotificationRules?.[0]?.id || null;
  });
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testStatus, setTestStatus] = useState<Record<string, { success: boolean; msg: string }>>({});
  const [showInstructions, setShowInstructions] = useState(false);

  // Form-level Instant Alerts Webhook URL (Separate from Daily Shift Reports)
  const initialAlertWebhook =
    form.instantAlertsWebhookUrl ||
    (typeof window !== 'undefined' ? localStorage.getItem('peppy_instant_alerts_webhook') : '') ||
    form.defaultChatWebhookUrl ||
    '';
  const [formAlertWebhook, setFormAlertWebhook] = useState<string>(initialAlertWebhook);
  const [isAlertWebhookSaved, setIsAlertWebhookSaved] = useState<boolean>(() => {
    return Boolean(initialAlertWebhook && initialAlertWebhook.trim().length > 10);
  });
  const [isEditingAlertWebhook, setIsEditingAlertWebhook] = useState<boolean>(() => {
    return !initialAlertWebhook || initialAlertWebhook.trim().length <= 10;
  });
  const [testingGlobalAlerts, setTestingGlobalAlerts] = useState<boolean>(false);
  const [globalAlertsTestStatus, setGlobalAlertsTestStatus] = useState<{ success: boolean; msg: string } | null>(null);
  const [editingRuleWebhookInDesigner, setEditingRuleWebhookInDesigner] = useState<boolean>(false);
  const [designerRuleWebhookInput, setDesignerRuleWebhookInput] = useState<string>('');

  const handleSaveAlertWebhook = () => {
    const trimmed = formAlertWebhook.trim();
    if (!trimmed) {
      showToast('Please enter a Google Chat webhook URL.');
      return;
    }
    if (!trimmed.startsWith('https://chat.googleapis.com/')) {
      showToast('Warning: Google Chat webhook URLs typically start with https://chat.googleapis.com/');
    }
    setIsEditingAlertWebhook(false);
    setIsAlertWebhookSaved(true);
    if (typeof window !== 'undefined') {
      localStorage.setItem('peppy_instant_alerts_webhook', trimmed);
      localStorage.setItem('peppy_instant_alerts_locked', 'true');
    }
    onUpdateForm({
      ...form,
      instantAlertsWebhookUrl: trimmed,
      instantAlertsWebhookLocked: true,
      updatedAt: new Date().toISOString(),
    });
    showToast('💾 Webhook URL saved successfully!');
  };

  const handleStartEditAlertWebhook = () => {
    setIsEditingAlertWebhook(true);
    setGlobalAlertsTestStatus(null);
  };

  const handleCancelEditAlertWebhook = () => {
    setFormAlertWebhook(initialAlertWebhook);
    setIsEditingAlertWebhook(false);
    setGlobalAlertsTestStatus(null);
  };

  const handleTestGlobalAlertWebhook = async () => {
    const targetUrl = formAlertWebhook.trim();
    if (!targetUrl) {
      showToast('Please enter and save a Webhook URL first.');
      return;
    }
    setTestingGlobalAlerts(true);
    setGlobalAlertsTestStatus({ success: false, msg: 'Sending test ping to Google Chat...' });
    try {
      const dummyRule: ChatNotificationRule = {
        id: 'test_rule',
        name: 'Instant Alerts Webhook Test',
        enabled: true,
        webhookUrl: targetUrl,
        triggerCondition: 'always',
        messageDesign: {
          customTitle: '🧪 Google Chat Alerts Webhook Test',
          subtitle: 'Webhook Connected & Working',
          introMessage: 'This is a test notification confirming your Google Chat Webhook URL is successfully connected and receiving messages.',
          iconEmoji: '✅',
          accentColor: '#059669',
          layout: 'card',
        },
      };
      const res = await sendTestGoogleChatMessage(targetUrl, form, dummyRule);
      if (res.success) {
        setGlobalAlertsTestStatus({ success: true, msg: 'Test message delivered to Google Chat!' });
        showToast('✅ Test message delivered to Google Chat!');
      } else {
        setGlobalAlertsTestStatus({ success: false, msg: res.error || 'Failed to deliver test message.' });
        showToast(res.error || 'Failed to deliver test message.');
      }
    } catch (e: any) {
      setGlobalAlertsTestStatus({ success: false, msg: e?.message || 'Error sending test message.' });
    } finally {
      setTestingGlobalAlerts(false);
    }
  };

  if (!isOpen) return null;

  const currentDesigningRule = rules.find((r) => r.id === selectedRuleId) || rules[0];

  const handleAddRule = () => {
    const firstField = form.fields[0];
    const defaultOption = firstField?.options?.[0] || 'Yes';

    const newRule: ChatNotificationRule = {
      id: `rule_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      name: firstField ? `Alert when "${defaultOption}" is selected` : 'New Submission Alert',
      enabled: true,
      webhookUrl: formAlertWebhook.trim() || form.instantAlertsWebhookUrl || '',
      triggerCondition: firstField ? 'equals' : 'always',
      fieldId: firstField?.id,
      expectedValue: defaultOption,
      customTitle: `🔔 {form_title}: {selected_value} selected`,
      includeFullSummary: true,
      messageDesign: {
        customTitle: `🔔 {form_title}: {selected_value}`,
        subtitle: `Trigger: ${firstField ? firstField.label : 'Submission'} • {submitted_time}`,
        introMessage: `A respondent submitted "${defaultOption}".`,
        iconEmoji: '🔔',
        accentColor: '#059669',
        layout: 'card',
        includeTimestamp: true,
        includeAppletLink: true,
        includeSheetLink: !!spreadsheetUrl,
        footerText: 'Powered by PeppyForm',
      },
      createdAt: new Date().toISOString(),
    };

    const updated = [...rules, newRule];
    setRules(updated);
    setSelectedRuleId(newRule.id);
    onUpdateForm({
      ...form,
      chatNotificationRules: updated,
    });
    showToast('New notification rule added');
  };

  const handleUpdateRule = (ruleId: string, partial: Partial<ChatNotificationRule>) => {
    const updated = rules.map((r) => (r.id === ruleId ? { ...r, ...partial } : r));
    setRules(updated);
    onUpdateForm({
      ...form,
      chatNotificationRules: updated,
    });
  };

  const handleUpdateDesign = (ruleId: string, partialDesign: Partial<ChatMessageDesign>) => {
    const targetRule = rules.find((r) => r.id === ruleId);
    if (!targetRule) return;

    const currentDesign = targetRule.messageDesign || {};
    const updatedDesign: ChatMessageDesign = {
      ...currentDesign,
      ...partialDesign,
    };

    handleUpdateRule(ruleId, { messageDesign: updatedDesign });
  };

  const handleDeleteRule = (ruleId: string) => {
    const updated = rules.filter((r) => r.id !== ruleId);
    setRules(updated);
    if (selectedRuleId === ruleId) {
      setSelectedRuleId(updated[0]?.id || null);
    }
    onUpdateForm({
      ...form,
      chatNotificationRules: updated,
    });
    showToast('Rule removed');
  };

  const handleTestWebhook = async (rule: ChatNotificationRule) => {
    if (!rule.webhookUrl.trim()) {
      showToast('Please enter a Google Chat Webhook URL first.');
      return;
    }

    setTestingId(rule.id);
    setTestStatus((prev) => ({
      ...prev,
      [rule.id]: { success: false, msg: 'Sending designed test card...' },
    }));

    try {
      const res = await sendTestGoogleChatMessage(rule.webhookUrl, form, rule);
      if (res.success) {
        setTestStatus((prev) => ({
          ...prev,
          [rule.id]: { success: true, msg: 'Delivered designed card to Google Chat!' },
        }));
        showToast('Designed card sent to Google Chat!');
      } else {
        setTestStatus((prev) => ({
          ...prev,
          [rule.id]: { success: false, msg: res.error || 'Failed to deliver message' },
        }));
      }
    } catch (e: any) {
      setTestStatus((prev) => ({
        ...prev,
        [rule.id]: { success: false, msg: e?.message || 'Error sending test message' },
      }));
    } finally {
      setTestingId(null);
    }
  };

  const insertToken = (
    ruleId: string,
    fieldKey: 'customTitle' | 'subtitle' | 'introMessage' | 'footerText',
    token: string
  ) => {
    const currentVal = currentDesigningRule?.messageDesign?.[fieldKey] || '';
    handleUpdateDesign(ruleId, {
      [fieldKey]: `${currentVal} ${token}`.trim(),
    });
  };

  const mockResponse = {
    id: 'resp_demo_982',
    formId: form.id,
    submittedAt: new Date().toISOString(),
    answers: form.fields.reduce<Record<string, any>>((acc, f) => {
      if (f.id === currentDesigningRule?.fieldId) {
        acc[f.id] = currentDesigningRule.expectedValue || 'Yes';
      } else if (f.options && f.options.length > 0) {
        acc[f.id] = f.options[0];
      } else if (f.type === 'number') {
        acc[f.id] = 42;
      } else {
        acc[f.id] = 'Sample Response';
      }
      return acc;
    }, {}),
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl w-full max-w-5xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header with Navigation Tabs */}
        <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-50/90">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-xs">
              <MessageSquare className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-slate-900">
                  Google Chat Alerts &amp; Message Designer
                </h3>
                <span className="text-[10px] font-semibold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full">
                  Webhook
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Trigger rich cards when an option like &quot;Yes&quot; is picked, and fully customize how the message appears.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-auto">
            {/* Direct Switch to Daily Reports */}
            {onOpenDailyReports && (
              <button
                type="button"
                onClick={onOpenDailyReports}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
                title="Switch to Staff Daily Shift Reports (Login/Logout schedules)"
              >
                <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                <span>Daily Reports Schedule</span>
              </button>
            )}

            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-lg transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Tab Navigation Bar: Alert Rules vs Message Designer */}
        <div className="px-5 pt-3 border-b border-slate-200/80 bg-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('rules')}
              className={`flex items-center gap-2 px-3.5 py-2 text-xs font-bold border-b-2 transition-all cursor-pointer ${
                activeTab === 'rules'
                  ? 'border-emerald-600 text-emerald-700 bg-emerald-50/40 rounded-t-lg'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Bell className="w-3.5 h-3.5" />
              <span>1. Alert Rules &amp; Trigger Conditions ({rules.length})</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (rules.length === 0) handleAddRule();
                setActiveTab('designer');
              }}
              className={`flex items-center gap-2 px-3.5 py-2 text-xs font-bold border-b-2 transition-all cursor-pointer ${
                activeTab === 'designer'
                  ? 'border-indigo-600 text-indigo-700 bg-indigo-50/40 rounded-t-lg'
                  : 'border-transparent text-slate-500 hover:text-indigo-600'
              }`}
            >
              <Palette className="w-3.5 h-3.5 text-indigo-600" />
              <span className="flex items-center gap-1.5">
                <span>2. Customize Webhook Message &amp; Preview</span>
                <span className="px-1.5 py-0.2 bg-indigo-100 text-indigo-800 text-[10px] rounded-full">
                  Visual Designer
                </span>
              </span>
            </button>
          </div>

          {activeTab === 'designer' && rules.length > 1 && (
            <div className="flex items-center gap-2 text-xs pb-1.5">
              <span className="text-slate-400 font-semibold">Designing rule:</span>
              <select
                value={currentDesigningRule?.id || ''}
                onChange={(e) => setSelectedRuleId(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-slate-800 font-medium text-xs focus:ring-1 focus:ring-indigo-500"
              >
                {rules.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Instant Submission Alerts Webhook URL Bar (Kept strictly separated from Daily Reports) */}
        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200/80 space-y-2">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
            <div className="flex-1 flex flex-col sm:flex-row sm:items-center gap-2.5">
              <div className="flex items-center gap-1.5 shrink-0">
                {isEditingAlertWebhook ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-blue-100 text-blue-800 text-[11px] font-bold border border-blue-200">
                    <Edit3 className="w-3 h-3 text-blue-600" />
                    <span>Editing Webhook</span>
                  </span>
                ) : isAlertWebhookSaved ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[11px] font-bold border border-emerald-200">
                    <Check className="w-3 h-3 text-emerald-600" />
                    <span>Saved Webhook</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[11px] font-bold border border-amber-200">
                    <AlertCircle className="w-3 h-3 text-amber-600" />
                    <span>No Webhook Set</span>
                  </span>
                )}
                <span className="font-bold text-slate-800">Alerts Webhook URL:</span>
              </div>

              {/* Editable Input vs Saved Display */}
              {isEditingAlertWebhook ? (
                <div className="flex-1 flex items-center gap-2 min-w-0 flex-wrap sm:flex-nowrap">
                  <input
                    type="text"
                    value={formAlertWebhook}
                    onChange={(e) => setFormAlertWebhook(e.target.value)}
                    placeholder="https://chat.googleapis.com/v1/spaces/.../messages?key=...&token=..."
                    autoFocus
                    className="flex-1 min-w-[240px] bg-white border-2 border-emerald-500 rounded-lg px-3 py-1.5 text-slate-900 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/20 shadow-xs"
                  />
                  {/* UNMISSABLE SAVE WEBHOOK BUTTON */}
                  <button
                    type="button"
                    onClick={handleSaveAlertWebhook}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 rounded-lg transition-all cursor-pointer shrink-0 shadow-xs hover:shadow-sm"
                    title="Save this webhook URL permanently"
                  >
                    <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                    <span>Save Webhook URL</span>
                  </button>
                  {formAlertWebhook && (
                    <button
                      type="button"
                      onClick={handleTestGlobalAlertWebhook}
                      disabled={testingGlobalAlerts}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors cursor-pointer shrink-0 shadow-2xs"
                      title="Test sending a message to this webhook right now"
                    >
                      <Send className="w-3 h-3 text-indigo-600" />
                      <span>{testingGlobalAlerts ? 'Testing...' : 'Test'}</span>
                    </button>
                  )}
                  {initialAlertWebhook && (
                    <button
                      type="button"
                      onClick={handleCancelEditAlertWebhook}
                      className="px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors cursor-pointer shrink-0"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              ) : (
                <div className="flex-1 flex items-center gap-2 min-w-0 flex-wrap sm:flex-nowrap">
                  <div className="flex-1 bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-slate-700 font-mono text-xs truncate select-all shadow-2xs">
                    {formAlertWebhook ? (
                      formAlertWebhook
                    ) : (
                      <span className="text-slate-400 italic">No webhook configured. Click Edit &amp; Save Webhook URL.</span>
                    )}
                  </div>

                  {/* UNMISSABLE EDIT WEBHOOK BUTTON */}
                  <button
                    type="button"
                    onClick={handleStartEditAlertWebhook}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-indigo-700 hover:text-indigo-900 bg-indigo-50 hover:bg-indigo-100 active:bg-indigo-200 border border-indigo-200 rounded-lg transition-all cursor-pointer shrink-0 shadow-2xs hover:shadow-xs"
                    title="Click to edit, change, or replace this webhook URL"
                  >
                    <Edit3 className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Edit Webhook URL</span>
                  </button>

                  {formAlertWebhook && (
                    <>
                      <button
                        type="button"
                        onClick={handleTestGlobalAlertWebhook}
                        disabled={testingGlobalAlerts}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors cursor-pointer shrink-0 shadow-2xs"
                        title="Send a live test card to Google Chat"
                      >
                        <Send className="w-3 h-3 text-emerald-600" />
                        <span>{testingGlobalAlerts ? 'Testing...' : 'Test Webhook'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(formAlertWebhook);
                          showToast('Instant Alerts Webhook copied to clipboard');
                        }}
                        className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer shrink-0"
                        title="Copy Webhook URL"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>

            <div className="text-[11px] text-slate-500 flex items-center gap-1 shrink-0 self-end sm:self-auto">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              <span>Instant Alerts Webhook (Independent)</span>
            </div>
          </div>

          {/* Test Status Feedback Banner */}
          {globalAlertsTestStatus && (
            <div
              className={`p-2 rounded-lg text-xs flex items-center justify-between gap-2 animate-in fade-in duration-150 ${
                globalAlertsTestStatus.success
                  ? 'bg-emerald-50 text-emerald-900 border border-emerald-200'
                  : 'bg-rose-50 text-rose-900 border border-rose-200'
              }`}
            >
              <div className="flex items-center gap-2">
                {globalAlertsTestStatus.success ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                )}
                <span>{globalAlertsTestStatus.msg}</span>
              </div>
              <button
                type="button"
                onClick={() => setGlobalAlertsTestStatus(null)}
                className="text-slate-400 hover:text-slate-600 p-0.5"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          )}
        </div>

        {/* Modal Body */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1">
          {activeTab === 'designer' && currentDesigningRule ? (
            /* =================== TAB 2: MESSAGE DESIGNER STUDIO =================== */
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Controls Column (6 cols) */}
              <div className="lg:col-span-6 space-y-4">
                {/* Target Webhook Info Bar & Edit Button */}
                <div className="bg-indigo-50/70 border border-indigo-200/80 rounded-xl p-3.5 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-6 h-6 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-2xs">
                        <Send className="w-3 h-3" />
                      </div>
                      <div>
                        <span className="text-[11px] font-bold text-indigo-950 block">Target Webhook for &ldquo;{currentDesigningRule.name}&rdquo;:</span>
                        <span className="text-[10px] text-indigo-700">
                          {currentDesigningRule.webhookUrl ? 'Dedicated Rule Webhook' : 'Inheriting Form Default Alerts Webhook'}
                        </span>
                      </div>
                    </div>

                    {!editingRuleWebhookInDesigner && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setDesignerRuleWebhookInput(currentDesigningRule.webhookUrl || formAlertWebhook || '');
                            setEditingRuleWebhookInDesigner(true);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-indigo-100 text-indigo-800 border border-indigo-200 rounded-lg text-xs font-bold transition-all cursor-pointer shrink-0 shadow-2xs"
                          title="Edit this rule's webhook URL"
                        >
                          <Edit3 className="w-3 h-3 text-indigo-600" />
                          <span>Edit Webhook URL</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleTestWebhook(currentDesigningRule)}
                          disabled={testingId === currentDesigningRule.id || !(currentDesigningRule.webhookUrl || formAlertWebhook)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white rounded-lg text-xs font-semibold cursor-pointer shadow-2xs"
                          title="Send test message to this webhook"
                        >
                          <Send className="w-3 h-3" />
                          <span>{testingId === currentDesigningRule.id ? 'Sending...' : 'Test'}</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {editingRuleWebhookInDesigner ? (
                    <div className="space-y-2 pt-1">
                      <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                        <input
                          type="text"
                          value={designerRuleWebhookInput}
                          onChange={(e) => setDesignerRuleWebhookInput(e.target.value)}
                          placeholder="https://chat.googleapis.com/v1/spaces/.../messages?key=...&token=..."
                          autoFocus
                          className="flex-1 min-w-[200px] bg-white border-2 border-indigo-500 rounded-lg px-2.5 py-1.5 text-slate-800 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const trimmed = designerRuleWebhookInput.trim();
                            if (!trimmed) {
                              showToast('Please enter a Google Chat webhook URL.');
                              return;
                            }
                            handleUpdateRule(currentDesigningRule.id, { webhookUrl: trimmed });
                            setEditingRuleWebhookInDesigner(false);
                            showToast(`Rule "${currentDesigningRule.name}" webhook URL saved!`);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-lg text-xs font-bold transition-all cursor-pointer shrink-0 shadow-2xs"
                          title="Save this rule's webhook URL"
                        >
                          <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                          <span>Save Webhook URL</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingRuleWebhookInDesigner(false)}
                          className="px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-lg transition-colors cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                      {formAlertWebhook && designerRuleWebhookInput !== formAlertWebhook && (
                        <button
                          type="button"
                          onClick={() => setDesignerRuleWebhookInput(formAlertWebhook)}
                          className="text-[10px] text-indigo-700 hover:text-indigo-900 font-semibold cursor-pointer underline"
                        >
                          Insert Form Default Webhook URL
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="bg-white border border-indigo-100 rounded-lg px-2.5 py-1 text-slate-700 font-mono text-[11px] truncate select-all flex items-center justify-between">
                      <span className="truncate">
                        {currentDesigningRule.webhookUrl || formAlertWebhook || 'No webhook URL configured yet. Click Edit Webhook URL.'}
                      </span>
                      {(currentDesigningRule.webhookUrl || formAlertWebhook) && (
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(currentDesigningRule.webhookUrl || formAlertWebhook);
                            showToast('Webhook URL copied to clipboard');
                          }}
                          className="p-1 text-slate-400 hover:text-slate-700 rounded transition-colors ml-2"
                          title="Copy Webhook URL"
                        >
                          <Copy className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* 1. Layout Mode & Mentions */}
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                      <Layout className="w-3.5 h-3.5 text-indigo-600" />
                      Card Layout Style
                    </span>
                    <label className="flex items-center gap-1.5 cursor-pointer text-[11px] font-medium text-slate-600">
                      <input
                        type="checkbox"
                        checked={!!currentDesigningRule.messageDesign?.notifyAll}
                        onChange={(e) =>
                          handleUpdateDesign(currentDesigningRule.id, {
                            notifyAll: e.target.checked,
                          })
                        }
                        className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                      />
                      <span className="flex items-center gap-1 text-slate-700 font-bold">
                        <AtSign className="w-3 h-3 text-indigo-600" />
                        Ping @all space
                      </span>
                    </label>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: 'card', label: 'Rich Card', desc: 'Full widgets & details' },
                      { id: 'compact', label: 'Compact', desc: 'Short summary' },
                      { id: 'simple-text', label: 'Plain Text', desc: 'Clean markdown' },
                    ].map((mode) => (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() =>
                          handleUpdateDesign(currentDesigningRule.id, {
                            layout: mode.id as ChatCardLayout,
                          })
                        }
                        className={`p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                          (currentDesigningRule.messageDesign?.layout || 'card') === mode.id
                            ? 'bg-white border-indigo-600 ring-2 ring-indigo-500/20 shadow-xs'
                            : 'bg-white/70 border-slate-200 hover:border-slate-300 text-slate-600'
                        }`}
                      >
                        <div className="text-xs font-bold text-slate-900">{mode.label}</div>
                        <div className="text-[10px] text-slate-500 mt-0.5">{mode.desc}</div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* 2. Header Avatar Icon & Highlight Color */}
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
                  <div className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                    <Palette className="w-3.5 h-3.5 text-emerald-600" />
                    Header Avatar Icon &amp; Accent Color
                  </div>

                  {/* Icon Selector */}
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1.5">
                      Card Avatar Icon
                    </label>
                    <div className="flex items-center gap-2 flex-wrap">
                      {PRESET_ICONS.map((item) => (
                        <button
                          key={item.emoji}
                          type="button"
                          onClick={() =>
                            handleUpdateDesign(currentDesigningRule.id, {
                              iconEmoji: item.emoji,
                            })
                          }
                          className={`w-9 h-9 rounded-xl flex items-center justify-center text-lg border transition-all cursor-pointer ${
                            (currentDesigningRule.messageDesign?.iconEmoji || '🔔') === item.emoji
                              ? 'bg-emerald-50 border-emerald-600 ring-2 ring-emerald-500/30 scale-105'
                              : 'bg-white border-slate-200 hover:bg-slate-100'
                          }`}
                          title={`${item.label} (${item.desc})`}
                        >
                          {item.emoji}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Accent Color */}
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1.5">
                      Accent Highlight Color
                    </label>
                    <div className="flex items-center gap-2 flex-wrap">
                      {ACCENT_COLORS.map((col) => (
                        <button
                          key={col.value}
                          type="button"
                          onClick={() =>
                            handleUpdateDesign(currentDesigningRule.id, {
                              accentColor: col.value,
                            })
                          }
                          className={`w-6 h-6 rounded-full border-2 transition-all cursor-pointer ${col.bgClass} ${
                            (currentDesigningRule.messageDesign?.accentColor || '#059669') ===
                            col.value
                              ? 'border-slate-900 scale-110 shadow-xs'
                              : 'border-white hover:scale-105'
                          }`}
                          title={col.name}
                        />
                      ))}
                    </div>
                  </div>
                </div>

                {/* 3. Title & Token Variables */}
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                      <Tag className="w-3.5 h-3.5 text-indigo-600" />
                      Headline &amp; Tokens
                    </span>
                    <span className="text-[10px] text-slate-400">Click a token to insert</span>
                  </div>

                  {/* Token Tags */}
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {[
                      { token: '{form_title}', label: 'Form Title' },
                      { token: '{selected_value}', label: 'Selected Option (e.g. Yes)' },
                      { token: '{question_label}', label: 'Question' },
                      { token: '{submitted_time}', label: 'Timestamp' },
                    ].map((t) => (
                      <button
                        key={t.token}
                        type="button"
                        onClick={() => insertToken(currentDesigningRule.id, 'customTitle', t.token)}
                        className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-white border border-slate-200 hover:border-indigo-400 text-slate-700 hover:text-indigo-700 transition-colors cursor-pointer"
                        title={`Insert ${t.token}`}
                      >
                        +{t.label}
                      </button>
                    ))}
                  </div>

                  {/* Title input */}
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                      Card Title
                    </label>
                    <input
                      type="text"
                      value={
                        currentDesigningRule.messageDesign?.customTitle ??
                        `🔔 {form_title}: {selected_value}`
                      }
                      onChange={(e) =>
                        handleUpdateDesign(currentDesigningRule.id, {
                          customTitle: e.target.value,
                        })
                      }
                      placeholder="e.g. 🚨 Urgent: {selected_value} selected!"
                      className="w-full text-xs bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>

                  {/* Subtitle input */}
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                      Subtitle
                    </label>
                    <input
                      type="text"
                      value={
                        currentDesigningRule.messageDesign?.subtitle ??
                        `Trigger: ${currentDesigningRule.name} • {submitted_time}`
                      }
                      onChange={(e) =>
                        handleUpdateDesign(currentDesigningRule.id, {
                          subtitle: e.target.value,
                        })
                      }
                      placeholder="e.g. Response received • {submitted_time}"
                      className="w-full text-xs bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>

                {/* 4. Intro Message & Buttons */}
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
                  <div className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                    <Sliders className="w-3.5 h-3.5 text-emerald-600" />
                    Custom Content &amp; Actions
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                      Custom Intro Note / Team Instructions
                    </label>
                    <textarea
                      rows={2}
                      value={currentDesigningRule.messageDesign?.introMessage ?? ''}
                      onChange={(e) =>
                        handleUpdateDesign(currentDesigningRule.id, {
                          introMessage: e.target.value,
                        })
                      }
                      placeholder="e.g. A user marked 'Yes'. Please assign a team member to follow up!"
                      className="w-full text-xs bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none"
                    />
                  </div>

                  {/* Action Buttons toggle */}
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <label className="flex items-center gap-2 p-2 bg-white rounded-lg border border-slate-200 cursor-pointer text-xs text-slate-700">
                      <input
                        type="checkbox"
                        checked={currentDesigningRule.messageDesign?.includeAppletLink !== false}
                        onChange={(e) =>
                          handleUpdateDesign(currentDesigningRule.id, {
                            includeAppletLink: e.target.checked,
                          })
                        }
                        className="rounded border-slate-300 text-emerald-600"
                      />
                      <span>📋 PeppyForm Link</span>
                    </label>
                    <label className="flex items-center gap-2 p-2 bg-white rounded-lg border border-slate-200 cursor-pointer text-xs text-slate-700">
                      <input
                        type="checkbox"
                        checked={currentDesigningRule.messageDesign?.includeSheetLink !== false}
                        onChange={(e) =>
                          handleUpdateDesign(currentDesigningRule.id, {
                            includeSheetLink: e.target.checked,
                          })
                        }
                        className="rounded border-slate-300 text-emerald-600"
                      />
                      <span>📊 Google Sheet Link</span>
                    </label>
                  </div>
                </div>

                {/* 5. Field & Option Display Formatting */}
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2.5">
                  <div className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                    <AlignLeft className="w-3.5 h-3.5 text-indigo-600" />
                    Field &amp; Option Display Formatting
                  </div>

                  <label className="flex items-start gap-2.5 p-2.5 bg-white rounded-lg border border-slate-200 hover:border-slate-300 transition-colors cursor-pointer text-xs">
                    <input
                      type="checkbox"
                      checked={currentDesigningRule.messageDesign?.optionsOnNewLine !== false}
                      onChange={(e) =>
                        handleUpdateDesign(currentDesigningRule.id, {
                          optionsOnNewLine: e.target.checked,
                        })
                      }
                      className="mt-0.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="font-bold text-slate-800 flex items-center justify-between">
                        <span>Display each option on a new line</span>
                        <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.2 rounded">
                          Recommended
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                        Prevents compressed horizontal text by putting each selected option, category, and answer value on its own line under the bold field name.
                      </div>
                    </div>
                  </label>
                </div>
              </div>

              {/* Right Column: Google Chat Interactive Live Preview (6 cols) */}
              <div className="lg:col-span-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-600 uppercase tracking-wider">
                    <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                    Live Google Chat Channel Preview
                  </div>
                  <button
                    type="button"
                    onClick={() => handleTestWebhook(currentDesigningRule)}
                    disabled={testingId === currentDesigningRule.id || !currentDesigningRule.webhookUrl.trim()}
                    className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer shadow-2xs"
                  >
                    <Send className="w-3 h-3" />
                    <span>{testingId === currentDesigningRule.id ? 'Sending...' : 'Test on Real Chat'}</span>
                  </button>
                </div>

                {/* Simulated Google Chat Space Window */}
                <div className="rounded-2xl border border-slate-300 bg-[#f8fafd] shadow-sm overflow-hidden text-slate-900 font-sans">
                  {/* Space Header */}
                  <div className="bg-[#eef2f8] px-4 py-2.5 border-b border-slate-200 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-slate-500 font-semibold text-xs">#</span>
                      <span className="font-bold text-xs text-slate-800">team-alerts</span>
                      <span className="text-[10px] text-slate-400 bg-white px-1.5 py-0.5 rounded border border-slate-200">
                        Google Chat Space
                      </span>
                    </div>
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  </div>

                  {/* Message Stream */}
                  <div className="p-4 space-y-2">
                    <div className="flex items-start gap-3">
                      <img
                        src={getChatIconUrl(currentDesigningRule.messageDesign?.iconEmoji)}
                        alt="Bot avatar"
                        className="w-9 h-9 rounded-full bg-white border border-slate-200 shrink-0 object-cover p-1"
                      />

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1.5">
                          <span className="text-xs font-bold text-slate-900">PeppyForm Alerts</span>
                          <span className="text-[9px] font-semibold bg-slate-200 text-slate-700 px-1 py-0.2 rounded uppercase">
                            BOT
                          </span>
                          <span className="text-[11px] text-slate-400">Today at 1:35 PM</span>
                        </div>

                        {currentDesigningRule.messageDesign?.notifyAll && (
                          <div className="text-xs font-semibold text-blue-600 mb-1.5">@all</div>
                        )}

                        {/* MODE: SIMPLE TEXT PREVIEW */}
                        {currentDesigningRule.messageDesign?.layout === 'simple-text' ? (
                          <div className="bg-white p-3.5 rounded-xl border border-slate-200 text-xs text-slate-800 space-y-1.5 font-mono leading-relaxed">
                            <div className="font-bold text-slate-900">
                              {resolveTemplateTokens(
                                currentDesigningRule.messageDesign?.customTitle ||
                                  `🔔 {form_title}: {selected_value}`,
                                form,
                                mockResponse,
                                currentDesigningRule
                              )}
                            </div>
                            {currentDesigningRule.messageDesign?.introMessage && (
                              <div className="text-slate-600 italic">
                                {currentDesigningRule.messageDesign.introMessage}
                              </div>
                            )}
                            <div className="text-emerald-700 font-bold pt-1">
                              👉 {form.fields[0]?.label || 'Trigger Question'}:
                              {currentDesigningRule.messageDesign?.optionsOnNewLine !== false ? (
                                <div className="pl-3 text-slate-700 font-normal">
                                  ◦ {currentDesigningRule.expectedValue || 'Yes'}
                                </div>
                              ) : (
                                <span className="bg-emerald-50 px-1 rounded ml-1">
                                  {currentDesigningRule.expectedValue || 'Yes'}
                                </span>
                              )}
                            </div>

                            <div className="pt-1.5 border-t border-slate-100 space-y-1">
                              <div className="font-bold text-slate-800 text-[11px]">
                                *Answers Summary:*
                              </div>
                              {form.fields.slice(1, 4).map((f) => {
                                const sampleOptions = f.options && f.options.length > 1
                                  ? f.options.slice(0, 2)
                                  : [f.options?.[0] || 'Sample value'];
                                const isNewLine = currentDesigningRule.messageDesign?.optionsOnNewLine !== false;

                                return (
                                  <div key={f.id} className="text-[11px]">
                                    <span className="font-bold text-slate-900">• {f.label}:</span>
                                    {isNewLine ? (
                                      <div className="pl-3 space-y-0.5 text-slate-700">
                                        {sampleOptions.map((opt, i) => (
                                          <div key={i}>  ◦ {opt}</div>
                                        ))}
                                      </div>
                                    ) : (
                                      <span className="text-slate-700 ml-1">
                                        {sampleOptions.join(', ')}
                                      </span>
                                    )}
                                  </div>
                                );
                              })}
                            </div>

                            <div className="pt-2 text-[10px] text-slate-400 border-t border-slate-100">
                              Submitted at {new Date().toLocaleTimeString()} • PeppyForm
                            </div>
                          </div>
                        ) : (
                          /* MODE: GOOGLE CHAT CARD PREVIEW */
                          <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden max-w-md">
                            <div
                              className="px-4 py-3 border-b border-slate-100"
                              style={{
                                borderLeftWidth: '4px',
                                borderLeftColor:
                                  currentDesigningRule.messageDesign?.accentColor || '#059669',
                              }}
                            >
                              <div className="text-xs font-bold text-slate-900 leading-snug">
                                {resolveTemplateTokens(
                                  currentDesigningRule.messageDesign?.customTitle ||
                                    `🔔 {form_title}: {selected_value}`,
                                  form,
                                  mockResponse,
                                  currentDesigningRule
                                )}
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5">
                                {resolveTemplateTokens(
                                  currentDesigningRule.messageDesign?.subtitle ||
                                    `Trigger: ${currentDesigningRule.name} • {submitted_time}`,
                                  form,
                                  mockResponse,
                                  currentDesigningRule
                                )}
                              </div>
                            </div>

                            <div className="p-4 space-y-3">
                              {currentDesigningRule.messageDesign?.introMessage && (
                                <div className="text-xs font-semibold text-slate-800 bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                                  {currentDesigningRule.messageDesign.introMessage}
                                </div>
                              )}

                              <div className="p-2.5 rounded-lg bg-emerald-50/60 border border-emerald-200/70">
                                <div className="text-[10px] uppercase font-bold text-emerald-800 tracking-wider">
                                  Trigger Question
                                </div>
                                <div className="text-xs font-bold text-slate-900 mt-0.5">
                                  {form.fields.find((f) => f.id === currentDesigningRule.fieldId)
                                    ?.label || 'Do you agree?'}
                                </div>
                                <div className="text-xs font-extrabold mt-1 text-emerald-700 flex items-center gap-1.5">
                                  <span>Selected:</span>
                                  <span
                                    className="px-2 py-0.5 rounded text-white text-[11px]"
                                    style={{
                                      backgroundColor:
                                        currentDesigningRule.messageDesign?.accentColor || '#059669',
                                    }}
                                  >
                                    {currentDesigningRule.expectedValue || 'Yes'}
                                  </span>
                                </div>
                              </div>

                              {currentDesigningRule.messageDesign?.layout !== 'compact' && (
                                <div className="space-y-2 pt-1">
                                  <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center justify-between">
                                    <span>Response Answers</span>
                                    {currentDesigningRule.messageDesign?.optionsOnNewLine !== false ? (
                                      <span className="text-[9px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1 rounded">
                                        Options on new lines
                                      </span>
                                    ) : (
                                      <span className="text-[9px] font-semibold text-slate-500 bg-slate-100 px-1 rounded">
                                        Compressed
                                      </span>
                                    )}
                                  </div>
                                  {form.fields.slice(1, 4).map((f) => {
                                    const sampleOptions = f.options && f.options.length > 1
                                      ? f.options.slice(0, 3)
                                      : [f.options?.[0] || 'Feedback response'];
                                    const isNewLine = currentDesigningRule.messageDesign?.optionsOnNewLine !== false;

                                    if (isNewLine) {
                                      return (
                                        <div
                                          key={f.id}
                                          className="text-xs py-1.5 border-b border-slate-50 space-y-1"
                                        >
                                          <div className="font-bold text-slate-800">
                                            {f.label}:
                                          </div>
                                          <div className="pl-2.5 space-y-0.5 text-slate-700">
                                            {sampleOptions.map((opt, idx) => (
                                              <div key={idx} className="flex items-center gap-1.5 text-[11px]">
                                                <span className="text-emerald-600 font-bold">◦</span>
                                                <span>{opt}</span>
                                              </div>
                                            ))}
                                          </div>
                                        </div>
                                      );
                                    }

                                    return (
                                      <div
                                        key={f.id}
                                        className="flex items-center justify-between text-xs py-1 border-b border-slate-50"
                                      >
                                        <span className="font-bold text-slate-700 truncate">{f.label}:</span>
                                        <span className="text-slate-600 shrink-0">
                                          {sampleOptions.join(', ')}
                                        </span>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}

                              {(currentDesigningRule.messageDesign?.includeAppletLink !== false ||
                                currentDesigningRule.messageDesign?.includeSheetLink !== false) && (
                                <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                                  {currentDesigningRule.messageDesign?.includeAppletLink !== false && (
                                    <button
                                      type="button"
                                      className="flex-1 py-1.5 px-2 bg-slate-100 text-slate-700 rounded-lg text-[11px] font-semibold text-center pointer-events-none"
                                    >
                                      📋 View in PeppyForm
                                    </button>
                                  )}
                                  {currentDesigningRule.messageDesign?.includeSheetLink !== false && (
                                    <button
                                      type="button"
                                      className="flex-1 py-1.5 px-2 bg-emerald-50 text-emerald-800 rounded-lg text-[11px] font-semibold text-center pointer-events-none"
                                    >
                                      📊 Google Sheet
                                    </button>
                                  )}
                                </div>
                              )}

                              <div className="text-[10px] text-slate-400 pt-1 text-center">
                                {currentDesigningRule.messageDesign?.footerText || 'Powered by PeppyForm'}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {testStatus[currentDesigningRule.id] && (
                  <div
                    className={`p-2.5 rounded-xl text-xs flex items-center gap-2 ${
                      testStatus[currentDesigningRule.id].success
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        : 'bg-rose-50 text-rose-800 border border-rose-200'
                    }`}
                  >
                    {testStatus[currentDesigningRule.id].success ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : (
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                    )}
                    <span>{testStatus[currentDesigningRule.id].msg}</span>
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* =================== TAB 1: RULES LIST & CONDITIONS =================== */
            <div className="space-y-4">
              {/* Quick Setup Instructions Dropdown */}
              <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-xl p-3.5 space-y-2">
                <button
                  type="button"
                  onClick={() => setShowInstructions(!showInstructions)}
                  className="w-full flex items-center justify-between text-xs font-semibold text-emerald-900 cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <HelpCircle className="w-4 h-4 text-emerald-600" />
                    <span>How to get your Google Chat Webhook URL (3 quick steps)</span>
                  </div>
                  {showInstructions ? (
                    <ChevronUp className="w-4 h-4 text-emerald-700" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-emerald-700" />
                  )}
                </button>

                {showInstructions && (
                  <div className="pt-2 border-t border-emerald-200/60 text-xs text-emerald-950 space-y-2">
                    <ol className="list-decimal pl-5 space-y-1.5 text-[11px] text-emerald-900 leading-relaxed">
                      <li>
                        Open <strong>Google Chat</strong> and select your team Space (e.g. <em>#leads</em>).
                      </li>
                      <li>
                        Click the <strong>Space Name</strong> dropdown at the top &gt; <strong>Apps &amp; integrations</strong> &gt; <strong>Manage webhooks</strong>.
                      </li>
                      <li>
                        Click <strong>Add Webhook</strong>, give it a name (e.g. <em>PeppyForm Alert</em>), and copy the Webhook URL.
                      </li>
                    </ol>
                  </div>
                )}
              </div>

              {rules.length === 0 ? (
                <div className="text-center py-10 px-4 border-2 border-dashed border-slate-200 rounded-2xl space-y-3">
                  <div className="w-12 h-12 mx-auto rounded-full bg-slate-100 flex items-center justify-center text-slate-400">
                    <Bell className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <h4 className="text-sm font-semibold text-slate-800">
                      No Notification Rules Configured
                    </h4>
                    <p className="text-xs text-slate-500 max-w-sm mx-auto">
                      Add a rule to automatically notify your Google Chat channel whenever someone selects &quot;Yes&quot; or submits a response.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddRule}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold shadow-xs transition-colors cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Create First Alert Rule</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                      Active Alert Rules ({rules.length})
                    </span>
                    <button
                      type="button"
                      onClick={handleAddRule}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:text-emerald-800 hover:bg-emerald-50 px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Another Rule</span>
                    </button>
                  </div>

                  {rules.map((rule) => {
                    const currentField = form.fields.find((f) => f.id === rule.fieldId);
                    const fieldOptions = currentField?.options || [];
                    const status = testStatus[rule.id];
                    const iconEmoji = rule.messageDesign?.iconEmoji || '🔔';

                    return (
                      <div
                        key={rule.id}
                        className={`p-4 rounded-xl border transition-all ${
                          rule.enabled
                            ? 'border-emerald-200 bg-white shadow-xs'
                            : 'border-slate-200 bg-slate-50/60 opacity-75'
                        }`}
                      >
                        {/* Rule Top Row */}
                        <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
                          <div className="flex items-center gap-2.5 flex-1">
                            <span className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-800 text-sm font-bold flex items-center justify-center shrink-0">
                              {iconEmoji}
                            </span>
                            <input
                              type="text"
                              value={rule.name}
                              onChange={(e) => handleUpdateRule(rule.id, { name: e.target.value })}
                              placeholder="Rule Name (e.g. Notify on 'Yes')"
                              className="font-bold text-xs text-slate-800 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-emerald-500 focus:outline-none px-1 py-0.5 w-full"
                            />
                          </div>

                          <div className="flex items-center gap-2">
                            {/* UNMISSABLE CUSTOMIZE MESSAGE BUTTON */}
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedRuleId(rule.id);
                                setActiveTab('designer');
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-gradient-to-r from-indigo-50 to-purple-50 hover:from-indigo-100 hover:to-purple-100 text-indigo-700 border border-indigo-200 rounded-lg text-xs font-bold transition-all cursor-pointer shadow-2xs hover:shadow-xs"
                              title="Customize card appearance, colors, tokens, layout & buttons"
                            >
                              <Palette className="w-3.5 h-3.5 text-indigo-600" />
                              <span>🎨 Customize Webhook Message</span>
                            </button>

                            {/* Enabled Toggle */}
                            <label className="flex items-center gap-1.5 cursor-pointer text-[11px] font-medium text-slate-600">
                              <input
                                type="checkbox"
                                checked={rule.enabled}
                                onChange={(e) =>
                                  handleUpdateRule(rule.id, { enabled: e.target.checked })
                                }
                                className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                              />
                              <span>{rule.enabled ? 'Active' : 'Disabled'}</span>
                            </label>

                            {/* Delete */}
                            <button
                              type="button"
                              onClick={() => handleDeleteRule(rule.id)}
                              className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                              title="Delete Rule"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Trigger Condition Configuration */}
                        <div className="py-3 space-y-3">
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                            <div>
                              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                                When Triggered
                              </label>
                              <select
                                value={rule.triggerCondition}
                                onChange={(e) =>
                                  handleUpdateRule(rule.id, {
                                    triggerCondition: e.target.value as ChatTriggerCondition,
                                  })
                                }
                                className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                              >
                                <option value="equals">Option is Equal To</option>
                                <option value="contains">Answer Contains</option>
                                <option value="not_equals">Option is Not</option>
                                <option value="always">Any Submission (Always)</option>
                              </select>
                            </div>

                            {rule.triggerCondition !== 'always' && (
                              <div>
                                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                                  Target Question
                                </label>
                                <select
                                  value={rule.fieldId || ''}
                                  onChange={(e) => {
                                    const selectedField = form.fields.find(
                                      (f) => f.id === e.target.value
                                    );
                                    handleUpdateRule(rule.id, {
                                      fieldId: e.target.value,
                                      expectedValue: selectedField?.options?.[0] || 'Yes',
                                    });
                                  }}
                                  className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 truncate"
                                >
                                  {form.fields.map((f, i) => (
                                    <option key={f.id} value={f.id}>
                                      Q{i + 1}: {f.label || 'Untitled question'}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            )}

                            {rule.triggerCondition !== 'always' && (
                              <div>
                                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                                  Selected Value
                                </label>
                                <input
                                  type="text"
                                  value={rule.expectedValue || ''}
                                  onChange={(e) =>
                                    handleUpdateRule(rule.id, { expectedValue: e.target.value })
                                  }
                                  placeholder="e.g. Yes"
                                  className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                />
                              </div>
                            )}
                          </div>

                          {rule.triggerCondition !== 'always' && fieldOptions.length > 0 && (
                            <div className="flex items-center gap-1.5 flex-wrap pt-1">
                              <span className="text-[10px] text-slate-400">Quick pick:</span>
                              {fieldOptions.map((opt) => (
                                <button
                                  key={opt}
                                  type="button"
                                  onClick={() => handleUpdateRule(rule.id, { expectedValue: opt })}
                                  className={`text-[11px] px-2 py-0.5 rounded-md border transition-all cursor-pointer ${
                                    rule.expectedValue === opt
                                      ? 'bg-emerald-600 text-white border-emerald-600 font-semibold'
                                      : 'bg-slate-50 hover:bg-slate-100 text-slate-600 border-slate-200'
                                  }`}
                                >
                                  {opt}
                                </button>
                              ))}
                            </div>
                          )}

                          {/* Webhook URL Input & Test Button */}
                          <div>
                            <div className="flex items-center justify-between mb-1">
                              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                                Rule Webhook URL (Space / Channel)
                              </label>
                              {formAlertWebhook && rule.webhookUrl !== formAlertWebhook && (
                                <button
                                  type="button"
                                  onClick={() => handleUpdateRule(rule.id, { webhookUrl: formAlertWebhook })}
                                  className="text-[10px] text-emerald-700 hover:text-emerald-900 font-semibold cursor-pointer underline"
                                >
                                  Use Form Default Webhook
                                </button>
                              )}
                            </div>
                            <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                              <input
                                type="text"
                                value={rule.webhookUrl}
                                onChange={(e) =>
                                  handleUpdateRule(rule.id, { webhookUrl: e.target.value })
                                }
                                placeholder="https://chat.googleapis.com/v1/spaces/.../messages?key=...&token=..."
                                className="flex-1 min-w-[200px] text-xs font-mono bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-2xs"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  handleUpdateRule(rule.id, { webhookUrl: rule.webhookUrl.trim() });
                                  showToast(`Rule "${rule.name}" webhook URL saved!`);
                                }}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-lg text-xs font-bold transition-all cursor-pointer shrink-0 shadow-2xs"
                                title="Save this rule's webhook URL"
                              >
                                <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                                <span>Save Webhook URL</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleTestWebhook(rule)}
                                disabled={testingId === rule.id || !rule.webhookUrl.trim()}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-900 disabled:opacity-50 text-white rounded-lg text-xs font-medium transition-colors cursor-pointer shrink-0"
                              >
                                <Send className="w-3.5 h-3.5" />
                                <span>{testingId === rule.id ? 'Sending...' : 'Test Webhook'}</span>
                              </button>
                            </div>
                          </div>

                          {status && (
                            <div
                              className={`p-2 rounded-lg text-[11px] flex items-center gap-2 animate-in fade-in duration-150 ${
                                status.success
                                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                  : 'bg-rose-50 text-rose-800 border border-rose-200'
                              }`}
                            >
                              {status.success ? (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              ) : (
                                <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                              )}
                              <span className="truncate">{status.msg}</span>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-50/90 border-t border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            {activeTab === 'designer' ? (
              <button
                type="button"
                onClick={() => setActiveTab('rules')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-xl transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Rules Overview</span>
              </button>
            ) : (
              <span className="text-xs text-slate-500">
                {rules.filter((r) => r.enabled).length} active alert rule(s) configured
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold shadow-xs transition-colors cursor-pointer"
          >
            Done &amp; Save Settings
          </button>
        </div>
      </div>
    </div>
  );
};
