"""AI Provider adapters, capability-aware AI router, SSRF-safe HTTP dispatch, model discovery, and streaming."""

from __future__ import annotations

import json
import os
import time
from dataclasses import dataclass
from typing import Any, AsyncIterator, Dict, List, Optional

import httpx

from ..core.config import get_settings
from ..core.security import decrypt_secret, validate_outbound_url
from ..db.models import AIProviderConnection


@dataclass(frozen=True)
class CompletionResult:
    content: str
    model_id: str
    prompt_tokens: Optional[int]
    completion_tokens: Optional[int]
    latency_ms: int


@dataclass(frozen=True)
class RoutingDecision:
    provider: AIProviderConnection
    model_id: str
    reason: str


def sanitize_provider_error(err: Exception, secret: Optional[str] = None) -> str:
    """Return a clean, user-safe error string with any credential redacted."""
    msg = str(err)
    if secret and len(secret) > 3:
        msg = msg.replace(secret, "[REDACTED]")
    return msg[:360]


def _bedrock_credentials_available() -> bool:
    """Check whether IAM role / STS / AWS credentials exist in environment."""
    return bool(
        os.getenv("AWS_CONTAINER_CREDENTIALS_RELATIVE_URI")
        or os.getenv("AWS_WEB_IDENTITY_TOKEN_FILE")
        or (os.getenv("AWS_ACCESS_KEY_ID") and os.getenv("AWS_SECRET_ACCESS_KEY"))
    )


def _build_headers(conn: AIProviderConnection, api_key: str) -> Dict[str, str]:
    headers: Dict[str, str] = {"Content-Type": "application/json"}
    try:
        custom = json.loads(conn.custom_headers_json or "{}")
        if isinstance(custom, dict):
            for k, v in custom.items():
                if isinstance(k, str) and isinstance(v, str):
                    headers[k] = v
    except json.JSONDecodeError:
        pass

    if conn.api_format == "anthropic_compat":
        headers["x-api-key"] = api_key
        headers.setdefault("anthropic-version", "2023-06-01")
    else:
        headers["Authorization"] = f"Bearer {api_key}"
    return headers


def _extract_api_key(conn: AIProviderConnection) -> str:
    if not conn.encrypted_api_key:
        raise ValueError("Provider connection is unconfigured (no credential saved)")
    return decrypt_secret(conn.encrypted_api_key)


def select_routed_provider(
    providers: List[AIProviderConnection],
    explicit_provider_id: Optional[str] = None,
    explicit_model_id: Optional[str] = None,
    task_type: str = "chat",
    requires_vision: bool = False,
    requires_streaming: bool = False,
    min_context_tokens: int = 0,
    prefer_low_latency: bool = False,
) -> RoutingDecision:
    """Route an AI request strictly according to user preference and declared capabilities.

    Never silently switches away from an explicitly chosen provider.
    """
    if explicit_provider_id:
        match = next((p for p in providers if p.id == explicit_provider_id), None)
        if not match:
            raise ValueError("Selected AI provider not found in workspace")
        if not match.is_enabled:
            raise ValueError(
                f"Selected provider '{match.display_name}' is disabled; refusing silent fallback."
            )
        caps = json.loads(match.capabilities_json or "{}")
        if requires_vision and caps.get("vision") is False:
            raise ValueError(
                f"Selected provider '{match.display_name}' does not declare vision support."
            )
        model = explicit_model_id or match.default_model_id
        return RoutingDecision(
            provider=match,
            model_id=model,
            reason=f"Explicit user/conversation selection ({match.display_name})",
        )

    enabled = [p for p in providers if p.is_enabled]
    if not enabled:
        raise ValueError("No enabled AI provider is configured for this workspace.")

    # 1. Check per-task defaults first
    for p in enabled:
        task_defaults = json.loads(p.task_defaults_json or "{}")
        if task_type in task_defaults:
            caps = json.loads(p.capabilities_json or "{}")
            if requires_vision and not caps.get("vision", False):
                continue
            model = explicit_model_id or str(task_defaults[task_type] or p.default_model_id)
            return RoutingDecision(
                provider=p,
                model_id=model,
                reason=f"Task default for '{task_type}' ({p.display_name})",
            )

    # 2. Score candidates by capability match, context window, default flag, and preference
    compatible: List[tuple[int, AIProviderConnection]] = []
    for p in enabled:
        caps = json.loads(p.capabilities_json or "{}")
        if requires_vision and not caps.get("vision", False):
            continue
        if requires_streaming and caps.get("streaming") is False:
            continue
        ctx_len = int(caps.get("context_length", 128000) or 128000)
        if min_context_tokens and ctx_len < min_context_tokens:
            continue

        score = 0
        if p.is_default:
            score += 50
        if p.connection_status == "connected":
            score += 20
        if prefer_low_latency and caps.get("low_latency"):
            score += 15
        if task_type in (caps.get("tasks") or []):
            score += 15
        compatible.append((score, p))

    if not compatible:
        raise ValueError(
            f"No enabled AI provider satisfies requirements (task={task_type}, vision={requires_vision}, min_context={min_context_tokens})."
        )

    compatible.sort(key=lambda item: item[0], reverse=True)
    chosen = compatible[0][1]
    model = explicit_model_id or chosen.default_model_id
    return RoutingDecision(
        provider=chosen,
        model_id=model,
        reason=f"Capability-matched workspace route ({chosen.display_name} for {task_type})",
    )


