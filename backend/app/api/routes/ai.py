"""AI Providers, Encrypted Key Vault, Router, Conversations, Streaming, Prompts, and Usage routes."""

from __future__ import annotations

import json
import time
from typing import Any, Dict, List, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.orm import Session

from ..deps import AuthContext, get_current_context
from ...core.security import encrypt_secret, mask_secret, validate_outbound_url
from ...db.base import utc_now
from ...db.models import (
    AIProviderConnection,
    AuditLog,
    Conversation,
    Document,
    KnowledgeItem,
    Message,
    Note,
    ResearchProject,
    SavedPrompt,
    UsageEvent,
)
from ...db.session import get_db
from ...services.ai_providers import (
    generate_completion,
    select_routed_provider,
    stream_completion,
    test_provider_connection,
)

router = APIRouter(tags=["ai"])


class ProviderCreate(BaseModel):
    display_name: str = Field(min_length=2, max_length=120)
    provider_type: Literal["openai_compat", "anthropic_compat", "bedrock", "custom_http"]
    api_format: Literal["openai_compat", "anthropic_compat", "bedrock", "custom_http"]
    base_url: str = Field(min_length=8, max_length=500)
    default_model_id: str = Field(min_length=1, max_length=160)
    api_key: Optional[str] = Field(default=None, min_length=4, max_length=500)
    custom_headers: Dict[str, str] = Field(default_factory=dict)
    capabilities: Dict[str, Any] = Field(default_factory=dict)
    task_defaults: Dict[str, str] = Field(default_factory=dict)
    is_default: bool = False


class ProviderUpdate(BaseModel):
    display_name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    base_url: Optional[str] = Field(default=None, min_length=8, max_length=500)
    default_model_id: Optional[str] = Field(default=None, min_length=1, max_length=160)
    api_key: Optional[str] = Field(default=None, min_length=4, max_length=500)
    custom_headers: Optional[Dict[str, str]] = None
    capabilities: Optional[Dict[str, Any]] = None
    task_defaults: Optional[Dict[str, str]] = None
    is_enabled: Optional[bool] = None
    is_default: Optional[bool] = None


class RouterPreviewIn(BaseModel):
    provider_id: Optional[str] = None
    model_id: Optional[str] = None
    task_type: str = "chat"
    requires_vision: bool = False
    requires_streaming: bool = False
    min_context_tokens: int = 0
    prefer_low_latency: bool = False


class ConversationCreate(BaseModel):
    title: str = Field(default="New Conversation", min_length=1, max_length=200)
    provider_id: Optional[str] = None
    model_id: Optional[str] = None
    is_temporary: bool = False


class ConversationUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=200)
    provider_id: Optional[str] = None
    model_id: Optional[str] = None
    is_archived: Optional[bool] = None


class ContextAttachmentRef(BaseModel):
    kind: Literal["note", "document", "knowledge", "research"]
    id: str


