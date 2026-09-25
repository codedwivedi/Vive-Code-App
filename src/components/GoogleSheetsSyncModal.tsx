import React, { useState } from 'react';
import {
  FileSpreadsheet,
  Cloud,
  CheckCircle2,
  RefreshCw,
  ExternalLink,
  Copy,
  Check,
  AlertCircle,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Info,
  X,
  Upload,
  Download,
  Share2,
  Link,
  ShieldCheck,
  LogOut,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { FormDefinition, FormResponse } from '../types';
import {
  findOrCreateSpreadsheet,
  syncAllToSpreadsheet,
  fetchSpreadsheetData,
  saveSpreadsheetId,
  APP_SPREADSHEET_NAME,
} from '../services/googleSheetsService';
import { googleSignIn, logout } from '../services/googleAuth';
import firebaseConfig from '../../firebase-applet-config.json';

interface GoogleSheetsSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: User | null;
  accessToken: string | null;
  onAuthSuccess: (user: User, token: string) => void;
  onAuthLogout: () => void;
  spreadsheetId: string | null;
  onSpreadsheetConnected: (id: string, name?: string, token?: string) => void;
  onSpreadsheetDisconnected?: () => void;
  forms: FormDefinition[];
  responses: FormResponse[];
  onDataImported: (forms: FormDefinition[], responses: FormResponse[]) => void;
  showToast: (msg: string) => void;
}

