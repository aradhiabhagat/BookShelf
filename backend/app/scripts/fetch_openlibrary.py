"""
Second data source: Open Library Search API (JSON).

Fetches books by subject from Open Library's public search API, enriches them
with covers and ISBNs, and inserts any titles not already in the database.
The API requires no authentication.

Run:
    python -m app.scripts.fetch_openlibrary

API endpoint: https://openlibrary.org/search.json
"""

import time
import logging
import re
from typing import Optional

import requests
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import SessionLocal
from app.models.book import Book, BookCategory, Category

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
log = logging.getLogger(__name__)

BASE = "https://openlibrary.org"
COVER_BASE = "https://covers.openlibrary.org/b/id"
HEADERS = {"User-Agent": "BookPlatform/1.0 (educational project; contact: dev@example.com)"}

# Subjects → category slug used in CATEGORY_DESCRIPTIONS from the Gutenberg scraper
SUBJECT_CATEGORY_MAP: dict[str, str] = {
    "science fiction": "Science Fiction",
    "fantasy": "Fantasy",
    "mystery": "Mystery & Detective",
    "detective": "Mystery & Detective",
    "romance": "Romance",
    "historical fiction": "Historical Fiction",
    "adventure": "Adventure",
    "horror": "Horror",
    "biography": "Biography & Autobiography",
    "autobiography": "Biography & Autobiography",
    "philosophy": "Philosophy",
    "history": "History",
    "poetry": "Poetry",
    "drama": "Drama & Plays",
    "children": "Children's Literature",
    "science": "Science & Technology",
    "travel": "Travel",
    "humor": "Humor",
    "satire": "Humor",
    "political science": "Political Science",
    "economics": "Economics",
    "religion": "Religion & Spirituality",
    "mythology": "Mythology & Folklore",
    "folklore": "Mythology & Folklore",
    "fairy tales": "Mythology & Folklore",
    "art": "Art & Architecture",
    "classics": "Classics",
    "fiction": "Fiction",
    "short stories": "Fiction",
}

# We query a range of subjects to get diverse results
QUERY_SUBJECTS = [
    "science fiction",
    "fantasy fiction",
    "mystery fiction",
    "historical fiction",
    "romance novel",
    "adventure fiction",
    "horror fiction",
    "biography",
    "philosophy",
    "poetry",
    "drama",
    "children fiction",
    "travel",
    "political science",
    "mythology",
    "humor fiction",
]


def _slugify(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


def _search(subject: str, limit: int = 50, offset: int = 0) -> list[dict]:
    url = f"{BASE}/search.json"
    params = {
        "subject": subject,
        "limit": limit,
        "offset": offset,
        "fields": "key,title,author_name,first_publish_year,subject,isbn,cover_i,language,edition_count",
    }
    try:
        r = requests.get(url, params=params, headers=HEADERS, timeout=20)
        r.raise_for_status()
        return r.json().get("docs", [])
    except Exception as e:
        log.warning("OL search failed for '%s': %s", subject, e)
        return []


def _pick_category(subjects: list[str]) -> list[str]:
    found: set[str] = set()
    for s in subjects:
        s_lower = s.lower()
        for key, cat in SUBJECT_CATEGORY_MAP.items():
            if key in s_lower:
                found.add(cat)
                break
    return list(found) if found else ["Classics"]


def run() -> None:
    db: Session = SessionLocal()

    cat_map: dict[str, Category] = {
        c.name: c for c in db.execute(select(Category)).scalars().all()
    }

    existing_titles: set[str] = {
        r[0].lower()
        for r in db.execute(select(Book.title)).all()
    }

    imported = 0
    for subject in QUERY_SUBJECTS:
        log.info("Querying Open Library for subject: %s", subject)
        docs = _search(subject, limit=50)
        time.sleep(1)

        for doc in docs:
            title: Optional[str] = doc.get("title")
            authors: list[str] = doc.get("author_name") or []
            if not title or not authors:
                continue
            if title.lower() in existing_titles:
                continue

            cover_id = doc.get("cover_i")
            cover_url = f"{COVER_BASE}/{cover_id}-L.jpg" if cover_id else None

            year = doc.get("first_publish_year")
            published_year: Optional[int] = int(year) if year else None

            langs: list[str] = doc.get("language") or ["eng"]
            language = langs[0][:2] if langs else "en"

            isbns: list[str] = doc.get("isbn") or []
            isbn = isbns[0] if isbns else None

            ol_key: Optional[str] = doc.get("key")

            raw_subjects: list[str] = doc.get("subject") or []
            cat_names = _pick_category(raw_subjects[:20])

            book = Book(
                title=title,
                author=", ".join(authors[:3]),
                cover_url=cover_url,
                published_year=published_year,
                language=language,
                source="openlibrary",
                openlibrary_key=ol_key,
                isbn=isbn,
            )
            db.add(book)
            db.flush()

            for name in cat_names:
                cat = cat_map.get(name)
                if cat:
                    db.add(BookCategory(book_id=book.id, category_id=cat.id))

            db.commit()
            existing_titles.add(title.lower())
            imported += 1

        if imported % 50 == 0 and imported:
            log.info("Imported %d OL books so far…", imported)

    log.info("Done. Imported %d Open Library books.", imported)
    db.close()


if __name__ == "__main__":
    run()
