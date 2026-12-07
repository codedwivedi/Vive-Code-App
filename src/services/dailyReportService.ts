import {
  PersonDailyReportSchedule,
  FormDefinition,
  FormResponse,
  FormField,
  DailyReportMessageConfig,
} from '../types';
import { sendGoogleChatMessage, getChatIconUrl } from './googleChatService';

/**
 * Replaces message template placeholders:
 * {name}, {login_time}, {logout_time}, {report_time}, {shift_duration}, {record_count}, {date}
 */
export function interpolateDailyReportTemplate(
  template: string,
  variables: {
    name: string;
    login_time: string;
    logout_time: string;
    report_time: string;
    shift_duration: string;
    record_count: number | string;
    date: string;
    form_title?: string;
    role?: string;
  }
): string {
  if (!template) return '';
  return template
    .replace(/\{name\}/gi, variables.name)
    .replace(/\{role\}/gi, variables.role || '')
    .replace(/\{form_title\}/gi, variables.form_title || '')
    .replace(/\{login_time\}/gi, variables.login_time)
    .replace(/\{logout_time\}/gi, variables.logout_time)
    .replace(/\{report_time\}/gi, variables.report_time)
    .replace(/\{shift_duration\}/gi, variables.shift_duration)
    .replace(/\{record_count\}/gi, String(variables.record_count))
    .replace(/\{date\}/gi, variables.date);
}

/**
 * Converts 24-hour "HH:mm" time string to human-friendly 12-hour "hh:mm AM/PM"
 */
export function formatTo12Hour(time24?: string): string {
  if (!time24) return 'N/A';
  const [hStr, mStr] = time24.split(':');
  const h = parseInt(hStr, 10);
  const m = parseInt(mStr, 10);
  if (isNaN(h) || isNaN(m)) return time24;

  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  const mFormatted = m < 10 ? `0${m}` : `${m}`;
  return `${h12}:${mFormatted} ${period}`;
}

/**
 * Calculates shift duration in hours and minutes
 */
export function calculateShiftDuration(loginTime: string, logoutTime: string): string {
  if (!loginTime || !logoutTime) return '0h';
  const [h1, m1] = loginTime.split(':').map((n) => parseInt(n, 10));
  const [h2, m2] = logoutTime.split(':').map((n) => parseInt(n, 10));

  if (isNaN(h1) || isNaN(m1) || isNaN(h2) || isNaN(m2)) return 'N/A';

  let totalMinutes = h2 * 60 + m2 - (h1 * 60 + m1);
  if (totalMinutes < 0) {
    totalMinutes += 24 * 60; // Overnight shift
  }

  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;

  if (mins === 0) return `${hours} hrs`;
  return `${hours} hrs ${mins} mins`;
}

/**
 * Computes report dispatch time as exactly `bufferMinutes` (default 15 minutes) after logout time
 */
export function calculateReportTimeFromLogout(
  logoutTime: string,
  bufferMinutes: number = 15
): string {
  if (!logoutTime) return '19:15';
  const [hStr, mStr] = logoutTime.split(':');
  let h = parseInt(hStr, 10);
  let m = parseInt(mStr, 10);
  if (isNaN(h) || isNaN(m)) return logoutTime;

  m += bufferMinutes;
  while (m >= 60) {
    m -= 60;
    h = (h + 1) % 24;
  }

  const hStrOut = h < 10 ? `0${h}` : `${h}`;
  const mStrOut = m < 10 ? `0${m}` : `${m}`;
  return `${hStrOut}:${mStrOut}`;
}

/**
 * Safely parses a "YYYY-MM-DD" string into a Date object in local time
 */
export function parseDateString(dateStr: string): Date {
  if (!dateStr) return new Date();
  const parts = dateStr.split('-').map((n) => parseInt(n, 10));
  if (parts.length !== 3 || parts.some(isNaN)) return new Date();
  const [year, month, day] = parts;
  const d = new Date();
  d.setFullYear(year, month - 1, day);
  d.setHours(12, 0, 0, 0); // midday avoids any daylight saving shifts
  return d;
}

/**
 * Gets formatted date string YYYY-MM-DD
 */
