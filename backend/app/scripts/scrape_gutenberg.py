"""
Scrape Project Gutenberg's Top-100 pages (HTML) and several subject/bookshelf
pages to collect ~400–600 books, then write them into the database.

Run:
    python -m app.scripts.scrape_gutenberg

Primary source: https://www.gutenberg.org/browse/scores/top   (HTML page)
We also hit each book's individual HTML page to pull subjects.
"""

import re
import time
import logging
from typing import Optional

import requests
from bs4 import BeautifulSoup
from sqlalchemy.orm import Session

from app.database import SessionLocal
from app.models.book import Book, BookCategory, Category

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
log = logging.getLogger(__name__)

BASE = "https://www.gutenberg.org"
HEADERS = {"User-Agent": "BookPlatform/1.0 (educational project; contact: dev@example.com)"}

# Curated subject→category mapping — Gutenberg subjects are verbose and messy;
# this mapping normalises them into navigable genre buckets.
SUBJECT_MAP: dict[str, str] = {
    # Fiction / genre fiction
    "fiction": "Fiction",
    "short stories": "Fiction",
    "novels": "Fiction",
    "science fiction": "Science Fiction",
    "fantasy fiction": "Fantasy",
    "fantasy": "Fantasy",
    "horror tales": "Horror",
    "ghost stories": "Horror",
    "mystery fiction": "Mystery & Detective",
    "detective and mystery stories": "Mystery & Detective",
    "detective": "Mystery & Detective",
    "crime": "Mystery & Detective",
    "love stories": "Romance",
    "romance": "Romance",
    "historical fiction": "Historical Fiction",
    "adventure stories": "Adventure",
    "adventure": "Adventure",
    "sea stories": "Adventure",
    "western stories": "Western",
    "humorous stories": "Humor",
    "satire": "Humor",
    # Non-fiction
    "biography": "Biography & Autobiography",
    "autobiography": "Biography & Autobiography",
    "correspondence": "Biography & Autobiography",
    "philosophy": "Philosophy",
    "ethics": "Philosophy",
    "history": "History",
    "political science": "Political Science",
    "economics": "Economics",
    "social science": "Social Science",
    "religion": "Religion & Spirituality",
    "bible": "Religion & Spirituality",
    "mythology": "Mythology & Folklore",
    "folklore": "Mythology & Folklore",
    "fairy tales": "Mythology & Folklore",
    "poetry": "Poetry",
    "drama": "Drama & Plays",
    "plays": "Drama & Plays",
    "juvenile fiction": "Children's Literature",
    "children": "Children's Literature",
    "science": "Science & Technology",
    "natural history": "Science & Technology",
    "mathematics": "Science & Technology",
    "travel": "Travel",
    "essays": "Essays",
    "art": "Art & Architecture",
    "music": "Art & Architecture",
    "cooking": "Food & Cooking",
    "classics": "Classics",
}

# Category descriptions shown in the UI
CATEGORY_DESCRIPTIONS: dict[str, str] = {
    "Fiction": "Novels and short stories across all styles",
    "Science Fiction": "Speculative futures, technology, and space",
    "Fantasy": "Magic, myth, and imagined worlds",
    "Horror": "Ghost stories, Gothic tales, and the uncanny",
    "Mystery & Detective": "Whodunits, thrillers, and detective fiction",
    "Romance": "Love stories and romantic fiction",
    "Historical Fiction": "Stories set in the past",
    "Adventure": "Action, exploration, and sea voyages",
    "Western": "The American frontier",
    "Humor": "Comic fiction and satire",
    "Biography & Autobiography": "Life stories of real people",
    "Philosophy": "Ethics, metaphysics, and logic",
    "History": "Historical accounts and chronicles",
    "Political Science": "Politics, governance, and theory",
    "Economics": "Trade, markets, and economic thought",
    "Social Science": "Society, anthropology, and culture",
    "Religion & Spirituality": "Sacred texts and spiritual writing",
    "Mythology & Folklore": "Myths, legends, and fairy tales",
    "Poetry": "Verse and lyric poetry",
    "Drama & Plays": "Stage plays and dramatic works",
    "Children's Literature": "Books for young readers",
    "Science & Technology": "Natural science, mathematics, and invention",
    "Travel": "Accounts of journeys and exploration",
    "Essays": "Non-fiction prose and commentary",
    "Art & Architecture": "Visual arts, music, and design",
    "Food & Cooking": "Recipes and culinary writing",
    "Classics": "Canonical works of world literature",
}


def _get(url: str, retries: int = 3) -> Optional[BeautifulSoup]:
    for attempt in range(retries):
        try:
            r = requests.get(url, headers=HEADERS, timeout=15)
            if r.status_code == 200:
                return BeautifulSoup(r.text, "lxml")
            log.warning("HTTP %s for %s", r.status_code, url)
        except requests.RequestException as e:
            log.warning("Request error (%s) for %s", e, url)
        time.sleep(2 ** attempt)
    return None


