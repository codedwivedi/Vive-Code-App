import React, { useState, useEffect, useMemo } from 'react';
import {
  Clock,
  Send,
  Plus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  X,
  User,
  Sparkles,
  HelpCircle,
  ChevronDown,
  ChevronUp,
  Calendar,
  RotateCcw,
  Check,
  ExternalLink,
  SlidersHorizontal,
  Layers,
  Lock,
  Unlock,
  Copy,
  Palette,
  Edit3,
  Layout,
  AtSign,
  Tag,
  Sliders,
  MessageSquare,
  AlignLeft,
} from 'lucide-react';
import {
  PersonDailyReportSchedule,
  FormDefinition,
  FormResponse,
  FormField,
  DailyReportMessageConfig,
  ChatCardLayout,
} from '../types';
import {
  formatTo12Hour,
  calculateShiftDuration,
  calculateReportTimeFromLogout,
  sendPersonDailyReport,
  sendAllDailyReports,
  parseDateString,
  getTodayDateString,
  getDefaultPersonSchedules,
  getShiftRecordsForPerson,
  getIndividualTeamBreakdown,
  findNameField,
  getIncludedReportFields,
  calculateFieldCategorySummaries,
  interpolateDailyReportTemplate,
} from '../services/dailyReportService';
import { getChatIconUrl } from '../services/googleChatService';
import {
  saveStoredDailySchedules,
  saveStoredDailyAutoDispatch,
  getStoredDailyAutoDispatch,
} from '../utils/storage';

interface DailyReportManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  form: FormDefinition;
  onUpdateForm?: (updated: FormDefinition) => void;
  responses: FormResponse[];
  schedules: PersonDailyReportSchedule[];
  defaultWebhookUrl: string;
  onUpdateSchedules: (
    schedules: PersonDailyReportSchedule[],
    defaultWebhookUrl?: string,
    autoDispatchEnabled?: boolean
  ) => void;
  showToast: (msg: string) => void;
  spreadsheetUrl?: string;
  onOpenMessageDesigner?: () => void;
  initialTab?: 'schedules' | 'designer' | 'fields';
  initialTargetPersonId?: string;
}

const PRESET_ICONS = [
  { emoji: '📋', label: 'Clipboard', desc: 'Daily Summary' },
  { emoji: '⏱️', label: 'Clock', desc: 'Shift Timing' },
  { emoji: '🔔', label: 'Bell', desc: 'General Update' },
  { emoji: '🚨', label: 'Siren', desc: 'Urgent Ops' },
  { emoji: '✅', label: 'Check', desc: 'Completed Tasks' },
  { emoji: '⭐', label: 'Star', desc: 'Featured / Output' },
  { emoji: '🔥', label: 'Fire', desc: 'High Activity' },
  { emoji: '🦆', label: 'Duck', desc: 'Peppy Duck' },
  { emoji: '💼', label: 'Briefcase', desc: 'Business & Ops' },
  { emoji: '💬', label: 'Chat', desc: 'Team Handover' },
  { emoji: '📊', label: 'Bar Chart', desc: 'Metrics Data' },
  { emoji: '🏆', label: 'Trophy', desc: 'Shift Achievement' },
];

const ACCENT_COLORS = [
  { name: 'Emerald', value: '#059669', bgClass: 'bg-emerald-600' },
  { name: 'Indigo', value: '#4f46e5', bgClass: 'bg-indigo-600' },
  { name: 'Rose', value: '#e11d48', bgClass: 'bg-rose-600' },
  { name: 'Amber', value: '#d97706', bgClass: 'bg-amber-600' },
  { name: 'Blue', value: '#2563eb', bgClass: 'bg-blue-600' },
  { name: 'Purple', value: '#7c3aed', bgClass: 'bg-purple-600' },
  { name: 'Slate', value: '#334155', bgClass: 'bg-slate-700' },
  { name: 'Teal', value: '#0d9488', bgClass: 'bg-teal-600' },
];

const DAYS_OF_WEEK = [
  { day: 1, label: 'Mon' },
  { day: 2, label: 'Tue' },
  { day: 3, label: 'Wed' },
  { day: 4, label: 'Thu' },
  { day: 5, label: 'Fri' },
  { day: 6, label: 'Sat' },
  { day: 0, label: 'Sun' },
];

