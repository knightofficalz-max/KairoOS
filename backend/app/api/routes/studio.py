"""Document & Book Studio, Research Studio, and Knowledge Library routes."""

from __future__ import annotations

import hashlib
import json
import math
import re
from collections import Counter
from typing import Dict, List, Literal, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..deps import AuthContext, get_current_context
from ...core.storage import LocalStorageBackend
from ...db.base import utc_now
from ...db.models import (
    AIProviderConnection,
    Document,
    DocumentAnnotation,
    KnowledgeItem,
    Note,
    ResearchEvidence,
    ResearchProject,
    ResearchSource,
    UsageEvent,
)
from ...db.session import get_db
from ...services.ai_providers import generate_completion

router = APIRouter(tags=["studio"])

_ALLOWED_EXTENSIONS = {".pdf", ".txt", ".md", ".markdown", ".csv", ".json", ".epub", ".docx"}
_WORD_RE = re.compile(r"[a-z0-9]{2,}")
_STOPWORDS = {
    "the", "and", "for", "that", "this", "with", "from", "are", "was", "were",
    "have", "has", "had", "not", "but", "you", "your", "can", "will", "into",
    "about", "more", "than", "their", "there", "which", "when", "what", "who",
    "how", "they", "them", "its", "also", "been", "being", "some", "such",
}


def _extract_pdf_pages_basic(raw: bytes) -> List[str]:
    """Extract text from PDF using PyMuPDF if available, otherwise decode safe ASCII text streams."""
    try:
        import fitz  # type: ignore

        doc = fitz.open(stream=raw, filetype="pdf")
        return [page.get_text("text") for page in doc]
    except Exception:
        pass

    decoded = raw.decode("latin-1", errors="ignore")
    chunks = re.findall(r"\(([^()]{3,400})\)", decoded)
    cleaned = " ".join(
        c.replace("\\n", "\n").replace("\\(", "(").replace("\\)", ")")
        for c in chunks
        if any(ch.isalpha() for ch in c)
    )
    return [cleaned] if cleaned.strip() else [""]


def _extract_document_pages(filename: str, raw: bytes) -> List[str]:
    lower = filename.lower()
    if lower.endswith(".pdf"):
        return _extract_pdf_pages_basic(raw)
    if lower.endswith((".txt", ".md", ".markdown", ".csv", ".json")):
        text = raw.decode("utf-8", errors="replace")
        page_size = 2500
        return [text[i : i + page_size] for i in range(0, max(1, len(text)), page_size)]
    return [""]


def _build_term_vector(text: str, top_k: int = 40) -> Dict[str, float]:
    tokens = [w for w in _WORD_RE.findall(text.lower()) if w not in _STOPWORDS and len(w) > 2]
    if not tokens:
        return {}
    counts = Counter(tokens).most_common(top_k)
    norm = math.sqrt(sum(c * c for _, c in counts))
    return {term: round(count / norm, 4) for term, count in counts} if norm else {}


def _cosine_vectors(a: Dict[str, float], b: Dict[str, float]) -> float:
    if not a or not b:
        return 0.0
    common = set(a) & set(b)
    return round(sum(a[k] * b[k] for k in common), 4)


def _cosine_text_similarity(query: str, text: str) -> float:
    return _cosine_vectors(_build_term_vector(query, 60), _build_term_vector(text, 80))


def _default_provider(db: Session, workspace_id: str) -> Optional[AIProviderConnection]:
    return (
        db.query(AIProviderConnection)
        .filter(
            AIProviderConnection.workspace_id == workspace_id,
            AIProviderConnection.is_default.is_(True),
            AIProviderConnection.is_enabled.is_(True),
        )
        .first()
    )


# ---------- Documents & Books ----------

