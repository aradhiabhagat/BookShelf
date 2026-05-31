from datetime import datetime
from pydantic import BaseModel
from app.schemas.book import BookSummary


class HistoryEntry(BaseModel):
    id: int
    book_id: int
    viewed_at: datetime
    book: BookSummary

    model_config = {"from_attributes": True}


class HistoryListResponse(BaseModel):
    items: list[HistoryEntry]
    total: int
