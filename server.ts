import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// In-memory schedules store for background cron execution
interface ServerPersonSchedule {
  id: string;
  name: string;
  email?: string;
  role?: string;
  optIn: boolean;
  loginTime: string; // "10:00"
  logoutTime: string; // "19:00"
  reportTime: string; // "19:15"
  customWebhookUrl?: string;
  daysOfWeek?: number[];
  notes?: string;
  matchedFormFieldId?: string;
  matchingValue?: string;
  lastReportSentDate?: string;
  lastReportSentAt?: string;
  lastReportStatus?: 'success' | 'failed' | 'idle';
  lastReportError?: string;
}

let storedSchedules: ServerPersonSchedule[] = [
  {
    id: 'person_shashank',
    name: 'Shashank',
    role: 'Operations & Records',
    optIn: true,
    loginTime: '10:00', // 10:00 AM
    logoutTime: '19:00', // 7:00 PM
    reportTime: '19:15', // 7:15 PM (15m post-logout)
    daysOfWeek: [1, 2, 3, 4, 5],
    notes: 'Shift ends at 7:00 PM. Report sent at 7:15 PM.',
  },
  {
    id: 'person_samriddhi',
    name: 'Samriddhi',
    role: 'Operations & Records',
    optIn: true,
    loginTime: '09:30', // 9:30 AM
    logoutTime: '18:30', // 6:30 PM
    reportTime: '18:45', // 6:45 PM (15m post-logout)
    daysOfWeek: [1, 2, 3, 4, 5],
    notes: 'Shift ends at 6:30 PM. Report sent at 6:45 PM.',
  },
  {
    id: 'person_tanya',
    name: 'Tanya',
    role: 'Operations & Records',
    optIn: true,
    loginTime: '09:00', // 9:00 AM
    logoutTime: '18:00', // 6:00 PM
    reportTime: '18:15', // 6:15 PM (15m post-logout)
    daysOfWeek: [1, 2, 3, 4, 5],
    notes: 'Shift ends at 6:00 PM. Report sent at 6:15 PM.',
  },
];

let globalDefaultWebhookUrl = '';
let storedAutoDispatchEnabled = false; // Master flag: false by default to ensure manual-only dispatch

