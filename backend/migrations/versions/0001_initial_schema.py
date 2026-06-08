"""0001_initial_schema

Revision ID: 0001
Revises: 
Create Date: 2026-06-08

Baseline migration — creates all tables for the Data Pipeline Dependency Analyzer.
Tables: pipelines, pipeline_nodes, pipeline_edges, failure_events.
"""

from alembic import op
import sqlalchemy as sa

# revision identifiers
revision = "0001"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    # ── pipelines ────────────────────────────────────────────
    op.create_table(
        "pipelines",
        sa.Column("id",         sa.String(),  nullable=False, primary_key=True),
        sa.Column("name",       sa.String(),  nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=True,
                  server_default=sa.func.now()),
    )

    # ── pipeline_nodes ───────────────────────────────────────
    op.create_table(
        "pipeline_nodes",
        sa.Column("id",          sa.String(), nullable=False, primary_key=True),
        sa.Column("pipeline_id", sa.String(), sa.ForeignKey("pipelines.id"), nullable=False),
        sa.Column("name",        sa.String(), nullable=False),
        sa.Column("type",        sa.String(), nullable=False),
    )
    op.create_index("ix_pipeline_nodes_pipeline_id", "pipeline_nodes", ["pipeline_id"])

    # ── pipeline_edges ───────────────────────────────────────
    op.create_table(
        "pipeline_edges",
        sa.Column("id",          sa.Integer(), autoincrement=True, primary_key=True),
        sa.Column("pipeline_id", sa.String(),  sa.ForeignKey("pipelines.id"), nullable=False),
        sa.Column("source_id",   sa.String(),  nullable=False),
        sa.Column("target_id",   sa.String(),  nullable=False),
    )
    op.create_index("ix_pipeline_edges_pipeline_id", "pipeline_edges", ["pipeline_id"])

    # ── failure_events ───────────────────────────────────────
    op.create_table(
        "failure_events",
        sa.Column("id",             sa.Integer(), autoincrement=True, primary_key=True),
        sa.Column("pipeline_id",    sa.String(),  sa.ForeignKey("pipelines.id"), nullable=False),
        sa.Column("failed_node_id", sa.String(),  nullable=False),
        sa.Column("timestamp",      sa.DateTime(), nullable=True,
                  server_default=sa.func.now()),
    )
    op.create_index("ix_failure_events_pipeline_id", "failure_events", ["pipeline_id"])


def downgrade() -> None:
    op.drop_table("failure_events")
    op.drop_table("pipeline_edges")
    op.drop_table("pipeline_nodes")
    op.drop_table("pipelines")