export function getTodayDateString(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Finds the "Name" question field in the form.
 * Looks for designated dailyReportPersonFieldId, or first field with label "Name",
 * or field containing Tanya/Samriddhi/Shashank options.
 */
export function findNameField(form: FormDefinition): FormField | undefined {
  if (form.dailyReportPersonFieldId) {
    const designated = form.fields.find((f) => f.id === form.dailyReportPersonFieldId);
    if (designated) return designated;
  }

  // Look for field labeled "Name" (case insensitive)
  const byLabel = form.fields.find((f) => /^name\b/i.test(f.label.trim()));
  if (byLabel) return byLabel;

  // Look for field containing the team members in options
  const byOption = form.fields.find(
    (f) =>
      f.options &&
      (f.options.includes('Shashank') ||
        f.options.includes('Tanya') ||
        f.options.includes('Samriddhi'))
  );
  if (byOption) return byOption;

  // Fallback to first field if it has options
  return form.fields[0];
}

/**
 * Filters submissions to retrieve ONLY records entered by a specific person during their shift.
 * Each person's records are tracked strictly individually (never combined into one total).
 */
export function getShiftRecordsForPerson(
  responses: FormResponse[],
  person: PersonDailyReportSchedule,
  form: FormDefinition,
  targetDate: Date = new Date()
): {
  records: FormResponse[];
  recordCount: number;
  nameField: FormField | undefined;
  personName: string;
} {
  const targetDateStr = getTodayDateString(targetDate);
  const nameField = findNameField(form);
  const targetName = person.name.trim().toLowerCase();

  // Convert login and logout times to minutes of the day for shift range validation
  const [loginH, loginM] = (person.loginTime || '00:00').split(':').map((n) => parseInt(n, 10));
  const [logoutH, logoutM] = (person.logoutTime || '23:59').split(':').map((n) => parseInt(n, 10));
  const shiftStartMin = loginH * 60 + loginM;
  // Allow buffer up to report time (15 mins after logout) so end-of-shift entries are included
  const shiftEndMin = logoutH * 60 + logoutM + (person.bufferMinutesAfterLogout || 15);

  const matchedRecords = responses.filter((r) => {
    // 1. Must match target date
    let subDate: Date;
    try {
      subDate = new Date(r.submittedAt);
      if (getTodayDateString(subDate) !== targetDateStr) {
        return false;
      }
    } catch {
      return false;
    }

    // 2. Must be entered by this person
    if (nameField) {
      const answerVal = r.answers[nameField.id];
      if (answerVal === undefined || answerVal === null) return false;

      let answerStr = '';
      if (Array.isArray(answerVal)) {
        answerStr = answerVal.map((v) => String(v).trim().toLowerCase()).join(' ');
      } else {
        answerStr = String(answerVal).trim().toLowerCase();
      }

      if (!answerStr.includes(targetName)) {
        return false;
      }
    }

    // 3. Must be submitted during this person's shift window
    const subH = subDate.getHours();
    const subM = subDate.getMinutes();
    const subMin = subH * 60 + subM;

    if (shiftEndMin >= shiftStartMin) {
      // Normal daytime shift (e.g. 10:00 to 19:00)
      return subMin >= shiftStartMin && subMin <= shiftEndMin;
    } else {
      // Overnight shift
      return subMin >= shiftStartMin || subMin <= shiftEndMin;
    }
  });

  return {
    records: matchedRecords,
    recordCount: matchedRecords.length,
    nameField,
    personName: person.name,
  };
}

/**
 * Returns the individual breakdown for each team member (e.g. Shashank: 10, Samriddhi: 8, Tanya: 12)
 * Ensuring all counts are shown individually and not combined into one total.
 */
export function getIndividualTeamBreakdown(
  responses: FormResponse[],
  people: PersonDailyReportSchedule[],
  form: FormDefinition,
  targetDate: Date = new Date()
) {
  return people.map((person) => {
    const shiftData = getShiftRecordsForPerson(responses, person, form, targetDate);
    const duration = calculateShiftDuration(person.loginTime, person.logoutTime);
    return {
      person,
      name: person.name,
      recordCount: shiftData.recordCount,
      records: shiftData.records,
      duration,
      login12: formatTo12Hour(person.loginTime),
      logout12: formatTo12Hour(person.logoutTime),
      report12: formatTo12Hour(person.reportTime),
    };
  });
}

/**
 * Checks whether a person's daily report is due right now (15 minutes after logout time)
 */
export function isReportDueNow(
  person: PersonDailyReportSchedule,
  currentDate: Date = new Date()
): boolean {
  if (!person.optIn) return false;

  const todayStr = getTodayDateString(currentDate);
  // Do not send more than once per day
  if (person.lastReportSentDate === todayStr) {
    return false;
  }

  // Check days of week if specified (0 = Sunday, 1 = Monday, etc.)
  if (person.daysOfWeek && person.daysOfWeek.length > 0) {
    const curDay = currentDate.getDay();
    if (!person.daysOfWeek.includes(curDay)) {
      return false;
    }
  }

  const curH = currentDate.getHours();
  const curM = currentDate.getMinutes();
  const [repH, repM] = (person.reportTime || '19:15').split(':').map((n) => parseInt(n, 10));

  if (isNaN(repH) || isNaN(repM)) return false;

  const curTotalMins = curH * 60 + curM;
  const repTotalMins = repH * 60 + repM;

  // Send when current time reaches the 15-minute post-logout report time (5 minute grace window)
  return curTotalMins >= repTotalMins && curTotalMins <= repTotalMins + 5;
}

/**
 * Resolves which fields should be included in the daily report.
 * Checks person's includedFieldIds override first, then form's dailyReportIncludedFieldIds,
 * or defaults to all non-name fields (or all fields).
 */
export function getIncludedReportFields(
  form: FormDefinition,
  person?: PersonDailyReportSchedule
): FormField[] {
  const selectedIds = person?.includedFieldIds || form.dailyReportIncludedFieldIds;
  if (selectedIds && selectedIds.length > 0) {
    const matched = selectedIds
      .map((id) => form.fields.find((f) => f.id === id))
      .filter((f): f is FormField => !!f);
    if (matched.length > 0) return matched;
  }

  // Default: Return all form fields except the primary name identifier field (unless it's the only field)
  const nameField = findNameField(form);
  const nonNameFields = form.fields.filter((f) => f.id !== nameField?.id);
  return nonNameFields.length > 0 ? nonNameFields : form.fields;
}

export interface FieldCategorySummary {
  fieldId: string;
  fieldLabel: string;
  fieldType: string;
  totalAnswered: number;
  totalRecords: number;
  isCategorical: boolean;
  categories: { label: string; count: number; percentage: number }[];
  summaryText: string;
}

/**
 * Calculates category breakdown and summary statistics across a person's shift records.
 * Summarizes categorical choices (e.g. Status: Completed: 6, In Progress: 3) and data field totals.
 */
export function calculateFieldCategorySummaries(
  records: FormResponse[],
  fields: FormField[]
): FieldCategorySummary[] {
  const totalRecords = records.length;

  return fields.map((field) => {
    let answeredCount = 0;
    const categoryCounts: Record<string, number> = {};

    records.forEach((r) => {
      const val = r.answers[field.id];
      if (val === undefined || val === null || String(val).trim() === '') {
        return;
      }
      answeredCount++;

      if (Array.isArray(val)) {
        val.forEach((item) => {
          const key = String(item).trim();
          if (key) {
            categoryCounts[key] = (categoryCounts[key] || 0) + 1;
          }
        });
      } else {
        const key = String(val).trim();
        if (key) {
          categoryCounts[key] = (categoryCounts[key] || 0) + 1;
        }
      }
    });

    const isCategorical =
      ['single-choice', 'multiple-choice', 'dropdown'].includes(field.type) ||
      (field.options && field.options.length > 0) ||
      (answeredCount > 0 && Object.keys(categoryCounts).length > 0 && Object.keys(categoryCounts).length <= 8);

    const categories = Object.entries(categoryCounts)
      .map(([label, count]) => ({
        label,
        count,
        percentage: totalRecords > 0 ? Math.round((count / totalRecords) * 100) : 0,
      }))
      .sort((a, b) => b.count - a.count);

    let summaryText = '';
    if (isCategorical && categories.length > 0) {
      summaryText = categories.map((c) => `${c.label}: ${c.count} (${c.percentage}%)`).join(' | ');
    } else {
      summaryText = `${answeredCount} of ${totalRecords} records filled (${totalRecords > 0 ? Math.round((answeredCount / totalRecords) * 100) : 0}%)`;
    }

    return {
      fieldId: field.id,
      fieldLabel: field.label,
      fieldType: field.type,
      totalAnswered: answeredCount,
      totalRecords,
      isCategorical,
      categories,
      summaryText,
    };
  });
}

/**
 * Builds the Google Chat card payload for an individual person's daily shift report.
 * Explicitly displays how many records that person entered individually and the category summaries.
 * (No individual row entries, pure summary).
 */
export function buildPersonDailyReportPayload(
  person: PersonDailyReportSchedule,
  form: FormDefinition,
  responses: FormResponse[],
  appUrl?: string,
  spreadsheetUrl?: string,
  targetDate: Date = new Date()
) {
  const isToday = getTodayDateString(targetDate) === getTodayDateString(new Date());
  const humanDate = targetDate.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const shortDate = targetDate.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });

  const duration = calculateShiftDuration(person.loginTime, person.logoutTime);
  const login12 = formatTo12Hour(person.loginTime);
  const logout12 = formatTo12Hour(person.logoutTime);
  const report12 = formatTo12Hour(person.reportTime);

  // Retrieve ONLY the records entered by this person during their shift on targetDate
  const { records, recordCount, nameField } = getShiftRecordsForPerson(
    responses,
    person,
    form,
    targetDate
  );

  const includedFields = getIncludedReportFields(form, person);
  const fieldSummaries = calculateFieldCategorySummaries(records, includedFields);

  const messageConfig = person.customMessageConfig || form.dailyReportMessageConfig || {};
  const templateVars = {
    name: person.name,
    role: person.role || 'Staff Member',
    form_title: form.title,
    login_time: login12,
    logout_time: logout12,
    report_time: report12,
    shift_duration: duration,
    record_count: recordCount,
    date: humanDate,
    short_date: shortDate,
  };

  const defaultTitle = isToday
    ? `📋 Daily Shift Summary: ${person.name}`
    : `📋 Daily Shift Summary (${shortDate}): ${person.name}`;

  const defaultSubtitle = isToday
    ? `Shift: ${login12} – ${logout12} • Sent: ${report12} (15m post-logout)`
    : `Shift: ${login12} – ${logout12} • Date: ${humanDate}`;

  const cardTitle = messageConfig.cardTitleTemplate?.trim()
    ? interpolateDailyReportTemplate(messageConfig.cardTitleTemplate, templateVars)
    : defaultTitle;

  const cardSubtitle = messageConfig.subtitleTemplate?.trim()
    ? interpolateDailyReportTemplate(messageConfig.subtitleTemplate, templateVars)
    : defaultSubtitle;

  // Icon & Header Color
  const chosenIcon = messageConfig.iconEmoji || messageConfig.avatarEmoji || person.avatarEmoji || '📋';
  const iconUrl = getChatIconUrl(chosenIcon);

  const headerHexColor =
    messageConfig.accentColor ||
    (messageConfig.headerColor === 'indigo'
      ? '#4f46e5'
      : messageConfig.headerColor === 'violet'
      ? '#7c3aed'
      : messageConfig.headerColor === 'sky'
      ? '#0284c7'
      : messageConfig.headerColor === 'rose'
      ? '#e11d48'
      : messageConfig.headerColor === 'amber'
      ? '#d97706'
      : messageConfig.headerColor === 'slate'
      ? '#334155'
      : messageConfig.headerColor === 'teal'
      ? '#0d9488'
      : '#059669'); // default emerald

  const isSimpleText = messageConfig.layout === 'simple-text';
  const isCompact = messageConfig.layout === 'compact';
  const shouldNotifyAll = messageConfig.notifyAll || messageConfig.notifySpaceAll;
  const optionsOnNewLine = messageConfig.optionsOnNewLine !== false;

  const summaryBullets = fieldSummaries
    .map((s) => {
      if (s.isCategorical && s.categories.length > 0) {
        if (optionsOnNewLine) {
          const lines = s.categories.map((c) => `  ◦ ${c.label}: ${c.count} (${c.percentage}%)`);
          return `• *${s.fieldLabel}:*\n${lines.join('\n')}`;
        } else {
          return `• *${s.fieldLabel}:* ${s.summaryText}`;
        }
      }
      return `• *${s.fieldLabel}:* ${s.summaryText}`;
    })
    .join('\n');

  if (isSimpleText) {
    const mention = shouldNotifyAll ? '<users/all> ' : '';
    const introSection = messageConfig.introText?.trim()
      ? `${interpolateDailyReportTemplate(messageConfig.introText, templateVars)}\n\n`
      : '';
    const footerSection = messageConfig.footerText?.trim()
      ? `\n\n_${interpolateDailyReportTemplate(messageConfig.footerText, templateVars)}_`
      : '';
    const buttonsSection = messageConfig.includeActionButtons !== false && appUrl
      ? `\n\n🔗 *PeppyForm:* ${appUrl}`
      : '';

    const textPayload = `${mention}*${cardTitle}*\n_${cardSubtitle}_\n\n${introSection}👤 *Staff Member:* ${person.name}\n📊 *Records Entered:* ${recordCount} record(s)\n⏱️ *Shift Hours:* ${login12} – ${logout12} (${duration})\n🔔 *Report Time:* ${report12}${!isToday ? ` (Generated for ${humanDate})` : ' (15m after logout)'}\n\n${summaryBullets ? `${summaryBullets}\n` : ''}📅 *Report Date:* ${humanDate}${footerSection}${buttonsSection}`;

    return {
      text: textPayload,
    };
  }

  const widgets: any[] = [];

  // Optional Space-wide mention
  if (shouldNotifyAll) {
    widgets.push({
      textParagraph: {
        text: '<users/all> 🔔 <i>Daily shift report update</i>',
      },
    });
  }

  // Optional Custom Intro Note
  if (messageConfig.introText?.trim()) {
    const resolvedIntro = interpolateDailyReportTemplate(messageConfig.introText, templateVars);
    widgets.push({
      textParagraph: {
        text: `<b>${resolvedIntro}</b>`,
      },
    });
  }

  // 1. Total Records Count (Clean Key Metric)
  if (messageConfig.includeOutputMetric !== false) {
    widgets.push({
      decoratedText: {
        topLabel: isToday ? 'Shift Output Summary' : `Shift Output Summary (${shortDate})`,
        text: `<font color="${headerHexColor}"><b>${person.name} entered ${recordCount} record${recordCount === 1 ? '' : 's'}</b></font>`,
        bottomLabel: `Shift: ${login12} – ${logout12} (${duration}) • Date: ${humanDate}`,
        startIcon: {
          knownIcon: 'STAR',
        },
      },
    });
  }

  // 2. Attribution & Shift Timing (can be toggled)
  if (messageConfig.includeShiftTiming !== false) {
    widgets.push({
      decoratedText: {
        topLabel: isToday ? 'Shift & Report Delivery' : `Shift Delivery • ${humanDate}`,
        text: `<b>Submitter: ${person.name}</b>`,
        bottomLabel: isToday
          ? `Login: ${login12}  |  Logout: ${logout12}  |  Report: ${report12}`
          : `Login: ${login12}  |  Logout: ${logout12}  |  Target Date: ${humanDate}`,
        startIcon: {
          knownIcon: 'CLOCK',
        },
      },
    });
  }

  // 3. Category & Field Summaries (Categorical breakdowns and field totals) - Omit if compact layout
  if (!isCompact && recordCount > 0 && fieldSummaries.length > 0) {
    // A. Categorical summaries (e.g. Status breakdown)
    if (messageConfig.includeCategoryBreakdown !== false) {
      const categoricalFields = fieldSummaries.filter(
        (s) => s.isCategorical && s.categories.length > 0
      );

      if (categoricalFields.length > 0) {
        const catLines: string[] = [];
        categoricalFields.forEach((cat) => {
          if (optionsOnNewLine) {
            catLines.push(`<b>${cat.fieldLabel} Breakdown:</b>`);
            cat.categories.forEach((c) => {
              catLines.push(`&nbsp;&nbsp;◦ <b>${c.label}:</b> ${c.count} record${c.count === 1 ? '' : 's'} (${c.percentage}%)`);
            });
            catLines.push('');
          } else {
            const inlineCat = cat.categories
              .map((c) => `${c.label}: ${c.count} (${c.percentage}%)`)
              .join(' | ');
            catLines.push(`• <b>${cat.fieldLabel}:</b> ${inlineCat}`);
          }
        });

        widgets.push({
          textParagraph: {
            text: catLines.join('<br>'),
          },
        });
      }
    }

    // B. Data field totals and completion rates
    if (messageConfig.includeFieldCompletion !== false) {
      const otherFields = fieldSummaries.filter(
        (s) => !s.isCategorical || s.categories.length === 0
      );

      if (otherFields.length > 0) {
        const dataLines = otherFields.map((f) => {
          const pct = recordCount > 0 ? Math.round((f.totalAnswered / recordCount) * 100) : 0;
          return `• <b>${f.fieldLabel}:</b> ${f.totalAnswered} of ${recordCount} records logged (${pct}%)`;
        });

        widgets.push({
          textParagraph: {
            text: `<b>Field Completion Summary:</b><br>${dataLines.join('<br>')}`,
          },
        });
      }
    }
  } else if (!isCompact && recordCount === 0) {
    widgets.push({
      textParagraph: {
        text: `<i>No records were submitted by ${person.name} during the ${login12} – ${logout12} shift on ${humanDate}.</i>`,
      },
    });
  }

  // Optional Custom Footer Note
  if (messageConfig.footerText?.trim()) {
    const resolvedFooter = interpolateDailyReportTemplate(messageConfig.footerText, templateVars);
    widgets.push({
      textParagraph: {
        text: `<font color="#64748b"><small>${resolvedFooter}</small></font>`,
      },
    });
  }

  // 4. Action Buttons
  if (messageConfig.includeActionButtons !== false) {
    const buttons: any[] = [];
    const destinationUrl = messageConfig.customButtonUrl?.trim() || appUrl;
    if (destinationUrl && messageConfig.includeAppletLink !== false) {
      buttons.push({
        text: messageConfig.customButtonLabel?.trim() || '📋 Open PeppyForm',
        onClick: {
          openLink: { url: destinationUrl },
        },
      });
    }
    if (spreadsheetUrl && messageConfig.includeSheetLink !== false) {
      buttons.push({
        text: '📊 View Google Sheet',
        onClick: {
          openLink: { url: spreadsheetUrl },
        },
      });
    }

    if (buttons.length > 0) {
      widgets.push({
        buttonList: {
          buttons,
        },
      });
    }
  }

  const fallbackText = `📊 *Daily Shift Summary: ${person.name} (${humanDate})*\n• *Total Records Entered by ${person.name}:* ${recordCount} record(s)\n• Shift: ${login12} to ${logout12} (${duration})\n• Target Date: ${humanDate}\n${summaryBullets ? `${summaryBullets}\n` : ''}• Generated: ${new Date().toLocaleTimeString()}`;

  return {
    text: shouldNotifyAll ? `<users/all>\n${fallbackText}` : fallbackText,
    cardsV2: [
      {
        cardId: `daily_shift_report_${person.id}_${Date.now()}`,
        card: {
          header: {
            title: cardTitle,
            subtitle: cardSubtitle,
            imageUrl: iconUrl,
            imageType: 'CIRCLE',
          },
          sections: [
            {
              header: `Shift Summary • ${humanDate}`,
              collapsible: false,
              widgets,
            },
          ],
        },
      },
    ],
  };
}

