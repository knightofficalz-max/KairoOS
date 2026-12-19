"""Phase 5 Multi-Agent Center tests: tool registry, custom builder, handoffs, cancel, retry, and audit logs."""

from __future__ import annotations


def _reg(client, email: str):
    resp = client.post(
        "/api/v1/auth/register",
        json={"email": email, "full_name": "Phase5 Tester", "password": "StrongPassword!123"},
    )
    assert resp.status_code == 201
    return resp.json()


def test_agent_tools_custom_builder_handoff_lifecycle_and_audit(client):
    user = _reg(client, "agents-p5@kairoos.dev")
    headers = {"Authorization": f"Bearer {user['access_token']}"}

    # Tool registry
    tools = client.get("/api/v1/agents/tools", headers=headers)
    assert tools.status_code == 200
    assert any(t["id"] == "search_notes" and t["access"] == "read" for t in tools.json())
    assert any(t["id"] == "propose_tasks" and t["access"] == "write" for t in tools.json())

    # Seed note for real tool read
    client.post("/api/v1/notes", headers=headers, json={"title": "Agent Test Note", "content_markdown": "Hello agent"})

    # Built-in agents cannot be deleted
    builtins = client.get("/api/v1/agents", headers=headers).json()
    builtin_id = builtins[0]["id"]
    assert client.delete(f"/api/v1/agents/{builtin_id}", headers=headers).status_code == 400

    # Create custom read-only agent & custom write-capable agent
    custom_ro = client.post(
        "/api/v1/agents",
        headers=headers,
        json={
            "name": "Notes Summarizer",
            "agent_type": "Custom",
            "description": "Reads notes and tasks",
            "instructions": "Summarize cleanly.",
            "tools": ["search_notes", "read_tasks"],
            "allow_write": False,
            "max_steps": 6,
        },
    ).json()
    custom_rw = client.post(
        "/api/v1/agents",
        headers=headers,
        json={
            "name": "Task Drafter",
            "agent_type": "Custom",
            "description": "Drafts tasks with approval",
            "instructions": "Require approval.",
            "tools": ["propose_tasks"],
            "allow_write": True,
            "max_steps": 4,
        },
    ).json()

    # Disable then reject execute, re-enable
    client.patch(f"/api/v1/agents/{custom_ro['id']}", headers=headers, json={"is_enabled": False})
    disabled_exec = client.post(
        f"/api/v1/agents/{custom_ro['id']}/execute",
        headers=headers,
        json={"goal": "Should fail"},
    )
    assert disabled_exec.status_code == 400
    client.patch(f"/api/v1/agents/{custom_ro['id']}", headers=headers, json={"is_enabled": True})

    # Handoff from read-only -> write-capable (pauses at approval!)
    handoff = client.post(
        "/api/v1/agents/handoff",
        headers=headers,
        json={
            "source_agent_id": custom_ro["id"],
            "target_agent_id": custom_rw["id"],
            "goal": "Inspect notes and propose tasks",
        },
    )
    assert handoff.status_code == 200
    first = handoff.json()["first_execution"]
    second = handoff.json()["second_execution"]
    assert first["status"] == "completed"
    assert any(s["action"] == "tool:search_notes" for s in first["steps"])
    assert "Agent Test Note" in first["output_text"]
    assert second["status"] == "waiting_approval"

    # Cancel then retry
    cancelled = client.post(f"/api/v1/agents/executions/{second['id']}/cancel", headers=headers)
    assert cancelled.status_code == 200
    assert cancelled.json()["status"] == "cancelled"

    retried = client.post(f"/api/v1/agents/executions/{first['id']}/retry", headers=headers)
    assert retried.status_code == 200
    assert retried.json()["status"] == "completed"

    # Audit logs recorded
    logs = client.get("/api/v1/agents/audit-logs", headers=headers).json()
    actions = {l["action"] for l in logs}
    assert "agent.created" in actions
    assert "agent.handoff" in actions
    assert "agent.cancelled" in actions

    # Delete custom agent
    assert client.delete(f"/api/v1/agents/{custom_rw['id']}", headers=headers).status_code == 200