@router.get("/documents")
def list_documents(
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> list[dict]:
    rows = (
        db.query(Document)
        .filter(Document.workspace_id == ctx.workspace.id, Document.deleted_at.is_(None))
        .order_by(Document.created_at.desc())
        .all()
    )
    return [
        {
            "id": d.id,
            "title": d.title,
            "filename": d.filename,
            "mime_type": d.mime_type,
            "size_bytes": d.size_bytes,
            "page_count": d.page_count,
            "processing_status": d.processing_status,
            "created_at": d.created_at.isoformat(),
        }
        for d in rows
    ]


@router.post("/documents/upload", status_code=status.HTTP_201_CREATED)
async def upload_document(
    file: UploadFile = File(...),
    title: Optional[str] = Form(default=None),
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    filename = file.filename or "document.txt"
    ext = "." + filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
    if ext not in _ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail=f"Unsupported file extension '{ext}'",
        )

    raw = await file.read()
    storage = LocalStorageBackend()
    try:
        meta = storage.save_bytes(ctx.workspace.id, filename, raw)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, detail=str(exc)) from exc

    pages = _extract_document_pages(filename, raw)
    extracted = "\n\n".join(pages).strip()

    doc = Document(
        workspace_id=ctx.workspace.id,
        uploaded_by=ctx.user.id,
        title=(title or meta.filename).strip(),
        filename=meta.filename,
        mime_type=file.content_type or "application/octet-stream",
        storage_key=meta.storage_key,
        sha256=meta.sha256,
        size_bytes=meta.size_bytes,
        page_count=len(pages),
        extracted_text=extracted,
        pages_json=json.dumps(pages),
        processing_status="ready" if extracted else "extracted_empty",
    )
    db.add(doc)
    db.add(
        UsageEvent(
            workspace_id=ctx.workspace.id,
            user_id=ctx.user.id,
            event_type="doc_processed",
        )
    )
    db.commit()
    db.refresh(doc)

    return {
        "id": doc.id,
        "title": doc.title,
        "filename": doc.filename,
        "size_bytes": doc.size_bytes,
        "page_count": doc.page_count,
        "processing_status": doc.processing_status,
        "extracted_preview": doc.extracted_text[:600],
    }


class DocumentCompareIn(BaseModel):
    doc_a_id: str
    doc_b_id: str


@router.post("/documents/compare")
def compare_documents(
    payload: DocumentCompareIn,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    doc_a = (
        db.query(Document)
        .filter(Document.id == payload.doc_a_id, Document.workspace_id == ctx.workspace.id, Document.deleted_at.is_(None))
        .first()
    )
    doc_b = (
        db.query(Document)
        .filter(Document.id == payload.doc_b_id, Document.workspace_id == ctx.workspace.id, Document.deleted_at.is_(None))
        .first()
    )
    if not doc_a or not doc_b:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="One or both documents not found")

    vec_a = _build_term_vector(doc_a.extracted_text, 50)
    vec_b = _build_term_vector(doc_b.extracted_text, 50)
    shared = sorted(set(vec_a) & set(vec_b))
    only_a = sorted(set(vec_a) - set(vec_b))[:15]
    only_b = sorted(set(vec_b) - set(vec_a))[:15]

    return {
        "doc_a": {"id": doc_a.id, "title": doc_a.title, "pages": doc_a.page_count, "chars": len(doc_a.extracted_text)},
        "doc_b": {"id": doc_b.id, "title": doc_b.title, "pages": doc_b.page_count, "chars": len(doc_b.extracted_text)},
        "similarity_score": _cosine_vectors(vec_a, vec_b),
        "shared_terms": shared[:20],
        "unique_to_a": only_a,
        "unique_to_b": only_b,
    }


