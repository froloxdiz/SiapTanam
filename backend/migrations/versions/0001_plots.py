"""create plots table

Revision ID: 0001
Revises:
"""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "plots",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("latitude", sa.Float()),
        sa.Column("longitude", sa.Float()),
        sa.Column("location_text", sa.String(200)),
        sa.Column("area_m2", sa.Numeric(12, 2)),
        sa.Column("previous_crop", sa.String(80)),
        sa.Column("water_source", sa.String(20)),
        sa.Column("notes", sa.Text()),
        sa.Column("photo_key", sa.String(255)),
        sa.Column("photo_content_type", sa.String(50)),
        sa.Column("external_ref", sa.String(100)),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("latitude between -90 and 90", name="ck_plots_latitude"),
        sa.CheckConstraint("longitude between -180 and 180", name="ck_plots_longitude"),
        sa.CheckConstraint("area_m2 > 0", name="ck_plots_area_positive"),
    )
    op.create_index("ix_plots_external_ref", "plots", ["external_ref"])
    op.create_index("ix_plots_created_at", "plots", ["created_at"])


def downgrade() -> None:
    op.drop_index("ix_plots_created_at", table_name="plots")
    op.drop_index("ix_plots_external_ref", table_name="plots")
    op.drop_table("plots")
