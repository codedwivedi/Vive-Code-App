import { FormDefinition, FormResponse, ChatNotificationRule, ChatMessageDesign } from '../types';

/**
 * Checks whether an answer matches the expected rule condition
 */
export function checkRuleMatch(
  rule: ChatNotificationRule,
  answers: Record<string, any>
): boolean {
  if (!rule.enabled) return false;

  if (rule.triggerCondition === 'always') {
    return true;
  }

  if (!rule.fieldId) return false;

  const rawVal = answers[rule.fieldId];
  if (rawVal === undefined || rawVal === null) return false;

  const expected = (rule.expectedValue || '').trim().toLowerCase();

  // If answer is an array (e.g. multi-choice, bubble checkboxes)
  if (Array.isArray(rawVal)) {
    const stringArray = rawVal.map((v) => String(v).trim().toLowerCase());
    if (rule.triggerCondition === 'equals') {
      return stringArray.includes(expected);
    }
    if (rule.triggerCondition === 'contains') {
      return stringArray.some((v) => v.includes(expected));
    }
    if (rule.triggerCondition === 'not_equals') {
      return !stringArray.includes(expected);
    }
    return false;
  }

  // Answer is a scalar value (string, number, boolean)
  const actualStr = String(rawVal).trim().toLowerCase();

  switch (rule.triggerCondition) {
    case 'equals':
      return actualStr === expected;
    case 'not_equals':
      return actualStr !== expected;
    case 'contains':
      return actualStr.includes(expected);
    default:
      return false;
  }
}

/**
 * Evaluates all rules on a form and returns the list of matching rules
 */
export function evaluateNotificationRules(
  form: FormDefinition,
  answers: Record<string, any>
): ChatNotificationRule[] {
  if (!form.chatNotificationRules || form.chatNotificationRules.length === 0) {
    return [];
  }
  return form.chatNotificationRules.filter((rule) => checkRuleMatch(rule, answers));
}

/**
 * Maps icon emojis to Google Chat friendly avatar URLs
 */
export function getChatIconUrl(iconEmoji?: string): string {
  switch (iconEmoji) {
    case '🚨':
      return 'https://fonts.gstatic.com/s/i/short-term/release/googlestore/chat/warning/24px.svg';
    case '✅':
      return 'https://fonts.gstatic.com/s/i/short-term/release/googlestore/chat/completed/24px.svg';
    case '⭐':
      return 'https://fonts.gstatic.com/s/i/short-term/release/googlestore/chat/star/24px.svg';
    case '🔥':
      return 'https://fonts.gstatic.com/s/i/short-term/release/googlestore/chat/fire/24px.svg';
    case '🦆':
      return 'https://images.unsplash.com/photo-1555852095-64e7428df0fa?w=96&h=96&fit=crop&crop=faces';
    case '💼':
      return 'https://fonts.gstatic.com/s/i/short-term/release/googlestore/chat/work/24px.svg';
    case '🔔':
    case '💬':
    default:
      return 'https://fonts.gstatic.com/s/i/short-term/release/googlestore/chat/default/24px.svg';
  }
}

/**
 * Replaces template variables like {form_title}, {selected_value}, etc.
 */
export function resolveTemplateTokens(
  template: string,
  form: FormDefinition,
  response: FormResponse,
  rule: ChatNotificationRule
): string {
  if (!template) return '';
  const humanDate = new Date(response.submittedAt).toLocaleString();
  const targetField = rule.fieldId ? form.fields.find((f) => f.id === rule.fieldId) : null;
  const targetAnswer = targetField ? response.answers[targetField.id] : null;
  const answerDisplay = Array.isArray(targetAnswer)
    ? targetAnswer.join(', ')
    : String(targetAnswer ?? rule.expectedValue ?? 'N/A');

  return template
    .replace(/\{form_title\}/gi, form.title)
    .replace(/\{rule_name\}/gi, rule.name)
    .replace(/\{question_label\}/gi, targetField?.label || 'Target Question')
    .replace(/\{selected_value\}/gi, answerDisplay)
    .replace(/\{submitted_time\}/gi, humanDate)
    .replace(/\{response_id\}/gi, response.id);
}

/**
 * Formats a Google Chat message (Cards v2 + fallback text) for a form submission
 */
