import React, { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  BookOpen,
  Bot,
  Compass,
  FileText,
  FolderKanban,
  Home,
  KeyRound,
  Library,
  LogOut,
  Menu,
  MessageSquare,
  Microscope,
  Moon,
  Plus,
  Search,
  Settings,
  Sun,
  Video,
  Wifi,
  WifiOff,
  Workflow,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { apiFetch } from '../lib/api';
import { flushQueuedNotes, getQueuedNotes } from '../lib/offlineSync';

const NAV_ITEMS = [
  { to: '/app', label: 'Home', icon: <Home size={16} />, end: true },
  { to: '/app/ai', label: 'AI Command', icon: <MessageSquare size={16} /> },
  { to: '/app/notes', label: 'Notes', icon: <FileText size={16} /> },
  { to: '/app/research', label: 'Research', icon: <Microscope size={16} /> },
  { to: '/app/documents', label: 'Documents', icon: <BookOpen size={16} /> },
  { to: '/app/projects', label: 'Projects & Tasks', icon: <FolderKanban size={16} /> },
  { to: '/app/knowledge', label: 'Knowledge', icon: <Library size={16} /> },
  { to: '/app/agents', label: 'Agents', icon: <Bot size={16} /> },
  { to: '/app/automations', label: 'Automations', icon: <Workflow size={16} /> },
  { to: '/app/browser', label: 'Kairo Browser', icon: <Compass size={16} /> },
  { to: '/app/video', label: 'Video Intel', icon: <Video size={16} /> },
  { to: '/app/analytics', label: 'Analytics', icon: <BarChart3 size={16} /> },
  { to: '/app/providers', label: 'AI Providers', icon: <KeyRound size={16} /> },
  { to: '/app/settings', label: 'Settings', icon: <Settings size={16} /> },
];

interface SearchResults {
  notes: { id: string; title: string }[];
  tasks: { id: string; title: string; status: string }[];
  projects: { id: string; name: string }[];
  documents: { id: string; title: string }[];
  research: { id: string; title: string }[];
  knowledge: { id: string; title: string }[];
}

interface NotificationItem {
  id: string;
  title: string;
  body: string;
  is_read: boolean;
  created_at: string;
}

export const WorkspaceLayout: React.FC = () => {
  const { user, workspaces, activeWorkspace, switchWorkspace, refreshProfile, logout } = useAuth();
  const { theme, toggleTheme, logoSrc } = useTheme();
  const navigate = useNavigate();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const [wsModalOpen, setWsModalOpen] = useState(false);
  const [newWsName, setNewWsName] = useState('');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResults | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [online, setOnline] = useState(navigator.onLine);
  const [queuedCount, setQueuedCount] = useState(() => getQueuedNotes().length);

  const loadNotifications = async () => {
    try {
      const list = await apiFetch<NotificationItem[]>('/notifications');
      setNotifications(list);
    } catch {
      // ignore offline
    }
  };

  useEffect(() => {
    loadNotifications();
    const handleOnline = async () => {
      setOnline(true);
      try {
        await flushQueuedNotes();
      } catch {
        // handled inside notes studio
      }
      setQueuedCount(getQueuedNotes().length);
      loadNotifications();
    };
    const handleOffline = () => setOnline(false);
    const handleQueueChanged = () => setQueuedCount(getQueuedNotes().length);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('storage', handleQueueChanged);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('storage', handleQueueChanged);
    };
  }, [activeWorkspace?.id]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
        setMobileOpen(false);
        setNotifOpen(false);
        setQuickOpen(false);
        setWsModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!searchOpen || !query.trim()) {
      setResults(null);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await apiFetch<SearchResults>(
          `/search?q=${encodeURIComponent(query.trim())}`,
        );
        setResults(res);
      } catch {
        setResults(null);
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [query, searchOpen]);

  const createWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWsName.trim()) return;
    const ws = await apiFetch<{ id: string }>('/workspaces', {
      method: 'POST',
      body: JSON.stringify({ name: newWsName.trim() }),
    });
    setNewWsName('');
    setWsModalOpen(false);
    localStorage.setItem('kairoos_workspace_id', ws.id);
    await refreshProfile();
  };

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  return (
    <div className="app-shell">
      <aside className={`app-sidebar ${mobileOpen ? 'open-mobile' : ''}`} aria-label="Workspace">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 6px' }}>
          <Link to="/" className="brand-mark">
            <img src={logoSrc} alt="KairoOS" />
            <span>KairoOS</span>
          </Link>
          <button
            type="button"
            className="btn btn-ghost btn-sm mobile-only"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation"
          >
            <X size={16} />
          </button>
        </div>

        <div style={{ display: 'flex', gap: 6 }}>
          <select
            className="select"
            aria-label="Active workspace"
            value={activeWorkspace?.id || ''}
            onChange={(e) => switchWorkspace(e.target.value)}
            style={{ fontSize: '0.84rem', padding: '7px 10px' }}
          >
            {workspaces.map((ws) => (
              <option key={ws.id} value={ws.id}>
                {ws.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="btn btn-sm"
            title="Create Workspace"
            aria-label="Create Workspace"
            onClick={() => setWsModalOpen(true)}
          >
            <Plus size={14} />
          </button>
        </div>

        <nav style={{ display: 'grid', gap: 3 }}>
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
              onClick={() => setMobileOpen(false)}
            >
              {item.icon}
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div style={{ marginTop: 'auto', borderTop: '1px solid var(--border)', paddingTop: 12 }}>
          <div style={{ fontSize: '0.84rem', fontWeight: 600 }}>{user?.full_name}</div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: 10 }}>
            {user?.email}
          </div>
          <button
            type="button"
            className="btn btn-sm"
            style={{ width: '100%' }}
            onClick={async () => {
              await logout();
              navigate('/login');
            }}
          >
            <LogOut size={14} /> Log out
          </button>
        </div>
      </aside>

      <div className="app-main">
        <header className="app-topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button
              type="button"
              className="btn btn-ghost btn-sm mobile-only"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
            >
              <Menu size={18} />
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setSearchOpen(true)}
              style={{ color: 'var(--text-muted)', minWidth: 200, justifyContent: 'space-between' }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <Search size={14} /> Search...
              </span>
              <span className="mono" style={{ fontSize: '0.74rem' }}>
                Ctrl+K
              </span>
            </button>

            <div style={{ position: 'relative' }}>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setQuickOpen((o) => !o)}
              >
                <Plus size={14} /> Quick Create
              </button>
              {quickOpen && (
                <div
                  className="card"
                  style={{
                    position: 'absolute',
                    top: '110%',
                    left: 0,
                    width: 200,
                    padding: 8,
                    zIndex: 50,
                    display: 'grid',
                    gap: 4,
                  }}
                >
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ justifyContent: 'flex-start' }}
                    onClick={() => {
                      setQuickOpen(false);
                      navigate('/app/notes');
                    }}
                  >
                    New Note
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ justifyContent: 'flex-start' }}
                    onClick={() => {
                      setQuickOpen(false);
                      navigate('/app/projects');
                    }}
                  >
                    New Task / Project
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ justifyContent: 'flex-start' }}
                    onClick={() => {
                      setQuickOpen(false);
                      navigate('/app/ai');
                    }}
                  >
                    New AI Chat
                  </button>
                </div>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className={`badge ${online ? 'badge-ok' : 'badge-warn'}`}>
              {online ? <Wifi size={12} /> : <WifiOff size={12} />}
              {online
                ? queuedCount > 0
                  ? `Syncing (${queuedCount})`
                  : 'Synced'
                : `Offline (${queuedCount})`}
            </span>

            <div style={{ position: 'relative' }}>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                aria-label="Notifications"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  loadNotifications();
                }}
              >
                <Bell size={16} />
                {unreadCount > 0 && (
                  <span className="badge badge-accent" style={{ padding: '1px 6px' }}>
                    {unreadCount}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div
                  className="card"
                  style={{
                    position: 'absolute',
                    right: 0,
                    top: '110%',
                    width: 320,
                    maxHeight: 360,
                    overflowY: 'auto',
                    padding: 12,
                    zIndex: 50,
                    display: 'grid',
                    gap: 8,
                  }}
                >
                  <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>Notifications</div>
                  {notifications.length === 0 ? (
                    <div style={{ color: 'var(--text-muted)', fontSize: '0.84rem' }}>
                      No notifications yet.
                    </div>
                  ) : (
                    notifications.map((n) => (
                      <div
                        key={n.id}
                        style={{
                          padding: 8,
                          borderRadius: 6,
                          background: n.is_read ? 'transparent' : 'var(--elevated)',
                          border: '1px solid var(--border)',
                          fontSize: '0.84rem',
                        }}
                      >
                        <div style={{ fontWeight: 600 }}>{n.title}</div>
                        <div style={{ color: 'var(--text-muted)' }}>{n.body}</div>
                        {!n.is_read && (
                          <button
                            type="button"
                            className="btn btn-sm"
                            style={{ marginTop: 6 }}
                            onClick={async () => {
                              await apiFetch(`/notifications/${n.id}/read`, { method: 'POST' });
                              loadNotifications();
                            }}
                          >
                            Mark read
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>

            <span className="badge">{user?.focus_profile || 'Personal'}</span>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={toggleTheme}
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>
          </div>
        </header>

        <main className="app-content">
          <Outlet />
        </main>
      </div>

      {wsModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setWsModalOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.65)',
            zIndex: 80,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <form
            className="card"
            onClick={(e) => e.stopPropagation()}
            onSubmit={createWorkspace}
            style={{ width: '90%', maxWidth: 400, display: 'grid', gap: 12 }}
          >
            <h2 style={{ margin: 0, fontSize: '1.2rem' }}>Create Workspace</h2>
            <input
              className="input"
              autoFocus
              required
              minLength={2}
              placeholder="e.g. Engineering or Thesis"
              value={newWsName}
              onChange={(e) => setNewWsName(e.target.value)}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn btn-sm" onClick={() => setWsModalOpen(false)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary btn-sm">
                Create
              </button>
            </div>
          </form>
        </div>
      )}

      {searchOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Global workspace search"
          onClick={() => setSearchOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.65)',
            zIndex: 80,
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'center',
            paddingTop: '10vh',
          }}
        >
          <div
            className="card"
            onClick={(e) => e.stopPropagation()}
            style={{ width: '92%', maxWidth: 620, padding: 18 }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
              <Search size={16} />
              <input
                className="input"
                autoFocus
                placeholder="Search notes, tasks, documents, research, knowledge..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            {results && (
              <div style={{ display: 'grid', gap: 8, maxHeight: 360, overflowY: 'auto' }}>
                {results.notes.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    className="btn btn-ghost"
                    style={{ justifyContent: 'space-between' }}
                    onClick={() => {
                      setSearchOpen(false);
                      navigate('/app/notes');
                    }}
                  >
                    <span>{n.title}</span>
                    <span className="badge">Note</span>
                  </button>
                ))}
                {results.tasks.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className="btn btn-ghost"
                    style={{ justifyContent: 'space-between' }}
                    onClick={() => {
                      setSearchOpen(false);
                      navigate('/app/projects');
                    }}
                  >
                    <span>{t.title}</span>
                    <span className="badge">{t.status}</span>
                  </button>
                ))}
                {results.documents.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    className="btn btn-ghost"
                    style={{ justifyContent: 'space-between' }}
                    onClick={() => {
                      setSearchOpen(false);
                      navigate('/app/documents');
                    }}
                  >
                    <span>{d.title}</span>
                    <span className="badge">Document</span>
                  </button>
                ))}
                {results.research.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    className="btn btn-ghost"
                    style={{ justifyContent: 'space-between' }}
                    onClick={() => {
                      setSearchOpen(false);
                      navigate('/app/research');
                    }}
                  >
                    <span>{r.title}</span>
                    <span className="badge">Research</span>
                  </button>
                ))}
                {results.knowledge.map((k) => (
                  <button
                    key={k.id}
                    type="button"
                    className="btn btn-ghost"
                    style={{ justifyContent: 'space-between' }}
                    onClick={() => {
                      setSearchOpen(false);
                      navigate('/app/knowledge');
                    }}
                  >
                    <span>{k.title}</span>
                    <span className="badge">Knowledge</span>
                  </button>
                ))}
                {results.notes.length +
                  results.tasks.length +
                  results.documents.length +
                  results.research.length +
                  results.knowledge.length ===
                  0 && (
                  <div style={{ color: 'var(--text-muted)', padding: 12, textAlign: 'center' }}>
                    No workspace records match "{query}".
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
