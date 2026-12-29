export type ProjectCategory = 'Web App' | 'Tool' | 'Experiment' | 'API' | 'Landing';

export type ProjectHealthStatus = 'online' | 'degraded' | 'offline' | 'unknown';

export const PROJECT_CATEGORIES: ProjectCategory[] = [
  'Web App',
  'Tool',
  'Experiment',
  'API',
  'Landing',
];

export const HOST_OPTIONS: string[] = [
  'Vercel',
  'Cloud Run',
  'Netlify',
  'GitHub Pages',
  'Cloudflare',
  'Other',
];

export interface ProjectRecord {
  id: string;
  ownerId: string;
  name: string;
  url: string;
  repoUrl: string;
  description: string;
  category: ProjectCategory;
  host: string;
  thumbnailUrl: string;
  pinned: boolean;
  sortOrder: number;
  lastStatus: ProjectHealthStatus;
  lastHttpCode: number;
  lastLatencyMs: number;
  lastCheckedAt: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProjectFormInput {
  name: string;
  url: string;
  repoUrl: string;
  description: string;
  category: ProjectCategory;
  host: string;
  thumbnailUrl: string;
  pinned: boolean;
}

export interface StatusCheckResponse {
  url: string;
  status: 'online' | 'degraded' | 'offline';
  httpCode: number;
  latencyMs: number;
  checkedAt: string;
  error?: string;
}

export const FIELD_LIMITS = {
  nameMax: 80,
  urlMax: 500,
  repoUrlMax: 500,
  descriptionMax: 240,
  hostMax: 48,
  thumbnailUrlMax: 600,
  checkedAtMax: 40,
} as const;

export const HTTP_URL_PATTERN = /^https?:\/\/.+/;
export const OPTIONAL_HTTP_URL_PATTERN = /^(|https?:\/\/.+)$/;
export const THUMBNAIL_URL_PATTERN = /^(|https?:\/\/.+|\/src\/assets\/.+)$/;
