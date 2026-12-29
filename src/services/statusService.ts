import { StatusCheckResponse } from '../types/project';

export async function checkEndpointStatus(url: string): Promise<StatusCheckResponse> {
  const res = await fetch('/api/check-status', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url }),
  });

  if (!res.ok) {
    return {
      url,
      status: 'offline',
      httpCode: 0,
      latencyMs: 0,
      checkedAt: new Date().toISOString(),
      error: 'Status check request failed',
    };
  }
  return (await res.json()) as StatusCheckResponse;
}

export async function checkBatchEndpointStatus(urls: string[]): Promise<StatusCheckResponse[]> {
  if (!urls.length) return [];
  const res = await fetch('/api/check-batch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ urls }),
  });

  if (!res.ok) {
    const now = new Date().toISOString();
    return urls.map((url) => ({
      url,
      status: 'offline' as const,
      httpCode: 0,
      latencyMs: 0,
      checkedAt: now,
      error: 'Batch check failed',
    }));
  }

  const data = (await res.json()) as { results?: StatusCheckResponse[] };
  return Array.isArray(data.results) ? data.results : [];
}