async def test_provider_connection(conn: AIProviderConnection) -> Dict[str, Any]:
    """Run a real connectivity test against the configured provider without fabricating success."""
    if conn.provider_type == "bedrock":
        if not _bedrock_credentials_available():
            return {
                "ok": False,
                "status": "unconfigured",
                "models": [],
                "error": "Amazon Bedrock requires AWS IAM role or temporary STS credentials in runtime environment.",
            }
        try:
            import boto3  # type: ignore

            client = boto3.client("bedrock", region_name=os.getenv("AWS_REGION", "us-east-1"))
            resp = client.list_foundation_models()
            models = [m["modelId"] for m in resp.get("modelSummaries", [])[:50]]
            return {"ok": True, "status": "connected", "models": models, "error": None}
        except Exception as exc:
            return {"ok": False, "status": "error", "models": [], "error": sanitize_provider_error(exc)}

    try:
        validate_outbound_url(conn.base_url, allow_http_in_dev=True)
        api_key = _extract_api_key(conn)
    except ValueError as exc:
        return {"ok": False, "status": "error", "models": [], "error": str(exc)}

    headers = _build_headers(conn, api_key)
    timeout = get_settings().outbound_timeout_seconds
    base = conn.base_url.rstrip("/")

    start = time.monotonic()
    try:
        async with httpx.AsyncClient(timeout=timeout, follow_redirects=False) as client:
            if conn.api_format in {"anthropic_compat", "openai_compat"}:
                resp = await client.get(f"{base}/models", headers=headers)
            else:
                resp = await client.get(base, headers=headers)

        latency_ms = int((time.monotonic() - start) * 1000)
        if resp.status_code >= 400:
            return {
                "ok": False,
                "status": "error",
                "latency_ms": latency_ms,
                "models": [],
                "error": f"Provider returned HTTP {resp.status_code}",
            }

        models: List[str] = []
        try:
            body = resp.json()
            if isinstance(body, dict) and isinstance(body.get("data"), list):
                models = [m.get("id") for m in body["data"] if isinstance(m, dict) and m.get("id")]
        except Exception:
            pass

        return {
            "ok": True,
            "status": "connected",
            "latency_ms": latency_ms,
            "models": models[:50],
            "error": None,
        }
    except Exception as exc:
        return {
            "ok": False,
            "status": "error",
            "models": [],
            "error": sanitize_provider_error(exc, api_key),
        }


