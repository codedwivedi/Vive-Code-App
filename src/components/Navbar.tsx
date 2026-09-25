import React, { useState, useRef, useEffect } from 'react';
import { ViewTab, FormDefinition } from '../types';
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
  onDeleteCurrentForm?: () => void;
  onOpenChatAlerts?: () => void;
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
  onDeleteCurrentForm,
  onOpenChatAlerts,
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
                ? 'Admin options unlocked. Click for Build Form, Data, Sheets & Form Manager'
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
            <div className="absolute right-0 mt-2 w-72 bg-white rounded-2xl border border-slate-200 shadow-xl p-2 z-50 animate-in fade-in zoom-in-95 duration-150">
              <div className="px-3 py-2 border-b border-slate-100 flex items-center justify-between mb-1">
                <div className="flex items-center gap-2">
                  <Shield className="w-4 h-4 text-indigo-600" />
                  <span className="text-xs font-bold text-slate-900">Admin Options</span>
                </div>
                <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                  Unlocked
                </span>
              </div>

              <div className="space-y-0.5">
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
                        Edit questions, fields & gradients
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
                        View submission records & export
                      </div>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono font-semibold bg-slate-100 text-slate-700 px-2 py-0.5 rounded-full">
                    {responseCount}
                  </span>
                </button>

                {/* 3. Manage Forms (Switch, Duplicate, Create) */}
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

                {/* 4. Google Sheets Cloud Sync */}
                <button
                  onClick={() => {
                    onOpenGoogleSync();
                    setIsDropdownOpen(false);
                  }}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs hover:bg-slate-50 text-slate-700 transition-colors cursor-pointer text-left"
                >
                  <div className="flex items-center gap-2.5">
                    <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
                    <div>
                      <div className="font-semibold text-slate-900">Google Sheet Connection</div>
                      <div className="text-[11px] text-slate-400">
                        {hasSpreadsheetLinked
                          ? 'Permanently linked as single source'
                          : 'Connect Google Sheet'}
                      </div>
                    </div>
                  </div>
                  {hasSpreadsheetLinked && (
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  )}
                </button>

                {/* 5. Google Chat Alerts */}
                {onOpenChatAlerts && (
                  <button
                    onClick={() => {
                      onOpenChatAlerts();
                      setIsDropdownOpen(false);
                    }}
                    className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs hover:bg-slate-50 text-slate-700 transition-colors cursor-pointer text-left"
                  >
                    <div className="flex items-center gap-2.5">
                      <MessageSquare className="w-4 h-4 text-emerald-600 shrink-0" />
                      <div>
                        <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                          <span>Google Chat Alerts</span>
                          {activeForm.chatNotificationRules &&
                            activeForm.chatNotificationRules.filter((r) => r.enabled).length > 0 && (
                              <span className="px-1.5 py-0.2 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                                {activeForm.chatNotificationRules.filter((r) => r.enabled).length}
                              </span>
                            )}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          Notify channel when &quot;Yes&quot; or option is selected
                        </div>
                      </div>
                    </div>
                  </button>
                )}

                {/* 6. Completely Delete Current Form */}
                {onDeleteCurrentForm && (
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
                        <div className="font-semibold text-rose-900">Delete Current Form</div>
                        <div className="text-[11px] text-rose-500">
                          Remove form, responses &amp; unlink sheet
                        </div>
                      </div>
                    </div>
                  </button>
                )}
              </div>

              {/* Divider & Lock Button */}
              <div className="pt-2 mt-2 border-t border-slate-100">
                <button
                  onClick={() => {
                    onLockToggle();
                    setIsDropdownOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-amber-900 bg-amber-50 hover:bg-amber-100 transition-colors cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5 text-amber-700" />
                  <span>Lock Admin Controls Now</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
