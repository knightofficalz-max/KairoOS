"""Authentication, session management, workspaces, and account export/deletion routes."""

from __future__ import annotations

import re
import secrets
from datetime import datetime, timezone

import jwt
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from ...core.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    hash_password,
    hash_token,
    verify_password,
)
from ...db.base import new_uuid, utc_now
from ...db.models import (
    AIProviderConnection,
    AuditLog,
    Conversation,
    Document,
    KnowledgeItem,
    Note,
    Project,
    ResearchProject,
    Task,
    User,
    UserSession,
    Workspace,
    WorkspaceMember,
)
from ...db.session import get_db
from ...schemas.auth import (
    LoginRequest,
    RefreshRequest,
    RegisterRequest,
    SessionOut,
    TokenBundleOut,
    UserProfileOut,
    UserProfileUpdate,
    WorkspaceCreate,
    WorkspaceOut,
)
from ..deps import AuthContext, get_current_context

router = APIRouter(tags=["auth"])


def _slugify(name: str) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-") or "workspace"
    return f"{base[:40]}-{secrets.token_hex(3)}"


def _to_user_out(user: User) -> UserProfileOut:
    return UserProfileOut(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        theme_preference=user.theme_preference,
        focus_profile=user.focus_profile,
        language=user.language,
        created_at=user.created_at,
    )


def _to_workspace_out(workspace: Workspace, role: str) -> WorkspaceOut:
    return WorkspaceOut(
        id=workspace.id,
        name=workspace.name,
        slug=workspace.slug,
        role=role,
        default_ai_provider_id=workspace.default_ai_provider_id,
        default_model_id=workspace.default_model_id,
    )


def _issue_session_tokens(
    db: Session,
    user: User,
    workspace: Workspace,
    role: str,
    platform: str,
    device_name: str,
) -> TokenBundleOut:
    session_id = new_uuid()
    refresh_token, exp = create_refresh_token(user.id, session_id)
    session = UserSession(
        id=session_id,
        user_id=user.id,
        refresh_token_hash=hash_token(refresh_token),
        platform=platform,
        device_name=device_name,
        expires_at=exp,
    )
    db.add(session)
    db.commit()

    access_token = create_access_token(user.id, workspace.id, session_id)
    return TokenBundleOut(
        access_token=access_token,
        refresh_token=refresh_token,
        user=_to_user_out(user),
        workspace=_to_workspace_out(workspace, role),
    )


@router.post("/auth/register", response_model=TokenBundleOut, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: Session = Depends(get_db)) -> TokenBundleOut:
    email_norm = payload.email.strip().lower()
    existing = db.query(User).filter(User.email == email_norm).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists",
        )

    user = User(
        email=email_norm,
        full_name=payload.full_name.strip(),
        password_hash=hash_password(payload.password),
    )
    db.add(user)
    db.flush()

    ws_name = payload.workspace_name or f"{user.full_name.split()[0]}'s Workspace"
    workspace = Workspace(
        name=ws_name,
        slug=_slugify(ws_name),
        owner_id=user.id,
    )
    db.add(workspace)
    db.flush()

    membership = WorkspaceMember(
        workspace_id=workspace.id,
        user_id=user.id,
        role="owner",
    )
    db.add(membership)
    db.add(
        AuditLog(
            workspace_id=workspace.id,
            actor_user_id=user.id,
            action="user.registered",
            target_type="user",
            target_id=user.id,
        )
    )
    db.commit()
    db.refresh(user)
    db.refresh(workspace)

    return _issue_session_tokens(
        db,
        user=user,
        workspace=workspace,
        role="owner",
        platform=payload.platform,
        device_name=payload.device_name,
    )


