"""Phase 6 Advanced Modules tests: automations, browser captures/bookmarks, video intelligence, and analytics trends."""

from __future__ import annotations


def _reg(client, email: str):
    resp = client.post(
        "/api/v1/auth/register",
        json={"email": email, "full_name": "Phase6 Tester", "password": "StrongPassword!123"},
    )
    assert resp.status_code == 201
    return resp.json()


def test_automations_templates_pause_resume_agent_action_and_delete(client):
    user = _reg(client, "auto-p6@kairoos.dev")
    headers = {"Authorization": f"Bearer {user['access_token']}"}

    # Templates endpoint returns built-in templates
    tpls = client.get("/api/v1/automations/templates", headers=headers)
    assert tpls.status_code == 200
    keys = {t["key"] for t in tpls.json()}
    assert {"weekly_research_summary", "daily_learning_report", "project_followup_tasks"} <= keys

    # Create workflow from weekly_research_summary (includes run_agent + create_note)
    tpl = next(t for t in tpls.json() if t["key"] == "weekly_research_summary")
    wf = client.post(
        "/api/v1/automations",
        headers=headers,
        json={
            "name": tpl["name"],
            "trigger_type": tpl["trigger_type"],
            "trigger_config": tpl["trigger_config"],
            "actions": tpl["actions"],
        },
    )
    assert wf.status_code == 201
    wf_id = wf.json()["id"]

    # Run executes agent + creates note
    run_res = client.post(f"/api/v1/automations/{wf_id}/run", headers=headers)
    assert run_res.status_code == 200
    logs = run_res.json()["logs"]
    assert any(l["action"] == "run_agent" for l in logs)
    assert any(l["action"] == "create_note" and l["status"] == "ok" for l in logs)

    # History contains the execution
    hist = client.get(f"/api/v1/automations/{wf_id}/history", headers=headers)
    assert hist.status_code == 200
    assert len(hist.json()) == 1

    # Pause blocks running
    paused = client.patch(f"/api/v1/automations/{wf_id}", headers=headers, json={"is_enabled": False})
    assert paused.status_code == 200
    assert paused.json()["is_enabled"] is False
    assert client.post(f"/api/v1/automations/{wf_id}/run", headers=headers).status_code == 400

    # Resume re-enables running
    resumed = client.patch(f"/api/v1/automations/{wf_id}", headers=headers, json={"is_enabled": True})
    assert resumed.status_code == 200
    assert resumed.json()["is_enabled"] is True
    assert client.post(f"/api/v1/automations/{wf_id}/run", headers=headers).status_code == 200

    # Delete removes workflow
    assert client.delete(f"/api/v1/automations/{wf_id}", headers=headers).status_code == 200
    assert all(w["id"] != wf_id for w in client.get("/api/v1/automations", headers=headers).json())


def test_browser_bookmarks_and_captures_conversions(client):
    user = _reg(client, "browser-p6@kairoos.dev")
    headers = {"Authorization": f"Bearer {user['access_token']}"}

    # Bookmark CRUD
    bm = client.post(
        "/api/v1/browser/bookmarks",
        headers=headers,
        json={"title": "Example Docs", "url": "https://example.com/docs", "folder": "Research"},
    )
    assert bm.status_code == 201
    bm_id = bm.json()["id"]
    assert any(b["id"] == bm_id for b in client.get("/api/v1/browser/bookmarks", headers=headers).json())
    assert client.delete(f"/api/v1/browser/bookmarks/{bm_id}", headers=headers).status_code == 200
    assert all(b["id"] != bm_id for b in client.get("/api/v1/browser/bookmarks", headers=headers).json())

    # Capture -> Note and Capture -> Knowledge (unverified + deduplicated)
    cap = client.post(
        "/api/v1/browser/captures",
        headers=headers,
        json={
            "title": "External Article",
            "url": "https://example.com/article",
            "selected_text": "Quoted web excerpt about distributed systems.",
            "save_to_knowledge": False,
        },
    )
    assert cap.status_code == 201
    cap_id = cap.json()["id"]
    assert cap.json()["trust_level"] == "untrusted_external_web"

    note_res = client.post(f"/api/v1/browser/captures/{cap_id}/to-note", headers=headers)
    assert note_res.status_code == 201
    assert note_res.json()["trust_level"] == "untrusted_external_web"

    ki_first = client.post(f"/api/v1/browser/captures/{cap_id}/to-knowledge", headers=headers)
    assert ki_first.status_code == 201
    assert ki_first.json()["source_kind"] == "browser_capture"
    assert ki_first.json()["is_verified_source"] is False
    assert ki_first.json()["deduplicated"] is False

    ki_second = client.post(f"/api/v1/browser/captures/{cap_id}/to-knowledge", headers=headers)
    assert ki_second.status_code == 201
    assert ki_second.json()["deduplicated"] is True
    assert ki_second.json()["knowledge_item_id"] == ki_first.json()["knowledge_item_id"]

    # Delete capture
    assert client.delete(f"/api/v1/browser/captures/{cap_id}", headers=headers).status_code == 200
    assert all(c["id"] != cap_id for c in client.get("/api/v1/browser/captures", headers=headers).json())


def test_video_to_note_delete_and_analytics_trends(client):
    user = _reg(client, "video-p6@kairoos.dev")
    headers = {"Authorization": f"Bearer {user['access_token']}"}

    # Create video analysis
    va = client.post(
        "/api/v1/video/analyses",
        headers=headers,
        json={
            "title": "Systems Lecture 1",
            "source_url": "https://example.com/lecture1",
            "transcript_text": "00:00 Introduction to local-first sync\n02:15 Conflict resolution strategies\n05:00 Summary and wrap-up",
        },
    )
    assert va.status_code == 201
    va_id = va.json()["id"]
    assert len(va.json()["chapters"]) == 3
    assert len(va.json()["flashcards"]) == 3

    # Convert to note
    note_res = client.post(f"/api/v1/video/analyses/{va_id}/to-note", headers=headers)
    assert note_res.status_code == 201
    assert "Video Notes: Systems Lecture 1" in note_res.json()["title"]

    # Delete analysis
    assert client.delete(f"/api/v1/video/analyses/{va_id}", headers=headers).status_code == 200
    assert all(v["id"] != va_id for v in client.get("/api/v1/video/analyses", headers=headers).json())

    # Analytics trends reflects strictly measured UsageEvent rows
    before = client.get("/api/v1/analytics/trends?days=7", headers=headers)
    assert before.status_code == 200
    assert len(before.json()["series"]) == 7
    assert sum(p["events_count"] for p in before.json()["series"]) == 0

    assert client.post("/api/v1/analytics/focus-sessions", headers=headers, json={"duration_seconds": 300}).status_code == 201
    after = client.get("/api/v1/analytics/trends?days=7", headers=headers).json()
    assert after["series"][-1]["events_count"] == 1
    assert after["series"][-1]["focus_minutes"] == 5
