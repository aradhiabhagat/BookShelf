export interface User {
  id: number;
  email: string;
  username: string;
  is_admin: boolean;
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  description?: string;
}

export interface BookSummary {
  id: number;
  title: string;
  author: string;
  cover_url?: string;
  published_year?: number;
  avg_rating?: number;
  review_count: number;
  categories: Category[];
}

export interface Book extends BookSummary {
  description?: string;
  language: string;
  source: string;
  gutenberg_id?: number;
  openlibrary_key?: string;
  isbn?: string;
  download_count?: number;
  recommendation_count: number;
  user_has_recommended: boolean;
  created_at: string;
}

export interface BookListResponse {
  items: BookSummary[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface Reviewer {
  id: number;
  username: string;
}

export interface Review {
  id: number;
  book_id: number;
  user_id: number;
  rating: number;
  content?: string;
  created_at: string;
  updated_at: string;
  user: Reviewer;
}

export interface HistoryEntry {
  id: number;
  book_id: number;
  viewed_at: string;
  book: BookSummary;
}

export interface HistoryListResponse {
  items: HistoryEntry[];
  total: number;
}

export interface TokenResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
}
