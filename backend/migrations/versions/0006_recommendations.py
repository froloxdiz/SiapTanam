"""recommendations

Revision ID: 0006
Revises: 0005
"""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0006"
down_revision = "0005"
branch_labels = None
depends_on = None

UUID = postgresql.UUID(as_uuid=True)


def upgrade() -> None:
    op.create_table(
        "recommendations",
        sa.Column("id", UUID, primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("plot_id", UUID, sa.ForeignKey("plots.id", ondelete="CASCADE"), nullable=False),
        sa.Column("suitability_run_id", UUID, sa.ForeignKey("crop_suitability_runs.id", ondelete="CASCADE"), nullable=False),
        sa.Column("top_crop_key", sa.String(40), nullable=False),
        sa.Column("top_crop_name", sa.String(80), nullable=False),
        sa.Column("top_score", sa.Integer(), nullable=False),
        sa.Column("planting_start", sa.Date(), nullable=False),
        sa.Column("planting_end", sa.Date(), nullable=False),
        sa.Column("window_note", postgresql.JSONB(), nullable=False),
        sa.Column("risk_level", sa.String(10), nullable=False),
        sa.Column("rainfall_flag", sa.String(10), nullable=False),
        sa.Column("estimates", postgresql.JSONB(), nullable=False),
        sa.Column("reasons", postgresql.JSONB(), nullable=False),
        sa.Column("warnings", postgresql.JSONB(), nullable=False),
        sa.Column("is_sample_data", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_recommendations_plot_created", "recommendations", ["plot_id", "created_at"])


def downgrade() -> None:
    op.drop_index("ix_recommendations_plot_created", table_name="recommendations")
    op.drop_table("recommendations")