export const DailyReportManagerModal: React.FC<DailyReportManagerModalProps> = ({
  isOpen,
  onClose,
  form,
  onUpdateForm,
  responses,
  schedules,
  defaultWebhookUrl,
  onUpdateSchedules,
  showToast,
  spreadsheetUrl,
  onOpenMessageDesigner,
  initialTab = 'schedules',
  initialTargetPersonId = 'default',
}) => {
  const [personList, setPersonList] = useState<PersonDailyReportSchedule[]>(() => {
    return schedules && schedules.length > 0 ? schedules : getDefaultPersonSchedules();
  });

  const initialWebhook =
    form.dailyReportWebhookUrl ||
    defaultWebhookUrl ||
    (typeof window !== 'undefined' ? localStorage.getItem('peppy_daily_report_webhook') : '') ||
    form.defaultChatWebhookUrl ||
    '';
  const [globalWebhook, setGlobalWebhook] = useState<string>(initialWebhook);

  const [isWebhookLocked, setIsWebhookLocked] = useState<boolean>(() => {
    if (form.dailyReportWebhookLocked !== undefined) {
      return form.dailyReportWebhookLocked;
    }
    const savedLock = typeof window !== 'undefined' ? localStorage.getItem('peppy_daily_report_webhook_locked') : null;
    if (savedLock !== null) return savedLock === 'true';
    return Boolean(initialWebhook && initialWebhook.trim().length > 10);
  });

  const [isEditingWebhook, setIsEditingWebhook] = useState<boolean>(() => {
    return !initialWebhook || initialWebhook.trim().length <= 10;
  });
  const [testingGlobalDaily, setTestingGlobalDaily] = useState<boolean>(false);

  const [activeTab, setActiveTab] = useState<'schedules' | 'designer' | 'fields'>(initialTab);
  const [designerTargetId, setDesignerTargetId] = useState<string>(initialTargetPersonId);
  const [expandedStaffSettingsId, setExpandedStaffSettingsId] = useState<string | null>(null);
  const [activePreviewPersonId, setActivePreviewPersonId] = useState<string | null>(() => {
    return schedules?.[0]?.id || 'person_shashank';
  });
  const [testingPersonId, setTestingPersonId] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<Record<string, { success: boolean; msg: string }>>({});
  const [showShiftGuide, setShowShiftGuide] = useState(false);

  // Master switch for scheduled automated background webhook dispatch
  const [autoDispatchEnabled, setAutoDispatchEnabled] = useState<boolean>(() => {
    if (typeof form.dailyReportAutoDispatchEnabled === 'boolean') {
      return form.dailyReportAutoDispatchEnabled;
    }
    return getStoredDailyAutoDispatch();
  });

  // Designer Studio Webhook Editor state
  const [editingDesignerWebhook, setEditingDesignerWebhook] = useState<boolean>(false);
  const [designerWebhookInput, setDesignerWebhookInput] = useState<string>('');
  const [testingDesignerTarget, setTestingDesignerTarget] = useState<boolean>(false);

  // Selected Report Target Date state (defaults to today's local date YYYY-MM-DD)
  const [selectedReportDate, setSelectedReportDate] = useState<string>(() =>
    getTodayDateString(new Date())
  );
  const [sendingAllReports, setSendingAllReports] = useState<boolean>(false);

  const targetDateObj = useMemo(() => {
    return parseDateString(selectedReportDate);
  }, [selectedReportDate]);

  const todayStr = useMemo(() => getTodayDateString(new Date()), []);
  const yesterdayStr = useMemo(() => {
    const y = new Date();
    y.setDate(y.getDate() - 1);
    return getTodayDateString(y);
  }, []);

  const isTargetDateToday = selectedReportDate === todayStr;
  const isTargetDateYesterday = selectedReportDate === yesterdayStr;

  const formattedSelectedDate = useMemo(() => {
    return targetDateObj.toLocaleDateString(undefined, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }, [targetDateObj]);

  const shortSelectedDate = useMemo(() => {
    return targetDateObj.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
    });
  }, [targetDateObj]);

  const selectedDateLabel = isTargetDateToday
    ? 'Today'
    : isTargetDateYesterday
    ? 'Yesterday'
    : shortSelectedDate;

  // List of distinct dates that have responses recorded in this form
  const availableResponseDates = useMemo(() => {
    const dateCounts: Record<string, number> = {};
    responses.forEach((r) => {
      try {
        const dStr = getTodayDateString(new Date(r.submittedAt));
        dateCounts[dStr] = (dateCounts[dStr] || 0) + 1;
      } catch {}
    });
    return dateCounts;
  }, [responses]);

  const totalRecordsOnSelectedDate = availableResponseDates[selectedReportDate] || 0;

  // Sorted list of dates that have recorded submissions (descending)
  const recordedDateEntries = useMemo(() => {
    return Object.entries(availableResponseDates).sort((a, b) => b[0].localeCompare(a[0]));
  }, [availableResponseDates]);

  // Sync tab, target, and schedules when modal opens or initial props change
  useEffect(() => {
    if (isOpen) {
      if (initialTab) {
        setActiveTab(initialTab);
      }
      if (initialTargetPersonId) {
        setDesignerTargetId(initialTargetPersonId);
        if (initialTargetPersonId !== 'default') {
          setActivePreviewPersonId(initialTargetPersonId);
        }
      }
      if (schedules && schedules.length > 0) {
        setPersonList(schedules);
      }
      if (typeof form.dailyReportAutoDispatchEnabled === 'boolean') {
        setAutoDispatchEnabled(form.dailyReportAutoDispatchEnabled);
      }
    }
  }, [isOpen, initialTab, initialTargetPersonId, schedules, form.dailyReportAutoDispatchEnabled]);

  if (!isOpen) return null;

  const nameField = findNameField(form);

  const handleSaveDailyWebhook = () => {
    const trimmed = globalWebhook.trim();
    if (!trimmed) {
      showToast('Please enter a Google Chat webhook URL.');
      return;
    }
    if (!trimmed.startsWith('https://chat.googleapis.com/')) {
      showToast('Warning: Google Chat webhook URLs typically start with https://chat.googleapis.com/');
    }
    setIsWebhookLocked(true);
    setIsEditingWebhook(false);
    if (typeof window !== 'undefined') {
      localStorage.setItem('peppy_daily_report_webhook_locked', 'true');
      localStorage.setItem('peppy_daily_report_webhook', trimmed);
    }
    handleSave(personList, trimmed);
    if (onUpdateForm) {
      onUpdateForm({
        ...form,
        dailyReportWebhookUrl: trimmed,
        dailyReportWebhookLocked: true,
        updatedAt: new Date().toISOString(),
      });
    }
    showToast('💾 Daily Report Google Chat Webhook saved successfully!');
  };

  const handleStartEditDailyWebhook = () => {
    setIsEditingWebhook(true);
    setIsWebhookLocked(false);
  };

  const handleCancelEditDailyWebhook = () => {
    setGlobalWebhook(initialWebhook);
    setIsEditingWebhook(false);
    setIsWebhookLocked(Boolean(initialWebhook && initialWebhook.trim().length > 10));
  };

  const handleTestGlobalDailyWebhook = async () => {
    const targetUrl = globalWebhook.trim();
    if (!targetUrl) {
      showToast('Please enter and save a Webhook URL first.');
      return;
    }
    setTestingGlobalDaily(true);
    try {
      const samplePerson = personList[0] || getDefaultPersonSchedules()[0];
      const res = await sendPersonDailyReport(
        samplePerson,
        form,
        responses,
        targetUrl,
        spreadsheetUrl,
        targetDateObj
      );
      if (res.success) {
        showToast(`✅ Daily Report for ${selectedDateLabel} (${formattedSelectedDate}) delivered to Google Chat!`);
      } else {
        showToast(res.error || 'Failed to deliver test message.');
      }
    } catch (e: any) {
      showToast(e?.message || 'Error sending test message.');
    } finally {
      setTestingGlobalDaily(false);
    }
  };

  const targetPerson = designerTargetId !== 'default' ? personList.find((p) => p.id === designerTargetId) || null : null;

  const defaultDailyConfig: DailyReportMessageConfig = {
    cardTitleTemplate: '📋 Daily Shift Summary: {name}',
    subtitleTemplate: 'Shift: {login_time} – {logout_time} • Sent: {report_time} (15m post-logout)',
    introText: '',
    footerText: '',
    headerColor: 'emerald',
    accentColor: '#059669',
    layout: 'card',
    iconEmoji: '📋',
    notifyAll: false,
    optionsOnNewLine: true,
    includeOutputMetric: true,
    includeCategoryBreakdown: true,
    includeFieldCompletion: true,
    includeShiftTiming: true,
    includeActionButtons: true,
    includeAppletLink: true,
    includeSheetLink: true,
    customButtonLabel: '📋 Open PeppyForm',
  };

  const messageConfig: DailyReportMessageConfig = {
    ...defaultDailyConfig,
    ...(form.dailyReportMessageConfig || {}),
  };

  const activeDesigningConfig: DailyReportMessageConfig = {
    ...defaultDailyConfig,
    ...(form.dailyReportMessageConfig || {}),
    ...(targetPerson?.customMessageConfig || {}),
  };

  const handleUpdateMessageConfig = (partial: Partial<DailyReportMessageConfig>) => {
    const nextConfig: DailyReportMessageConfig = {
      ...messageConfig,
      ...partial,
    };
    if (onUpdateForm) {
      onUpdateForm({
        ...form,
        dailyReportMessageConfig: nextConfig,
        updatedAt: new Date().toISOString(),
      });
    }
  };

  const handleUpdateActiveDesign = (partial: Partial<DailyReportMessageConfig>) => {
    if (designerTargetId === 'default' || !targetPerson) {
      handleUpdateMessageConfig(partial);
    } else {
      const updatedCustom: DailyReportMessageConfig = {
        ...defaultDailyConfig,
        ...(form.dailyReportMessageConfig || {}),
        ...(targetPerson.customMessageConfig || {}),
        ...partial,
      };
      handleUpdatePerson(targetPerson.id, { customMessageConfig: updatedCustom });
    }
  };

  const insertDesignerToken = (fieldKey: 'cardTitleTemplate' | 'subtitleTemplate', token: string) => {
    const currentVal =
      activeDesigningConfig[fieldKey] ||
      (fieldKey === 'cardTitleTemplate'
        ? '📋 Daily Shift Summary: {name}'
        : 'Shift: {login_time} – {logout_time} • Sent: {report_time}');
    handleUpdateActiveDesign({
      [fieldKey]: `${currentVal} ${token}`,
    });
    showToast(`Inserted token ${token}`);
  };

  const handleResetActiveDesignToFactory = () => {
    handleUpdateActiveDesign(defaultDailyConfig);
    showToast('Reset message design to standard layout');
  };

  const handleRevertTargetToGlobal = () => {
    if (targetPerson) {
      handleUpdatePerson(targetPerson.id, { customMessageConfig: undefined });
      showToast(`Reverted ${targetPerson.name}'s design to default team template`);
    }
  };

  const handleApplyCurrentDesignToAll = () => {
    const unifiedDesign = { ...activeDesigningConfig };
    if (onUpdateForm) {
      onUpdateForm({
        ...form,
        dailyReportMessageConfig: unifiedDesign,
        updatedAt: new Date().toISOString(),
      });
    }
    const updatedList = personList.map((p) => ({
      ...p,
      customMessageConfig: undefined,
    }));
    handleSave(updatedList);
    showToast('Applied this design template to ALL staff shift reports!');
  };

  const handleTestDesignerReport = async () => {
    const target =
      designerTargetId === 'default'
        ? personList[0] || getDefaultPersonSchedules()[0]
        : personList.find((p) => p.id === designerTargetId) || personList[0];
    if (!target) return;
    const webhook = target.customWebhookUrl?.trim() || globalWebhook.trim();
    if (!webhook) {
      showToast('Please configure a Google Chat Webhook URL first.');
      return;
    }
    setTestingDesignerTarget(true);
    try {
      const res = await sendPersonDailyReport(
        target,
        form,
        responses,
        webhook,
        spreadsheetUrl,
        targetDateObj
      );
      if (res.success) {
        showToast(`Delivered ${target.name}'s daily report for ${selectedDateLabel} (${formattedSelectedDate}) to Google Chat!`);
      } else {
        showToast(res.error || 'Failed to dispatch test report.');
      }
    } catch (err: any) {
      showToast(err?.message || 'Error sending test report.');
    } finally {
      setTestingDesignerTarget(false);
    }
  };

  // Field selection logic for Daily Reports
  const currentIncludedFieldIds: string[] =
    form.dailyReportIncludedFieldIds !== undefined
      ? form.dailyReportIncludedFieldIds
      : form.fields.filter((f) => f.id !== nameField?.id).map((f) => f.id);

  const selectedReportFields: FormField[] = getIncludedReportFields(
    form,
    activePreviewPersonId ? personList.find((p) => p.id === activePreviewPersonId) : undefined
  );

  const handleToggleField = (fieldId: string) => {
    const isCurrentlyIncluded = currentIncludedFieldIds.includes(fieldId);
    const nextIds = isCurrentlyIncluded
      ? currentIncludedFieldIds.filter((id) => id !== fieldId)
      : [...currentIncludedFieldIds, fieldId];

    if (onUpdateForm) {
      onUpdateForm({
        ...form,
        dailyReportIncludedFieldIds: nextIds,
        updatedAt: new Date().toISOString(),
      });
    }
    showToast(isCurrentlyIncluded ? 'Field removed from daily report' : 'Field added to daily report');
  };

  const handleSelectAllFields = () => {
    const allIds = form.fields.map((f) => f.id);
    if (onUpdateForm) {
      onUpdateForm({
        ...form,
        dailyReportIncludedFieldIds: allIds,
        updatedAt: new Date().toISOString(),
      });
    }
    showToast('All fields selected for daily report');
  };

  const handleSelectNonNameFields = () => {
    const nonNameIds = form.fields.filter((f) => f.id !== nameField?.id).map((f) => f.id);
    if (onUpdateForm) {
      onUpdateForm({
        ...form,
        dailyReportIncludedFieldIds: nonNameIds,
        updatedAt: new Date().toISOString(),
      });
    }
    showToast('Selected all data fields (excluding Submitter Name)');
  };

  const handleSave = (
    updated: PersonDailyReportSchedule[],
    webhook?: string,
    autoDispatch?: boolean
  ) => {
    setPersonList(updated);
    const targetWebhook = webhook !== undefined ? webhook : globalWebhook;
    const finalAutoDispatch =
      autoDispatch !== undefined ? autoDispatch : autoDispatchEnabled;
    saveStoredDailySchedules(updated);
    saveStoredDailyAutoDispatch(finalAutoDispatch);
    onUpdateSchedules(updated, targetWebhook, finalAutoDispatch);
  };

  const handleToggleAutoDispatch = (enabled: boolean) => {
    setAutoDispatchEnabled(enabled);
    saveStoredDailyAutoDispatch(enabled);
    handleSave(personList, globalWebhook, enabled);
    if (onUpdateForm) {
      onUpdateForm({
        ...form,
        dailyReportAutoDispatchEnabled: enabled,
        updatedAt: new Date().toISOString(),
      });
    }
    showToast(
      enabled
        ? '🟢 Automatic Scheduled Dispatch is now ENABLED! Webhooks will automatically fire to Google Chat when Report Sent timing is reached.'
        : '⏸ Automatic Scheduled Dispatch is now DISABLED! Webhooks will NOT fire automatically at Report Sent timing. You have complete manual control.'
    );
  };

  const handleUpdatePerson = (id: string, partial: Partial<PersonDailyReportSchedule>) => {
    const updated = personList.map((p) => {
      if (p.id !== id) return p;
      const merged = { ...p, ...partial };

      // If user is editing reportTime directly, turn off autoCalculateReportTime
      if (partial.reportTime) {
        merged.autoCalculateReportTime = false;
      }

      // Only auto-calculate report time when logoutTime is valid format and autoCalculateReportTime is explicitly true
      if (
        partial.logoutTime &&
        /^\d{1,2}:\d{2}$/.test(partial.logoutTime) &&
        merged.autoCalculateReportTime === true
      ) {
        merged.reportTime = calculateReportTimeFromLogout(
          partial.logoutTime,
          merged.bufferMinutesAfterLogout || 15
        );
      }
      return merged;
    });

    handleSave(updated);
  };

  const handleSaveAllSchedules = () => {
    handleSave(personList);
    showToast('💾 Shift schedules & timings saved successfully!');
  };

  const handleAddPerson = () => {
    const nextNum = personList.length + 1;
    const newPerson: PersonDailyReportSchedule = {
      id: `person_${Date.now()}`,
      name: `Team Member ${nextNum}`,
      role: 'Operations & Records',
      optIn: true,
      loginTime: '10:00',
      logoutTime: '19:00',
      reportTime: '19:15',
      bufferMinutesAfterLogout: 15,
      autoCalculateReportTime: true,
      daysOfWeek: [1, 2, 3, 4, 5],
      createdAt: new Date().toISOString(),
    };
    const updated = [...personList, newPerson];
    handleSave(updated);
    setActivePreviewPersonId(newPerson.id);
    showToast(`Added ${newPerson.name}`);
  };

  const handleDeletePerson = (id: string) => {
    if (personList.length <= 1) {
      showToast('At least one team member schedule must be maintained.');
      return;
    }
    const updated = personList.filter((p) => p.id !== id);
    handleSave(updated);
    if (activePreviewPersonId === id) {
      setActivePreviewPersonId(updated[0]?.id || null);
    }
    if (designerTargetId === id) {
      setDesignerTargetId('default');
    }
    showToast('Person removed from schedule.');
  };

  const handleResetToDefaultTeam = () => {
    const defaults = getDefaultPersonSchedules();
    handleSave(defaults);
    setActivePreviewPersonId(defaults[0]?.id || null);
    setDesignerTargetId('default');
    showToast('Reset team to Shashank, Samriddhi, and Tanya');
  };

  const handleSendTestReport = async (person: PersonDailyReportSchedule) => {
    const targetWebhook = person.customWebhookUrl?.trim() || globalWebhook?.trim();
    if (!targetWebhook) {
      showToast('Please configure a Google Chat Webhook URL first.');
      return;
    }

    setTestingPersonId(person.id);
    setTestResult((prev) => ({
      ...prev,
      [person.id]: { success: false, msg: `Sending report for ${selectedDateLabel}...` },
    }));

    try {
      const res = await sendPersonDailyReport(
        person,
        form,
        responses,
        targetWebhook,
        spreadsheetUrl,
        targetDateObj
      );
      if (res.success) {
        setTestResult((prev) => ({
          ...prev,
          [person.id]: {
            success: true,
            msg: `Delivered ${selectedDateLabel} report to Google Chat at ${new Date().toLocaleTimeString()}!`,
          },
        }));
        showToast(`✅ Daily Shift Report for ${person.name} (${selectedDateLabel}) delivered to Google Chat!`);
      } else {
        setTestResult((prev) => ({
          ...prev,
          [person.id]: { success: false, msg: res.error || 'Delivery failed.' },
        }));
        showToast(res.error || 'Failed to send report.');
      }
    } catch (e: any) {
      setTestResult((prev) => ({
        ...prev,
        [person.id]: { success: false, msg: e?.message || 'Error occurred.' },
      }));
      showToast('Failed to send test daily report.');
    } finally {
      setTestingPersonId(null);
    }
  };

  const handleSendAllDailyReports = async () => {
    const targetWebhook = globalWebhook.trim();
    if (!targetWebhook) {
      showToast('Please configure and save a Daily Report Webhook URL first.');
      return;
    }
    const optedIn = personList.filter((p) => p.optIn !== false);
    if (optedIn.length === 0) {
      showToast('No team members are currently opted in for daily reports.');
      return;
    }
    setSendingAllReports(true);
    try {
      const res = await sendAllDailyReports(
        personList,
        form,
        responses,
        targetWebhook,
        spreadsheetUrl,
        targetDateObj
      );
      if (res.successCount > 0) {
        showToast(
          `🚀 Dispatched ${res.successCount} shift report(s) for ${selectedDateLabel} (${formattedSelectedDate}) to Google Chat!`
        );
        const updated = { ...testResult };
        optedIn.forEach((p) => {
          updated[p.id] = {
            success: true,
            msg: `Delivered ${selectedDateLabel} report to Google Chat at ${new Date().toLocaleTimeString()}!`,
          };
        });
        setTestResult(updated);
      } else {
        showToast(
          `Failed to dispatch reports: ${res.errors.join('; ') || 'Check webhook URL'}`
        );
      }
    } catch (err: any) {
      showToast(err?.message || 'Error dispatching daily reports.');
    } finally {
      setSendingAllReports(false);
    }
  };

  // Preview data helpers
  const teamBreakdown = getIndividualTeamBreakdown(responses, personList, form, targetDateObj);
  const activePerson =
    (activeTab === 'designer' && targetPerson)
      ? targetPerson
      : personList.find((p) => p.id === activePreviewPersonId) || personList[0];

  const activeShiftData = activePerson
    ? getShiftRecordsForPerson(responses, activePerson, form, targetDateObj)
    : null;

  const currentPreviewTarget = activePerson || personList[0];
  const currentPreviewShiftData = activeShiftData;

  const previewTemplateVars = {
    name: currentPreviewTarget?.name || 'Staff Member',
    role: currentPreviewTarget?.role || 'Staff Member',
    form_title: form.title,
    login_time: currentPreviewTarget ? formatTo12Hour(currentPreviewTarget.loginTime) : '10:00 AM',
    logout_time: currentPreviewTarget ? formatTo12Hour(currentPreviewTarget.logoutTime) : '7:00 PM',
    report_time: currentPreviewTarget ? formatTo12Hour(currentPreviewTarget.reportTime) : '7:15 PM',
    shift_duration: currentPreviewTarget ? calculateShiftDuration(currentPreviewTarget.loginTime, currentPreviewTarget.logoutTime) : '9h 0m',
    record_count: currentPreviewShiftData?.recordCount || 0,
    date: formattedSelectedDate,
  };

  const previewTitle = interpolateDailyReportTemplate(
    activeDesigningConfig.cardTitleTemplate || '📋 Daily Shift Summary: {name}',
    previewTemplateVars
  );
  const previewSubtitle = interpolateDailyReportTemplate(
    activeDesigningConfig.subtitleTemplate ||
      'Shift: {login_time} – {logout_time} • Sent: {report_time}',
    previewTemplateVars
  );
  const previewIntro = activeDesigningConfig.introText?.trim()
    ? interpolateDailyReportTemplate(activeDesigningConfig.introText, previewTemplateVars)
    : null;
  const previewFooter = activeDesigningConfig.footerText?.trim()
    ? interpolateDailyReportTemplate(activeDesigningConfig.footerText, previewTemplateVars)
    : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl w-full max-w-5xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-emerald-50/90 via-teal-50/40 to-slate-50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-xs">
              <Calendar className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-slate-900">
                  Individual Daily Reports (Shift Based)
                </h3>
                <span className="text-[10px] font-semibold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full border border-emerald-200">
                  15m Post-Logout
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Automated shift reports sent 15 minutes after logout, showing only records entered by each person.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {onOpenMessageDesigner && (
              <button
                type="button"
                onClick={onOpenMessageDesigner}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-lg text-xs font-semibold transition-colors cursor-pointer shadow-2xs"
                title="Switch to Google Chat Instant Alerts & Webhook Studio"
              >
                <MessageSquare className="w-3.5 h-3.5 text-indigo-600" />
                <span>Switch to Instant Alerts Webhook</span>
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

        {/* Tab Navigation Bar: Schedules vs Message Designer vs Field Selection */}
        <div className="px-5 pt-3 border-b border-slate-200/80 bg-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('schedules')}
              className={`flex items-center gap-2 px-3.5 py-2 text-xs font-bold border-b-2 transition-all cursor-pointer ${
                activeTab === 'schedules'
                  ? 'border-emerald-600 text-emerald-700 bg-emerald-50/40 rounded-t-lg'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Calendar className="w-3.5 h-3.5 text-emerald-600" />
              <span>1. Staff Shift Schedules &amp; Webhooks ({personList.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('designer')}
              className={`flex items-center gap-2 px-3.5 py-2 text-xs font-bold border-b-2 transition-all cursor-pointer ${
                activeTab === 'designer'
                  ? 'border-indigo-600 text-indigo-700 bg-indigo-50/40 rounded-t-lg'
                  : 'border-transparent text-slate-500 hover:text-indigo-600'
              }`}
            >
              <Palette className="w-3.5 h-3.5 text-indigo-600" />
              <span className="flex items-center gap-1.5">
                <span>2. Message Designer Studio</span>
                <span className="px-1.5 py-0.2 bg-indigo-100 text-indigo-800 text-[10px] rounded-full font-bold">
                  Google Chat Design
                </span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('fields')}
              className={`flex items-center gap-2 px-3.5 py-2 text-xs font-bold border-b-2 transition-all cursor-pointer ${
                activeTab === 'fields'
                  ? 'border-teal-600 text-teal-700 bg-teal-50/40 rounded-t-lg'
                  : 'border-transparent text-slate-500 hover:text-teal-700'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-teal-600" />
              <span>3. Included Fields ({currentIncludedFieldIds.length})</span>
            </button>
          </div>
        </div>

        {/* ===================== REPORT TARGET DATE & BATCH DISPATCH BAR ===================== */}
        <div className="px-5 py-3 bg-gradient-to-r from-emerald-50/80 via-teal-50/50 to-slate-50 border-b border-emerald-200/80 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-2xs">
                <Calendar className="w-4 h-4" />
              </div>
              <div>
                <span className="text-xs font-bold text-slate-800 block">
                  Report Target Date:
                </span>
                <span className="text-[11px] text-emerald-800 font-semibold">
                  {formattedSelectedDate} ({selectedDateLabel})
                </span>
              </div>
            </div>

            {/* Date Picker Input & Presets */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <input
                type="date"
                value={selectedReportDate}
                onChange={(e) => {
                  if (e.target.value) {
                    setSelectedReportDate(e.target.value);
                  }
                }}
                className="text-xs font-semibold bg-white border border-emerald-300 rounded-lg px-2.5 py-1.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 shadow-2xs cursor-pointer"
                title="Select a specific date to generate or send reports for"
              />

              <button
                type="button"
                onClick={() => setSelectedReportDate(todayStr)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  isTargetDateToday
                    ? 'bg-emerald-600 text-white shadow-2xs'
                    : 'bg-white hover:bg-emerald-50 text-slate-700 border border-slate-200 hover:border-emerald-300'
                }`}
              >
                Today
              </button>

              <button
                type="button"
                onClick={() => setSelectedReportDate(yesterdayStr)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  isTargetDateYesterday
                    ? 'bg-emerald-600 text-white shadow-2xs'
                    : 'bg-white hover:bg-emerald-50 text-slate-700 border border-slate-200 hover:border-emerald-300'
                }`}
              >
                Yesterday
              </button>

              {/* Quick chips for dates that have submissions recorded */}
              {recordedDateEntries.length > 0 && (
                <div className="flex items-center gap-1 ml-1 flex-wrap">
                  <span className="text-[10px] text-slate-400 font-medium hidden lg:inline">Dates with data:</span>
                  {recordedDateEntries.slice(0, 4).map(([dStr, count]) => {
                    const isSelected = selectedReportDate === dStr;
                    return (
                      <button
                        key={dStr}
                        type="button"
                        onClick={() => setSelectedReportDate(dStr)}
                        className={`text-[10px] font-semibold px-2 py-1 rounded-md transition-all cursor-pointer border ${
                          isSelected
                            ? 'bg-emerald-100 text-emerald-900 border-emerald-400 font-bold'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                        }`}
                        title={`Generate shift report for ${dStr} (${count} submission${count === 1 ? '' : 's'})`}
                      >
                        {dStr} ({count})
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Submissions count & Send All Action */}
          <div className="flex items-center gap-2.5 shrink-0 self-end sm:self-auto">
            <div className="text-right hidden sm:block">
              <span className="text-[10px] uppercase font-bold text-slate-400 block">
                Submissions on this Date
              </span>
              <span className="text-xs font-extrabold text-slate-800">
                {totalRecordsOnSelectedDate} record{totalRecordsOnSelectedDate === 1 ? '' : 's'}
              </span>
            </div>

            <button
              type="button"
              onClick={handleSendAllDailyReports}
              disabled={sendingAllReports || !globalWebhook}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-all cursor-pointer shadow-xs hover:shadow-sm"
              title={`Dispatch daily shift reports for all opted-in staff for ${selectedDateLabel}`}
            >
              <Send className="w-3.5 h-3.5" />
              <span>
                {sendingAllReports ? 'Dispatching...' : `Send All Reports (${selectedDateLabel})`}
              </span>
            </button>
          </div>
        </div>

        {/* ===================== TAB 1 ONLY: METRICS & GLOBAL WEBHOOK BAR ===================== */}
        {activeTab === 'schedules' && (
          <>
            {/* Master Scheduled Auto-Dispatch Control Banner */}
            <div
              className={`p-4 border-b transition-all ${
                autoDispatchEnabled
                  ? 'bg-gradient-to-r from-emerald-50 via-teal-50 to-white border-emerald-200 shadow-2xs'
                  : 'bg-gradient-to-r from-amber-50/70 via-slate-50 to-white border-amber-200/70'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 shadow-2xs transition-colors ${
                      autoDispatchEnabled
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    <Clock className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="text-xs font-bold text-slate-900">
                        Automatic Scheduled Webhook Dispatch
                      </h4>
                      {autoDispatchEnabled ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-300">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
                          <span>AUTO-DISPATCH ACTIVE</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-200 text-slate-700 border border-slate-300">
                          <span className="w-1.5 h-1.5 rounded-full bg-slate-500" />
                          <span>MANUAL ON-DEMAND ONLY (PAUSED)</span>
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                      {autoDispatchEnabled ? (
                        <span>
                          <strong>Automatic background dispatch is active:</strong> When the clock strikes each person&apos;s scheduled <strong>Report Sent (+15m)</strong> time, their shift report will automatically be sent to Google Chat.
                        </span>
                      ) : (
                        <span>
                          <strong>Automatic background dispatch is disabled:</strong> Webhooks will <strong>NOT</strong> be sent automatically when the clock reaches Report Sent timing. You have complete control to send reports manually anytime using the <strong>Send All Reports</strong> or individual <strong>Send Report</strong> buttons.
                        </span>
                      )}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0 self-end sm:self-center bg-white p-2 rounded-xl border border-slate-200 shadow-2xs">
                  <span className="text-xs font-bold text-slate-800">
                    {autoDispatchEnabled ? 'Auto-Dispatch ON' : 'Auto-Dispatch OFF'}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleToggleAutoDispatch(!autoDispatchEnabled)}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-emerald-500 ${
                      autoDispatchEnabled ? 'bg-emerald-600' : 'bg-slate-300'
                    }`}
                    role="switch"
                    aria-checked={autoDispatchEnabled}
                    title={
                      autoDispatchEnabled
                        ? 'Click to disable automatic scheduled dispatch (switch to manual on-demand)'
                        : 'Click to enable automatic scheduled dispatch'
                    }
                  >
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                        autoDispatchEnabled ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              </div>
            </div>

            {/* 1. DISTINCT INDIVIDUAL METRICS BAR */}
            <div className="p-4 bg-emerald-50/60 border-b border-emerald-100/80">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-emerald-600" />
                  <span className="text-xs font-bold text-emerald-950 uppercase tracking-wider">
                    Individual Records Entered on {formattedSelectedDate} ({selectedDateLabel})
                  </span>
                </div>
                <span className="text-[11px] text-emerald-800 font-medium">
                  Tracking field: <strong>{nameField?.label || 'Name'}</strong>
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {teamBreakdown.map((item) => (
                  <div
                    key={item.person.id}
                    onClick={() => setActivePreviewPersonId(item.person.id)}
                    className={`p-3 rounded-xl border transition-all cursor-pointer ${
                      activePreviewPersonId === item.person.id
                        ? 'bg-white border-emerald-500 shadow-sm ring-2 ring-emerald-500/20'
                        : 'bg-white/80 border-emerald-200/70 hover:bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-xs text-slate-900 flex items-center gap-1.5">
                        <User className="w-3.5 h-3.5 text-emerald-600" />
                        <span>{item.name}</span>
                      </span>
                      <span className="text-sm font-extrabold text-emerald-700 bg-emerald-100/80 px-2 py-0.5 rounded-lg">
                        {item.recordCount} record{item.recordCount === 1 ? '' : 's'}
                      </span>
                    </div>
                    <div className="mt-1.5 text-[11px] text-slate-500 flex items-center justify-between">
                      <span>Shift: {item.login12} – {item.logout12}</span>
                      <span className="text-emerald-700 font-semibold">Report at {item.report12}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Webhook URL (with Lock/Save protection) & Actions Controls */}
            <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200/80 space-y-2">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
                <div className="flex-1 flex flex-col sm:flex-row sm:items-center gap-2.5">
                  <div className="flex items-center gap-1.5 shrink-0">
                    {isEditingWebhook ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-blue-100 text-blue-800 text-[11px] font-bold border border-blue-200">
                        <Edit3 className="w-3 h-3 text-blue-600" />
                        <span>Editing Webhook</span>
                      </span>
                    ) : globalWebhook ? (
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
                    <span className="font-bold text-slate-800">Daily Report Webhook URL:</span>
                  </div>

                  {/* Editable Input vs Saved Display */}
                  {isEditingWebhook ? (
                    <div className="flex-1 flex items-center gap-2 min-w-0 flex-wrap sm:flex-nowrap">
                      <input
                        type="text"
                        value={globalWebhook}
                        onChange={(e) => setGlobalWebhook(e.target.value)}
                        placeholder="https://chat.googleapis.com/v1/spaces/.../messages?key=...&token=..."
                        autoFocus
                        className="flex-1 min-w-[240px] bg-white border-2 border-emerald-500 rounded-lg px-3 py-1.5 text-slate-900 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/20 shadow-xs"
                      />
                      <button
                        type="button"
                        onClick={handleSaveDailyWebhook}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 rounded-lg transition-all cursor-pointer shrink-0 shadow-xs hover:shadow-sm"
                        title="Save this webhook URL permanently"
                      >
                        <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                        <span>Save Webhook URL</span>
                      </button>
                      {globalWebhook && (
                        <button
                          type="button"
                          onClick={handleTestGlobalDailyWebhook}
                          disabled={testingGlobalDaily}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors cursor-pointer shrink-0 shadow-2xs"
                          title="Test sending a daily report to this webhook right now"
                        >
                          <Send className="w-3 h-3 text-indigo-600" />
                          <span>{testingGlobalDaily ? 'Testing...' : 'Test'}</span>
                        </button>
                      )}
                      {initialWebhook && (
                        <button
                          type="button"
                          onClick={handleCancelEditDailyWebhook}
                          className="px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors cursor-pointer shrink-0"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="flex-1 flex items-center gap-2 min-w-0 flex-wrap sm:flex-nowrap">
                      <div className="flex-1 bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-slate-700 font-mono text-xs truncate select-all shadow-2xs">
                        {globalWebhook ? (
                          globalWebhook
                        ) : (
                          <span className="text-slate-400 italic">No webhook configured. Click Edit Webhook URL to add.</span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={handleStartEditDailyWebhook}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-indigo-700 hover:text-indigo-900 bg-indigo-50 hover:bg-indigo-100 active:bg-indigo-200 border border-indigo-200 rounded-lg transition-all cursor-pointer shrink-0 shadow-2xs hover:shadow-xs"
                        title="Click to edit, change, or replace this webhook URL"
                      >
                        <Edit3 className="w-3.5 h-3.5 text-indigo-600" />
                        <span>Edit Webhook URL</span>
                      </button>

                      {globalWebhook && (
                        <>
                          <button
                            type="button"
                            onClick={handleTestGlobalDailyWebhook}
                            disabled={testingGlobalDaily}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors cursor-pointer shrink-0 shadow-2xs"
                            title="Send a live test report to Google Chat"
                          >
                            <Send className="w-3 h-3 text-emerald-600" />
                            <span>{testingGlobalDaily ? 'Testing...' : 'Test Webhook'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(globalWebhook);
                              showToast('Daily Report Webhook copied to clipboard');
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

                <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
                  <button
                    type="button"
                    onClick={() => {
                      setDesignerTargetId('default');
                      setActiveTab('designer');
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 px-3 py-1.5 rounded-lg transition-colors cursor-pointer shadow-2xs"
                  >
                    <Palette className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Open Message Designer</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowShiftGuide(!showShiftGuide)}
                    className="inline-flex items-center gap-1 text-[11px] text-emerald-700 hover:text-emerald-900 font-medium cursor-pointer"
                  >
                    <HelpCircle className="w-3.5 h-3.5" />
                    <span>Shift rules</span>
                    {showShiftGuide ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                  </button>
                  <button
                    type="button"
                    onClick={handleResetToDefaultTeam}
                    className="inline-flex items-center gap-1 text-[11px] text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-md px-2 py-1 transition-colors cursor-pointer"
                    title="Reset to Shashank, Samriddhi, and Tanya"
                  >
                    <RotateCcw className="w-3 h-3 text-slate-400" />
                    <span>Reset Team</span>
                  </button>
                </div>
              </div>
            </div>
          </>
        )}

        {/* Shift Guide collapsible banner */}
        {showShiftGuide && (
          <div className="p-3.5 bg-emerald-50 border-b border-emerald-200 text-xs text-emerald-950 space-y-1.5">
            <div className="font-bold flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-emerald-600" />
              <span>Shift Timing &amp; Report Dispatch Rules</span>
            </div>
            <p className="text-emerald-900 leading-relaxed text-[11px]">
              • Reports are sent <strong>15 minutes after shift logout</strong> (e.g., 7:00 PM logout → 7:15 PM report).
              <br />
              • Each report includes <strong>only records submitted by that individual person</strong> during their shift today.
              <br />
              • You can configure a dedicated Google Chat Webhook URL for each staff member or inherit the team default.
            </p>
          </div>
        )}

        {/* ===================== TAB 3 ONLY: INCLUDED FIELDS BAR ===================== */}
        {activeTab === 'fields' && (
          <div className="p-4 bg-teal-50/70 border-b border-teal-200/80 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <span className="text-xs font-bold text-teal-950 uppercase tracking-wider block">
                  Select Which Fields to Include in Daily Shift Reports
                </span>
                <p className="text-[11px] text-teal-800">
                  Choose which questions appear in shift breakdowns and field completion metrics.
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleSelectAllFields}
                  className="px-2.5 py-1 text-[11px] font-semibold text-teal-800 hover:text-teal-950 bg-teal-100 hover:bg-teal-200 rounded-lg transition-colors cursor-pointer border border-teal-300"
                >
                  Select All
                </button>
                <button
                  type="button"
                  onClick={handleSelectNonNameFields}
                  className="px-2.5 py-1 text-[11px] font-semibold text-indigo-700 hover:text-indigo-900 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-colors cursor-pointer border border-indigo-200"
                  title="Include activity details and notes, omit Name since submitter is already in header"
                >
                  Data Fields Only
                </button>
              </div>
            </div>

            {/* Interactive Checkbox Field Badges */}
            <div className="flex flex-wrap gap-2 pt-0.5">
              {form.fields.map((field, idx) => {
                const isIncluded = currentIncludedFieldIds.includes(field.id);
                const isName = field.id === nameField?.id;

                return (
                  <button
                    key={field.id}
                    type="button"
                    onClick={() => handleToggleField(field.id)}
                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs transition-all cursor-pointer border ${
                      isIncluded
                        ? 'bg-emerald-50 text-emerald-950 border-emerald-300 font-semibold shadow-2xs ring-1 ring-emerald-400/40'
                        : 'bg-slate-50 hover:bg-slate-100 text-slate-500 border-slate-200'
                    }`}
                    title={isIncluded ? 'Click to remove from report' : 'Click to include in report'}
                  >
                    <div
                      className={`w-4 h-4 rounded flex items-center justify-center transition-colors ${
                        isIncluded ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-400'
                      }`}
                    >
                      {isIncluded ? <Check className="w-3 h-3 stroke-[3]" /> : null}
                    </div>
                    <span className="font-semibold">{field.label || `Field ${idx + 1}`}</span>
                    <span className="text-[10px] text-slate-400 font-normal">({field.type})</span>
                    {isName && (
                      <span className="text-[9px] bg-slate-200 text-slate-700 px-1.5 py-0.2 rounded font-semibold">
                        Submitter
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* ===================== MODAL BODY CONTENT ===================== */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1">
          {/* ===================== TAB 2: MESSAGE DESIGNER STUDIO ===================== */}
          {activeTab === 'designer' ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Column: Studio Controls (6 cols) */}
              <div className="lg:col-span-6 space-y-4">
                {/* 1. Target Selector Bar (Global Default vs Individual Staff Member) */}
                <div className="bg-indigo-50/90 border border-indigo-200 rounded-xl p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-2xs">
                        <Palette className="w-3.5 h-3.5" />
                      </div>
                      <div>
                        <span className="text-xs font-bold text-slate-900 block">
                          Customize Design &amp; Webhook For:
                        </span>
                        <span className="text-[11px] text-indigo-700">
                          {designerTargetId === 'default'
                            ? 'Default Daily Report (All Staff Template)'
                            : `${targetPerson?.name || 'Individual Staff'}'s Dedicated Card Design`}
                        </span>
                      </div>
                    </div>

                    <select
                      value={designerTargetId}
                      onChange={(e) => {
                        const newId = e.target.value;
                        setDesignerTargetId(newId);
                        if (newId !== 'default') {
                          setActivePreviewPersonId(newId);
                        }
                      }}
                      className="bg-white border-2 border-indigo-400 text-indigo-950 font-bold text-xs rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-2xs cursor-pointer"
                    >
                      <option value="default">🌐 Default Daily Report (All Staff)</option>
                      {personList.map((p) => (
                        <option key={p.id} value={p.id}>
                          👤 {p.name} {p.customWebhookUrl ? '• Dedicated Webhook' : ''} {p.customMessageConfig ? '• Custom Design' : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  {targetPerson && (
                    <div className="flex items-center justify-between text-[11px] pt-1 border-t border-indigo-100 text-indigo-900">
                      <span>
                        Shift: <strong>{formatTo12Hour(targetPerson.loginTime)} – {formatTo12Hour(targetPerson.logoutTime)}</strong>
                      </span>
                      <span>
                        Report Sent: <strong>{formatTo12Hour(targetPerson.reportTime)}</strong>
                      </span>
                    </div>
                  )}
                </div>

                {/* 2. Target Webhook Info Bar & Editor */}
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-6 h-6 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-2xs">
                        <Send className="w-3 h-3" />
                      </div>
                      <div>
                        <span className="text-[11px] font-bold text-slate-900 block">
                          Target Webhook for &ldquo;{targetPerson ? targetPerson.name : 'Default Daily Report'}&rdquo;:
                        </span>
                        <span className="text-[10px] text-slate-500">
                          {targetPerson?.customWebhookUrl
                            ? 'Dedicated Webhook URL configured'
                            : globalWebhook
                            ? 'Using default team Daily Report webhook'
                            : 'No webhook configured'}
                        </span>
                      </div>
                    </div>

                    {!editingDesignerWebhook && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setDesignerWebhookInput(
                              targetPerson ? targetPerson.customWebhookUrl || '' : globalWebhook || ''
                            );
                            setEditingDesignerWebhook(true);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-indigo-50 text-indigo-800 border border-indigo-200 rounded-lg text-xs font-bold transition-all cursor-pointer shrink-0 shadow-2xs"
                          title="Edit this target's webhook URL"
                        >
                          <Edit3 className="w-3 h-3 text-indigo-600" />
                          <span>Edit Webhook URL</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleTestDesignerReport}
                          disabled={
                            testingDesignerTarget ||
                            !(targetPerson?.customWebhookUrl || globalWebhook)
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white rounded-lg text-xs font-semibold cursor-pointer shadow-2xs"
                          title="Send test message to this webhook"
                        >
                          <Send className="w-3 h-3 text-emerald-400" />
                          <span>{testingDesignerTarget ? 'Sending...' : 'Test'}</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {editingDesignerWebhook ? (
                    <div className="space-y-2 pt-1">
                      <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                        <input
                          type="text"
                          value={designerWebhookInput}
                          onChange={(e) => setDesignerWebhookInput(e.target.value)}
                          placeholder="https://chat.googleapis.com/v1/spaces/.../messages?key=...&token=..."
                          autoFocus
                          className="flex-1 min-w-[200px] bg-white border-2 border-indigo-500 rounded-lg px-2.5 py-1.5 text-slate-800 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const trimmed = designerWebhookInput.trim();
                            if (targetPerson) {
                              handleUpdatePerson(targetPerson.id, {
                                customWebhookUrl: trimmed || undefined,
                              });
                              showToast(`✅ Dedicated webhook for ${targetPerson.name} saved!`);
                            } else {
                              setGlobalWebhook(trimmed);
                              handleSave(personList, trimmed);
                              showToast('✅ Default Daily Report webhook saved!');
                            }
                            setEditingDesignerWebhook(false);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-lg text-xs font-bold transition-all cursor-pointer shrink-0 shadow-2xs"
                          title="Save this webhook URL"
                        >
                          <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                          <span>Save Webhook URL</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingDesignerWebhook(false)}
                          className="px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-lg transition-colors cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>

                      {targetPerson && targetPerson.customWebhookUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            handleUpdatePerson(targetPerson.id, { customWebhookUrl: undefined });
                            setEditingDesignerWebhook(false);
                            showToast(`Reverted ${targetPerson.name} to default daily webhook.`);
                          }}
                          className="text-[10px] text-rose-600 hover:text-rose-800 font-semibold cursor-pointer underline block"
                        >
                          Remove dedicated webhook &amp; revert to default team webhook
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="bg-white border border-slate-200 rounded-lg px-2.5 py-1 text-slate-700 font-mono text-[11px] truncate select-all flex items-center justify-between shadow-2xs">
                      <span className="truncate">
                        {(targetPerson ? targetPerson.customWebhookUrl : globalWebhook) ||
                          globalWebhook ||
                          'No webhook URL configured yet. Click Edit Webhook URL.'}
                      </span>
                      {((targetPerson ? targetPerson.customWebhookUrl : globalWebhook) || globalWebhook) && (
                        <button
                          type="button"
                          onClick={() => {
                            const url = (targetPerson ? targetPerson.customWebhookUrl : globalWebhook) || globalWebhook;
                            if (url) {
                              navigator.clipboard?.writeText(url);
                              showToast('Webhook URL copied to clipboard');
                            }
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

                {/* 3. Card Layout Mode & Space Ping */}
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                      <Layout className="w-3.5 h-3.5 text-indigo-600" />
                      Card Layout Style
                    </span>
                    <label className="flex items-center gap-1.5 cursor-pointer text-[11px] font-medium text-slate-600">
                      <input
                        type="checkbox"
                        checked={!!activeDesigningConfig.notifyAll}
                        onChange={(e) => handleUpdateActiveDesign({ notifyAll: e.target.checked })}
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
                      { id: 'card', label: 'Rich Card', desc: 'Full widgets & breakdown' },
                      { id: 'compact', label: 'Compact', desc: 'High-level metrics only' },
                      { id: 'simple-text', label: 'Plain Text', desc: 'Clean markdown bullets' },
                    ].map((mode) => (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() =>
                          handleUpdateActiveDesign({
                            layout: mode.id as ChatCardLayout,
                          })
                        }
                        className={`p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                          (activeDesigningConfig.layout || 'card') === mode.id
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

                {/* 4. Header Avatar Icon & Accent Colors */}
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
                          onClick={() => handleUpdateActiveDesign({ iconEmoji: item.emoji })}
                          className={`w-9 h-9 rounded-xl flex items-center justify-center text-lg border transition-all cursor-pointer ${
                            (activeDesigningConfig.iconEmoji || '📋') === item.emoji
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

                  {/* Accent Highlight Color */}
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
                            handleUpdateActiveDesign({
                              accentColor: col.value,
                            })
                          }
                          className={`w-6 h-6 rounded-full border-2 transition-all cursor-pointer ${col.bgClass} ${
                            (activeDesigningConfig.accentColor || '#059669') === col.value
                              ? 'border-slate-900 scale-110 shadow-xs'
                              : 'border-white hover:scale-105'
                          }`}
                          title={col.name}
                        />
                      ))}
                    </div>
                  </div>
                </div>

                {/* 5. Title & Token Variables */}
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
                      { token: '{name}', label: 'Person Name' },
                      { token: '{record_count}', label: 'Total Records' },
                      { token: '{login_time}', label: 'Login Time' },
                      { token: '{logout_time}', label: 'Logout Time' },
                      { token: '{report_time}', label: 'Report Time' },
                      { token: '{shift_duration}', label: 'Duration' },
                      { token: '{date}', label: 'Date' },
                    ].map((t) => (
                      <button
                        key={t.token}
                        type="button"
                        onClick={() => insertDesignerToken('cardTitleTemplate', t.token)}
                        className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-white border border-slate-200 hover:border-indigo-400 text-slate-700 hover:text-indigo-700 transition-colors cursor-pointer"
                        title={`Insert ${t.token}`}
                      >
                        +{t.label}
                      </button>
                    ))}
                  </div>

                  {/* Card Title */}
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                      Card Title Template
                    </label>
                    <input
                      type="text"
                      value={activeDesigningConfig.cardTitleTemplate || ''}
                      onChange={(e) => handleUpdateActiveDesign({ cardTitleTemplate: e.target.value })}
                      placeholder="📋 Daily Shift Summary: {name}"
                      className="w-full text-xs bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>

                  {/* Card Subtitle */}
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                      Card Subtitle Template
                    </label>
                    <input
                      type="text"
                      value={activeDesigningConfig.subtitleTemplate || ''}
                      onChange={(e) => handleUpdateActiveDesign({ subtitleTemplate: e.target.value })}
                      placeholder="Shift: {login_time} – {logout_time} • Sent: {report_time}"
                      className="w-full text-xs bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>

                {/* 6. Custom Content & Action Buttons */}
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
                  <div className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                    <Sliders className="w-3.5 h-3.5 text-emerald-600" />
                    Custom Content &amp; Actions
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                      Custom Intro Note / Handover Greeting (optional)
                    </label>
                    <textarea
                      rows={2}
                      value={activeDesigningConfig.introText || ''}
                      onChange={(e) => handleUpdateActiveDesign({ introText: e.target.value })}
                      placeholder="e.g. Operations shift handover summary for the team"
                      className="w-full text-xs bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                      Custom Footer Signature (optional)
                    </label>
                    <input
                      type="text"
                      value={activeDesigningConfig.footerText || ''}
                      onChange={(e) => handleUpdateActiveDesign({ footerText: e.target.value })}
                      placeholder="e.g. Automated daily handover report • PeppyForm"
                      className="w-full text-xs bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>

                  {/* Action buttons toggles */}
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <label className="flex items-center gap-2 p-2 bg-white rounded-lg border border-slate-200 cursor-pointer text-xs text-slate-700">
                      <input
                        type="checkbox"
                        checked={activeDesigningConfig.includeActionButtons !== false}
                        onChange={(e) => handleUpdateActiveDesign({ includeActionButtons: e.target.checked })}
                        className="rounded border-slate-300 text-emerald-600"
                      />
                      <span>📋 PeppyForm Link</span>
                    </label>
                    <label className="flex items-center gap-2 p-2 bg-white rounded-lg border border-slate-200 cursor-pointer text-xs text-slate-700">
                      <input
                        type="checkbox"
                        checked={activeDesigningConfig.includeSheetLink !== false}
                        onChange={(e) => handleUpdateActiveDesign({ includeSheetLink: e.target.checked })}
                        className="rounded border-slate-300 text-emerald-600"
                      />
                      <span>📊 Google Sheet Link</span>
                    </label>
                  </div>
                </div>

                {/* 7. Summary Components & Widgets Visibility Toggles */}
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2.5">
                  <span className="text-xs font-bold text-slate-700 block">
                    Component &amp; Section Visibility Toggles
                  </span>
                  <div className="space-y-1.5 text-xs text-slate-700">
                    <label className="flex items-center justify-between p-2 bg-white rounded-lg border border-slate-200 cursor-pointer">
                      <span>Shift Output Summary Count Metric</span>
                      <input
                        type="checkbox"
                        checked={activeDesigningConfig.includeOutputMetric !== false}
                        onChange={(e) => handleUpdateActiveDesign({ includeOutputMetric: e.target.checked })}
                        className="rounded border-slate-300 text-emerald-600"
                      />
                    </label>
                    <label className="flex items-center justify-between p-2 bg-white rounded-lg border border-slate-200 cursor-pointer">
                      <span>Shift Timing &amp; Duration Info</span>
                      <input
                        type="checkbox"
                        checked={activeDesigningConfig.includeShiftTiming !== false}
                        onChange={(e) => handleUpdateActiveDesign({ includeShiftTiming: e.target.checked })}
                        className="rounded border-slate-300 text-emerald-600"
                      />
                    </label>
                    <label className="flex items-center justify-between p-2 bg-white rounded-lg border border-slate-200 cursor-pointer">
                      <span>Category Breakdown with Percentage Bars</span>
                      <input
                        type="checkbox"
                        checked={activeDesigningConfig.includeCategoryBreakdown !== false}
                        onChange={(e) => handleUpdateActiveDesign({ includeCategoryBreakdown: e.target.checked })}
                        className="rounded border-slate-300 text-emerald-600"
                      />
                    </label>
                    <label className="flex items-center justify-between p-2 bg-white rounded-lg border border-slate-200 cursor-pointer">
                      <span>Data Field Completion Totals</span>
                      <input
                        type="checkbox"
                        checked={activeDesigningConfig.includeFieldCompletion !== false}
                        onChange={(e) => handleUpdateActiveDesign({ includeFieldCompletion: e.target.checked })}
                        className="rounded border-slate-300 text-emerald-600"
                      />
                    </label>

                    {/* NEW LINE OPTION TOGGLE */}
                    <label className="flex items-start gap-2.5 p-2.5 bg-white rounded-lg border border-slate-200 hover:border-slate-300 transition-colors cursor-pointer">
                      <input
                        type="checkbox"
                        checked={activeDesigningConfig.optionsOnNewLine !== false}
                        onChange={(e) => handleUpdateActiveDesign({ optionsOnNewLine: e.target.checked })}
                        className="mt-0.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-800">Display Each Option / Category on a New Line</span>
                          <span className="text-[9px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.2 rounded">
                            Recommended
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-500 block leading-snug mt-0.5">
                          Prevents compressed horizontal text by putting each selected option, category item, and field answer on its own line under the bold field name.
                        </span>
                      </div>
                    </label>
                  </div>
                </div>

                {/* 8. Studio Quick Actions Bar */}
                <div className="pt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <button
                    type="button"
                    onClick={handleApplyCurrentDesignToAll}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-semibold transition-colors cursor-pointer shadow-2xs"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Apply This Design to All Staff</span>
                  </button>

                  <div className="flex items-center gap-2">
                    {targetPerson && targetPerson.customMessageConfig && (
                      <button
                        type="button"
                        onClick={handleRevertTargetToGlobal}
                        className="px-2.5 py-1.5 text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-lg font-medium cursor-pointer"
                      >
                        Revert {targetPerson.name} to Default
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleResetActiveDesignToFactory}
                      className="px-2.5 py-1.5 text-slate-500 hover:text-slate-800 bg-white border border-slate-200 rounded-lg cursor-pointer"
                    >
                      Reset Factory Standard
                    </button>
                  </div>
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
                    onClick={handleTestDesignerReport}
                    disabled={testingDesignerTarget || !(targetPerson?.customWebhookUrl || globalWebhook)}
                    className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer shadow-2xs"
                  >
                    <Send className="w-3 h-3" />
                    <span>{testingDesignerTarget ? 'Sending...' : `Test Report for ${selectedDateLabel}`}</span>
                  </button>
                </div>

                {/* Simulated Google Chat Space Window */}
                <div className="rounded-2xl border border-slate-300 bg-[#f8fafd] shadow-sm overflow-hidden text-slate-900 font-sans">
                  {/* Space Header */}
                  <div className="bg-[#eef2f8] px-4 py-2.5 border-b border-slate-200 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-slate-500 font-semibold text-xs">#</span>
                      <span className="font-bold text-xs text-slate-800">daily-shift-reports</span>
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
                        src={getChatIconUrl(activeDesigningConfig.iconEmoji || '📋')}
                        alt="Shift Bot avatar"
                        className="w-9 h-9 rounded-full bg-white border border-slate-200 shrink-0 object-cover p-1 shadow-2xs"
                      />

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1.5">
                          <span className="text-xs font-bold text-slate-900">PeppyForm Shift Bot</span>
                          <span className="text-[9px] font-semibold bg-slate-200 text-slate-700 px-1 py-0.2 rounded uppercase">
                            BOT
                          </span>
                          <span className="text-[11px] text-slate-400">
                            {isTargetDateToday
                              ? `Today at ${currentPreviewTarget ? formatTo12Hour(currentPreviewTarget.reportTime) : '7:15 PM'}`
                              : `${formattedSelectedDate} Shift Report`}
                          </span>
                        </div>

                        {activeDesigningConfig.notifyAll && (
                          <div className="text-xs font-semibold text-blue-600 mb-1.5">@all</div>
                        )}

                        {/* MODE: SIMPLE TEXT PREVIEW */}
                        {activeDesigningConfig.layout === 'simple-text' ? (
                          <div className="bg-white p-3.5 rounded-xl border border-slate-200 text-xs text-slate-800 space-y-1.5 font-mono leading-relaxed shadow-2xs">
                            <div className="font-bold text-slate-900">{previewTitle}</div>
                            <div className="text-slate-500">{previewSubtitle}</div>
                            {previewIntro && <div className="text-slate-600 italic pt-1">{previewIntro}</div>}
                            <div className="text-emerald-700 font-bold pt-1">
                              • Output: {currentPreviewShiftData?.recordCount || 0} record(s) logged
                            </div>
                            {/* Summary bullets */}
                            {(() => {
                              const summaries = calculateFieldCategorySummaries(
                                currentPreviewShiftData?.records || [],
                                selectedReportFields
                              );
                              const categorical = summaries.filter((s) => s.isCategorical && s.categories.length > 0);
                              const isNewLine = activeDesigningConfig.optionsOnNewLine !== false;

                              if (categorical.length > 0) {
                                return (
                                  <div className="pt-1 space-y-1 border-t border-slate-100">
                                    {categorical.map((cat) => (
                                      <div key={cat.fieldId}>
                                        <span className="font-bold text-slate-900">• {cat.fieldLabel}:</span>
                                        {isNewLine ? (
                                          <div className="pl-3 space-y-0.5 text-slate-700">
                                            {cat.categories.map((c) => (
                                              <div key={c.label}>  ◦ {c.label}: {c.count} ({c.percentage}%)</div>
                                            ))}
                                          </div>
                                        ) : (
                                          <span className="text-slate-700 ml-1">
                                            {cat.categories.map((c) => `${c.label}: ${c.count} (${c.percentage}%)`).join(' | ')}
                                          </span>
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                );
                              }
                              return null;
                            })()}
                            <div className="pt-2 text-[10px] text-slate-400 border-t border-slate-100">
                              Automated Daily Report • 15m post-logout
                            </div>
                          </div>
                        ) : (
                          /* MODE: GOOGLE CHAT CARD PREVIEW (Rich Card or Compact) */
                          <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden max-w-md">
                            {/* Card Accent Line & Header */}
                            <div
                              className="px-4 py-3 border-b border-slate-100"
                              style={{
                                borderLeftWidth: '4px',
                                borderLeftColor: activeDesigningConfig.accentColor || '#059669',
                              }}
                            >
                              <div className="text-xs font-bold text-slate-900 leading-snug">
                                {previewTitle}
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5">
                                {previewSubtitle}
                              </div>
                            </div>

                            {/* Card Body */}
                            <div className="p-3.5 space-y-3 text-xs">
                              {previewIntro && (
                                <div className="text-xs font-medium text-slate-800 bg-indigo-50/70 p-2.5 rounded-lg border border-indigo-100">
                                  💬 {previewIntro}
                                </div>
                              )}

                              {/* 1. Distinct Output Record Count Metric */}
                              {activeDesigningConfig.includeOutputMetric !== false && (
                                <div
                                  className="p-3 rounded-xl border"
                                  style={{
                                    backgroundColor: `${activeDesigningConfig.accentColor || '#059669'}10`,
                                    borderColor: `${activeDesigningConfig.accentColor || '#059669'}30`,
                                  }}
                                >
                                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-600">
                                    Total Records Submitted
                                  </div>
                                  <div className="text-base font-extrabold text-slate-900 mt-0.5">
                                    {currentPreviewTarget.name} entered {currentPreviewShiftData?.recordCount || 0} record{currentPreviewShiftData?.recordCount === 1 ? '' : 's'}
                                  </div>
                                  {activeDesigningConfig.includeShiftTiming !== false && (
                                    <div className="text-[11px] text-slate-600 mt-1 flex items-center justify-between">
                                      <span>
                                        Shift: {formatTo12Hour(currentPreviewTarget.loginTime)} – {formatTo12Hour(currentPreviewTarget.logoutTime)}
                                      </span>
                                      <span className="font-semibold text-slate-800">
                                        Report: {formatTo12Hour(currentPreviewTarget.reportTime)}
                                      </span>
                                    </div>
                                  )}
                                </div>
                              )}

                              {/* 2. Categorical & Field Breakdown (Only in Rich Card mode) */}
                              {activeDesigningConfig.layout !== 'compact' && (() => {
                                const summaries = calculateFieldCategorySummaries(
                                  currentPreviewShiftData?.records || [],
                                  selectedReportFields
                                );
                                const hasRecords = (currentPreviewShiftData?.recordCount || 0) > 0;
                                const isNewLine = activeDesigningConfig.optionsOnNewLine !== false;

                                if (hasRecords && summaries.length > 0) {
                                  const categorical = summaries.filter((s) => s.isCategorical && s.categories.length > 0);
                                  const dataSummaries = summaries.filter((s) => !s.isCategorical || s.categories.length === 0);

                                  return (
                                    <div className="space-y-2 pt-0.5">
                                      {activeDesigningConfig.includeCategoryBreakdown !== false && categorical.map((cat) => (
                                        <div
                                          key={cat.fieldId}
                                          className="p-2.5 bg-slate-50 rounded-xl border border-slate-200/90 space-y-1.5 text-xs"
                                        >
                                          <div className="flex items-center justify-between font-bold text-slate-800 text-[11px] pb-1 border-b border-slate-200/80">
                                            <span>📊 {cat.fieldLabel} Breakdown:</span>
                                            {isNewLine ? (
                                              <span className="text-[9px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1 rounded">
                                                New lines
                                              </span>
                                            ) : (
                                              <span className="text-[9px] font-semibold text-slate-500 bg-slate-100 px-1 rounded">
                                                Compressed
                                              </span>
                                            )}
                                          </div>
                                          {isNewLine ? (
                                            <div className="space-y-1 pt-0.5">
                                              {cat.categories.map((c) => (
                                                <div key={c.label} className="space-y-0.5">
                                                  <div className="flex items-center justify-between text-[11px]">
                                                    <span className="font-semibold text-slate-700">{c.label}</span>
                                                    <span className="font-bold text-slate-900">
                                                      {c.count} ({c.percentage}%)
                                                    </span>
                                                  </div>
                                                  <div className="w-full bg-slate-200 rounded-full h-1.5 overflow-hidden">
                                                    <div
                                                      className="h-1.5 rounded-full"
                                                      style={{
                                                        width: `${c.percentage}%`,
                                                        backgroundColor: activeDesigningConfig.accentColor || '#059669',
                                                      }}
                                                    />
                                                  </div>
                                                </div>
                                              ))}
                                            </div>
                                          ) : (
                                            <div className="pt-0.5 text-[11px] text-slate-700 leading-relaxed">
                                              {cat.categories.map((c) => `${c.label}: ${c.count} (${c.percentage}%)`).join('  |  ')}
                                            </div>
                                          )}
                                        </div>
                                      ))}

                                      {activeDesigningConfig.includeFieldCompletion !== false && dataSummaries.length > 0 && (
                                        <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-200/90 space-y-1 text-xs">
                                          <div className="font-bold text-slate-800 text-[11px] pb-1 border-b border-slate-200/80">
                                            📝 Data Field Completion:
                                          </div>
                                          {dataSummaries.map((f) => (
                                            <div key={f.fieldId} className="flex justify-between text-[11px]">
                                              <span className="text-slate-600">{f.fieldLabel}:</span>
                                              <span className="font-semibold text-slate-900">
                                                {f.totalAnswered} of {f.totalRecords} logged
                                              </span>
                                            </div>
                                          ))}
                                        </div>
                                      )}
                                    </div>
                                  );
                                }

                                return (
                                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-center text-slate-500 text-xs">
                                    No records entered during today&apos;s shift yet.
                                    <div className="text-[10px] text-slate-400 mt-1">
                                      Simulated preview will display records and percentage bars once submitted.
                                    </div>
                                  </div>
                                );
                              })()}

                              {/* Footer Note */}
                              {previewFooter && (
                                <div className="text-[10px] text-slate-400 text-center pt-1.5 border-t border-slate-100">
                                  {previewFooter}
                                </div>
                              )}

                              {/* Action Buttons */}
                              {activeDesigningConfig.includeActionButtons !== false && (
                                <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                                  <span className="flex-1 py-1.5 px-2 bg-slate-100 text-slate-700 rounded-lg text-[10px] font-semibold text-center pointer-events-none">
                                    {activeDesigningConfig.customButtonLabel?.trim() || '📋 Open PeppyForm'}
                                  </span>
                                  {spreadsheetUrl && (
                                    <span className="flex-1 py-1.5 px-2 bg-emerald-50 text-emerald-800 rounded-lg text-[10px] font-semibold text-center pointer-events-none">
                                      📊 Google Sheet
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* ===================== TAB 1: SCHEDULES & STAFF LIST ===================== */
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Column: Team Member Shift Schedulers (7 cols) */}
              <div className="lg:col-span-7 space-y-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                    Staff Shift Settings &amp; Report Times
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleSaveAllSchedules}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 hover:text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 px-3 py-1 rounded-lg transition-colors cursor-pointer shadow-2xs"
                      title="Save all staff shift timings and report schedules"
                    >
                      <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                      <span>Save Shift Timings</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleAddPerson}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Person</span>
                    </button>
                  </div>
                </div>

                <div className="space-y-3">
                  {personList.map((person) => {
                    const shiftData = getShiftRecordsForPerson(responses, person, form, targetDateObj);
                    const duration = calculateShiftDuration(person.loginTime, person.logoutTime);
                    const isSelected = activePreviewPersonId === person.id;
                    const status = testResult[person.id];

                    return (
                      <div
                        key={person.id}
                        className={`p-4 rounded-xl border transition-all ${
                          isSelected
                            ? 'border-emerald-500 bg-white shadow-md ring-2 ring-emerald-500/20'
                            : person.optIn
                            ? 'border-slate-200 bg-white hover:border-slate-300'
                            : 'border-slate-200 bg-slate-50/70 opacity-75'
                        }`}
                      >
                        {/* Top Row: Person Name, Shift duration, Opt-In, Delete */}
                        <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
                          <div className="flex items-center gap-2.5 flex-1 min-w-0">
                            <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-800 font-bold text-xs flex items-center justify-center shrink-0">
                              {person.name.substring(0, 2).toUpperCase()}
                            </div>
                            <div className="flex-1 min-w-0">
                              <input
                                type="text"
                                value={person.name}
                                onChange={(e) => handleUpdatePerson(person.id, { name: e.target.value })}
                                placeholder="Person Name"
                                className="font-bold text-xs text-slate-900 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-emerald-500 focus:outline-none w-full"
                              />
                              <div className="text-[11px] text-slate-400">
                                {duration} shift • Reports 15m after logout
                              </div>
                            </div>
                          </div>

                          {/* Individual Record Count Badge */}
                          <div className="text-right">
                            <span className="text-[10px] uppercase font-bold text-slate-400 block">
                              {selectedDateLabel}&apos;s Records
                            </span>
                            <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full inline-block">
                              {shiftData.recordCount} entered
                            </span>
                          </div>

                          {/* Opt-In Toggle */}
                          <label className="flex items-center gap-1.5 cursor-pointer bg-slate-50 hover:bg-slate-100 px-2.5 py-1.5 rounded-lg border border-slate-200 transition-colors">
                            <input
                              type="checkbox"
                              checked={person.optIn}
                              onChange={(e) => handleUpdatePerson(person.id, { optIn: e.target.checked })}
                              className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                            />
                            <span
                              className={`text-[11px] font-bold ${
                                person.optIn ? 'text-emerald-700' : 'text-slate-500'
                              }`}
                            >
                              {person.optIn
                                ? autoDispatchEnabled
                                  ? 'Auto-Send Opted In'
                                  : 'Active (Manual Only)'
                                : 'Opted Out'}
                            </span>
                          </label>

                          {/* Remove Person */}
                          <button
                            type="button"
                            onClick={() => handleDeletePerson(person.id)}
                            className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                            title="Remove person"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {/* Shift Timing Grid: Login Time, Logout Time, Report Dispatch Time */}
                        <div className="py-3 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          {/* Login Time */}
                          <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-200/80">
                            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                              Login Time
                            </label>
                            <input
                              type="time"
                              value={person.loginTime}
                              onChange={(e) => handleUpdatePerson(person.id, { loginTime: e.target.value })}
                              className="text-xs font-semibold bg-white border border-slate-200 rounded px-2 py-1 text-slate-800 focus:outline-none focus:ring-1 focus:ring-emerald-500 w-full"
                            />
                            <span className="text-[10px] text-slate-400 mt-1 block">
                              Starts at {formatTo12Hour(person.loginTime)}
                            </span>
                          </div>

                          {/* Logout Time */}
                          <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-200/80">
                            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                              Logout Time
                            </label>
                            <input
                              type="time"
                              value={person.logoutTime}
                              onChange={(e) => handleUpdatePerson(person.id, { logoutTime: e.target.value })}
                              className="text-xs font-semibold bg-white border border-slate-200 rounded px-2 py-1 text-slate-800 focus:outline-none focus:ring-1 focus:ring-emerald-500 w-full"
                            />
                            <span className="text-[10px] text-slate-400 mt-1 block">
                              Ends at {formatTo12Hour(person.logoutTime)}
                            </span>
                          </div>

                          {/* Report Dispatch Time (15m after logout) */}
                          <div
                            className={`p-2.5 rounded-lg border transition-colors ${
                              autoDispatchEnabled
                                ? 'bg-emerald-50/70 border-emerald-200'
                                : 'bg-slate-50 border-slate-200'
                            }`}
                          >
                            <div className="flex items-center justify-between mb-1">
                              <label
                                className={`text-[10px] font-bold uppercase tracking-wider block ${
                                  autoDispatchEnabled ? 'text-emerald-800' : 'text-slate-600'
                                }`}
                              >
                                Report Sent (+15m)
                              </label>
                              <span
                                className={`text-[9px] px-1.5 py-0.2 rounded font-semibold ${
                                  autoDispatchEnabled
                                    ? 'bg-emerald-200/80 text-emerald-900'
                                    : 'bg-slate-200 text-slate-600'
                                }`}
                              >
                                {autoDispatchEnabled ? 'Auto-Send' : 'Manual Trigger'}
                              </span>
                            </div>
                            <input
                              type="time"
                              value={person.reportTime}
                              onChange={(e) =>
                                handleUpdatePerson(person.id, {
                                  reportTime: e.target.value,
                                  autoCalculateReportTime: false,
                                })
                              }
                              className={`text-xs font-bold bg-white border rounded px-2 py-1 focus:outline-none focus:ring-1 focus:ring-emerald-500 w-full ${
                                autoDispatchEnabled
                                  ? 'border-emerald-300 text-emerald-900'
                                  : 'border-slate-300 text-slate-800'
                              }`}
                            />
                            <div className="flex items-center justify-between mt-1 text-[10px]">
                              <span
                                className={
                                  autoDispatchEnabled
                                    ? 'text-emerald-700 font-semibold'
                                    : 'text-slate-500'
                                }
                              >
                                {autoDispatchEnabled
                                  ? `Auto-sends at ${formatTo12Hour(person.reportTime)}`
                                  : `Scheduled for ${formatTo12Hour(person.reportTime)} (Manual)`}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  const calc = calculateReportTimeFromLogout(person.logoutTime, 15);
                                  handleUpdatePerson(person.id, {
                                    reportTime: calc,
                                    autoCalculateReportTime: true,
                                  });
                                }}
                                className="text-[9px] font-semibold text-emerald-700 hover:text-emerald-900 underline cursor-pointer"
                                title="Reset to 15 mins after logout"
                              >
                                Recalculate
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* Bottom Row: Days of week, Preview, Test Send */}
                        <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1">
                            <span className="text-[10px] font-semibold text-slate-400 mr-1">Shift Days:</span>
                            {DAYS_OF_WEEK.map((d) => {
                              const isIncluded =
                                !person.daysOfWeek || person.daysOfWeek.includes(d.day);
                              return (
                                <button
                                  key={d.day}
                                  type="button"
                                  onClick={() => {
                                    const currentDays = person.daysOfWeek || [1, 2, 3, 4, 5];
                                    const nextDays = isIncluded
                                      ? currentDays.filter((cd) => cd !== d.day)
                                      : [...currentDays, d.day];
                                    handleUpdatePerson(person.id, { daysOfWeek: nextDays });
                                  }}
                                  className={`w-6 h-5 rounded text-[9px] font-bold transition-colors cursor-pointer ${
                                    isIncluded
                                      ? 'bg-slate-800 text-white'
                                      : 'bg-slate-100 text-slate-400 hover:bg-slate-200'
                                  }`}
                                >
                                  {d.label}
                                </button>
                              );
                            })}
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setActivePreviewPersonId(person.id)}
                              className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                                isSelected
                                  ? 'bg-emerald-600 text-white shadow-2xs'
                                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                              }`}
                            >
                              <span>Preview Card</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleSendTestReport(person)}
                              disabled={testingPersonId === person.id}
                              className="inline-flex items-center gap-1.5 px-3 py-1 bg-slate-800 hover:bg-slate-900 disabled:opacity-50 text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer shadow-2xs"
                            >
                              <Send className="w-3 h-3" />
                              <span>{testingPersonId === person.id ? 'Sending...' : `Send ${person.name}'s Report (${selectedDateLabel})`}</span>
                            </button>
                          </div>
                        </div>

                        {/* Dedicated Webhook & Message Designer Customizer Section for this person */}
                        <div className="pt-2 border-t border-slate-100">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedStaffSettingsId(
                                expandedStaffSettingsId === person.id ? null : person.id
                              )
                            }
                            className="w-full flex items-center justify-between text-[11px] font-semibold text-slate-700 hover:text-slate-900 bg-slate-50 hover:bg-slate-100 px-3 py-2 rounded-xl border border-slate-200 transition-colors cursor-pointer"
                          >
                            <div className="flex items-center gap-2">
                              <Palette className="w-3.5 h-3.5 text-indigo-600" />
                              <span className="font-bold">
                                ⚙️ Customize {person.name}&apos;s Individual Webhook &amp; Design
                              </span>
                              {person.customWebhookUrl && (
                                <span className="text-[9px] bg-emerald-100 text-emerald-800 px-1.5 py-0.2 rounded font-bold">
                                  Dedicated Webhook
                                </span>
                              )}
                              {person.customMessageConfig && (
                                <span className="text-[9px] bg-indigo-100 text-indigo-800 px-1.5 py-0.2 rounded font-bold">
                                  Custom Design Active
                                </span>
                              )}
                            </div>
                            {expandedStaffSettingsId === person.id ? (
                              <ChevronUp className="w-3.5 h-3.5 text-slate-500" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                            )}
                          </button>

                          {expandedStaffSettingsId === person.id && (
                            <div className="mt-2 p-3.5 bg-indigo-50/60 rounded-xl border border-indigo-200 space-y-3 animate-in fade-in duration-150 text-xs">
                              {/* 1. Dedicated Webhook URL for this person */}
                              <div>
                                <div className="flex items-center justify-between mb-1">
                                  <label className="text-[10px] font-bold text-slate-700 uppercase tracking-wider">
                                    Dedicated Google Chat Webhook URL for {person.name}
                                  </label>
                                  {person.customWebhookUrl && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        handleUpdatePerson(person.id, {
                                          customWebhookUrl: undefined,
                                        });
                                        showToast(`Reverted ${person.name} to default daily webhook.`);
                                      }}
                                      className="text-[10px] text-rose-600 hover:text-rose-800 font-semibold cursor-pointer underline"
                                    >
                                      Revert to Default Team Webhook
                                    </button>
                                  )}
                                </div>

                                <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                                  <input
                                    type="text"
                                    value={person.customWebhookUrl || ''}
                                    onChange={(e) =>
                                      handleUpdatePerson(person.id, { customWebhookUrl: e.target.value })
                                    }
                                    placeholder={globalWebhook || 'Paste dedicated Google Chat webhook URL for this person...'}
                                    className="flex-1 min-w-[200px] text-xs font-mono bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-800 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      handleSave(personList);
                                      showToast(`✅ Dedicated webhook for ${person.name} saved!`);
                                    }}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-lg text-xs font-bold transition-all cursor-pointer shrink-0 shadow-2xs"
                                    title="Save this person's webhook URL"
                                  >
                                    <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                                    <span>Save Webhook</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleSendTestReport(person)}
                                    disabled={testingPersonId === person.id}
                                    className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-900 disabled:opacity-50 text-white rounded-lg text-xs font-semibold shrink-0 cursor-pointer"
                                    title="Send test report to this webhook"
                                  >
                                    Test Webhook
                                  </button>
                                </div>
                                <span className="text-[10px] text-slate-500 mt-1 block">
                                  {person.customWebhookUrl
                                    ? `✅ Daily Reports for ${person.name} send to this dedicated webhook URL.`
                                    : `Inheriting default Daily Report webhook (${globalWebhook ? 'configured' : 'none configured'}).`}
                                </span>
                              </div>

                              {/* 2. Direct Button to Open Full Message Designer Studio for this person */}
                              <div className="pt-2 border-t border-indigo-100 flex items-center justify-between">
                                <div>
                                  <div className="font-bold text-slate-800 text-xs">
                                    Card Style, Colors &amp; Content for {person.name}
                                  </div>
                                  <div className="text-[11px] text-slate-500">
                                    {person.customMessageConfig
                                      ? 'Custom design template active for this person.'
                                      : 'Currently using the team default daily report template.'}
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => {
                                    setDesignerTargetId(person.id);
                                    setActivePreviewPersonId(person.id);
                                    setActiveTab('designer');
                                  }}
                                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white rounded-lg text-xs font-bold transition-all cursor-pointer shadow-2xs"
                                >
                                  <Palette className="w-3.5 h-3.5" />
                                  <span>🎨 Open Full Designer Studio for {person.name}</span>
                                </button>
                              </div>
                            </div>
                          )}
                        </div>

                        {status && (
                          <div
                            className={`mt-2 p-2 rounded-lg text-xs flex items-center gap-2 ${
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
                    );
                  })}
                </div>
              </div>

              {/* Right Column: Simulated Google Chat Channel Preview for Active Person (5 cols) */}
              <div className="lg:col-span-5 space-y-3.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-600 uppercase tracking-wider">
                    <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                    Live Google Chat Card Preview
                  </div>
                  {activePerson && (
                    <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                      {activePerson.name}
                    </span>
                  )}
                </div>

                {/* Google Chat Space Simulation */}
                <div className="rounded-2xl border border-slate-300 bg-[#f8fafd] shadow-sm overflow-hidden text-slate-900 font-sans">
                  <div className="bg-[#eef2f8] px-4 py-2.5 border-b border-slate-200 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-slate-500 font-semibold text-xs">#</span>
                      <span className="font-bold text-xs text-slate-800">daily-shift-reports</span>
                      <span className="text-[10px] text-slate-400 bg-white px-1.5 py-0.5 rounded border border-slate-200">
                        Google Chat
                      </span>
                    </div>
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  </div>

                  <div className="p-4 space-y-3">
                    <div className="flex items-start gap-3">
                      <img
                        src={getChatIconUrl(activeDesigningConfig.iconEmoji || '📋')}
                        alt="Bot avatar"
                        className="w-9 h-9 rounded-full bg-white border border-slate-200 shrink-0 object-cover p-1 shadow-2xs"
                      />

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1.5">
                          <span className="text-xs font-bold text-slate-900">PeppyForm Shift Bot</span>
                          <span className="text-[9px] font-semibold bg-slate-200 text-slate-700 px-1 py-0.2 rounded uppercase">
                            BOT
                          </span>
                          <span className="text-[11px] text-slate-400">
                            {isTargetDateToday
                              ? `Today at ${activePerson ? formatTo12Hour(activePerson.reportTime) : '7:15 PM'}`
                              : `${formattedSelectedDate} Shift Report`}
                          </span>
                        </div>

                        {activePerson ? (
                          <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
                            {/* Header */}
                            <div
                              className="p-3.5 border-b border-slate-100 bg-gradient-to-r from-white to-slate-50 border-l-4"
                              style={{
                                borderLeftColor: activeDesigningConfig.accentColor || '#059669',
                              }}
                            >
                              <div className="text-xs font-bold text-slate-900 leading-snug">
                                {previewTitle}
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5">
                                {previewSubtitle}
                              </div>
                            </div>

                            {/* Card Section: Summary & Totals */}
                            <div className="p-3.5 space-y-3">
                              {previewIntro && (
                                <div className="text-xs font-medium text-slate-800 bg-indigo-50/70 p-2.5 rounded-lg border border-indigo-100">
                                  💬 {previewIntro}
                                </div>
                              )}

                              {/* Distinct Individual Total Count Metric */}
                              {activeDesigningConfig.includeOutputMetric !== false && (
                                <div
                                  className="p-3 rounded-xl border"
                                  style={{
                                    backgroundColor: `${activeDesigningConfig.accentColor || '#059669'}10`,
                                    borderColor: `${activeDesigningConfig.accentColor || '#059669'}30`,
                                  }}
                                >
                                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-600">
                                    Total Records Submitted ({selectedDateLabel})
                                  </div>
                                  <div className="text-base font-extrabold text-slate-900 mt-0.5">
                                    {activePerson.name} entered {activeShiftData?.recordCount || 0} record{activeShiftData?.recordCount === 1 ? '' : 's'}
                                  </div>
                                  {activeDesigningConfig.includeShiftTiming !== false && (
                                    <div className="text-[11px] text-slate-600 mt-1 flex items-center justify-between">
                                      <span>
                                        Shift: {formatTo12Hour(activePerson.loginTime)} – {formatTo12Hour(activePerson.logoutTime)}
                                      </span>
                                      <span className="font-semibold text-slate-800">
                                        Report: {formatTo12Hour(activePerson.reportTime)}
                                      </span>
                                    </div>
                                  )}
                                </div>
                              )}

                              {/* Action buttons */}
                              {activeDesigningConfig.includeActionButtons !== false && (
                                <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                                  <span className="flex-1 py-1.5 px-2 bg-slate-100 text-slate-700 rounded-lg text-[10px] font-semibold text-center pointer-events-none">
                                    {activeDesigningConfig.customButtonLabel?.trim() || '📋 Open PeppyForm'}
                                  </span>
                                  {spreadsheetUrl && (
                                    <span className="flex-1 py-1.5 px-2 bg-emerald-50 text-emerald-800 rounded-lg text-[10px] font-semibold text-center pointer-events-none">
                                      📊 Google Sheet
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Quick Action Button */}
                {activePerson && (
                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between text-xs">
                    <span className="text-slate-600 font-medium">
                      Test dispatch on your channel:
                    </span>
                    <button
                      type="button"
                      onClick={() => handleSendTestReport(activePerson)}
                      disabled={testingPersonId === activePerson.id}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-lg font-semibold transition-colors cursor-pointer shadow-xs"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Send {activePerson.name}&apos;s Report for {selectedDateLabel}</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs flex-wrap">
            <span className="text-slate-500">
              {personList.filter((p) => p.optIn).length} team member(s) • Target: <strong>{formattedSelectedDate}</strong>
            </span>
            <span className="text-slate-300">|</span>
            <span
              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                autoDispatchEnabled
                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                  : 'bg-slate-200 text-slate-700 border border-slate-300'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  autoDispatchEnabled ? 'bg-emerald-600 animate-pulse' : 'bg-slate-500'
                }`}
              />
              <span>{autoDispatchEnabled ? 'Auto-Dispatch: ON' : 'Auto-Dispatch: OFF (Manual Only)'}</span>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSendAllDailyReports}
              disabled={sendingAllReports || !globalWebhook}
              className="px-3.5 py-2 bg-slate-800 hover:bg-slate-900 disabled:opacity-50 text-white rounded-xl text-xs font-semibold shadow-xs transition-colors cursor-pointer inline-flex items-center gap-1.5"
              title={`Send all daily shift reports for ${selectedDateLabel} (${formattedSelectedDate}) to Google Chat`}
            >
              <Send className="w-3.5 h-3.5" />
              <span>{sendingAllReports ? 'Sending All...' : `Send All Reports for ${selectedDateLabel}`}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                handleSave(personList);
                showToast('💾 Shift schedules & timings saved successfully!');
                onClose();
              }}
              className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs transition-colors cursor-pointer inline-flex items-center gap-1.5"
            >
              <Check className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>Done &amp; Save Schedules</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
