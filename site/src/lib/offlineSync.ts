import { apiFetch } from './api';

export interface QueuedNoteMutation {
  localKey: string;
  id?: string;
  title: string;
  content_markdown: string;
  tags: string[];
  base_revision: number;
  queued_at: string;
}

export interface SyncConflictItem {
  note_id: string;
  client_base_revision: number;
  server_revision: number;
  server_note: {
    id: string;
    title: string;
    content_markdown: string;
    version: number;
    sync_revision: number;
  };
}

const QUEUE_KEY = 'kairoos_pending_note_queue';
const CACHE_KEY = 'kairoos_cached_notes';

export function getQueuedNotes(): QueuedNoteMutation[] {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    return raw ? (JSON.parse(raw) as QueuedNoteMutation[]) : [];
  } catch {
    return [];
  }
}

export function enqueueNoteMutation(mut: QueuedNoteMutation): QueuedNoteMutation[] {
  const list = getQueuedNotes().filter(
    (item) => !(mut.id && item.id === mut.id) && item.localKey !== mut.localKey,
  );
  const next = [...list, mut];
  localStorage.setItem(QUEUE_KEY, JSON.stringify(next));
  return next;
}

export function removeQueuedNote(localKey: string) {
  const next = getQueuedNotes().filter((item) => item.localKey !== localKey);
  localStorage.setItem(QUEUE_KEY, JSON.stringify(next));
}

export function cacheNotesLocally(notes: unknown[]) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(notes));
  } catch {
    // ignore storage quota errors
  }
}

export function getCachedNotes<T>(): T[] {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? (JSON.parse(raw) as T[]) : [];
  } catch {
    return [];
  }
}

export async function flushQueuedNotes(): Promise<{
  appliedCount: number;
  conflicts: SyncConflictItem[];
}> {
  const pending = getQueuedNotes();
  if (pending.length === 0) return { appliedCount: 0, conflicts: [] };

  const res = await apiFetch<{
    applied: { id: string }[];
    conflicts: SyncConflictItem[];
  }>('/sync/push-notes', {
    method: 'POST',
    body: JSON.stringify(
      pending.map((m) => ({
        id: m.id,
        title: m.title,
        content_markdown: m.content_markdown,
        tags: m.tags,
        base_revision: m.base_revision,
      })),
    ),
  });

  const conflictIds = new Set(res.conflicts.map((c) => c.note_id));
  const remaining = pending.filter((m) => m.id && conflictIds.has(m.id));
  localStorage.setItem(QUEUE_KEY, JSON.stringify(remaining));

  return {
    appliedCount: res.applied.length,
    conflicts: res.conflicts,
  };
}
