import React, { useCallback, useEffect, useState } from 'react';
import { Bookmark, Check, Database, FileText, History, Pause, Play, Plus, RefreshCw, ShieldAlert, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { apiFetch, ApiError } from '../lib/api';

/* ---------- 7. Knowledge Library ---------- */

export const KnowledgeLibraryPage: React.FC = () => {
  const [items, setItems] = useState<
    {
      id: string;
      title: string;
      content_text: string;
      tags: string[];
      scope: string;
      relevance_score: number;
      is_verified_source: boolean;
    }[]
  >([]);
  const [query, setQuery] = useState('');
  const [scopeFilter, setScopeFilter] = useState('');
  const [title, setTitle] = useState('');
  const [contentText, setContentText] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [scope, setScope] = useState<'workspace' | 'personal' | 'temporary'>('workspace');
  const [related, setRelated] = useState<{
    item_id: string;
    related_knowledge: { id: string; title: string; score: number }[];
    backlink_notes: { id: string; title: string; score: number }[];
    related_documents: { id: string; title: string; score: number }[];
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadItems = useCallback(async (q?: string, sc?: string) => {
    const params = new URLSearchParams();
    if (q?.trim()) params.set('q', q.trim());
    if (sc) params.set('scope', sc);
    const res = await apiFetch<typeof items>(`/knowledge?${params.toString()}`);
    setItems(res);
  }, []);

  useEffect(() => {
    loadItems(query, scopeFilter).catch(() => {});
  }, [loadItems, query, scopeFilter]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const tags = tagsInput.split(',').map((t) => t.trim()).filter(Boolean);
    try {
      await apiFetch('/knowledge', {
        method: 'POST',
        body: JSON.stringify({ title, content_text: contentText, scope, tags }),
      });
      setTitle('');
      setContentText('');
      setTagsInput('');
      await loadItems(query, scopeFilter);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to save knowledge item');
    }
  };

  const inspectRelated = async (id: string) => {
    const res = await apiFetch<NonNullable<typeof related>>(`/knowledge/${id}/related`);
    setRelated(res);
  };

  const toggleVerified = async (id: string, current: boolean) => {
    await apiFetch(`/knowledge/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ is_verified_source: !current }),
    });
    await loadItems(query, scopeFilter);
  };

  const deleteItem = async (id: string) => {
    await apiFetch(`/knowledge/${id}`, { method: 'DELETE' });
    if (related?.item_id === id) setRelated(null);
    await loadItems(query, scopeFilter);
  };

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <h1 style={{ margin: 0, fontSize: '1.6rem' }}>Knowledge Library</h1>

      <form onSubmit={handleAdd} className="card" style={{ display: 'grid', gap: 10 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <input
            className="input"
            style={{ flex: '2 1 220px' }}
            placeholder="Knowledge title..."
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <input
            className="input"
            style={{ flex: '1 1 160px' }}
            placeholder="Tags (comma-separated)"
            value={tagsInput}
            onChange={(e) => setTagsInput(e.target.value)}
          />
          <select
            className="select"
            style={{ flex: '1 1 130px' }}
            value={scope}
            onChange={(e) => setScope(e.target.value as 'workspace' | 'personal' | 'temporary')}
          >
            <option value="workspace">workspace</option>
            <option value="personal">personal</option>
            <option value="temporary">temporary</option>
          </select>
        </div>
        <textarea
          className="textarea"
          rows={3}
          required
          placeholder="Verified reference content..."
          value={contentText}
          onChange={(e) => setContentText(e.target.value)}
        />
        {error && <div style={{ color: 'var(--danger)', fontSize: '0.88rem' }}>{error}</div>}
        <div>
          <button type="submit" className="btn btn-primary btn-sm">
            <Plus size={14} /> Add to Knowledge Library
          </button>
        </div>
      </form>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        <input
          className="input"
          style={{ flex: '2 1 240px' }}
          placeholder="Search semantic & full-text knowledge..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select className="select" style={{ width: 150 }} value={scopeFilter} onChange={(e) => setScopeFilter(e.target.value)}>
          <option value="">All Scopes</option>
          <option value="workspace">workspace</option>
          <option value="personal">personal</option>
          <option value="temporary">temporary</option>
        </select>
      </div>

      <div className="grid-2">
        {items.map((item) => (
          <div key={item.id} className="card" style={{ display: 'grid', gap: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
              <strong>{item.title}</strong>
              <span className="badge">{item.scope}</span>
            </div>
            <div style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
              {item.content_text}
            </div>
            {item.tags.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                {item.tags.map((t) => (
                  <span key={t} className="badge">#{t}</span>
                ))}
              </div>
            )}
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
              <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                {item.is_verified_source ? 'Verified Source' : 'Unverified / Draft'}
                {query ? ` · score ${item.relevance_score}` : ''}
              </span>
              <div style={{ display: 'flex', gap: 6 }}>
                <button type="button" className="btn btn-sm" onClick={() => inspectRelated(item.id)}>Backlinks</button>
                <button type="button" className="btn btn-sm" onClick={() => toggleVerified(item.id, item.is_verified_source)}>
                  {item.is_verified_source ? 'Mark Draft' : 'Verify'}
                </button>
                <button type="button" className="btn btn-sm" onClick={() => deleteItem(item.id)}>
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {related && (
        <div className="card" style={{ display: 'grid', gap: 8 }}>
          <h2 style={{ margin: 0, fontSize: '1.08rem' }}>Related Content & Backlinks</h2>
          <div style={{ fontSize: '0.88rem' }}>
            <strong>Notes:</strong> {related.backlink_notes.map((n) => `${n.title} (${n.score})`).join(', ') || 'None'}
          </div>
          <div style={{ fontSize: '0.88rem' }}>
            <strong>Documents:</strong> {related.related_documents.map((d) => `${d.title} (${d.score})`).join(', ') || 'None'}
          </div>
          <div style={{ fontSize: '0.88rem' }}>
            <strong>Knowledge:</strong> {related.related_knowledge.map((k) => `${k.title} (${k.score})`).join(', ') || 'None'}
          </div>
        </div>
      )}
    </div>
  );
};

/* ---------- 8. Multi-Agent Center ---------- */

interface AgentItem {
  id: string;
  name: string;
  agent_type: string;
  description: string;
  instructions: string;
  tools: string[];
  permissions: { read?: boolean; write?: boolean };
  max_steps: number;
  is_enabled: boolean;
  is_builtin: boolean;
}

interface AgentExecutionItem {
  id: string;
  agent_id: string;
  status: string;
  goal: string;
  output_text: string;
  steps: { step: number; action: string; summary?: string }[];
  requires_approval: boolean;
}

export const AgentsCenterPage: React.FC = () => {
  const [agents, setAgents] = useState<AgentItem[]>([]);
  const [toolCatalog, setToolCatalog] = useState<{ id: string; access: string; description: string }[]>([]);
  const [executions, setExecutions] = useState<AgentExecutionItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<{ id: string; action: string; created_at: string }[]>([]);

  const [goal, setGoal] = useState('');
  const [selectedAgentId, setSelectedAgentId] = useState('');
  const [handoffTargetId, setHandoffTargetId] = useState('');

  // Custom agent builder state
  const [showBuilder, setShowBuilder] = useState(false);
  const [cName, setCName] = useState('');
  const [cDesc, setCDesc] = useState('');
  const [cInst, setCInst] = useState('');
  const [cTools, setCTools] = useState<string[]>(['search_notes']);
  const [cWrite, setCWrite] = useState(false);
  const [cMaxSteps, setCMaxSteps] = useState(5);

  const loadAll = useCallback(async () => {
    const [a, t, e, logs] = await Promise.all([
      apiFetch<AgentItem[]>('/agents'),
      apiFetch<typeof toolCatalog>('/agents/tools'),
      apiFetch<AgentExecutionItem[]>('/agents/executions'),
      apiFetch<typeof auditLogs>('/agents/audit-logs'),
    ]);
    setAgents(a);
    setToolCatalog(t);
    setExecutions(e);
    setAuditLogs(logs);
    if (a.length && !selectedAgentId) setSelectedAgentId(a[0].id);
    if (a.length > 1 && !handoffTargetId) setHandoffTargetId(a[1].id);
  }, [selectedAgentId, handoffTargetId]);

  useEffect(() => {
    loadAll().catch(() => {});
  }, [loadAll]);

  const runAgent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAgentId || !goal.trim()) return;
    await apiFetch(`/agents/${selectedAgentId}/execute`, {
      method: 'POST',
      body: JSON.stringify({ goal, require_approval_for_writes: true }),
    });
    setGoal('');
    await loadAll();
  };

  const runHandoff = async () => {
    if (!selectedAgentId || !handoffTargetId || !goal.trim()) return;
    await apiFetch('/agents/handoff', {
      method: 'POST',
      body: JSON.stringify({
        source_agent_id: selectedAgentId,
        target_agent_id: handoffTargetId,
        goal,
      }),
    });
    setGoal('');
    await loadAll();
  };

  const createCustomAgent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cName.trim()) return;
    await apiFetch('/agents', {
      method: 'POST',
      body: JSON.stringify({
        name: cName,
        agent_type: 'Custom',
        description: cDesc,
        instructions: cInst,
        tools: cTools,
        allow_write: cWrite,
        max_steps: cMaxSteps,
      }),
    });
    setCName('');
    setCDesc('');
    setCInst('');
    setCTools(['search_notes']);
    setCWrite(false);
    setShowBuilder(false);
    await loadAll();
  };

  const toggleAgentEnabled = async (a: AgentItem) => {
    await apiFetch(`/agents/${a.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ is_enabled: !a.is_enabled }),
    });
    await loadAll();
  };

  const deleteAgent = async (id: string) => {
    await apiFetch(`/agents/${id}`, { method: 'DELETE' });
    await loadAll();
  };

  const approveRun = async (execId: string) => {
    await apiFetch(`/agents/executions/${execId}/approve`, { method: 'POST' });
    await loadAll();
  };

  const cancelRun = async (execId: string) => {
    await apiFetch(`/agents/executions/${execId}/cancel`, { method: 'POST' });
    await loadAll();
  };

  const retryRun = async (execId: string) => {
    await apiFetch(`/agents/executions/${execId}/retry`, { method: 'POST' });
    await loadAll();
  };

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
        <h1 style={{ margin: 0, fontSize: '1.6rem' }}>Multi-Agent Center</h1>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowBuilder((v) => !v)}>
          <Plus size={14} /> {showBuilder ? 'Close Builder' : 'Custom Agent Builder'}
        </button>
      </div>

      {showBuilder && (
        <form onSubmit={createCustomAgent} className="card" style={{ display: 'grid', gap: 10 }}>
          <h2 style={{ margin: 0, fontSize: '1.08rem' }}>Create Custom Agent</h2>
          <div className="grid-2">
            <input className="input" required placeholder="Agent name" value={cName} onChange={(e) => setCName(e.target.value)} />
            <input className="input" placeholder="Short description" value={cDesc} onChange={(e) => setCDesc(e.target.value)} />
          </div>
          <textarea className="textarea" rows={2} placeholder="System instructions & constraints..." value={cInst} onChange={(e) => setCInst(e.target.value)} />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {toolCatalog.map((tool) => {
              const checked = cTools.includes(tool.id);
              return (
                <label key={tool.id} className={`badge ${checked ? 'badge-accent' : ''}`} style={{ cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() =>
                      setCTools((prev) =>
                        checked ? prev.filter((id) => id !== tool.id) : [...prev, tool.id],
                      )
                    }
                  />
                  {tool.id} ({tool.access})
                </label>
              );
            })}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'center', fontSize: '0.86rem' }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <input type="checkbox" checked={cWrite} onChange={(e) => setCWrite(e.target.checked)} />
              Write-capable (requires human approval)
            </label>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              Max steps:
              <input
                className="input"
                type="number"
                min={1}
                max={20}
                style={{ width: 68, padding: '4px 8px' }}
                value={cMaxSteps}
                onChange={(e) => setCMaxSteps(Number(e.target.value) || 5)}
              />
            </label>
          </div>
          <div>
            <button type="submit" className="btn btn-primary btn-sm">Save Custom Agent</button>
          </div>
        </form>
      )}

      <form onSubmit={runAgent} className="card" style={{ display: 'grid', gap: 10 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <select className="select" style={{ flex: '1 1 200px' }} value={selectedAgentId} onChange={(e) => setSelectedAgentId(e.target.value)}>
            {agents.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} ({a.agent_type}) {a.permissions?.write ? '[Write Approval]' : '[Read-Only]'} {!a.is_enabled ? '[Disabled]' : ''}
              </option>
            ))}
          </select>
          <select className="select" style={{ flex: '1 1 180px' }} value={handoffTargetId} onChange={(e) => setHandoffTargetId(e.target.value)}>
            {agents.map((a) => (
              <option key={a.id} value={a.id}>Handoff to: {a.name}</option>
            ))}
          </select>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <input className="input" style={{ flex: '2 1 280px' }} placeholder="Describe agent goal..." value={goal} onChange={(e) => setGoal(e.target.value)} />
          <button type="submit" className="btn btn-primary btn-sm">
            <Play size={14} /> Run Agent
          </button>
          <button type="button" className="btn btn-sm" onClick={runHandoff}>
            Run Handoff Chain
          </button>
        </div>
      </form>

      <div className="grid-2">
        <div className="card" style={{ display: 'grid', gap: 10, alignContent: 'start' }}>
          <h2 style={{ margin: 0, fontSize: '1.08rem' }}>Agent Catalog ({agents.length})</h2>
          {agents.map((a) => (
            <div key={a.id} style={{ padding: 10, borderRadius: 8, background: 'var(--elevated)', display: 'grid', gap: 6 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                <strong>{a.name}</strong>
                <div style={{ display: 'flex', gap: 4 }}>
                  <span className="badge">{a.agent_type}</span>
                  {!a.is_enabled && <span className="badge badge-warn">Disabled</span>}
                </div>
              </div>
              <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>{a.description}</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                {a.tools.map((t) => (
                  <span key={t} className="badge mono">{t}</span>
                ))}
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button type="button" className="btn btn-sm" onClick={() => toggleAgentEnabled(a)}>
                  {a.is_enabled ? 'Disable' : 'Enable'}
                </button>
                {!a.is_builtin && (
                  <button type="button" className="btn btn-sm" onClick={() => deleteAgent(a.id)}>
                    <Trash2 size={12} /> Delete
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        <div style={{ display: 'grid', gap: 14, alignContent: 'start' }}>
          <div className="card" style={{ display: 'grid', gap: 10 }}>
            <h2 style={{ margin: 0, fontSize: '1.08rem' }}>Execution History</h2>
            {executions.length === 0 && <div style={{ color: 'var(--text-muted)' }}>No executions yet.</div>}
            {executions.map((ex) => (
              <div key={ex.id} style={{ padding: 12, borderRadius: 8, background: 'var(--elevated)', display: 'grid', gap: 6 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                  <strong>{ex.goal.slice(0, 80)}</strong>
                  <span className={`badge ${ex.status === 'waiting_approval' ? 'badge-warn' : ''}`}>{ex.status}</span>
                </div>
                <div style={{ fontSize: '0.85rem', whiteSpace: 'pre-wrap' }}>{ex.output_text}</div>
                {ex.steps.length > 0 && (
                  <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                    Steps: {ex.steps.map((s) => s.action).join(' -> ')}
                  </div>
                )}
                <div style={{ display: 'flex', gap: 6 }}>
                  {ex.requires_approval && (
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => approveRun(ex.id)}>
                      <Check size={13} /> Approve
                    </button>
                  )}
                  {ex.status !== 'cancelled' && ex.requires_approval && (
                    <button type="button" className="btn btn-sm" onClick={() => cancelRun(ex.id)}>
                      Cancel
                    </button>
                  )}
                  <button type="button" className="btn btn-sm" onClick={() => retryRun(ex.id)}>
                    <RefreshCw size={12} /> Retry
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="card" style={{ display: 'grid', gap: 6 }}>
            <h2 style={{ margin: 0, fontSize: '1.08rem' }}>Audit Log</h2>
            {auditLogs.length === 0 ? (
              <div style={{ color: 'var(--text-muted)', fontSize: '0.84rem' }}>No agent audit records yet.</div>
            ) : (
              auditLogs.slice(0, 10).map((log) => (
                <div key={log.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem' }}>
                  <span className="mono">{log.action}</span>
                  <span style={{ color: 'var(--text-muted)' }}>{new Date(log.created_at).toLocaleTimeString()}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

/* ---------- 9. Automation Studio ---------- */

interface AutomationTemplate {
  key: string;
  name: string;
  description: string;
  trigger_type: string;
  trigger_config: Record<string, unknown>;
  actions: Record<string, unknown>[];
}

interface AutomationRow {
  id: string;
  name: string;
  trigger_type: string;
  is_enabled: boolean;
  actions: Record<string, unknown>[];
}

interface AutomationHistoryRow {
  id: string;
  status: string;
  logs: { step: number; action: string; status: string; agent_name?: string }[];
  created_at: string;
}

export const AutomationsPage: React.FC = () => {
  const [workflows, setWorkflows] = useState<AutomationRow[]>([]);
  const [templates, setTemplates] = useState<AutomationTemplate[]>([]);
  const [historyByWf, setHistoryByWf] = useState<Record<string, AutomationHistoryRow[]>>({});
  const [openHistoryId, setOpenHistoryId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [triggerType, setTriggerType] = useState<'manual' | 'scheduled' | 'task_status' | 'new_note'>('manual');
  const [actionType, setActionType] = useState<'create_note' | 'create_task'>('create_note');
  const [actionTitle, setActionTitle] = useState('');
  const [lastResult, setLastResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadWfs = useCallback(async () => {
    const [list, tpls] = await Promise.all([
      apiFetch<AutomationRow[]>('/automations'),
      apiFetch<AutomationTemplate[]>('/automations/templates'),
    ]);
    setWorkflows(list);
    setTemplates(tpls);
  }, []);

  useEffect(() => {
    loadWfs().catch(() => {});
  }, [loadWfs]);

  const createWf = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setError(null);
    const actionPayload =
      actionType === 'create_note'
        ? { type: 'create_note', title: actionTitle || `Log: ${name}`, content: 'Automated run' }
        : { type: 'create_task', title: actionTitle || `Task: ${name}`, priority: 'medium' };
    try {
      await apiFetch('/automations', {
        method: 'POST',
        body: JSON.stringify({
          name,
          trigger_type: triggerType,
          actions: [actionPayload],
        }),
      });
      setName('');
      setActionTitle('');
      await loadWfs();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to create workflow');
    }
  };

  const useTemplate = async (tpl: AutomationTemplate) => {
    setError(null);
    await apiFetch('/automations', {
      method: 'POST',
      body: JSON.stringify({
        name: tpl.name,
        trigger_type: tpl.trigger_type,
        trigger_config: tpl.trigger_config,
        actions: tpl.actions,
      }),
    });
    setLastResult(`Added template: ${tpl.name}`);
    await loadWfs();
  };

  const toggleEnabled = async (w: AutomationRow) => {
    setError(null);
    await apiFetch(`/automations/${w.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ is_enabled: !w.is_enabled }),
    });
    await loadWfs();
  };

  const deleteWf = async (id: string) => {
    await apiFetch(`/automations/${id}`, { method: 'DELETE' });
    if (openHistoryId === id) setOpenHistoryId(null);
    await loadWfs();
  };

  const runWf = async (id: string) => {
    setError(null);
    try {
      const res = await apiFetch<{ execution_id: string; status: string; logs: { action: string; status: string }[] }>(
        `/automations/${id}/run`,
        { method: 'POST' },
      );
      setLastResult(`Execution ${res.execution_id}: ${res.status} (${res.logs.length} steps)`);
      if (openHistoryId === id) {
        const hist = await apiFetch<AutomationHistoryRow[]>(`/automations/${id}/history`);
        setHistoryByWf((prev) => ({ ...prev, [id]: hist }));
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Workflow execution failed');
    }
  };

  const toggleHistory = async (id: string) => {
    if (openHistoryId === id) {
      setOpenHistoryId(null);
      return;
    }
    const hist = await apiFetch<AutomationHistoryRow[]>(`/automations/${id}/history`);
    setHistoryByWf((prev) => ({ ...prev, [id]: hist }));
    setOpenHistoryId(id);
  };

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div>
        <h1 style={{ margin: '0 0 4px', fontSize: '1.6rem' }}>Automation Studio</h1>
        <div style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
          Build multi-step workflows that create notes, tasks, or run workspace agents. Pause or inspect logs anytime.
        </div>
      </div>

      {templates.length > 0 && (
        <div className="grid-3">
          {templates.map((tpl) => (
            <div key={tpl.key} className="card" style={{ display: 'grid', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <strong style={{ fontSize: '0.95rem' }}>{tpl.name}</strong>
                <span className="badge">{tpl.trigger_type}</span>
              </div>
              <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>{tpl.description}</div>
              <div>
                <button type="button" className="btn btn-sm" onClick={() => useTemplate(tpl)}>
                  <Plus size={14} /> Use Template
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <form onSubmit={createWf} className="card" style={{ display: 'grid', gap: 10 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <input
            className="input"
            style={{ flex: '1 1 200px' }}
            placeholder="Workflow name..."
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <select className="select" value={triggerType} onChange={(e) => setTriggerType(e.target.value as typeof triggerType)}>
            <option value="manual">Manual trigger</option>
            <option value="scheduled">Scheduled</option>
            <option value="task_status">On task status</option>
            <option value="new_note">On new note</option>
          </select>
          <select className="select" value={actionType} onChange={(e) => setActionType(e.target.value as typeof actionType)}>
            <option value="create_note">Action: Create Note</option>
            <option value="create_task">Action: Create Task</option>
          </select>
          <input
            className="input"
            style={{ flex: '1 1 220px' }}
            placeholder={actionType === 'create_note' ? 'Generated note title...' : 'Generated task title...'}
            value={actionTitle}
            onChange={(e) => setActionTitle(e.target.value)}
          />
          <button type="submit" className="btn btn-primary btn-sm">
            Create Workflow
          </button>
        </div>
      </form>

      {error && (
        <div style={{ color: 'var(--danger)', display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.88rem' }}>
          <ShieldAlert size={15} /> {error}
        </div>
      )}
      {lastResult && <div className="badge badge-ok">{lastResult}</div>}

      <div style={{ display: 'grid', gap: 10 }}>
        {workflows.map((w) => (
          <div key={w.id} className="card" style={{ display: 'grid', gap: 10 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <strong>{w.name}</strong>
                  <span className={`badge ${w.is_enabled ? 'badge-ok' : 'badge-warn'}`}>
                    {w.is_enabled ? 'Active' : 'Paused'}
                  </span>
                </div>
                <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                  Trigger: {w.trigger_type} · {w.actions.length} action(s)
                </div>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                <button type="button" className="btn btn-sm" disabled={!w.is_enabled} onClick={() => runWf(w.id)}>
                  <Play size={14} /> Run
                </button>
                <button type="button" className="btn btn-sm" onClick={() => toggleEnabled(w)}>
                  {w.is_enabled ? <Pause size={14} /> : <Play size={14} />} {w.is_enabled ? 'Pause' : 'Resume'}
                </button>
                <button type="button" className="btn btn-sm" onClick={() => toggleHistory(w.id)}>
                  <History size={14} /> History
                </button>
                <button type="button" className="btn btn-sm" onClick={() => deleteWf(w.id)}>
                  <Trash2 size={14} /> Delete
                </button>
              </div>
            </div>

            {openHistoryId === w.id && (
              <div style={{ borderTop: '1px solid var(--border)', paddingTop: 10, display: 'grid', gap: 6 }}>
                {(historyByWf[w.id] || []).length === 0 ? (
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>No executions recorded yet.</div>
                ) : (
                  (historyByWf[w.id] || []).map((h) => (
                    <div key={h.id} style={{ padding: 8, background: 'var(--elevated)', borderRadius: 6, fontSize: '0.82rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                        <span className="mono">{h.status}</span>
                        <span style={{ color: 'var(--text-muted)' }}>{new Date(h.created_at).toLocaleString()}</span>
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        {h.logs.map((lg, i) => (
                          <span key={i} className="badge mono">
                            #{lg.step} {lg.action}: {lg.status}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

/* ---------- 10. Kairo Browser Captures & Bookmarks ---------- */

export const BrowserCapturesPage: React.FC = () => {
  const [tab, setTab] = useState<'captures' | 'bookmarks'>('captures');
  const [captures, setCaptures] = useState<{ id: string; title: string; url: string; selected_text: string }[]>([]);
  const [bookmarks, setBookmarks] = useState<{ id: string; title: string; url: string; folder: string }[]>([]);
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [snippet, setSnippet] = useState('');
  const [saveToKnowledge, setSaveToKnowledge] = useState(false);
  const [bmTitle, setBmTitle] = useState('');
  const [bmUrl, setBmUrl] = useState('');
  const [bmFolder, setBmFolder] = useState('General');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [caps, bms] = await Promise.all([
      apiFetch<typeof captures>('/browser/captures'),
      apiFetch<typeof bookmarks>('/browser/bookmarks'),
    ]);
    setCaptures(caps);
    setBookmarks(bms);
  }, []);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const addCapture = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/browser/captures', {
        method: 'POST',
        body: JSON.stringify({ title, url, selected_text: snippet, save_to_knowledge: saveToKnowledge }),
      });
      setTitle('');
      setUrl('');
      setSnippet('');
      setSaveToKnowledge(false);
      setNotice('Capture saved (marked untrusted external web content).');
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to save capture');
    }
  };

  const toNote = async (id: string) => {
    setError(null);
    const res = await apiFetch<{ note_id: string; title: string }>(`/browser/captures/${id}/to-note`, {
      method: 'POST',
    });
    setNotice(`Created note: ${res.title}`);
  };

  const toKnowledge = async (id: string) => {
    setError(null);
    const res = await apiFetch<{ title: string; deduplicated: boolean }>(`/browser/captures/${id}/to-knowledge`, {
      method: 'POST',
    });
    setNotice(
      res.deduplicated
        ? `Already in Knowledge Library (deduplicated): ${res.title}`
        : `Saved to Knowledge Library as unverified web source: ${res.title}`,
    );
  };

  const removeCapture = async (id: string) => {
    await apiFetch(`/browser/captures/${id}`, { method: 'DELETE' });
    await load();
  };

  const addBookmark = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/browser/bookmarks', {
        method: 'POST',
        body: JSON.stringify({ title: bmTitle, url: bmUrl, folder: bmFolder || 'General' }),
      });
      setBmTitle('');
      setBmUrl('');
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to save bookmark');
    }
  };

  const removeBookmark = async (id: string) => {
    await apiFetch(`/browser/bookmarks/${id}`, { method: 'DELETE' });
    await load();
  };

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
        <div>
          <h1 style={{ margin: '0 0 4px', fontSize: '1.6rem' }}>Kairo Browser Captures</h1>
          <div style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
            Full Android WebView browser lives in Android/. Captures synced here are treated as untrusted external web content.
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            className={`btn btn-sm ${tab === 'captures' ? 'btn-primary' : ''}`}
            onClick={() => setTab('captures')}
          >
            Captures ({captures.length})
          </button>
          <button
            type="button"
            className={`btn btn-sm ${tab === 'bookmarks' ? 'btn-primary' : ''}`}
            onClick={() => setTab('bookmarks')}
          >
            <Bookmark size={14} /> Bookmarks ({bookmarks.length})
          </button>
        </div>
      </div>

      {notice && <div className="badge badge-ok">{notice}</div>}
      {error && (
        <div style={{ color: 'var(--danger)', display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.88rem' }}>
          <ShieldAlert size={15} /> {error}
        </div>
      )}

      {tab === 'captures' ? (
        <>
          <form onSubmit={addCapture} className="card" style={{ display: 'grid', gap: 8 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <input className="input" style={{ flex: '1 1 200px' }} placeholder="Page title" required value={title} onChange={(e) => setTitle(e.target.value)} />
              <input className="input" style={{ flex: '1 1 240px' }} placeholder="https://example.com" required value={url} onChange={(e) => setUrl(e.target.value)} />
            </div>
            <textarea className="textarea" rows={2} placeholder="Captured excerpt..." value={snippet} onChange={(e) => setSnippet(e.target.value)} />
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.85rem' }}>
              <input type="checkbox" checked={saveToKnowledge} onChange={(e) => setSaveToKnowledge(e.target.checked)} />
              Also save to Knowledge Library (marked unverified web source)
            </label>
            <div>
              <button type="submit" className="btn btn-primary btn-sm">Save Web Capture</button>
            </div>
          </form>
          <div className="grid-2">
            {captures.map((c) => (
              <div key={c.id} className="card" style={{ display: 'grid', gap: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <strong>{c.title}</strong>
                  <span className="badge badge-warn">Untrusted Web</span>
                </div>
                <div className="mono" style={{ fontSize: '0.78rem', color: 'var(--text-muted)', wordBreak: 'break-all' }}>{c.url}</div>
                {c.selected_text && <div style={{ fontSize: '0.88rem' }}>{c.selected_text}</div>}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  <button type="button" className="btn btn-sm" onClick={() => toNote(c.id)}>
                    <FileText size={14} /> Save to Note
                  </button>
                  <button type="button" className="btn btn-sm" onClick={() => toKnowledge(c.id)}>
                    <Database size={14} /> To Knowledge
                  </button>
                  <button type="button" className="btn btn-sm" onClick={() => removeCapture(c.id)}>
                    <Trash2 size={14} /> Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      ) : (
        <>
          <form onSubmit={addBookmark} className="card" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <input className="input" style={{ flex: '1 1 180px' }} placeholder="Bookmark title" required value={bmTitle} onChange={(e) => setBmTitle(e.target.value)} />
            <input className="input" style={{ flex: '1 1 220px' }} placeholder="https://example.com" required value={bmUrl} onChange={(e) => setBmUrl(e.target.value)} />
            <input className="input" style={{ width: 140 }} placeholder="Folder" value={bmFolder} onChange={(e) => setBmFolder(e.target.value)} />
            <button type="submit" className="btn btn-primary btn-sm">Add Bookmark</button>
          </form>
          <div className="grid-2">
            {bookmarks.map((b) => (
              <div key={b.id} className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <strong>{b.title}</strong>
                    <span className="badge">{b.folder}</span>
                  </div>
                  <div className="mono" style={{ fontSize: '0.78rem', color: 'var(--text-muted)', wordBreak: 'break-all' }}>{b.url}</div>
                </div>
                <button type="button" className="btn btn-sm" onClick={() => removeBookmark(b.id)}>
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
};

/* ---------- 11. Video Intelligence ---------- */

export const VideoIntelligencePage: React.FC = () => {
  const [items, setItems] = useState<
    {
      id: string;
      title: string;
      source_url?: string | null;
      summary_text: string;
      chapters: { timestamp: string; topic: string }[];
      flashcards: { question: string; answer: string; timestamp?: string }[];
    }[]
  >([]);
  const [title, setTitle] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [transcript, setTranscript] = useState('');
  const [flipped, setFlipped] = useState<Record<string, boolean>>({});
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setItems(await apiFetch('/video/analyses'));
  }, []);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const analyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || transcript.trim().length < 10) return;
    await apiFetch('/video/analyses', {
      method: 'POST',
      body: JSON.stringify({
        title,
        source_url: sourceUrl.trim() || null,
        transcript_text: transcript,
      }),
    });
    setTitle('');
    setSourceUrl('');
    setTranscript('');
    await load();
  };

  const saveToNote = async (id: string) => {
    const res = await apiFetch<{ title: string }>(`/video/analyses/${id}/to-note`, { method: 'POST' });
    setNotice(`Saved video study note: ${res.title}`);
  };

  const removeItem = async (id: string) => {
    await apiFetch(`/video/analyses/${id}`, { method: 'DELETE' });
    await load();
  };

  const toggleCard = (key: string) => {
    setFlipped((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <h1 style={{ margin: 0, fontSize: '1.6rem' }}>Video Intelligence</h1>
      <form onSubmit={analyze} className="card" style={{ display: 'grid', gap: 10 }}>
        <div className="grid-2">
          <input className="input" placeholder="Lecture or video title..." required value={title} onChange={(e) => setTitle(e.target.value)} />
          <input className="input" placeholder="Optional source URL (https://...)" value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} />
        </div>
        <textarea
          className="textarea"
          rows={4}
          required
          placeholder="Paste available transcript (lines like '00:00 Introduction to Systems' generate timestamped chapters)..."
          value={transcript}
          onChange={(e) => setTranscript(e.target.value)}
        />
        <div>
          <button type="submit" className="btn btn-primary btn-sm">Generate Chapters & Flashcards</button>
        </div>
      </form>
      {notice && <div className="badge badge-ok">{notice}</div>}
      {items.map((item) => (
        <div key={item.id} className="card" style={{ display: 'grid', gap: 10 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <div>
              <strong>{item.title}</strong>
              {item.source_url && (
                <div className="mono" style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{item.source_url}</div>
              )}
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button type="button" className="btn btn-sm" onClick={() => saveToNote(item.id)}>
                <FileText size={14} /> Save to Note
              </button>
              <button type="button" className="btn btn-sm" onClick={() => removeItem(item.id)}>
                <Trash2 size={14} /> Delete
              </button>
            </div>
          </div>
          <div style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>{item.summary_text}</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {item.chapters.map((ch, idx) => (
              <span key={idx} className="badge">
                {ch.timestamp} · {ch.topic}
              </span>
            ))}
          </div>
          {item.flashcards.length > 0 && (
            <div style={{ display: 'grid', gap: 6 }}>
              <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                Study Flashcards (click to reveal answer)
              </div>
              <div className="grid-2">
                {item.flashcards.map((fc, idx) => {
                  const key = `${item.id}-${idx}`;
                  const isOpen = !!flipped[key];
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => toggleCard(key)}
                      style={{
                        textAlign: 'left',
                        padding: 10,
                        borderRadius: 6,
                        border: '1px solid var(--border)',
                        background: isOpen ? 'var(--elevated)' : 'transparent',
                        color: 'var(--text-primary)',
                        cursor: 'pointer',
                      }}
                    >
                      <div style={{ fontSize: '0.74rem', color: 'var(--accent)', marginBottom: 4 }}>
                        {isOpen ? 'ANSWER' : 'QUESTION'}{fc.timestamp ? ` · ${fc.timestamp}` : ''}
                      </div>
                      <div style={{ fontSize: '0.86rem' }}>{isOpen ? fc.answer : fc.question}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
};

/* ---------- 12. Productivity Analytics ---------- */

interface TrendPoint {
  date: string;
  events_count: number;
  focus_minutes: number;
  ai_tokens: number;
  ai_requests: number;
}

export const AnalyticsPage: React.FC = () => {
  const [measured, setMeasured] = useState<Record<string, number> | null>(null);
  const [trends, setTrends] = useState<TrendPoint[]>([]);
  const [seconds, setSeconds] = useState(0);
  const [running, setRunning] = useState(false);

  const load = useCallback(async () => {
    const [summary, trendRes] = await Promise.all([
      apiFetch<{ measured: Record<string, number> }>('/analytics/summary'),
      apiFetch<{ series: TrendPoint[] }>('/analytics/trends?days=7'),
    ]);
    setMeasured(summary.measured);
    setTrends(trendRes.series);
  }, []);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [running]);

  const logSession = async () => {
    setRunning(false);
    const duration = Math.max(60, seconds);
    await apiFetch('/analytics/focus-sessions', {
      method: 'POST',
      body: JSON.stringify({ duration_seconds: duration }),
    });
    setSeconds(0);
    await load();
  };

  const maxEvents = Math.max(1, ...trends.map((t) => t.events_count));

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      <div>
        <h1 style={{ margin: '0 0 4px', fontSize: '1.6rem' }}>Productivity Analytics</h1>
        <div style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
          Measured metrics from actual database records and logged focus sessions only.
        </div>
      </div>

      <div className="card" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
        <div>
          <div style={{ fontWeight: 600 }}>Focus Timer</div>
          <div className="mono" style={{ fontSize: '1.6rem' }}>
            {String(Math.floor(seconds / 60)).padStart(2, '0')}:{String(seconds % 60).padStart(2, '0')}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="btn btn-sm" onClick={() => setRunning((r) => !r)}>
            {running ? 'Pause' : 'Start Focus'}
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={logSession}>
            Record Session (min 60s)
          </button>
        </div>
      </div>

      {measured && (
        <div className="grid-3">
          {Object.entries(measured).map(([k, v]) => (
            <div key={k} className="card">
              <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>{k.replaceAll('_', ' ')}</div>
              <div style={{ fontSize: '1.8rem', fontWeight: 700 }}>{v}</div>
            </div>
          ))}
        </div>
      )}

      <div className="card" style={{ display: 'grid', gap: 12 }}>
        <div>
          <h2 style={{ margin: '0 0 2px', fontSize: '1.08rem' }}>7-Day Measured Activity (UTC)</h2>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
            Strict aggregation of recorded UsageEvent rows — zero estimated or simulated data.
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 8, alignItems: 'end', minHeight: 140 }}>
          {trends.map((pt) => {
            const pct = pt.events_count === 0 ? 4 : Math.max(12, Math.round((pt.events_count / maxEvents) * 100));
            return (
              <div key={pt.date} style={{ display: 'grid', gap: 6, justifyItems: 'center' }}>
                <div className="mono" style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                  {pt.events_count}
                </div>
                <div
                  title={`${pt.date}: ${pt.events_count} events, ${pt.focus_minutes}m focus, ${pt.ai_tokens} AI tokens`}
                  style={{
                    width: '100%',
                    height: 96,
                    display: 'flex',
                    alignItems: 'flex-end',
                    background: 'var(--elevated)',
                    borderRadius: 6,
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      width: '100%',
                      height: `${pct}%`,
                      background: pt.events_count > 0 ? 'var(--accent)' : 'var(--border)',
                    }}
                  />
                </div>
                <div className="mono" style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                  {pt.date.slice(5)}
                </div>
                <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                  {pt.focus_minutes}m · {pt.ai_tokens}t
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

/* ---------- 13. AI Providers & Custom Key Manager ---------- */

interface ProviderRecord {
  id: string;
  display_name: string;
  provider_type: string;
  api_format: string;
  base_url: string;
  default_model_id: string;
  key_masked: string;
  capabilities: { vision?: boolean; streaming?: boolean; low_latency?: boolean };
  task_defaults: Record<string, string>;
  is_enabled: boolean;
  is_default: boolean;
  connection_status: string;
  last_error_sanitized?: string | null;
}

interface UsageRow {
  model_id: string;
  requests: number;
  tokens_recorded: number;
}

export const AIProvidersPage: React.FC = () => {
  const [providers, setProviders] = useState<ProviderRecord[]>([]);
  const [usage, setUsage] = useState<UsageRow[]>([]);
  const [modelsByProvider, setModelsByProvider] = useState<Record<string, string[]>>({});
  const [rotateKeyId, setRotateKeyId] = useState<string | null>(null);
  const [newKeyValue, setNewKeyValue] = useState('');

  const [displayName, setDisplayName] = useState('');
  const [providerType, setProviderType] = useState<'openai_compat' | 'anthropic_compat' | 'bedrock' | 'custom_http'>('openai_compat');
  const [baseUrl, setBaseUrl] = useState('https://api.openai.com/v1');
  const [modelId, setModelId] = useState('gpt-4o-mini');
  const [apiKey, setApiKey] = useState('');
  const [capVision, setCapVision] = useState(false);
  const [capStreaming, setCapStreaming] = useState(true);
  const [taskDefault, setTaskDefault] = useState('');
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [p, u] = await Promise.all([
      apiFetch<ProviderRecord[]>('/ai/providers'),
      apiFetch<UsageRow[]>('/ai/usage'),
    ]);
    setProviders(p);
    setUsage(u);
  }, []);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/ai/providers', {
        method: 'POST',
        body: JSON.stringify({
          display_name: displayName,
          provider_type: providerType,
          api_format: providerType,
          base_url: baseUrl,
          default_model_id: modelId,
          api_key: apiKey || null,
          capabilities: { vision: capVision, streaming: capStreaming },
          task_defaults: taskDefault ? { [taskDefault]: modelId } : {},
          is_default: providers.length === 0,
        }),
      });
      setDisplayName('');
      setApiKey('');
      setTaskDefault('');
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to save provider');
    }
  };

  const testConn = async (id: string) => {
    await apiFetch(`/ai/providers/${id}/test`, { method: 'POST' });
    await load();
  };

  const fetchModels = async (id: string) => {
    const res = await apiFetch<{ models: string[] }>(`/ai/providers/${id}/models`);
    setModelsByProvider((prev) => ({ ...prev, [id]: res.models }));
  };

  const toggleEnabled = async (p: ProviderRecord) => {
    await apiFetch(`/ai/providers/${p.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ is_enabled: !p.is_enabled }),
    });
    await load();
  };

  const setDefault = async (id: string) => {
    await apiFetch(`/ai/providers/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ is_default: true }),
    });
    await load();
  };

  const saveRotatedKey = async (id: string) => {
    if (!newKeyValue.trim()) return;
    await apiFetch(`/ai/providers/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ api_key: newKeyValue.trim() }),
    });
    setRotateKeyId(null);
    setNewKeyValue('');
    await load();
  };

  const removeConn = async (id: string) => {
    await apiFetch(`/ai/providers/${id}`, { method: 'DELETE' });
    await load();
  };

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      <div>
        <h1 style={{ margin: '0 0 4px', fontSize: '1.6rem' }}>AI Providers & Key Vault</h1>
        <div style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
          Keys are Fernet-encrypted on the backend, masked after saving, and never sent to browser JS.
        </div>
      </div>

      <form onSubmit={handleAdd} className="card" style={{ display: 'grid', gap: 10 }}>
        <div className="grid-2">
          <input className="input" placeholder="Provider display name" required value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
          <select className="select" value={providerType} onChange={(e) => setProviderType(e.target.value as typeof providerType)}>
            <option value="openai_compat">OpenAI-compatible</option>
            <option value="anthropic_compat">Anthropic-compatible</option>
            <option value="bedrock">Amazon Bedrock (IAM/STS)</option>
            <option value="custom_http">Custom HTTPS API</option>
          </select>
        </div>
        <div className="grid-2">
          <input className="input" placeholder="https://api.openai.com/v1" required value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} />
          <input className="input" placeholder="Model ID (e.g. gpt-4o-mini)" required value={modelId} onChange={(e) => setModelId(e.target.value)} />
        </div>
        <div className="grid-2">
          <input className="input" type="password" placeholder="API Key (optional for unconfigured draft)" value={apiKey} onChange={(e) => setApiKey(e.target.value)} />
          <select className="select" value={taskDefault} onChange={(e) => setTaskDefault(e.target.value)}>
            <option value="">No task-specific default</option>
            <option value="coding">Default for coding</option>
            <option value="research">Default for research</option>
            <option value="summarization">Default for summarization</option>
          </select>
        </div>
        <div style={{ display: 'flex', gap: 16, fontSize: '0.86rem' }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <input type="checkbox" checked={capStreaming} onChange={(e) => setCapStreaming(e.target.checked)} />
            Supports streaming
          </label>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <input type="checkbox" checked={capVision} onChange={(e) => setCapVision(e.target.checked)} />
            Supports vision
          </label>
        </div>
        {error && (
          <div style={{ color: 'var(--danger)', display: 'flex', alignItems: 'center', gap: 6 }}>
            <ShieldAlert size={15} /> {error}
          </div>
        )}
        <div>
          <button type="submit" className="btn btn-primary btn-sm">Save Encrypted Provider</button>
        </div>
      </form>

      <div style={{ display: 'grid', gap: 10 }}>
        {providers.map((p) => (
          <div key={p.id} className="card" style={{ display: 'grid', gap: 8 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                <strong>{p.display_name}</strong>
                <span className="badge">{p.provider_type}</span>
                {p.is_default && <span className="badge badge-accent">Default</span>}
                {!p.is_enabled && <span className="badge badge-warn">Disabled</span>}
              </div>
              <span
                className={`badge ${
                  p.connection_status === 'connected'
                    ? 'badge-ok'
                    : p.connection_status === 'error'
                      ? 'badge-warn'
                      : ''
                }`}
              >
                {p.connection_status}
              </span>
            </div>
            <div className="mono" style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              {p.base_url} · model: {p.default_model_id} · key: {p.key_masked}
            </div>
            {p.last_error_sanitized && (
              <div style={{ color: 'var(--danger)', fontSize: '0.84rem' }}>{p.last_error_sanitized}</div>
            )}
            {modelsByProvider[p.id] && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {modelsByProvider[p.id].slice(0, 12).map((m) => (
                  <span key={m} className="badge mono">{m}</span>
                ))}
              </div>
            )}
            {rotateKeyId === p.id && (
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  className="input"
                  type="password"
                  placeholder="Enter replacement API key..."
                  value={newKeyValue}
                  onChange={(e) => setNewKeyValue(e.target.value)}
                />
                <button type="button" className="btn btn-primary btn-sm" onClick={() => saveRotatedKey(p.id)}>
                  Replace Key
                </button>
              </div>
            )}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <button type="button" className="btn btn-sm" onClick={() => testConn(p.id)}>
                <RefreshCw size={14} /> Test Connection
              </button>
              <button type="button" className="btn btn-sm" onClick={() => fetchModels(p.id)}>
                Fetch Models
              </button>
              <button type="button" className="btn btn-sm" onClick={() => toggleEnabled(p)}>
                {p.is_enabled ? 'Disable' : 'Enable'}
              </button>
              {!p.is_default && (
                <button type="button" className="btn btn-sm" onClick={() => setDefault(p.id)}>
                  Set Default
                </button>
              )}
              <button type="button" className="btn btn-sm" onClick={() => setRotateKeyId(rotateKeyId === p.id ? null : p.id)}>
                Rotate Key
              </button>
              <button type="button" className="btn btn-sm" onClick={() => removeConn(p.id)}>
                <Trash2 size={14} /> Delete
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="card" style={{ display: 'grid', gap: 8 }}>
        <h2 style={{ margin: 0, fontSize: '1.08rem' }}>Measured AI Usage Breakdown</h2>
        {usage.length === 0 ? (
          <div style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>No recorded AI completions yet.</div>
        ) : (
          <div style={{ display: 'grid', gap: 6 }}>
            {usage.map((u) => (
              <div
                key={u.model_id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  padding: '8px 10px',
                  borderRadius: 6,
                  background: 'var(--elevated)',
                  fontSize: '0.88rem',
                }}
              >
                <span className="mono">{u.model_id}</span>
                <span>{u.requests} requests · {u.tokens_recorded} recorded tokens</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

/* ---------- 14. Settings & Account ---------- */

export const SettingsPage: React.FC = () => {
  const { user, refreshProfile } = useAuth();
  const { theme, setTheme } = useTheme();
  const [fullName, setFullName] = useState(user?.full_name || '');
  const [focusProfile, setFocusProfile] = useState(user?.focus_profile || 'Personal');
  const [sessions, setSessions] = useState<{ id: string; platform: string; device_name: string; is_current: boolean; revoked_at?: string | null }[]>([]);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<typeof sessions>('/auth/sessions').then(setSessions).catch(() => {});
  }, []);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/auth/me', {
      method: 'PATCH',
      body: JSON.stringify({ full_name: fullName, focus_profile: focusProfile, theme_preference: theme }),
    });
    await refreshProfile();
    setMsg('Settings saved');
  };

  const downloadExport = async () => {
    const data = await apiFetch<unknown>('/account/export');
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'kairoos-workspace-export.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div style={{ display: 'grid', gap: 18, maxWidth: 760 }}>
      <h1 style={{ margin: 0, fontSize: '1.6rem' }}>Account & Settings</h1>

      <form onSubmit={saveProfile} className="card" style={{ display: 'grid', gap: 12 }}>
        <label style={{ display: 'grid', gap: 6, fontSize: '0.88rem' }}>
          Full name
          <input className="input" value={fullName} onChange={(e) => setFullName(e.target.value)} />
        </label>
        <div className="grid-2">
          <label style={{ display: 'grid', gap: 6, fontSize: '0.88rem' }}>
            Focus profile
            <select className="select" value={focusProfile} onChange={(e) => setFocusProfile(e.target.value)}>
              {['Study', 'Development', 'Company Work', 'Research', 'Content Creation', 'Personal'].map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </label>
          <label style={{ display: 'grid', gap: 6, fontSize: '0.88rem' }}>
            Theme
            <select className="select" value={theme} onChange={(e) => setTheme(e.target.value as 'dark' | 'light')}>
              <option value="dark">Dark (#101010)</option>
              <option value="light">Light (#FFFCFA)</option>
            </select>
          </label>
        </div>
        {msg && <div style={{ color: 'var(--success)', fontSize: '0.86rem' }}>{msg}</div>}
        <div style={{ display: 'flex', gap: 10 }}>
          <button type="submit" className="btn btn-primary btn-sm">Save Preferences</button>
          <button type="button" className="btn btn-sm" onClick={downloadExport}>Export Workspace JSON</button>
        </div>
      </form>

      <div className="card" style={{ display: 'grid', gap: 8 }}>
        <h2 style={{ margin: 0, fontSize: '1.08rem' }}>Active & Past Sessions</h2>
        {sessions.map((s) => (
          <div key={s.id} style={{ display: 'flex', justifyContent: 'space-between', padding: 8, background: 'var(--elevated)', borderRadius: 6 }}>
            <span>
              {s.device_name} ({s.platform}) {s.is_current ? '· Current' : ''}
            </span>
            <span className="badge">{s.revoked_at ? 'Revoked' : 'Active'}</span>
          </div>
        ))}
      </div>
    </div>
  );
};
