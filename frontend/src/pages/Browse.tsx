import { useEffect, useState, useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import api from "../api/client";
import BookCard from "../components/BookCard";
import type { BookListResponse, Category } from "../types";

const SORT_OPTIONS = [
  { value: "popular", label: "Most reviewed" },
  { value: "rating", label: "Highest rated" },
  { value: "newest", label: "Newest" },
  { value: "title", label: "A → Z" },
];

export default function Browse() {
  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "";
  const category = params.get("category") ?? "";
  const sort = params.get("sort") ?? "popular";
  const page = parseInt(params.get("page") ?? "1", 10);

  const [search, setSearch] = useState(q);
  const [data, setData] = useState<BookListResponse | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchBooks = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get<BookListResponse>("/books", {
        params: { q: q || undefined, category: category || undefined, sort, page, page_size: 24 },
      });
      setData(res.data);
    } finally {
      setLoading(false);
    }
  }, [q, category, sort, page]);

  useEffect(() => { fetchBooks(); }, [fetchBooks]);
  useEffect(() => {
    api.get<Category[]>("/books/categories").then((r) => setCategories(r.data));
  }, []);

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    if (key !== "page") next.delete("page");
    setParams(next);
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    updateParam("q", search);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8">
      <h1 className="text-3xl font-bold text-gray-900 mb-6">Browse books</h1>

      {/* Search + Filters */}
      <div className="flex flex-col sm:flex-row gap-3 mb-6">
        <form onSubmit={handleSearch} className="flex gap-2 flex-1">
          <input
            className="input flex-1"
            placeholder="Search by title or author…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <button type="submit" className="btn-primary px-5">Search</button>
        </form>

        <select
          className="input sm:w-44"
          value={category}
          onChange={(e) => updateParam("category", e.target.value)}
        >
          <option value="">All genres</option>
          {categories.map((c) => (
            <option key={c.id} value={c.slug}>{c.name}</option>
          ))}
        </select>

        <select
          className="input sm:w-44"
          value={sort}
          onChange={(e) => updateParam("sort", e.target.value)}
        >
          {SORT_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </div>

      {/* Active filters */}
      {(q || category) && (
        <div className="flex items-center gap-2 mb-4 flex-wrap">
          {q && (
            <span className="badge bg-brand-100 text-brand-700 flex items-center gap-1">
              "{q}"
              <button onClick={() => { setSearch(""); updateParam("q", ""); }} className="ml-1 hover:text-brand-900">×</button>
            </span>
          )}
          {category && (
            <span className="badge bg-brand-100 text-brand-700 flex items-center gap-1">
              {categories.find((c) => c.slug === category)?.name ?? category}
              <button onClick={() => updateParam("category", "")} className="ml-1 hover:text-brand-900">×</button>
            </span>
          )}
        </div>
      )}

      {/* Results */}
      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
          {Array.from({ length: 24 }).map((_, i) => (
            <div key={i} className="card h-64 animate-pulse bg-gray-100" />
          ))}
        </div>
      ) : !data?.items.length ? (
        <div className="text-center py-20 text-gray-500">
          No books found. Try a different search or filter.
        </div>
      ) : (
        <>
          <p className="text-sm text-gray-500 mb-4">
            {data.total.toLocaleString()} book{data.total !== 1 ? "s" : ""}
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
            {data.items.map((b) => <BookCard key={b.id} book={b} />)}
          </div>

          {/* Pagination */}
          {data.total_pages > 1 && (
            <div className="mt-8 flex items-center justify-center gap-2">
              <button
                disabled={page <= 1}
                onClick={() => updateParam("page", String(page - 1))}
                className="btn-outline px-4"
              >
                ← Prev
              </button>
              <span className="text-sm text-gray-600">
                Page {page} of {data.total_pages}
              </span>
              <button
                disabled={page >= data.total_pages}
                onClick={() => updateParam("page", String(page + 1))}
                className="btn-outline px-4"
              >
                Next →
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
