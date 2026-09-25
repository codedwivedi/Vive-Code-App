import { FormDefinition, FormResponse } from '../types';

export const APP_SPREADSHEET_NAME = 'PeppyForm Database & History';
const STORAGE_KEY_SPREADSHEET_ID = 'peppyform_google_sheet_id';

export interface SheetSyncResult {
  spreadsheetId: string;
  spreadsheetUrl: string;
  formsSynced: number;
  responsesSynced: number;
  syncedAt: string;
}

export const getSavedSpreadsheetId = (): string | null => {
  try {
    const urlParams = new URLSearchParams(window.location.search);
    const fromUrl = urlParams.get('sheetId');
    if (fromUrl && fromUrl.trim()) {
      localStorage.setItem(STORAGE_KEY_SPREADSHEET_ID, fromUrl.trim());
      // Clean up the URL so the user stays on the clean main URL
      urlParams.delete('sheetId');
      const newQuery = urlParams.toString();
      const newUrl = window.location.pathname + (newQuery ? `?${newQuery}` : '') + window.location.hash;
      window.history.replaceState({}, '', newUrl);
      return fromUrl.trim();
    }
    return localStorage.getItem(STORAGE_KEY_SPREADSHEET_ID);
  } catch {
    return null;
  }
};

export const saveSpreadsheetId = (id: string | null) => {
  try {
    if (id) {
      localStorage.setItem(STORAGE_KEY_SPREADSHEET_ID, id);
    } else {
      localStorage.removeItem(STORAGE_KEY_SPREADSHEET_ID);
    }
    // Cleanly ensure no ?sheetId in URL
    const url = new URL(window.location.href);
    if (url.searchParams.has('sheetId')) {
      url.searchParams.delete('sheetId');
      window.history.replaceState({}, '', url.pathname + (url.search || '') + url.hash);
    }
  } catch {
    // ignore
  }
};

/**
 * Permanently deletes or trashes a Google Sheet from Google Drive
 */
export const deleteSpreadsheetFile = async (
  token: string,
  spreadsheetId: string
): Promise<boolean> => {
  try {
    const res = await fetch(`https://www.googleapis.com/drive/v3/files/${spreadsheetId}`, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
    if (res.ok || res.status === 404) {
      saveSpreadsheetId(null);
      return true;
    }
    // If direct DELETE fails, try trashing it
    const trashRes = await fetch(
      `https://www.googleapis.com/drive/v3/files/${spreadsheetId}?fields=id,trashed`,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ trashed: true }),
      }
    );
    saveSpreadsheetId(null);
    return trashRes.ok;
  } catch (e) {
    console.warn('Failed to delete Google Sheet from Drive:', e);
    saveSpreadsheetId(null);
    return false;
  }
};

/**
 * Searches user's Google Drive for existing PeppyForm spreadsheet or uses saved ID
 */
export const findOrCreateSpreadsheet = async (
  token: string,
  preferredId?: string | null
): Promise<{ id: string; url: string; isNew: boolean }> => {
  const targetId = preferredId || getSavedSpreadsheetId();

  // 1. If an ID is provided, verify it exists and is accessible
  if (targetId) {
    try {
      const checkRes = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${targetId}?fields=spreadsheetId,properties.title`,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      if (checkRes.ok) {
        const data = await checkRes.json();
        saveSpreadsheetId(data.spreadsheetId);
        return {
          id: data.spreadsheetId,
          url: `https://docs.google.com/spreadsheets/d/${data.spreadsheetId}`,
          isNew: false,
        };
      }
    } catch (e) {
      console.warn('Could not access saved spreadsheet, searching Drive...', e);
    }
  }

  // 2. Search user's Google Drive for an existing spreadsheet with matching name
  try {
    const query = encodeURIComponent(
      `name = '${APP_SPREADSHEET_NAME}' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false`
    );
    const driveRes = await fetch(
      `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name,webViewLink)&orderBy=modifiedTime desc`,
      {
        headers: { Authorization: `Bearer ${token}` },
      }
    );

    if (driveRes.ok) {
      const driveData = await driveRes.json();
      if (driveData.files && driveData.files.length > 0) {
        const existingFile = driveData.files[0];
        saveSpreadsheetId(existingFile.id);
        return {
          id: existingFile.id,
          url: `https://docs.google.com/spreadsheets/d/${existingFile.id}`,
          isNew: false,
        };
      }
    }
  } catch (e) {
    console.warn('Drive search failed, creating new spreadsheet...', e);
  }

  // 3. Create a brand new Google Spreadsheet
  const createRes = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      properties: {
        title: APP_SPREADSHEET_NAME,
      },
      sheets: [
        {
          properties: {
            title: 'Responses_History',
            gridProperties: { rowCount: 1000, columnCount: 26, frozenRowCount: 1 },
          },
        },
        {
          properties: {
            title: 'Form_Templates',
            gridProperties: { rowCount: 100, columnCount: 10, frozenRowCount: 1 },
          },
        },
      ],
    }),
  });

  if (!createRes.ok) {
    const errText = await createRes.text();
    throw new Error(`Failed to create Google Sheet: ${errText}`);
  }

  const createdData = await createRes.json();
  const newId = createdData.spreadsheetId;
  saveSpreadsheetId(newId);

  // Initialize sheet headers
  await initSheetHeaders(token, newId);

  return {
    id: newId,
    url: `https://docs.google.com/spreadsheets/d/${newId}`,
    isNew: true,
  };
};

