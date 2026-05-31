from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.models.book import Book, BookRecommendation
from app.models.history import ReadingHistory
from app.models.user import User
from app.schemas.book import BookSummary
from app.schemas.history import HistoryEntry, HistoryListResponse
from app.services.auth import get_current_user

router = APIRouter(prefix="/me", tags=["history"])


@router.get("/history", response_model=HistoryListResponse)
def get_history(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    rows = (
        db.execute(
            select(ReadingHistory)
            .options(selectinload(ReadingHistory.book).selectinload(Book.categories))
            .where(ReadingHistory.user_id == current_user.id)
            .order_by(ReadingHistory.viewed_at.desc())
        )
        .scalars()
        .all()
    )
    return HistoryListResponse(items=rows, total=len(rows))


@router.delete("/history/{entry_id}", status_code=204)
def delete_history_entry(
    entry_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    entry = db.get(ReadingHistory, entry_id)
    if not entry:
        raise HTTPException(status_code=404, detail="History entry not found")
    if entry.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not your history entry")
    db.delete(entry)
    db.commit()


@router.get("/recommended-books", response_model=list[BookSummary])
def get_recommended_books(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    books = (
        db.execute(
            select(Book)
            .options(selectinload(Book.categories))
            .join(BookRecommendation, BookRecommendation.book_id == Book.id)
            .where(BookRecommendation.user_id == current_user.id)
            .order_by(Book.title)
        )
        .scalars()
        .all()
    )
    return books
