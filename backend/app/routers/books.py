import math
from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.models.book import Book, BookCategory, BookRecommendation, Category
from app.models.history import ReadingHistory
from app.models.user import User
from app.schemas.book import BookListResponse, BookOut, BookSummary, CategoryOut
from app.services.auth import get_current_user, get_current_user_optional

router = APIRouter(prefix="/books", tags=["books"])


@router.get("/categories", response_model=list[CategoryOut])
def list_categories(db: Session = Depends(get_db)):
    cats = db.execute(select(Category).order_by(Category.name)).scalars().all()
    return cats


@router.get("", response_model=BookListResponse)
def list_books(
    q: Optional[str] = Query(None, description="Search title or author"),
    category: Optional[str] = Query(None, description="Category slug"),
    page: int = Query(1, ge=1),
    page_size: int = Query(24, ge=1, le=100),
    sort: str = Query("popular", pattern="^(popular|rating|newest|title)$"),
    db: Session = Depends(get_db),
):
    stmt = select(Book).options(selectinload(Book.categories))

    if q:
        pattern = f"%{q}%"
        stmt = stmt.where(or_(Book.title.ilike(pattern), Book.author.ilike(pattern)))

    if category:
        cat = db.execute(select(Category).where(Category.slug == category)).scalar_one_or_none()
        if cat:
            stmt = stmt.join(BookCategory, BookCategory.book_id == Book.id).where(
                BookCategory.category_id == cat.id
            )

    # Count before pagination
    count_stmt = select(func.count()).select_from(stmt.subquery())
    total = db.execute(count_stmt).scalar_one()

    sort_map = {
        "popular": Book.review_count.desc(),
        "rating": Book.avg_rating.desc().nullslast(),
        "newest": Book.published_year.desc().nullslast(),
        "title": Book.title.asc(),
    }
    stmt = stmt.order_by(sort_map[sort]).offset((page - 1) * page_size).limit(page_size)

    books = db.execute(stmt).scalars().unique().all()
    return BookListResponse(
        items=[BookSummary.model_validate(b) for b in books],
        total=total,
        page=page,
        page_size=page_size,
        total_pages=math.ceil(total / page_size) if total else 0,
    )


@router.get("/{book_id}", response_model=BookOut)
def get_book(
    book_id: int,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user_optional),
):
    book = db.execute(
        select(Book).options(selectinload(Book.categories)).where(Book.id == book_id)
    ).scalar_one_or_none()

    if not book:
        from fastapi import HTTPException
        raise HTTPException(status_code=404, detail="Book not found")

    user_has_recommended = False

    if current_user:
        from datetime import datetime, timezone

        # Upsert history
        existing = db.execute(
            select(ReadingHistory).where(
                ReadingHistory.user_id == current_user.id,
                ReadingHistory.book_id == book_id,
            )
        ).scalar_one_or_none()
        if existing:
            existing.viewed_at = datetime.now(timezone.utc)
        else:
            db.add(ReadingHistory(user_id=current_user.id, book_id=book_id))
        db.commit()

        # Check if user already recommended this book
        user_has_recommended = bool(
            db.execute(
                select(BookRecommendation).where(
                    BookRecommendation.user_id == current_user.id,
                    BookRecommendation.book_id == book_id,
                )
            ).scalar_one_or_none()
        )

    out = BookOut.model_validate(book)
    out.user_has_recommended = user_has_recommended
    return out


@router.get("/{book_id}/similar", response_model=list[BookSummary])
def similar_books(
    book_id: int,
    limit: int = Query(6, ge=1, le=20),
    db: Session = Depends(get_db),
):
    from fastapi import HTTPException
    # Get category IDs for this book
    cat_ids = [
        row[0]
        for row in db.execute(
            select(BookCategory.category_id).where(BookCategory.book_id == book_id)
        ).all()
    ]
    if not cat_ids:
        return []

    # Books sharing the most categories, ordered by overlap then popularity
    rows = (
        db.execute(
            select(Book, func.count(BookCategory.category_id).label("overlap"))
            .options(selectinload(Book.categories))
            .join(BookCategory, BookCategory.book_id == Book.id)
            .where(BookCategory.category_id.in_(cat_ids), Book.id != book_id)
            .group_by(Book.id)
            .order_by(func.count(BookCategory.category_id).desc(), Book.review_count.desc())
            .limit(limit)
        )
        .all()
    )
    return [BookSummary.model_validate(r[0]) for r in rows]


@router.post("/{book_id}/recommend", response_model=BookOut)
def toggle_recommend(
    book_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    from fastapi import HTTPException
    book = db.execute(
        select(Book).options(selectinload(Book.categories)).where(Book.id == book_id)
    ).scalar_one_or_none()
    if not book:
        raise HTTPException(status_code=404, detail="Book not found")

    existing = db.execute(
        select(BookRecommendation).where(
            BookRecommendation.user_id == current_user.id,
            BookRecommendation.book_id == book_id,
        )
    ).scalar_one_or_none()

    if existing:
        db.delete(existing)
        book.recommendation_count = max(0, (book.recommendation_count or 0) - 1)
        user_has_recommended = False
    else:
        db.add(BookRecommendation(user_id=current_user.id, book_id=book_id))
        book.recommendation_count = (book.recommendation_count or 0) + 1
        user_has_recommended = True

    db.commit()
    db.refresh(book)

    out = BookOut.model_validate(book)
    out.user_has_recommended = user_has_recommended
    return out
