"""soil_analyses, crop_suitability_runs, crop_suitability_items

Revision ID: 0005
Revises: 0004
"""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0005"
down_revision = "0004"
branch_labels = None
depends_on = None

UUID = postgresql.UUID(as_uuid=True)


def upgrade() -> None:
    op.create_table(
        "soil_analyses",
        sa.Column("id", UUID, primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("plot_id", UUID, sa.ForeignKey("plots.id", ondelete="CASCADE"), nullable=False),
        sa.Column("photo_id", UUID, sa.ForeignKey("plot_photos.id", ondelete="SET NULL")),
        sa.Column("soil_type", sa.String(40), nullable=False),
        sa.Column("confidence_label", sa.String(10), nullable=False),
        sa.Column("confidence_score", sa.Float(), nullable=False),
        sa.Column("warna_tanah", sa.String(40), nullable=False),
        sa.Column("tekstur", sa.String(40), nullable=False),
        sa.Column("tampak_lembap", sa.String(40), nullable=False),
        sa.Column("is_sample_data", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_soil_analyses_plot_created", "soil_analyses", ["plot_id", "created_at"])

    op.create_table(
        "crop_suitability_runs",
        sa.Column("id", UUID, primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("plot_id", UUID, sa.ForeignKey("plots.id", ondelete="CASCADE"), nullable=False),
        sa.Column("soil_analysis_id", UUID, sa.ForeignKey("soil_analyses.id", ondelete="SET NULL")),
        sa.Column("reading_id", sa.BigInteger(), sa.ForeignKey("sensor_readings.id", ondelete="SET NULL")),
        sa.Column("inputs", postgresql.JSONB(), nullable=False),
        sa.Column("factors_used", postgresql.JSONB(), nullable=False),
        sa.Column("is_sample_data", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_suitability_runs_plot_created", "crop_suitability_runs", ["plot_id", "created_at"])

    op.create_table(
        "crop_suitability_items",
        sa.Column("id", sa.BigInteger(), primary_key=True, autoincrement=True),
        sa.Column("run_id", UUID, sa.ForeignKey("crop_suitability_runs.id", ondelete="CASCADE"), nullable=False),
        sa.Column("crop_profile_id", UUID, sa.ForeignKey("crop_profiles.id", ondelete="SET NULL")),
        sa.Column("crop_key", sa.String(40), nullable=False),
        sa.Column("crop_name", sa.String(80), nullable=False),
        sa.Column("rank", sa.Integer(), nullable=False),
        sa.Column("score", sa.Integer(), nullable=False),
        sa.Column("tier", sa.String(20), nullable=False),
        sa.Column("factor_scores", postgresql.JSONB(), nullable=False),
        sa.UniqueConstraint("run_id", "rank", name="uq_suitability_items_run_rank"),
        sa.CheckConstraint("score between 0 and 100", name="ck_suitability_items_score"),
    )


def downgrade() -> None:
    op.drop_table("crop_suitability_items")
    op.drop_index("ix_suitability_runs_plot_created", table_name="crop_suitability_runs")
    op.drop_table("crop_suitability_runs")
    op.drop_index("ix_soil_analyses_plot_created", table_name="soil_analyses")
    op.drop_table("soil_analyses")
