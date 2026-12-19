const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api/v1';

const ACCESS_KEY = 'kairoos_access_token';
const REFRESH_KEY = 'kairoos_refresh_token';
const WORKSPACE_KEY = 'kairoos_workspace_id';

export function getStoredTokens() {
  return {
    accessToken: localStorage.getItem(ACCESS_KEY),
    refreshToken: localStorage.getItem(REFRESH_KEY),
    workspaceId: localStorage.getItem(WORKSPACE_KEY),
  };
}

export function setStoredTokens(accessToken: string, refreshToken: string, workspaceId?: string) {
  localStorage.setItem(ACCESS_KEY, accessToken);
  localStorage.setItem(REFRESH_KEY, refreshToken);
  if (workspaceId) localStorage.setItem(WORKSPACE_KEY, workspaceId);
}

export function clearStoredTokens() {
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(REFRESH_KEY);
  localStorage.removeItem(WORKSPACE_KEY);
}

export class ApiError extends Error {
  status: number;
  detail: unknown;
  constructor(status: number, message: string, detail?: unknown) {
    super(message);
    this.status = status;
    this.detail = detail;
  }
}

async function refreshSessionIfNeeded(): Promise<string | null> {
  const { refreshToken } = getStoredTokens();
  if (!refreshToken) return null;
  const resp = await fetch(`${API_BASE}/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh_token: refreshToken }),
  });
  if (!resp.ok) {
    clearStoredTokens();
    return null;
  }
  const data = await resp.json();
  setStoredTokens(data.access_token, data.refresh_token, data.workspace?.id);
  return data.access_token;
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  retryOn401 = true,
): Promise<T> {
  const { accessToken, workspaceId } = getStoredTokens();
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);
  if (workspaceId) headers.set('X-Workspace-Id', workspaceId);

  const resp = await fetch(`${API_BASE}${path}`, { ...options, headers });

  if (resp.status === 401 && retryOn401) {
    const nextToken = await refreshSessionIfNeeded();
    if (nextToken) {
      return apiFetch<T>(path, options, false);
    }
  }

  const text = await resp.text();
  let parsed: unknown = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = text;
  }

  if (!resp.ok) {
    const detailObj = parsed as { detail?: unknown } | null;
    const msg =
      typeof detailObj?.detail === 'string'
        ? detailObj.detail
        : `Request failed with HTTP ${resp.status}`;
    throw new ApiError(resp.status, msg, detailObj?.detail ?? parsed);
  }

  return parsed as T;
}