export function buildGoogleChatPayload(
  form: FormDefinition,
  response: FormResponse,
  rule: ChatNotificationRule,
  appUrl?: string,
  spreadsheetUrl?: string
) {
  const design: ChatMessageDesign = rule.messageDesign || {};
  const humanDate = new Date(response.submittedAt).toLocaleString();
  const targetField = rule.fieldId ? form.fields.find((f) => f.id === rule.fieldId) : null;
  const targetAnswer = targetField ? response.answers[targetField.id] : null;
  const answerDisplay = Array.isArray(targetAnswer)
    ? targetAnswer.join(', ')
    : String(targetAnswer ?? 'N/A');

  // Evaluated custom titles & notes
  const rawTitle = design.customTitle || rule.customTitle || `🔔 ${form.title}`;
  const titleText = resolveTemplateTokens(rawTitle, form, response, rule);

  const rawSubtitle =
    design.subtitle ||
    `Trigger: ${rule.name}${design.includeTimestamp !== false ? ` • ${humanDate}` : ''}`;
  const subtitleText = resolveTemplateTokens(rawSubtitle, form, response, rule);

  const rawIntro = design.introMessage || '';
  const introText = resolveTemplateTokens(rawIntro, form, response, rule);

  const layout = design.layout || 'card';
  const notifyPrefix = design.notifyAll ? '<users/all> ' : '';
  const iconUrl = getChatIconUrl(design.iconEmoji);

  // Determine which fields to display
  const fieldsToInclude =
    design.visibleFieldIds && design.visibleFieldIds.length > 0
      ? form.fields.filter((f) => design.visibleFieldIds?.includes(f.id))
      : form.fields;

  const optionsOnNewLine = design.optionsOnNewLine !== false;

  // 1. Text-Only Mode (Minimal Markdown Format)
  if (layout === 'simple-text') {
    const textLines = [
      `${notifyPrefix}*${titleText}*`,
      subtitleText ? `_${subtitleText}_` : '',
      introText ? `\n${introText}\n` : '',
      targetField
        ? Array.isArray(targetAnswer) && optionsOnNewLine
          ? `👉 *${targetField.label}:*\n${targetAnswer.map((item) => `  ◦ \`${item}\``).join('\n')}`
          : `👉 *${targetField.label}:* \`${answerDisplay}\``
        : '',
    ];

    if (rule.includeFullSummary !== false) {
      textLines.push('\n*Answers Summary:*');
      fieldsToInclude.forEach((f) => {
        if (f.id === targetField?.id) return;
        const val = response.answers[f.id];
        if (val !== undefined && val !== null && val !== '') {
          if (Array.isArray(val)) {
            if (optionsOnNewLine) {
              textLines.push(`• *${f.label}:*\n${val.map((item) => `  ◦ ${item}`).join('\n')}`);
            } else {
              textLines.push(`• *${f.label}:* ${val.join(', ')}`);
            }
          } else {
            if (optionsOnNewLine) {
              textLines.push(`• *${f.label}:*\n  ${val}`);
            } else {
              textLines.push(`• *${f.label}:* ${val}`);
            }
          }
        }
      });
    }

    if (design.footerText) {
      textLines.push(`\n_${resolveTemplateTokens(design.footerText, form, response, rule)}_`);
    }

    return {
      text: textLines.filter(Boolean).join('\n'),
    };
  }

  // 2. Card & Compact Layout Modes
  const widgets: any[] = [];

  // Custom Intro Message
  if (introText) {
    widgets.push({
      textParagraph: {
        text: `<b>${introText}</b>`,
      },
    });
  }

  // Trigger Condition Highlight Widget
  if (targetField) {
    const accentColor = design.accentColor || '#059669';
    const isTargetArray = Array.isArray(targetAnswer);
    const targetFormatted = isTargetArray
      ? optionsOnNewLine
        ? targetAnswer.map((item) => `&nbsp;&nbsp;◦ <font color="${accentColor}"><b>${item}</b></font>`).join('<br>')
        : `<font color="${accentColor}"><b>${targetAnswer.join(', ')}</b></font>`
      : `<font color="${accentColor}"><b>${answerDisplay}</b></font>`;

    widgets.push({
      decoratedText: {
        topLabel: 'Trigger Question',
        text: `<b>${targetField.label}</b>`,
        bottomLabel: isTargetArray && optionsOnNewLine
          ? `Options Selected:<br>${targetFormatted}`
          : `Option Selected: ${targetFormatted}`,
        startIcon: {
          knownIcon: 'STAR',
        },
      },
    });
  }

  // Questions and Answers Widgets
  if (rule.includeFullSummary !== false && layout !== 'compact') {
    fieldsToInclude.forEach((field) => {
      if (field.id === targetField?.id) return;
      const val = response.answers[field.id];
      if (val !== undefined && val !== null && val !== '') {
        if (Array.isArray(val)) {
          if (optionsOnNewLine) {
            // Display each option on its own distinct line
            const formattedOptions = val.map((item) => `◦ ${item}`).join('<br>');
            widgets.push({
              decoratedText: {
                topLabel: field.label,
                text: formattedOptions,
                wrapText: true,
              },
            });
          } else {
            widgets.push({
              decoratedText: {
                topLabel: field.label,
                text: val.join(', '),
              },
            });
          }
        } else {
          widgets.push({
            decoratedText: {
              topLabel: field.label,
              text: String(val),
            },
          });
        }
      }
    });
  }

  // Compact layout: small summary widget
  if (layout === 'compact' && rule.includeFullSummary !== false) {
    const otherAnswers: string[] = [];
    fieldsToInclude.forEach((f) => {
      if (f.id === targetField?.id) return;
      const val = response.answers[f.id];
      if (val === undefined || val === null || val === '') return;

      if (Array.isArray(val)) {
        if (optionsOnNewLine) {
          otherAnswers.push(
            `• <b>${f.label}:</b><br>${val.map((item) => `&nbsp;&nbsp;◦ ${item}`).join('<br>')}`
          );
        } else {
          otherAnswers.push(`• <b>${f.label}:</b> ${val.join(', ')}`);
        }
      } else {
        if (optionsOnNewLine) {
          otherAnswers.push(`• <b>${f.label}:</b><br>&nbsp;&nbsp;${val}`);
        } else {
          otherAnswers.push(`• <b>${f.label}:</b> ${val}`);
        }
      }
    });

    if (otherAnswers.length > 0) {
      widgets.push({
        textParagraph: {
          text: otherAnswers.slice(0, 6).join('<br><br>'),
        },
      });
    }
  }

  // Action Buttons
  const buttons: any[] = [];
  if (design.includeAppletLink && appUrl) {
    buttons.push({
      text: '📋 View in PeppyForm',
      onClick: {
        openLink: { url: appUrl },
      },
    });
  }
  if (design.includeSheetLink && spreadsheetUrl) {
    buttons.push({
      text: '📊 Google Sheet',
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

  // Footer Note
  if (design.footerText) {
    widgets.push({
      decoratedText: {
        topLabel: 'Note',
        text: `<font color="#64748b">${resolveTemplateTokens(design.footerText, form, response, rule)}</font>`,
      },
    });
  } else if (design.includeTimestamp !== false) {
    widgets.push({
      decoratedText: {
        topLabel: 'Submitted At',
        text: `<font color="#64748b">${humanDate} • ID: ${response.id.substring(0, 10)}</font>`,
      },
    });
  }

  // Fallback text line
  let fallbackAnswers = '';
  if (rule.includeFullSummary !== false) {
    const summaryItems: string[] = [];
    fieldsToInclude.forEach((f) => {
      if (f.id === targetField?.id) return;
      const val = response.answers[f.id];
      if (val !== undefined && val !== null && val !== '') {
        if (Array.isArray(val)) {
          if (optionsOnNewLine) {
            summaryItems.push(`• *${f.label}:*\n${val.map((item) => `  ◦ ${item}`).join('\n')}`);
          } else {
            summaryItems.push(`• *${f.label}:* ${val.join(', ')}`);
          }
        } else {
          if (optionsOnNewLine) {
            summaryItems.push(`• *${f.label}:*\n  ${val}`);
          } else {
            summaryItems.push(`• *${f.label}:* ${val}`);
          }
        }
      }
    });
    if (summaryItems.length > 0) {
      fallbackAnswers = `\n\n*Answers Summary:*\n${summaryItems.join('\n')}`;
    }
  }

  const fallbackText = `${notifyPrefix}🔔 *${titleText}*\n👉 *${targetField ? targetField.label : 'Option'}:* ${answerDisplay}\n⏱️ ${humanDate}${fallbackAnswers}`;

  return {
    text: fallbackText,
    cardsV2: [
      {
        cardId: `peppy_${response.id}_${rule.id}`,
        card: {
          header: {
            title: titleText,
            subtitle: subtitleText,
            imageUrl: iconUrl,
            imageType: 'CIRCLE',
          },
          sections: [
            {
              header: layout === 'compact' ? 'Alert Summary' : 'Submission Details',
              collapsible: false,
              widgets: widgets.length > 0 ? widgets : [{ decoratedText: { text: 'Submitted successfully.' } }],
            },
          ],
        },
      },
    ],
  };
}

/**
 * Sends a message payload to Google Chat via the server relay or direct fetch
 */
export async function sendGoogleChatMessage(
  webhookUrl: string,
  payload: any
): Promise<{ success: boolean; error?: string }> {
  const trimmedUrl = webhookUrl.trim();
  if (!trimmedUrl) {
    return { success: false, error: 'Webhook URL cannot be empty' };
  }

  if (!trimmedUrl.startsWith('https://chat.googleapis.com/')) {
    return {
      success: false,
      error: 'Invalid Google Chat Webhook URL. It must begin with https://chat.googleapis.com/',
    };
  }

  // 1. Try server proxy route first (avoids any browser CORS restrictions)
  try {
    const proxyRes = await fetch('/api/send-chat-message', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        webhookUrl: trimmedUrl,
        messagePayload: payload,
      }),
    });

    if (proxyRes.ok) {
      return { success: true };
    }

    const errData = await proxyRes.json().catch(() => null);
    if (errData?.error) {
      return { success: false, error: errData.error };
    }
  } catch (proxyErr) {
    console.warn('Proxy route unavailable, attempting direct fetch...', proxyErr);
  }

  // 2. Direct fetch fallback
  try {
    const directRes = await fetch(trimmedUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json; charset=UTF-8',
      },
      body: JSON.stringify(payload),
    });

    if (directRes.ok) {
      return { success: true };
    }

    const errText = await directRes.text().catch(() => '');
    return {
      success: false,
      error: `Google Chat returned HTTP ${directRes.status}: ${errText}`,
    };
  } catch (directErr: any) {
    console.error('Failed to send Google Chat message directly:', directErr);
    return {
      success: false,
      error:
        directErr?.message ||
        'Failed to contact Google Chat webhook. Check your internet connection and webhook URL.',
    };
  }
}