/**
 * Dispatches an individual daily shift report for a specific person to Google Chat for a given date
 */
export async function sendPersonDailyReport(
  person: PersonDailyReportSchedule,
  form: FormDefinition,
  responses: FormResponse[],
  defaultWebhookUrl?: string,
  spreadsheetUrl?: string,
  targetDate: Date = new Date()
): Promise<{ success: boolean; error?: string }> {
  const targetWebhook =
    person.customWebhookUrl?.trim() ||
    defaultWebhookUrl?.trim() ||
    form.dailyReportWebhookUrl?.trim() ||
    form.defaultChatWebhookUrl?.trim();
  if (!targetWebhook) {
    return {
      success: false,
      error: `No Google Chat Webhook URL configured for Daily Reports. Please configure your Daily Report webhook.`,
    };
  }

  const appUrl = typeof window !== 'undefined' ? window.location.href : undefined;
  const payload = buildPersonDailyReportPayload(person, form, responses, appUrl, spreadsheetUrl, targetDate);

  return sendGoogleChatMessage(targetWebhook, payload);
}

/**
 * Sends daily shift reports for all opted-in people for a specific date
 */
export async function sendAllDailyReports(
  people: PersonDailyReportSchedule[],
  form: FormDefinition,
  responses: FormResponse[],
  defaultWebhookUrl?: string,
  spreadsheetUrl?: string,
  targetDate: Date = new Date()
): Promise<{ successCount: number; failureCount: number; errors: string[] }> {
  const optedInPeople = people.filter((p) => p.optIn !== false);
  if (optedInPeople.length === 0) {
    return { successCount: 0, failureCount: 0, errors: ['No team members are currently opted in.'] };
  }

  let successCount = 0;
  let failureCount = 0;
  const errors: string[] = [];

  for (const person of optedInPeople) {
    const res = await sendPersonDailyReport(
      person,
      form,
      responses,
      defaultWebhookUrl,
      spreadsheetUrl,
      targetDate
    );
    if (res.success) {
      successCount++;
    } else {
      failureCount++;
      errors.push(`${person.name}: ${res.error || 'Failed'}`);
    }
  }

  return { successCount, failureCount, errors };
}

