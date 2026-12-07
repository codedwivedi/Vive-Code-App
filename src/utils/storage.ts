import { FormDefinition, FormResponse, PersonDailyReportSchedule } from '../types';
import { getDefaultPersonSchedules } from '../services/dailyReportService';

const STORAGE_KEY_FORMS = 'peppyform_forms_v6';
const STORAGE_KEY_RESPONSES = 'peppyform_responses_v6';
const STORAGE_KEY_ACTIVE_ID = 'peppyform_active_form_id_v6';
const STORAGE_KEY_DAILY_SCHEDULES = 'peppyform_daily_schedules_v6';
const WIPE_ONCE_KEY = 'peppyform_scratch_wiped_v6';

// One-time execution to immediately remove all saved data upon update and start from scratch
try {
  if (typeof window !== 'undefined' && !localStorage.getItem(WIPE_ONCE_KEY)) {
    localStorage.removeItem('easyform_responses_v1');
    localStorage.removeItem('easyform_responses_v2');
    localStorage.removeItem('easyform_forms_v1');
    localStorage.removeItem('easyform_forms_v2');
    localStorage.removeItem('easyform_active_form_id_v2');
    localStorage.removeItem('peppyform_responses_v3');
    localStorage.removeItem('peppyform_forms_v3');
    localStorage.removeItem('peppyform_active_form_id_v3');
    localStorage.removeItem('peppyform_responses_v4');
    localStorage.removeItem('peppyform_forms_v4');
    localStorage.removeItem('peppyform_active_form_id_v4');
    localStorage.removeItem('peppyform_forms_v5');
    localStorage.removeItem('peppyform_responses_v5');
    localStorage.removeItem('peppyform_active_form_id_v5');
    localStorage.removeItem('peppyform_google_sheet_id');
    localStorage.setItem(STORAGE_KEY_RESPONSES, JSON.stringify([]));
    localStorage.setItem(STORAGE_KEY_FORMS, JSON.stringify([]));
    localStorage.setItem(STORAGE_KEY_ACTIVE_ID, '');
    localStorage.setItem(WIPE_ONCE_KEY, 'true');
  }
} catch {
  // ignore
}

export function getStoredForms(): FormDefinition[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_FORMS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed;
      }
    }
  } catch (e) {
    console.error('Failed to load forms from storage', e);
  }
  return [];
}

export function saveStoredForms(forms: FormDefinition[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_FORMS, JSON.stringify(forms));
  } catch (e) {
    console.error('Failed to save forms to storage', e);
  }
}

export function getStoredResponses(): FormResponse[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_RESPONSES);
    if (raw !== null) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed;
      }
    }
  } catch (e) {
    console.error('Failed to load responses from storage', e);
  }
  return [];
}

export function saveStoredResponses(responses: FormResponse[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_RESPONSES, JSON.stringify(responses));
  } catch (e) {
    console.error('Failed to save responses to storage', e);
  }
}

export function getStoredActiveFormId(forms: FormDefinition[]): string {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_ACTIVE_ID);
    if (raw && forms.some((f) => f.id === raw)) {
      return raw;
    }
  } catch (e) {
    console.error('Failed to get active form id', e);
  }
  return forms[0]?.id || '';
}

export function saveStoredActiveFormId(id: string): void {
  try {
    localStorage.setItem(STORAGE_KEY_ACTIVE_ID, id);
  } catch (e) {
    console.error('Failed to save active form id', e);
  }
}

export function getStoredDailySchedules(): PersonDailyReportSchedule[] {
  try {
    const raw = typeof window !== 'undefined' ? localStorage.getItem(STORAGE_KEY_DAILY_SCHEDULES) : null;
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch (e) {
    console.error('Failed to load daily schedules from storage', e);
  }
  return getDefaultPersonSchedules();
}

export function saveStoredDailySchedules(schedules: PersonDailyReportSchedule[]): void {
  try {
    if (typeof window !== 'undefined') {
      localStorage.setItem(STORAGE_KEY_DAILY_SCHEDULES, JSON.stringify(schedules));
    }
  } catch (e) {
    console.error('Failed to save daily schedules to storage', e);
  }
}

const STORAGE_KEY_DAILY_AUTO_DISPATCH = 'peppyform_daily_auto_dispatch_v6';

export function getStoredDailyAutoDispatch(): boolean {
  try {
    const raw = typeof window !== 'undefined' ? localStorage.getItem(STORAGE_KEY_DAILY_AUTO_DISPATCH) : null;
    if (raw !== null) {
      return raw === 'true';
    }
  } catch (e) {
    console.error('Failed to load daily auto dispatch setting', e);
  }
  return false; // Default to false (manual only) so no background webhooks are sent without explicit user opt-in
}

export function saveStoredDailyAutoDispatch(enabled: boolean): void {
  try {
    if (typeof window !== 'undefined') {
      localStorage.setItem(STORAGE_KEY_DAILY_AUTO_DISPATCH, enabled ? 'true' : 'false');
    }
  } catch (e) {
    console.error('Failed to save daily auto dispatch setting', e);
  }
}

export function clearAllStoredData(): void {
  try {
    localStorage.removeItem('peppyform_google_sheet_id');
    localStorage.removeItem(STORAGE_KEY_FORMS);
    localStorage.removeItem(STORAGE_KEY_RESPONSES);
    localStorage.removeItem(STORAGE_KEY_ACTIVE_ID);
    localStorage.setItem(STORAGE_KEY_RESPONSES, JSON.stringify([]));
    localStorage.setItem(STORAGE_KEY_FORMS, JSON.stringify([]));
    localStorage.setItem(STORAGE_KEY_ACTIVE_ID, '');
  } catch (e) {
    console.error('Failed to clear stored data', e);
  }
}

export function exportResponsesToCSV(form: FormDefinition, responses: FormResponse[]): void {
  if (responses.length === 0) return;

  const headers = ['Submission ID', 'Submitted Date', ...form.fields.map((f) => f.label)];
  const rows = responses.map((r) => {
    const formattedDate = new Date(r.submittedAt).toLocaleString();
    const fieldValues = form.fields.map((f) => {
      const val = r.answers[f.id];
      if (val === undefined || val === null) return '';
      if (Array.isArray(val)) return `"${val.join(', ')}"`;
      if (typeof val === 'string' && (val.includes(',') || val.includes('"') || val.includes('\n'))) {
        return `"${val.replace(/"/g, '""')}"`;
      }
      return val;
    });
    return [r.id, formattedDate, ...fieldValues];
  });

  const csvContent = [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('link');
  link.setAttribute('href', url);
  link.setAttribute('download', `${form.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-responses.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
