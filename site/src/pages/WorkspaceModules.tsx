import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Archive,
  BookmarkPlus,
  CheckCircle2,
  Copy,
  Download,
  History,
  Paperclip,
  Pencil,
  Pin,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import { MarkdownMessage } from '../components/MarkdownMessage';
import { useAuth } from '../context/AuthContext';
import { apiFetch, ApiError, getStoredTokens } from '../lib/api';
import {
  cacheNotesLocally,
  enqueueNoteMutation,
  flushQueuedNotes,
  getCachedNotes,
  getQueuedNotes,
  SyncConflictItem,
} from '../lib/offlineSync';

/* ---------- 1. Workspace Home ---------- */

export const WorkspaceHomePage: React.FC = () => {
  const { user, activeWorkspace } = useAuth();
  const [summary, setSummary] = useState<Record<string, number> | null>(null);
  const [notes, setNotes] = useState<{ id: string; title: string; updated_at: string }[]>([]);
  const [tasks, setTasks] = useState<{ id: string; title: string; status: string }[]>([]);
  const [activity, setActivity] = useState<
    { id: string; kind: string; action: string; target_type: string; created_at: string }[]
  >([]);

  useEffect(() => {
    Promise.all([
      apiFetch<{ measured: Record<string, number> }>('/analytics/summary'),
      apiFetch<{ id: string; title: string; updated_at: string }[]>('/notes'),
      apiFetch<{ id: string; title: string; status: string }[]>('/tasks'),
      apiFetch<
        { id: string; kind: string; action: string; target_type: string; created_at: string }[]
      >('/activity/recent'),
    ])
      .then(([an, n, t, act]) => {
        setSummary(an.measured);
        setNotes(n.slice(0, 4));
        setTasks(t.slice(0, 5));
        setActivity(act.slice(0, 6));
      })
      .catch(() => {});
  }, [activeWorkspace?.id]);

  return (
    <div style={{ display: 'grid', gap: 20 }}>
      <div>
        <h1 style={{ margin: '0 0 6px', fontSize: '1.8rem' }}>
          Welcome back, {user?.full_name.split(' ')[0]}
        </h1>
        <div style={{ color: 'var(--text-muted)' }}>
          Workspace: <strong>{activeWorkspace?.name}</strong> — measured workspace overview
        </div>
      </div>

      <div className="grid-3">
        <div className="card">
          <div style={{ color: 'var(--text-muted)', fontSize: '0.84rem' }}>Notes</div>
          <div style={{ fontSize: '2rem', fontWeight: 700 }}>{summary?.notes_count ?? 0}</div>
        </div>
        <div className="card">
          <div style={{ color: 'var(--text-muted)', fontSize: '0.84rem' }}>Completed Tasks</div>
          <div style={{ fontSize: '2rem', fontWeight: 700 }}>
            {summary?.tasks_completed ?? 0} / {summary?.tasks_total ?? 0}
          </div>
        </div>
        <div className="card">
          <div style={{ color: 'var(--text-muted)', fontSize: '0.84rem' }}>Documents & Agents</div>
          <div style={{ fontSize: '2rem', fontWeight: 700 }}>
            {summary?.documents_count ?? 0} docs · {summary?.agent_executions ?? 0} runs
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
        <Link to="/app/ai" className="btn btn-primary btn-sm">
          Open AI Command Center
        </Link>
        <Link to="/app/notes" className="btn btn-sm">
          Notes Studio
        </Link>
        <Link to="/app/projects" className="btn btn-sm">
          Projects & Tasks
        </Link>
        <Link to="/app/providers" className="btn btn-sm">
          Configure AI Provider
        </Link>
      </div>

      <div className="grid-3">
        <div className="card">
          <h2 style={{ margin: '0 0 12px', fontSize: '1.08rem' }}>Recent Notes</h2>
          {notes.length === 0 ? (
            <div style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>No notes yet.</div>
          ) : (
            <div style={{ display: 'grid', gap: 8 }}>
              {notes.map((n) => (
                <Link
                  key={n.id}
                  to="/app/notes"
                  style={{
                    padding: '8px 10px',
                    borderRadius: 6,
                    background: 'var(--elevated)',
                    display: 'flex',
                    justifyContent: 'space-between',
                  }}
                >
                  <span>{n.title}</span>
                  <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                    {new Date(n.updated_at).toLocaleDateString()}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <h2 style={{ margin: '0 0 12px', fontSize: '1.08rem' }}>Active Tasks</h2>
          {tasks.length === 0 ? (
            <div style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>No tasks yet.</div>
          ) : (
            <div style={{ display: 'grid', gap: 8 }}>
              {tasks.map((t) => (
                <Link
                  key={t.id}
                  to="/app/projects"
                  style={{
                    padding: '8px 10px',
                    borderRadius: 6,
                    background: 'var(--elevated)',
                    display: 'flex',
                    justifyContent: 'space-between',
                  }}
                >
                  <span>{t.title}</span>
                  <span className="badge">{t.status}</span>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <h2 style={{ margin: '0 0 12px', fontSize: '1.08rem' }}>Recent Activity</h2>
          {activity.length === 0 ? (
            <div style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>No activity yet.</div>
          ) : (
            <div style={{ display: 'grid', gap: 8 }}>
              {activity.map((a) => (
                <div
                  key={a.id}
                  style={{
                    padding: '8px 10px',
                    borderRadius: 6,
                    background: 'var(--elevated)',
                    fontSize: '0.84rem',
                  }}
                >
                  <div style={{ fontWeight: 500 }}>{a.action}</div>
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.76rem' }}>
                    {a.target_type} · {new Date(a.created_at).toLocaleTimeString()}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

/* ---------- 2. AI Command Center ---------- */

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api/v1';

interface ProviderItem {
  id: string;
  display_name: string;
  default_model_id: string;
  is_enabled: boolean;
  is_default: boolean;
  connection_status: string;
}

interface ConversationItem {
  id: string;
  title: string;
  provider_id?: string | null;
  model_id?: string | null;
  is_temporary?: boolean;
  is_archived?: boolean;
}

interface ChatMessageItem {
  id: string;
  role: string;
  content: string;
  model_id?: string;
  latency_ms?: number | null;
  attachments?: { name: string; mime_type: string }[];
}

interface SavedPromptItem {
  id: string;
  title: string;
  category: string;
  prompt_text: string;
}

interface LocalAttachment {
  name: string;
  mime_type: string;
  text_content?: string;
  image_data_url?: string;
}

export const AICommandCenterPage: React.FC = () => {
  const [providers, setProviders] = useState<ProviderItem[]>([]);
  const [selectedProvider, setSelectedProvider] = useState('');
  const [taskType, setTaskType] = useState('chat');
  const [routerHint, setRouterHint] = useState<string | null>(null);
  const [useStreaming, setUseStreaming] = useState(true);
  const [isTemporary, setIsTemporary] = useState(false);

  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [convSearch, setConvSearch] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [renameMode, setRenameMode] = useState(false);
  const [renameValue, setRenameValue] = useState('');

  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [notes, setNotes] = useState<{ id: string; title: string }[]>([]);
  const [docs, setDocs] = useState<{ id: string; title: string }[]>([]);
  const [knowledge, setKnowledge] = useState<{ id: string; title: string }[]>([]);
  const [attachedRefs, setAttachedRefs] = useState<{ kind: 'note' | 'document' | 'knowledge'; id: string; label: string }[]>([]);
  const [fileAttachments, setFileAttachments] = useState<LocalAttachment[]>([]);

  const [savedPrompts, setSavedPrompts] = useState<SavedPromptItem[]>([]);
  const [promptTitle, setPromptTitle] = useState('');
  const [showPromptSaver, setShowPromptSaver] = useState(false);

  const [prompt, setPrompt] = useState('');
  const [disclosure, setDisclosure] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const loadConversations = useCallback(async () => {
    const params = new URLSearchParams();
    if (convSearch.trim()) params.set('q', convSearch.trim());
    params.set('archived', showArchived ? 'true' : 'false');
    const convs = await apiFetch<ConversationItem[]>(`/ai/conversations?${params.toString()}`);
    setConversations(convs);
    if (convs.length > 0 && !activeConvId && !showArchived) {
      setActiveConvId(convs[0].id);
    }
  }, [convSearch, showArchived, activeConvId]);

  const loadAll = useCallback(async () => {
    const [prov, noteList, docList, knowList, promptList] = await Promise.all([
      apiFetch<ProviderItem[]>('/ai/providers'),
      apiFetch<{ id: string; title: string }[]>('/notes'),
      apiFetch<{ id: string; title: string }[]>('/documents'),
      apiFetch<{ id: string; title: string }[]>('/knowledge'),
      apiFetch<SavedPromptItem[]>('/ai/prompts'),
    ]);
    setProviders(prov);
    const def = prov.find((p) => p.is_default && p.is_enabled) || prov.find((p) => p.is_enabled);
    if (def && !selectedProvider) setSelectedProvider(def.id);
    setNotes(noteList);
    setDocs(docList);
    setKnowledge(knowList);
    setSavedPrompts(promptList);
  }, [selectedProvider]);

  useEffect(() => {
    loadAll().catch(() => {});
  }, [loadAll]);

  useEffect(() => {
    loadConversations().catch(() => {});
  }, [loadConversations]);

  useEffect(() => {
    if (!activeConvId) {
      setMessages([]);
      return;
    }
    apiFetch<ChatMessageItem[]>(`/ai/conversations/${activeConvId}/messages`)
      .then(setMessages)
      .catch(() => {});
  }, [activeConvId]);

  useEffect(() => {
    if (providers.length === 0) {
      setRouterHint(null);
      return;
    }
    apiFetch<{ provider_name: string; model_id: string; reason: string }>('/ai/router/preview', {
      method: 'POST',
      body: JSON.stringify({
        provider_id: selectedProvider || null,
        task_type: taskType,
        requires_vision: fileAttachments.some((f) => Boolean(f.image_data_url)),
        requires_streaming: useStreaming,
      }),
    })
      .then((res) => setRouterHint(`${res.provider_name} · ${res.model_id} (${res.reason})`))
      .catch((err) => setRouterHint(err instanceof ApiError ? `Route error: ${err.message}` : null));
  }, [providers.length, selectedProvider, taskType, useStreaming, fileAttachments]);

  const activeConv = conversations.find((c) => c.id === activeConvId) || null;

  const createConversation = async () => {
    const c = await apiFetch<ConversationItem>('/ai/conversations', {
      method: 'POST',
      body: JSON.stringify({
        title: 'New Conversation',
        provider_id: selectedProvider || null,
        is_temporary: isTemporary,
      }),
    });
    setShowArchived(false);
    setConversations((prev) => [c, ...prev]);
    setActiveConvId(c.id);
    setMessages([]);
  };

  const handleRename = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConvId || !renameValue.trim()) return;
    await apiFetch(`/ai/conversations/${activeConvId}`, {
      method: 'PATCH',
      body: JSON.stringify({ title: renameValue.trim() }),
    });
    setRenameMode(false);
    await loadConversations();
  };

  const handleArchiveToggle = async () => {
    if (!activeConv) return;
    await apiFetch(`/ai/conversations/${activeConv.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ is_archived: !activeConv.is_archived }),
    });
    setActiveConvId(null);
    await loadConversations();
  };

  const handleDeleteConv = async () => {
    if (!activeConvId) return;
    await apiFetch(`/ai/conversations/${activeConvId}`, { method: 'DELETE' });
    setActiveConvId(null);
    setMessages([]);
    await loadConversations();
  };

  const handleExport = async () => {
    if (!activeConvId) return;
    const res = await apiFetch<{ filename: string; markdown: string }>(
      `/ai/conversations/${activeConvId}/export?format=markdown`,
    );
    const blob = new Blob([res.markdown], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = res.filename || 'conversation.md';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileAttach = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = () => {
        setFileAttachments((prev) => [
          ...prev,
          { name: file.name, mime_type: file.type, image_data_url: String(reader.result) },
        ]);
      };
      reader.readAsDataURL(file);
    } else {
      const text = await file.text();
      setFileAttachments((prev) => [
        ...prev,
        { name: file.name, mime_type: file.type || 'text/plain', text_content: text.slice(0, 6000) },
      ]);
    }
    e.target.value = '';
  };

  const stopGeneration = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setSending(false);
  };

  const sendStream = async (convId: string, contentText: string) => {
    const { accessToken, workspaceId } = getStoredTokens();
    const controller = new AbortController();
    abortRef.current = controller;

    const tempUserId = `u_${Date.now()}`;
    const tempAssistantId = `a_${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      {
        id: tempUserId,
        role: 'user',
        content: contentText,
        attachments: fileAttachments.map((f) => ({ name: f.name, mime_type: f.mime_type })),
      },
      { id: tempAssistantId, role: 'assistant', content: '' },
    ]);

    const resp = await fetch(`${API_BASE}/ai/conversations/${convId}/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        ...(workspaceId ? { 'X-Workspace-Id': workspaceId } : {}),
      },
      body: JSON.stringify({
        content: contentText,
        provider_id: selectedProvider || null,
        task_type: taskType,
        context_refs: attachedRefs.map((r) => ({ kind: r.kind, id: r.id })),
        attachments: fileAttachments,
      }),
      signal: controller.signal,
    });

    if (!resp.ok || !resp.body) {
      const txt = await resp.text();
      throw new Error(txt || `Stream failed (HTTP ${resp.status})`);
    }

    const reader = resp.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let streamed = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';
      for (const line of lines) {
        if (!line.startsWith('data:')) continue;
        const raw = line.slice(5).trim();
        if (!raw) continue;
        try {
          const ev = JSON.parse(raw) as {
            delta?: string;
            error?: string;
            done?: boolean;
            message_id?: string;
            latency_ms?: number;
            disclosure?: { provider_name: string; model_id: string; routing_reason: string };
          };
          if (ev.disclosure) {
            setDisclosure(
              `Streaming via ${ev.disclosure.provider_name} (${ev.disclosure.model_id}) · ${ev.disclosure.routing_reason}`,
            );
          }
          if (ev.error) {
            setError(ev.error);
          }
          if (ev.delta) {
            streamed += ev.delta;
            setMessages((prev) =>
              prev.map((m) => (m.id === tempAssistantId ? { ...m, content: streamed } : m)),
            );
          }
          if (ev.done && ev.message_id) {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === tempAssistantId
                  ? { ...m, id: ev.message_id!, latency_ms: ev.latency_ms }
                  : m,
              ),
            );
          }
        } catch {
          // ignore malformed SSE chunk
        }
      }
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) return;
    setError(null);
    setSending(true);
    try {
      let convId = activeConvId;
      if (!convId) {
        const c = await apiFetch<ConversationItem>('/ai/conversations', {
          method: 'POST',
          body: JSON.stringify({
            title: 'New Conversation',
            provider_id: selectedProvider || null,
            is_temporary: isTemporary,
          }),
        });
        setConversations((prev) => [c, ...prev]);
        convId = c.id;
        setActiveConvId(c.id);
      }

      if (useStreaming) {
        await sendStream(convId, prompt);
        setPrompt('');
        setFileAttachments([]);
        await loadConversations();
      } else {
        const res = await apiFetch<{
          user_message: ChatMessageItem;
          assistant_message: ChatMessageItem;
          privacy_disclosure: {
            provider_name: string;
            model_id: string;
            routing_reason: string;
            attached_sources: { title: string }[];
          };
        }>(`/ai/conversations/${convId}/messages`, {
          method: 'POST',
          body: JSON.stringify({
            content: prompt,
            provider_id: selectedProvider || null,
            task_type: taskType,
            context_refs: attachedRefs.map((r) => ({ kind: r.kind, id: r.id })),
            attachments: fileAttachments,
          }),
        });
        setMessages((prev) => [...prev, res.user_message, res.assistant_message]);
        setDisclosure(
          `Sent to ${res.privacy_disclosure.provider_name} (${res.privacy_disclosure.model_id}) · ${res.privacy_disclosure.routing_reason}` +
            (res.privacy_disclosure.attached_sources.length
              ? ` · Attached: ${res.privacy_disclosure.attached_sources.map((s) => s.title).join(', ')}`
              : ''),
        );
        setPrompt('');
        setFileAttachments([]);
        await loadConversations();
      }
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        setError(err instanceof Error ? err.message : 'Failed to generate AI response');
      }
    } finally {
      abortRef.current = null;
      setSending(false);
    }
  };

  const handleRegenerate = async () => {
    if (!activeConvId) return;
    setError(null);
    setSending(true);
    try {
      const res = await apiFetch<{ assistant_message: ChatMessageItem }>(
        `/ai/conversations/${activeConvId}/regenerate`,
        { method: 'POST' },
      );
      setMessages((prev) => {
        const next = prev.length > 0 && prev[prev.length - 1].role === 'assistant' ? prev.slice(0, -1) : prev;
        return [...next, res.assistant_message];
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Regenerate failed');
    } finally {
      setSending(false);
    }
  };

  const handleContinue = async () => {
    if (!activeConvId) return;
    setError(null);
    setSending(true);
    try {
      const res = await apiFetch<{ assistant_message: ChatMessageItem }>(
        `/ai/conversations/${activeConvId}/continue`,
        { method: 'POST' },
      );
      setMessages((prev) => [...prev, res.assistant_message]);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Continue failed');
    } finally {
      setSending(false);
    }
  };

  const saveCurrentPrompt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!promptTitle.trim() || !prompt.trim()) return;
    const saved = await apiFetch<SavedPromptItem>('/ai/prompts', {
      method: 'POST',
      body: JSON.stringify({ title: promptTitle.trim(), category: taskType, prompt_text: prompt }),
    });
    setSavedPrompts((prev) => [saved, ...prev]);
    setPromptTitle('');
    setShowPromptSaver(false);
  };

  const deleteSavedPrompt = async (id: string) => {
    await apiFetch(`/ai/prompts/${id}`, { method: 'DELETE' });
    setSavedPrompts((prev) => prev.filter((p) => p.id !== id));
  };

  const toggleRef = (kind: 'note' | 'document' | 'knowledge', id: string, label: string) => {
    setAttachedRefs((prev) => {
      const exists = prev.some((r) => r.kind === kind && r.id === id);
      return exists ? prev.filter((r) => !(r.kind === kind && r.id === id)) : [...prev, { kind, id, label }];
    });
  };

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 12 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.6rem' }}>AI Command Center</h1>
          <div style={{ color: 'var(--text-muted)', fontSize: '0.86rem' }}>
            {routerHint || 'Explicit provider routing and context control'}
          </div>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <select
            className="select"
            aria-label="Task Type"
            value={taskType}
            onChange={(e) => setTaskType(e.target.value)}
            style={{ width: 135, padding: '6px 10px', fontSize: '0.84rem' }}
          >
            <option value="chat">chat</option>
            <option value="coding">coding</option>
            <option value="research">research</option>
            <option value="summarization">summarization</option>
          </select>
          <select
            className="select"
            aria-label="Select AI Provider"
            value={selectedProvider}
            onChange={(e) => setSelectedProvider(e.target.value)}
            style={{ width: 225, padding: '6px 10px', fontSize: '0.84rem' }}
          >
            <option value="">Auto (task/workspace default)</option>
            {providers.map((p) => (
              <option key={p.id} value={p.id}>
                {p.display_name} ({p.default_model_id}) [{p.connection_status}]
              </option>
            ))}
          </select>
          <label className="badge" style={{ cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={useStreaming}
              onChange={(e) => setUseStreaming(e.target.checked)}
            />
            Stream
          </label>
          <label className="badge" style={{ cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={isTemporary}
              onChange={(e) => setIsTemporary(e.target.checked)}
            />
            Temp
          </label>
          <button type="button" className="btn btn-primary btn-sm" onClick={createConversation}>
            <Plus size={14} /> New Chat
          </button>
        </div>
      </div>

      {providers.length === 0 && (
        <div className="card" style={{ borderColor: 'rgba(245, 158, 11, 0.4)' }}>
          No AI provider configured yet. Go to{' '}
          <Link to="/app/providers" style={{ color: 'var(--accent)', fontWeight: 600 }}>
            AI Providers
          </Link>{' '}
          to add an OpenAI-compatible, Anthropic-compatible, or custom endpoint.
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: '240px 1fr', gap: 16 }}>
        <div style={{ display: 'grid', gap: 10, alignContent: 'start' }}>
          <div className="card" style={{ padding: 12, display: 'grid', gap: 8 }}>
            <input
              className="input"
              style={{ padding: '6px 8px', fontSize: '0.82rem' }}
              placeholder="Search chats..."
              value={convSearch}
              onChange={(e) => setConvSearch(e.target.value)}
            />
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className={`btn btn-sm ${!showArchived ? 'btn-primary' : ''}`}
                style={{ flex: 1 }}
                onClick={() => setShowArchived(false)}
              >
                Active
              </button>
              <button
                type="button"
                className={`btn btn-sm ${showArchived ? 'btn-primary' : ''}`}
                style={{ flex: 1 }}
                onClick={() => setShowArchived(true)}
              >
                Archived
              </button>
            </div>
            {conversations.map((c) => (
              <button
                key={c.id}
                type="button"
                className={`nav-item ${activeConvId === c.id ? 'active' : ''}`}
                style={{
                  textAlign: 'left',
                  width: '100%',
                  background: activeConvId === c.id ? undefined : 'transparent',
                }}
                onClick={() => {
                  setActiveConvId(c.id);
                  setRenameMode(false);
                }}
              >
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {c.is_temporary ? '[Temp] ' : ''}
                  {c.title}
                </span>
              </button>
            ))}
          </div>

          {savedPrompts.length > 0 && (
            <div className="card" style={{ padding: 12, display: 'grid', gap: 6 }}>
              <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                Saved Prompts
              </div>
              {savedPrompts.map((sp) => (
                <div key={sp.id} style={{ display: 'flex', gap: 4 }}>
                  <button
                    type="button"
                    className="btn btn-sm"
                    style={{ flex: 1, justifyContent: 'flex-start', overflow: 'hidden' }}
                    onClick={() => setPrompt(sp.prompt_text)}
                  >
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {sp.title}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    aria-label="Delete prompt"
                    onClick={() => deleteSavedPrompt(sp.id)}
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card" style={{ display: 'flex', flexDirection: 'column', minHeight: 460 }}>
          {activeConv && (
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 8,
                paddingBottom: 10,
                marginBottom: 12,
                borderBottom: '1px solid var(--border)',
              }}
            >
              {renameMode ? (
                <form onSubmit={handleRename} style={{ display: 'flex', gap: 6, flex: 1 }}>
                  <input
                    className="input"
                    style={{ padding: '5px 8px', fontSize: '0.86rem' }}
                    value={renameValue}
                    onChange={(e) => setRenameValue(e.target.value)}
                    autoFocus
                  />
                  <button type="submit" className="btn btn-primary btn-sm">Save</button>
                  <button type="button" className="btn btn-sm" onClick={() => setRenameMode(false)}>Cancel</button>
                </form>
              ) : (
                <strong style={{ fontSize: '0.96rem' }}>{activeConv.title}</strong>
              )}
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  title="Rename"
                  onClick={() => {
                    setRenameValue(activeConv.title);
                    setRenameMode(true);
                  }}
                >
                  <Pencil size={13} />
                </button>
                <button type="button" className="btn btn-sm" title="Export Markdown" onClick={handleExport}>
                  <Download size={13} />
                </button>
                <button type="button" className="btn btn-sm" title="Archive" onClick={handleArchiveToggle}>
                  <Archive size={13} />
                </button>
                <button type="button" className="btn btn-sm" title="Delete" onClick={handleDeleteConv}>
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
          )}

          <div style={{ flex: 1, display: 'grid', gap: 12, alignContent: 'start', marginBottom: 14 }}>
            {messages.length === 0 && (
              <div style={{ color: 'var(--text-muted)', fontSize: '0.92rem' }}>
                Start a conversation. Workspace context is only sent when explicitly attached below.
              </div>
            )}
            {messages.map((m) => (
              <div
                key={m.id}
                style={{
                  padding: '12px 14px',
                  borderRadius: 8,
                  background: m.role === 'user' ? 'var(--elevated)' : 'var(--bg)',
                  border: '1px solid var(--border)',
                }}
              >
                <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginBottom: 6 }}>
                  {m.role === 'user'
                    ? 'You'
                    : `KairoOS AI · ${m.model_id || 'model'}${m.latency_ms ? ` · ${m.latency_ms}ms` : ''}`}
                </div>
                <MarkdownMessage content={m.content || (sending ? '...' : '')} />
                {m.attachments && m.attachments.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                    {m.attachments.map((a, i) => (
                      <span key={i} className="badge">{a.name}</span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>

          {messages.length > 0 && !sending && (
            <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
              <button type="button" className="btn btn-sm" onClick={handleRegenerate}>
                <RefreshCw size={13} /> Regenerate
              </button>
              <button type="button" className="btn btn-sm" onClick={handleContinue}>
                <Sparkles size={13} /> Continue
              </button>
            </div>
          )}

          {disclosure && (
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: 8 }}>
              {disclosure}
            </div>
          )}
          {error && (
            <div style={{ color: 'var(--danger)', fontSize: '0.88rem', marginBottom: 8 }}>
              {error}
            </div>
          )}

          {(notes.length > 0 || docs.length > 0 || knowledge.length > 0) && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10, alignItems: 'center' }}>
              <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Attach context:</span>
              {notes.slice(0, 3).map((n) => (
                <button
                  key={`n_${n.id}`}
                  type="button"
                  className={`badge ${attachedRefs.some((r) => r.kind === 'note' && r.id === n.id) ? 'badge-accent' : ''}`}
                  style={{ cursor: 'pointer' }}
                  onClick={() => toggleRef('note', n.id, n.title)}
                >
                  Note: {n.title}
                </button>
              ))}
              {docs.slice(0, 2).map((d) => (
                <button
                  key={`d_${d.id}`}
                  type="button"
                  className={`badge ${attachedRefs.some((r) => r.kind === 'document' && r.id === d.id) ? 'badge-accent' : ''}`}
                  style={{ cursor: 'pointer' }}
                  onClick={() => toggleRef('document', d.id, d.title)}
                >
                  Doc: {d.title}
                </button>
              ))}
              {knowledge.slice(0, 2).map((k) => (
                <button
                  key={`k_${k.id}`}
                  type="button"
                  className={`badge ${attachedRefs.some((r) => r.kind === 'knowledge' && r.id === k.id) ? 'badge-accent' : ''}`}
                  style={{ cursor: 'pointer' }}
                  onClick={() => toggleRef('knowledge', k.id, k.title)}
                >
                  KB: {k.title}
                </button>
              ))}
            </div>
          )}

          {fileAttachments.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
              {fileAttachments.map((f, idx) => (
                <span key={idx} className="badge badge-accent">
                  {f.name}
                </span>
              ))}
            </div>
          )}

          {showPromptSaver && (
            <form onSubmit={saveCurrentPrompt} style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
              <input
                className="input"
                placeholder="Saved prompt name..."
                value={promptTitle}
                onChange={(e) => setPromptTitle(e.target.value)}
              />
              <button type="submit" className="btn btn-primary btn-sm">Save</button>
            </form>
          )}

          <form onSubmit={handleSend} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <label className="btn btn-sm" title="Attach text file or image" style={{ cursor: 'pointer' }}>
              <Paperclip size={15} />
              <input type="file" accept=".txt,.md,.json,.csv,image/*" hidden onChange={handleFileAttach} />
            </label>
            <button
              type="button"
              className="btn btn-sm"
              title="Save current prompt"
              onClick={() => setShowPromptSaver((v) => !v)}
            >
              <BookmarkPlus size={15} />
            </button>
            <input
              className="input"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Ask KairoOS AI..."
            />
            {sending ? (
              <button type="button" className="btn btn-sm" onClick={stopGeneration}>
                <Square size={14} /> Stop
              </button>
            ) : (
              <button type="submit" className="btn btn-primary">
                <Send size={15} /> Send
              </button>
            )}
          </form>
        </div>
      </div>
    </div>
  );
};

/* ---------- 3. Notes Studio ---------- */

interface NoteItem {
  id: string;
  notebook_id?: string | null;
  title: string;
  content_markdown: string;
  tags: string[];
  version: number;
  sync_revision: number;
  is_pinned: boolean;
  is_favorite: boolean;
  is_archived: boolean;
  updated_at: string;
}

interface NoteVersionItem {
  version_number: number;
  title: string;
  content_markdown: string;
  created_at: string;
}

const NOTE_TEMPLATES: Record<string, { title: string; content: string }> = {
  meeting: {
    title: 'Meeting Notes',
    content: '# Meeting Notes\n\n## Attendees\n- \n\n## Key Decisions\n- \n\n## Action Items\n- [ ] Follow up with team\n',
  },
  research: {
    title: 'Research Brief',
    content: '# Research Brief\n\n## Core Question\n\n## Sourced Facts\n- \n\n## Open Questions\n- \n',
  },
  spec: {
    title: 'Project Specification',
    content: '# Project Spec\n\n## Goal\n\n## Requirements\n- \n\n## Milestones\n- [ ] Milestone 1\n',
  },
};

export const NotesStudioPage: React.FC = () => {
  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [notebooks, setNotebooks] = useState<{ id: string; name: string }[]>([]);
  const [selectedNotebook, setSelectedNotebook] = useState<string>('');
  const [viewFilter, setViewFilter] = useState<'all' | 'pinned' | 'favorites' | 'archived' | 'trash'>('all');
  const [searchQ, setSearchQ] = useState('');
  const [newNbName, setNewNbName] = useState('');

  const [selected, setSelected] = useState<NoteItem | null>(null);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [versions, setVersions] = useState<NoteVersionItem[]>([]);
  const [compareVer, setCompareVer] = useState<NoteVersionItem | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [aiResult, setAiResult] = useState<string | null>(null);
  const [conflict, setConflict] = useState<SyncConflictItem | null>(null);
  const [dirty, setDirty] = useState(false);

  const autosaveTimerRef = useRef<number | null>(null);

  const loadNotes = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (searchQ.trim()) params.set('q', searchQ.trim());
      if (selectedNotebook) params.set('notebook_id', selectedNotebook);
      if (viewFilter === 'archived') params.set('archived', 'true');
      if (viewFilter === 'trash') params.set('trash', 'true');
      if (viewFilter === 'pinned') params.set('pinned', 'true');
      if (viewFilter === 'favorites') params.set('favorite', 'true');

      const [list, nbs] = await Promise.all([
        apiFetch<NoteItem[]>(`/notes?${params.toString()}`),
        apiFetch<{ id: string; name: string }[]>('/notebooks'),
      ]);
      setNotes(list);
      setNotebooks(nbs);
      if (viewFilter === 'all' && !searchQ && !selectedNotebook) {
        cacheNotesLocally(list);
      }
    } catch {
      const cached = getCachedNotes<NoteItem>();
      if (cached.length > 0) setNotes(cached);
    }
  }, [searchQ, selectedNotebook, viewFilter]);

  useEffect(() => {
    loadNotes().catch(() => {});
  }, [loadNotes]);

  const selectNote = async (n: NoteItem) => {
    setSelected(n);
    setTitle(n.title);
    setContent(n.content_markdown);
    setDirty(false);
    setConflict(null);
    setCompareVer(null);
    setAiResult(null);
    setStatusMsg(`Loaded v${n.version} (rev ${n.sync_revision})`);
    if (viewFilter !== 'trash') {
      try {
        const v = await apiFetch<NoteVersionItem[]>(`/notes/${n.id}/versions`);
        setVersions(v);
      } catch {
        setVersions([]);
      }
    } else {
      setVersions([]);
    }
  };

  const createNote = async (templateKey?: string) => {
    const tpl = templateKey ? NOTE_TEMPLATES[templateKey] : null;
    const created = await apiFetch<NoteItem>('/notes', {
      method: 'POST',
      body: JSON.stringify({
        title: tpl?.title || 'Untitled Note',
        content_markdown: tpl?.content || '',
        notebook_id: selectedNotebook || null,
      }),
    });
    setViewFilter('all');
    await loadNotes();
    await selectNote(created);
  };

  const saveNote = useCallback(
    async (explicitTitle?: string, explicitContent?: string) => {
      if (!selected || viewFilter === 'trash') return;
      const nextTitle = (explicitTitle ?? title).trim() || 'Untitled Note';
      const nextContent = explicitContent ?? content;
      setStatusMsg('Saving...');
      try {
        const updated = await apiFetch<NoteItem>(`/notes/${selected.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            title: nextTitle,
            content_markdown: nextContent,
            expected_revision: selected.sync_revision,
          }),
        });
        setSelected(updated);
        setDirty(false);
        setConflict(null);
        setStatusMsg(`Saved v${updated.version} (rev ${updated.sync_revision})`);
        const v = await apiFetch<NoteVersionItem[]>(`/notes/${updated.id}/versions`);
        setVersions(v);
        await loadNotes();
      } catch (err) {
        if (err instanceof ApiError && err.status === 409) {
          const detail = err.detail as { server_revision: number; server_note: NoteItem };
          setConflict({
            note_id: selected.id,
            client_base_revision: selected.sync_revision,
            server_revision: detail.server_revision,
            server_note: detail.server_note,
          });
          setStatusMsg('Sync conflict detected — choose resolution below');
          return;
        }
        // Offline or network error -> enqueue locally
        enqueueNoteMutation({
          localKey: selected.id,
          id: selected.id,
          title: nextTitle,
          content_markdown: nextContent,
          tags: selected.tags || [],
          base_revision: selected.sync_revision,
          queued_at: new Date().toISOString(),
        });
        setDirty(false);
        setStatusMsg(`Queued offline (${getQueuedNotes().length} pending)`);
      }
    },
    [selected, viewFilter, title, content, loadNotes],
  );

  useEffect(() => {
    if (!dirty || !selected || viewFilter === 'trash') return;
    if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
    autosaveTimerRef.current = window.setTimeout(() => {
      saveNote();
    }, 1200);
    return () => {
      if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
    };
  }, [dirty, title, content, selected, viewFilter, saveNote]);

  const syncPendingNow = async () => {
    try {
      const res = await flushQueuedNotes();
      if (res.conflicts.length > 0) {
        setConflict(res.conflicts[0]);
        setStatusMsg(`${res.conflicts.length} sync conflict(s) detected`);
      } else {
        setStatusMsg(`Synced (${res.appliedCount} queued change(s) applied)`);
      }
      await loadNotes();
    } catch {
      setStatusMsg('Still offline — changes remain queued');
    }
  };

  const toggleFlag = async (field: 'is_pinned' | 'is_favorite' | 'is_archived') => {
    if (!selected) return;
    const updated = await apiFetch<NoteItem>(`/notes/${selected.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ [field]: !selected[field] }),
    });
    setSelected(updated);
    await loadNotes();
  };

  const duplicateSelected = async () => {
    if (!selected) return;
    const copy = await apiFetch<NoteItem>(`/notes/${selected.id}/duplicate`, { method: 'POST' });
    await loadNotes();
    await selectNote(copy);
  };

  const restoreVersion = async (ver: number) => {
    if (!selected) return;
    const restored = await apiFetch<NoteItem>(`/notes/${selected.id}/restore/${ver}`, {
      method: 'POST',
    });
    await loadNotes();
    await selectNote(restored);
    setStatusMsg(`Restored version ${ver}`);
  };

  const deleteOrRestoreNote = async (id: string) => {
    if (viewFilter === 'trash') {
      await apiFetch(`/notes/${id}/restore-trash`, { method: 'POST' });
      setStatusMsg('Restored from trash');
    } else {
      await apiFetch(`/notes/${id}`, { method: 'DELETE' });
      setStatusMsg('Moved to trash');
    }
    setSelected(null);
    setTitle('');
    setContent('');
    await loadNotes();
  };

  const exportMarkdown = () => {
    if (!selected) return;
    const blob = new Blob([`# ${title}\n\n${content}`], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'note'}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const importMarkdown = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const raw = await file.text();
    const created = await apiFetch<NoteItem>('/notes', {
      method: 'POST',
      body: JSON.stringify({
        title: file.name.replace(/\.(md|txt|markdown)$/i, ''),
        content_markdown: raw,
        notebook_id: selectedNotebook || null,
      }),
    });
    await loadNotes();
    await selectNote(created);
  };

  const runNoteAi = async (
    action: 'summarize' | 'extract_tasks' | 'generate_questions' | 'rewrite',
    createTasks = false,
  ) => {
    if (!selected) return;
    const res = await apiFetch<{
      mode: string;
      result_text: string;
      created_task_ids: string[];
    }>(`/notes/${selected.id}/ai-action`, {
      method: 'POST',
      body: JSON.stringify({ action, create_tasks: createTasks }),
    });
    setAiResult(
      `[${res.mode}]\n${res.result_text}` +
        (res.created_task_ids.length
          ? `\n\nCreated ${res.created_task_ids.length} workspace task(s).`
          : ''),
    );
  };

  const createNotebook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNbName.trim()) return;
    await apiFetch('/notebooks', {
      method: 'POST',
      body: JSON.stringify({ name: newNbName.trim() }),
    });
    setNewNbName('');
    await loadNotes();
  };

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
        <h1 style={{ margin: 0, fontSize: '1.6rem' }}>Notes Studio</h1>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <button type="button" className="btn btn-sm" onClick={syncPendingNow}>
            <RefreshCw size={14} /> Sync ({getQueuedNotes().length})
          </button>
          <label className="btn btn-sm" style={{ cursor: 'pointer' }}>
            <Upload size={14} /> Import .md
            <input type="file" accept=".md,.txt,.markdown" hidden onChange={importMarkdown} />
          </label>
          <select
            className="select"
            style={{ width: 155, padding: '6px 10px', fontSize: '0.84rem' }}
            value=""
            onChange={(e) => {
              if (e.target.value) createNote(e.target.value);
            }}
          >
            <option value="">Templates...</option>
            <option value="meeting">Meeting Notes</option>
            <option value="research">Research Brief</option>
            <option value="spec">Project Spec</option>
          </select>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => createNote()}>
            <Plus size={14} /> New Note
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        {(['all', 'pinned', 'favorites', 'archived', 'trash'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            className={`btn btn-sm ${viewFilter === tab ? 'btn-primary' : ''}`}
            onClick={() => setViewFilter(tab)}
          >
            {tab[0].toUpperCase() + tab.slice(1)}
          </button>
        ))}
        <select
          className="select"
          style={{ width: 180, padding: '6px 10px', fontSize: '0.84rem' }}
          value={selectedNotebook}
          onChange={(e) => setSelectedNotebook(e.target.value)}
        >
          <option value="">All Notebooks</option>
          {notebooks.map((nb) => (
            <option key={nb.id} value={nb.id}>
              {nb.name}
            </option>
          ))}
        </select>
        <input
          className="input"
          style={{ width: 220, padding: '6px 10px', fontSize: '0.86rem' }}
          placeholder="Filter notes..."
          value={searchQ}
          onChange={(e) => setSearchQ(e.target.value)}
        />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '250px 1fr', gap: 16 }}>
        <div style={{ display: 'grid', gap: 10, alignContent: 'start' }}>
          <div className="card" style={{ padding: 12, display: 'grid', gap: 6 }}>
            {notes.length === 0 && (
              <div style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>No notes in this view.</div>
            )}
            {notes.map((n) => (
              <button
                key={n.id}
                type="button"
                className={`nav-item ${selected?.id === n.id ? 'active' : ''}`}
                style={{
                  width: '100%',
                  justifyContent: 'space-between',
                  background: selected?.id === n.id ? undefined : 'transparent',
                }}
                onClick={() => selectNote(n)}
              >
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {n.is_pinned ? '• ' : ''}
                  {n.title}
                </span>
                <span className="mono" style={{ fontSize: '0.72rem' }}>
                  v{n.version}
                </span>
              </button>
            ))}
          </div>

          <form onSubmit={createNotebook} className="card" style={{ padding: 12, display: 'flex', gap: 6 }}>
            <input
              className="input"
              style={{ padding: '6px 8px', fontSize: '0.84rem' }}
              placeholder="New notebook..."
              value={newNbName}
              onChange={(e) => setNewNbName(e.target.value)}
            />
            <button type="submit" className="btn btn-sm">
              Add
            </button>
          </form>
        </div>

        <div className="card" style={{ display: 'grid', gap: 12, alignContent: 'start' }}>
          {!selected ? (
            <div style={{ color: 'var(--text-muted)' }}>Select or create a note to edit.</div>
          ) : (
            <>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                <input
                  className="input"
                  style={{ flex: '1 1 220px' }}
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    setDirty(true);
                  }}
                  placeholder="Note title"
                />
                {viewFilter !== 'trash' && (
                  <>
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => saveNote()}>
                      Save
                    </button>
                    <button
                      type="button"
                      className={`btn btn-sm ${selected.is_pinned ? 'btn-primary' : ''}`}
                      onClick={() => toggleFlag('is_pinned')}
                      title="Pin note"
                    >
                      <Pin size={14} />
                    </button>
                    <button
                      type="button"
                      className={`btn btn-sm ${selected.is_favorite ? 'btn-primary' : ''}`}
                      onClick={() => toggleFlag('is_favorite')}
                      title="Favorite note"
                    >
                      <Star size={14} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => toggleFlag('is_archived')}
                      title="Archive / Unarchive"
                    >
                      <Archive size={14} />
                    </button>
                    <button type="button" className="btn btn-sm" onClick={duplicateSelected} title="Duplicate">
                      <Copy size={14} />
                    </button>
                    <button type="button" className="btn btn-sm" onClick={exportMarkdown} title="Export Markdown">
                      <Download size={14} />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => deleteOrRestoreNote(selected.id)}
                  title={viewFilter === 'trash' ? 'Restore from trash' : 'Move to trash'}
                >
                  {viewFilter === 'trash' ? <RotateCcw size={14} /> : <Trash2 size={14} />}
                </button>
              </div>

              {statusMsg && (
                <div style={{ fontSize: '0.82rem', color: dirty ? 'var(--warning)' : 'var(--success)' }}>
                  {dirty ? 'Unsaved changes · ' : ''}
                  {statusMsg}
                </div>
              )}

              {conflict && (
                <div
                  role="alert"
                  style={{
                    padding: 12,
                    borderRadius: 8,
                    border: '1px solid rgba(245, 158, 11, 0.45)',
                    background: 'rgba(245, 158, 11, 0.12)',
                    display: 'grid',
                    gap: 8,
                  }}
                >
                  <div style={{ fontWeight: 600 }}>
                    Conflict: Server is at rev {conflict.server_revision} while your draft based on rev{' '}
                    {conflict.client_base_revision}.
                  </div>
                  <div style={{ fontSize: '0.84rem', whiteSpace: 'pre-wrap' }}>
                    Server preview: {conflict.server_note.content_markdown.slice(0, 240)}
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={async () => {
                        await selectNote(conflict.server_note as NoteItem);
                        setConflict(null);
                      }}
                    >
                      Load Server Version
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={async () => {
                        const forced = await apiFetch<NoteItem>(`/notes/${selected.id}`, {
                          method: 'PATCH',
                          body: JSON.stringify({
                            title,
                            content_markdown: content,
                            expected_revision: conflict.server_revision,
                          }),
                        });
                        setConflict(null);
                        await selectNote(forced);
                        await loadNotes();
                      }}
                    >
                      Keep My Draft Over Server
                    </button>
                  </div>
                </div>
              )}

              <textarea
                className="textarea"
                rows={12}
                value={content}
                onChange={(e) => {
                  setContent(e.target.value);
                  setDirty(true);
                }}
                placeholder="Write Markdown notes..."
              />

              {viewFilter !== 'trash' && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                    <Sparkles size={14} /> Note Actions:
                  </span>
                  <button type="button" className="btn btn-sm" onClick={() => runNoteAi('summarize')}>
                    Summarize
                  </button>
                  <button type="button" className="btn btn-sm" onClick={() => runNoteAi('extract_tasks', true)}>
                    Extract & Create Tasks
                  </button>
                  <button type="button" className="btn btn-sm" onClick={() => runNoteAi('generate_questions')}>
                    Generate Questions
                  </button>
                  <button type="button" className="btn btn-sm" onClick={() => runNoteAi('rewrite')}>
                    Polish Structure
                  </button>
                </div>
              )}

              {aiResult && (
                <div style={{ padding: 12, borderRadius: 8, background: 'var(--elevated)', whiteSpace: 'pre-wrap', fontSize: '0.88rem' }}>
                  {aiResult}
                </div>
              )}

              {versions.length > 0 && (
                <div style={{ borderTop: '1px solid var(--border)', paddingTop: 12, display: 'grid', gap: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.85rem' }}>
                    <History size={14} /> Version History ({versions.length})
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    {versions.map((v) => (
                      <div key={v.version_number} style={{ display: 'inline-flex', gap: 4 }}>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => setCompareVer(v)}
                        >
                          Compare v{v.version_number}
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => restoreVersion(v.version_number)}
                        >
                          Restore
                        </button>
                      </div>
                    ))}
                  </div>
                  {compareVer && (
                    <div className="grid-2" style={{ gap: 10 }}>
                      <div style={{ padding: 10, borderRadius: 8, background: 'var(--elevated)' }}>
                        <div className="badge" style={{ marginBottom: 6 }}>
                          Version {compareVer.version_number}
                        </div>
                        <div style={{ whiteSpace: 'pre-wrap', fontSize: '0.84rem' }}>
                          {compareVer.content_markdown}
                        </div>
                      </div>
                      <div style={{ padding: 10, borderRadius: 8, background: 'var(--elevated)' }}>
                        <div className="badge badge-accent" style={{ marginBottom: 6 }}>
                          Current Draft
                        </div>
                        <div style={{ whiteSpace: 'pre-wrap', fontSize: '0.84rem' }}>{content}</div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

/* ---------- 4. Projects & Tasks ---------- */

interface SubtaskItem {
  id: string;
  title: string;
  is_done: boolean;
}

interface TaskItem {
  id: string;
  title: string;
  status: string;
  priority: string;
  due_at?: string | null;
  project_id?: string | null;
  subtasks: SubtaskItem[];
}

export const ProjectsTasksPage: React.FC = () => {
  const [projects, setProjects] = useState<{ id: string; name: string; status: string }[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [viewMode, setViewMode] = useState<'board' | 'list' | 'schedule'>('board');
  const [projName, setProjName] = useState('');
  const [goalInput, setGoalInput] = useState('');
  const [taskTitle, setTaskTitle] = useState('');
  const [priority, setPriority] = useState('medium');
  const [dueDate, setDueDate] = useState('');
  const [subtaskDraft, setSubtaskDraft] = useState<Record<string, string>>({});

  const loadAll = useCallback(async () => {
    const [p, t] = await Promise.all([
      apiFetch<{ id: string; name: string; status: string }[]>('/projects'),
      apiFetch<TaskItem[]>(
        selectedProjectId ? `/tasks?project_id=${encodeURIComponent(selectedProjectId)}` : '/tasks',
      ),
    ]);
    setProjects(p);
    setTasks(t);
  }, [selectedProjectId]);

  useEffect(() => {
    loadAll().catch(() => {});
  }, [loadAll]);

  const addProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projName.trim()) return;
    const p = await apiFetch<{ id: string }>('/projects', {
      method: 'POST',
      body: JSON.stringify({ name: projName }),
    });
    setProjName('');
    setSelectedProjectId(p.id);
    await loadAll();
  };

  const addTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    await apiFetch('/tasks', {
      method: 'POST',
      body: JSON.stringify({
        title: taskTitle,
        priority,
        due_at: dueDate ? new Date(dueDate).toISOString() : null,
        project_id: selectedProjectId || projects[0]?.id || null,
      }),
    });
    setTaskTitle('');
    setDueDate('');
    await loadAll();
  };

  const breakGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetProject = selectedProjectId || projects[0]?.id;
    if (!targetProject || !goalInput.trim()) return;
    await apiFetch(`/projects/${targetProject}/break-goal`, {
      method: 'POST',
      body: JSON.stringify({ goal: goalInput.trim(), create_tasks: true }),
    });
    setGoalInput('');
    await loadAll();
  };

  const setTaskStatus = async (id: string, status: string) => {
    await apiFetch(`/tasks/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
    await loadAll();
  };

  const toggleSubtask = async (subId: string, isDone: boolean) => {
    await apiFetch(`/subtasks/${subId}`, {
      method: 'PATCH',
      body: JSON.stringify({ is_done: !isDone }),
    });
    await loadAll();
  };

  const addSubtask = async (taskId: string) => {
    const text = (subtaskDraft[taskId] || '').trim();
    if (!text) return;
    await apiFetch(`/tasks/${taskId}/subtasks`, {
      method: 'POST',
      body: JSON.stringify({ title: text, is_done: false }),
    });
    setSubtaskDraft((prev) => ({ ...prev, [taskId]: '' }));
    await loadAll();
  };

  const deleteTask = async (id: string) => {
    await apiFetch(`/tasks/${id}`, { method: 'DELETE' });
    await loadAll();
  };

  const completedCount = tasks.filter((t) => t.status === 'done').length;
  const progressPct = tasks.length > 0 ? Math.round((completedCount / tasks.length) * 100) : 0;

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.6rem' }}>Projects & Tasks</h1>
          <div style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
            Progress: {completedCount}/{tasks.length} tasks done ({progressPct}%)
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <select
            className="select"
            style={{ width: 190, padding: '6px 10px' }}
            value={selectedProjectId}
            onChange={(e) => setSelectedProjectId(e.target.value)}
          >
            <option value="">All Projects ({projects.length})</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          {(['board', 'list', 'schedule'] as const).map((m) => (
            <button
              key={m}
              type="button"
              className={`btn btn-sm ${viewMode === m ? 'btn-primary' : ''}`}
              onClick={() => setViewMode(m)}
            >
              {m[0].toUpperCase() + m.slice(1)}
            </button>
          ))}
        </div>
      </div>

      <div className="grid-2">
        <form onSubmit={addProject} className="card" style={{ display: 'flex', gap: 8 }}>
          <input
            className="input"
            placeholder="New project name..."
            value={projName}
            onChange={(e) => setProjName(e.target.value)}
          />
          <button type="submit" className="btn btn-sm">
            Add Project
          </button>
        </form>

        <form onSubmit={breakGoal} className="card" style={{ display: 'flex', gap: 8 }}>
          <input
            className="input"
            placeholder="Break goal into project tasks..."
            value={goalInput}
            onChange={(e) => setGoalInput(e.target.value)}
          />
          <button type="submit" className="btn btn-sm">
            <Sparkles size={14} /> Plan Goal
          </button>
        </form>
      </div>

      <form onSubmit={addTask} className="card" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        <input
          className="input"
          style={{ flex: '2 1 240px' }}
          placeholder="New task title..."
          value={taskTitle}
          onChange={(e) => setTaskTitle(e.target.value)}
        />
        <select
          className="select"
          value={priority}
          onChange={(e) => setPriority(e.target.value)}
          style={{ width: 110 }}
        >
          <option value="low">low</option>
          <option value="medium">medium</option>
          <option value="high">high</option>
          <option value="urgent">urgent</option>
        </select>
        <input
          className="input"
          type="date"
          style={{ width: 155 }}
          value={dueDate}
          onChange={(e) => setDueDate(e.target.value)}
        />
        <button type="submit" className="btn btn-primary btn-sm">
          Add Task
        </button>
      </form>

      {viewMode === 'board' && (
        <div className="grid-3">
          {(['todo', 'in_progress', 'done'] as const).map((col) => (
            <div key={col} className="card" style={{ display: 'grid', gap: 10, alignContent: 'start' }}>
              <div style={{ fontWeight: 600, textTransform: 'capitalize' }}>
                {col.replace('_', ' ')}
              </div>
              {tasks
                .filter((t) => t.status === col)
                .map((t) => (
                  <div
                    key={t.id}
                    style={{
                      padding: 12,
                      borderRadius: 8,
                      background: 'var(--elevated)',
                      display: 'grid',
                      gap: 8,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                      <span style={{ fontWeight: 500 }}>{t.title}</span>
                      <span className="badge">{t.priority}</span>
                    </div>
                    {t.due_at && (
                      <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                        Due: {new Date(t.due_at).toLocaleDateString()}
                      </div>
                    )}
                    {t.subtasks.length > 0 && (
                      <div style={{ display: 'grid', gap: 4 }}>
                        {t.subtasks.map((st) => (
                          <label key={st.id} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.82rem' }}>
                            <input
                              type="checkbox"
                              checked={st.is_done}
                              onChange={() => toggleSubtask(st.id, st.is_done)}
                            />
                            <span style={{ textDecoration: st.is_done ? 'line-through' : 'none' }}>
                              {st.title}
                            </span>
                          </label>
                        ))}
                      </div>
                    )}
                    <div style={{ display: 'flex', gap: 4 }}>
                      <input
                        className="input"
                        style={{ padding: '4px 8px', fontSize: '0.8rem' }}
                        placeholder="Add subtask..."
                        value={subtaskDraft[t.id] || ''}
                        onChange={(e) =>
                          setSubtaskDraft((prev) => ({ ...prev, [t.id]: e.target.value }))
                        }
                      />
                      <button type="button" className="btn btn-sm" onClick={() => addSubtask(t.id)}>
                        +
                      </button>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                      {col !== 'done' ? (
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => setTaskStatus(t.id, col === 'todo' ? 'in_progress' : 'done')}
                        >
                          <CheckCircle2 size={13} /> {col === 'todo' ? 'Start' : 'Complete'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => setTaskStatus(t.id, 'todo')}
                        >
                          Reopen
                        </button>
                      )}
                      <button type="button" className="btn btn-sm" onClick={() => deleteTask(t.id)}>
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          ))}
        </div>
      )}

      {viewMode !== 'board' && (
        <div className="card" style={{ display: 'grid', gap: 8 }}>
          {(viewMode === 'schedule'
            ? [...tasks].sort((a, b) => (a.due_at || '9999').localeCompare(b.due_at || '9999'))
            : tasks
          ).map((t) => {
            const isOverdue =
              t.due_at && t.status !== 'done' && new Date(t.due_at).getTime() < Date.now();
            return (
              <div
                key={t.id}
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '10px 12px',
                  borderRadius: 8,
                  background: 'var(--elevated)',
                  gap: 8,
                }}
              >
                <div>
                  <strong>{t.title}</strong>{' '}
                  {isOverdue && <span className="badge badge-warn">Overdue</span>}
                  {t.due_at && (
                    <span style={{ marginLeft: 8, fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      Due {new Date(t.due_at).toLocaleDateString()}
                    </span>
                  )}
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <span className="badge">{t.priority}</span>
                  <select
                    className="select"
                    style={{ width: 130, padding: '4px 8px', fontSize: '0.82rem' }}
                    value={t.status}
                    onChange={(e) => setTaskStatus(t.id, e.target.value)}
                  >
                    <option value="todo">todo</option>
                    <option value="in_progress">in_progress</option>
                    <option value="done">done</option>
                  </select>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

/* ---------- 5. Documents & Books ---------- */

interface DocSummary {
  id: string;
  title: string;
  filename: string;
  page_count: number;
}

interface DocDetail {
  id: string;
  title: string;
  pages: string[];
  annotations: { id: string; page_number: number; highlight_text: string; note_text: string; kind: string }[];
}

export const DocumentsStudioPage: React.FC = () => {
  const [docs, setDocs] = useState<DocSummary[]>([]);
  const [detail, setDetail] = useState<DocDetail | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [matches, setMatches] = useState<{ page_number: number; snippet: string }[]>([]);
  const [docQuestion, setDocQuestion] = useState('');
  const [docAiOutput, setDocAiOutput] = useState<string | null>(null);
  const [annText, setAnnText] = useState('');
  const [annPage, setAnnPage] = useState(1);
  const [compareTarget, setCompareTarget] = useState('');
  const [compareResult, setCompareResult] = useState<{ similarity_score: number; shared_terms: string[]; unique_to_a: string[]; unique_to_b: string[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadDocs = useCallback(async () => {
    const d = await apiFetch<DocSummary[]>('/documents');
    setDocs(d);
  }, []);

  useEffect(() => {
    loadDocs().catch(() => {});
  }, [loadDocs]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    const fd = new FormData();
    fd.append('file', file);
    try {
      await apiFetch('/documents/upload', { method: 'POST', body: fd });
      await loadDocs();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Upload failed');
    }
  };

  const openDoc = async (id: string) => {
    const d = await apiFetch<DocDetail>(`/documents/${id}`);
    setDetail(d);
    setMatches([]);
    setDocAiOutput(null);
    setCompareResult(null);
  };

  const runSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail || !searchTerm.trim()) return;
    const res = await apiFetch<{ matches: { page_number: number; snippet: string }[] }>(
      `/documents/${detail.id}/search?q=${encodeURIComponent(searchTerm.trim())}`,
    );
    setMatches(res.matches);
  };

  const runDocAi = async (action: 'summarize' | 'key_points' | 'flashcards' | 'ask') => {
    if (!detail) return;
    const res = await apiFetch<{ mode: string; result_text: string }>(`/documents/${detail.id}/ai-action`, {
      method: 'POST',
      body: JSON.stringify({ action, question: docQuestion || null }),
    });
    setDocAiOutput(`[${res.mode}]\n${res.result_text}`);
  };

  const addAnnotation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail || !annText.trim()) return;
    await apiFetch(`/documents/${detail.id}/annotations`, {
      method: 'POST',
      body: JSON.stringify({ page_number: annPage, highlight_text: annText.trim(), kind: 'highlight' }),
    });
    setAnnText('');
    await openDoc(detail.id);
  };

  const runCompare = async () => {
    if (!detail || !compareTarget || compareTarget === detail.id) return;
    const res = await apiFetch<{ similarity_score: number; shared_terms: string[]; unique_to_a: string[]; unique_to_b: string[] }>(
      '/documents/compare',
      {
        method: 'POST',
        body: JSON.stringify({ doc_a_id: detail.id, doc_b_id: compareTarget }),
      },
    );
    setCompareResult(res);
  };

  const exportNotes = async () => {
    if (!detail) return;
    const res = await apiFetch<{ filename: string; markdown: string }>(`/documents/${detail.id}/export`);
    const blob = new Blob([res.markdown], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = res.filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const removeDoc = async (id: string) => {
    await apiFetch(`/documents/${id}`, { method: 'DELETE' });
    setDetail(null);
    await loadDocs();
  };

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
        <h1 style={{ margin: 0, fontSize: '1.6rem' }}>Document & Book Studio</h1>
        <label className="btn btn-primary btn-sm" style={{ cursor: 'pointer' }}>
          <Upload size={14} /> Upload PDF / MD / TXT
          <input type="file" hidden onChange={handleUpload} />
        </label>
      </div>
      {error && <div style={{ color: 'var(--danger)' }}>{error}</div>}
      <div style={{ display: 'grid', gridTemplateColumns: '260px 1fr', gap: 16 }}>
        <div className="card" style={{ display: 'grid', gap: 8, alignContent: 'start' }}>
          {docs.length === 0 && <div style={{ color: 'var(--text-muted)' }}>No uploaded documents.</div>}
          {docs.map((d) => (
            <button
              key={d.id}
              type="button"
              className={`btn btn-sm ${detail?.id === d.id ? 'btn-primary' : ''}`}
              style={{ justifyContent: 'space-between' }}
              onClick={() => openDoc(d.id)}
            >
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.title}</span>
              <span className="badge">{d.page_count}p</span>
            </button>
          ))}
        </div>
        <div className="card" style={{ display: 'grid', gap: 14 }}>
          {!detail ? (
            <div style={{ color: 'var(--text-muted)' }}>Select a document to search, annotate, compare, or study.</div>
          ) : (
            <>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 }}>
                <h2 style={{ margin: 0, fontSize: '1.15rem' }}>{detail.title}</h2>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button type="button" className="btn btn-sm" onClick={exportNotes}>
                    <Download size={13} /> Export Notes
                  </button>
                  <button type="button" className="btn btn-sm" onClick={() => removeDoc(detail.id)}>
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>

              <form onSubmit={runSearch} style={{ display: 'flex', gap: 8 }}>
                <input
                  className="input"
                  placeholder="Search within document..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
                <button type="submit" className="btn btn-sm">Find</button>
              </form>
              {matches.length > 0 && (
                <div style={{ display: 'grid', gap: 6 }}>
                  {matches.map((m, i) => (
                    <div key={i} style={{ padding: 8, background: 'var(--elevated)', borderRadius: 6, fontSize: '0.84rem' }}>
                      <span className="badge" style={{ marginRight: 6 }}>p. {m.page_number}</span>
                      {m.snippet}
                    </div>
                  ))}
                </div>
              )}

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                <button type="button" className="btn btn-sm" onClick={() => runDocAi('summarize')}>Summarize</button>
                <button type="button" className="btn btn-sm" onClick={() => runDocAi('key_points')}>Key Points</button>
                <button type="button" className="btn btn-sm" onClick={() => runDocAi('flashcards')}>Flashcards</button>
                <input
                  className="input"
                  style={{ flex: '1 1 180px', padding: '5px 8px', fontSize: '0.84rem' }}
                  placeholder="Ask grounded question..."
                  value={docQuestion}
                  onChange={(e) => setDocQuestion(e.target.value)}
                />
                <button type="button" className="btn btn-primary btn-sm" onClick={() => runDocAi('ask')}>Ask</button>
              </div>
              {docAiOutput && (
                <div style={{ padding: 12, background: 'var(--elevated)', borderRadius: 8, fontSize: '0.88rem' }}>
                  <MarkdownMessage content={docAiOutput} />
                </div>
              )}

              {docs.length >= 2 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                  <select className="select" style={{ width: 220 }} value={compareTarget} onChange={(e) => setCompareTarget(e.target.value)}>
                    <option value="">Compare with document...</option>
                    {docs.filter((d) => d.id !== detail.id).map((d) => (
                      <option key={d.id} value={d.id}>{d.title}</option>
                    ))}
                  </select>
                  <button type="button" className="btn btn-sm" onClick={runCompare}>Compare</button>
                </div>
              )}
              {compareResult && (
                <div style={{ padding: 10, background: 'var(--elevated)', borderRadius: 8, fontSize: '0.84rem' }}>
                  <strong>Similarity: {compareResult.similarity_score}</strong> · Shared: {compareResult.shared_terms.slice(0, 8).join(', ') || 'None'}
                </div>
              )}

              <form onSubmit={addAnnotation} style={{ display: 'flex', gap: 8 }}>
                <input
                  className="input"
                  type="number"
                  min={1}
                  style={{ width: 78 }}
                  value={annPage}
                  onChange={(e) => setAnnPage(Number(e.target.value) || 1)}
                />
                <input
                  className="input"
                  placeholder="Add highlight or page note..."
                  value={annText}
                  onChange={(e) => setAnnText(e.target.value)}
                />
                <button type="submit" className="btn btn-sm">Annotate</button>
              </form>
              {detail.annotations.length > 0 && (
                <div style={{ display: 'grid', gap: 6 }}>
                  {detail.annotations.map((a) => (
                    <div key={a.id} style={{ display: 'flex', justifyContent: 'space-between', padding: 8, background: 'var(--elevated)', borderRadius: 6, fontSize: '0.84rem' }}>
                      <span><span className="badge">p. {a.page_number}</span> {a.highlight_text}</span>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={async () => {
                          await apiFetch(`/documents/${detail.id}/annotations/${a.id}`, { method: 'DELETE' });
                          await openDoc(detail.id);
                        }}
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {detail.pages.map((p, idx) => (
                <div key={idx} style={{ padding: 12, background: 'var(--elevated)', borderRadius: 8 }}>
                  <div className="badge" style={{ marginBottom: 6 }}>Page {idx + 1}</div>
                  <div style={{ whiteSpace: 'pre-wrap', fontSize: '0.9rem' }}>
                    {p || '(No embedded text extracted)'}
                  </div>
                </div>
              ))}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

/* ---------- 6. Research Studio ---------- */

export const ResearchStudioPage: React.FC = () => {
  const [projects, setProjects] = useState<{ id: string; title: string; question: string }[]>([]);
  const [active, setActive] = useState<{
    id: string;
    title: string;
    question: string;
    report_markdown: string;
    sources: { id: string; title: string; source_url?: string; captured_at: string }[];
    evidence: { id: string; claim: string; verification_status: string; page_reference?: string }[];
  } | null>(null);
  const [title, setTitle] = useState('');
  const [question, setQuestion] = useState('');
  const [srcTitle, setSrcTitle] = useState('');
  const [srcUrl, setSrcUrl] = useState('');
  const [srcExcerpt, setSrcExcerpt] = useState('');
  const [claim, setClaim] = useState('');
  const [claimStatus, setClaimStatus] = useState<'sourced_fact' | 'user_claim' | 'ai_suggestion' | 'unverified'>('sourced_fact');
  const [askQ, setAskQ] = useState('');
  const [askAnswer, setAskAnswer] = useState<string | null>(null);
  const [contradictions, setContradictions] = useState<{ claim_a: { claim: string }; claim_b: { claim: string }; note: string }[]>([]);

  const loadList = useCallback(async () => {
    const r = await apiFetch<{ id: string; title: string; question: string }[]>('/research');
    setProjects(r);
  }, []);

  useEffect(() => {
    loadList().catch(() => {});
  }, [loadList]);

  const openProject = async (id: string) => {
    const d = await apiFetch<NonNullable<typeof active>>(`/research/${id}`);
    setActive(d);
    setAskAnswer(null);
    setContradictions([]);
  };

  const createProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const p = await apiFetch<{ id: string }>('/research', {
      method: 'POST',
      body: JSON.stringify({ title, question }),
    });
    setTitle('');
    setQuestion('');
    await loadList();
    await openProject(p.id);
  };

  const addSource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!active || !srcTitle.trim()) return;
    await apiFetch(`/research/${active.id}/sources`, {
      method: 'POST',
      body: JSON.stringify({
        source_type: srcUrl ? 'webpage' : 'manual',
        title: srcTitle,
        source_url: srcUrl || null,
        extracted_content: srcExcerpt,
      }),
    });
    setSrcTitle('');
    setSrcUrl('');
    setSrcExcerpt('');
    await openProject(active.id);
  };

  const addEvidence = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!active || !claim.trim()) return;
    await apiFetch(`/research/${active.id}/evidence`, {
      method: 'POST',
      body: JSON.stringify({
        claim,
        source_id: active.sources[0]?.id || null,
        verification_status: claimStatus,
      }),
    });
    setClaim('');
    await openProject(active.id);
  };

  const askAcrossSources = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!active || !askQ.trim()) return;
    const res = await apiFetch<{ mode: string; answer: string }>(`/research/${active.id}/ask`, {
      method: 'POST',
      body: JSON.stringify({ question: askQ }),
    });
    setAskAnswer(`[${res.mode}]\n${res.answer}`);
  };

  const checkContradictions = async () => {
    if (!active) return;
    const res = await apiFetch<{ potential_contradictions: typeof contradictions }>(
      `/research/${active.id}/compare-claims`,
      { method: 'POST' },
    );
    setContradictions(res.potential_contradictions);
  };

  const exportReport = async () => {
    if (!active) return;
    const res = await apiFetch<{ filename: string; report_markdown: string }>(
      `/research/${active.id}/generate-report`,
      { method: 'POST' },
    );
    const blob = new Blob([res.report_markdown], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = res.filename;
    a.click();
    URL.revokeObjectURL(url);
    await openProject(active.id);
  };

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <h1 style={{ margin: 0, fontSize: '1.6rem' }}>Research Studio</h1>
      <form onSubmit={createProject} className="card" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        <input
          className="input"
          style={{ flex: '1 1 200px' }}
          placeholder="Research project title..."
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <input
          className="input"
          style={{ flex: '2 1 280px' }}
          placeholder="Core research question..."
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
        />
        <button type="submit" className="btn btn-primary btn-sm">Create Project</button>
      </form>

      <div style={{ display: 'grid', gridTemplateColumns: '240px 1fr', gap: 16 }}>
        <div className="card" style={{ display: 'grid', gap: 8, alignContent: 'start' }}>
          {projects.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`btn btn-sm ${active?.id === p.id ? 'btn-primary' : ''}`}
              style={{ justifyContent: 'space-between' }}
              onClick={() => openProject(p.id)}
            >
              <span>{p.title}</span>
            </button>
          ))}
        </div>
        <div className="card" style={{ display: 'grid', gap: 14 }}>
          {!active ? (
            <div style={{ color: 'var(--text-muted)' }}>Select a research project to manage sources, evidence, Q&A, and reports.</div>
          ) : (
            <>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 }}>
                <div>
                  <h2 style={{ margin: '0 0 4px' }}>{active.title}</h2>
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>{active.question}</div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" className="btn btn-sm" onClick={checkContradictions}>Compare Claims</button>
                  <button type="button" className="btn btn-primary btn-sm" onClick={exportReport}>
                    <Download size={13} /> Generate & Export Report
                  </button>
                </div>
              </div>

              <form onSubmit={addSource} style={{ display: 'grid', gap: 8 }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  <input className="input" style={{ flex: '1 1 160px' }} placeholder="Source title" value={srcTitle} onChange={(e) => setSrcTitle(e.target.value)} />
                  <input className="input" style={{ flex: '1 1 180px' }} placeholder="https://... (optional)" value={srcUrl} onChange={(e) => setSrcUrl(e.target.value)} />
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input className="input" placeholder="Extracted source excerpt..." value={srcExcerpt} onChange={(e) => setSrcExcerpt(e.target.value)} />
                  <button type="submit" className="btn btn-sm">Add Source</button>
                </div>
              </form>

              <form onSubmit={addEvidence} style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                <input className="input" style={{ flex: '2 1 200px' }} placeholder="Record evidence claim..." value={claim} onChange={(e) => setClaim(e.target.value)} />
                <select className="select" style={{ width: 155 }} value={claimStatus} onChange={(e) => setClaimStatus(e.target.value as typeof claimStatus)}>
                  <option value="sourced_fact">sourced_fact</option>
                  <option value="user_claim">user_claim</option>
                  <option value="ai_suggestion">ai_suggestion</option>
                  <option value="unverified">unverified</option>
                </select>
                <button type="submit" className="btn btn-sm">Add Claim</button>
              </form>

              <form onSubmit={askAcrossSources} style={{ display: 'flex', gap: 8 }}>
                <input className="input" placeholder="Ask across sources..." value={askQ} onChange={(e) => setAskQ(e.target.value)} />
                <button type="submit" className="btn btn-sm">Ask</button>
              </form>
              {askAnswer && (
                <div style={{ padding: 10, background: 'var(--elevated)', borderRadius: 8, fontSize: '0.88rem' }}>
                  <MarkdownMessage content={askAnswer} />
                </div>
              )}

              {contradictions.length > 0 && (
                <div style={{ padding: 10, borderRadius: 8, border: '1px solid rgba(245, 158, 11, 0.4)', background: 'rgba(245, 158, 11, 0.1)', display: 'grid', gap: 6 }}>
                  <strong>Potential Contradictions ({contradictions.length})</strong>
                  {contradictions.map((c, idx) => (
                    <div key={idx} style={{ fontSize: '0.84rem' }}>
                      "{c.claim_a.claim}" vs "{c.claim_b.claim}"
                    </div>
                  ))}
                </div>
              )}

              <div>
                <div style={{ fontWeight: 600, marginBottom: 6 }}>Sources ({active.sources.length})</div>
                {active.sources.map((s) => (
                  <div key={s.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.86rem', marginBottom: 4 }}>
                    <span>{s.title} {s.source_url ? `(${s.source_url})` : ''}</span>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={async () => {
                        await apiFetch(`/research/${active.id}/sources/${s.id}`, { method: 'DELETE' });
                        await openProject(active.id);
                      }}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))}
              </div>
              <div>
                <div style={{ fontWeight: 600, marginBottom: 6 }}>Evidence ({active.evidence.length})</div>
                {active.evidence.map((ev) => (
                  <div key={ev.id} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6, alignItems: 'center', gap: 8 }}>
                    <span>{ev.claim}</span>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                      <span className="badge">{ev.verification_status}</span>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={async () => {
                          await apiFetch(`/research/${active.id}/evidence/${ev.id}`, { method: 'DELETE' });
                          await openProject(active.id);
                        }}
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
