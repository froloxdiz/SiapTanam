"""create sensor_readings table

Revision ID: 0002
Revises: 0001
"""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "sensor_readings",
        sa.Column("id", sa.BigInteger(), primary_key=True, autoincrement=True),
        sa.Column("plot_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("plots.id", ondelete="CASCADE"), nullable=False),
        sa.Column("device_id", sa.String(80)),
        sa.Column("recorded_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("soil_moisture_pct", sa.Float()),
        sa.Column("soil_temperature_c", sa.Float()),
        sa.Column("soil_ph", sa.Float()),
        sa.Column("soil_ec_ms_cm", sa.Float()),
        sa.Column("air_temperature_c", sa.Float()),
        sa.Column("air_humidity_pct", sa.Float()),
        sa.Column("rainfall_mm", sa.Float()),
        sa.Column("light_lux", sa.Float()),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("soil_moisture_pct between 0 and 100", name="ck_readings_moisture"),
        sa.CheckConstraint("soil_ph between 0 and 14", name="ck_readings_ph"),
        sa.CheckConstraint("air_humidity_pct between 0 and 100", name="ck_readings_humidity"),
    )
    op.create_index("ix_sensor_readings_plot_recorded", "sensor_readings", ["plot_id", "recorded_at"])


def downgrade() -> None:
    op.drop_index("ix_sensor_readings_plot_recorded", table_name="sensor_readings")
    op.drop_table("sensor_readings")
