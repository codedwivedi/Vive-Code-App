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
import {
  Check,
  FileSpreadsheet,
  RefreshCw,
  ExternalLink,
  Share2,
  ChevronRight,
  Plus,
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

    return () => {
      unsubForms();
      unsubActiveId();
      unsubResponses();
      unsubConfig();
      unsubAuth();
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
        onDeleteCurrentForm={() => handleDeleteForm(activeForm.id)}
        onOpenChatAlerts={() => setShowChatAlertsModal(true)}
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
                Connect your Google Sheet to permanently store all form submissions across all devices and incognito mode.
              </span>
            </div>
          )}

          <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
            <button
              type="button"
              onClick={handleCopyShareLink}
              className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-medium transition-colors cursor-pointer"
              title="Copy universal URL for this form"
            >
              <Share2 className="w-3 h-3 text-slate-500" />
              <span>Share Form URL</span>
            </button>

            {activeSpreadsheetId ? (
              <>
                <button
                  type="button"
                  onClick={handleFetchFromSheets}
                  disabled={isAutoSyncing}
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-medium transition-colors cursor-pointer disabled:opacity-50"
                  title="Fetch and pull latest submissions from Google Sheet"
                >
                  <RefreshCw
                    className={`w-3 h-3 ${isAutoSyncing ? 'animate-spin text-indigo-600' : 'text-slate-500'}`}
                  />
                  <span>{isAutoSyncing ? 'Fetching...' : 'Fetch Sheet'}</span>
                </button>

                <a
                  href={`https://docs.google.com/spreadsheets/d/${activeSpreadsheetId}/edit`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-lg text-xs font-medium transition-colors cursor-pointer"
                  title="Open live Google Sheet in new tab"
                >
                  <ExternalLink className="w-3 h-3 text-emerald-600" />
                  <span>Open Sheet</span>
                </a>

                <button
                  type="button"
                  onClick={() => setShowGoogleSyncModal(true)}
                  className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 underline cursor-pointer ml-1"
                >
                  Manage
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setShowGoogleSyncModal(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg text-xs font-medium transition-colors cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                <span>Connect Google Sheet</span>
                <ChevronRight className="w-3 h-3 text-slate-400" />
              </button>
            )}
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

      {/* Google Chat Notification Rules Modal */}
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
        />
      )}
    </div>
  );
}