/**
 * Sends an instant test message using the designed template
 */
export async function sendTestGoogleChatMessage(
  webhookUrl: string,
  form: FormDefinition,
  rule?: ChatNotificationRule
): Promise<{ success: boolean; error?: string }> {
  // Mock response for test preview
  const mockAnswers: Record<string, any> = {};
  form.fields.forEach((f) => {
    if (f.id === rule?.fieldId) {
      mockAnswers[f.id] = rule.expectedValue || 'Yes';
    } else if (f.options && f.options.length > 1) {
      // Provide multiple options for multi-choice fields to test new-line options layout
      mockAnswers[f.id] = f.type === 'multi-choice' || (f.type === 'bubble-select' && f.bubbleMultiple)
        ? f.options.slice(0, 3)
        : f.options[0];
    } else if (f.options && f.options.length > 0) {
      mockAnswers[f.id] = f.options[0];
    } else if (f.type === 'number') {
      mockAnswers[f.id] = 10;
    } else {
      mockAnswers[f.id] = 'Sample Response';
    }
  });

  const mockResponse: FormResponse = {
    id: `test_${Math.random().toString(36).substring(2, 8)}`,
    formId: form.id,
    submittedAt: new Date().toISOString(),
    answers: mockAnswers,
  };

  const testRule: ChatNotificationRule = rule || {
    id: 'test_rule',
    name: 'Test Alert',
    enabled: true,
    webhookUrl,
    triggerCondition: 'always',
    customTitle: `✅ Test: ${form.title}`,
  };

  const payload = buildGoogleChatPayload(
    form,
    mockResponse,
    testRule,
    typeof window !== 'undefined' ? window.location.href : undefined
  );

  return sendGoogleChatMessage(webhookUrl, payload);
}