@router.get("/documents/{doc_id}")
def get_document(
    doc_id: str,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    doc = (
        db.query(Document)
        .filter(Document.id == doc_id, Document.workspace_id == ctx.workspace.id, Document.deleted_at.is_(None))
        .first()
    )
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found")

    annotations = (
        db.query(DocumentAnnotation)
        .filter(DocumentAnnotation.document_id == doc.id)
        .order_by(DocumentAnnotation.page_number.asc())
        .all()
    )
    return {
        "id": doc.id,
        "title": doc.title,
        "filename": doc.filename,
        "mime_type": doc.mime_type,
        "size_bytes": doc.size_bytes,
        "page_count": doc.page_count,
        "pages": json.loads(doc.pages_json or "[]"),
        "extracted_text": doc.extracted_text,
        "processing_status": doc.processing_status,
        "annotations": [
            {
                "id": a.id,
                "page_number": a.page_number,
                "highlight_text": a.highlight_text,
                "note_text": a.note_text,
                "kind": a.kind,
            }
            for a in annotations
        ],
    }


@router.get("/documents/{doc_id}/search")
def search_within_document(
    doc_id: str,
    q: str = Query(min_length=1, max_length=200),
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    doc = (
        db.query(Document)
        .filter(Document.id == doc_id, Document.workspace_id == ctx.workspace.id, Document.deleted_at.is_(None))
        .first()
    )
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found")

    pages: List[str] = json.loads(doc.pages_json or "[]")
    needle = q.strip().lower()
    matches = []
    for idx, page_text in enumerate(pages):
        pos = page_text.lower().find(needle)
        if pos != -1:
            start = max(0, pos - 60)
            end = min(len(page_text), pos + len(needle) + 120)
            matches.append({"page_number": idx + 1, "snippet": page_text[start:end].strip()})
    return {"doc_id": doc.id, "query": q, "matches": matches}


class DocumentAIActionIn(BaseModel):
    action: Literal["summarize", "key_points", "flashcards", "ask"]
    question: Optional[str] = None


@router.post("/documents/{doc_id}/ai-action")
async def document_ai_action(
    doc_id: str,
    payload: DocumentAIActionIn,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    doc = (
        db.query(Document)
        .filter(Document.id == doc_id, Document.workspace_id == ctx.workspace.id, Document.deleted_at.is_(None))
        .first()
    )
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found")

    pages: List[str] = json.loads(doc.pages_json or "[]")
    provider = _default_provider(db, ctx.workspace.id)
    mode = "local_grounded_extractor"
    result_text = ""

    if provider and provider.encrypted_api_key and provider.provider_type != "bedrock":
        prompts = {
            "summarize": "Summarize this document concisely. Cite page numbers [p. X] when referencing passages.",
            "key_points": "Extract key points and definitions with page numbers [p. X].",
            "flashcards": "Generate 5 Q&A study flashcards grounded strictly in the document with [p. X] references.",
            "ask": f"Answer strictly using the document content and cite [p. X]. Question: {payload.question or ''}",
        }
        numbered_pages = "\n\n".join(f"[p. {i + 1}]\n{p[:1800]}" for i, p in enumerate(pages[:6]))
        try:
            res = await generate_completion(
                provider,
                [
                    {"role": "system", "content": prompts[payload.action]},
                    {"role": "user", "content": f"Document: {doc.title}\n\n{numbered_pages}"},
                ],
                provider.default_model_id,
            )
            mode = f"provider:{provider.display_name}"
            result_text = res.content
        except ValueError:
            mode = "local_grounded_fallback"

    if not result_text:
        if payload.action == "ask" and payload.question:
            scored = []
            for idx, p in enumerate(pages):
                score = _cosine_text_similarity(payload.question, p)
                if score > 0:
                    scored.append((score, idx + 1, p[:300].strip()))
            scored.sort(reverse=True)
            result_text = (
                "\n\n".join(f"[p. {pg}] (score {sc}): {snip}" for sc, pg, snip in scored[:3])
                or "No matching passages found in document text."
            )
        elif payload.action == "flashcards":
            cards = []
            for idx, p in enumerate(pages[:5]):
                first_line = next((ln.strip() for ln in p.splitlines() if ln.strip()), "")
                if first_line:
                    cards.append(f"Q: What does page {idx + 1} cover?\nA: {first_line[:220]} [p. {idx + 1}]")
            result_text = "\n\n".join(cards) or "Document has no extractable text for flashcards."
        else:
            bullets = []
            for idx, p in enumerate(pages[:6]):
                lines = [ln.strip() for ln in p.splitlines() if ln.strip()]
                if lines:
                    bullets.append(f"- [p. {idx + 1}] {lines[0][:240]}")
            result_text = "\n".join(bullets) or "Document has no extractable text."

    return {
        "doc_id": doc.id,
        "action": payload.action,
        "mode": mode,
        "result_text": result_text,
    }


@router.get("/documents/{doc_id}/export")
def export_document_notes(
    doc_id: str,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    doc = (
        db.query(Document)
        .filter(Document.id == doc_id, Document.workspace_id == ctx.workspace.id, Document.deleted_at.is_(None))
        .first()
    )
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found")
    anns = (
        db.query(DocumentAnnotation)
        .filter(DocumentAnnotation.document_id == doc.id)
        .order_by(DocumentAnnotation.page_number.asc())
        .all()
    )
    lines = [f"# {doc.title}\n", f"- File: `{doc.filename}`", f"- Pages: {doc.page_count}\n", "## Annotations\n"]
    for a in anns:
        lines.append(f"- **[p. {a.page_number} · {a.kind}]** {a.highlight_text} {a.note_text}".strip())
    return {"filename": f"{doc.title[:40]}-notes.md", "markdown": "\n".join(lines)}


class AnnotationCreate(BaseModel):
    page_number: int = Field(default=1, ge=1)
    highlight_text: str = ""
    note_text: str = ""
    kind: Literal["highlight", "bookmark", "note"] = "highlight"


@router.post("/documents/{doc_id}/annotations", status_code=status.HTTP_201_CREATED)
def add_annotation(
    doc_id: str,
    payload: AnnotationCreate,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    doc = (
        db.query(Document)
        .filter(Document.id == doc_id, Document.workspace_id == ctx.workspace.id, Document.deleted_at.is_(None))
        .first()
    )
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found")

    ann = DocumentAnnotation(
        document_id=doc.id,
        workspace_id=ctx.workspace.id,
        page_number=payload.page_number,
        highlight_text=payload.highlight_text,
        note_text=payload.note_text,
        kind=payload.kind,
    )
    db.add(ann)
    db.commit()
    db.refresh(ann)
    return {
        "id": ann.id,
        "page_number": ann.page_number,
        "highlight_text": ann.highlight_text,
        "note_text": ann.note_text,
        "kind": ann.kind,
    }


@router.delete("/documents/{doc_id}/annotations/{ann_id}")
def delete_annotation(
    doc_id: str,
    ann_id: str,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    ann = (
        db.query(DocumentAnnotation)
        .filter(
            DocumentAnnotation.id == ann_id,
            DocumentAnnotation.document_id == doc_id,
            DocumentAnnotation.workspace_id == ctx.workspace.id,
        )
        .first()
    )
    if not ann:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Annotation not found")
    db.delete(ann)
    db.commit()
    return {"status": "deleted", "id": ann_id}


@router.delete("/documents/{doc_id}")
def delete_document(
    doc_id: str,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    doc = (
        db.query(Document)
        .filter(Document.id == doc_id, Document.workspace_id == ctx.workspace.id, Document.deleted_at.is_(None))
        .first()
    )
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found")
    doc.deleted_at = utc_now()
    LocalStorageBackend().delete(doc.storage_key)
    db.commit()
    return {"status": "deleted", "id": doc_id}


# ---------- Research Studio ----------

class ResearchCreate(BaseModel):
    title: str = Field(min_length=1, max_length=240)
    question: str = ""


class ResearchUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=240)
    question: Optional[str] = None
    status: Optional[str] = None
    report_markdown: Optional[str] = None


class ResearchSourceCreate(BaseModel):
    source_type: Literal["webpage", "document", "note", "video", "manual"]
    title: str = Field(min_length=1, max_length=240)
    source_url: Optional[str] = Field(default=None, max_length=1000)
    document_id: Optional[str] = None
    extracted_content: str = ""


class ResearchEvidenceCreate(BaseModel):
    source_id: Optional[str] = None
    claim: str = Field(min_length=1)
    quote: str = ""
    page_reference: Optional[str] = None
    timestamp_reference: Optional[str] = None
    verification_status: Literal["sourced_fact", "user_claim", "ai_suggestion", "unverified"] = "sourced_fact"


class ResearchAskIn(BaseModel):
    question: str = Field(min_length=2, max_length=2000)


@router.get("/research")
def list_research(
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> list[dict]:
    rows = (
        db.query(ResearchProject)
        .filter(ResearchProject.workspace_id == ctx.workspace.id, ResearchProject.deleted_at.is_(None))
        .order_by(ResearchProject.updated_at.desc())
        .all()
    )
    return [
        {
            "id": r.id,
            "title": r.title,
            "question": r.question,
            "status": r.status,
            "created_at": r.created_at.isoformat(),
        }
        for r in rows
    ]


@router.post("/research", status_code=status.HTTP_201_CREATED)
def create_research(
    payload: ResearchCreate,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    rp = ResearchProject(
        workspace_id=ctx.workspace.id,
        creator_id=ctx.user.id,
        title=payload.title.strip(),
        question=payload.question.strip(),
    )
    db.add(rp)
    db.commit()
    db.refresh(rp)
    return {"id": rp.id, "title": rp.title, "question": rp.question, "status": rp.status}


@router.patch("/research/{project_id}")
def update_research(
    project_id: str,
    payload: ResearchUpdate,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    rp = (
        db.query(ResearchProject)
        .filter(ResearchProject.id == project_id, ResearchProject.workspace_id == ctx.workspace.id, ResearchProject.deleted_at.is_(None))
        .first()
    )
    if not rp:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Research project not found")
    if payload.title is not None:
        rp.title = payload.title.strip()
    if payload.question is not None:
        rp.question = payload.question.strip()
    if payload.status is not None:
        rp.status = payload.status
    if payload.report_markdown is not None:
        rp.report_markdown = payload.report_markdown
    db.commit()
    db.refresh(rp)
    return {"id": rp.id, "title": rp.title, "question": rp.question, "status": rp.status}


@router.get("/research/{project_id}")
def get_research_detail(
    project_id: str,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    rp = (
        db.query(ResearchProject)
        .filter(ResearchProject.id == project_id, ResearchProject.workspace_id == ctx.workspace.id, ResearchProject.deleted_at.is_(None))
        .first()
    )
    if not rp:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Research project not found")

    sources = db.query(ResearchSource).filter(ResearchSource.research_project_id == rp.id).all()
    evidence = db.query(ResearchEvidence).filter(ResearchEvidence.research_project_id == rp.id).all()
    return {
        "id": rp.id,
        "title": rp.title,
        "question": rp.question,
        "status": rp.status,
        "report_markdown": rp.report_markdown,
        "sources": [
            {
                "id": s.id,
                "source_type": s.source_type,
                "title": s.title,
                "source_url": s.source_url,
                "captured_at": s.captured_at.isoformat(),
                "extracted_content": s.extracted_content,
            }
            for s in sources
        ],
        "evidence": [
            {
                "id": e.id,
                "source_id": e.source_id,
                "claim": e.claim,
                "quote": e.quote,
                "page_reference": e.page_reference,
                "timestamp_reference": e.timestamp_reference,
                "verification_status": e.verification_status,
            }
            for e in evidence
        ],
    }


@router.post("/research/{project_id}/sources", status_code=status.HTTP_201_CREATED)
def add_research_source(
    project_id: str,
    payload: ResearchSourceCreate,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    rp = (
        db.query(ResearchProject)
        .filter(ResearchProject.id == project_id, ResearchProject.workspace_id == ctx.workspace.id, ResearchProject.deleted_at.is_(None))
        .first()
    )
    if not rp:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Research project not found")

    src = ResearchSource(
        research_project_id=rp.id,
        workspace_id=ctx.workspace.id,
        source_type=payload.source_type,
        title=payload.title.strip(),
        source_url=payload.source_url,
        document_id=payload.document_id,
        captured_at=utc_now(),
        extracted_content=payload.extracted_content,
    )
    db.add(src)
    db.commit()
    db.refresh(src)
    return {
        "id": src.id,
        "title": src.title,
        "source_type": src.source_type,
        "source_url": src.source_url,
        "captured_at": src.captured_at.isoformat(),
    }


@router.delete("/research/{project_id}/sources/{source_id}")
def delete_research_source(
    project_id: str,
    source_id: str,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    src = (
        db.query(ResearchSource)
        .filter(
            ResearchSource.id == source_id,
            ResearchSource.research_project_id == project_id,
            ResearchSource.workspace_id == ctx.workspace.id,
        )
        .first()
    )
    if not src:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Source not found")
    db.delete(src)
    db.commit()
    return {"status": "deleted", "id": source_id}


@router.post("/research/{project_id}/evidence", status_code=status.HTTP_201_CREATED)
def add_research_evidence(
    project_id: str,
    payload: ResearchEvidenceCreate,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    rp = (
        db.query(ResearchProject)
        .filter(ResearchProject.id == project_id, ResearchProject.workspace_id == ctx.workspace.id, ResearchProject.deleted_at.is_(None))
        .first()
    )
    if not rp:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Research project not found")

    ev = ResearchEvidence(
        research_project_id=rp.id,
        workspace_id=ctx.workspace.id,
        source_id=payload.source_id,
        claim=payload.claim,
        quote=payload.quote,
        page_reference=payload.page_reference,
        timestamp_reference=payload.timestamp_reference,
        verification_status=payload.verification_status,
    )
    db.add(ev)
    db.commit()
    db.refresh(ev)
    return {
        "id": ev.id,
        "claim": ev.claim,
        "verification_status": ev.verification_status,
        "page_reference": ev.page_reference,
    }


@router.delete("/research/{project_id}/evidence/{evidence_id}")
def delete_research_evidence(
    project_id: str,
    evidence_id: str,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    ev = (
        db.query(ResearchEvidence)
        .filter(
            ResearchEvidence.id == evidence_id,
            ResearchEvidence.research_project_id == project_id,
            ResearchEvidence.workspace_id == ctx.workspace.id,
        )
        .first()
    )
    if not ev:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Evidence not found")
    db.delete(ev)
    db.commit()
    return {"status": "deleted", "id": evidence_id}


@router.post("/research/{project_id}/ask")
async def ask_research_sources(
    project_id: str,
    payload: ResearchAskIn,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    rp = (
        db.query(ResearchProject)
        .filter(ResearchProject.id == project_id, ResearchProject.workspace_id == ctx.workspace.id, ResearchProject.deleted_at.is_(None))
        .first()
    )
    if not rp:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Research project not found")

    sources = db.query(ResearchSource).filter(ResearchSource.research_project_id == rp.id).all()
    if not sources:
        return {"mode": "no_sources", "answer": "Add at least one source before asking across sources.", "citations": []}

    ranked = sorted(
        sources,
        key=lambda s: _cosine_text_similarity(payload.question, f"{s.title} {s.extracted_content}"),
        reverse=True,
    )
    citations = [
        {"source_id": s.id, "title": s.title, "source_url": s.source_url, "captured_at": s.captured_at.isoformat()}
        for s in ranked[:5]
    ]

    provider = _default_provider(db, ctx.workspace.id)
    if provider and provider.encrypted_api_key and provider.provider_type != "bedrock":
        src_context = "\n\n".join(
            f"[Source: {s.title} | URL: {s.source_url or 'N/A'}]\n{s.extracted_content[:1500]}"
            for s in ranked[:5]
        )
        try:
            res = await generate_completion(
                provider,
                [
                    {
                        "role": "system",
                        "content": "Answer using only the provided sources. Never invent citations, URLs, or page numbers.",
                    },
                    {"role": "user", "content": f"Question: {payload.question}\n\n{src_context}"},
                ],
                provider.default_model_id,
            )
            return {"mode": f"provider:{provider.display_name}", "answer": res.content, "citations": citations}
        except ValueError:
            pass

    top_snippets = [
        f"- **{s.title}** ({s.source_url or 'local source'}): {(s.extracted_content or 'No extracted excerpt')[:240]}"
        for s in ranked[:3]
    ]
    return {
        "mode": "local_source_retrieval",
        "answer": "Relevant excerpts from project sources:\n" + "\n".join(top_snippets),
        "citations": citations[:3],
    }


@router.post("/research/{project_id}/compare-claims")
def compare_research_claims(
    project_id: str,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    rp = (
        db.query(ResearchProject)
        .filter(ResearchProject.id == project_id, ResearchProject.workspace_id == ctx.workspace.id, ResearchProject.deleted_at.is_(None))
        .first()
    )
    if not rp:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Research project not found")

    evidence = db.query(ResearchEvidence).filter(ResearchEvidence.research_project_id == rp.id).all()
    neg_words = {"not", "never", "no", "fails", "cannot", "contradicts", "disproves", "false"}
    potential_contradictions = []

    for i in range(len(evidence)):
        for j in range(i + 1, len(evidence)):
            a, b = evidence[i], evidence[j]
            sim = _cosine_text_similarity(a.claim, b.claim)
            tok_a = set(_WORD_RE.findall(a.claim.lower()))
            tok_b = set(_WORD_RE.findall(b.claim.lower()))
            neg_diff = bool((tok_a & neg_words) ^ (tok_b & neg_words))
            if sim >= 0.25 and neg_diff:
                potential_contradictions.append(
                    {
                        "claim_a": {"id": a.id, "claim": a.claim, "status": a.verification_status},
                        "claim_b": {"id": b.id, "claim": b.claim, "status": b.verification_status},
                        "topic_overlap": sim,
                        "note": "Shared topic with opposing negation cue — review manually.",
                    }
                )

    return {
        "project_id": rp.id,
        "evidence_count": len(evidence),
        "potential_contradictions": potential_contradictions,
    }


@router.post("/research/{project_id}/generate-report")
def generate_research_report(
    project_id: str,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    rp = (
        db.query(ResearchProject)
        .filter(ResearchProject.id == project_id, ResearchProject.workspace_id == ctx.workspace.id, ResearchProject.deleted_at.is_(None))
        .first()
    )
    if not rp:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Research project not found")

    sources = db.query(ResearchSource).filter(ResearchSource.research_project_id == rp.id).all()
    evidence = db.query(ResearchEvidence).filter(ResearchEvidence.research_project_id == rp.id).all()
    src_map = {s.id: s for s in sources}

    lines = [
        f"# {rp.title}\n",
        f"**Research Question:** {rp.question or 'Not specified'}\n",
        "## Evidence by Verification Status\n",
    ]
    for status_label, heading in [
        ("sourced_fact", "Sourced Facts"),
        ("user_claim", "User Claims"),
        ("ai_suggestion", "AI Suggestions (Requires Review)"),
        ("unverified", "Unverified Assumptions"),
    ]:
        items = [e for e in evidence if e.verification_status == status_label]
        if items:
            lines.append(f"### {heading}")
            for e in items:
                src = src_map.get(e.source_id) if e.source_id else None
                cite = ""
                if src:
                    cite = f" — *Source: {src.title}"
                    if e.page_reference:
                        cite += f", {e.page_reference}"
                    if src.source_url:
                        cite += f" ({src.source_url})"
                    cite += "*"
                lines.append(f"- {e.claim}{cite}")
            lines.append("")

    lines.append("## Sources Library")
    for s in sources:
        lines.append(f"- **{s.title}** [{s.source_type}] · Captured {s.captured_at.date().isoformat()} · {s.source_url or 'no URL'}")

    report_md = "\n".join(lines)
    rp.report_markdown = report_md
    db.commit()
    return {"project_id": rp.id, "filename": f"{rp.title[:40]}-report.md", "report_markdown": report_md}


# ---------- Knowledge Library ----------

class KnowledgeCreate(BaseModel):
    title: str = Field(min_length=1, max_length=240)
    content_text: str = Field(min_length=1)
    source_kind: Literal["note", "document", "research", "browser_capture", "manual"] = "manual"
    source_id: Optional[str] = None
    tags: List[str] = Field(default_factory=list)
    scope: Literal["personal", "workspace", "temporary"] = "workspace"
    is_verified_source: bool = True


class KnowledgeUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=240)
    content_text: Optional[str] = None
    tags: Optional[List[str]] = None
    scope: Optional[Literal["personal", "workspace", "temporary"]] = None
    is_verified_source: Optional[bool] = None


@router.get("/knowledge")
def list_knowledge(
    q: Optional[str] = Query(default=None),
    scope: Optional[str] = Query(default=None),
    tag: Optional[str] = Query(default=None),
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> list[dict]:
    query = db.query(KnowledgeItem).filter(
        KnowledgeItem.workspace_id == ctx.workspace.id,
        KnowledgeItem.deleted_at.is_(None),
    )
    if scope:
        query = query.filter(KnowledgeItem.scope == scope)
    rows = query.order_by(KnowledgeItem.updated_at.desc()).all()

    q_vec = _build_term_vector(q, 50) if q else {}
    items = []
    for k in rows:
        tags = json.loads(k.tags_json or "[]")
        if tag and tag not in tags:
            continue
        k_vec = json.loads(k.embedding_json) if k.embedding_json else _build_term_vector(f"{k.title} {k.content_text}")
        score = _cosine_vectors(q_vec, k_vec) if q else 1.0
        items.append(
            {
                "id": k.id,
                "title": k.title,
                "content_text": k.content_text,
                "source_kind": k.source_kind,
                "source_id": k.source_id,
                "tags": tags,
                "scope": k.scope,
                "is_verified_source": k.is_verified_source,
                "relevance_score": score,
                "created_at": k.created_at.isoformat(),
            }
        )
    if q:
        items = [
            i
            for i in items
            if i["relevance_score"] > 0
            or q.lower() in i["title"].lower()
            or q.lower() in i["content_text"].lower()
        ]
        items.sort(key=lambda x: x["relevance_score"], reverse=True)
    return items


@router.post("/knowledge", status_code=status.HTTP_201_CREATED)
def add_knowledge(
    payload: KnowledgeCreate,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    digest = hashlib.sha256(payload.content_text.strip().encode("utf-8")).hexdigest()
    duplicate = (
        db.query(KnowledgeItem)
        .filter(
            KnowledgeItem.workspace_id == ctx.workspace.id,
            KnowledgeItem.content_hash == digest,
            KnowledgeItem.deleted_at.is_(None),
        )
        .first()
    )
    if duplicate:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Duplicate knowledge item detected (existing id: {duplicate.id})",
        )

    vec = _build_term_vector(f"{payload.title} {payload.content_text}")
    item = KnowledgeItem(
        workspace_id=ctx.workspace.id,
        source_kind=payload.source_kind,
        source_id=payload.source_id,
        title=payload.title.strip(),
        content_text=payload.content_text,
        tags_json=json.dumps(payload.tags),
        scope=payload.scope,
        is_verified_source=payload.is_verified_source,
        content_hash=digest,
        embedding_json=json.dumps(vec),
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return {
        "id": item.id,
        "title": item.title,
        "scope": item.scope,
        "is_verified_source": item.is_verified_source,
        "content_hash": item.content_hash,
    }


@router.patch("/knowledge/{item_id}")
def update_knowledge(
    item_id: str,
    payload: KnowledgeUpdate,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    item = (
        db.query(KnowledgeItem)
        .filter(KnowledgeItem.id == item_id, KnowledgeItem.workspace_id == ctx.workspace.id, KnowledgeItem.deleted_at.is_(None))
        .first()
    )
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Knowledge item not found")
    if payload.title is not None:
        item.title = payload.title.strip()
    if payload.content_text is not None:
        item.content_text = payload.content_text
        item.content_hash = hashlib.sha256(payload.content_text.strip().encode("utf-8")).hexdigest()
    if payload.tags is not None:
        item.tags_json = json.dumps(payload.tags)
    if payload.scope is not None:
        item.scope = payload.scope
    if payload.is_verified_source is not None:
        item.is_verified_source = payload.is_verified_source
    item.embedding_json = json.dumps(_build_term_vector(f"{item.title} {item.content_text}"))
    db.commit()
    return {"id": item.id, "title": item.title, "scope": item.scope, "is_verified_source": item.is_verified_source}


@router.delete("/knowledge/{item_id}")
def delete_knowledge(
    item_id: str,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    item = (
        db.query(KnowledgeItem)
        .filter(KnowledgeItem.id == item_id, KnowledgeItem.workspace_id == ctx.workspace.id, KnowledgeItem.deleted_at.is_(None))
        .first()
    )
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Knowledge item not found")
    item.deleted_at = utc_now()
    db.commit()
    return {"status": "deleted", "id": item_id}


@router.get("/knowledge/{item_id}/related")
def related_knowledge_backlinks(
    item_id: str,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> dict:
    item = (
        db.query(KnowledgeItem)
        .filter(KnowledgeItem.id == item_id, KnowledgeItem.workspace_id == ctx.workspace.id, KnowledgeItem.deleted_at.is_(None))
        .first()
    )
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Knowledge item not found")

    target_vec = json.loads(item.embedding_json) if item.embedding_json else _build_term_vector(f"{item.title} {item.content_text}")
    ws = ctx.workspace.id

    siblings = (
        db.query(KnowledgeItem)
        .filter(KnowledgeItem.workspace_id == ws, KnowledgeItem.id != item.id, KnowledgeItem.deleted_at.is_(None))
        .all()
    )
    related_kb = []
    for s in siblings:
        s_vec = json.loads(s.embedding_json) if s.embedding_json else _build_term_vector(f"{s.title} {s.content_text}")
        score = _cosine_vectors(target_vec, s_vec)
        if score >= 0.15:
            related_kb.append({"id": s.id, "title": s.title, "score": score})

    notes = db.query(Note).filter(Note.workspace_id == ws, Note.deleted_at.is_(None)).all()
    related_notes = []
    for n in notes:
        score = _cosine_vectors(target_vec, _build_term_vector(f"{n.title} {n.content_markdown}"))
        if score >= 0.15 or item.title.lower() in n.content_markdown.lower():
            related_notes.append({"id": n.id, "title": n.title, "score": score})

    docs = db.query(Document).filter(Document.workspace_id == ws, Document.deleted_at.is_(None)).all()
    related_docs = []
    for d in docs:
        score = _cosine_vectors(target_vec, _build_term_vector(f"{d.title} {d.extracted_text[:2000]}"))
        if score >= 0.15:
            related_docs.append({"id": d.id, "title": d.title, "score": score})

    related_kb.sort(key=lambda x: x["score"], reverse=True)
    related_notes.sort(key=lambda x: x["score"], reverse=True)
    related_docs.sort(key=lambda x: x["score"], reverse=True)

    return {
        "item_id": item.id,
        "related_knowledge": related_kb[:5],
        "backlink_notes": related_notes[:5],
        "related_documents": related_docs[:5],
    }
