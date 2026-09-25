import React, { useState } from 'react';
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
  ExternalLink,
  Sparkles,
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
}) => {
  const [rules, setRules] = useState<ChatNotificationRule[]>(
    () => form.chatNotificationRules || []
  );
  const [activeDesignRuleId, setActiveDesignRuleId] = useState<string | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testStatus, setTestStatus] = useState<Record<string, { success: boolean; msg: string }>>({});
  const [showInstructions, setShowInstructions] = useState(false);

  if (!isOpen) return null;

  const currentDesigningRule = rules.find((r) => r.id === activeDesignRuleId);

  const handleAddRule = () => {
    const firstField = form.fields[0];
    const defaultOption = firstField?.options?.[0] || 'Yes';

    const newRule: ChatNotificationRule = {
      id: `rule_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      name: firstField ? `Alert when "${defaultOption}" is selected` : 'New Submission Alert',
      enabled: true,
      webhookUrl: '',
      triggerCondition: firstField ? 'equals' : 'always',
      fieldId: firstField?.id,
      expectedValue: defaultOption,
      customTitle: `🔔 {form_title}: {selected_value} selected`,
      includeFullSummary: true,
      messageDesign: {
        customTitle: `🔔 {form_title}: {selected_value}`,
        subtitle: `Trigger: ${firstField ? firstField.label : 'Submission'} • {submitted_time}`,
        introMessage: `A new response was submitted with "${defaultOption}" selected.`,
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
    if (activeDesignRuleId === ruleId) {
      setActiveDesignRuleId(null);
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
    setTestStatus((prev) => ({ ...prev, [rule.id]: { success: false, msg: 'Sending designed test card...' } }));

    try {
      const res = await sendTestGoogleChatMessage(rule.webhookUrl, form, rule);
      if (res.success) {
        setTestStatus((prev) => ({
          ...prev,
          [rule.id]: { success: true, msg: 'Designed card delivered to Google Chat!' },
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

  // Helper to insert token into an input
  const insertToken = (ruleId: string, fieldKey: 'customTitle' | 'subtitle' | 'introMessage' | 'footerText', token: string) => {
    const currentVal = currentDesigningRule?.messageDesign?.[fieldKey] || '';
    handleUpdateDesign(ruleId, {
      [fieldKey]: `${currentVal} ${token}`.trim(),
    });
  };

  // Render mock data for the live preview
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
      <div className={`bg-white rounded-2xl w-full border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[92vh] transition-all duration-200 ${
        activeDesignRuleId ? 'max-w-5xl' : 'max-w-2xl'
      }`}>
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/90">
          <div className="flex items-center gap-3">
            {activeDesignRuleId ? (
              <button
                type="button"
                onClick={() => setActiveDesignRuleId(null)}
                className="p-1.5 hover:bg-slate-200 rounded-lg text-slate-600 transition-colors cursor-pointer"
                title="Back to Rules List"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            ) : (
              <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-xs">
                <MessageSquare className="w-5 h-5" />
              </div>
            )}
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-slate-900">
                  {activeDesignRuleId
                    ? `Design Message: "${currentDesigningRule?.name || 'Alert'}"`
                    : 'Google Chat Alerts'}
                </h3>
                <span className="text-[10px] font-semibold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full">
                  {activeDesignRuleId ? 'Message Designer' : 'Webhook'}
                </span>
              </div>
              <p className="text-xs text-slate-500">
                {activeDesignRuleId
                  ? 'Customize the card appearance, title, tags, and buttons sent to your Google Chat space'
                  : 'Receive instant messages in Google Chat whenever someone picks an option like "Yes"'}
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

        {/* Content Body */}
        <div className="p-5 sm:p-6 space-y-6 overflow-y-auto flex-1">
          {/* VIEW 1: MESSAGE DESIGNER (WHEN A RULE IS SELECTED FOR DESIGN) */}
          {activeDesignRuleId && currentDesigningRule ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Column: Design Controls */}
              <div className="lg:col-span-6 space-y-5">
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
                      <span className="flex items-center gap-1 text-slate-700">
                        <AtSign className="w-3 h-3 text-indigo-600" />
                        Ping @all space
                      </span>
                    </label>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: 'card', label: 'Rich Card', desc: 'Full details & widgets' },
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

                {/* 2. Header Icon & Accent Color */}
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
                  <div className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                    <Palette className="w-3.5 h-3.5 text-emerald-600" />
                    Header Icon &amp; Accent Color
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
                      Highlight Accent Color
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

                {/* 4. Intro Message & Questions */}
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
                  <div className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                    <Sliders className="w-3.5 h-3.5 text-emerald-600" />
                    Custom Content &amp; Questions
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                      Custom Intro Note / Instructions
                    </label>
                    <textarea
                      rows={2}
                      value={currentDesigningRule.messageDesign?.introMessage ?? ''}
                      onChange={(e) =>
                        handleUpdateDesign(currentDesigningRule.id, {
                          introMessage: e.target.value,
                        })
                      }
                      placeholder="e.g. A user marked 'Yes'. Please assign a team member to follow up within 30 minutes!"
                      className="w-full text-xs bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none"
                    />
                  </div>

                  {/* Action Buttons toggle */}
                  <div className="space-y-2 pt-1 border-t border-slate-200">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                      Include Action Buttons in Message Card
                    </label>
                    <div className="grid grid-cols-2 gap-2">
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
                </div>
              </div>

              {/* Right Column: Google Chat Interactive Live Preview */}
              <div className="lg:col-span-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-600 uppercase tracking-wider">
                    <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                    Live Google Chat Preview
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

                {/* Mock Google Chat Channel Window */}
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
                      {/* Avatar */}
                      <img
                        src={getChatIconUrl(currentDesigningRule.messageDesign?.iconEmoji)}
                        alt="Bot avatar"
                        className="w-9 h-9 rounded-full bg-white border border-slate-200 shrink-0 object-cover p-1"
                      />

                      <div className="flex-1 min-w-0">
                        {/* Sender info */}
                        <div className="flex items-center gap-2 mb-1.5">
                          <span className="text-xs font-bold text-slate-900">PeppyForm Alerts</span>
                          <span className="text-[9px] font-semibold bg-slate-200 text-slate-700 px-1 py-0.2 rounded uppercase">
                            BOT
                          </span>
                          <span className="text-[11px] text-slate-400">Today at 1:35 PM</span>
                        </div>

                        {/* Optional @all ping */}
                        {currentDesigningRule.messageDesign?.notifyAll && (
                          <div className="text-xs font-semibold text-blue-600 mb-1.5">
                            @all
                          </div>
                        )}

                        {/* MODE: SIMPLE TEXT PREVIEW */}
                        {currentDesigningRule.messageDesign?.layout === 'simple-text' ? (
                          <div className="bg-white p-3.5 rounded-xl border border-slate-200 text-xs text-slate-800 space-y-1 font-mono leading-relaxed">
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
                              👉 {form.fields[0]?.label || 'Trigger Question'}:{' '}
                              <span className="bg-emerald-50 px-1 rounded">
                                {currentDesigningRule.expectedValue || 'Yes'}
                              </span>
                            </div>
                            <div className="pt-2 text-[10px] text-slate-400 border-t border-slate-100">
                              Submitted at {new Date().toLocaleTimeString()} • PeppyForm
                            </div>
                          </div>
                        ) : (
                          /* MODE: GOOGLE CHAT CARD (V2) PREVIEW */
                          <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden max-w-md">
                            {/* Card Header */}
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

                            {/* Card Body */}
                            <div className="p-4 space-y-3">
                              {/* Intro message */}
                              {currentDesigningRule.messageDesign?.introMessage && (
                                <div className="text-xs font-semibold text-slate-800 bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                                  {currentDesigningRule.messageDesign.introMessage}
                                </div>
                              )}

                              {/* Highlighted Trigger Field */}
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

                              {/* Other Form Questions Summary */}
                              {currentDesigningRule.messageDesign?.layout !== 'compact' && (
                                <div className="space-y-1.5 pt-1">
                                  <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                                    Response Answers
                                  </div>
                                  {form.fields.slice(1, 4).map((f) => (
                                    <div
                                      key={f.id}
                                      className="flex items-center justify-between text-xs py-1 border-b border-slate-50"
                                    >
                                      <span className="text-slate-500 truncate">{f.label}:</span>
                                      <span className="font-semibold text-slate-800 shrink-0">
                                        {f.options?.[0] || 'Feedback response'}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              )}

                              {/* Action Buttons */}
                              {(currentDesigningRule.messageDesign?.includeAppletLink !== false ||
                                currentDesigningRule.messageDesign?.includeSheetLink !== false) && (
                                <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                                  {currentDesigningRule.messageDesign?.includeAppletLink !==
                                    false && (
                                    <button
                                      type="button"
                                      className="flex-1 py-1.5 px-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[11px] font-semibold text-center transition-colors pointer-events-none"
                                    >
                                      📋 View in PeppyForm
                                    </button>
                                  )}
                                  {currentDesigningRule.messageDesign?.includeSheetLink !==
                                    false && (
                                    <button
                                      type="button"
                                      className="flex-1 py-1.5 px-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 rounded-lg text-[11px] font-semibold text-center transition-colors pointer-events-none"
                                    >
                                      📊 Google Sheet
                                    </button>
                                  )}
                                </div>
                              )}

                              {/* Footnote */}
                              <div className="text-[10px] text-slate-400 pt-1 text-center">
                                {currentDesigningRule.messageDesign?.footerText ||
                                  'Powered by PeppyForm'}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Status indicator */}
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
            /* VIEW 2: RULES LIST OVERVIEW */
            <>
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
                        Open <strong>Google Chat</strong> and select the Space where you want alerts (e.g. <em>#leads</em> or <em>#general</em>).
                      </li>
                      <li>
                        Click the <strong>Space Name</strong> dropdown at the top &gt; <strong>Apps &amp; integrations</strong> &gt; <strong>Manage webhooks</strong>.
                      </li>
                      <li>
                        Click <strong>Add Webhook</strong>, give it a name (e.g., <em>PeppyForm Alert</em>), and copy the Webhook URL.
                      </li>
                    </ol>
                    <p className="text-[10px] text-emerald-700 font-mono bg-emerald-100/60 p-2 rounded-lg">
                      Example: https://chat.googleapis.com/v1/spaces/AAAA.../messages?key=AIza...&amp;token=...
                    </p>
                  </div>
                )}
              </div>

              {/* Rules List */}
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
                <div className="space-y-4">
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

                  {rules.map((rule, idx) => {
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
                            <span className="w-6 h-6 rounded-lg bg-emerald-100 text-emerald-800 text-xs font-bold flex items-center justify-center shrink-0">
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
                            {/* Design Message Button */}
                            <button
                              type="button"
                              onClick={() => setActiveDesignRuleId(rule.id)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                              title="Customize card appearance, title, layout & buttons"
                            >
                              <Palette className="w-3.5 h-3.5 text-indigo-600" />
                              <span>Design Message</span>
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

                            {/* Delete Rule */}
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
                            {/* Trigger Type */}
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

                            {/* Field Selector (only if not 'always') */}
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

                            {/* Expected Value */}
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

                          {/* Quick Option Pills */}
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
                            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                              Google Chat Webhook URL
                            </label>
                            <div className="flex items-center gap-2">
                              <input
                                type="text"
                                value={rule.webhookUrl}
                                onChange={(e) =>
                                  handleUpdateRule(rule.id, { webhookUrl: e.target.value })
                                }
                                placeholder="https://chat.googleapis.com/v1/spaces/.../messages?key=...&token=..."
                                className="flex-1 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                              />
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

                          {/* Test feedback */}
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
            </>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-50/90 border-t border-slate-100 flex items-center justify-between">
          {activeDesignRuleId ? (
            <button
              type="button"
              onClick={() => setActiveDesignRuleId(null)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-xl transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Rules Overview</span>
            </button>
          ) : (
            <span className="text-xs text-slate-500">
              {rules.filter((r) => r.enabled).length} active alert rule(s)
            </span>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold shadow-xs transition-colors cursor-pointer"
          >
            Done &amp; Save Rules
          </button>
        </div>
      </div>
    </div>
  );
};