def _slugify(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


def _map_subjects(subjects: list[str]) -> list[str]:
    """Return normalised category names for a book's raw subject strings."""
    found: set[str] = set()
    for s in subjects:
        s_lower = s.lower()
        for key, cat in SUBJECT_MAP.items():
            if key in s_lower:
                found.add(cat)
                break
    return list(found) if found else ["Classics"]


def _parse_book_page(gutenberg_id: int) -> dict:
    """Fetch an individual Gutenberg book page and extract metadata."""
    url = f"{BASE}/ebooks/{gutenberg_id}"
    soup = _get(url)
    if not soup:
        return {}

    result: dict = {}

    # Title and author from the <h1> and <a rel="marcrel:aut">
    h1 = soup.find("h1", itemprop="name")
    if h1:
        result["title"] = h1.get_text(" ", strip=True)

    author_tag = soup.find("a", itemprop="creator")
    if not author_tag:
        author_tag = soup.find("a", rel=re.compile("marcrel:aut"))
    if author_tag:
        result["author"] = author_tag.get_text(strip=True)

    # Subjects
    subjects = [
        a.get_text(strip=True)
        for a in soup.find_all("a", href=re.compile(r"/browse/subjects/"))
    ]
    result["subjects"] = subjects

    # Download count
    dl_row = soup.find("td", string=re.compile(r"downloads", re.I))
    if dl_row and dl_row.find_previous_sibling("td"):
        try:
            result["download_count"] = int(
                re.sub(r"[^\d]", "", dl_row.find_previous_sibling("td").get_text())
            )
        except ValueError:
            pass

    # Cover image
    img = soup.find("img", class_="cover-art")
    if img and img.get("src"):
        src = img["src"]
        result["cover_url"] = src if src.startswith("http") else BASE + src

    # Published year from "Issued" field
    issued = soup.find("td", string=re.compile(r"issued", re.I))
    if issued:
        sib = issued.find_next_sibling("td")
        if sib:
            m = re.search(r"\d{4}", sib.get_text())
            if m:
                result["published_year"] = int(m.group())

    return result


def _parse_top_page(url: str) -> list[int]:
    """Return Gutenberg IDs from a top/browse page."""
    soup = _get(url)
    if not soup:
        return []
    ids: list[int] = []
    for a in soup.find_all("a", href=re.compile(r"^/ebooks/\d+$")):
        try:
            ids.append(int(a["href"].split("/")[-1]))
        except ValueError:
            pass
    return list(dict.fromkeys(ids))  # deduplicate preserving order


def _ensure_categories(db: Session) -> dict[str, Category]:
    """Upsert all category records and return name→Category map."""
    existing = {c.name: c for c in db.query(Category).all()}
    for name, desc in CATEGORY_DESCRIPTIONS.items():
        if name not in existing:
            cat = Category(name=name, slug=_slugify(name), description=desc)
            db.add(cat)
            existing[name] = cat
    db.commit()
    return existing


def run() -> None:
    db: Session = SessionLocal()

    log.info("Ensuring categories exist…")
    categories = _ensure_categories(db)

    # Collect Gutenberg IDs from top-100 and several subject/bookshelf pages
    source_urls = [
        f"{BASE}/browse/scores/top",
        f"{BASE}/ebooks/bookshelf/1",    # Adventure
        f"{BASE}/ebooks/bookshelf/22",   # Science Fiction
        f"{BASE}/ebooks/bookshelf/17",   # Mystery Fiction
        f"{BASE}/ebooks/bookshelf/115",  # Romance
        f"{BASE}/ebooks/bookshelf/76",   # Historical Fiction
        f"{BASE}/ebooks/bookshelf/151",  # Horror
        f"{BASE}/ebooks/bookshelf/154",  # Poetry
        f"{BASE}/ebooks/bookshelf/305",  # Philosophy
        f"{BASE}/ebooks/bookshelf/298",  # Biography
        f"{BASE}/ebooks/bookshelf/18",   # Children's Ficition
    ]

    all_ids: list[int] = []
    for url in source_urls:
        log.info("Fetching list from %s", url)
        ids = _parse_top_page(url)
        log.info("  → %d IDs", len(ids))
        all_ids.extend(ids)
        time.sleep(1)

    # Deduplicate, skip already-imported
    seen_ids = {
        r[0] for r in db.query(Book.gutenberg_id).filter(Book.gutenberg_id.isnot(None)).all()
    }
    todo = list(dict.fromkeys(i for i in all_ids if i not in seen_ids))
    log.info("Total unique new IDs to fetch: %d", len(todo))

    imported = 0
    for gut_id in todo:
        time.sleep(0.8)  # polite crawl rate
        meta = _parse_book_page(gut_id)
        if not meta.get("title") or not meta.get("author"):
            log.debug("Skipping %d — missing title/author", gut_id)
            continue

        book = Book(
            title=meta["title"],
            author=meta["author"],
            cover_url=meta.get("cover_url"),
            published_year=meta.get("published_year"),
            language="en",
            source="gutenberg",
            gutenberg_id=gut_id,
            download_count=meta.get("download_count"),
        )
        db.add(book)
        db.flush()  # get book.id

        cat_names = _map_subjects(meta.get("subjects", []))
        for name in cat_names:
            cat = categories.get(name)
            if cat:
                db.add(BookCategory(book_id=book.id, category_id=cat.id))

        db.commit()
        imported += 1
        if imported % 25 == 0:
            log.info("Imported %d books so far…", imported)

    log.info("Done. Imported %d Gutenberg books.", imported)
    db.close()


if __name__ == "__main__":
    run()
