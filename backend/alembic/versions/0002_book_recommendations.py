"""add book_recommendations table and recommendation_count column

Revision ID: 0002
Revises: 0001
Create Date: 2026-05-31

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = "0002"
down_revision: Union[str, None] = "0001"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("books", sa.Column("recommendation_count", sa.Integer, nullable=False, server_default="0"))

    op.create_table(
        "book_recommendations",
        sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("book_id", sa.Integer, sa.ForeignKey("books.id", ondelete="CASCADE"), primary_key=True),
    )
    op.create_index("ix_book_recommendations_book_id", "book_recommendations", ["book_id"])


def downgrade() -> None:
    op.drop_table("book_recommendations")
    op.drop_column("books", "recommendation_count")
