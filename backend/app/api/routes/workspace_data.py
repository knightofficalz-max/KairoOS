"""Core Workspace routes: Notebooks, Notes (with versioning), Projects, Tasks, Search, and Sync."""

from __future__ import annotations

import json
import re
from datetime import datetime
from typing import List, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import or_
from sqlalchemy.orm import Session

from ..deps import AuthContext, get_current_context
from ...db.base import utc_now
from ...db.models import (
    AIProviderConnection,
    AuditLog,
    Document,
    KnowledgeItem,
    Note,
    Notebook,
    NoteVersion,
    Notification,
    Project,
    ResearchProject,
    Subtask,
    Task,
    UsageEvent,
)
from ...db.session import get_db
from ...services.ai_providers import generate_completion

router = APIRouter(tags=["workspace"])


# ---------- Schemas ----------

class NotebookCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    description: str = Field(default="", max_length=300)


class NoteCreate(BaseModel):
    title: str = Field(min_length=1, max_length=240)
    content_markdown: str = ""
    notebook_id: Optional[str] = None
    tags: List[str] = Field(default_factory=list)
    is_pinned: bool = False


class NoteUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=240)
    content_markdown: Optional[str] = None
    notebook_id: Optional[str] = None
    tags: Optional[List[str]] = None
    is_pinned: Optional[bool] = None
    is_favorite: Optional[bool] = None
    is_archived: Optional[bool] = None
    expected_revision: Optional[int] = None


class ProjectCreate(BaseModel):
    name: str = Field(min_length=1, max_length=180)
    description: str = ""
    status: str = "active"
    deadline_at: Optional[datetime] = None


class ProjectUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=180)
    description: Optional[str] = None
    status: Optional[str] = None
    deadline_at: Optional[datetime] = None


class SubtaskIn(BaseModel):
    title: str = Field(min_length=1, max_length=240)
    is_done: bool = False


class TaskCreate(BaseModel):
    title: str = Field(min_length=1, max_length=240)
    description: str = ""
    project_id: Optional[str] = None
    status: str = "todo"
    priority: str = "medium"
    due_at: Optional[datetime] = None
    labels: List[str] = Field(default_factory=list)
    subtasks: List[SubtaskIn] = Field(default_factory=list)


class TaskUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=240)
    description: Optional[str] = None
    project_id: Optional[str] = None
    status: Optional[str] = None
    priority: Optional[str] = None
    due_at: Optional[datetime] = None
    labels: Optional[List[str]] = None
    expected_revision: Optional[int] = None


class SyncNoteMutation(BaseModel):
    id: Optional[str] = None
    title: str = Field(min_length=1, max_length=240)
    content_markdown: str = ""
    tags: List[str] = Field(default_factory=list)
    base_revision: int = 0


class SyncTaskMutation(BaseModel):
    id: Optional[str] = None
    title: str = Field(min_length=1, max_length=240)
    description: str = ""
    status: str = "todo"
    priority: str = "medium"
    project_id: Optional[str] = None
    base_revision: int = 0


class NoteAIActionIn(BaseModel):
    action: Literal["summarize", "extract_tasks", "generate_questions", "rewrite"]
    create_tasks: bool = False


class SubtaskUpdateIn(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=240)
    is_done: Optional[bool] = None


class BreakGoalIn(BaseModel):
    goal: str = Field(min_length=3, max_length=2000)
    create_tasks: bool = True


def _note_out(n: Note) -> dict:
    return {
        "id": n.id,
        "workspace_id": n.workspace_id,
        "notebook_id": n.notebook_id,
        "title": n.title,
        "content_markdown": n.content_markdown,
        "tags": json.loads(n.tags_json or "[]"),
        "is_pinned": n.is_pinned,
        "is_favorite": n.is_favorite,
        "is_archived": n.is_archived,
        "version": n.version,
        "sync_revision": n.sync_revision,
        "created_at": n.created_at.isoformat(),
        "updated_at": n.updated_at.isoformat(),
    }


