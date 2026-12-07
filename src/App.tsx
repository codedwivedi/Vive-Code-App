import { useState, useEffect, useRef } from 'react';
import { User } from 'firebase/auth';
import { FormDefinition, FormResponse, ViewTab, LinkedSheetConfig } from './types';
import {
  getStoredForms,
  saveStoredForms,
  getStoredResponses,
  saveStoredResponses,
  getStoredActiveFormId,
  saveStoredActiveFormId,
  clearAllStoredData,
  getStoredDailySchedules,
  saveStoredDailySchedules,
  getStoredDailyAutoDispatch,
  saveStoredDailyAutoDispatch,
} from './utils/storage';
import { createBlankForm } from './data/templates';
import { initAuth, getCachedAccessToken, logout, setCachedAccessToken } from './services/googleAuth';
import {
  saveSpreadsheetId,
  getSavedSpreadsheetId,
  appendResponseToSpreadsheet,
  batchAppendResponsesToSpreadsheet,
  fetchSpreadsheetData,
  syncAllToSpreadsheet,
  deleteSpreadsheetFile,
  APP_SPREADSHEET_NAME,
} from './services/googleSheetsService';
import {
  subscribeToForms,
  subscribeToResponses,
  subscribeToActiveFormId,
  saveActiveFormIdToFirestore,
  saveResponseToFirestore,
  batchSaveResponsesToFirestore,
  saveFormToFirestore,
  deleteFormFromFirestore,
  deleteResponseFromFirestore,
  clearAllFirestoreResponses,
  testFirestoreConnection,
  subscribeToLinkedSheetConfig,
  saveLinkedSheetConfig,
  unlinkAndClearGoogleSheetConfig,
  updateResponseSheetSyncStatus,
} from './services/firestoreService';
import { Navbar } from './components/Navbar';
import { VisualCharts } from './components/VisualCharts';
import { FormBuilder } from './components/FormBuilder';
import { FormFiller } from './components/FormFiller';
import { ResponsesTable } from './components/ResponsesTable';
import { FormManagerModal } from './components/FormManagerModal';
import { BuildFormLockScreen } from './components/BuildFormLockScreen';
import { GoogleSheetsSyncModal } from './components/GoogleSheetsSyncModal';
import { GoogleChatRulesModal } from './components/GoogleChatRulesModal';
import { PasswordPromptModal } from './components/PasswordPromptModal';
import { PeppyDuckLogo } from './components/PeppyDuckLogo';
import { soundEffects } from './utils/soundEffects';
import { dispatchFormSubmissionChatAlerts } from './services/googleChatService';
import { DailyReportManagerModal } from './components/DailyReportManagerModal';
import { PersonDailyReportSchedule } from './types';
import {
  getDefaultPersonSchedules,
  isReportDueNow,
  getTodayDateString,
  sendPersonDailyReport,
} from './services/dailyReportService';
import {
  subscribeToDailyReportSchedules,
  saveDailyReportSchedules,
} from './services/firestoreService';
import {
  Check,
  FileSpreadsheet,
  RefreshCw,
  ExternalLink,
  Share2,
  ChevronRight,
  Plus,
  Calendar,
  MessageSquare,
} from 'lucide-react';

