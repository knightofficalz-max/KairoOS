import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  apiFetch,
  clearStoredTokens,
  getStoredTokens,
  setStoredTokens,
} from '../lib/api';

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  theme_preference: 'dark' | 'light';
  focus_profile: string;
  language: string;
}

export interface WorkspaceInfo {
  id: string;
  name: string;
  slug: string;
  role: string;
}

interface TokenBundle {
  access_token: string;
  refresh_token: string;
  user: UserProfile;
  workspace: WorkspaceInfo;
}

interface AuthContextValue {
  user: UserProfile | null;
  workspaces: WorkspaceInfo[];
  activeWorkspace: WorkspaceInfo | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, fullName: string, password: string, workspaceName?: string) => Promise<void>;
  logout: () => Promise<void>;
  switchWorkspace: (workspaceId: string) => void;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [workspaces, setWorkspaces] = useState<WorkspaceInfo[]>([]);
  const [activeWorkspace, setActiveWorkspace] = useState<WorkspaceInfo | null>(null);
  const [loading, setLoading] = useState(true);

  const loadAuthenticatedState = useCallback(async () => {
    const { accessToken, workspaceId } = getStoredTokens();
    if (!accessToken) {
      setUser(null);
      setWorkspaces([]);
      setActiveWorkspace(null);
      setLoading(false);
      return;
    }
    try {
      const [me, wsList] = await Promise.all([
        apiFetch<UserProfile>('/auth/me'),
        apiFetch<WorkspaceInfo[]>('/workspaces'),
      ]);
      setUser(me);
      setWorkspaces(wsList);
      const selected = wsList.find((w) => w.id === workspaceId) || wsList[0] || null;
      setActiveWorkspace(selected);
      if (selected) localStorage.setItem('kairoos_workspace_id', selected.id);
    } catch {
      clearStoredTokens();
      setUser(null);
      setWorkspaces([]);
      setActiveWorkspace(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAuthenticatedState();
  }, [loadAuthenticatedState]);

  const login = async (email: string, password: string) => {
    const data = await apiFetch<TokenBundle>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password, platform: 'web', device_name: 'Web Browser' }),
    });
    setStoredTokens(data.access_token, data.refresh_token, data.workspace.id);
    await loadAuthenticatedState();
  };

  const register = async (
    email: string,
    fullName: string,
    password: string,
    workspaceName?: string,
  ) => {
    const data = await apiFetch<TokenBundle>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email,
        full_name: fullName,
        password,
        workspace_name: workspaceName || undefined,
        platform: 'web',
        device_name: 'Web Browser',
      }),
    });
    setStoredTokens(data.access_token, data.refresh_token, data.workspace.id);
    await loadAuthenticatedState();
  };

  const logout = async () => {
    try {
      await apiFetch('/auth/logout', { method: 'POST' });
    } catch {
      // ignore errors if session already expired
    }
    clearStoredTokens();
    setUser(null);
    setWorkspaces([]);
    setActiveWorkspace(null);
  };

  const switchWorkspace = (workspaceId: string) => {
    const target = workspaces.find((w) => w.id === workspaceId) || null;
    if (target) {
      localStorage.setItem('kairoos_workspace_id', target.id);
      setActiveWorkspace(target);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        workspaces,
        activeWorkspace,
        loading,
        login,
        register,
        logout,
        switchWorkspace,
        refreshProfile: loadAuthenticatedState,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
