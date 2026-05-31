# Bookshelf — Book Review & Discovery Platform

A full-stack web application for browsing, reviewing, and discovering books.

---

## Quick start (5 steps)

### Prerequisites
- Python 3.10+ (tested on 3.13)
- Node 18+
- PostgreSQL 14+

### 1 — Create the database

```bash
psql -U postgres -c "CREATE USER bookuser WITH PASSWORD 'bookpass';"
psql -U postgres -c "CREATE DATABASE bookplatform OWNER bookuser;"
```

### 2 — Configure backend

```bash
cd backend
cp .env.example .env
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
```

### 3 — Run migrations & seed data

```bash
# Apply DB schema
alembic upgrade head

# Create admin account (admin@bookshelf.dev / adminpass123)
python -m app.scripts.seed_admin

# Ingest books — this takes several minutes due to polite crawl delays
# Source 1: Project Gutenberg HTML scraping (~400 books from browse pages)
python -m app.scripts.scrape_gutenberg

# Source 2: Open Library JSON API (~300 books across 16 subjects)
python -m app.scripts.fetch_openlibrary
```

### 4 — Start the backend

```bash
uvicorn app.main:app --reload --port 8000
# API docs: http://localhost:8000/docs
```

### 5 — Start the frontend

```bash
cd ../frontend
npm install
npm run dev
# App: http://localhost:5173
```

---

## Environment variables (backend/.env)

| Variable | Required | Default | Description |
|---|---|---|---|
| `DATABASE_URL` | ✓ | — | PostgreSQL connection string |
| `SECRET_KEY` | ✓ | — | JWT signing secret (use a long random string in production) |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | | 30 | Access token lifetime |
| `REFRESH_TOKEN_EXPIRE_DAYS` | | 7 | Refresh token lifetime |
| `BACKEND_CORS_ORIGINS` | | `http://localhost:5173` | Comma-separated allowed origins |

---

## Architecture

### Backend — FastAPI + SQLAlchemy + PostgreSQL

```
backend/
├── app/
│   ├── main.py              # FastAPI app, CORS, router wiring
│   ├── config.py            # Pydantic-settings env config
│   ├── database.py          # SQLAlchemy engine + session factory
│   ├── models/              # ORM models (User, Book, Category, BookCategory, BookRecommendation, Review, ReadingHistory)
│   ├── schemas/             # Pydantic request/response schemas
│   ├── routers/             # One file per domain (auth, books, reviews, history, admin)
│   ├── services/
│   │   ├── auth.py          # JWT utilities, password hashing, FastAPI dependencies
│   │   └── recommendations.py  # Recommendation engine
│   └── scripts/
│       ├── scrape_gutenberg.py  # Primary source: Gutenberg HTML scraper
│       ├── fetch_openlibrary.py # Secondary source: Open Library JSON API
│       └── seed_admin.py    # Dev convenience: create admin user
└── alembic/                 # Database migrations
```

**Auth** uses JWT access tokens (30 min) + refresh tokens (7 days), both signed with HS256.
Tokens are stored in `localStorage` on the client and sent as `Authorization: Bearer` headers.

**Book stats** (`avg_rating`, `review_count`, `recommendation_count`) are denormalised onto
the `books` table and recomputed synchronously on every review create/update/delete and
recommend toggle. This avoids aggregate queries on every book list request.

### Frontend — React + TypeScript + Vite + Tailwind CSS

```
frontend/src/
├── api/client.ts            # Axios instance with token injection + refresh-on-401
├── store/authStore.ts       # Zustand store: user state, login/register/logout
├── types/index.ts           # Shared TypeScript interfaces
├── components/              # BookCard, ReviewCard, StarRating, Navbar
└── pages/
    ├── Home.tsx             # Hero, popular books, genre grid, personalised recs
    ├── Browse.tsx           # Search + filter + sort + pagination
    ├── BookDetail.tsx       # Book metadata, review list, write/edit review, recommend toggle, similar books
    ├── Profile.tsx          # Reading history tab + My Recommendations tab
    ├── Admin.tsx            # Book metadata editor, review moderation
    ├── Login.tsx
    └── Register.tsx
```