export default function App() {
  const [forms, setForms] = useState<FormDefinition[]>(() => getStoredForms());
  const [activeFormId, setActiveFormId] = useState<string>(() =>
    getStoredActiveFormId(forms)
  );
  const [responses, setResponses] = useState<FormResponse[]>(() => getStoredResponses());
  const [activeTab, setActiveTab] = useState<ViewTab>('charts');
  const [showManagerModal, setShowManagerModal] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isBuilderUnlocked, setIsBuilderUnlocked] = useState(false);
  const [showAdminUnlockModal, setShowAdminUnlockModal] = useState(false);

  // Daily Shift Reports state
  const [showDailyReportsModal, setShowDailyReportsModal] = useState(false);
  const [dailySchedules, setDailySchedules] = useState<PersonDailyReportSchedule[]>(() =>
    getStoredDailySchedules()
  );
  const [defaultChatWebhook, setDefaultChatWebhook] = useState<string>(() => {
    return (typeof window !== 'undefined' ? localStorage.getItem('peppy_daily_report_webhook') : '') || '';
  });
  const [dailyAutoDispatchEnabled, setDailyAutoDispatchEnabled] = useState<boolean>(() => {
    return getStoredDailyAutoDispatch();
  });

  // Coordination for Webhook Alerts & Shift Report Message Designers
  const [chatAlertsInitialTab, setChatAlertsInitialTab] = useState<'rules' | 'designer'>('rules');
  const [dailyReportsInitialTab, setDailyReportsInitialTab] = useState<'schedules' | 'designer' | 'fields'>('schedules');
  const [dailyReportsInitialTargetId, setDailyReportsInitialTargetId] = useState<string>('default');

  const handleOpenChatAlerts = (initialTab: 'rules' | 'designer' = 'rules') => {
    setChatAlertsInitialTab(initialTab);
    setShowChatAlertsModal(true);
  };

  const handleOpenDailyReports = (
    initialTab: 'schedules' | 'designer' | 'fields' = 'schedules',
    targetPersonId: string = 'default'
  ) => {
    setDailyReportsInitialTab(initialTab);
    setDailyReportsInitialTargetId(targetPersonId);
    setShowDailyReportsModal(true);
  };

  // Google Sheets Cloud Sync state
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [linkedSheetConfig, setLinkedSheetConfig] = useState<LinkedSheetConfig | null>(null);
  const [spreadsheetId, setSpreadsheetId] = useState<string | null>(() => getSavedSpreadsheetId());
  const spreadsheetIdRef = useRef<string | null>(spreadsheetId);
  useEffect(() => {
    spreadsheetIdRef.current = spreadsheetId;
  }, [spreadsheetId]);

  const [showGoogleSyncModal, setShowGoogleSyncModal] = useState(false);
  const [showChatAlertsModal, setShowChatAlertsModal] = useState(false);
  const [isAutoSyncing, setIsAutoSyncing] = useState(false);

  // Check URL query parameters for direct form targeting (e.g. ?form=form_123)
  useEffect(() => {
    try {
      const urlParams = new URLSearchParams(window.location.search);
      const urlFormId = urlParams.get('form');
      if (urlFormId && urlFormId.trim()) {
        setActiveFormId(urlFormId.trim());
      }
    } catch {
      // ignore
    }
  }, []);

  // Initialize Firestore real-time listeners, Google Auth, and permanently linked sheet config
  useEffect(() => {
    // Test Firestore database connectivity
    testFirestoreConnection();

    // Subscribe to live forms across all users, devices, and browsers
    const unsubForms = subscribeToForms((liveForms) => {
      if (liveForms.length > 0) {
        setForms(liveForms);
        setActiveFormId((prev) => {
          // If previous ID exists and is still valid in live forms, keep it
          if (prev && liveForms.some((f) => f.id === prev)) {
            return prev;
          }
          // Otherwise default to the first form
          return liveForms[0].id;
        });
      } else {
        // Protect locally existing forms from being wiped out before Firestore sync
        setForms((prevForms) => {
          if (prevForms.length > 0) {
            prevForms.forEach((f) => saveFormToFirestore(f).catch(console.warn));
            return prevForms;
          }
          return [];
        });
        setActiveFormId((prev) => prev || '');
      }
    });

    // Subscribe to active form ID synced globally in Firestore
    const unsubActiveId = subscribeToActiveFormId((remoteActiveId) => {
      if (remoteActiveId) {
        setActiveFormId(remoteActiveId);
      }
    });

    // Subscribe to live responses across all users & devices
    const unsubResponses = subscribeToResponses((liveResponses) => {
      setResponses(liveResponses);
    });

    // Subscribe to globally linked Google Sheet configuration in Firestore
    // This guarantees incognito users, other devices, and new visitors are connected to the exact same sheet
    const unsubConfig = subscribeToLinkedSheetConfig(async (config) => {
      if (config?.spreadsheetId) {
        setSpreadsheetId(config.spreadsheetId);
        saveSpreadsheetId(config.spreadsheetId);
        setLinkedSheetConfig(config);
        if (
          config.sharedAccessToken &&
          (!config.tokenExpiresAt || Date.now() < config.tokenExpiresAt)
        ) {
          if (!getCachedAccessToken()) {
            setCachedAccessToken(config.sharedAccessToken);
          }
        }
      } else {
        // If config removed from Firestore, also clear local state
        setSpreadsheetId(null);
        saveSpreadsheetId(null);
        setLinkedSheetConfig(null);
      }
    });

    // Initialize Google auth state
    const unsubAuth = initAuth((user, token) => {
      setGoogleUser(user);
      const currSheetId = spreadsheetIdRef.current;
      if (token && currSheetId) {
        // Refresh token in global config
        saveLinkedSheetConfig({
          spreadsheetId: currSheetId,
          spreadsheetName: APP_SPREADSHEET_NAME,
          spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${currSheetId}`,
          linkedBy: user.email || 'admin',
          linkedAt: new Date().toISOString(),
          sharedAccessToken: token,
          tokenExpiresAt: Date.now() + 3550 * 1000,
        });
      }
    });

    // Subscribe to staff daily shift reports schedule in Firestore
    const unsubDaily = subscribeToDailyReportSchedules((data) => {
      if (data.schedules && data.schedules.length > 0) {
        setDailySchedules(data.schedules);
        saveStoredDailySchedules(data.schedules);
      } else {
        // Seed Firestore if empty
        const initial = getStoredDailySchedules();
        saveDailyReportSchedules(initial).catch(console.warn);
      }
      if (data.defaultWebhookUrl) {
        setDefaultChatWebhook(data.defaultWebhookUrl);
        if (typeof window !== 'undefined') {
          localStorage.setItem('peppy_daily_report_webhook', data.defaultWebhookUrl);
        }
      }
      if (data.autoDispatchEnabled !== undefined) {
        setDailyAutoDispatchEnabled(data.autoDispatchEnabled);
        saveStoredDailyAutoDispatch(data.autoDispatchEnabled);
      }
    });

    // Also fetch from server state as fallback
    fetch('/api/daily-report-schedules')
      .then((res) => res.json())
      .then((data) => {
        if (data?.schedules && data.schedules.length > 0) {
          const stored = getStoredDailySchedules();
          if (!stored || stored.length === 0) {
            setDailySchedules(data.schedules);
            saveStoredDailySchedules(data.schedules);
          }
        }
        if (data?.defaultWebhookUrl) {
          setDefaultChatWebhook((prev) => prev || data.defaultWebhookUrl);
        }
        if (typeof data?.autoDispatchEnabled === 'boolean') {
          setDailyAutoDispatchEnabled(data.autoDispatchEnabled);
          saveStoredDailyAutoDispatch(data.autoDispatchEnabled);
        }
      })
      .catch(() => {});

    return () => {
      unsubForms();
      unsubActiveId();
      unsubResponses();
      unsubConfig();
      unsubAuth();
      unsubDaily();
    };
  }, []);

  // Sync forms to local backup
  useEffect(() => {
    saveStoredForms(forms);
  }, [forms]);

  // Sync responses to local backup
  useEffect(() => {
    saveStoredResponses(responses);
  }, [responses]);

  // Sync active form id
  useEffect(() => {
    saveStoredActiveFormId(activeFormId);
  }, [activeFormId]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 3500);
  };

  const activeForm = forms.find((f) => f.id === activeFormId) || forms[0] || null;
  const activeResponses = activeForm ? responses.filter((r) => r.formId === activeForm.id) : [];

  // Guarantee that the form's first field is "Name" with Tanya, Samriddhi, and Shashank
  useEffect(() => {
    if (!activeForm) {
      if (forms.length === 0) {
        const defaultBlank = createBlankForm('Daily Activity Form');
        setForms([defaultBlank]);
        setActiveFormId(defaultBlank.id);
        saveFormToFirestore(defaultBlank).catch(console.warn);
      }
      return;
    }

    const firstField = activeForm.fields[0];
    const isFirstFieldName =
      firstField &&
      /^name\b/i.test(firstField.label.trim()) &&
      firstField.options &&
      firstField.options.includes('Shashank') &&
      firstField.options.includes('Samriddhi') &&
      firstField.options.includes('Tanya');

    if (!isFirstFieldName) {
      const existingNameFieldIdx = activeForm.fields.findIndex(
        (f) =>
          /^name\b/i.test(f.label.trim()) ||
          (f.options && f.options.includes('Shashank'))
      );

      const updatedFields = [...activeForm.fields];
      let nameFieldId = `field_${Date.now()}_name`;

      if (existingNameFieldIdx >= 0) {
        nameFieldId = activeForm.fields[existingNameFieldIdx].id;
        updatedFields.splice(existingNameFieldIdx, 1);
      }

      updatedFields.unshift({
        id: nameFieldId,
        label: 'Name',
        type: 'single-choice',
        required: true,
        options: ['Tanya', 'Samriddhi', 'Shashank'],
        helpText: 'Select your name before filling out the remaining fields',
      });

      const updatedForm: FormDefinition = {
        ...activeForm,
        fields: updatedFields,
        dailyReportPersonFieldId: nameFieldId,
        updatedAt: new Date().toISOString(),
      };

      handleUpdateForm(updatedForm);
    }
  }, [activeForm?.id, forms.length]);

  const handleUpdateDailySchedules = (
    updated: PersonDailyReportSchedule[],
    targetWebhook?: string,
    autoDispatch?: boolean
  ) => {
    setDailySchedules(updated);
    saveStoredDailySchedules(updated);
    if (autoDispatch !== undefined) {
      setDailyAutoDispatchEnabled(autoDispatch);
      saveStoredDailyAutoDispatch(autoDispatch);
    }
    const finalAutoDispatch =
      autoDispatch !== undefined ? autoDispatch : dailyAutoDispatchEnabled;
    if (targetWebhook !== undefined) {
      setDefaultChatWebhook(targetWebhook);
      if (typeof window !== 'undefined') {
        localStorage.setItem('peppy_daily_report_webhook', targetWebhook);
      }
    }
    const finalWebhook = targetWebhook !== undefined ? targetWebhook : defaultChatWebhook;
    saveDailyReportSchedules(updated, finalWebhook, finalAutoDispatch).catch(console.warn);
    fetch('/api/daily-report-schedules', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        schedules: updated,
        defaultWebhookUrl: finalWebhook,
        autoDispatchEnabled: finalAutoDispatch,
      }),
    }).catch(() => {});

    // Also persist with active form so it travels with form data
    if (activeForm) {
      const updatedForm: FormDefinition = {
        ...activeForm,
        dailyReportSchedules: updated,
        dailyReportWebhookUrl: finalWebhook || activeForm.dailyReportWebhookUrl,
        dailyReportAutoDispatchEnabled: finalAutoDispatch,
        updatedAt: new Date().toISOString(),
      };
      saveFormToFirestore(updatedForm).catch(console.warn);
      setForms((prev) => prev.map((f) => (f.id === updatedForm.id ? updatedForm : f)));
    }
  };

  // Periodic background check for daily shift report delivery (every 30 seconds)
  // CRITICAL: Only dispatches if Automatic Scheduled Dispatch is explicitly ENABLED by the administrator!
  useEffect(() => {
    const isAutoEnabled =
      dailyAutoDispatchEnabled && activeForm?.dailyReportAutoDispatchEnabled !== false;
    if (!isAutoEnabled) {
      return; // Do NOT run timer or send automated reports when paused / in manual-only mode!
    }

    const timer = setInterval(() => {
      const isCurrentlyEnabled =
        dailyAutoDispatchEnabled && activeForm?.dailyReportAutoDispatchEnabled !== false;
      if (!isCurrentlyEnabled) return;

      const now = new Date();
      dailySchedules.forEach(async (person) => {
        if (person.optIn && isReportDueNow(person, now) && activeForm) {
          const todayStr = getTodayDateString(now);
          const targetWebhook =
            person.customWebhookUrl?.trim() ||
            defaultChatWebhook?.trim() ||
            activeForm.defaultChatWebhookUrl?.trim();
          if (!targetWebhook) return;

          const res = await sendPersonDailyReport(
            person,
            activeForm,
            responses,
            targetWebhook,
            spreadsheetId ? `https://docs.google.com/spreadsheets/d/${spreadsheetId}` : undefined
          );

          if (res.success) {
            showToast(`📊 Daily report dispatched to Google Chat for ${person.name}!`);
            const updated = dailySchedules.map((p) =>
              p.id === person.id
                ? {
                    ...p,
                    lastReportSentDate: todayStr,
                    lastReportSentAt: now.toISOString(),
                    lastReportStatus: 'success' as const,
                  }
                : p
            );
            handleUpdateDailySchedules(updated, undefined, true);
          }
        }
      });
    }, 30000);
    return () => clearInterval(timer);
  }, [dailySchedules, activeForm, responses, defaultChatWebhook, spreadsheetId, dailyAutoDispatchEnabled]);

  // Auto-sync worker: Synchronizes any pending responses into the linked Google Sheet
  useEffect(() => {
    const targetSheetId = spreadsheetId || linkedSheetConfig?.spreadsheetId;
    const token =
      getCachedAccessToken() ||
      (linkedSheetConfig?.sharedAccessToken &&
      (!linkedSheetConfig?.tokenExpiresAt || Date.now() < linkedSheetConfig.tokenExpiresAt)
        ? linkedSheetConfig.sharedAccessToken
        : null);

    if (!token || !targetSheetId || !forms || forms.length === 0) return;

    // Filter responses that have not yet been confirmed synced to the Google Sheet
    const unsynced = responses.filter((r) => r.syncedToSheet !== true);
    if (unsynced.length === 0) return;

    let active = true;
    const timeoutId = setTimeout(async () => {
      if (!active) return;
      try {
        const syncedIds = await batchAppendResponsesToSpreadsheet(
          token,
          targetSheetId,
          forms,
          unsynced
        );
        if (syncedIds.length > 0 && active) {
          for (const id of syncedIds) {
            await updateResponseSheetSyncStatus(id, true);
          }
          setResponses((prev) =>
            prev.map((r) => (syncedIds.includes(r.id) ? { ...r, syncedToSheet: true } : r))
          );
        }
      } catch (err) {
        console.warn('Auto-sync to Google Sheet deferred:', err);
      }
    }, 1500);

    return () => {
      active = false;
      clearTimeout(timeoutId);
    };
  }, [responses, spreadsheetId, linkedSheetConfig, forms]);

  // Quick refresh from Google Sheets
  const handleFetchFromSheets = async () => {
    const token =
      getCachedAccessToken() ||
      (linkedSheetConfig?.sharedAccessToken &&
      (!linkedSheetConfig?.tokenExpiresAt || Date.now() < linkedSheetConfig.tokenExpiresAt)
        ? linkedSheetConfig.sharedAccessToken
        : null);

    const targetSheetId = spreadsheetId || linkedSheetConfig?.spreadsheetId;

    if (!token || !targetSheetId) {
      setShowGoogleSyncModal(true);
      return;
    }
    setIsAutoSyncing(true);
    try {
      const data = await fetchSpreadsheetData(token, targetSheetId);
      if (data.forms.length > 0) setForms(data.forms);
      if (data.responses.length > 0) setResponses(data.responses);
      showToast(`Fetched ${data.responses.length} responses from Google Sheet!`);
    } catch (err: any) {
      showToast('Error syncing from Google Sheets: ' + (err.message || 'Check connection'));
    } finally {
      setIsAutoSyncing(false);
    }
  };

  // Update Form in local state and Firestore
  const handleUpdateForm = async (updated: FormDefinition) => {
    setForms((prev) => prev.map((f) => (f.id === updated.id ? updated : f)));
    try {
      await saveFormToFirestore(updated);
    } catch (err) {
      console.warn('Firestore form update deferred/offline:', err);
    }

    // Auto-sync updated form fields to linked Google Sheet if connected
    const targetSheetId = spreadsheetId || linkedSheetConfig?.spreadsheetId;
    const token =
      getCachedAccessToken() ||
      (linkedSheetConfig?.sharedAccessToken &&
      (!linkedSheetConfig?.tokenExpiresAt || Date.now() < linkedSheetConfig.tokenExpiresAt)
        ? linkedSheetConfig.sharedAccessToken
        : null);

    if (token && targetSheetId) {
      const updatedForms = forms.map((f) => (f.id === updated.id ? updated : f));
      syncAllToSpreadsheet(token, targetSheetId, updatedForms, responses).catch((e) =>
        console.warn('Background sync of updated form to Google Sheet deferred:', e)
      );
    }
  };

  // Submit Response - saves to Firestore for all devices + Google Sheets if linked
  const handleSubmitResponse = async (newResponse: FormResponse) => {
    soundEffects.playDuckSound();

    setResponses((prev) => [newResponse, ...prev]);
    showToast('Response recorded! Charts updated.');

    let sheetSaved = false;

    // Direct write to the single source of truth Google Sheet
    const targetSheetId = spreadsheetId || linkedSheetConfig?.spreadsheetId;
    const targetToken =
      getCachedAccessToken() ||
      (linkedSheetConfig?.sharedAccessToken &&
      (!linkedSheetConfig?.tokenExpiresAt || Date.now() < linkedSheetConfig.tokenExpiresAt)
        ? linkedSheetConfig.sharedAccessToken
        : null);

    if (targetSheetId && targetToken && activeForm) {
      try {
        const ok = await appendResponseToSpreadsheet(
          targetToken,
          targetSheetId,
          activeForm,
          newResponse
        );
        if (ok) {
          sheetSaved = true;
          showToast('Response saved directly to linked Google Sheet!');
        }
      } catch (err) {
        console.warn('Direct append to Google Sheet deferred:', err);
      }
    }

    // Save to Firestore cloud database so every visitor and browser sees it
    try {
      await saveResponseToFirestore({
        ...newResponse,
        syncedToSheet: sheetSaved,
      });
    } catch (err) {
      console.error('Failed to sync response to Firestore:', err);
    }

    // Dispatch Google Chat webhook alerts if matching rules are configured
    if (activeForm?.chatNotificationRules && activeForm.chatNotificationRules.length > 0) {
      const activeSheetId = spreadsheetId || linkedSheetConfig?.spreadsheetId;
      const sheetUrl = activeSheetId ? `https://docs.google.com/spreadsheets/d/${activeSheetId}` : undefined;

      dispatchFormSubmissionChatAlerts(activeForm, newResponse, sheetUrl)
        .then(({ dispatchedCount, errors }) => {
          if (dispatchedCount > 0) {
            showToast(`💬 Google Chat alert sent (${dispatchedCount} space${dispatchedCount > 1 ? 's' : ''})!`);
          }
          if (errors.length > 0) {
            console.warn('Google Chat notification alert warnings:', errors);
          }
        })
        .catch((err) => {
          console.warn('Google Chat dispatch error:', err);
        });
    }
  };

  // Update / Merge single response in local state and Firestore
  const handleUpdateResponse = async (
    responseId: string,
    updatedAnswers: Record<string, any>,
    options?: { merge?: boolean }
  ) => {
    const existing = responses.find((r) => r.id === responseId);
    if (!existing) return;

    const mergedAnswers =
      options?.merge !== false
        ? { ...existing.answers, ...updatedAnswers }
        : updatedAnswers;

    const updatedResponse: FormResponse = {
      ...existing,
      answers: mergedAnswers,
    };

    setResponses((prev) => prev.map((r) => (r.id === responseId ? updatedResponse : r)));
    showToast(
      options?.merge !== false
        ? '✅ Response data merged successfully!'
        : '✅ Response data updated!'
    );

    try {
      await saveResponseToFirestore(updatedResponse);
    } catch (err) {
      console.warn('Firestore response update error:', err);
    }

    // If connected to Google Sheets, sync updated responses
    const targetSheetId = spreadsheetId || linkedSheetConfig?.spreadsheetId;
    const token =
      getCachedAccessToken() ||
      (linkedSheetConfig?.sharedAccessToken &&
      (!linkedSheetConfig?.tokenExpiresAt || Date.now() < linkedSheetConfig.tokenExpiresAt)
        ? linkedSheetConfig.sharedAccessToken
        : null);

    if (token && targetSheetId && activeForm) {
      const nextResponses = responses.map((r) => (r.id === responseId ? updatedResponse : r));
      syncAllToSpreadsheet(token, targetSheetId, forms, nextResponses).catch((e) =>
        console.warn('Google Sheet sync error on response update:', e)
      );
    }
  };

  // Duplicate a record as many times as requested, persisting to Firestore and syncing to Google Sheets
  const handleDuplicateResponse = async (
    sourceResponse: FormResponse,
    count: number,
    options?: {
      answersOverride?: Record<string, any>;
      submittedAtOverride?: string;
      triggerChatAlerts?: boolean;
    }
  ) => {
    const safeCount = Math.max(1, Math.min(500, Math.floor(count) || 1));
    const baseTime = options?.submittedAtOverride
      ? new Date(options.submittedAtOverride).getTime()
      : Date.now();
    const validBaseTime = isNaN(baseTime) ? Date.now() : baseTime;
    const baseAnswers = JSON.parse(
      JSON.stringify(options?.answersOverride ?? sourceResponse.answers ?? {})
    );

    const duplicatedCopies: FormResponse[] = [];
    for (let i = 0; i < safeCount; i++) {
      const randSuffix = Math.random().toString(36).substring(2, 7);
      // Stagger by 1ms descending so newest copies stay cleanly ordered at the top
      const timestampIso = new Date(validBaseTime + (safeCount - 1 - i)).toISOString();
      duplicatedCopies.push({
        id: `resp-${Date.now()}-${i}-${randSuffix}`,
        formId: sourceResponse.formId,
        submittedAt: timestampIso,
        answers: JSON.parse(JSON.stringify(baseAnswers)),
        syncedToSheet: false,
      });
    }

    setResponses((prev) => [...duplicatedCopies, ...prev]);
    soundEffects.playDuckSound();
    showToast(
      `✅ Duplicated record ${safeCount} ${safeCount === 1 ? 'time' : 'times'}!`
    );

    try {
      await batchSaveResponsesToFirestore(duplicatedCopies);
    } catch (err) {
      console.error('Failed to batch save duplicated responses to Firestore:', err);
      showToast('Saved locally; Firestore sync will retry when online.');
    }

    if (
      options?.triggerChatAlerts &&
      activeForm?.chatNotificationRules &&
      activeForm.chatNotificationRules.length > 0
    ) {
      const activeSheetId = spreadsheetId || linkedSheetConfig?.spreadsheetId;
      const sheetUrl = activeSheetId
        ? `https://docs.google.com/spreadsheets/d/${activeSheetId}`
        : undefined;
      for (const copy of duplicatedCopies) {
        try {
          await dispatchFormSubmissionChatAlerts(activeForm, copy, sheetUrl);
        } catch (err) {
          console.warn('Google Chat dispatch warning for duplicated record:', err);
        }
      }
    }
  };

  // Delete single response
  const handleDeleteResponse = async (responseId: string) => {
    setResponses((prev) => prev.filter((r) => r.id !== responseId));
    showToast('Response deleted.');
    try {
      await deleteResponseFromFirestore(responseId);
    } catch (err) {
      console.warn('Firestore delete error:', err);
    }
  };

  // Clear all responses for this form
  const handleClearAllResponses = async () => {
    if (!activeForm) return;
    const toDelete = responses.filter((r) => r.formId === activeForm.id);
    setResponses((prev) => prev.filter((r) => r.formId !== activeForm.id));
    showToast('All responses cleared for this form.');
    for (const r of toDelete) {
      try {
        await deleteResponseFromFirestore(r.id);
      } catch {
        // ignore
      }
    }
  };

  // Remove all saved responses and reset data across storage and Firestore
  const handleRemoveAllSavedData = async () => {
    clearAllStoredData();
    setResponses([]);
    showToast('All saved responses have been cleared.');
    try {
      await clearAllFirestoreResponses();
    } catch (err) {
      console.warn('Firestore clear error:', err);
    }
  };

  // Create Form in state and Firestore, syncing globally to all browsers
  const handleCreateForm = async (newForm: FormDefinition) => {
    setForms((prev) => [newForm, ...prev]);
    setActiveFormId(newForm.id);
    setActiveTab('builder');
    showToast(`Created form "${newForm.title}"`);
    try {
      await saveFormToFirestore(newForm);
      await saveActiveFormIdToFirestore(newForm.id);
    } catch (err) {
      console.warn('Firestore form creation error:', err);
    }
  };

  // Delete Form completely, remove responses, unlink and delete connected Google Sheet
  const handleDeleteForm = async (formId: string) => {
    const targetForm = forms.find((f) => f.id === formId);
    const formTitle = targetForm?.title || 'Form';

    // 1. Remove associated responses from state and database
    setResponses((prev) => prev.filter((r) => r.formId !== formId));

    // 2. Remove form from state
    const remaining = forms.filter((f) => f.id !== formId);
    setForms(remaining);

    if (activeFormId === formId) {
      const nextId = remaining[0]?.id || '';
      setActiveFormId(nextId);
      if (nextId) {
        saveActiveFormIdToFirestore(nextId);
      } else {
        saveActiveFormIdToFirestore('');
      }
    }

    // 3. User explicit instruction: "unlink and delete the google sheet which is linked"
    const currentSheetId = spreadsheetId || linkedSheetConfig?.spreadsheetId;
    let sheetActionNote = '';

    if (currentSheetId) {
      const token =
        getCachedAccessToken() ||
        (linkedSheetConfig?.sharedAccessToken &&
        (!linkedSheetConfig?.tokenExpiresAt || Date.now() < linkedSheetConfig.tokenExpiresAt)
          ? linkedSheetConfig.sharedAccessToken
          : null);

      if (token) {
        try {
          await deleteSpreadsheetFile(token, currentSheetId);
          sheetActionNote = ' Connected Google Sheet was deleted from Drive and unlinked.';
        } catch (e) {
          console.warn('Error deleting Google Sheet file:', e);
        }
      }

      // Unlink locally and in Firestore
      await handleSpreadsheetDisconnected();
    }

    showToast(`Form "${formTitle}" completely deleted.${sheetActionNote}`);

    // 4. Delete form from Firestore
    try {
      await deleteFormFromFirestore(formId);
    } catch (err) {
      console.warn('Firestore delete form error:', err);
    }
  };

  // Select a form and sync globally
  const handleSelectForm = (id: string) => {
    setActiveFormId(id);
    saveActiveFormIdToFirestore(id);
    setActiveTab('charts');
  };

  // Share Universal Main App URL with direct form link
  const handleCopyShareLink = () => {
    const cleanUrl = activeForm
      ? `${window.location.origin}${window.location.pathname}?form=${encodeURIComponent(activeForm.id)}`
      : `${window.location.origin}${window.location.pathname}`;
    navigator.clipboard.writeText(cleanUrl);
    showToast('Form URL copied: ' + cleanUrl);
  };

  // Connected spreadsheet handler
  const handleSpreadsheetConnected = async (id: string, name?: string, token?: string) => {
    saveSpreadsheetId(id);
    setSpreadsheetId(id);
    const config: LinkedSheetConfig = {
      spreadsheetId: id,
      spreadsheetName: name || APP_SPREADSHEET_NAME,
      spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${id}`,
      linkedBy: googleUser?.email || 'admin',
      linkedAt: new Date().toISOString(),
      sharedAccessToken: token || getCachedAccessToken() || undefined,
      tokenExpiresAt: Date.now() + 3550 * 1000,
    };
    setLinkedSheetConfig(config);
    try {
      await saveLinkedSheetConfig(config);
    } catch (e) {
      console.error('Failed to save sheet config to Firestore:', e);
    }

    // Persist all forms with their created fields to Firestore immediately
    if (forms.length > 0) {
      for (const f of forms) {
        try {
          await saveFormToFirestore(f);
        } catch (err) {
          console.warn('Failed saving form on sheet connect:', err);
        }
      }
    }

    // Push all forms and fields directly into the connected Google Sheet
    const effectiveToken = token || getCachedAccessToken() || config.sharedAccessToken;
    if (effectiveToken && id && (forms.length > 0 || responses.length > 0)) {
      try {
        await syncAllToSpreadsheet(effectiveToken, id, forms, responses);
        showToast('Google Sheet linked and all form fields synced!');
      } catch (syncErr) {
        console.warn('Initial sync to Google Sheet error:', syncErr);
        showToast('Google Sheet linked permanently!');
      }
    } else {
      showToast('Google Sheet permanently linked as single source of truth!');
    }
  };

  // Disconnect spreadsheet handler
  const handleSpreadsheetDisconnected = async () => {
    saveSpreadsheetId(null);
    setSpreadsheetId(null);
    setLinkedSheetConfig(null);
    try {
      await unlinkAndClearGoogleSheetConfig();
      showToast('Google Sheet unlinked.');
    } catch (e) {
      console.error('Failed to remove sheet config from Firestore:', e);
    }
  };

  const activeSpreadsheetId = spreadsheetId || linkedSheetConfig?.spreadsheetId;

  // Render when NO forms exist yet (e.g. after complete deletion or clean start)
  if (!activeForm || forms.length === 0) {
    return (
      <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col font-sans">
        {/* Simple Top Bar */}
        <header className="bg-white border-b border-slate-200 px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <PeppyDuckLogo size={32} withContainer />
            <span className="text-base font-bold text-slate-900 tracking-tight">
              PeppyForm
            </span>
          </div>
        </header>

        {/* Empty State */}
        <main className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-md w-full text-center bg-white rounded-2xl border border-slate-200 shadow-sm p-8 space-y-4">
            <div className="w-16 h-16 mx-auto flex items-center justify-center">
              <PeppyDuckLogo size={56} />
            </div>
            <h3 className="text-xl font-bold text-slate-900">No Forms Found</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              You don&apos;t have any active forms right now. Start building a fresh form from scratch with zero sample clutter.
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => {
                  const newBlank = createBlankForm('My Custom Form');
                  handleCreateForm(newBlank);
                  setIsBuilderUnlocked(true);
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-xs transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Create New Form From Scratch
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col font-sans selection:bg-indigo-100 selection:text-indigo-900">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white text-xs font-medium px-4 py-2.5 rounded-xl shadow-lg flex items-center gap-2 transition-all transform animate-in fade-in slide-in-from-bottom-2">
          <Check className="w-4 h-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Top Navigation */}
      <Navbar
        forms={forms}
        activeForm={activeForm}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onOpenFormManager={() => setShowManagerModal(true)}
        responseCount={activeResponses.length}
        isBuilderUnlocked={isBuilderUnlocked}
        onUnlockRequest={() => setShowAdminUnlockModal(true)}
        onLockToggle={() => {
          setIsBuilderUnlocked(false);
          if (activeTab === 'builder' || activeTab === 'responses') {
            setActiveTab('charts');
          }
          showToast('Admin options locked.');
        }}
        onOpenGoogleSync={() => setShowGoogleSyncModal(true)}
        isGoogleConnected={!!googleUser}
        hasSpreadsheetLinked={!!activeSpreadsheetId}
        activeSpreadsheetId={activeSpreadsheetId}
        onDeleteCurrentForm={() => handleDeleteForm(activeForm.id)}
        onOpenChatAlerts={handleOpenChatAlerts}
        onOpenDailyReports={handleOpenDailyReports}
        dailySchedules={dailySchedules}
        onShareFormUrl={handleCopyShareLink}
        onFetchFromSheets={handleFetchFromSheets}
        isAutoSyncing={isAutoSyncing}
      />

      {/* Cloud Persistence Context Bar */}
      <div className="bg-white border-b border-slate-200/80 px-4 sm:px-6 py-2 text-xs">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          {activeSpreadsheetId ? (
            <div className="flex items-center gap-2 flex-wrap">
              <span className="flex items-center gap-1.5 font-semibold text-slate-900">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                <span>Google Sheet:</span>
              </span>
              <span className="text-slate-800 font-medium">Single Source of Truth</span>

              {googleUser ? (
                <span className="text-[11px] text-slate-400">({googleUser.email})</span>
              ) : (
                <span className="text-[11px] text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                  Permanently Linked
                </span>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-amber-500" />
              <FileSpreadsheet className="w-4 h-4 text-amber-600 shrink-0" />
              <span className="text-slate-900 font-semibold">
                Google Sheet Not Connected:
              </span>
              <span className="text-slate-600">
                Connect your Google Sheet in Admin Options to store all submissions across devices.
              </span>
            </div>
          )}

          <div className="text-[11px] text-slate-500 flex items-center gap-2">
            <span>Form: <strong className="text-slate-700">{activeForm.title}</strong></span>
            <span>•</span>
            <span>{activeResponses.length} response{activeResponses.length === 1 ? '' : 's'} recorded</span>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <main className="flex-1 px-4 sm:px-6 pt-6">
        {activeTab === 'charts' && (
          <VisualCharts
            form={activeForm}
            responses={responses}
            onGoToFill={() => setActiveTab('fill')}
            onUpdateForm={handleUpdateForm}
            onOpenChatAlerts={() => setShowChatAlertsModal(true)}
          />
        )}

        {activeTab === 'builder' &&
          (isBuilderUnlocked ? (
            <FormBuilder
              form={activeForm}
              onUpdateForm={handleUpdateForm}
              onPreviewForm={() => setActiveTab('fill')}
              onViewCharts={() => setActiveTab('charts')}
              onLockPage={() => {
                setIsBuilderUnlocked(false);
                showToast('Form Builder locked.');
              }}
              onDeleteForm={() => handleDeleteForm(activeForm.id)}
              onOpenChatAlerts={() => setShowChatAlertsModal(true)}
            />
          ) : (
            <BuildFormLockScreen
              onUnlock={() => {
                setIsBuilderUnlocked(true);
                showToast('Form Builder unlocked.');
              }}
              onGoBack={() => setActiveTab('charts')}
            />
          ))}

        {activeTab === 'fill' && (
          <FormFiller
            form={activeForm}
            onSubmitResponse={handleSubmitResponse}
            onDuplicateResponse={handleDuplicateResponse}
            onViewCharts={() => setActiveTab('charts')}
            existingResponses={activeResponses}
          />
        )}

        {activeTab === 'responses' &&
          (isBuilderUnlocked ? (
            <ResponsesTable
              form={activeForm}
              responses={responses}
              onDeleteResponse={handleDeleteResponse}
              onClearAllResponses={handleClearAllResponses}
              onGoToFill={() => setActiveTab('fill')}
              onUpdateResponse={handleUpdateResponse}
              onDuplicateResponse={handleDuplicateResponse}
              onUpdateForm={handleUpdateForm}
            />
          ) : (
            <BuildFormLockScreen
              title="Responses Data is Locked"
              description="Viewing raw submission tables, records, and exports is password protected. Enter the administrator password to unlock."
              onUnlock={() => {
                setIsBuilderUnlocked(true);
                showToast('Admin options unlocked.');
              }}
              onGoBack={() => setActiveTab('charts')}
            />
          ))}
      </main>

      {/* Password Prompt Modal for Unlocking Admin Options */}
      <PasswordPromptModal
        isOpen={showAdminUnlockModal}
        title="Unlock Admin Options"
        description="Enter the administrator password to access Form Builder, Responses Data, Form Management, and Google Sheets settings."
        actionButtonLabel="Unlock Admin Options"
        onConfirm={() => {
          setIsBuilderUnlocked(true);
          setShowAdminUnlockModal(false);
          showToast('Admin options unlocked.');
        }}
        onClose={() => setShowAdminUnlockModal(false)}
      />

      {/* Form Manager Modal */}
      {showManagerModal && (
        <FormManagerModal
          forms={forms}
          activeFormId={activeForm.id}
          onSelectForm={handleSelectForm}
          onCreateForm={handleCreateForm}
          onDeleteForm={handleDeleteForm}
          onRemoveAllData={handleRemoveAllSavedData}
          onClose={() => setShowManagerModal(false)}
        />
      )}

      {/* Google Sheets Cloud Storage & Sync Modal */}
      <GoogleSheetsSyncModal
        isOpen={showGoogleSyncModal}
        onClose={() => setShowGoogleSyncModal(false)}
        currentUser={googleUser}
        accessToken={getCachedAccessToken()}
        onAuthSuccess={(user, token) => {
          setGoogleUser(user);
          if (token && activeSpreadsheetId) {
            handleSpreadsheetConnected(activeSpreadsheetId, APP_SPREADSHEET_NAME, token);
          }
        }}
        onAuthLogout={() => {
          logout();
          setGoogleUser(null);
        }}
        spreadsheetId={activeSpreadsheetId || null}
        onSpreadsheetConnected={handleSpreadsheetConnected}
        onSpreadsheetDisconnected={handleSpreadsheetDisconnected}
        forms={forms}
        responses={responses}
        onDataImported={(newForms, newResponses) => {
          if (newForms.length > 0) {
            setForms(newForms);
            newForms.forEach((f) => saveFormToFirestore(f).catch(console.warn));
          }
          if (newResponses.length > 0) setResponses(newResponses);
        }}
        showToast={showToast}
      />

      {/* Google Chat Notification Rules & Message Designer Modal */}
      {activeForm && (
        <GoogleChatRulesModal
          isOpen={showChatAlertsModal}
          onClose={() => setShowChatAlertsModal(false)}
          form={activeForm}
          onUpdateForm={handleUpdateForm}
          showToast={showToast}
          spreadsheetUrl={
            spreadsheetId || linkedSheetConfig?.spreadsheetId
              ? `https://docs.google.com/spreadsheets/d/${spreadsheetId || linkedSheetConfig?.spreadsheetId}`
              : undefined
          }
          initialTab={chatAlertsInitialTab}
          onOpenDailyReports={() => {
            setShowChatAlertsModal(false);
            handleOpenDailyReports('designer', 'default');
          }}
        />
      )}

      {/* Staff Daily Shift Reports Modal */}
      {activeForm && (
        <DailyReportManagerModal
          isOpen={showDailyReportsModal}
          onClose={() => setShowDailyReportsModal(false)}
          form={activeForm}
          onUpdateForm={handleUpdateForm}
          responses={responses}
          schedules={dailySchedules}
          defaultWebhookUrl={defaultChatWebhook || activeForm.defaultChatWebhookUrl || ''}
          onUpdateSchedules={handleUpdateDailySchedules}
          showToast={showToast}
          spreadsheetUrl={
            spreadsheetId || linkedSheetConfig?.spreadsheetId
              ? `https://docs.google.com/spreadsheets/d/${spreadsheetId || linkedSheetConfig?.spreadsheetId}`
              : undefined
          }
          initialTab={dailyReportsInitialTab}
          initialTargetPersonId={dailyReportsInitialTargetId}
          onOpenMessageDesigner={() => {
            setShowDailyReportsModal(false);
            handleOpenChatAlerts('designer');
          }}
        />
      )}
    </div>
  );
}
