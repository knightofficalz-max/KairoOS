"""End-to-end API, security, isolation, sync, and workflow tests for KairoOS."""

from __future__ import annotations

import io
from backend.app.core.security import decrypt_secret, encrypt_secret, validate_outbound_url


def _register(client, email: str, name: str = "Ada Lovelace", platform: str = "web"):
    resp = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "full_name": name,
            "password": "StrongPassword!123",
            "platform": platform,
            "device_name": "Pytest Client",
        },
    )
    assert resp.status_code == 201, resp.text
    return resp.json()


def test_health_endpoint(client):
    resp = client.get("/api/v1/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok"
    assert body["database"] == "ok"
    assert body["storage"] == "ok"


def test_auth_refresh_rotation_and_logout_revocation(client):
    reg = _register(client, "auth-user@kairoos.dev")
    headers = {"Authorization": f"Bearer {reg['access_token']}"}

    me = client.get("/api/v1/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["email"] == "auth-user@kairoos.dev"

    # Refresh rotates token and invalidates old refresh token
    ref = client.post("/api/v1/auth/refresh", json={"refresh_token": reg["refresh_token"]})
    assert ref.status_code == 200
    new_bundle = ref.json()
    assert new_bundle["refresh_token"] != reg["refresh_token"]

    reuse_old = client.post("/api/v1/auth/refresh", json={"refresh_token": reg["refresh_token"]})
    assert reuse_old.status_code == 401

    # Logout revokes current session
    new_headers = {"Authorization": f"Bearer {new_bundle['access_token']}"}
    out = client.post("/api/v1/auth/logout", headers=new_headers)
    assert out.status_code == 200

    after_logout = client.get("/api/v1/auth/me", headers=new_headers)
    assert after_logout.status_code == 401


def test_workspace_isolation_between_users(client):
    user_a = _register(client, "alice@kairoos.dev", "Alice")
    user_b = _register(client, "bob@kairoos.dev", "Bob")

    headers_a = {"Authorization": f"Bearer {user_a['access_token']}"}
    headers_b = {"Authorization": f"Bearer {user_b['access_token']}"}

    note_res = client.post(
        "/api/v1/notes",
        headers=headers_a,
        json={"title": "Alice Secret Architecture", "content_markdown": "Confidential notes"},
    )
    assert note_res.status_code == 201
    note_id = note_res.json()["id"]

    # Bob cannot read Alice's note even directly or via X-Workspace-Id override
    assert client.get(f"/api/v1/notes/{note_id}", headers=headers_b).status_code == 404
    assert (
        client.get(
            "/api/v1/notes",
            headers={**headers_b, "X-Workspace-Id": user_a["workspace"]["id"]},
        ).status_code
        == 403
    )


def test_security_encryption_and_ssrf_blocking(client):
    secret = "sk-live-super-secret-value-9999"
    cipher = encrypt_secret(secret)
    assert secret not in cipher
    assert decrypt_secret(cipher) == secret

    # SSRF validation checks
    for bad_url in [
        "http://127.0.0.1:8080/v1",
        "https://localhost/v1",
        "https://169.254.169.254/latest/meta-data",
        "https://10.0.0.5/v1",
        "ftp://api.openai.com/v1",
    ]:
        try:
            validate_outbound_url(bad_url, allow_http_in_dev=True)
            raise AssertionError(f"Expected SSRF rejection for {bad_url}")
        except ValueError:
            pass

    user = _register(client, "provider@kairoos.dev")
    headers = {"Authorization": f"Bearer {user['access_token']}"}

    # Blocked SSRF URL at API boundary
    bad_resp = client.post(
        "/api/v1/ai/providers",
        headers=headers,
        json={
            "display_name": "Evil Internal",
            "provider_type": "openai_compat",
            "api_format": "openai_compat",
            "base_url": "https://169.254.169.254/latest",
            "default_model_id": "gpt-test",
            "api_key": secret,
        },
    )
    assert bad_resp.status_code == 422

    # Valid external provider masks key and never returns plaintext
    good_resp = client.post(
        "/api/v1/ai/providers",
        headers=headers,
        json={
            "display_name": "OpenAI Custom",
            "provider_type": "openai_compat",
            "api_format": "openai_compat",
            "base_url": "https://api.openai.com/v1",
            "default_model_id": "gpt-4o-mini",
            "api_key": secret,
            "is_default": True,
        },
    )
    assert good_resp.status_code == 201
    data = good_resp.json()
    assert secret not in str(data)
    assert data["key_masked"] == "sk-••••9999"
    assert data["has_key"] is True


def test_notes_versioning_and_sync_conflict_detection(client):
    user = _register(client, "sync@kairoos.dev")
    headers = {"Authorization": f"Bearer {user['access_token']}"}

    created = client.post(
        "/api/v1/notes",
        headers=headers,
        json={"title": "Sync Spec", "content_markdown": "v1 body"},
    ).json()
    note_id = created["id"]
    assert created["sync_revision"] == 1

    updated = client.patch(
        f"/api/v1/notes/{note_id}",
        headers=headers,
        json={"content_markdown": "v2 body", "expected_revision": 1},
    )
    assert updated.status_code == 200
    assert updated.json()["sync_revision"] == 2
    assert updated.json()["version"] == 2

    # Stale client push must produce explicit conflict instead of silent overwrite
    sync_res = client.post(
        "/api/v1/sync/push-notes",
        headers=headers,
        json=[
            {
                "id": note_id,
                "title": "Sync Spec",
                "content_markdown": "stale offline edit",
                "base_revision": 1,
            }
        ],
    )
    assert sync_res.status_code == 200
    sync_body = sync_res.json()
    assert len(sync_body["conflicts"]) == 1
    assert sync_body["conflicts"][0]["server_revision"] == 2

    # Restore v1
    restored = client.post(f"/api/v1/notes/{note_id}/restore/1", headers=headers)
    assert restored.status_code == 200
    assert restored.json()["content_markdown"] == "v1 body"
    assert restored.json()["version"] == 3


def test_projects_tasks_documents_research_knowledge_agents_automations_and_analytics(client):
    user = _register(client, "workflow@kairoos.dev")
    headers = {"Authorization": f"Bearer {user['access_token']}"}

    # Project & Task
    proj = client.post(
        "/api/v1/projects", headers=headers, json={"name": "KairoOS Release"}
    ).json()
    task = client.post(
        "/api/v1/tasks",
        headers=headers,
        json={
            "title": "Verify end-to-end API",
            "project_id": proj["id"],
            "priority": "high",
            "subtasks": [{"title": "Run pytest", "is_done": True}],
        },
    ).json()
    done = client.patch(
        f"/api/v1/tasks/{task['id']}", headers=headers, json={"status": "done"}
    )
    assert done.status_code == 200
    assert done.json()["completed_at"] is not None

    # Document upload & annotation
    upload = client.post(
        "/api/v1/documents/upload",
        headers=headers,
        files={"file": ("architecture.md", io.BytesIO(b"# KairoOS\nModular AI OS."), "text/markdown")},
    )
    assert upload.status_code == 201
    doc_id = upload.json()["id"]
    ann = client.post(
        f"/api/v1/documents/{doc_id}/annotations",
        headers=headers,
        json={"page_number": 1, "highlight_text": "Modular AI OS", "kind": "highlight"},
    )
    assert ann.status_code == 201

    # Research project + source + evidence
    rp = client.post(
        "/api/v1/research",
        headers=headers,
        json={"title": "Local-first Sync", "question": "How to avoid data loss?"},
    ).json()
    src = client.post(
        f"/api/v1/research/{rp['id']}/sources",
        headers=headers,
        json={
            "source_type": "document",
            "title": "architecture.md",
            "document_id": doc_id,
            "extracted_content": "Modular AI OS.",
        },
    ).json()
    ev = client.post(
        f"/api/v1/research/{rp['id']}/evidence",
        headers=headers,
        json={
            "source_id": src["id"],
            "claim": "KairoOS uses modular architecture.",
            "quote": "Modular AI OS.",
            "page_reference": "p. 1",
            "verification_status": "sourced_fact",
        },
    )
    assert ev.status_code == 201

    # Knowledge duplicate prevention
    k1 = client.post(
        "/api/v1/knowledge",
        headers=headers,
        json={"title": "Sync Rule", "content_text": "Never overwrite newer server edits."},
    )
    assert k1.status_code == 201
    k2 = client.post(
        "/api/v1/knowledge",
        headers=headers,
        json={"title": "Sync Rule Copy", "content_text": "Never overwrite newer server edits."},
    )
    assert k2.status_code == 409

    # Agents: built-in seeded, write-capable requires approval
    agents = client.get("/api/v1/agents", headers=headers).json()
    assert len(agents) >= 12
    planning = next(a for a in agents if a["agent_type"] == "Planning")
    exec_wait = client.post(
        f"/api/v1/agents/{planning['id']}/execute",
        headers=headers,
        json={"goal": "Plan sprint tasks", "require_approval_for_writes": True},
    ).json()
    assert exec_wait["status"] == "waiting_approval"
    approved = client.post(
        f"/api/v1/agents/executions/{exec_wait['id']}/approve", headers=headers
    )
    assert approved.status_code == 200
    assert approved.json()["status"] == "completed"

    # Automation create + run
    wf = client.post(
        "/api/v1/automations",
        headers=headers,
        json={
            "name": "Daily Summary Note",
            "trigger_type": "manual",
            "actions": [{"type": "create_note", "title": "Automated Summary", "content": "OK"}],
        },
    ).json()
    run = client.post(f"/api/v1/automations/{wf['id']}/run", headers=headers)
    assert run.status_code == 200
    assert run.json()["status"] == "completed"

    # Analytics reflects actual recorded counts
    analytics = client.get("/api/v1/analytics/summary", headers=headers).json()["measured"]
    assert analytics["tasks_completed"] == 1
    assert analytics["documents_count"] == 1
    assert analytics["notes_count"] >= 1

    # Export data
    export = client.get("/api/v1/account/export", headers=headers)
    assert export.status_code == 200
    assert len(export.json()["documents"]) == 1

    # Delete user-owned document
    del_doc = client.delete(f"/api/v1/documents/{doc_id}", headers=headers)
    assert del_doc.status_code == 200
