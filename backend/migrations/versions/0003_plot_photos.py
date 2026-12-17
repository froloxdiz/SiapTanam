"""several photos per plot, plus village and landmark on plots

Revision ID: 0003
Revises: 0002
"""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("plots", sa.Column("village", sa.String(120)))    # Kampung / RW
    op.add_column("plots", sa.Column("landmark", sa.String(200)))   # Patokan (optional)

    op.create_table(
        "plot_photos",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("plot_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("plots.id", ondelete="CASCADE"), nullable=False),
        sa.Column("photo_key", sa.String(255), nullable=False),
        sa.Column("content_type", sa.String(50), nullable=False),
        # Reserved hook for Increment 3: the soil image model can write its result under this id.
        sa.Column("external_ref", sa.String(100)),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_plot_photos_plot_created", "plot_photos", ["plot_id", "created_at"])

    # Move the single photo that older versions kept on the plot row.
    op.execute(
        """
        insert into plot_photos (plot_id, photo_key, content_type, created_at)
        select id, photo_key, coalesce(photo_content_type, 'image/jpeg'), created_at
        from plots where photo_key is not null
        """
    )
    op.drop_column("plots", "photo_key")
    op.drop_column("plots", "photo_content_type")


def downgrade() -> None:
    op.add_column("plots", sa.Column("photo_key", sa.String(255)))
    op.add_column("plots", sa.Column("photo_content_type", sa.String(50)))
    op.execute(
        """
        update plots p set photo_key = x.photo_key, photo_content_type = x.content_type
        from (select distinct on (plot_id) plot_id, photo_key, content_type
              from plot_photos order by plot_id, created_at desc) x
        where x.plot_id = p.id
        """
    )
    op.drop_index("ix_plot_photos_plot_created", table_name="plot_photos")
    op.drop_table("plot_photos")
    op.drop_column("plots", "landmark")
    op.drop_column("plots", "village")
