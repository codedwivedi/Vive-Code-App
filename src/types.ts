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
  optionsOnNewLine?: boolean; // Display each option/answer on a separate new line instead of inline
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

export interface DailyReportMessageConfig {
  cardTitleTemplate?: string; // e.g. "📋 Daily Shift Summary: {name}"
  subtitleTemplate?: string; // e.g. "Shift: {login_time} – {logout_time} • Sent: {report_time} (15m post-logout)"
  introText?: string; // Optional custom intro note, e.g. "Today's shift handover activity summary"
  footerText?: string; // Optional custom footer note, e.g. "Automated Daily Report • PeppyForm"
  headerColor?: 'emerald' | 'indigo' | 'violet' | 'sky' | 'rose' | 'amber' | 'slate' | 'teal';
  accentColor?: string; // Hex color code, e.g. '#059669'
  layout?: 'card' | 'compact' | 'simple-text' | 'metric-first';
  avatarEmoji?: string;
  iconEmoji?: string;
  includeOutputMetric?: boolean; // Default true
  includeCategoryBreakdown?: boolean; // Default true
  includeFieldCompletion?: boolean; // Default true
  includeShiftTiming?: boolean; // Default true
  includeActionButtons?: boolean; // Default true
  includeAppletLink?: boolean;
  includeSheetLink?: boolean;
  customButtonLabel?: string;
  customButtonUrl?: string;
  notifySpaceAll?: boolean; // Pings <users/all>
  notifyAll?: boolean; // Pings @all
  optionsOnNewLine?: boolean; // Display each option on a new line instead of compressed on one line
}

export interface PersonDailyReportSchedule {
  id: string;
  name: string; // e.g. "Person 1" or "Alex Rivera"
  email?: string;
  role?: string; // e.g. "Support Lead", "Sales Representative"
  optIn: boolean; // Opt-in option to send daily report
  loginTime: string; // 24h format "HH:mm" (e.g. "10:00")
  logoutTime: string; // 24h format "HH:mm" (e.g. "19:00")
  reportTime: string; // 24h format "HH:mm" (e.g. "19:15")
  autoCalculateReportTime?: boolean; // automatically set reportTime to X mins after logout
  bufferMinutesAfterLogout?: number; // default: 15
  customWebhookUrl?: string; // custom Google Chat webhook URL or inherit default
  customWebhookLocked?: boolean; // individual lock for person's webhook
  customMessageConfig?: DailyReportMessageConfig; // individual design for this person's report
  daysOfWeek?: number[]; // [0,1,2,3,4,5,6] (0 = Sunday, 1 = Monday, etc.)
  notes?: string;
  avatarEmoji?: string; // e.g. "👤", "💼", "🦆", "⭐", "👩‍💻", "👨‍💻"
  matchedFormFieldId?: string; // Field ID in the form where respondent's name is picked/entered
  matchingValue?: string; // Exact name or option value in that field representing this person
  includedFieldIds?: string[]; // Optional field IDs to include in this person's report
  lastReportSentDate?: string; // YYYY-MM-DD date when last report was sent
  lastReportSentAt?: string; // ISO string timestamp
  lastReportStatus?: 'success' | 'failed' | 'idle';
  lastReportError?: string;
  createdAt?: string;
}

export interface ChatNotificationRule {
  id: string;
  name: string; // e.g. "Notify team on 'Yes'"
  enabled: boolean;
  webhookUrl: string; // Google Chat Incoming Webhook URL
  webhookLocked?: boolean; // Separate lock for this webhook URL
  triggerCondition: ChatTriggerCondition;
  fieldId?: string; // which question to check
  expectedValue?: string; // e.g. "Yes" or "No"
  customTitle?: string; // Backward compatibility / quick title
  includeFullSummary?: boolean; // include all questions & answers in the card
  messageDesign?: ChatMessageDesign; // Rich message design configuration
  createdAt?: string;
}

export interface MergedFieldGroup {
  id: string;
  title: string;
  description?: string;
  sourceFieldIds: string[];
  hideSourceFields?: boolean; // if true, hide the original separate fields so only this combined field is displayed
  preferredChartType?: 'bar' | 'donut' | 'bubbles' | 'radar' | 'gauge' | 'funnel' | 'table';
  createdAt?: string;
}

export interface FieldOptionMergeRule {
  id: string;
  fieldId: string; // applies to a specific field ID (or merged field group ID)
  targetLabel: string; // The unified label shown on the chart
  sourceValues: string[]; // The options/values that will be merged into targetLabel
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
  dailyReportSchedules?: PersonDailyReportSchedule[];
  dailyReportPersonFieldId?: string; // Form question/field used to identify who filled the form
  dailyReportIncludedFieldIds?: string[]; // Specific fields to include in the daily report
  dailyReportMessageConfig?: DailyReportMessageConfig; // Custom message template & options
  
  // Independent Webhook URLs (Kept strictly separated)
  instantAlertsWebhookUrl?: string; // Form Submission Alerts Webhook URL
  instantAlertsWebhookLocked?: boolean; // Form Submission Alerts Webhook Lock
  dailyReportWebhookUrl?: string; // Daily Shift Summary Reports Webhook URL
  dailyReportWebhookLocked?: boolean; // Daily Shift Summary Webhook Lock
  dailyReportAutoDispatchEnabled?: boolean; // Master toggle: whether shift reports are sent automatically on schedule (false by default)
  defaultChatWebhookUrl?: string; // Legacy fallback webhook

  // Persistent visual chart visibility
  hiddenChartQuestionIds?: string[]; // Specific chart question IDs hidden by admin
  hideAllVisualCharts?: boolean; // Persistent flag to keep all charts hidden

  // Visual Charts Merged Fields & Option Merges (Only in Visual Charts)
  mergedFieldGroups?: MergedFieldGroup[];
  fieldOptionMerges?: FieldOptionMergeRule[];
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
