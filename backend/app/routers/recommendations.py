from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.user import User
from app.schemas.book import BookSummary
from app.services.auth import get_current_user
from app.services.recommendations import get_recommendations

router = APIRouter(prefix="/me/recommendations", tags=["recommendations"])


@router.get("", response_model=list[BookSummary])
def recommendations(
    limit: int = Query(20, ge=1, le=50),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    books = get_recommendations(db, current_user, limit=limit)
    return books
