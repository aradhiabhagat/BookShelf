from datetime import datetime
from typing import Optional
from pydantic import BaseModel, field_validator


class ReviewCreate(BaseModel):
    rating: int
    content: Optional[str] = None

    @field_validator("rating")
    @classmethod
    def rating_range(cls, v: int) -> int:
        if v < 1 or v > 5:
            raise ValueError("Rating must be between 1 and 5")
        return v


class ReviewUpdate(BaseModel):
    rating: Optional[int] = None
    content: Optional[str] = None

    @field_validator("rating")
    @classmethod
    def rating_range(cls, v: Optional[int]) -> Optional[int]:
        if v is not None and (v < 1 or v > 5):
            raise ValueError("Rating must be between 1 and 5")
        return v


class ReviewerOut(BaseModel):
    id: int
    username: str

    model_config = {"from_attributes": True}


class ReviewOut(BaseModel):
    id: int
    book_id: int
    user_id: int
    rating: int
    content: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    user: ReviewerOut

    model_config = {"from_attributes": True}