/**
 * Default team members: Tanya, Samriddhi, and Shashank
 * With individual shifts and report sent 15 minutes after logout:
 * • Shashank: 10:00 AM to 7:00 PM -> Report at 7:15 PM (15m after logout)
 * • Samriddhi: 9:30 AM to 6:30 PM -> Report at 6:45 PM (15m after logout)
 * • Tanya: 9:00 AM to 6:00 PM -> Report at 6:15 PM (15m after logout)
 */
export function getDefaultPersonSchedules(): PersonDailyReportSchedule[] {
  return [
    {
      id: 'person_shashank',
      name: 'Shashank',
      role: 'Operations & Records',
      optIn: true,
      loginTime: '10:00', // 10:00 AM
      logoutTime: '19:00', // 7:00 PM
      reportTime: '19:15', // 7:15 PM (15 mins after logout)
      bufferMinutesAfterLogout: 15,
      autoCalculateReportTime: true,
      daysOfWeek: [1, 2, 3, 4, 5],
      notes: 'Shift ends at 7:00 PM. Daily report dispatched at 7:15 PM.',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'person_samriddhi',
      name: 'Samriddhi',
      role: 'Operations & Records',
      optIn: true,
      loginTime: '09:30', // 9:30 AM
      logoutTime: '18:30', // 6:30 PM
      reportTime: '18:45', // 6:45 PM (15 mins after logout)
      bufferMinutesAfterLogout: 15,
      autoCalculateReportTime: true,
      daysOfWeek: [1, 2, 3, 4, 5],
      notes: 'Shift ends at 6:30 PM. Daily report dispatched at 6:45 PM.',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'person_tanya',
      name: 'Tanya',
      role: 'Operations & Records',
      optIn: true,
      loginTime: '09:00', // 9:00 AM
      logoutTime: '18:00', // 6:00 PM
      reportTime: '18:15', // 6:15 PM (15 mins after logout)
      bufferMinutesAfterLogout: 15,
      autoCalculateReportTime: true,
      daysOfWeek: [1, 2, 3, 4, 5],
      notes: 'Shift ends at 6:00 PM. Daily report dispatched at 6:15 PM.',
      createdAt: new Date().toISOString(),
    },
  ];
}
