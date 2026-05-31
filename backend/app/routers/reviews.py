from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.models.book import Book
from app.models.review import Review
from app.models.user import User
from app.schemas.review import ReviewCreate, ReviewOut, ReviewUpdate
from app.services.auth import get_current_user

router = APIRouter(tags=["reviews"])


def _refresh_book_stats(db: Session, book_id: int) -> None:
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


@router.get("/books/{book_id}/reviews", response_model=list[ReviewOut])
def get_book_reviews(book_id: int, db: Session = Depends(get_db)):
    reviews = (
        db.execute(
            select(Review)
            .options(selectinload(Review.user))
            .where(Review.book_id == book_id)
            .order_by(Review.created_at.desc())
        )
        .scalars()
        .all()
    )
    return reviews


@router.post("/books/{book_id}/reviews", response_model=ReviewOut, status_code=201)
def create_review(
    book_id: int,
    body: ReviewCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if not db.get(Book, book_id):
        raise HTTPException(status_code=404, detail="Book not found")

    existing = db.execute(
        select(Review).where(Review.user_id == current_user.id, Review.book_id == book_id)
    ).scalar_one_or_none()
    if existing:
        raise HTTPException(status_code=409, detail="You already reviewed this book")

    review = Review(user_id=current_user.id, book_id=book_id, **body.model_dump())
    db.add(review)
    db.commit()
    db.refresh(review)
    _refresh_book_stats(db, book_id)

    return db.execute(
        select(Review).options(selectinload(Review.user)).where(Review.id == review.id)
    ).scalar_one()


@router.patch("/reviews/{review_id}", response_model=ReviewOut)
def update_review(
    review_id: int,
    body: ReviewUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    review = db.get(Review, review_id)
    if not review:
        raise HTTPException(status_code=404, detail="Review not found")
    if review.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Cannot edit another user's review")

    for field, value in body.model_dump(exclude_none=True).items():
        setattr(review, field, value)
    db.commit()
    db.refresh(review)
    _refresh_book_stats(db, review.book_id)

    return db.execute(
        select(Review).options(selectinload(Review.user)).where(Review.id == review.id)
    ).scalar_one()


@router.delete("/reviews/{review_id}", status_code=204)
def delete_review(
    review_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    review = db.get(Review, review_id)
    if not review:
        raise HTTPException(status_code=404, detail="Review not found")
    if review.user_id != current_user.id and not current_user.is_admin:
        raise HTTPException(status_code=403, detail="Cannot delete another user's review")

    book_id = review.book_id
    db.delete(review)
    db.commit()
    _refresh_book_stats(db, book_id)
