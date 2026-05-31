from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.book import Book
from app.models.review import Review
from app.models.user import User
from app.schemas.book import BookOut, BookUpdate
from app.services.auth import require_admin

router = APIRouter(prefix="/admin", tags=["admin"])


@router.patch("/books/{book_id}", response_model=BookOut)
def update_book(
    book_id: int,
    body: BookUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    from sqlalchemy.orm import selectinload
    book = db.execute(
        select(Book).options(selectinload(Book.categories)).where(Book.id == book_id)
    ).scalar_one_or_none()
    if not book:
        raise HTTPException(status_code=404, detail="Book not found")

    for field, value in body.model_dump(exclude_none=True).items():
        setattr(book, field, value)
    db.commit()
    db.refresh(book)
    return book


@router.delete("/reviews/{review_id}", status_code=204)
def admin_delete_review(
    review_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    review = db.get(Review, review_id)
    if not review:
        raise HTTPException(status_code=404, detail="Review not found")

    book_id = review.book_id
    db.delete(review)
    db.commit()

    from sqlalchemy import func
    from app.models.book import Book
    row = db.execute(
        select(func.avg(Review.rating), func.count(Review.id))
        .where(Review.book_id == book_id)
    ).one()
    db.execute(
        Book.__table__.update()
        .where(Book.id == book_id)
        .values(avg_rating=row[0], review_count=row[1])
    )
    db.commit()
