"""Phase 4 Knowledge & Research tests: doc search/compare/export/AI, research Q&A/contradictions/report, knowledge backlinks & embeddings."""

from __future__ import annotations

import io


def _reg(client, email: str):
    resp = client.post(
        "/api/v1/auth/register",
        json={"email": email, "full_name": "Phase4 Tester", "password": "StrongPassword!123"},
    )
    assert resp.status_code == 201
    return resp.json()


def test_document_search_ai_compare_and_export(client):
    user = _reg(client, "docs-p4@kairoos.dev")
    headers = {"Authorization": f"Bearer {user['access_token']}"}

    d1 = client.post(
        "/api/v1/documents/upload",
        headers=headers,
        files={"file": ("sync_design.md", io.BytesIO(b"# Sync\nConflict resolution prevents overwriting newer notes."), "text/markdown")},
    ).json()
    d2 = client.post(
        "/api/v1/documents/upload",
        headers=headers,
        files={"file": ("sync_notes.md", io.BytesIO(b"# Notes\nOffline queue syncs newer revisions cleanly."), "text/markdown")},
    ).json()

    # In-doc search
    found = client.get(f"/api/v1/documents/{d1['id']}/search?q=Conflict", headers=headers)
    assert found.status_code == 200
    assert found.json()["matches"][0]["page_number"] == 1

    # Grounded AI action (flashcards + ask)
    cards = client.post(
        f"/api/v1/documents/{d1['id']}/ai-action",
        headers=headers,
        json={"action": "flashcards"},
    )
    assert cards.status_code == 200
    assert "[p. 1]" in cards.json()["result_text"]

    ask = client.post(
        f"/api/v1/documents/{d1['id']}/ai-action",
        headers=headers,
        json={"action": "ask", "question": "What prevents overwriting notes?"},
    )
    assert ask.status_code == 200
    assert "Conflict resolution" in ask.json()["result_text"]

    # Compare documents
    cmp_res = client.post(
        "/api/v1/documents/compare",
        headers=headers,
        json={"doc_a_id": d1["id"], "doc_b_id": d2["id"]},
    )
    assert cmp_res.status_code == 200
    assert cmp_res.json()["similarity_score"] > 0

    # Annotation add, export, delete
    ann = client.post(
        f"/api/v1/documents/{d1['id']}/annotations",
        headers=headers,
        json={"page_number": 1, "highlight_text": "Conflict resolution", "kind": "highlight"},
    ).json()
    exp = client.get(f"/api/v1/documents/{d1['id']}/export", headers=headers)
    assert exp.status_code == 200
    assert "Conflict resolution" in exp.json()["markdown"]
    assert client.delete(f"/api/v1/documents/{d1['id']}/annotations/{ann['id']}", headers=headers).status_code == 200


def test_research_ask_contradictions_report_and_knowledge_backlinks(client):
    user = _reg(client, "research-p4@kairoos.dev")
    headers = {"Authorization": f"Bearer {user['access_token']}"}

    # Seed note & document for backlinks
    client.post(
        "/api/v1/notes",
        headers=headers,
        json={"title": "Vector Retrieval Guide", "content_markdown": "Cosine similarity retrieves relevant knowledge items."},
    )

    kb1 = client.post(
        "/api/v1/knowledge",
        headers=headers,
        json={
            "title": "Cosine Similarity",
            "content_text": "Cosine similarity measures overlap between normalized term vectors for retrieval.",
            "tags": ["search", "ml"],
            "scope": "workspace",
        },
    ).json()
    kb2 = client.post(
        "/api/v1/knowledge",
        headers=headers,
        json={
            "title": "Term Vector Ranking",
            "content_text": "Term vectors enable fast retrieval and similarity ranking across knowledge notes.",
            "tags": ["search"],
            "scope": "workspace",
        },
    ).json()

    related = client.get(f"/api/v1/knowledge/{kb1['id']}/related", headers=headers)
    assert related.status_code == 200
    assert any(k["id"] == kb2["id"] for k in related.json()["related_knowledge"])
    assert len(related.json()["backlink_notes"]) >= 1

    upd = client.patch(
        f"/api/v1/knowledge/{kb1['id']}",
        headers=headers,
        json={"is_verified_source": False},
    )
    assert upd.status_code == 200
    assert upd.json()["is_verified_source"] is False
    assert client.delete(f"/api/v1/knowledge/{kb2['id']}", headers=headers).status_code == 200

    # Research project
    rp = client.post(
        "/api/v1/research",
        headers=headers,
        json={"title": "Sync Consistency", "question": "Should offline edits overwrite server?"},
    ).json()
    src = client.post(
        f"/api/v1/research/{rp['id']}/sources",
        headers=headers,
        json={
            "source_type": "webpage",
            "title": "CRDT Spec",
            "source_url": "https://example.org/crdt",
            "extracted_content": "Conflict detection preserves newer revisions on the server.",
        },
    ).json()
    ev1 = client.post(
        f"/api/v1/research/{rp['id']}/evidence",
        headers=headers,
        json={
            "source_id": src["id"],
            "claim": "Offline edits overwrite server revisions directly.",
            "verification_status": "user_claim",
        },
    ).json()
    client.post(
        f"/api/v1/research/{rp['id']}/evidence",
        headers=headers,
        json={
            "source_id": src["id"],
            "claim": "Offline edits must not overwrite server revisions directly.",
            "page_reference": "p. 2",
            "verification_status": "sourced_fact",
        },
    )

    ask = client.post(
        f"/api/v1/research/{rp['id']}/ask",
        headers=headers,
        json={"question": "How are revisions preserved?"},
    )
    assert ask.status_code == 200
    assert "CRDT Spec" in ask.json()["answer"]
    assert ask.json()["citations"][0]["source_url"] == "https://example.org/crdt"

    cmp_claims = client.post(f"/api/v1/research/{rp['id']}/compare-claims", headers=headers)
    assert cmp_claims.status_code == 200
    assert len(cmp_claims.json()["potential_contradictions"]) == 1

    report = client.post(f"/api/v1/research/{rp['id']}/generate-report", headers=headers)
    assert report.status_code == 200
    assert "### Sourced Facts" in report.json()["report_markdown"]
    assert "https://example.org/crdt" in report.json()["report_markdown"]

    assert client.delete(f"/api/v1/research/{rp['id']}/evidence/{ev1['id']}", headers=headers).status_code == 200