async def generate_completion(
    conn: AIProviderConnection,
    messages: List[Dict[str, Any]],
    model_id: Optional[str] = None,
) -> CompletionResult:
    """Execute a real non-streaming completion against the explicitly selected provider."""
    if not conn.is_enabled:
        raise ValueError("Selected AI provider connection is disabled")
    if conn.provider_type == "bedrock":
        if not _bedrock_credentials_available():
            raise ValueError(
                "Amazon Bedrock adapter is unconfigured in this runtime (no AWS IAM/STS credentials)."
            )
        try:
            import boto3  # type: ignore

            start = time.monotonic()
            runtime = boto3.client("bedrock-runtime", region_name=os.getenv("AWS_REGION", "us-east-1"))
            target_model = model_id or conn.default_model_id
            converse_msgs = [
                {"role": m["role"], "content": [{"text": str(m["content"])}]}
                for m in messages
                if m["role"] in {"user", "assistant"}
            ]
            system_prompts = [
                {"text": str(m["content"])} for m in messages if m["role"] == "system"
            ]
            kwargs: Dict[str, Any] = {"modelId": target_model, "messages": converse_msgs}
            if system_prompts:
                kwargs["system"] = system_prompts
            resp = runtime.converse(**kwargs)
            content_blocks = resp.get("output", {}).get("message", {}).get("content", [])
            text = "".join(b.get("text", "") for b in content_blocks)
            usage = resp.get("usage", {})
            return CompletionResult(
                content=text,
                model_id=target_model,
                prompt_tokens=usage.get("inputTokens"),
                completion_tokens=usage.get("outputTokens"),
                latency_ms=int((time.monotonic() - start) * 1000),
            )
        except Exception as exc:
            raise ValueError(sanitize_provider_error(exc)) from exc

    validate_outbound_url(conn.base_url, allow_http_in_dev=True)
    api_key = _extract_api_key(conn)
    headers = _build_headers(conn, api_key)
    target_model = model_id or conn.default_model_id
    base = conn.base_url.rstrip("/")
    timeout = get_settings().outbound_timeout_seconds

    start = time.monotonic()
    try:
        async with httpx.AsyncClient(timeout=timeout, follow_redirects=False) as client:
            if conn.api_format == "anthropic_compat":
                system_parts = [str(m["content"]) for m in messages if m["role"] == "system"]
                chat_msgs = [m for m in messages if m["role"] != "system"]
                payload: Dict[str, Any] = {
                    "model": target_model,
                    "max_tokens": 2048,
                    "messages": chat_msgs,
                }
                if system_parts:
                    payload["system"] = "\n\n".join(system_parts)
                resp = await client.post(f"{base}/messages", headers=headers, json=payload)
                resp.raise_for_status()
                data = resp.json()
                text = "".join(
                    block.get("text", "")
                    for block in data.get("content", [])
                    if isinstance(block, dict)
                )
                usage = data.get("usage") or {}
                return CompletionResult(
                    content=text,
                    model_id=target_model,
                    prompt_tokens=usage.get("input_tokens"),
                    completion_tokens=usage.get("output_tokens"),
                    latency_ms=int((time.monotonic() - start) * 1000),
                )

            payload = {
                "model": target_model,
                "messages": messages,
                "stream": False,
            }
            endpoint = f"{base}/chat/completions" if conn.api_format == "openai_compat" else base
            resp = await client.post(endpoint, headers=headers, json=payload)
            resp.raise_for_status()
            data = resp.json()
            choice = (data.get("choices") or [{}])[0]
            text = (choice.get("message") or {}).get("content", "")
            usage = data.get("usage") or {}
            return CompletionResult(
                content=text,
                model_id=data.get("model", target_model),
                prompt_tokens=usage.get("prompt_tokens"),
                completion_tokens=usage.get("completion_tokens"),
                latency_ms=int((time.monotonic() - start) * 1000),
            )
    except httpx.HTTPStatusError as exc:
        raise ValueError(f"Provider returned HTTP {exc.response.status_code}") from exc
    except Exception as exc:
        raise ValueError(sanitize_provider_error(exc, api_key)) from exc


async def stream_completion(
    conn: AIProviderConnection,
    messages: List[Dict[str, Any]],
    model_id: Optional[str] = None,
) -> AsyncIterator[str]:
    """Stream tokens via SSE from OpenAI-compatible or Anthropic-compatible providers."""
    if not conn.is_enabled:
        raise ValueError("Selected AI provider connection is disabled")
    if conn.provider_type == "bedrock":
        raise ValueError("Amazon Bedrock streaming requires configured AWS credentials and boto3.")

    validate_outbound_url(conn.base_url, allow_http_in_dev=True)
    api_key = _extract_api_key(conn)
    headers = _build_headers(conn, api_key)
    target_model = model_id or conn.default_model_id
    base = conn.base_url.rstrip("/")
    timeout = get_settings().outbound_timeout_seconds

    payload: Dict[str, Any] = {
        "model": target_model,
        "messages": [m for m in messages if m["role"] != "system"]
        if conn.api_format == "anthropic_compat"
        else messages,
        "stream": True,
    }
    if conn.api_format == "anthropic_compat":
        system_parts = [str(m["content"]) for m in messages if m["role"] == "system"]
        if system_parts:
            payload["system"] = "\n\n".join(system_parts)
        payload["max_tokens"] = 2048
        endpoint = f"{base}/messages"
    elif conn.api_format == "openai_compat":
        endpoint = f"{base}/chat/completions"
    else:
        endpoint = base

    async with httpx.AsyncClient(timeout=timeout, follow_redirects=False) as client:
        async with client.stream("POST", endpoint, headers=headers, json=payload) as resp:
            if resp.status_code >= 400:
                raise ValueError(f"Provider returned HTTP {resp.status_code}")
            async for line in resp.aiter_lines():
                if not line or not line.startswith("data:"):
                    continue
                raw = line[5:].strip()
                if raw == "[DONE]":
                    break
                try:
                    event = json.loads(raw)
                except json.JSONDecodeError:
                    continue
                if conn.api_format == "anthropic_compat":
                    if event.get("type") == "content_block_delta":
                        delta = event.get("delta") or {}
                        if delta.get("text"):
                            yield delta["text"]
                else:
                    choices = event.get("choices") or []
                    if choices:
                        delta = choices[0].get("delta") or {}
                        if delta.get("content"):
                            yield delta["content"]