/**
 * Initializes sheet tabs and headers
 */
const initSheetHeaders = async (token: string, spreadsheetId: string) => {
  const headersPayload = [
    {
      range: 'Responses_History!A1:G1',
      values: [
        [
          'Response ID',
          'Form ID',
          'Form Title',
          'Submitted At (ISO)',
          'Submitted Date (Human)',
          'Answers Summary',
          'Raw JSON Payload',
        ],
      ],
    },
    {
      range: 'Form_Templates!A1:E1',
      values: [['Form ID', 'Title', 'Description', 'Updated At', 'Full Form JSON']],
    },
  ];

  await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchUpdate`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: headersPayload,
      }),
    }
  );
};

/**
 * Pushes all forms and responses to the Google Sheet
 */
export const syncAllToSpreadsheet = async (
  token: string,
  spreadsheetId: string,
  forms: FormDefinition[],
  responses: FormResponse[]
): Promise<SheetSyncResult> => {
  // Ensure headers exist
  await initSheetHeaders(token, spreadsheetId);

  // 1. Prepare Forms rows
  const formRows = forms.map((f) => [
    f.id,
    f.title,
    f.description || '',
    f.updatedAt || new Date().toISOString(),
    JSON.stringify(f),
  ]);

  // 2. Prepare Responses rows
  const responseRows = responses.map((r) => {
    const form = forms.find((f) => f.id === r.formId);
    const formTitle = form ? form.title : r.formId;
    const humanDate = new Date(r.submittedAt).toLocaleString();

    // Human-readable summary of answers
    const summaryParts: string[] = [];
    if (form) {
      form.fields.forEach((field) => {
        const val = r.answers[field.id];
        if (val !== undefined && val !== null && val !== '') {
          const strVal = Array.isArray(val) ? val.join(', ') : String(val);
          summaryParts.push(`${field.label}: ${strVal}`);
        }
      });
    }

    return [
      r.id,
      r.formId,
      formTitle,
      r.submittedAt,
      humanDate,
      summaryParts.join(' | '),
      JSON.stringify(r.answers),
    ];
  });

  // Clear existing content below header and write fresh values
  // Forms tab
  await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/Form_Templates!A2:E500:clear`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    }
  );

  if (formRows.length > 0) {
    await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/Form_Templates!A2?valueInputOption=USER_ENTERED`,
      {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ values: formRows }),
      }
    );
  }

  // Responses tab
  await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/Responses_History!A2:G5000:clear`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    }
  );

  if (responseRows.length > 0) {
    await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/Responses_History!A2?valueInputOption=USER_ENTERED`,
      {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ values: responseRows }),
      }
    );
  }

  return {
    spreadsheetId,
    spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${spreadsheetId}`,
    formsSynced: forms.length,
    responsesSynced: responses.length,
    syncedAt: new Date().toISOString(),
  };
};

/**
 * Appends a newly submitted response directly to the Google Sheet
 */