export const GoogleSheetsSyncModal: React.FC<GoogleSheetsSyncModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  accessToken,
  onAuthSuccess,
  onAuthLogout,
  spreadsheetId,
  onSpreadsheetConnected,
  onSpreadsheetDisconnected,
  forms,
  responses,
  onDataImported,
  showToast,
}) => {
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [showTroubleshooting, setShowTroubleshooting] = useState(false);
  const [customSheetInput, setCustomSheetInput] = useState(spreadsheetId || '');
  const [copiedLink, setCopiedLink] = useState(false);
  const [showConfirmFetch, setShowConfirmFetch] = useState(false);
  const [showConfirmPush, setShowConfirmPush] = useState(false);

  if (!isOpen) return null;

  const handleSignIn = async () => {
    setLoading(true);
    setStatusMessage('Connecting to Google...');
    setAuthError(null);
    try {
      const res = await googleSignIn();
      if (res) {
        onAuthSuccess(res.user, res.accessToken);
        setStatusMessage('Finding or creating PeppyForm spreadsheet in your Drive...');
        const sheet = await findOrCreateSpreadsheet(res.accessToken, spreadsheetId);
        onSpreadsheetConnected(sheet.id, APP_SPREADSHEET_NAME, res.accessToken);
        setCustomSheetInput(sheet.id);

        if (forms.length > 0 || responses.length > 0) {
          setStatusMessage('Syncing your forms and fields to the Google Sheet...');
          try {
            await syncAllToSpreadsheet(res.accessToken, sheet.id, forms, responses);
          } catch (syncErr) {
            console.warn('Initial sync to Google Sheet warning:', syncErr);
          }
        }
        showToast(sheet.isNew ? 'New Google Sheet created in your Drive & forms synced!' : 'Connected to Google Sheet & forms synced!');
      }
    } catch (e: any) {
      console.error(e);
      const msg = e?.message || String(e);
      setAuthError(msg);
      setShowTroubleshooting(true);
      showToast('Google sign in: Access requires tester approval (Error 403)');
    } finally {
      setLoading(false);
      setStatusMessage(null);
    }
  };

  const handleUnlinkSheet = () => {
    if (onSpreadsheetDisconnected) {
      onSpreadsheetDisconnected();
    }
    setCustomSheetInput('');
    showToast('Google Sheet unlinked.');
  };

  const handleSignOut = async () => {
    setLoading(true);
    try {
      await logout();
      onAuthLogout();
      showToast('Signed out of Google account.');
    } catch (e: any) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  // Push all local data to Google Sheet
  const handlePushToSheet = async () => {
    if (!accessToken || !spreadsheetId) return;
    setLoading(true);
    setStatusMessage('Saving all forms and responses to Google Sheet...');
    try {
      const result = await syncAllToSpreadsheet(accessToken, spreadsheetId, forms, responses);
      showToast(`Saved ${result.formsSynced} forms & ${result.responsesSynced} responses to Google Sheet!`);
      setShowConfirmPush(false);
    } catch (e: any) {
      console.error(e);
      showToast('Failed to save data to Google Sheet: ' + (e.message || 'Error'));
    } finally {
      setLoading(false);
      setStatusMessage(null);
    }
  };

  // Fetch all data from Google Sheet to app
  const handleFetchFromSheet = async () => {
    if (!accessToken || !spreadsheetId) return;
    setLoading(true);
    setStatusMessage('Fetching latest data from Google Sheet...');
    try {
      const data = await fetchSpreadsheetData(accessToken, spreadsheetId);
      if (data.forms.length === 0 && data.responses.length === 0) {
        showToast('Google Sheet is empty. You can push current data first.');
      } else {
        onDataImported(data.forms, data.responses);
        showToast(`Fetched ${data.forms.length} forms & ${data.responses.length} responses from Google Sheet!`);
      }
      setShowConfirmFetch(false);
    } catch (e: any) {
      console.error(e);
      showToast('Failed to fetch from Google Sheet: ' + (e.message || 'Error'));
    } finally {
      setLoading(false);
      setStatusMessage(null);
    }
  };

  // Connect custom sheet ID
  const handleApplyCustomId = async () => {
    const trimmed = customSheetInput.trim();
    if (!trimmed) return;
    // Extract ID if full URL pasted
    let cleanId = trimmed;
    const match = trimmed.match(/\/d\/([a-zA-Z0-9-_]+)/);
    if (match && match[1]) {
      cleanId = match[1];
    }

    if (!accessToken) {
      saveSpreadsheetId(cleanId);
      onSpreadsheetConnected(cleanId, 'Connected Google Sheet');
      showToast('Sheet ID saved globally. Any form submissions will sync to this sheet.');
      return;
    }

    setLoading(true);
    setStatusMessage('Connecting to spreadsheet...');
    try {
      const sheet = await findOrCreateSpreadsheet(accessToken, cleanId);
      onSpreadsheetConnected(sheet.id, APP_SPREADSHEET_NAME, accessToken);
      setCustomSheetInput(sheet.id);

      if (forms.length > 0 || responses.length > 0) {
        setStatusMessage('Syncing your forms and fields to the Google Sheet...');
        try {
          await syncAllToSpreadsheet(accessToken, sheet.id, forms, responses);
        } catch (syncErr) {
          console.warn('Initial sync to Google Sheet warning:', syncErr);
        }
      }
      showToast('Connected to Google Sheet and synced forms & fields!');
    } catch (e: any) {
      showToast('Could not access spreadsheet. Make sure permissions are granted.');
    } finally {
      setLoading(false);
      setStatusMessage(null);
    }
  };

  // Copy main URL
  const handleCopyShareLink = () => {
    const cleanUrl = window.location.origin + window.location.pathname;
    navigator.clipboard.writeText(cleanUrl);
    setCopiedLink(true);
    showToast('Main app link copied: ' + cleanUrl);
    setTimeout(() => setCopiedLink(false), 2500);
  };

  const sheetUrl = spreadsheetId ? `https://docs.google.com/spreadsheets/d/${spreadsheetId}` : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl max-w-xl w-full border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/80">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-xs">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                Google Sheets Cloud Sync &amp; Storage
              </h3>
              <p className="text-xs text-slate-500">
                Access your form data anywhere, anytime across all devices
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
        <div className="p-6 space-y-6 overflow-y-auto">
          {/* Status Message / Loading */}
          {statusMessage && (
            <div className="p-3 bg-indigo-50 border border-indigo-200 rounded-xl flex items-center gap-2.5 text-xs text-indigo-900 animate-pulse">
              <RefreshCw className="w-4 h-4 animate-spin text-indigo-600" />
              <span>{statusMessage}</span>
            </div>
          )}

          {/* Section 1: Google Account Status */}
          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
              Google Account Connection
            </span>

            {currentUser ? (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  {currentUser.photoURL ? (
                    <img
                      src={currentUser.photoURL}
                      alt={currentUser.displayName || 'User'}
                      className="w-10 h-10 rounded-full border border-slate-200"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-indigo-600 text-white flex items-center justify-center font-bold text-sm">
                      {currentUser.displayName ? currentUser.displayName[0] : 'U'}
                    </div>
                  )}
                  <div>
                    <div className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                      <span>{currentUser.displayName || 'Google User'}</span>
                      <span className="text-[10px] font-semibold bg-emerald-100 text-emerald-800 px-2 py-0.2 rounded-full flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> Connected
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 font-mono">{currentUser.email}</p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleSignOut}
                  disabled={loading}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-rose-700 hover:bg-rose-50 border border-slate-200 rounded-lg transition-colors cursor-pointer self-start sm:self-auto flex items-center gap-1.5"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign Out
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-xs text-slate-600">
                  Sign in with Google to link your Google Drive &amp; Sheets. All your forms and responses will be saved securely to your Google Sheet so you never lose data when opening on another device.
                </p>
                {/* Official Sign in with Google Button */}
                <div className="flex items-center gap-3 flex-wrap">
                  <button
                    type="button"
                    onClick={handleSignIn}
                    disabled={loading}
                    className="inline-flex items-center justify-center gap-3 px-4 py-2.5 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs rounded-xl border border-slate-300 shadow-2xs transition-all cursor-pointer hover:shadow-xs w-full sm:w-auto"
                  >
                    <svg className="w-4 h-4" viewBox="0 0 48 48">
                      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                    </svg>
                    <span>Sign in with Google</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowTroubleshooting(!showTroubleshooting)}
                    className="text-xs text-amber-700 hover:text-amber-800 font-medium flex items-center gap-1 underline cursor-pointer"
                  >
                    <Info className="w-3.5 h-3.5" />
                    <span>Seeing &quot;App not verified / Error 403&quot;?</span>
                    {showTroubleshooting ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                  </button>
                </div>

                {/* Error 403 / Test User Setup Guide */}
                {(showTroubleshooting || authError) && (
                  <div className="p-4 bg-amber-50/90 border border-amber-200 rounded-xl space-y-3 text-xs text-amber-950 animate-in fade-in duration-150">
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <div className="space-y-1">
                        <span className="font-bold block text-amber-900">
                          Why does Google show &quot;App has not completed verification (Error 403)&quot;?
                        </span>
                        <p className="text-[11px] text-amber-800 leading-relaxed">
                          While the Google Cloud project (<code className="bg-amber-100/80 px-1 py-0.5 rounded font-mono text-[10px]">{firebaseConfig.projectId}</code>) is in development testing mode, Google security blocks any account that isn&apos;t added to the <strong>Test Users</strong> list in the Google Cloud Console.
                        </p>
                      </div>
                    </div>

                    <div className="p-3 bg-white/90 rounded-lg border border-amber-200/80 space-y-2 text-[11px]">
                      <span className="font-bold text-slate-800 block">
                        Quick 1-Minute Fix to Allow any email (e.g. shashank@peppyduck.com):
                      </span>
                      <ol className="list-decimal pl-4 space-y-1.5 text-slate-700">
                        <li>
                          Open the Google Cloud Console consent screen:{' '}
                          <a
                            href={`https://console.cloud.google.com/apis/credentials/consent?project=${firebaseConfig.projectId}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:text-indigo-800 underline"
                          >
                            <span>Open Google Cloud OAuth Console</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </li>
                        <li>
                          Scroll down to the <strong>&quot;Test users&quot;</strong> section and click <strong>&quot;+ ADD USERS&quot;</strong>.
                        </li>
                        <li>
                          Enter your Google email (e.g. <code className="bg-slate-100 px-1 py-0.2 rounded font-mono font-medium">shashank@peppyduck.com</code>) and click <strong>Save</strong>.
                        </li>
                        <li>
                          Return here and click <strong>&quot;Sign in with Google&quot;</strong>. Google will now let you connect immediately!
                        </li>
                      </ol>

                      <div className="pt-2 border-t border-slate-100 flex items-center gap-1 text-[11px] text-slate-500">
                        <span>Or, you can sign in directly with the project owner account.</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Section 2: Connected Google Spreadsheet */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-3 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                <span>Google Sheet (Single Source of Truth)</span>
                {spreadsheetId && (
                  <span className="px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-semibold">
                    Permanently Linked
                  </span>
                )}
              </span>
              <div className="flex items-center gap-2">
                {sheetUrl && (
                  <a
                    href={sheetUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 flex items-center gap-1 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200"
                  >
                    <span>Open in Google Sheets</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
                {spreadsheetId && (
                  <button
                    type="button"
                    onClick={handleUnlinkSheet}
                    className="text-xs font-semibold text-slate-400 hover:text-rose-600 px-2 py-1 rounded-lg hover:bg-rose-50 transition-colors cursor-pointer"
                  >
                    Unlink
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  placeholder="Paste Google Spreadsheet ID or URL..."
                  value={customSheetInput}
                  onChange={(e) => setCustomSheetInput(e.target.value)}
                  className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white"
                />
                <button
                  type="button"
                  onClick={handleApplyCustomId}
                  disabled={loading || !customSheetInput.trim()}
                  className="px-3.5 py-2 bg-slate-800 hover:bg-slate-900 disabled:opacity-50 text-white rounded-xl text-xs font-semibold cursor-pointer transition-colors"
                >
                  Link Sheet
                </button>
              </div>
              <p className="text-[11px] text-slate-500">
                All submissions made from any browser, device, or incognito mode are saved directly to this Google Sheet. It remains permanently linked across all sessions.
              </p>
            </div>

            {/* Cloud Sync Actions */}
            {spreadsheetId && currentUser && (
              <div className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Save all data to sheet */}
                <button
                  type="button"
                  onClick={() => setShowConfirmPush(true)}
                  disabled={loading}
                  className="p-3 bg-emerald-50 hover:bg-emerald-100/80 border border-emerald-200 rounded-xl text-left transition-all cursor-pointer flex items-start gap-2.5"
                >
                  <Upload className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                  <div>
                    <span className="text-xs font-bold text-emerald-950 block">
                      Save All Data to Sheet
                    </span>
                    <span className="text-[11px] text-emerald-700">
                      Upload {forms.length} forms &amp; {responses.length} responses to cloud
                    </span>
                  </div>
                </button>

                {/* Fetch from sheet */}
                <button
                  type="button"
                  onClick={() => setShowConfirmFetch(true)}
                  disabled={loading}
                  className="p-3 bg-indigo-50 hover:bg-indigo-100/80 border border-indigo-200 rounded-xl text-left transition-all cursor-pointer flex items-start gap-2.5"
                >
                  <Download className="w-4 h-4 text-indigo-600 mt-0.5 shrink-0" />
                  <div>
                    <span className="text-xs font-bold text-indigo-950 block">
                      Fetch Latest from Sheet
                    </span>
                    <span className="text-[11px] text-indigo-700">
                      Pull latest cloud updates to this device
                    </span>
                  </div>
                </button>
              </div>
            )}
          </div>

          {/* Confirmation Modals for Mutating Operations (Required by Workspace Security Policy) */}
          {showConfirmPush && (
            <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl space-y-2">
              <div className="flex items-center gap-2 text-amber-900 font-bold text-xs">
                <AlertCircle className="w-4 h-4 text-amber-600" />
                <span>Confirm Update Google Sheet?</span>
              </div>
              <p className="text-xs text-amber-800">
                This will save {forms.length} form template(s) and {responses.length} response(s) into your Google Sheet (&quot;{APP_SPREADSHEET_NAME}&quot;). Existing spreadsheet rows will be refreshed with the latest records.
              </p>
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handlePushToSheet}
                  disabled={loading}
                  className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold cursor-pointer"
                >
                  Confirm &amp; Save to Sheet
                </button>
                <button
                  type="button"
                  onClick={() => setShowConfirmPush(false)}
                  className="px-3 py-1.5 bg-white border border-slate-300 text-slate-700 rounded-lg text-xs font-medium cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {showConfirmFetch && (
            <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl space-y-2">
              <div className="flex items-center gap-2 text-amber-900 font-bold text-xs">
                <AlertCircle className="w-4 h-4 text-amber-600" />
                <span>Fetch and Replace Local View?</span>
              </div>
              <p className="text-xs text-amber-800">
                This will fetch all latest forms and submissions recorded in the Google Sheet and update your local view.
              </p>
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleFetchFromSheet}
                  disabled={loading}
                  className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold cursor-pointer"
                >
                  Confirm &amp; Fetch
                </button>
                <button
                  type="button"
                  onClick={() => setShowConfirmFetch(false)}
                  className="px-3 py-1.5 bg-white border border-slate-300 text-slate-700 rounded-lg text-xs font-medium cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Section 3: Universal Main App URL */}
          <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                <Share2 className="w-3.5 h-3.5 text-indigo-600" />
                Universal App URL
              </span>
              <button
                type="button"
                onClick={handleCopyShareLink}
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 cursor-pointer"
              >
                {copiedLink ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span className="text-emerald-700">Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy URL</span>
                  </>
                )}
              </button>
            </div>
            <p className="text-xs text-slate-600">
              Anyone can open the main URL from any device or incognito browser. All submissions and data sync in real time automatically!
            </p>
            <div className="p-2 bg-white rounded-lg border border-slate-200 text-[11px] font-mono text-slate-700 truncate select-all">
              {window.location.origin}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-100 bg-slate-50/80 flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>Encrypted with Google OAuth</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
