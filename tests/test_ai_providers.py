"""Tests for AI provider adapters, connection tests, strict routing, and secret redaction."""

from __future__ import annotations

import json
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer


class _MockOpenAIHandler(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path == "/v1/models":
            auth = self.headers.get("Authorization", "")
            if auth != "Bearer sk-valid-test-token-1234":
                self.send_response(401)
                self.end_headers()
                return
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(json.dumps({"data": [{"id": "gpt-test-1"}]}).encode("utf-8"))
            return
        self.send_response(404)
        self.end_headers()

    def do_POST(self):
        if self.path == "/v1/chat/completions":
            length = int(self.headers.get("Content-Length", "0"))
            body = json.loads(self.rfile.read(length).decode("utf-8"))
            user_prompt = body["messages"][-1]["content"]
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(
                json.dumps(
                    {
                        "model": body["model"],
                        "choices": [{"message": {"content": f"Echo: {user_prompt}"}}],
                        "usage": {"prompt_tokens": 12, "completion_tokens": 8},
                    }
                ).encode("utf-8")
            )
            return
        self.send_response(404)
        self.end_headers()

    def log_message(self, format, *args):
        return


def test_ai_provider_test_chat_and_no_silent_fallback(client, monkeypatch):
    # Register user & create a note for explicit context attachment
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "email": "ai-tester@kairoos.dev",
            "full_name": "AI Tester",
            "password": "StrongPassword!123",
        },
    ).json()
    headers = {"Authorization": f"Bearer {reg['access_token']}"}

    note = client.post(
        "/api/v1/notes",
        headers=headers,
        json={"title": "Project Brief", "content_markdown": "KairoOS ships Web + Android."},
    ).json()

    # Start local HTTP server and bypass SSRF localhost check strictly in this unit test via monkeypatch
    server = HTTPServer(("127.0.0.1", 0), _MockOpenAIHandler)
    port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()

    try:
        import backend.app.api.routes.ai as ai_route
        import backend.app.services.ai_providers as ai_svc

        monkeypatch.setattr(ai_route, "validate_outbound_url", lambda u, allow_http_in_dev=True: u)
        monkeypatch.setattr(ai_svc, "validate_outbound_url", lambda u, allow_http_in_dev=True: u)

        prov = client.post(
            "/api/v1/ai/providers",
            headers=headers,
            json={
                "display_name": "Local Mock OpenAI",
                "provider_type": "openai_compat",
                "api_format": "openai_compat",
                "base_url": f"http://127.0.0.1:{port}/v1",
                "default_model_id": "gpt-test-1",
                "api_key": "sk-valid-test-token-1234",
                "is_default": True,
            },
        ).json()

        test_res = client.post(f"/api/v1/ai/providers/{prov['id']}/test", headers=headers)
        assert test_res.status_code == 200
        assert test_res.json()["test_result"]["ok"] is True
        assert "gpt-test-1" in test_res.json()["test_result"]["models"]

        conv = client.post(
            "/api/v1/ai/conversations",
            headers=headers,
            json={"title": "Test Chat", "provider_id": prov["id"]},
        ).json()

        msg_res = client.post(
            f"/api/v1/ai/conversations/{conv['id']}/messages",
            headers=headers,
            json={
                "content": "Summarize the brief",
                "context_refs": [{"kind": "note", "id": note["id"]}],
            },
        )
        assert msg_res.status_code == 200
        body = msg_res.json()
        assert body["assistant_message"]["content"] == "Echo: Summarize the brief"
        assert body["privacy_disclosure"]["provider_name"] == "Local Mock OpenAI"
        assert body["privacy_disclosure"]["attached_sources"][0]["title"] == "Project Brief"

        # Disable provider -> must fail instead of silently falling back
        client.patch(
            f"/api/v1/ai/providers/{prov['id']}",
            headers=headers,
            json={"is_enabled": False},
        )
        disabled_msg = client.post(
            f"/api/v1/ai/conversations/{conv['id']}/messages",
            headers=headers,
            json={"content": "Should fail"},
        )
        assert disabled_msg.status_code == 400
    finally:
        server.shutdown()
        server.server_close()