/**
 * Dispatches notifications for all rules that match the newly submitted response
 */
export async function dispatchFormSubmissionChatAlerts(
  form: FormDefinition,
  response: FormResponse,
  spreadsheetUrl?: string
): Promise<{ dispatchedCount: number; errors: string[] }> {
  const matchingRules = evaluateNotificationRules(form, response.answers);
  if (matchingRules.length === 0) {
    return { dispatchedCount: 0, errors: [] };
  }

  let dispatchedCount = 0;
  const errors: string[] = [];
  const appUrl = typeof window !== 'undefined' ? window.location.href : undefined;

  for (const rule of matchingRules) {
    try {
      const targetWebhook =
        rule.webhookUrl?.trim() ||
        form.instantAlertsWebhookUrl?.trim() ||
        form.defaultChatWebhookUrl?.trim();
      if (!targetWebhook) {
        errors.push(`${rule.name}: No Webhook URL configured`);
        continue;
      }
      const payload = buildGoogleChatPayload(form, response, rule, appUrl, spreadsheetUrl);
      const res = await sendGoogleChatMessage(targetWebhook, payload);
      if (res.success) {
        dispatchedCount++;
      } else if (res.error) {
        errors.push(`${rule.name}: ${res.error}`);
      }
    } catch (err: any) {
      errors.push(`${rule.name}: ${err?.message || 'Delivery error'}`);
    }
  }

  return { dispatchedCount, errors };
}
