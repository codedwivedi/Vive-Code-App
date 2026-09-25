import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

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

  // Health check endpoint
  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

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