export const appendResponseToSpreadsheet = async (
  token: string,
  spreadsheetId: string,
  form: FormDefinition,
  response: FormResponse
): Promise<boolean> => {
  try {
    const humanDate = new Date(response.submittedAt).toLocaleString();
    const summaryParts: string[] = [];
    form.fields.forEach((field) => {
      const val = response.answers[field.id];
      if (val !== undefined && val !== null && val !== '') {
        const strVal = Array.isArray(val) ? val.join(', ') : String(val);
        summaryParts.push(`${field.label}: ${strVal}`);
      }
    });

    const row = [
      response.id,
      response.formId,
      form.title,
      response.submittedAt,
      humanDate,
      summaryParts.join(' | '),
      JSON.stringify(response.answers),
    ];

    const res = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/Responses_History!A:G:append?valueInputOption=USER_ENTERED`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ values: [row] }),
      }
    );

    return res.ok;
  } catch (e) {
    console.error('Failed to append response to spreadsheet:', e);
    return false;
  }
};

/**
 * Batch appends multiple unsynced responses directly to the Google Sheet
 */
export const batchAppendResponsesToSpreadsheet = async (
  token: string,
  spreadsheetId: string,
  forms: FormDefinition[],
  responses: FormResponse[]
): Promise<string[]> => {
  if (responses.length === 0) return [];
  try {
    const rows = responses.map((response) => {
      const form = forms.find((f) => f.id === response.formId);
      const formTitle = form ? form.title : response.formId;
      const humanDate = new Date(response.submittedAt).toLocaleString();
      const summaryParts: string[] = [];
      if (form) {
        form.fields.forEach((field) => {
          const val = response.answers[field.id];
          if (val !== undefined && val !== null && val !== '') {
            const strVal = Array.isArray(val) ? val.join(', ') : String(val);
            summaryParts.push(`${field.label}: ${strVal}`);
          }
        });
      }

      return [
        response.id,
        response.formId,
        formTitle,
        response.submittedAt,
        humanDate,
        summaryParts.join(' | '),
        JSON.stringify(response.answers),
      ];
    });

    const res = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/Responses_History!A:G:append?valueInputOption=USER_ENTERED`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ values: rows }),
      }
    );

    if (res.ok) {
      return responses.map((r) => r.id);
    }
    return [];
  } catch (e) {
    console.error('Failed to batch append responses to spreadsheet:', e);
    return [];
  }
};

/**
 * Direct webhook submission for Google Sheets (via Apps Script Web App)
 */
export const appendViaWebhook = async (
  webhookUrl: string,
  form: FormDefinition,
  response: FormResponse
): Promise<boolean> => {
  try {
    await fetch(webhookUrl, {
      method: 'POST',
      mode: 'no-cors',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        responseId: response.id,
        formId: form.id,
        formTitle: form.title,
        submittedAt: response.submittedAt,
        answers: response.answers,
      }),
    });
    return true;
  } catch (err) {
    console.warn('Webhook append failed:', err);
    return false;
  }
};

/**
 * Fetches all forms and responses from the Google Sheet
 */
export const fetchSpreadsheetData = async (
  token: string,
  spreadsheetId: string
): Promise<{ forms: FormDefinition[]; responses: FormResponse[] }> => {
  // Read Forms
  const formsRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/Form_Templates!A2:E500`,
    {
      headers: { Authorization: `Bearer ${token}` },
    }
  );

  const parsedForms: FormDefinition[] = [];
  if (formsRes.ok) {
    const data = await formsRes.json();
    if (data.values && Array.isArray(data.values)) {
      data.values.forEach((row: string[]) => {
        const jsonStr = row[4];
        if (jsonStr) {
          try {
            const formObj = JSON.parse(jsonStr);
            if (formObj && formObj.id && formObj.title && Array.isArray(formObj.fields)) {
              parsedForms.push(formObj);
            }
          } catch (e) {
            console.warn('Could not parse form JSON row', e);
          }
        }
      });
    }
  }

  // Read Responses
  const responsesRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/Responses_History!A2:G5000`,
    {
      headers: { Authorization: `Bearer ${token}` },
    }
  );

  const parsedResponses: FormResponse[] = [];
  if (responsesRes.ok) {
    const data = await responsesRes.json();
    if (data.values && Array.isArray(data.values)) {
      data.values.forEach((row: string[]) => {
        const id = row[0];
        const formId = row[1];
        const submittedAt = row[3] || new Date().toISOString();
        const jsonStr = row[6];
        if (id && formId && jsonStr) {
          try {
            const answers = JSON.parse(jsonStr);
            parsedResponses.push({
              id,
              formId,
              submittedAt,
              answers: answers || {},
            });
          } catch (e) {
            console.warn('Could not parse response JSON row', e);
          }
        }
      });
    }
  }

  return {
    forms: parsedForms,
    responses: parsedResponses,
  };
};