class ChatAttachmentIn(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    mime_type: str = Field(default="text/plain", max_length=120)
    text_content: Optional[str] = None
    image_data_url: Optional[str] = None


class MessageCreate(BaseModel):
    content: str = Field(min_length=1, max_length=24000)
    provider_id: Optional[str] = None
    model_id: Optional[str] = None
    task_type: str = "chat"
    context_refs: List[ContextAttachmentRef] = Field(default_factory=list)
    attachments: List[ChatAttachmentIn] = Field(default_factory=list)


class SavedPromptCreate(BaseModel):
    title: str = Field(min_length=1, max_length=120)
    category: str = Field(default="general", max_length=48)
    prompt_text: str = Field(min_length=1, max_length=8000)


def _provider_out(p: AIProviderConnection) -> dict:
    return {
        "id": p.id,
        "workspace_id": p.workspace_id,
        "display_name": p.display_name,
        "provider_type": p.provider_type,
        "api_format": p.api_format,
        "base_url": p.base_url,
        "default_model_id": p.default_model_id,
        "key_masked": p.key_masked,
        "has_key": bool(p.encrypted_api_key),
        "custom_headers": json.loads(p.custom_headers_json or "{}"),
        "capabilities": json.loads(p.capabilities_json or "{}"),
        "task_defaults": json.loads(p.task_defaults_json or "{}"),
        "is_enabled": p.is_enabled,
        "is_default": p.is_default,
        "connection_status": p.connection_status,
        "last_tested_at": p.last_tested_at.isoformat() if p.last_tested_at else None,
        "last_error_sanitized": p.last_error_sanitized,
        "created_at": p.created_at.isoformat(),
    }


def _resolve_provider_strict(
    db: Session,
    workspace_id: str,
    explicit_provider_id: Optional[str],
    explicit_model_id: Optional[str] = None,
    task_type: str = "chat",
    requires_vision: bool = False,
):
    providers = (
        db.query(AIProviderConnection)
        .filter(AIProviderConnection.workspace_id == workspace_id)
        .all()
    )
    try:
        return select_routed_provider(
            providers,
            explicit_provider_id=explicit_provider_id,
            explicit_model_id=explicit_model_id,
            task_type=task_type,
            requires_vision=requires_vision,
        )
    except ValueError as exc:
        msg = str(exc)
        code = status.HTTP_404_NOT_FOUND if "not found" in msg.lower() else status.HTTP_400_BAD_REQUEST
        raise HTTPException(status_code=code, detail=msg) from exc


def _build_explicit_context(
    db: Session, workspace_id: str, refs: List[ContextAttachmentRef]
) -> tuple[str, List[dict]]:
    if not refs:
        return "", []
    blocks: List[str] = []
    disclosed: List[dict] = []
    for ref in refs:
        if ref.kind == "note":
            item = (
                db.query(Note)
                .filter(Note.id == ref.id, Note.workspace_id == workspace_id, Note.deleted_at.is_(None))
                .first()
            )
            if item:
                blocks.append(f"[Note: {item.title}]\n{item.content_markdown[:4000]}")
                disclosed.append({"kind": "note", "id": item.id, "title": item.title})
        elif ref.kind == "document":
            item = (
                db.query(Document)
                .filter(
                    Document.id == ref.id,
                    Document.workspace_id == workspace_id,
                    Document.deleted_at.is_(None),
                )
                .first()
            )
            if item:
                blocks.append(f"[Document: {item.title}]\n{item.extracted_text[:4000]}")
                disclosed.append({"kind": "document", "id": item.id, "title": item.title})
        elif ref.kind == "knowledge":
            item = (
                db.query(KnowledgeItem)
                .filter(
                    KnowledgeItem.id == ref.id,
                    KnowledgeItem.workspace_id == workspace_id,
                    KnowledgeItem.deleted_at.is_(None),
                )
                .first()
            )
            if item:
                blocks.append(f"[Knowledge: {item.title}]\n{item.content_text[:4000]}")
                disclosed.append({"kind": "knowledge", "id": item.id, "title": item.title})
        elif ref.kind == "research":
            item = (
                db.query(ResearchProject)
                .filter(
                    ResearchProject.id == ref.id,
                    ResearchProject.workspace_id == workspace_id,
                    ResearchProject.deleted_at.is_(None),
                )
                .first()
            )
            if item:
                blocks.append(f"[Research: {item.title}]\nQuestion: {item.question}")
                disclosed.append({"kind": "research", "id": item.id, "title": item.title})
    return "\n\n---\n\n".join(blocks), disclosed


def _format_user_content(
    text: str, attachments: List[ChatAttachmentIn], api_format: str
) -> Any:
    text_blocks = [text]
    image_urls: List[str] = []
    for att in attachments:
        if att.text_content:
            text_blocks.append(f"\n[Attached File: {att.name}]\n{att.text_content[:6000]}")
        if att.image_data_url and att.image_data_url.startswith("data:image/"):
            image_urls.append(att.image_data_url)

    combined_text = "\n".join(text_blocks)
    if not image_urls or api_format == "anthropic_compat":
        return combined_text

    parts: List[Dict[str, Any]] = [{"type": "text", "text": combined_text}]
    for url in image_urls[:3]:
        parts.append({"type": "image_url", "image_url": {"url": url}})
    return parts


# ---------- Provider Connections & Router ----------

@router.get("/ai/providers")
def list_providers(
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> list[dict]:
    rows = (
        db.query(AIProviderConnection)
        .filter(AIProviderConnection.workspace_id == ctx.workspace.id)
        .order_by(AIProviderConnection.is_default.desc(), AIProviderConnection.created_at.desc())
        .all()
    )
    return [_provider_out(p) for p in rows]


@router.post("/ai/providers", status_code=status.HTTP_201_CREATED)
def create_provider(
    payload: ProviderCreate,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    try:
        safe_url = validate_outbound_url(payload.base_url, allow_http_in_dev=True)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc

    if payload.is_default:
        db.query(AIProviderConnection).filter(
            AIProviderConnection.workspace_id == ctx.workspace.id
        ).update({"is_default": False})

    encrypted = encrypt_secret(payload.api_key) if payload.api_key else None
    masked = mask_secret(payload.api_key) if payload.api_key else "Unconfigured"
    initial_status = "configured_untested" if encrypted else "unconfigured"

    conn = AIProviderConnection(
        workspace_id=ctx.workspace.id,
        created_by=ctx.user.id,
        display_name=payload.display_name.strip(),
        provider_type=payload.provider_type,
        api_format=payload.api_format,
        base_url=safe_url,
        default_model_id=payload.default_model_id.strip(),
        encrypted_api_key=encrypted,
        key_masked=masked,
        custom_headers_json=json.dumps(payload.custom_headers),
        capabilities_json=json.dumps(payload.capabilities),
        task_defaults_json=json.dumps(payload.task_defaults),
        is_default=payload.is_default,
        connection_status=initial_status,
    )
    db.add(conn)
    db.add(
        AuditLog(
            workspace_id=ctx.workspace.id,
            actor_user_id=ctx.user.id,
            action="ai_provider.created",
            target_type="ai_provider",
            details_json=json.dumps({"display_name": conn.display_name, "type": conn.provider_type}),
        )
    )
    db.commit()
    db.refresh(conn)
    return _provider_out(conn)


@router.patch("/ai/providers/{provider_id}")
def update_provider(
    provider_id: str,
    payload: ProviderUpdate,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    conn = (
        db.query(AIProviderConnection)
        .filter(
            AIProviderConnection.id == provider_id,
            AIProviderConnection.workspace_id == ctx.workspace.id,
        )
        .first()
    )
    if not conn:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Provider not found")

    if payload.base_url is not None:
        try:
            conn.base_url = validate_outbound_url(payload.base_url, allow_http_in_dev=True)
        except ValueError as exc:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)
            ) from exc

    if payload.display_name is not None:
        conn.display_name = payload.display_name.strip()
    if payload.default_model_id is not None:
        conn.default_model_id = payload.default_model_id.strip()
    if payload.api_key is not None:
        conn.encrypted_api_key = encrypt_secret(payload.api_key)
        conn.key_masked = mask_secret(payload.api_key)
        conn.connection_status = "configured_untested"
    if payload.custom_headers is not None:
        conn.custom_headers_json = json.dumps(payload.custom_headers)
    if payload.capabilities is not None:
        conn.capabilities_json = json.dumps(payload.capabilities)
    if payload.task_defaults is not None:
        conn.task_defaults_json = json.dumps(payload.task_defaults)
    if payload.is_enabled is not None:
        conn.is_enabled = payload.is_enabled
    if payload.is_default is True:
        db.query(AIProviderConnection).filter(
            AIProviderConnection.workspace_id == ctx.workspace.id
        ).update({"is_default": False})
        conn.is_default = True
    elif payload.is_default is False:
        conn.is_default = False

    db.commit()
    db.refresh(conn)
    return _provider_out(conn)


@router.post("/ai/providers/{provider_id}/test")
async def test_provider(
    provider_id: str,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    conn = (
        db.query(AIProviderConnection)
        .filter(
            AIProviderConnection.id == provider_id,
            AIProviderConnection.workspace_id == ctx.workspace.id,
        )
        .first()
    )
    if not conn:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Provider not found")

    result = await test_provider_connection(conn)
    conn.connection_status = result["status"]
    conn.last_tested_at = utc_now()
    conn.last_error_sanitized = result.get("error")
    db.commit()
    db.refresh(conn)
    return {"provider": _provider_out(conn), "test_result": result}


@router.get("/ai/providers/{provider_id}/models")
async def fetch_models(
    provider_id: str,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    conn = (
        db.query(AIProviderConnection)
        .filter(
            AIProviderConnection.id == provider_id,
            AIProviderConnection.workspace_id == ctx.workspace.id,
        )
        .first()
    )
    if not conn:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Provider not found")
    res = await test_provider_connection(conn)
    return {
        "provider_id": conn.id,
        "ok": res["ok"],
        "models": res.get("models") or [conn.default_model_id],
        "error": res.get("error"),
    }


@router.delete("/ai/providers/{provider_id}")
def delete_provider(
    provider_id: str,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    conn = (
        db.query(AIProviderConnection)
        .filter(
            AIProviderConnection.id == provider_id,
            AIProviderConnection.workspace_id == ctx.workspace.id,
        )
        .first()
    )
    if not conn:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Provider not found")
    db.delete(conn)
    db.commit()
    return {"status": "deleted", "id": provider_id}


@router.post("/ai/router/preview")
def preview_route(
    payload: RouterPreviewIn,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    providers = (
        db.query(AIProviderConnection)
        .filter(AIProviderConnection.workspace_id == ctx.workspace.id)
        .all()
    )
    try:
        decision = select_routed_provider(
            providers,
            explicit_provider_id=payload.provider_id,
            explicit_model_id=payload.model_id,
            task_type=payload.task_type,
            requires_vision=payload.requires_vision,
            requires_streaming=payload.requires_streaming,
            min_context_tokens=payload.min_context_tokens,
            prefer_low_latency=payload.prefer_low_latency,
        )
        return {
            "provider_id": decision.provider.id,
            "provider_name": decision.provider.display_name,
            "model_id": decision.model_id,
            "reason": decision.reason,
        }
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


# ---------- Conversations & Messages ----------

@router.get("/ai/conversations")
def list_conversations(
    q: Optional[str] = Query(default=None),
    archived: bool = Query(default=False),
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> list[dict]:
    query = db.query(Conversation).filter(
        Conversation.workspace_id == ctx.workspace.id,
        Conversation.user_id == ctx.user.id,
        Conversation.deleted_at.is_(None),
        Conversation.is_archived == archived,
    )
    if q:
        query = query.filter(Conversation.title.ilike(f"%{q.strip()}%"))
    rows = query.order_by(Conversation.updated_at.desc()).all()
    return [
        {
            "id": c.id,
            "title": c.title,
            "provider_id": c.provider_id,
            "model_id": c.model_id,
            "is_temporary": c.is_temporary,
            "is_archived": c.is_archived,
            "created_at": c.created_at.isoformat(),
            "updated_at": c.updated_at.isoformat(),
        }
        for c in rows
    ]


@router.post("/ai/conversations", status_code=status.HTTP_201_CREATED)
def create_conversation(
    payload: ConversationCreate,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    conv = Conversation(
        workspace_id=ctx.workspace.id,
        user_id=ctx.user.id,
        title=payload.title.strip(),
        provider_id=payload.provider_id,
        model_id=payload.model_id,
        is_temporary=payload.is_temporary,
    )
    db.add(conv)
    db.commit()
    db.refresh(conv)
    return {
        "id": conv.id,
        "title": conv.title,
        "provider_id": conv.provider_id,
        "model_id": conv.model_id,
        "is_temporary": conv.is_temporary,
        "is_archived": conv.is_archived,
        "created_at": conv.created_at.isoformat(),
        "updated_at": conv.updated_at.isoformat(),
    }


@router.patch("/ai/conversations/{conversation_id}")
def update_conversation(
    conversation_id: str,
    payload: ConversationUpdate,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    conv = (
        db.query(Conversation)
        .filter(
            Conversation.id == conversation_id,
            Conversation.workspace_id == ctx.workspace.id,
            Conversation.deleted_at.is_(None),
        )
        .first()
    )
    if not conv:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found")
    if payload.title is not None:
        conv.title = payload.title.strip()
    if payload.provider_id is not None:
        conv.provider_id = payload.provider_id or None
    if payload.model_id is not None:
        conv.model_id = payload.model_id or None
    if payload.is_archived is not None:
        conv.is_archived = payload.is_archived
    db.commit()
    db.refresh(conv)
    return {
        "id": conv.id,
        "title": conv.title,
        "provider_id": conv.provider_id,
        "model_id": conv.model_id,
        "is_temporary": conv.is_temporary,
        "is_archived": conv.is_archived,
    }


@router.get("/ai/conversations/{conversation_id}/messages")
def list_messages(
    conversation_id: str,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> list[dict]:
    conv = (
        db.query(Conversation)
        .filter(
            Conversation.id == conversation_id,
            Conversation.workspace_id == ctx.workspace.id,
            Conversation.deleted_at.is_(None),
        )
        .first()
    )
    if not conv:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found")

    msgs = (
        db.query(Message)
        .filter(Message.conversation_id == conv.id)
        .order_by(Message.created_at.asc())
        .all()
    )
    return [
        {
            "id": m.id,
            "role": m.role,
            "content": m.content,
            "provider_id": m.provider_id,
            "model_id": m.model_id,
            "prompt_tokens": m.prompt_tokens,
            "completion_tokens": m.completion_tokens,
            "latency_ms": m.latency_ms,
            "attachments": json.loads(m.attachments_json or "[]"),
            "created_at": m.created_at.isoformat(),
        }
        for m in msgs
    ]


@router.get("/ai/conversations/{conversation_id}/export")
def export_conversation(
    conversation_id: str,
    format: Literal["json", "markdown"] = Query(default="markdown"),
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    conv = (
        db.query(Conversation)
        .filter(
            Conversation.id == conversation_id,
            Conversation.workspace_id == ctx.workspace.id,
            Conversation.deleted_at.is_(None),
        )
        .first()
    )
    if not conv:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found")
    msgs = (
        db.query(Message)
        .filter(Message.conversation_id == conv.id)
        .order_by(Message.created_at.asc())
        .all()
    )
    if format == "json":
        return {
            "id": conv.id,
            "title": conv.title,
            "messages": [
                {"role": m.role, "content": m.content, "model_id": m.model_id, "created_at": m.created_at.isoformat()}
                for m in msgs
            ],
        }
    lines = [f"# {conv.title}\n"]
    for m in msgs:
        speaker = "You" if m.role == "user" else f"KairoOS AI ({m.model_id or 'model'})"
        lines.append(f"## {speaker}\n\n{m.content}\n")
    return {"filename": f"{conv.title[:40]}.md", "markdown": "\n".join(lines)}


@router.post("/ai/conversations/{conversation_id}/messages")
async def send_message(
    conversation_id: str,
    payload: MessageCreate,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    conv = (
        db.query(Conversation)
        .filter(
            Conversation.id == conversation_id,
            Conversation.workspace_id == ctx.workspace.id,
            Conversation.deleted_at.is_(None),
        )
        .first()
    )
    if not conv:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found")

    has_images = any(bool(a.image_data_url) for a in payload.attachments)
    decision = _resolve_provider_strict(
        db,
        ctx.workspace.id,
        payload.provider_id or conv.provider_id,
        payload.model_id or conv.model_id,
        task_type=payload.task_type,
        requires_vision=has_images,
    )
    provider = decision.provider
    target_model = decision.model_id

    context_text, disclosed_sources = _build_explicit_context(
        db, ctx.workspace.id, payload.context_refs
    )

    att_meta = [{"name": a.name, "mime_type": a.mime_type} for a in payload.attachments]
    user_msg = Message(
        conversation_id=conv.id,
        role="user",
        content=payload.content,
        provider_id=provider.id,
        model_id=target_model,
        attachments_json=json.dumps(att_meta),
    )
    db.add(user_msg)
    db.flush()

    history_rows = (
        db.query(Message)
        .filter(Message.conversation_id == conv.id)
        .order_by(Message.created_at.asc())
        .all()
    )
    prompt_messages: List[Dict[str, Any]] = [
        {
            "role": "system",
            "content": "You are KairoOS AI. Answer accurately and cite any explicitly attached workspace context.",
        }
    ]
    if context_text:
        prompt_messages.append(
            {"role": "system", "content": f"Explicitly attached workspace context:\n\n{context_text}"}
        )
    for row in history_rows[:-1]:
        prompt_messages.append({"role": row.role, "content": row.content})
    prompt_messages.append(
        {
            "role": "user",
            "content": _format_user_content(payload.content, payload.attachments, provider.api_format),
        }
    )

    try:
        result = await generate_completion(provider, prompt_messages, target_model)
    except ValueError as exc:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc

    assistant_msg = Message(
        conversation_id=conv.id,
        role="assistant",
        content=result.content,
        provider_id=provider.id,
        model_id=result.model_id,
        prompt_tokens=result.prompt_tokens,
        completion_tokens=result.completion_tokens,
        latency_ms=result.latency_ms,
    )
    db.add(assistant_msg)

    if conv.title == "New Conversation":
        conv.title = payload.content.strip().splitlines()[0][:64] or "Conversation"
    conv.provider_id = provider.id
    conv.model_id = result.model_id

    total_tokens = (result.prompt_tokens or 0) + (result.completion_tokens or 0)
    db.add(
        UsageEvent(
            workspace_id=ctx.workspace.id,
            user_id=ctx.user.id,
            event_type="ai_completion",
            provider_id=provider.id,
            model_id=result.model_id,
            tokens_used=total_tokens,
            duration_seconds=max(1, (result.latency_ms or 0) // 1000),
            is_estimated=total_tokens == 0,
        )
    )
    db.commit()
    db.refresh(assistant_msg)

    return {
        "user_message": {"id": user_msg.id, "role": "user", "content": user_msg.content, "attachments": att_meta},
        "assistant_message": {
            "id": assistant_msg.id,
            "role": "assistant",
            "content": assistant_msg.content,
            "provider_id": assistant_msg.provider_id,
            "model_id": assistant_msg.model_id,
            "prompt_tokens": assistant_msg.prompt_tokens,
            "completion_tokens": assistant_msg.completion_tokens,
            "latency_ms": assistant_msg.latency_ms,
            "created_at": assistant_msg.created_at.isoformat(),
        },
        "privacy_disclosure": {
            "provider_name": provider.display_name,
            "model_id": result.model_id,
            "routing_reason": decision.reason,
            "attached_sources": disclosed_sources,
            "attached_files": [a["name"] for a in att_meta],
        },
    }


@router.post("/ai/conversations/{conversation_id}/regenerate")
async def regenerate_last_response(
    conversation_id: str,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    conv = (
        db.query(Conversation)
        .filter(
            Conversation.id == conversation_id,
            Conversation.workspace_id == ctx.workspace.id,
            Conversation.deleted_at.is_(None),
        )
        .first()
    )
    if not conv:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found")

    msgs = (
        db.query(Message)
        .filter(Message.conversation_id == conv.id)
        .order_by(Message.created_at.asc())
        .all()
    )
    if not msgs:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Conversation has no messages")

    if msgs[-1].role == "assistant":
        db.delete(msgs[-1])
        db.flush()
        msgs = msgs[:-1]

    if not msgs:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No user prompt to regenerate")

    decision = _resolve_provider_strict(db, ctx.workspace.id, conv.provider_id, conv.model_id)
    prompt_messages: List[Dict[str, Any]] = [{"role": "system", "content": "You are KairoOS AI."}] + [
        {"role": m.role, "content": m.content} for m in msgs
    ]
    try:
        result = await generate_completion(decision.provider, prompt_messages, decision.model_id)
    except ValueError as exc:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc

    new_msg = Message(
        conversation_id=conv.id,
        role="assistant",
        content=result.content,
        provider_id=decision.provider.id,
        model_id=result.model_id,
        prompt_tokens=result.prompt_tokens,
        completion_tokens=result.completion_tokens,
        latency_ms=result.latency_ms,
    )
    db.add(new_msg)
    db.commit()
    db.refresh(new_msg)
    return {
        "assistant_message": {
            "id": new_msg.id,
            "role": "assistant",
            "content": new_msg.content,
            "model_id": new_msg.model_id,
            "latency_ms": new_msg.latency_ms,
            "created_at": new_msg.created_at.isoformat(),
        }
    }


@router.post("/ai/conversations/{conversation_id}/continue")
async def continue_last_response(
    conversation_id: str,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    conv = (
        db.query(Conversation)
        .filter(
            Conversation.id == conversation_id,
            Conversation.workspace_id == ctx.workspace.id,
            Conversation.deleted_at.is_(None),
        )
        .first()
    )
    if not conv:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found")

    msgs = (
        db.query(Message)
        .filter(Message.conversation_id == conv.id)
        .order_by(Message.created_at.asc())
        .all()
    )
    if not msgs:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Conversation has no messages")

    decision = _resolve_provider_strict(db, ctx.workspace.id, conv.provider_id, conv.model_id)
    prompt_messages: List[Dict[str, Any]] = (
        [{"role": "system", "content": "You are KairoOS AI. Continue seamlessly from your previous response without repeating."}]
        + [{"role": m.role, "content": m.content} for m in msgs]
        + [{"role": "user", "content": "Continue."}]
    )
    try:
        result = await generate_completion(decision.provider, prompt_messages, decision.model_id)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc

    new_msg = Message(
        conversation_id=conv.id,
        role="assistant",
        content=result.content,
        provider_id=decision.provider.id,
        model_id=result.model_id,
        prompt_tokens=result.prompt_tokens,
        completion_tokens=result.completion_tokens,
        latency_ms=result.latency_ms,
    )
    db.add(new_msg)
    db.commit()
    db.refresh(new_msg)
    return {
        "assistant_message": {
            "id": new_msg.id,
            "role": "assistant",
            "content": new_msg.content,
            "model_id": new_msg.model_id,
            "created_at": new_msg.created_at.isoformat(),
        }
    }


@router.post("/ai/conversations/{conversation_id}/stream")
async def stream_message(
    conversation_id: str,
    payload: MessageCreate,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
):
    conv = (
        db.query(Conversation)
        .filter(
            Conversation.id == conversation_id,
            Conversation.workspace_id == ctx.workspace.id,
            Conversation.deleted_at.is_(None),
        )
        .first()
    )
    if not conv:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found")

    has_images = any(bool(a.image_data_url) for a in payload.attachments)
    decision = _resolve_provider_strict(
        db,
        ctx.workspace.id,
        payload.provider_id or conv.provider_id,
        payload.model_id or conv.model_id,
        task_type=payload.task_type,
        requires_vision=has_images,
    )
    provider = decision.provider
    target_model = decision.model_id
    context_text, disclosed_sources = _build_explicit_context(
        db, ctx.workspace.id, payload.context_refs
    )

    att_meta = [{"name": a.name, "mime_type": a.mime_type} for a in payload.attachments]
    user_msg = Message(
        conversation_id=conv.id,
        role="user",
        content=payload.content,
        provider_id=provider.id,
        model_id=target_model,
        attachments_json=json.dumps(att_meta),
    )
    db.add(user_msg)
    if conv.title == "New Conversation":
        conv.title = payload.content.strip().splitlines()[0][:64] or "Conversation"
    conv.provider_id = provider.id
    conv.model_id = target_model
    db.commit()

    prompt_messages: List[Dict[str, Any]] = [
        {"role": "system", "content": "You are KairoOS AI."}
    ]
    if context_text:
        prompt_messages.append({"role": "system", "content": context_text})
    prompt_messages.append(
        {
            "role": "user",
            "content": _format_user_content(payload.content, payload.attachments, provider.api_format),
        }
    )

    start = time.monotonic()

    async def event_stream():
        collected: List[str] = []
        yield f"data: {json.dumps({'disclosure': {'provider_name': provider.display_name, 'model_id': target_model, 'routing_reason': decision.reason, 'attached_sources': disclosed_sources}})}\n\n"
        try:
            async for chunk in stream_completion(provider, prompt_messages, target_model):
                collected.append(chunk)
                yield f"data: {json.dumps({'delta': chunk})}\n\n"
            full_text = "".join(collected)
            latency_ms = int((time.monotonic() - start) * 1000)
            msg = Message(
                conversation_id=conv.id,
                role="assistant",
                content=full_text,
                provider_id=provider.id,
                model_id=target_model,
                latency_ms=latency_ms,
            )
            db.add(msg)
            db.add(
                UsageEvent(
                    workspace_id=ctx.workspace.id,
                    user_id=ctx.user.id,
                    event_type="ai_completion",
                    provider_id=provider.id,
                    model_id=target_model,
                    tokens_used=0,
                    duration_seconds=max(1, latency_ms // 1000),
                    is_estimated=True,
                )
            )
            db.commit()
            yield f"data: {json.dumps({'done': True, 'message_id': msg.id, 'latency_ms': latency_ms})}\n\n"
        except Exception as exc:
            yield f"data: {json.dumps({'error': str(exc)})}\n\n"

    return StreamingResponse(event_stream(), media_type="text/event-stream")


@router.delete("/ai/conversations/{conversation_id}")
def delete_conversation(
    conversation_id: str,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    conv = (
        db.query(Conversation)
        .filter(
            Conversation.id == conversation_id,
            Conversation.workspace_id == ctx.workspace.id,
            Conversation.deleted_at.is_(None),
        )
        .first()
    )
    if not conv:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found")
    conv.deleted_at = utc_now()
    db.commit()
    return {"status": "deleted", "id": conversation_id}


# ---------- Saved Prompts & AI Usage ----------

@router.get("/ai/prompts")
def list_saved_prompts(
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> list[dict]:
    rows = (
        db.query(SavedPrompt)
        .filter(SavedPrompt.workspace_id == ctx.workspace.id)
        .order_by(SavedPrompt.created_at.desc())
        .all()
    )
    return [
        {"id": p.id, "title": p.title, "category": p.category, "prompt_text": p.prompt_text}
        for p in rows
    ]


@router.post("/ai/prompts", status_code=status.HTTP_201_CREATED)
def create_saved_prompt(
    payload: SavedPromptCreate,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    p = SavedPrompt(
        workspace_id=ctx.workspace.id,
        user_id=ctx.user.id,
        title=payload.title.strip(),
        category=payload.category.strip(),
        prompt_text=payload.prompt_text,
    )
    db.add(p)
    db.commit()
    db.refresh(p)
    return {"id": p.id, "title": p.title, "category": p.category, "prompt_text": p.prompt_text}


@router.delete("/ai/prompts/{prompt_id}")
def delete_saved_prompt(
    prompt_id: str,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    row = (
        db.query(SavedPrompt)
        .filter(SavedPrompt.id == prompt_id, SavedPrompt.workspace_id == ctx.workspace.id)
        .first()
    )
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Prompt not found")
    db.delete(row)
    db.commit()
    return {"status": "deleted", "id": prompt_id}


@router.get("/ai/usage")
def ai_usage_breakdown(
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> list[dict]:
    rows = (
        db.query(
            UsageEvent.model_id,
            func.count(UsageEvent.id).label("requests"),
            func.coalesce(func.sum(UsageEvent.tokens_used), 0).label("tokens"),
        )
        .filter(
            UsageEvent.workspace_id == ctx.workspace.id,
            UsageEvent.event_type == "ai_completion",
        )
        .group_by(UsageEvent.model_id)
        .all()
    )
    return [
        {
            "model_id": r.model_id or "unknown",
            "requests": int(r.requests),
            "tokens_recorded": int(r.tokens),
        }
        for r in rows
    ]