@router.post("/auth/login", response_model=TokenBundleOut)
def login(payload: LoginRequest, db: Session = Depends(get_db)) -> TokenBundleOut:
    email_norm = payload.email.strip().lower()
    user = db.query(User).filter(User.email == email_norm, User.deleted_at.is_(None)).first()
    if not user or not user.is_active or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )

    membership = (
        db.query(WorkspaceMember)
        .filter(WorkspaceMember.user_id == user.id)
        .order_by(WorkspaceMember.created_at.asc())
        .first()
    )
    if not membership:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="No workspace assigned")

    workspace = (
        db.query(Workspace)
        .filter(Workspace.id == membership.workspace_id, Workspace.deleted_at.is_(None))
        .first()
    )
    if not workspace:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found")

    db.add(
        AuditLog(
            workspace_id=workspace.id,
            actor_user_id=user.id,
            action="user.login",
            target_type="user",
            target_id=user.id,
        )
    )
    return _issue_session_tokens(
        db,
        user=user,
        workspace=workspace,
        role=membership.role,
        platform=payload.platform,
        device_name=payload.device_name,
    )


@router.post("/auth/refresh", response_model=TokenBundleOut)
def refresh_tokens(payload: RefreshRequest, db: Session = Depends(get_db)) -> TokenBundleOut:
    try:
        claims = decode_token(payload.refresh_token, expected_type="refresh")
    except jwt.PyJWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired refresh token",
        ) from exc

    session_id = claims.get("sid")
    user_id = claims.get("sub")
    token_digest = hash_token(payload.refresh_token)

    session = (
        db.query(UserSession)
        .filter(
            UserSession.id == session_id,
            UserSession.user_id == user_id,
            UserSession.refresh_token_hash == token_digest,
            UserSession.revoked_at.is_(None),
        )
        .first()
    )
    if not session:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh session invalid or revoked",
        )

    exp = session.expires_at
    if exp.tzinfo is None:
        exp = exp.replace(tzinfo=timezone.utc)
    if exp < datetime.now(timezone.utc):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Refresh session expired")

    user = db.query(User).filter(User.id == user_id, User.deleted_at.is_(None)).first()
    if not user or not user.is_active:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Account unavailable")

    membership = (
        db.query(WorkspaceMember)
        .filter(WorkspaceMember.user_id == user.id)
        .order_by(WorkspaceMember.created_at.asc())
        .first()
    )
    if not membership:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="No workspace found")

    workspace = db.query(Workspace).filter(Workspace.id == membership.workspace_id).first()
    if not workspace:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found")

    # Rotate refresh token on existing session
    new_refresh, new_exp = create_refresh_token(user.id, session.id)
    session.refresh_token_hash = hash_token(new_refresh)
    session.expires_at = new_exp
    db.commit()

    new_access = create_access_token(user.id, workspace.id, session.id)
    return TokenBundleOut(
        access_token=new_access,
        refresh_token=new_refresh,
        user=_to_user_out(user),
        workspace=_to_workspace_out(workspace, membership.role),
    )


@router.post("/auth/logout")
def logout(ctx: AuthContext = Depends(get_current_context), db: Session = Depends(get_db)) -> dict:
    ctx.session.revoked_at = utc_now()
    db.commit()
    return {"status": "logged_out"}


@router.get("/auth/me", response_model=UserProfileOut)
def get_me(ctx: AuthContext = Depends(get_current_context)) -> UserProfileOut:
    return _to_user_out(ctx.user)


