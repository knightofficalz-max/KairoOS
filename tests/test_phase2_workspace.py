"""Phase 2 Core Workspace tests: note productivity, subtasks, goal planning, sync, activity, and notifications."""

from __future__ import annotations


def _register(client, email: str):
    resp = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "full_name": "Phase2 Tester",
            "password": "StrongPassword!123",
        },
    )
    assert resp.status_code == 201
    return resp.json()


def test_notes_duplicate_trash_restore_filters_and_ai_actions(client):
    user = _register(client, "notes-p2@kairoos.dev")
    headers = {"Authorization": f"Bearer {user['access_token']}"}

    nb = client.post(
        "/api/v1/notebooks",
        headers=headers,
        json={"name": "Architecture", "description": "System notes"},
    )
    assert nb.status_code == 201
    nb_id = nb.json()["id"]

    note = client.post(
        "/api/v1/notes",
        headers=headers,
        json={
            "title": "Sprint Plan",
            "content_markdown": "# Goals\n- [ ] Build offline queue\n- [ ] Verify sync conflicts",
            "notebook_id": nb_id,
            "is_pinned": True,
        },
    ).json()

    # Duplicate note
    dup = client.post(f"/api/v1/notes/{note['id']}/duplicate", headers=headers)
    assert dup.status_code == 201
    dup_id = dup.json()["id"]
    assert dup.json()["title"] == "Sprint Plan (Copy)"

    # AI action: extract tasks and create them
    ai_act = client.post(
        f"/api/v1/notes/{note['id']}/ai-action",
        headers=headers,
        json={"action": "extract_tasks", "create_tasks": True},
    )
    assert ai_act.status_code == 200
    assert len(ai_act.json()["created_task_ids"]) >= 2

    # Pinned filter
    pinned = client.get("/api/v1/notes?pinned=true", headers=headers).json()
    assert len(pinned) == 1
    assert pinned[0]["id"] == note["id"]

    # Delete -> Trash -> Restore
    client.delete(f"/api/v1/notes/{dup_id}", headers=headers)
    trashed = client.get("/api/v1/notes?trash=true", headers=headers).json()
    assert any(n["id"] == dup_id for n in trashed)

    restored = client.post(f"/api/v1/notes/{dup_id}/restore-trash", headers=headers)
    assert restored.status_code == 200
    active_notes = client.get("/api/v1/notes", headers=headers).json()
    assert any(n["id"] == dup_id for n in active_notes)


def test_projects_goal_breakdown_subtasks_task_sync_and_notifications(client):
    user = _register(client, "tasks-p2@kairoos.dev")
    headers = {"Authorization": f"Bearer {user['access_token']}"}

    proj = client.post(
        "/api/v1/projects",
        headers=headers,
        json={"name": "KairoOS Phase 2"},
    ).json()

    upd_proj = client.patch(
        f"/api/v1/projects/{proj['id']}",
        headers=headers,
        json={"status": "in_progress", "description": "Core workspace sprint"},
    )
    assert upd_proj.status_code == 200
    assert upd_proj.json()["status"] == "in_progress"

    # Break goal into tasks
    broken = client.post(
        f"/api/v1/projects/{proj['id']}/break-goal",
        headers=headers,
        json={"goal": "Design sync, build UI, write tests", "create_tasks": True},
    )
    assert broken.status_code == 200
    created_tasks = broken.json()["created_tasks"]
    assert len(created_tasks) >= 3
    task_id = created_tasks[0]["id"]

    # Subtask add & toggle
    added_sub = client.post(
        f"/api/v1/tasks/{task_id}/subtasks",
        headers=headers,
        json={"title": "Verify edge case", "is_done": False},
    )
    assert added_sub.status_code == 201
    sub_id = added_sub.json()["subtasks"][0]["id"]

    toggled = client.patch(
        f"/api/v1/subtasks/{sub_id}",
        headers=headers,
        json={"is_done": True},
    )
    assert toggled.status_code == 200
    assert toggled.json()["is_done"] is True

    # Task sync conflict check
    sync_task = client.post(
        "/api/v1/sync/push-tasks",
        headers=headers,
        json=[{"id": task_id, "title": "Stale edit", "base_revision": 1}],
    )
    assert sync_task.status_code == 200
    assert len(sync_task.json()["conflicts"]) == 1

    # Note sync conflict creates notification
    note = client.post(
        "/api/v1/notes",
        headers=headers,
        json={"title": "Conflict Note", "content_markdown": "v1"},
    ).json()
    client.patch(
        f"/api/v1/notes/{note['id']}",
        headers=headers,
        json={"content_markdown": "v2"},
    )
    client.post(
        "/api/v1/sync/push-notes",
        headers=headers,
        json=[
            {
                "id": note["id"],
                "title": "Conflict Note",
                "content_markdown": "offline stale",
                "base_revision": 1,
            }
        ],
    )
    notifs = client.get("/api/v1/notifications", headers=headers).json()
    assert len(notifs) >= 1
    assert "conflict" in notifs[0]["title"].lower()

    mark = client.post(f"/api/v1/notifications/{notifs[0]['id']}/read", headers=headers)
    assert mark.status_code == 200
    assert mark.json()["is_read"] is True

    act = client.get("/api/v1/activity/recent", headers=headers)
    assert act.status_code == 200
    assert len(act.json()) >= 1