def _task_out(t: Task) -> dict:
    return {
        "id": t.id,
        "workspace_id": t.workspace_id,
        "project_id": t.project_id,
        "title": t.title,
        "description": t.description,
        "status": t.status,
        "priority": t.priority,
        "due_at": t.due_at.isoformat() if t.due_at else None,
        "completed_at": t.completed_at.isoformat() if t.completed_at else None,
        "labels": json.loads(t.labels_json or "[]"),
        "sync_revision": t.sync_revision,
        "subtasks": [
            {"id": s.id, "title": s.title, "is_done": s.is_done, "position": s.position}
            for s in sorted(t.subtasks, key=lambda x: x.position)
        ],
        "created_at": t.created_at.isoformat(),
        "updated_at": t.updated_at.isoformat(),
    }


# ---------- Notebooks ----------

@router.get("/notebooks")
def list_notebooks(
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> list[dict]:
    rows = (
        db.query(Notebook)
        .filter(Notebook.workspace_id == ctx.workspace.id, Notebook.deleted_at.is_(None))
        .order_by(Notebook.name.asc())
        .all()
    )
    return [{"id": r.id, "name": r.name, "description": r.description} for r in rows]


@router.post("/notebooks", status_code=status.HTTP_201_CREATED)
def create_notebook(
    payload: NotebookCreate,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    nb = Notebook(
        workspace_id=ctx.workspace.id,
        name=payload.name.strip(),
        description=payload.description.strip(),
    )
    db.add(nb)
    db.commit()
    db.refresh(nb)
    return {"id": nb.id, "name": nb.name, "description": nb.description}


# ---------- Notes ----------

@router.get("/notes")
def list_notes(
    q: Optional[str] = Query(default=None),
    notebook_id: Optional[str] = Query(default=None),
    archived: bool = Query(default=False),
    pinned: Optional[bool] = Query(default=None),
    favorite: Optional[bool] = Query(default=None),
    trash: bool = Query(default=False),
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> list[dict]:
    query = db.query(Note).filter(Note.workspace_id == ctx.workspace.id)
    if trash:
        query = query.filter(Note.deleted_at.is_not(None))
    else:
        query = query.filter(Note.deleted_at.is_(None), Note.is_archived == archived)
    if notebook_id:
        query = query.filter(Note.notebook_id == notebook_id)
    if pinned is not None:
        query = query.filter(Note.is_pinned == pinned)
    if favorite is not None:
        query = query.filter(Note.is_favorite == favorite)
    if q:
        pattern = f"%{q.strip()}%"
        query = query.filter(or_(Note.title.ilike(pattern), Note.content_markdown.ilike(pattern)))
    rows = query.order_by(Note.is_pinned.desc(), Note.updated_at.desc()).all()
    return [_note_out(n) for n in rows]


@router.post("/notes", status_code=status.HTTP_201_CREATED)
def create_note(
    payload: NoteCreate,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    note = Note(
        workspace_id=ctx.workspace.id,
        notebook_id=payload.notebook_id,
        author_id=ctx.user.id,
        title=payload.title.strip(),
        content_markdown=payload.content_markdown,
        tags_json=json.dumps(payload.tags),
        is_pinned=payload.is_pinned,
        version=1,
        sync_revision=1,
    )
    db.add(note)
    db.flush()
    db.add(
        NoteVersion(
            note_id=note.id,
            version_number=1,
            title=note.title,
            content_markdown=note.content_markdown,
            edited_by=ctx.user.id,
        )
    )
    db.add(
        UsageEvent(
            workspace_id=ctx.workspace.id,
            user_id=ctx.user.id,
            event_type="note_created",
        )
    )
    db.commit()
    db.refresh(note)
    return _note_out(note)


@router.get("/notes/{note_id}")
def get_note(
    note_id: str,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    note = (
        db.query(Note)
        .filter(Note.id == note_id, Note.workspace_id == ctx.workspace.id, Note.deleted_at.is_(None))
        .first()
    )
    if not note:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Note not found")
    return _note_out(note)


@router.patch("/notes/{note_id}")
def update_note(
    note_id: str,
    payload: NoteUpdate,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    note = (
        db.query(Note)
        .filter(Note.id == note_id, Note.workspace_id == ctx.workspace.id, Note.deleted_at.is_(None))
        .first()
    )
    if not note:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Note not found")

    if payload.expected_revision is not None and payload.expected_revision != note.sync_revision:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "message": "Note has newer changes on server",
                "server_revision": note.sync_revision,
                "server_note": _note_out(note),
            },
        )

    content_changed = False
    if payload.title is not None and payload.title.strip() != note.title:
        note.title = payload.title.strip()
        content_changed = True
    if payload.content_markdown is not None and payload.content_markdown != note.content_markdown:
        note.content_markdown = payload.content_markdown
        content_changed = True
    if payload.notebook_id is not None:
        note.notebook_id = payload.notebook_id or None
    if payload.tags is not None:
        note.tags_json = json.dumps(payload.tags)
    if payload.is_pinned is not None:
        note.is_pinned = payload.is_pinned
    if payload.is_favorite is not None:
        note.is_favorite = payload.is_favorite
    if payload.is_archived is not None:
        note.is_archived = payload.is_archived

    note.sync_revision += 1
    if content_changed:
        note.version += 1
        db.add(
            NoteVersion(
                note_id=note.id,
                version_number=note.version,
                title=note.title,
                content_markdown=note.content_markdown,
                edited_by=ctx.user.id,
            )
        )

    db.commit()
    db.refresh(note)
    return _note_out(note)


@router.get("/notes/{note_id}/versions")
def list_note_versions(
    note_id: str,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> list[dict]:
    note = (
        db.query(Note)
        .filter(Note.id == note_id, Note.workspace_id == ctx.workspace.id, Note.deleted_at.is_(None))
        .first()
    )
    if not note:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Note not found")
    versions = (
        db.query(NoteVersion)
        .filter(NoteVersion.note_id == note.id)
        .order_by(NoteVersion.version_number.desc())
        .all()
    )
    return [
        {
            "id": v.id,
            "version_number": v.version_number,
            "title": v.title,
            "content_markdown": v.content_markdown,
            "created_at": v.created_at.isoformat(),
        }
        for v in versions
    ]


@router.post("/notes/{note_id}/restore/{version_number}")
def restore_note_version(
    note_id: str,
    version_number: int,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    note = (
        db.query(Note)
        .filter(Note.id == note_id, Note.workspace_id == ctx.workspace.id, Note.deleted_at.is_(None))
        .first()
    )
    if not note:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Note not found")

    target = (
        db.query(NoteVersion)
        .filter(NoteVersion.note_id == note.id, NoteVersion.version_number == version_number)
        .first()
    )
    if not target:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Version not found")

    note.title = target.title
    note.content_markdown = target.content_markdown
    note.version += 1
    note.sync_revision += 1
    db.add(
        NoteVersion(
            note_id=note.id,
            version_number=note.version,
            title=note.title,
            content_markdown=note.content_markdown,
            edited_by=ctx.user.id,
        )
    )
    db.commit()
    db.refresh(note)
    return _note_out(note)


@router.delete("/notes/{note_id}")
def delete_note(
    note_id: str,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    note = (
        db.query(Note)
        .filter(Note.id == note_id, Note.workspace_id == ctx.workspace.id, Note.deleted_at.is_(None))
        .first()
    )
    if not note:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Note not found")
    note.deleted_at = utc_now()
    note.sync_revision += 1
    db.commit()
    return {"status": "deleted", "id": note_id}


@router.post("/notes/{note_id}/restore-trash")
def restore_note_from_trash(
    note_id: str,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    note = (
        db.query(Note)
        .filter(Note.id == note_id, Note.workspace_id == ctx.workspace.id, Note.deleted_at.is_not(None))
        .first()
    )
    if not note:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Trashed note not found")
    note.deleted_at = None
    note.sync_revision += 1
    db.commit()
    db.refresh(note)
    return _note_out(note)


@router.post("/notes/{note_id}/duplicate", status_code=status.HTTP_201_CREATED)
def duplicate_note(
    note_id: str,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    src = (
        db.query(Note)
        .filter(Note.id == note_id, Note.workspace_id == ctx.workspace.id, Note.deleted_at.is_(None))
        .first()
    )
    if not src:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Note not found")

    copy = Note(
        workspace_id=ctx.workspace.id,
        notebook_id=src.notebook_id,
        author_id=ctx.user.id,
        title=f"{src.title} (Copy)"[:240],
        content_markdown=src.content_markdown,
        tags_json=src.tags_json,
        version=1,
        sync_revision=1,
    )
    db.add(copy)
    db.flush()
    db.add(
        NoteVersion(
            note_id=copy.id,
            version_number=1,
            title=copy.title,
            content_markdown=copy.content_markdown,
            edited_by=ctx.user.id,
        )
    )
    db.commit()
    db.refresh(copy)
    return _note_out(copy)


@router.post("/notes/{note_id}/ai-action")
async def note_ai_action(
    note_id: str,
    payload: NoteAIActionIn,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    note = (
        db.query(Note)
        .filter(Note.id == note_id, Note.workspace_id == ctx.workspace.id, Note.deleted_at.is_(None))
        .first()
    )
    if not note:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Note not found")

    provider = (
        db.query(AIProviderConnection)
        .filter(
            AIProviderConnection.workspace_id == ctx.workspace.id,
            AIProviderConnection.is_default.is_(True),
            AIProviderConnection.is_enabled.is_(True),
        )
        .first()
    )

    mode = "local_heuristic"
    result_text = ""
    extracted_tasks: List[str] = []

    if provider and provider.encrypted_api_key and provider.provider_type != "bedrock":
        instruction_map = {
            "summarize": "Summarize the key points of this note concisely.",
            "extract_tasks": "Extract concrete action items as a bulleted list (one task per line).",
            "generate_questions": "Generate 5 thoughtful review questions based on this note.",
            "rewrite": "Rewrite this note for clarity and editorial structure while preserving meaning.",
        }
        try:
            res = await generate_completion(
                provider,
                [
                    {"role": "system", "content": instruction_map[payload.action]},
                    {"role": "user", "content": f"# {note.title}\n\n{note.content_markdown}"},
                ],
                provider.default_model_id,
            )
            mode = f"provider:{provider.display_name}"
            result_text = res.content
        except ValueError:
            mode = "local_heuristic_fallback"

    if not result_text:
        lines = [ln.strip() for ln in note.content_markdown.splitlines() if ln.strip()]
        if payload.action == "summarize":
            result_text = f"Summary of '{note.title}': " + (" ".join(lines[:4])[:450] or "(Empty note)")
        elif payload.action == "extract_tasks":
            for ln in lines:
                cleaned = re.sub(r"^[-*]\s*(\[[ xX]\]\s*)?", "", ln).strip()
                if ln.startswith(("- [ ]", "* [ ]", "TODO:", "Action:")) or (
                    len(cleaned) > 4 and any(cleaned.lower().startswith(v) for v in ("build", "create", "fix", "review", "write", "test", "send", "update", "verify"))
                ):
                    extracted_tasks.append(cleaned[:220])
            if not extracted_tasks and lines:
                extracted_tasks = [re.sub(r"^[-*#>\s]+", "", ln)[:220] for ln in lines[:3]]
            result_text = "\n".join(f"- {t}" for t in extracted_tasks) or "No actionable lines detected."
        elif payload.action == "generate_questions":
            headings = [re.sub(r"^#+\s*", "", ln) for ln in lines if ln.startswith("#")]
            topics = headings or lines[:3]
            result_text = "\n".join(
                f"{idx + 1}. What are the key takeaways and risks around '{t[:80]}'?"
                for idx, t in enumerate(topics)
            ) or "Add content to the note to generate review questions."
        else:
            result_text = f"# {note.title}\n\n" + "\n\n".join(lines)

    if payload.action == "extract_tasks" and not extracted_tasks:
        extracted_tasks = [
            re.sub(r"^[-*0-9.\s]+", "", ln).strip()[:220]
            for ln in result_text.splitlines()
            if ln.strip()
        ]

    created_task_ids: List[str] = []
    if payload.action == "extract_tasks" and payload.create_tasks:
        for title in extracted_tasks[:10]:
            if title:
                t = Task(workspace_id=ctx.workspace.id, creator_id=ctx.user.id, title=title)
                db.add(t)
                db.flush()
                created_task_ids.append(t.id)
        db.commit()

    return {
        "note_id": note.id,
        "action": payload.action,
        "mode": mode,
        "result_text": result_text,
        "extracted_tasks": extracted_tasks,
        "created_task_ids": created_task_ids,
    }


# ---------- Projects & Tasks ----------

@router.get("/projects")
def list_projects(
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> list[dict]:
    rows = (
        db.query(Project)
        .filter(Project.workspace_id == ctx.workspace.id, Project.deleted_at.is_(None))
        .order_by(Project.updated_at.desc())
        .all()
    )
    return [
        {
            "id": p.id,
            "name": p.name,
            "description": p.description,
            "status": p.status,
            "deadline_at": p.deadline_at.isoformat() if p.deadline_at else None,
            "created_at": p.created_at.isoformat(),
            "updated_at": p.updated_at.isoformat(),
        }
        for p in rows
    ]


@router.post("/projects", status_code=status.HTTP_201_CREATED)
def create_project(
    payload: ProjectCreate,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    project = Project(
        workspace_id=ctx.workspace.id,
        owner_id=ctx.user.id,
        name=payload.name.strip(),
        description=payload.description,
        status=payload.status,
        deadline_at=payload.deadline_at,
    )
    db.add(project)
    db.commit()
    db.refresh(project)
    return {
        "id": project.id,
        "name": project.name,
        "description": project.description,
        "status": project.status,
        "deadline_at": project.deadline_at.isoformat() if project.deadline_at else None,
        "created_at": project.created_at.isoformat(),
        "updated_at": project.updated_at.isoformat(),
    }


@router.patch("/projects/{project_id}")
def update_project(
    project_id: str,
    payload: ProjectUpdate,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    project = (
        db.query(Project)
        .filter(Project.id == project_id, Project.workspace_id == ctx.workspace.id, Project.deleted_at.is_(None))
        .first()
    )
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")
    if payload.name is not None:
        project.name = payload.name.strip()
    if payload.description is not None:
        project.description = payload.description
    if payload.status is not None:
        project.status = payload.status
    if payload.deadline_at is not None:
        project.deadline_at = payload.deadline_at
    db.commit()
    db.refresh(project)
    return {
        "id": project.id,
        "name": project.name,
        "description": project.description,
        "status": project.status,
        "deadline_at": project.deadline_at.isoformat() if project.deadline_at else None,
        "created_at": project.created_at.isoformat(),
        "updated_at": project.updated_at.isoformat(),
    }


@router.post("/projects/{project_id}/break-goal")
async def break_goal_into_tasks(
    project_id: str,
    payload: BreakGoalIn,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    project = (
        db.query(Project)
        .filter(Project.id == project_id, Project.workspace_id == ctx.workspace.id, Project.deleted_at.is_(None))
        .first()
    )
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")

    provider = (
        db.query(AIProviderConnection)
        .filter(
            AIProviderConnection.workspace_id == ctx.workspace.id,
            AIProviderConnection.is_default.is_(True),
            AIProviderConnection.is_enabled.is_(True),
        )
        .first()
    )

    mode = "local_planner"
    titles: List[str] = []
    if provider and provider.encrypted_api_key and provider.provider_type != "bedrock":
        try:
            res = await generate_completion(
                provider,
                [
                    {"role": "system", "content": "Break the project goal into 4-6 concise actionable task titles, one per line."},
                    {"role": "user", "content": f"Project: {project.name}\nGoal: {payload.goal}"},
                ],
                provider.default_model_id,
            )
            mode = f"provider:{provider.display_name}"
            titles = [
                re.sub(r"^[-*0-9.\s]+", "", ln).strip()[:220]
                for ln in res.content.splitlines()
                if ln.strip()
            ][:6]
        except ValueError:
            mode = "local_planner_fallback"

    if not titles:
        parts = [p.strip() for p in re.split(r"[,.;\n]+", payload.goal) if len(p.strip()) > 3]
        if len(parts) >= 2:
            titles = [f"Complete: {p[:180]}" for p in parts[:6]]
        else:
            titles = [
                f"Define scope & requirements for {project.name}",
                f"Execute core work: {payload.goal[:140]}",
                f"Verify & test deliverables for {project.name}",
                f"Document outcomes & review {project.name}",
            ]

    created: List[dict] = []
    if payload.create_tasks:
        for title in titles:
            t = Task(
                workspace_id=ctx.workspace.id,
                project_id=project.id,
                creator_id=ctx.user.id,
                title=title,
                priority="medium",
            )
            db.add(t)
            db.flush()
            created.append(_task_out(t))
        db.commit()

    return {"project_id": project.id, "mode": mode, "proposed_titles": titles, "created_tasks": created}


@router.get("/tasks")
def list_tasks(
    project_id: Optional[str] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> list[dict]:
    query = db.query(Task).filter(Task.workspace_id == ctx.workspace.id, Task.deleted_at.is_(None))
    if project_id:
        query = query.filter(Task.project_id == project_id)
    if status_filter:
        query = query.filter(Task.status == status_filter)
    rows = query.order_by(Task.created_at.desc()).all()
    return [_task_out(t) for t in rows]


@router.post("/tasks", status_code=status.HTTP_201_CREATED)
def create_task(
    payload: TaskCreate,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    task = Task(
        workspace_id=ctx.workspace.id,
        project_id=payload.project_id,
        creator_id=ctx.user.id,
        title=payload.title.strip(),
        description=payload.description,
        status=payload.status,
        priority=payload.priority,
        due_at=payload.due_at,
        completed_at=utc_now() if payload.status == "done" else None,
        labels_json=json.dumps(payload.labels),
    )
    db.add(task)
    db.flush()
    for idx, st in enumerate(payload.subtasks):
        db.add(Subtask(task_id=task.id, title=st.title.strip(), is_done=st.is_done, position=idx))
    db.commit()
    db.refresh(task)
    return _task_out(task)


@router.patch("/tasks/{task_id}")
def update_task(
    task_id: str,
    payload: TaskUpdate,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    task = (
        db.query(Task)
        .filter(Task.id == task_id, Task.workspace_id == ctx.workspace.id, Task.deleted_at.is_(None))
        .first()
    )
    if not task:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found")

    if payload.title is not None:
        task.title = payload.title.strip()
    if payload.description is not None:
        task.description = payload.description
    if payload.project_id is not None:
        task.project_id = payload.project_id or None
    if payload.priority is not None:
        task.priority = payload.priority
    if payload.due_at is not None:
        task.due_at = payload.due_at
    if payload.labels is not None:
        task.labels_json = json.dumps(payload.labels)
    if payload.status is not None and payload.status != task.status:
        was_done = task.status == "done"
        task.status = payload.status
        if payload.status == "done" and not was_done:
            task.completed_at = utc_now()
            db.add(
                UsageEvent(
                    workspace_id=ctx.workspace.id,
                    user_id=ctx.user.id,
                    event_type="task_completed",
                )
            )
        elif payload.status != "done":
            task.completed_at = None

    task.sync_revision += 1
    db.commit()
    db.refresh(task)
    return _task_out(task)


@router.post("/tasks/{task_id}/subtasks", status_code=status.HTTP_201_CREATED)
def add_subtask(
    task_id: str,
    payload: SubtaskIn,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    task = (
        db.query(Task)
        .filter(Task.id == task_id, Task.workspace_id == ctx.workspace.id, Task.deleted_at.is_(None))
        .first()
    )
    if not task:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found")
    sub = Subtask(
        task_id=task.id,
        title=payload.title.strip(),
        is_done=payload.is_done,
        position=len(task.subtasks),
    )
    db.add(sub)
    task.sync_revision += 1
    db.commit()
    db.refresh(task)
    return _task_out(task)


@router.patch("/subtasks/{subtask_id}")
def update_subtask(
    subtask_id: str,
    payload: SubtaskUpdateIn,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    sub = (
        db.query(Subtask)
        .join(Task, Task.id == Subtask.task_id)
        .filter(
            Subtask.id == subtask_id,
            Task.workspace_id == ctx.workspace.id,
            Task.deleted_at.is_(None),
        )
        .first()
    )
    if not sub:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Subtask not found")
    if payload.title is not None:
        sub.title = payload.title.strip()
    if payload.is_done is not None:
        sub.is_done = payload.is_done
    sub.task.sync_revision += 1
    db.commit()
    return {"id": sub.id, "task_id": sub.task_id, "title": sub.title, "is_done": sub.is_done}


@router.delete("/tasks/{task_id}")
def delete_task(
    task_id: str,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    task = (
        db.query(Task)
        .filter(Task.id == task_id, Task.workspace_id == ctx.workspace.id, Task.deleted_at.is_(None))
        .first()
    )
    if not task:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found")
    task.deleted_at = utc_now()
    task.sync_revision += 1
    db.commit()
    return {"status": "deleted", "id": task_id}


# ---------- Global Search ----------

@router.get("/search")
def global_search(
    q: str = Query(min_length=1, max_length=200),
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    pattern = f"%{q.strip()}%"
    ws = ctx.workspace.id
    notes = (
        db.query(Note)
        .filter(
            Note.workspace_id == ws,
            Note.deleted_at.is_(None),
            or_(Note.title.ilike(pattern), Note.content_markdown.ilike(pattern)),
        )
        .limit(10)
        .all()
    )
    tasks = (
        db.query(Task)
        .filter(Task.workspace_id == ws, Task.deleted_at.is_(None), Task.title.ilike(pattern))
        .limit(10)
        .all()
    )
    projects = (
        db.query(Project)
        .filter(Project.workspace_id == ws, Project.deleted_at.is_(None), Project.name.ilike(pattern))
        .limit(10)
        .all()
    )
    documents = (
        db.query(Document)
        .filter(
            Document.workspace_id == ws,
            Document.deleted_at.is_(None),
            or_(Document.title.ilike(pattern), Document.extracted_text.ilike(pattern)),
        )
        .limit(10)
        .all()
    )
    research = (
        db.query(ResearchProject)
        .filter(
            ResearchProject.workspace_id == ws,
            ResearchProject.deleted_at.is_(None),
            or_(ResearchProject.title.ilike(pattern), ResearchProject.question.ilike(pattern)),
        )
        .limit(10)
        .all()
    )
    knowledge = (
        db.query(KnowledgeItem)
        .filter(
            KnowledgeItem.workspace_id == ws,
            KnowledgeItem.deleted_at.is_(None),
            or_(KnowledgeItem.title.ilike(pattern), KnowledgeItem.content_text.ilike(pattern)),
        )
        .limit(10)
        .all()
    )
    return {
        "query": q,
        "notes": [{"id": n.id, "title": n.title, "updated_at": n.updated_at.isoformat()} for n in notes],
        "tasks": [{"id": t.id, "title": t.title, "status": t.status} for t in tasks],
        "projects": [{"id": p.id, "name": p.name, "status": p.status} for p in projects],
        "documents": [{"id": d.id, "title": d.title, "filename": d.filename} for d in documents],
        "research": [{"id": r.id, "title": r.title} for r in research],
        "knowledge": [{"id": k.id, "title": k.title, "source_kind": k.source_kind} for k in knowledge],
    }


# ---------- Cross-Platform Sync ----------

@router.get("/sync/pull")
def sync_pull(
    since: Optional[datetime] = Query(default=None),
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    ws = ctx.workspace.id
    note_q = db.query(Note).filter(Note.workspace_id == ws)
    task_q = db.query(Task).filter(Task.workspace_id == ws)
    if since is not None:
        note_q = note_q.filter(Note.updated_at >= since)
        task_q = task_q.filter(Task.updated_at >= since)

    notes = note_q.all()
    tasks = task_q.all()
    return {
        "server_time": utc_now().isoformat(),
        "notes": [
            {**_note_out(n), "deleted_at": n.deleted_at.isoformat() if n.deleted_at else None}
            for n in notes
        ],
        "tasks": [
            {**_task_out(t), "deleted_at": t.deleted_at.isoformat() if t.deleted_at else None}
            for t in tasks
        ],
    }


@router.post("/sync/push-notes")
def sync_push_notes(
    mutations: List[SyncNoteMutation],
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    """Apply offline note edits with explicit conflict detection (never silently overwrite newer server edits)."""
    applied = []
    conflicts = []

    for mut in mutations:
        if mut.id:
            existing = (
                db.query(Note)
                .filter(Note.id == mut.id, Note.workspace_id == ctx.workspace.id)
                .first()
            )
        else:
            existing = None

        if existing is None:
            note = Note(
                workspace_id=ctx.workspace.id,
                author_id=ctx.user.id,
                title=mut.title.strip(),
                content_markdown=mut.content_markdown,
                tags_json=json.dumps(mut.tags),
                version=1,
                sync_revision=1,
            )
            db.add(note)
            db.flush()
            db.add(
                NoteVersion(
                    note_id=note.id,
                    version_number=1,
                    title=note.title,
                    content_markdown=note.content_markdown,
                    edited_by=ctx.user.id,
                )
            )
            applied.append(_note_out(note))
        elif mut.base_revision != existing.sync_revision:
            conflicts.append(
                {
                    "note_id": existing.id,
                    "client_base_revision": mut.base_revision,
                    "server_revision": existing.sync_revision,
                    "server_note": _note_out(existing),
                }
            )
            db.add(
                Notification(
                    workspace_id=ctx.workspace.id,
                    user_id=ctx.user.id,
                    title="Note sync conflict detected",
                    body=f"Note '{existing.title}' has server revision {existing.sync_revision} (client had {mut.base_revision}).",
                )
            )
        else:
            existing.title = mut.title.strip()
            existing.content_markdown = mut.content_markdown
            existing.tags_json = json.dumps(mut.tags)
            existing.version += 1
            existing.sync_revision += 1
            db.add(
                NoteVersion(
                    note_id=existing.id,
                    version_number=existing.version,
                    title=existing.title,
                    content_markdown=existing.content_markdown,
                    edited_by=ctx.user.id,
                )
            )
            applied.append(_note_out(existing))

    db.commit()
    return {"applied": applied, "conflicts": conflicts}


@router.post("/sync/push-tasks")
def sync_push_tasks(
    mutations: List[SyncTaskMutation],
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    """Apply offline task edits with explicit revision conflict detection."""
    applied = []
    conflicts = []

    for mut in mutations:
        existing = (
            db.query(Task)
            .filter(Task.id == mut.id, Task.workspace_id == ctx.workspace.id)
            .first()
            if mut.id
            else None
        )
        if existing is None:
            t = Task(
                workspace_id=ctx.workspace.id,
                project_id=mut.project_id,
                creator_id=ctx.user.id,
                title=mut.title.strip(),
                description=mut.description,
                status=mut.status,
                priority=mut.priority,
                completed_at=utc_now() if mut.status == "done" else None,
                sync_revision=1,
            )
            db.add(t)
            db.flush()
            applied.append(_task_out(t))
        elif mut.base_revision != existing.sync_revision:
            conflicts.append(
                {
                    "task_id": existing.id,
                    "client_base_revision": mut.base_revision,
                    "server_revision": existing.sync_revision,
                    "server_task": _task_out(existing),
                }
            )
        else:
            existing.title = mut.title.strip()
            existing.description = mut.description
            existing.status = mut.status
            existing.priority = mut.priority
            if mut.status == "done" and existing.completed_at is None:
                existing.completed_at = utc_now()
            elif mut.status != "done":
                existing.completed_at = None
            existing.sync_revision += 1
            applied.append(_task_out(existing))

    db.commit()
    return {"applied": applied, "conflicts": conflicts}


# ---------- Activity & Notifications ----------

@router.get("/activity/recent")
def recent_activity(
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> list[dict]:
    ws = ctx.workspace.id
    logs = (
        db.query(AuditLog)
        .filter(AuditLog.workspace_id == ws)
        .order_by(AuditLog.created_at.desc())
        .limit(12)
        .all()
    )
    events = (
        db.query(UsageEvent)
        .filter(UsageEvent.workspace_id == ws)
        .order_by(UsageEvent.created_at.desc())
        .limit(12)
        .all()
    )
    combined = [
        {
            "id": l.id,
            "kind": "audit",
            "action": l.action,
            "target_type": l.target_type,
            "created_at": l.created_at.isoformat(),
        }
        for l in logs
    ] + [
        {
            "id": e.id,
            "kind": "event",
            "action": e.event_type,
            "target_type": e.model_id or "workspace",
            "created_at": e.created_at.isoformat(),
        }
        for e in events
    ]
    combined.sort(key=lambda x: x["created_at"], reverse=True)
    return combined[:15]


@router.get("/notifications")
def list_notifications(
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> list[dict]:
    rows = (
        db.query(Notification)
        .filter(Notification.workspace_id == ctx.workspace.id, Notification.user_id == ctx.user.id)
        .order_by(Notification.created_at.desc())
        .limit(30)
        .all()
    )
    return [
        {
            "id": n.id,
            "title": n.title,
            "body": n.body,
            "is_read": n.is_read,
            "created_at": n.created_at.isoformat(),
        }
        for n in rows
    ]


@router.post("/notifications/{notif_id}/read")
def mark_notification_read(
    notif_id: str,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    row = (
        db.query(Notification)
        .filter(
            Notification.id == notif_id,
            Notification.workspace_id == ctx.workspace.id,
            Notification.user_id == ctx.user.id,
        )
        .first()
    )
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification not found")
    row.is_read = True
    db.commit()
    return {"id": row.id, "is_read": True}