The Vite dev server proxies `/api` to `localhost:8000`, so CORS only needs to be
configured for production deployments.

---

## Data sources

### Primary: Project Gutenberg (HTML scraping)

`app/scripts/scrape_gutenberg.py` fetches:
1. The [Top-100 page](https://www.gutenberg.org/browse/scores/top) for the most-downloaded titles
2. Ten genre bookshelf pages (adventure, science fiction, mystery, romance, horror, etc.)

For each book ID found, it fetches the individual book HTML page to extract:
title, author, subjects, cover image, published year, download count.

Crawl rate is throttled to ~0.8 s/request. Gutenberg's terms permit non-commercial scraping
with reasonable rate limiting.

### Secondary: Open Library API (JSON)

`app/scripts/fetch_openlibrary.py` queries the [Open Library Search API](https://openlibrary.org/dev/docs/api)
for 16 subject categories. No authentication required. Returns structured JSON with
title, author, first-publish-year, ISBNs, cover IDs, and subjects.

---

## Categorisation

Both scrapers map raw subject strings onto a normalised 27-genre taxonomy
(Fiction, Science Fiction, Fantasy, Mystery & Detective, Romance, etc.) defined in
`SUBJECT_MAP` / `SUBJECT_CATEGORY_MAP` inside each script. The same categories
drive both browsing (filter sidebar) and the recommendation engine.

Mapping is keyword-based: a subject like "Detective and mystery stories" matches
the `"detective"` key → `Mystery & Detective` bucket. Books with no matching
subject fall back to "Classics".

---

## Recommendation engine

`app/services/recommendations.py` combines two signals:

**Content-based (60% weight):** find categories of books the user rated 4★+.
Score candidate books by the count of shared categories.

**Collaborative filtering (40% weight):** find the 50 users whose reviewed-book
sets most overlap with the current user's. Score candidates by the average rating
those users gave them (4★+ only).

Both signals are normalised to [0, 1] before combining. Books the user has already
reviewed or viewed are excluded. New users with no reviews get a popularity
fallback (most-reviewed books).

---

## API overview

```
GET  /api/health               Health check

POST /api/auth/register        Register + receive tokens
POST /api/auth/login           Login + receive tokens
POST /api/auth/refresh         Refresh access token
GET  /api/auth/me              Current user info

GET  /api/books                List/search books (q, category, sort, page, page_size)
GET  /api/books/categories     All categories
GET  /api/books/{id}           Book detail + record view in history
GET  /api/books/{id}/similar   Similar books by category overlap
POST /api/books/{id}/recommend Toggle personal recommendation for a book (auth)

GET  /api/books/{id}/reviews   Reviews for a book
POST /api/books/{id}/reviews   Create review (auth)
PATCH /api/reviews/{id}        Edit own review (auth)
DELETE /api/reviews/{id}       Delete own review (auth) or any review (admin)

GET  /api/me/history           Reading history (auth)
DELETE /api/me/history/{id}    Remove history entry (auth)
GET  /api/me/recommended-books Books the user has personally recommended (auth)

PATCH  /api/admin/books/{id}   Edit book metadata (admin)
DELETE /api/admin/reviews/{id} Delete any review (admin)
```

Full interactive docs at `http://localhost:8000/docs`.

---

## What was deliberately left out

- **Email verification** — would add Mailgun/SES in production; omitted to keep setup local
- **Full-text search** — `ILIKE` is sufficient for a few thousand books; Elasticsearch/pg_trgm would be the next step
- **Rate limiting** — would add slowapi middleware in production
- **Image upload** — cover URLs reference external images; an S3 bucket would serve in production
- **Cursor-based pagination** — offset pagination is fine at this scale
- **Real-time features** — no WebSockets; would add for live review counts
