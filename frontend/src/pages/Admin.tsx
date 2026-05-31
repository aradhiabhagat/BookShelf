import { useEffect, useState, useCallback } from "react";
import api from "../api/client";
import type { Book, Review, BookListResponse } from "../types";

export default function AdminPage() {
  const [tab, setTab] = useState<"books" | "reviews">("books");

  // Books tab
  const [books, setBooks] = useState<Book[]>([]);
  const [bookSearch, setBookSearch] = useState("");
  const [editingBook, setEditingBook] = useState<Book | null>(null);
  const [editFields, setEditFields] = useState<Partial<Book>>({});
  const [bookPage, setBookPage] = useState(1);
  const [bookTotal, setBookTotal] = useState(0);
  const PAGE_SIZE = 20;

  const fetchBooks = useCallback(async () => {
    const res = await api.get<BookListResponse>("/books", {
      params: { q: bookSearch || undefined, page: bookPage, page_size: PAGE_SIZE },
    });
    setBooks(res.data.items as Book[]);
    setBookTotal(res.data.total);
  }, [bookSearch, bookPage]);

  useEffect(() => { fetchBooks(); }, [fetchBooks]);

  const saveBook = async () => {
    if (!editingBook) return;
    const res = await api.patch<Book>(`/admin/books/${editingBook.id}`, editFields);
    setBooks((prev) => prev.map((b) => (b.id === res.data.id ? res.data : b)));
    setEditingBook(null);
    setEditFields({});
  };

  // Reviews tab — show recent reviews across all books
  const [reviews, setReviews] = useState<(Review & { book_title?: string })[]>([]);
  const [reviewBookId, setReviewBookId] = useState("");

  const fetchReviews = async () => {
    if (!reviewBookId) return;
    const res = await api.get<Review[]>(`/books/${reviewBookId}/reviews`);
    setReviews(res.data);
  };

  const deleteReview = async (reviewId: number) => {
    await api.delete(`/admin/reviews/${reviewId}`);
    setReviews((prev) => prev.filter((r) => r.id !== reviewId));
  };

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-10">
      <h1 className="text-3xl font-bold text-gray-900 mb-6">Admin panel</h1>

      <div className="flex gap-0 border-b border-gray-200 mb-6">
        {(["books", "reviews"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px capitalize transition-colors ${
              tab === t
                ? "border-brand-600 text-brand-700"
                : "border-transparent text-gray-500 hover:text-gray-700"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === "books" && (
        <div className="space-y-4">
          <div className="flex gap-2">
            <input
              className="input flex-1"
              placeholder="Search books…"
              value={bookSearch}
              onChange={(e) => { setBookSearch(e.target.value); setBookPage(1); }}
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-gray-200">
                  <th className="text-left py-2 px-3 font-medium text-gray-600">Title</th>
                  <th className="text-left py-2 px-3 font-medium text-gray-600">Author</th>
                  <th className="text-left py-2 px-3 font-medium text-gray-600">Year</th>
                  <th className="text-left py-2 px-3 font-medium text-gray-600">Source</th>
                  <th className="py-2 px-3"></th>
                </tr>
              </thead>
              <tbody>
                {books.map((book) => (
                  <tr key={book.id} className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="py-2 px-3 max-w-xs">
                      <span className="line-clamp-1">{book.title}</span>
                    </td>
                    <td className="py-2 px-3 text-gray-600 truncate max-w-[10rem]">{book.author}</td>
                    <td className="py-2 px-3 text-gray-600">{book.published_year ?? "—"}</td>
                    <td className="py-2 px-3">
                      <span className={`badge ${book.source === "gutenberg" ? "bg-green-50 text-green-700" : "bg-blue-50 text-blue-700"}`}>
                        {book.source}
                      </span>
                    </td>
                    <td className="py-2 px-3">
                      <button
                        onClick={() => { setEditingBook(book); setEditFields({ title: book.title, author: book.author, description: book.description, cover_url: book.cover_url ?? "", published_year: book.published_year }); }}
                        className="btn-outline text-xs px-2 py-1 h-auto"
                      >
                        Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="flex items-center gap-3 justify-end text-sm">
            <span className="text-gray-500">{bookTotal} total</span>
            <button disabled={bookPage <= 1} onClick={() => setBookPage((p) => p - 1)} className="btn-outline px-3 py-1 h-auto text-xs">← Prev</button>
            <span className="text-gray-500">Page {bookPage} of {Math.ceil(bookTotal / PAGE_SIZE)}</span>
            <button disabled={bookPage >= Math.ceil(bookTotal / PAGE_SIZE)} onClick={() => setBookPage((p) => p + 1)} className="btn-outline px-3 py-1 h-auto text-xs">Next →</button>
          </div>
        </div>
      )}

      {tab === "reviews" && (
        <div className="space-y-4">
          <div className="flex gap-2">
            <input
              className="input flex-1"
              type="number"
              placeholder="Enter book ID to load its reviews"
              value={reviewBookId}
              onChange={(e) => setReviewBookId(e.target.value)}
            />
            <button className="btn-primary" onClick={fetchReviews}>Load</button>
          </div>

          {reviews.length > 0 && (
            <div className="space-y-2">
              {reviews.map((r) => (
                <div key={r.id} className="card p-4 flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-sm">{r.user.username}</span>
                      <span className="text-amber-500 text-sm">{"★".repeat(r.rating)}</span>
                    </div>
                    {r.content && <p className="text-sm text-gray-600 mt-1 line-clamp-2">{r.content}</p>}
                    <p className="text-xs text-gray-400 mt-1">{new Date(r.created_at).toLocaleDateString()}</p>
                  </div>
                  <button
                    onClick={() => deleteReview(r.id)}
                    className="btn-danger text-xs px-2 py-1 h-auto flex-shrink-0"
                  >
                    Delete
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Edit modal */}
      {editingBook && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="card w-full max-w-lg p-6 space-y-4">
            <h3 className="font-semibold text-lg">Edit book metadata</h3>
            {(["title", "author", "cover_url"] as const).map((field) => (
              <div key={field}>
                <label className="block text-sm font-medium text-gray-700 mb-1 capitalize">{field.replace("_", " ")}</label>
                <input
                  className="input"
                  value={(editFields[field] as string) ?? ""}
                  onChange={(e) => setEditFields((f) => ({ ...f, [field]: e.target.value }))}
                />
              </div>
            ))}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Published year</label>
              <input
                className="input"
                type="number"
                value={editFields.published_year ?? ""}
                onChange={(e) => setEditFields((f) => ({ ...f, published_year: parseInt(e.target.value) || undefined }))}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
              <textarea
                className="input"
                rows={3}
                value={editFields.description ?? ""}
                onChange={(e) => setEditFields((f) => ({ ...f, description: e.target.value }))}
              />
            </div>
            <div className="flex justify-end gap-2">
              <button className="btn-outline" onClick={() => setEditingBook(null)}>Cancel</button>
              <button className="btn-primary" onClick={saveBook}>Save</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
