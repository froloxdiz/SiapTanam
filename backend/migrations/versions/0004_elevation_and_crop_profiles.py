"""plots.elevation_mdpl and the crop_profiles table

Revision ID: 0004
Revises: 0003
"""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Nullable, so every existing plot row stays valid.
    op.add_column("plots", sa.Column("elevation_mdpl", sa.Integer()))
    op.create_check_constraint("ck_plots_elevation", "plots", "elevation_mdpl between 0 and 5000")

    op.create_table(
        "crop_profiles",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("key", sa.String(40), nullable=False, unique=True),
        sa.Column("name", sa.String(80), nullable=False),
        sa.Column("ph_min", sa.Float(), nullable=False),
        sa.Column("ph_max", sa.Float(), nullable=False),
        sa.Column("ph_tol_max", sa.Float()),
        sa.Column("temp_min", sa.Float(), nullable=False),
        sa.Column("temp_max", sa.Float(), nullable=False),
        sa.Column("temp_tol_max", sa.Float()),
        sa.Column("moisture_min", sa.Float(), nullable=False),
        sa.Column("moisture_max", sa.Float(), nullable=False),
        sa.Column("elev_min", sa.Integer(), nullable=False),
        sa.Column("elev_max", sa.Integer(), nullable=False),
        sa.Column("soil_textures", postgresql.JSONB(), nullable=False),
        sa.Column("water_mm_week", sa.Float(), nullable=False),
        sa.Column("fertilizer_kg_100m2", sa.Float(), nullable=False),
        sa.Column("seed_per_m2", sa.Float(), nullable=False),
        sa.Column("seed_unit", sa.String(20), nullable=False),
        sa.Column("planting_note", postgresql.JSONB(), nullable=False),
        sa.Column("is_reference_value", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("source_note", postgresql.JSONB(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("crop_profiles")
    op.drop_constraint("ck_plots_elevation", "plots", type_="check")
    op.drop_column("plots", "elevation_mdpl")
