"""Phase 3 AI Infrastructure tests: router, model discovery, streaming, regenerate/continue, prompts, export, usage, and Bedrock guard."""

from __future__ import annotations

import json
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer


class _StreamingMockOpenAI(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path == "/v1/models":
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(json.dumps({"data": [{"id": "model-chat"}, {"id": "model-code"}]}).encode())
            return
        self.send_response(404)
        self.end_headers()

    def do_POST(self):
        if self.path == "/v1/chat/completions":
            length = int(self.headers.get("Content-Length", "0"))
            body = json.loads(self.rfile.read(length).decode())
            if body.get("stream"):
                self.send_response(200)
                self.send_header("Content-Type", "text/event-stream")
                self.end_headers()
                for part in ["Hello ", "from ", "stream!"]:
                    chunk = json.dumps({"choices": [{"delta": {"content": part}}]})
                    self.wfile.write(f"data: {chunk}\n\n".encode())
                self.wfile.write(b"data: [DONE]\n\n")
                return
            last = body["messages"][-1]["content"]
            if isinstance(last, list):
                last = "multimodal-ok"
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(
                json.dumps(
                    {
                        "model": body["model"],
                        "choices": [{"message": {"content": f"Reply({body['model']}): {last}"}}],
                        "usage": {"prompt_tokens": 10, "completion_tokens": 5},
                    }
                ).encode()
            )
            return
        self.send_response(404)
        self.end_headers()

    def log_message(self, format, *args):
        return


def _reg(client, email: str):
    resp = client.post(
        "/api/v1/auth/register",
        json={"email": email, "full_name": "Phase3 Tester", "password": "StrongPassword!123"},
    )
    assert resp.status_code == 201
    return resp.json()


def test_bedrock_unconfigured_guard(client):
    user = _reg(client, "bedrock@kairoos.dev")
    headers = {"Authorization": f"Bearer {user['access_token']}"}
    prov = client.post(
        "/api/v1/ai/providers",
        headers=headers,
        json={
            "display_name": "AWS Bedrock",
            "provider_type": "bedrock",
            "api_format": "bedrock",
            "base_url": "https://bedrock-runtime.us-east-1.amazonaws.com",
            "default_model_id": "amazon.nova-lite-v1:0",
        },
    )
    assert prov.status_code == 201
    pid = prov.json()["id"]
    test = client.post(f"/api/v1/ai/providers/{pid}/test", headers=headers)
    assert test.status_code == 200
    assert test.json()["test_result"]["ok"] is False
    assert test.json()["test_result"]["status"] == "unconfigured"


def test_router_streaming_regenerate_continue_prompts_export_and_usage(client, monkeypatch):
    user = _reg(client, "p3-full@kairoos.dev")
    headers = {"Authorization": f"Bearer {user['access_token']}"}

    server = HTTPServer(("127.0.0.1", 0), _StreamingMockOpenAI)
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
                "display_name": "Router Provider",
                "provider_type": "openai_compat",
                "api_format": "openai_compat",
                "base_url": f"http://127.0.0.1:{port}/v1",
                "default_model_id": "model-chat",
                "api_key": "sk-router-test-5678",
                "capabilities": {"streaming": True, "vision": True},
                "task_defaults": {"coding": "model-code"},
                "is_default": True,
            },
        ).json()

        # Fetch models
        models = client.get(f"/api/v1/ai/providers/{prov['id']}/models", headers=headers)
        assert models.status_code == 200
        assert "model-code" in models.json()["models"]

        # Router preview uses task default for coding
        route = client.post(
            "/api/v1/ai/router/preview",
            headers=headers,
            json={"task_type": "coding", "requires_vision": True},
        )
        assert route.status_code == 200
        assert route.json()["model_id"] == "model-code"

        # Saved Prompts CRUD
        sp = client.post(
            "/api/v1/ai/prompts",
            headers=headers,
            json={"title": "Review PR", "category": "coding", "prompt_text": "Audit this diff."},
        )
        assert sp.status_code == 201
        sp_id = sp.json()["id"]
        assert len(client.get("/api/v1/ai/prompts", headers=headers).json()) == 1

        # Conversation create, stream, regenerate, continue, rename, export, archive
        conv = client.post(
            "/api/v1/ai/conversations",
            headers=headers,
            json={"title": "New Conversation"},
        ).json()
        cid = conv["id"]

        stream_resp = client.post(
            f"/api/v1/ai/conversations/{cid}/stream",
            headers=headers,
            json={"content": "Say hello", "task_type": "coding"},
        )
        assert stream_resp.status_code == 200
        assert "Hello " in stream_resp.text
        assert "stream!" in stream_resp.text
        assert '"done": true' in stream_resp.text

        regen = client.post(f"/api/v1/ai/conversations/{cid}/regenerate", headers=headers)
        assert regen.status_code == 200
        assert "Reply(model-code)" in regen.json()["assistant_message"]["content"]

        cont = client.post(f"/api/v1/ai/conversations/{cid}/continue", headers=headers)
        assert cont.status_code == 200
        assert "Continue." in cont.json()["assistant_message"]["content"]

        renamed = client.patch(
            f"/api/v1/ai/conversations/{cid}",
            headers=headers,
            json={"title": "Streaming Architecture"},
        )
        assert renamed.status_code == 200
        assert renamed.json()["title"] == "Streaming Architecture"

        search_hits = client.get("/api/v1/ai/conversations?q=Streaming", headers=headers).json()
        assert len(search_hits) == 1

        exported = client.get(f"/api/v1/ai/conversations/{cid}/export?format=markdown", headers=headers)
        assert exported.status_code == 200
        assert "# Streaming Architecture" in exported.json()["markdown"]

        usage = client.get("/api/v1/ai/usage", headers=headers).json()
        assert len(usage) >= 1

        client.patch(f"/api/v1/ai/conversations/{cid}", headers=headers, json={"is_archived": True})
        assert len(client.get("/api/v1/ai/conversations?archived=true", headers=headers).json()) == 1

        assert client.delete(f"/api/v1/ai/prompts/{sp_id}", headers=headers).status_code == 200
    finally:
        server.shutdown()
        server.server_close()
