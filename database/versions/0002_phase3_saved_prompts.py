"""Add saved_prompts table and messages.attachments_json column.

Revision ID: 0002_phase3_saved_prompts
Revises: 0001_initial_schema
Create Date: 2026-12-18 14:30:00
"""
from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0002_phase3_saved_prompts"
down_revision = "0001_initial_schema"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if "messages" in inspector.get_table_names():
        cols = {c["name"] for c in inspector.get_columns("messages")}
        if "attachments_json" not in cols:
            op.add_column(
                "messages",
                sa.Column("attachments_json", sa.Text(), nullable=False, server_default="[]"),
            )

    if "saved_prompts" not in inspector.get_table_names():
        op.create_table(
            "saved_prompts",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column(
                "workspace_id",
                sa.String(36),
                sa.ForeignKey("workspaces.id", ondelete="CASCADE"),
                nullable=False,
            ),
            sa.Column(
                "user_id",
                sa.String(36),
                sa.ForeignKey("users.id", ondelete="CASCADE"),
                nullable=False,
            ),
            sa.Column("title", sa.String(120), nullable=False),
            sa.Column("category", sa.String(48), nullable=False),
            sa.Column("prompt_text", sa.Text(), nullable=False),
        )


def downgrade() -> None:
    op.drop_table("saved_prompts")
    op.drop_column("messages", "attachments_json")
