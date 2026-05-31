from datetime import datetime
from typing import Optional
from pydantic import BaseModel


class CategoryOut(BaseModel):
    id: int
    name: str
    slug: str
    description: Optional[str] = None

    model_config = {"from_attributes": True}


class BookOut(BaseModel):
    id: int
    title: str
    author: str
    description: Optional[str] = None
    cover_url: Optional[str] = None
    published_year: Optional[int] = None
    language: str
    source: str
    gutenberg_id: Optional[int] = None
    isbn: Optional[str] = None
    avg_rating: Optional[float] = None
    review_count: int
    recommendation_count: int = 0
    user_has_recommended: bool = False
    download_count: Optional[int] = None
    categories: list[CategoryOut] = []
    created_at: datetime

    model_config = {"from_attributes": True}


class BookSummary(BaseModel):
    id: int
    title: str
    author: str
    cover_url: Optional[str] = None
    published_year: Optional[int] = None
    avg_rating: Optional[float] = None
    review_count: int
    categories: list[CategoryOut] = []

    model_config = {"from_attributes": True}


class BookUpdate(BaseModel):
    title: Optional[str] = None
    author: Optional[str] = None
    description: Optional[str] = None
    cover_url: Optional[str] = None
    published_year: Optional[int] = None
    language: Optional[str] = None


class BookListResponse(BaseModel):
    items: list[BookSummary]
    total: int
    page: int
    page_size: int
    total_pages: int
