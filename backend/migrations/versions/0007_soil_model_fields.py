"""soil_analyses: probabilities and model_name (result of the trained soil photo model)

Revision ID: 0007
Revises: 0006
"""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0007"
down_revision = "0006"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("soil_analyses", sa.Column("probabilities", postgresql.JSONB(), nullable=True))
    op.add_column("soil_analyses", sa.Column("model_name", sa.String(80), nullable=True))


def downgrade() -> None:
    op.drop_column("soil_analyses", "model_name")
    op.drop_column("soil_analyses", "probabilities")
