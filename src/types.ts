export type FormFieldType =
  | 'text'
  | 'textarea'
  | 'number'
  | 'single-choice'
  | 'multi-choice'
  | 'bubble-select'
  | 'rating'
  | 'date';

export interface FormField {
  id: string;
  label: string;
  type: FormFieldType;
  required: boolean;
  options?: string[]; // for single-choice, multi-choice, and bubble-select
  bubbleMultiple?: boolean; // for bubble-select: true = checkbox (multi), false = select (single)
  placeholder?: string;
  helpText?: string;
  min?: number;
  max?: number;
  unit?: string; // e.g. "hours", "$", "people"
  trackDuplicates?: boolean; // When enabled, checks if same data has been entered before and shows count
}

export type ChatTriggerCondition = 'always' | 'equals' | 'not_equals' | 'contains';
export type ChatCardLayout = 'card' | 'compact' | 'simple-text';

export interface ChatMessageDesign {
  customTitle?: string; // Title with variable tokens {form_title}, {question_label}, {selected_value}
  subtitle?: string; // Subtitle text
  introMessage?: string; // Custom message block above answers
  notifyAll?: boolean; // Pings <users/all> in space
  iconEmoji?: string; // e.g. "🔔", "🚨", "✅", "⭐", "🔥", "🦆", "💬"
  accentColor?: string; // e.g. '#059669', '#4f46e5', '#dc2626', '#d97706'
  layout?: ChatCardLayout; // 'card' (rich sections), 'compact' (summary), or 'simple-text' (raw markdown)
  visibleFieldIds?: string[]; // Specific question IDs to include (empty = all)
  includeTimestamp?: boolean; // Show submission timestamp
  includeAppletLink?: boolean; // Include direct link/button to PeppyForm
  includeSheetLink?: boolean; // Include button to open Google Sheet
  footerText?: string; // Custom footnote text
}

export interface ChatNotificationRule {
  id: string;
  name: string; // e.g. "Notify team on 'Yes'"
  enabled: boolean;
  webhookUrl: string; // Google Chat Incoming Webhook URL
  triggerCondition: ChatTriggerCondition;
  fieldId?: string; // which question to check
  expectedValue?: string; // e.g. "Yes" or "No"
  customTitle?: string; // Backward compatibility / quick title
  includeFullSummary?: boolean; // include all questions & answers in the card
  messageDesign?: ChatMessageDesign; // Rich message design configuration
  createdAt?: string;
}

export interface FormDefinition {
  id: string;
  title: string;
  description: string;
  fields: FormField[];
  createdAt: string;
  updatedAt: string;
  themeGradient?: string; // e.g. 'indigo-slate' | 'emerald-forest' | 'violet-night' | 'ocean-sky' | 'sunset-rose' | 'slate-minimal'
  chatNotificationRules?: ChatNotificationRule[];
}

export interface FormResponse {
  id: string;
  formId: string;
  submittedAt: string;
  answers: Record<string, any>; // fieldId -> value
  syncedToSheet?: boolean;
}

export interface LinkedSheetConfig {
  spreadsheetId: string;
  spreadsheetName?: string;
  spreadsheetUrl?: string;
  linkedBy?: string;
  linkedAt?: string;
  sharedAccessToken?: string;
  tokenExpiresAt?: number;
}

export type ViewTab = 'charts' | 'builder' | 'fill' | 'responses';