async function startServer() {
  const app = express();
  const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

  app.use(express.json());

  // API endpoint to relay Google Chat Webhook messages without browser CORS issues
  app.post('/api/send-chat-message', async (req, res) => {
    try {
      const { webhookUrl, messagePayload } = req.body;
      if (!webhookUrl || typeof webhookUrl !== 'string') {
        return res.status(400).json({ error: 'Missing or invalid webhookUrl' });
      }

      // Security: Validate that webhook URL is a valid Google Chat endpoint
      if (!webhookUrl.startsWith('https://chat.googleapis.com/')) {
        return res.status(400).json({
          error: 'URL must be a valid Google Chat webhook (https://chat.googleapis.com/...)',
        });
      }

      const response = await fetch(webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json; charset=UTF-8',
        },
        body: JSON.stringify(messagePayload),
      });

      const responseData = await response.json().catch(() => null);

      if (!response.ok) {
        return res.status(response.status).json({
          error: responseData?.error?.message || `Google Chat API returned status ${response.status}`,
          details: responseData,
        });
      }

      return res.json({ success: true, data: responseData });
    } catch (error: any) {
      console.error('Error forwarding to Google Chat:', error);
      return res.status(500).json({ error: error.message || 'Internal server error' });
    }
  });

  // Get current daily report schedules
  app.get('/api/daily-report-schedules', (req, res) => {
    res.json({
      schedules: storedSchedules,
      defaultWebhookUrl: globalDefaultWebhookUrl,
      autoDispatchEnabled: storedAutoDispatchEnabled,
    });
  });

  // Update daily report schedules
  app.post('/api/daily-report-schedules', (req, res) => {
    const { schedules, defaultWebhookUrl, autoDispatchEnabled } = req.body;
    if (Array.isArray(schedules)) {
      storedSchedules = schedules;
    }
    if (typeof defaultWebhookUrl === 'string') {
      globalDefaultWebhookUrl = defaultWebhookUrl;
    }
    if (typeof autoDispatchEnabled === 'boolean') {
      storedAutoDispatchEnabled = autoDispatchEnabled;
    }
    res.json({
      success: true,
      count: storedSchedules.length,
      autoDispatchEnabled: storedAutoDispatchEnabled,
    });
  });

  // Manual Trigger endpoint for sending a person's daily report
  app.post('/api/trigger-daily-report', async (req, res) => {
    try {
      const { personId, webhookUrl, payload } = req.body;
      const targetWebhook = webhookUrl || globalDefaultWebhookUrl;

      if (!targetWebhook || !targetWebhook.startsWith('https://chat.googleapis.com/')) {
        return res.status(400).json({
          error: 'Invalid or missing Google Chat Webhook URL (must start with https://chat.googleapis.com/)',
        });
      }

      const chatRes = await fetch(targetWebhook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=UTF-8' },
        body: JSON.stringify(payload),
      });

      const data = await chatRes.json().catch(() => null);
      if (!chatRes.ok) {
        return res.status(chatRes.status).json({
          error: data?.error?.message || `Google Chat error status ${chatRes.status}`,
        });
      }

      // Mark person as sent today
      if (personId) {
        const todayStr = new Date().toISOString().split('T')[0];
        storedSchedules = storedSchedules.map((p) =>
          p.id === personId
            ? {
                ...p,
                lastReportSentDate: todayStr,
                lastReportSentAt: new Date().toISOString(),
                lastReportStatus: 'success',
              }
            : p
        );
      }

      return res.json({ success: true, data });
    } catch (e: any) {
      console.error('Trigger daily report error:', e);
      return res.status(500).json({ error: e?.message || 'Failed to dispatch daily report' });
    }
  });

  // Health check endpoint
  app.get('/api/health', (req, res) => {
    res.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      activeSchedulesCount: storedSchedules.filter((s) => s.optIn).length,
    });
  });

  // Background scheduler running every 30 seconds
  setInterval(async () => {
    try {
      // MASTER CONTROL: Only execute automated background dispatches if explicitly enabled by admin
      if (!storedAutoDispatchEnabled) {
        return;
      }

      const now = new Date();
      const currentH = now.getHours();
      const currentM = now.getMinutes();
      const curHStr = currentH < 10 ? `0${currentH}` : `${currentH}`;
      const curMStr = currentM < 10 ? `0${currentM}` : `${currentM}`;
      const currentTimeStr = `${curHStr}:${curMStr}`;
      const todayDateStr = now.toISOString().split('T')[0];
      const dayOfWeek = now.getDay();

      for (let i = 0; i < storedSchedules.length; i++) {
        const person = storedSchedules[i];
        if (!person.optIn) continue;

        // Verify day of week
        if (person.daysOfWeek && person.daysOfWeek.length > 0) {
          if (!person.daysOfWeek.includes(dayOfWeek)) continue;
        }

        // Check if already sent today
        if (person.lastReportSentDate === todayDateStr) continue;

        // Check if time matches scheduled report time
        if (person.reportTime === currentTimeStr) {
          const webhook = person.customWebhookUrl || globalDefaultWebhookUrl;
          if (!webhook || !webhook.startsWith('https://chat.googleapis.com/')) {
            continue;
          }

          console.log(
            `[Daily Report Scheduler] Dispatching daily report for ${person.name} (Shift: ${person.loginTime} - ${person.logoutTime} -> Report: ${person.reportTime})`
          );

          const payload = {
            text: `📊 *Daily Shift Report: ${person.name}*\n• Shift: ${person.loginTime} to ${person.logoutTime}\n• Report Time: ${person.reportTime}\n• Status: Shift Completed & Handed Over`,
            cardsV2: [
              {
                cardId: `auto_report_${person.id}_${Date.now()}`,
                card: {
                  header: {
                    title: `📋 Daily Shift Report: ${person.name}`,
                    subtitle: `Shift: ${person.loginTime} - ${person.logoutTime} • Auto-delivered at ${person.reportTime}`,
                    imageUrl:
                      'https://images.unsplash.com/photo-1555852095-64e7428df0fa?w=96&h=96&fit=crop&crop=faces',
                    imageType: 'CIRCLE',
                  },
                  sections: [
                    {
                      header: 'Shift Summary',
                      widgets: [
                        {
                          decoratedText: {
                            topLabel: 'Staff Member',
                            text: `<b>${person.name}</b> (${person.role || 'Staff'})`,
                            bottomLabel: `Login: ${person.loginTime} | Logout: ${person.logoutTime}`,
                            startIcon: { knownIcon: 'CLOCK' },
                          },
                        },
                        {
                          decoratedText: {
                            topLabel: 'Status',
                            text: '<font color="#059669"><b>✅ Shift Completed</b></font>',
                            bottomLabel: `Auto-sent 15 mins after logout at ${person.reportTime}`,
                            startIcon: { knownIcon: 'COMPLETED' },
                          },
                        },
                        ...(person.notes
                          ? [
                              {
                                decoratedText: {
                                  topLabel: 'Handover Notes',
                                  text: person.notes,
                                  startIcon: { knownIcon: 'MEMBERSHIP' },
                                },
                              },
                            ]
                          : []),
                      ],
                    },
                  ],
                },
              },
            ],
          };

          try {
            const sendRes = await fetch(webhook, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json; charset=UTF-8' },
              body: JSON.stringify(payload),
            });

            if (sendRes.ok) {
              storedSchedules[i] = {
                ...person,
                lastReportSentDate: todayDateStr,
                lastReportSentAt: now.toISOString(),
                lastReportStatus: 'success',
              };
              console.log(`[Daily Report Scheduler] Successfully sent report for ${person.name}!`);
            } else {
              const err = await sendRes.text().catch(() => '');
              storedSchedules[i] = {
                ...person,
                lastReportStatus: 'failed',
                lastReportError: `HTTP ${sendRes.status}: ${err}`,
              };
              console.error(`[Daily Report Scheduler] Error sending report for ${person.name}:`, err);
            }
          } catch (fetchErr: any) {
            console.error(`[Daily Report Scheduler] Network error for ${person.name}:`, fetchErr);
            storedSchedules[i] = {
              ...person,
              lastReportStatus: 'failed',
              lastReportError: fetchErr?.message || 'Network error',
            };
          }
        }
      }
    } catch (schedErr) {
      console.error('[Daily Report Scheduler] Error:', schedErr);
    }
  }, 30000);

  const isProduction = process.env.NODE_ENV === 'production';

  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (req, res) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
