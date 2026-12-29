import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { SAMPLE_PROJECTS } from '../data/samples';
import {
  FIELD_LIMITS,
  HTTP_URL_PATTERN,
  OPTIONAL_HTTP_URL_PATTERN,
  ProjectFormInput,
  ProjectHealthStatus,
  ProjectRecord,
  THUMBNAIL_URL_PATTERN,
} from '../types/project';

function projectsPath(userId: string) {
  return `users/${userId}/projects`;
}

function metaDocPath(userId: string) {
  return `users/${userId}/meta/workspace`;
}

function safeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().replace(/[^a-zA-Z0-9_-]/g, '');
  }
  return `proj_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function normalizeUrlInput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return trimmed;
}

export function validateProjectInput(input: ProjectFormInput): {
  valid: boolean;
  error?: string;
  sanitized: ProjectFormInput;
} {
  const name = input.name.trim().slice(0, FIELD_LIMITS.nameMax);
  const url = normalizeUrlInput(input.url).slice(0, FIELD_LIMITS.urlMax);
  const repoUrl = normalizeUrlInput(input.repoUrl).slice(0, FIELD_LIMITS.repoUrlMax);
  const description = input.description.trim().slice(0, FIELD_LIMITS.descriptionMax);
  const host = input.host.trim().slice(0, FIELD_LIMITS.hostMax);
  const thumbnailUrl = input.thumbnailUrl.trim().slice(0, FIELD_LIMITS.thumbnailUrlMax);

  if (!name) {
    return { valid: false, error: 'Project name is required.', sanitized: { ...input, name, url, repoUrl, description, host, thumbnailUrl } };
  }
  if (!HTTP_URL_PATTERN.test(url)) {
    return { valid: false, error: 'Live URL must start with http:// or https://.', sanitized: { ...input, name, url, repoUrl, description, host, thumbnailUrl } };
  }
  if (!OPTIONAL_HTTP_URL_PATTERN.test(repoUrl)) {
    return { valid: false, error: 'Repository URL must start with http:// or https://.', sanitized: { ...input, name, url, repoUrl, description, host, thumbnailUrl } };
  }
  if (!THUMBNAIL_URL_PATTERN.test(thumbnailUrl)) {
    return { valid: false, error: 'Thumbnail must be an http(s) image URL or left blank.', sanitized: { ...input, name, url, repoUrl, description, host, thumbnailUrl } };
  }

  return {
    valid: true,
    sanitized: {
      name,
      url,
      repoUrl,
      description,
      category: input.category,
      host,
      thumbnailUrl,
      pinned: Boolean(input.pinned),
    },
  };
}

export function subscribeUserProjects(
  userId: string,
  onData: (projects: ProjectRecord[]) => void,
  onError: (err: Error) => void,
): () => void {
  const path = projectsPath(userId);
  const q = query(collection(db, path), where('ownerId', '==', userId), limit(100));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: ProjectRecord[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerId: String(data.ownerId || userId),
          name: String(data.name || ''),
          url: String(data.url || ''),
          repoUrl: String(data.repoUrl || ''),
          description: String(data.description || ''),
          category: data.category || 'Web App',
          host: String(data.host || ''),
          thumbnailUrl: String(data.thumbnailUrl || ''),
          pinned: Boolean(data.pinned),
          sortOrder: typeof data.sortOrder === 'number' ? data.sortOrder : 0,
          lastStatus: (data.lastStatus as ProjectHealthStatus) || 'unknown',
          lastHttpCode: typeof data.lastHttpCode === 'number' ? data.lastHttpCode : 0,
          lastLatencyMs: typeof data.lastLatencyMs === 'number' ? data.lastLatencyMs : 0,
          lastCheckedAt: String(data.lastCheckedAt || ''),
          createdAt: data.createdAt,
          updatedAt: data.updatedAt,
        };
      });

      items.sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return a.sortOrder - b.sortOrder;
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export async function createProject(
  userId: string,
  input: ProjectFormInput,
  nextSortOrder: number,
): Promise<string> {
  const { valid, error, sanitized } = validateProjectInput(input);
  if (!valid) throw new Error(error || 'Invalid project data.');

  const id = safeId();
  const path = `${projectsPath(userId)}/${id}`;
  try {
    await setDoc(doc(db, projectsPath(userId), id), {
      ownerId: userId,
      name: sanitized.name,
      url: sanitized.url,
      repoUrl: sanitized.repoUrl,
      description: sanitized.description,
      category: sanitized.category,
      host: sanitized.host,
      thumbnailUrl: sanitized.thumbnailUrl,
      pinned: sanitized.pinned,
      sortOrder: Math.max(0, Math.min(1000000, Math.round(nextSortOrder))),
      lastStatus: 'unknown',
      lastHttpCode: 0,
      lastLatencyMs: 0,
      lastCheckedAt: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateProjectDetails(
  userId: string,
  projectId: string,
  input: ProjectFormInput,
  sortOrder: number,
): Promise<void> {
  const { valid, error, sanitized } = validateProjectInput(input);
  if (!valid) throw new Error(error || 'Invalid project data.');

  const path = `${projectsPath(userId)}/${projectId}`;
  try {
    await updateDoc(doc(db, projectsPath(userId), projectId), {
      name: sanitized.name,
      url: sanitized.url,
      repoUrl: sanitized.repoUrl,
      description: sanitized.description,
      category: sanitized.category,
      host: sanitized.host,
      thumbnailUrl: sanitized.thumbnailUrl,
      pinned: sanitized.pinned,
      sortOrder: Math.max(0, Math.min(1000000, Math.round(sortOrder))),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function toggleProjectPinned(
  userId: string,
  projectId: string,
  pinned: boolean,
): Promise<void> {
  const path = `${projectsPath(userId)}/${projectId}`;
  try {
    await updateDoc(doc(db, projectsPath(userId), projectId), {
      pinned: Boolean(pinned),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function recordProjectStatus(
  userId: string,
  projectId: string,
  status: ProjectHealthStatus,
  httpCode: number,
  latencyMs: number,
  checkedAt: string,
): Promise<void> {
  const path = `${projectsPath(userId)}/${projectId}`;
  try {
    await updateDoc(doc(db, projectsPath(userId), projectId), {
      lastStatus: status,
      lastHttpCode: Math.max(0, Math.min(599, Math.round(httpCode))),
      lastLatencyMs: Math.max(0, Math.min(60000, Math.round(latencyMs))),
      lastCheckedAt: checkedAt.slice(0, FIELD_LIMITS.checkedAtMax),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function removeProject(userId: string, projectId: string): Promise<void> {
  const path = `${projectsPath(userId)}/${projectId}`;
  try {
    await deleteDoc(doc(db, projectsPath(userId), projectId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function getHasSeeded(userId: string): Promise<boolean> {
  const path = metaDocPath(userId);
  try {
    const snap = await getDoc(doc(db, path));
    return snap.exists() && snap.data()?.hasSeeded === true;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function seedSampleProjectsOnce(userId: string): Promise<boolean> {
  const metaPath = metaDocPath(userId);
  const already = await getHasSeeded(userId);
  if (already) return false;

  try {
    const batch = writeBatch(db);
    SAMPLE_PROJECTS.forEach((sample, idx) => {
      const id = `sample_${idx}_${safeId().slice(0, 8)}`;
      const ref = doc(db, projectsPath(userId), id);
      batch.set(ref, {
        ...sample,
        ownerId: userId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    const metaRef = doc(db, metaPath);
    const metaSnap = await getDoc(metaRef);
    if (metaSnap.exists()) {
      batch.update(metaRef, { hasSeeded: true, updatedAt: serverTimestamp() });
    } else {
      batch.set(metaRef, {
        ownerId: userId,
        hasSeeded: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, metaPath);
  }
}
