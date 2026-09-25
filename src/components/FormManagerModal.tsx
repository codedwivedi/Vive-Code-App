import React, { useState } from 'react';
import { FormDefinition } from '../types';
import { createBlankForm } from '../data/templates';
import { PeppyDuckLogo } from './PeppyDuckLogo';
import { Plus, X, Trash2, FileText, Check, AlertOctagon } from 'lucide-react';

interface FormManagerModalProps {
  forms: FormDefinition[];
  activeFormId: string;
  onSelectForm: (formId: string) => void;
  onCreateForm: (newForm: FormDefinition) => void;
  onDeleteForm: (formId: string) => void;
  onRemoveAllData?: () => void;
  onClose: () => void;
}

export const FormManagerModal: React.FC<FormManagerModalProps> = ({
  forms,
  activeFormId,
  onSelectForm,
  onCreateForm,
  onDeleteForm,
  onRemoveAllData,
  onClose,
}) => {
  const [tab, setTab] = useState<'my-forms' | 'create'>('my-forms');
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;

    const newForm = createBlankForm(newTitle.trim());
    if (newDesc.trim()) {
      newForm.description = newDesc.trim();
    }

    onCreateForm(newForm);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-slate-200 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header with PeppyDuck Logo */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <PeppyDuckLogo size={36} withContainer />
            <div>
              <h3 className="text-lg font-bold text-slate-900">Manage Forms</h3>
              <p className="text-xs text-slate-500">Switch between forms, create new, or delete</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab switcher */}
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
          <button
            onClick={() => setTab('my-forms')}
            className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
              tab === 'my-forms'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            My Forms ({forms.length})
          </button>
          <button
            onClick={() => setTab('create')}
            className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
              tab === 'create'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Create New Form
          </button>
        </div>

        {/* Tab 1: Existing Forms */}
        {tab === 'my-forms' && (
          <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
            {forms.length === 0 ? (
              <div className="text-center py-8 px-4 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                <PeppyDuckLogo size={40} className="mx-auto mb-2 opacity-60" />
                <p className="text-xs font-semibold text-slate-700">No forms found</p>
                <p className="text-[11px] text-slate-500 mt-1">
                  Start fresh by creating your first custom form from scratch.
                </p>
                <button
                  onClick={() => setTab('create')}
                  className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Create Form
                </button>
              </div>
            ) : (
              forms.map((f) => {
                const isActive = f.id === activeFormId;
                return (
                  <div
                    key={f.id}
                    onClick={() => {
                      onSelectForm(f.id);
                      onClose();
                    }}
                    className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 transition-all cursor-pointer ${
                      isActive
                        ? 'border-indigo-600 bg-indigo-50/50 shadow-2xs'
                        : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50/60'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                          isActive
                            ? 'bg-indigo-600 text-white'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        <FileText className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <h4
                          className={`text-xs font-semibold truncate ${
                            isActive ? 'text-indigo-950 font-bold' : 'text-slate-900'
                          }`}
                        >
                          {f.title}
                        </h4>
                        <p className="text-[11px] text-slate-500">
                          {f.fields.length} {f.fields.length === 1 ? 'question' : 'questions'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
                      {isActive && (
                        <span className="text-[11px] font-semibold text-indigo-600 flex items-center gap-1">
                          <Check className="w-3.5 h-3.5" /> Active
                        </span>
                      )}

                      {/* Completely delete form button - always available */}
                      <button
                        type="button"
                        onClick={() => {
                          if (
                            window.confirm(
                              `Completely delete form "${f.title}"?\n\nThis will permanently delete this form, all its responses, and if a Google Sheet is linked, it will be unlinked and deleted.`
                            )
                          ) {
                            onDeleteForm(f.id);
                          }
                        }}
                        title="Completely delete form, responses, and linked Google Sheet"
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer border border-transparent hover:border-rose-200"
                      >
                        <Trash2 className="w-4 h-4 text-rose-500" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}

            <button
              onClick={() => setTab('create')}
              className="w-full py-2.5 border-2 border-dashed border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/50 rounded-xl text-xs font-medium text-slate-600 hover:text-indigo-600 flex items-center justify-center gap-2 transition-all cursor-pointer mt-2"
            >
              <Plus className="w-4 h-4" />
              Create New Form
            </button>
          </div>
        )}

        {/* Tab 2: Create New Form */}
        {tab === 'create' && (
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Form Title <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. My Registration Form, Survey, Checklist..."
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  autoFocus
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Description (Optional)
                </label>
                <input
                  type="text"
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Short note or instructions for respondents..."
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setTab('my-forms')}
                  className="px-3.5 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!newTitle.trim()}
                  className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white rounded-lg text-xs font-semibold cursor-pointer shrink-0 inline-flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Create Form
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Danger Zone: Wipe Everything & Start From Scratch */}
        {onRemoveAllData && (
          <div className="pt-3 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-rose-50/60 p-3.5 rounded-xl border border-rose-200">
            <div className="flex items-start gap-2.5">
              <AlertOctagon className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <span className="text-xs font-bold text-rose-950 block">Start From Scratch</span>
                <span className="text-[11px] text-rose-800 leading-tight block">
                  Delete all saved forms, responses, and remove connected Google Sheet
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                if (
                  window.confirm(
                    'Are you sure you want to delete ALL saved forms, all responses, unlink/delete any connected Google Sheet, and start completely from scratch? This cannot be undone.'
                  )
                ) {
                  onRemoveAllData();
                  onClose();
                }
              }}
              className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-semibold cursor-pointer transition-colors shadow-2xs self-start sm:self-auto flex items-center gap-1.5 shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Wipe Everything &amp; Start Fresh
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
