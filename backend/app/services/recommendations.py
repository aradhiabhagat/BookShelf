"""
Recommendation engine with two signals:
  1. Content-based: books sharing categories with the user's top-rated books
  2. Collaborative: books highly rated by users whose taste overlaps with ours

The two scores are combined with a simple weighted sum and books already
reviewed/seen by the user are excluded.
"""
from collections import defaultdict
from typing import Optional

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.book import Book, BookCategory
from app.models.history import ReadingHistory
from app.models.review import Review
from app.models.user import User


def get_recommendations(db: Session, user: User, limit: int = 20) -> list[Book]:
    # Gather the user's reviews (need at least one to give meaningful recs)
    user_reviews = db.execute(
        select(Review.book_id, Review.rating).where(Review.user_id == user.id)
    ).all()

    reviewed_ids = {r.book_id for r in user_reviews}
    viewed_ids = {
        row.book_id
        for row in db.execute(
            select(ReadingHistory.book_id).where(ReadingHistory.user_id == user.id)
        ).all()
    }
    excluded_ids = reviewed_ids | viewed_ids

    # ── 1. Content-based ──────────────────────────────────────────────────────
    # Collect category_ids from books the user rated 4+
    liked_book_ids = [r.book_id for r in user_reviews if r.rating >= 4] or [
        r.book_id for r in user_reviews
    ]

    category_ids: list[int] = []
    if liked_book_ids:
        rows = db.execute(
            select(BookCategory.category_id).where(
                BookCategory.book_id.in_(liked_book_ids)
            )
        ).all()
        category_ids = list({r.category_id for r in rows})

    content_scores: dict[int, float] = defaultdict(float)
    if category_ids:
        # books that share categories, weighted by category overlap count
        overlap_rows = db.execute(
            select(BookCategory.book_id, func.count().label("overlap"))
            .where(
                BookCategory.category_id.in_(category_ids),
                BookCategory.book_id.notin_(excluded_ids),
            )
            .group_by(BookCategory.book_id)
        ).all()
        for row in overlap_rows:
            content_scores[row.book_id] += row.overlap * 1.0

    # ── 2. Collaborative ─────────────────────────────────────────────────────
    collab_scores: dict[int, float] = defaultdict(float)
    if reviewed_ids:
        # Find other users who also reviewed books in the user's reviewed set
        similar_users = db.execute(
            select(Review.user_id, func.count().label("overlap"))
            .where(
                Review.book_id.in_(reviewed_ids),
                Review.user_id != user.id,
            )
            .group_by(Review.user_id)
            .order_by(func.count().desc())
            .limit(50)
        ).all()

        similar_user_ids = [r.user_id for r in similar_users]
        if similar_user_ids:
            # Get their highly rated books we haven't seen
            collab_rows = db.execute(
                select(Review.book_id, func.avg(Review.rating).label("avg_r"))
                .where(
                    Review.user_id.in_(similar_user_ids),
                    Review.book_id.notin_(excluded_ids),
                    Review.rating >= 4,
                )
                .group_by(Review.book_id)
            ).all()
            for row in collab_rows:
                collab_scores[row.book_id] += float(row.avg_r)

    # ── 3. Merge and rank ─────────────────────────────────────────────────────
    all_ids = set(content_scores) | set(collab_scores)
    if not all_ids:
        # Cold start: fall back to globally popular books
        popular = (
            db.execute(
                select(Book)
                .where(Book.id.notin_(excluded_ids) if excluded_ids else True)
                .order_by(Book.review_count.desc(), Book.avg_rating.desc())
                .limit(limit)
            )
            .scalars()
            .all()
        )
        return list(popular)

    # Normalize each signal to [0, 1] then combine 60/40
    def normalize(scores: dict[int, float]) -> dict[int, float]:
        if not scores:
            return {}
        max_v = max(scores.values()) or 1
        return {k: v / max_v for k, v in scores.items()}

    norm_content = normalize(content_scores)
    norm_collab = normalize(collab_scores)

    combined = {
        bid: 0.6 * norm_content.get(bid, 0) + 0.4 * norm_collab.get(bid, 0)
        for bid in all_ids
    }
    top_ids = sorted(combined, key=lambda x: combined[x], reverse=True)[:limit]

    books_by_id = {
        b.id: b
        for b in db.execute(select(Book).where(Book.id.in_(top_ids))).scalars().all()
    }
    return [books_by_id[bid] for bid in top_ids if bid in books_by_id]
