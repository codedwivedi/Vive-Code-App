import React, { useState, useRef, useEffect } from 'react';
import { ViewTab, FormDefinition, PersonDailyReportSchedule } from '../types';
import { PeppyDuckLogo } from './PeppyDuckLogo';
import { soundEffects } from '../utils/soundEffects';
import {
  BarChart3,
  PenTool,
  Send,
  Table,
  ChevronDown,
  Lock,
  Unlock,
  Layers,
  FileSpreadsheet,
  Plus,
  Shield,
  Trash2,
  MessageSquare,
  Calendar,
  Share2,
  RefreshCw,
  ExternalLink,
  Sparkles,
  Palette,
  User,
} from 'lucide-react';

interface NavbarProps {
  forms: FormDefinition[];
  activeForm: FormDefinition;
  activeTab: ViewTab;
  onTabChange: (tab: ViewTab) => void;
  onOpenFormManager: () => void;
  responseCount: number;
  isBuilderUnlocked?: boolean;
  onUnlockRequest: () => void;
  onLockToggle: () => void;
  onOpenGoogleSync: () => void;
  isGoogleConnected?: boolean;
  hasSpreadsheetLinked?: boolean;
  activeSpreadsheetId?: string | null;
  onDeleteCurrentForm?: () => void;
  onOpenChatAlerts?: (initialTab?: 'rules' | 'designer') => void;
  onOpenDailyReports?: (initialTab?: 'schedules' | 'designer' | 'fields', targetPersonId?: string) => void;
  dailySchedules?: PersonDailyReportSchedule[];
  onShareFormUrl?: () => void;
  onFetchFromSheets?: () => void;
  isAutoSyncing?: boolean;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeForm,
  activeTab,
  onTabChange,
  onOpenFormManager,
  responseCount,
  isBuilderUnlocked = false,
  onUnlockRequest,
  onLockToggle,
  onOpenGoogleSync,
  hasSpreadsheetLinked = false,
  activeSpreadsheetId,
  onDeleteCurrentForm,
  onOpenChatAlerts,
  onOpenDailyReports,
  dailySchedules = [],
  onShareFormUrl,
  onFetchFromSheets,
  isAutoSyncing = false,
}) => {
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    if (isDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isDropdownOpen]);

  const handleAdminButtonClick = () => {
    if (!isBuilderUnlocked) {
      onUnlockRequest();
    } else {
      setIsDropdownOpen((prev) => !prev);
    }
  };

  const isCurrentTabAdmin = activeTab === 'builder' || activeTab === 'responses';

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        {/* Left: Brand & Active Form Name */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => soundEffects.playDuckSound()}
            title="PeppyDuck (Click to Quack! 🦆)"
            className="flex items-center gap-2.5 shrink-0 group cursor-pointer transition-transform active:scale-95 text-left border-none bg-transparent p-0"
          >
            <div className="transition-transform group-hover:rotate-6">
              <PeppyDuckLogo size={28} withContainer />
            </div>
            <span className="text-base font-bold text-slate-900 tracking-tight hidden sm:inline group-hover:text-indigo-600 transition-colors">
              PeppyForm
            </span>
          </button>

          <div className="h-4 w-px bg-slate-200 mx-0.5 hidden sm:block" />

          {/* Form Title display */}
          <div
            className="flex items-center gap-1.5 px-2.5 py-1 bg-slate-100 rounded-lg text-xs font-semibold text-slate-700 min-w-0 max-w-[160px] sm:max-w-xs truncate"
            title={`Active Form: ${activeForm.title}`}
          >
            <span className="truncate">{activeForm.title}</span>
          </div>
        </div>

        {/* Center: ONLY Visual Charts & Fill Form */}
        <nav className="flex items-center gap-1 p-1 bg-slate-100/90 rounded-xl border border-slate-200/60 shadow-2xs">
          <button
            onClick={() => onTabChange('charts')}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg transition-all cursor-pointer ${
              activeTab === 'charts'
                ? 'bg-white text-indigo-700 font-semibold shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>Visual Charts</span>
          </button>

          <button
            onClick={() => onTabChange('fill')}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg transition-all cursor-pointer ${
              activeTab === 'fill'
                ? 'bg-white text-indigo-700 font-semibold shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Send className="w-3.5 h-3.5" />
            <span>Fill Form</span>
          </button>
        </nav>

        {/* Right: The ONE Locked Button containing all remaining options */}
        <div className="relative" ref={dropdownRef}>
          <button
            onClick={handleAdminButtonClick}
            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-medium transition-all cursor-pointer border shadow-2xs ${
              isBuilderUnlocked
                ? isCurrentTabAdmin
                  ? 'bg-indigo-50 text-indigo-900 border-indigo-200 font-semibold'
                  : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-50'
                : 'bg-slate-100 hover:bg-slate-200/80 text-slate-700 border-slate-200'
            }`}
            title={
              isBuilderUnlocked
                ? 'Admin options unlocked. Click for Build Form, Data, Sheets, Reports & Alerts'
                : 'Password protected administrative controls (Password: Peppy)'
            }
          >
            {isBuilderUnlocked ? (
              <>
                <Unlock className="w-3.5 h-3.5 text-emerald-600" />
                <span className="font-semibold">
                  {activeTab === 'builder'
                    ? 'Build Form'
                    : activeTab === 'responses'
                    ? 'Responses Data'
                    : 'Admin Options'}
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-slate-500 transition-transform ${
                    isDropdownOpen ? 'rotate-180' : ''
                  }`}
                />
              </>
            ) : (
              <>
                <Lock className="w-3.5 h-3.5 text-amber-600" />
                <span>Admin Options</span>
                <span className="text-[10px] bg-amber-100 text-amber-800 font-semibold px-1.5 py-0.2 rounded-md">
                  Locked
                </span>
              </>
            )}
          </button>

          {/* Locked Options Dropdown Menu (revealed when unlocked) */}
          {isBuilderUnlocked && isDropdownOpen && (
            <div className="absolute right-0 mt-2 w-80 bg-white rounded-2xl border border-slate-200 shadow-2xl p-2.5 z-50 animate-in fade-in zoom-in-95 duration-150 max-h-[88vh] overflow-y-auto">
              <div className="px-3 py-2 border-b border-slate-100 flex items-center justify-between mb-1.5">
                <div className="flex items-center gap-2">
                  <Shield className="w-4 h-4 text-indigo-600" />
                  <span className="text-xs font-bold text-slate-900">Admin Options</span>
                </div>
                <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                  Unlocked
                </span>
              </div>

              {/* SECTION 1: FORM EDITING & DATA */}
              <div className="px-3 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                Form &amp; Data
              </div>
              <div className="space-y-0.5 mb-2">
                {/* 1. Build Form */}
                <button
                  onClick={() => {
                    onTabChange('builder');
                    setIsDropdownOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs transition-colors cursor-pointer text-left ${
                    activeTab === 'builder'
                      ? 'bg-indigo-50 text-indigo-900 font-semibold'
                      : 'hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <PenTool className="w-4 h-4 text-indigo-600 shrink-0" />
                    <div>
                      <div className="font-semibold text-slate-900">Build Form</div>
                      <div className="text-[11px] text-slate-400">
                        Edit questions, fields &amp; gradients
                      </div>
                    </div>
                  </div>
                </button>

                {/* 2. Responses Table */}
                <button
                  onClick={() => {
                    onTabChange('responses');
                    setIsDropdownOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs transition-colors cursor-pointer text-left ${
                    activeTab === 'responses'
                      ? 'bg-indigo-50 text-indigo-900 font-semibold'
                      : 'hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Table className="w-4 h-4 text-indigo-600 shrink-0" />
                    <div>
                      <div className="font-semibold text-slate-900">Responses Data</div>
                      <div className="text-[11px] text-slate-400">
                        View submission records &amp; export
                      </div>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono font-semibold bg-slate-100 text-slate-700 px-2 py-0.5 rounded-full">
                    {responseCount}
                  </span>
                </button>

                {/* 3. Manage Forms */}
                <button
                  onClick={() => {
                    onOpenFormManager();
                    setIsDropdownOpen(false);
                  }}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs hover:bg-slate-50 text-slate-700 transition-colors cursor-pointer text-left"
                >
                  <div className="flex items-center gap-2.5">
                    <Layers className="w-4 h-4 text-indigo-600 shrink-0" />
                    <div>
                      <div className="font-semibold text-slate-900">Manage Forms</div>
                      <div className="text-[11px] text-slate-400">
                        Switch, create or duplicate forms
                      </div>
                    </div>
                  </div>
                  <Plus className="w-3.5 h-3.5 text-slate-400" />
                </button>
              </div>

              {/* SECTION 2: GOOGLE CHAT WEBHOOKS & MESSAGE DESIGNERS */}
              <div className="px-3 pt-2 pb-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider border-t border-slate-100 flex items-center justify-between">
                <span>Google Chat Webhooks &amp; Designers</span>
                <span className="text-[9px] bg-indigo-50 text-indigo-700 px-1.5 py-0.2 rounded font-bold">
                  All Webhooks
                </span>
              </div>
              <div className="space-y-0.5 mb-2">
                {/* 1. Instant Alerts Webhooks & Rules */}
                {onOpenChatAlerts && (
                  <button
                    onClick={() => {
                      onOpenChatAlerts('rules');
                      setIsDropdownOpen(false);
                    }}
                    className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs hover:bg-indigo-50/70 text-slate-700 transition-colors cursor-pointer text-left group"
                  >
                    <div className="flex items-center gap-2.5">
                      <MessageSquare className="w-4 h-4 text-indigo-600 shrink-0" />
                      <div>
                        <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                          <span>Instant Alerts Webhook</span>
                          {activeForm.chatNotificationRules &&
                            activeForm.chatNotificationRules.filter((r) => r.enabled).length > 0 && (
                              <span className="px-1.5 py-0.2 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                                {activeForm.chatNotificationRules.filter((r) => r.enabled).length} rules
                              </span>
                            )}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          Triggers, submission rules &amp; alerts webhook URL
                        </div>
                      </div>
                    </div>
                  </button>
                )}

                {/* 2. Instant Alerts Message Designer */}
                {onOpenChatAlerts && (
                  <button
                    onClick={() => {
                      onOpenChatAlerts('designer');
                      setIsDropdownOpen(false);
                    }}
                    className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs hover:bg-indigo-50/70 text-slate-700 transition-colors cursor-pointer text-left group"
                  >
                    <div className="flex items-center gap-2.5">
                      <Palette className="w-4 h-4 text-indigo-600 shrink-0" />
                      <div>
                        <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                          <span>Instant Alerts Message Designer</span>
                          <span className="px-1.5 py-0.2 rounded-full bg-indigo-100 text-indigo-800 text-[10px] font-bold">
                            Studio
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400">
                          Design cards, colors, emojis &amp; live channel preview
                        </div>
                      </div>
                    </div>
                  </button>
                )}

                {/* 3. Daily Shift Reports & Webhooks */}
                {onOpenDailyReports && (
                  <button
                    onClick={() => {
                      onOpenDailyReports('schedules', 'default');
                      setIsDropdownOpen(false);
                    }}
                    className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs hover:bg-emerald-50/70 text-slate-700 transition-colors cursor-pointer text-left group"
                  >
                    <div className="flex items-center gap-2.5">
                      <Calendar className="w-4 h-4 text-emerald-600 shrink-0" />
                      <div>
                        <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                          <span>Daily Shift Reports (All Staff)</span>
                          <span className="px-1.5 py-0.2 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                            15m post-logout
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400">
                          Shift schedules, report times &amp; team webhook URL
                        </div>
                      </div>
                    </div>
                  </button>
                )}

                {/* 4. Daily Shift Report Message Designer */}
                {onOpenDailyReports && (
                  <button
                    onClick={() => {
                      onOpenDailyReports('designer', 'default');
                      setIsDropdownOpen(false);
                    }}
                    className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs hover:bg-emerald-50/70 text-slate-700 transition-colors cursor-pointer text-left group"
                  >
                    <div className="flex items-center gap-2.5">
                      <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
                      <div>
                        <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                          <span>Daily Shift Report Message Designer</span>
                          <span className="px-1.5 py-0.2 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                            Studio
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400">
                          Customize team shift card layout, tokens &amp; metrics
                        </div>
                      </div>
                    </div>
                  </button>
                )}

                {/* 5. Individual Staff Webhook Designers */}
                {onOpenDailyReports && (
                  <div className="p-2.5 rounded-xl border border-slate-200/90 bg-slate-50/80 space-y-2 mt-1">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <User className="w-3.5 h-3.5 text-indigo-600" />
                        <span className="font-bold text-xs text-slate-900">
                          Individual Staff Webhook Designers
                        </span>
                      </div>
                      <span className="text-[10px] text-slate-500 font-semibold">
                        Custom Webhooks
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 leading-snug">
                      Design &amp; customize dedicated webhook URLs &amp; cards for each person:
                    </div>

                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {(dailySchedules && dailySchedules.length > 0 ? dailySchedules : [
                        { id: 'person_tanya', name: 'Tanya' },
                        { id: 'person_samriddhi', name: 'Samriddhi' },
                        { id: 'person_shashank', name: 'Shashank' },
                      ]).map((person) => (
                        <button
                          key={person.id}
                          type="button"
                          onClick={() => {
                            onOpenDailyReports('designer', person.id);
                            setIsDropdownOpen(false);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-indigo-50 border border-slate-200 hover:border-indigo-300 text-slate-800 hover:text-indigo-900 rounded-lg text-xs font-semibold transition-all cursor-pointer shadow-2xs"
                          title={`Customize dedicated webhook and card design for ${person.name}`}
                        >
                          <Palette className="w-3 h-3 text-indigo-600" />
                          <span>{person.name}&apos;s Designer</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* SECTION 3: THE REMAINING ADMIN OPTIONS */}
              <div className="px-3 pt-2 pb-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider border-t border-slate-100">
                Sheets &amp; Sharing
              </div>
              <div className="space-y-0.5 mb-2">
                {/* 3. Share form URL */}
                {onShareFormUrl && (
                  <button
                    onClick={() => {
                      onShareFormUrl();
                      setIsDropdownOpen(false);
                    }}
                    className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs hover:bg-slate-50 text-slate-700 transition-colors cursor-pointer text-left"
                  >
                    <div className="flex items-center gap-2.5">
                      <Share2 className="w-4 h-4 text-blue-600 shrink-0" />
                      <div>
                        <div className="font-semibold text-slate-900">Share form URL</div>
                        <div className="text-[11px] text-slate-400">
                          Copy direct shareable link for respondents
                        </div>
                      </div>
                    </div>
                  </button>
                )}

                {/* 4. Fetch Sheet */}
                {onFetchFromSheets && (
                  <button
                    onClick={() => {
                      onFetchFromSheets();
                      setIsDropdownOpen(false);
                    }}
                    disabled={isAutoSyncing || !hasSpreadsheetLinked}
                    className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs hover:bg-slate-50 disabled:opacity-50 text-slate-700 transition-colors cursor-pointer text-left"
                  >
                    <div className="flex items-center gap-2.5">
                      <RefreshCw
                        className={`w-4 h-4 ${
                          isAutoSyncing ? 'animate-spin text-emerald-600' : 'text-emerald-600'
                        } shrink-0`}
                      />
                      <div>
                        <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                          <span>Fetch Sheet</span>
                          {isAutoSyncing && (
                            <span className="text-[10px] text-emerald-600 font-bold">
                              Syncing...
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          Pull latest responses from linked Google Sheet
                        </div>
                      </div>
                    </div>
                  </button>
                )}

                {/* 5. Open Sheet and Manage */}
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-2 space-y-1.5 mt-1">
                  <div className="flex items-center justify-between px-1">
                    <div className="flex items-center gap-2">
                      <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                      <span className="font-bold text-xs text-slate-900">Open Sheet and Manage</span>
                    </div>
                    {hasSpreadsheetLinked && (
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 pt-1">
                    {/* Open in Google Sheets button */}
                    {activeSpreadsheetId ? (
                      <a
                        href={`https://docs.google.com/spreadsheets/d/${activeSpreadsheetId}/edit`}
                        target="_blank"
                        rel="noreferrer"
                        onClick={() => setIsDropdownOpen(false)}
                        className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-semibold transition-colors shadow-2xs text-center"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>Open Sheet</span>
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          onOpenGoogleSync();
                          setIsDropdownOpen(false);
                        }}
                        className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 bg-slate-200 text-slate-600 rounded-lg text-[11px] font-medium transition-colors text-center"
                      >
                        <span>Not Linked</span>
                      </button>
                    )}

                    {/* Manage Connection */}
                    <button
                      type="button"
                      onClick={() => {
                        onOpenGoogleSync();
                        setIsDropdownOpen(false);
                      }}
                      className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-[11px] font-semibold transition-colors shadow-2xs text-center"
                    >
                      <span>Manage Link</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* SECTION 3: DANGER ZONE */}
              {onDeleteCurrentForm && (
                <div className="pt-2 border-t border-slate-100">
                  <button
                    onClick={() => {
                      setIsDropdownOpen(false);
                      if (
                        window.confirm(
                          `Completely delete form "${activeForm.title}"?\n\nThis will permanently delete this form, all its responses, and unlink/delete any linked Google Sheet.`
                        )
                      ) {
                        onDeleteCurrentForm();
                      }
                    }}
                    className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs hover:bg-rose-50 text-rose-700 transition-colors cursor-pointer text-left"
                  >
                    <div className="flex items-center gap-2.5">
                      <Trash2 className="w-4 h-4 text-rose-600 shrink-0" />
                      <div>
                        <div className="font-semibold text-rose-700">Delete Current Form</div>
                        <div className="text-[11px] text-rose-500">
                          Permanently wipe this form &amp; responses
                        </div>
                      </div>
                    </div>
                  </button>
                </div>
              )}

              {/* Relock Button */}
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between px-2">
                <span className="text-[11px] text-slate-400">Password: Peppy</span>
                <button
                  onClick={() => {
                    setIsDropdownOpen(false);
                    onLockToggle();
                  }}
                  className="text-[11px] font-semibold text-amber-700 hover:text-amber-800 bg-amber-50 hover:bg-amber-100 px-2.5 py-1 rounded-lg border border-amber-200 transition-colors cursor-pointer"
                >
                  Lock Admin
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
