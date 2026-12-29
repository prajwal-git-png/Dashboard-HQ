import type { Request, Response } from 'express';
import { checkBatchUrls } from '../server/statusCheck';

function parseBody(body: unknown): Record<string, unknown> {
  if (body && typeof body === 'object') return body as Record<string, unknown>;
  if (typeof body === 'string') {
    try {
      const parsed = JSON.parse(body);
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }
  return {};
}

export default async function handler(req: Request, res: Response) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const body = parseBody(req.body);
  const urls = body.urls;
  if (!Array.isArray(urls) || urls.length === 0) {
    res.status(400).json({ error: 'Provide an array of URLs to check.' });
    return;
  }

  const results = await checkBatchUrls(urls);
  res.status(200).json({ results });
}
