import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { Request, Response } from 'express';
import dotenv from 'dotenv';
import { checkBatchUrls, checkSingleUrl } from './server/statusCheck.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

async function createServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post('/api/check-status', async (req: Request, res: Response) => {
    const rawUrl = req.body?.url;
    if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
      res.status(400).json({ error: 'Please provide a valid http(s) URL.' });
      return;
    }
    const result = await checkSingleUrl(rawUrl.trim());
    res.json(result);
  });

  app.post('/api/check-batch', async (req: Request, res: Response) => {
    const urls = req.body?.urls;
    if (!Array.isArray(urls) || urls.length === 0) {
      res.status(400).json({ error: 'Provide an array of URLs to check.' });
      return;
    }
    const results = await checkBatchUrls(urls);
    res.json({ results });
  });

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Launchdeck server listening on http://localhost:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