@router.patch("/auth/me", response_model=UserProfileOut)
def update_me(
    payload: UserProfileUpdate,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> UserProfileOut:
    if payload.full_name is not None:
        ctx.user.full_name = payload.full_name.strip()
    if payload.theme_preference is not None:
        ctx.user.theme_preference = payload.theme_preference
    if payload.focus_profile is not None:
        ctx.user.focus_profile = payload.focus_profile
    if payload.language is not None:
        ctx.user.language = payload.language
    db.commit()
    db.refresh(ctx.user)
    return _to_user_out(ctx.user)


@router.get("/auth/sessions", response_model=list[SessionOut])
def list_sessions(
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> list[SessionOut]:
    rows = (
        db.query(UserSession)
        .filter(UserSession.user_id == ctx.user.id)
        .order_by(UserSession.created_at.desc())
        .all()
    )
    return [
        SessionOut(
            id=row.id,
            platform=row.platform,
            device_name=row.device_name,
            created_at=row.created_at,
            expires_at=row.expires_at,
            revoked_at=row.revoked_at,
            is_current=row.id == ctx.session.id,
        )
        for row in rows
    ]


@router.delete("/auth/sessions/{session_id}")
def revoke_session(
    session_id: str,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    row = (
        db.query(UserSession)
        .filter(UserSession.id == session_id, UserSession.user_id == ctx.user.id)
        .first()
    )
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found")
    row.revoked_at = utc_now()
    db.commit()
    return {"status": "revoked", "session_id": session_id}


@router.get("/workspaces", response_model=list[WorkspaceOut])
def list_workspaces(
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> list[WorkspaceOut]:
    rows = (
        db.query(Workspace, WorkspaceMember.role)
        .join(WorkspaceMember, WorkspaceMember.workspace_id == Workspace.id)
        .filter(WorkspaceMember.user_id == ctx.user.id, Workspace.deleted_at.is_(None))
        .all()
    )
    return [_to_workspace_out(ws, role) for ws, role in rows]


@router.post("/workspaces", response_model=WorkspaceOut, status_code=status.HTTP_201_CREATED)
def create_workspace(
    payload: WorkspaceCreate,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> WorkspaceOut:
    ws = Workspace(
        name=payload.name.strip(),
        slug=_slugify(payload.name),
        owner_id=ctx.user.id,
    )
    db.add(ws)
    db.flush()
    db.add(WorkspaceMember(workspace_id=ws.id, user_id=ctx.user.id, role="owner"))
    db.commit()
    db.refresh(ws)
    return _to_workspace_out(ws, "owner")


@router.get("/account/export")
def export_account_data(
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    """Export all user/workspace-owned records safely (excluding secrets & password hashes)."""
    ws_id = ctx.workspace.id
    notes = db.query(Note).filter(Note.workspace_id == ws_id, Note.deleted_at.is_(None)).all()
    projects = db.query(Project).filter(Project.workspace_id == ws_id, Project.deleted_at.is_(None)).all()
    tasks = db.query(Task).filter(Task.workspace_id == ws_id, Task.deleted_at.is_(None)).all()
    documents = db.query(Document).filter(Document.workspace_id == ws_id, Document.deleted_at.is_(None)).all()
    research = db.query(ResearchProject).filter(ResearchProject.workspace_id == ws_id, ResearchProject.deleted_at.is_(None)).all()
    knowledge = db.query(KnowledgeItem).filter(KnowledgeItem.workspace_id == ws_id, KnowledgeItem.deleted_at.is_(None)).all()
    conversations = db.query(Conversation).filter(Conversation.workspace_id == ws_id, Conversation.deleted_at.is_(None)).all()
    providers = db.query(AIProviderConnection).filter(AIProviderConnection.workspace_id == ws_id).all()

    return {
        "exported_at": utc_now().isoformat(),
        "user": _to_user_out(ctx.user).dict(),
        "workspace": _to_workspace_out(ctx.workspace, ctx.membership.role).dict(),
        "notes": [{"id": n.id, "title": n.title, "content_markdown": n.content_markdown, "version": n.version, "updated_at": n.updated_at.isoformat()} for n in notes],
        "projects": [{"id": p.id, "name": p.name, "status": p.status} for p in projects],
        "tasks": [{"id": t.id, "title": t.title, "status": t.status, "priority": t.priority} for t in tasks],
        "documents": [{"id": d.id, "title": d.title, "filename": d.filename, "page_count": d.page_count} for d in documents],
        "research_projects": [{"id": r.id, "title": r.title, "question": r.question} for r in research],
        "knowledge_items": [{"id": k.id, "title": k.title, "source_kind": k.source_kind} for k in knowledge],
        "conversations": [{"id": c.id, "title": c.title, "model_id": c.model_id} for c in conversations],
        "ai_providers": [{"id": p.id, "display_name": p.display_name, "provider_type": p.provider_type, "key_masked": p.key_masked} for p in providers],
    }


@router.delete("/account")
def delete_account(
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    """Soft-delete user account and revoke active sessions."""
    now = utc_now()
    ctx.user.is_active = False
    ctx.user.deleted_at = now
    db.query(UserSession).filter(UserSession.user_id == ctx.user.id).update({"revoked_at": now})
    db.commit()
    return {"status": "account_deleted"}
