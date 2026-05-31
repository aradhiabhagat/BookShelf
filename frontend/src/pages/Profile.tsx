import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../api/client";
import StarRating from "../components/StarRating";
import BookCard from "../components/BookCard";
import { useAuthStore } from "../store/authStore";
import type { HistoryListResponse, BookSummary } from "../types";

export default function Profile() {
  const user = useAuthStore((s) => s.user)!;
  const [history, setHistory] = useState<HistoryListResponse | null>(null);
  const [recommended, setRecommended] = useState<BookSummary[] | null>(null);
  const [tab, setTab] = useState<"history" | "recommended">("history");

  useEffect(() => {
    api.get<HistoryListResponse>("/me/history").then((r) => setHistory(r.data));
    api.get<BookSummary[]>("/me/recommended-books").then((r) => setRecommended(r.data));
  }, []);

  const deleteHistory = async (entryId: number) => {
    await api.delete(`/me/history/${entryId}`);
    setHistory((h) =>
      h ? { items: h.items.filter((e) => e.id !== entryId), total: h.total - 1 } : h
    );
  };

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 py-10">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900">My profile</h1>
        <p className="text-gray-500 mt-1">@{user.username} · {user.email}</p>
      </div>

      <div className="flex border-b border-gray-200 mb-6">
        {(["history", "recommended"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors -mb-px ${
              tab === t
                ? "border-brand-600 text-brand-700"
                : "border-transparent text-gray-500 hover:text-gray-700"
            }`}
          >
            {t === "history" ? "History" : "My Recommendations"}
            {t === "recommended" && recommended && recommended.length > 0 && (
              <span className="ml-1.5 rounded-full bg-brand-100 text-brand-700 px-1.5 py-0.5 text-xs">
                {recommended.length}
              </span>
            )}
          </button>
        ))}
      </div>

      {tab === "history" && (
        <div>
          {!history ? (
            <p className="text-gray-400">Loading…</p>
          ) : history.items.length === 0 ? (
            <div className="text-center py-12 text-gray-500">
              <p>No reading history yet.</p>
              <Link to="/browse" className="btn-primary mt-4 inline-block">Browse books</Link>
            </div>
          ) : (
            <div className="space-y-3">
              {history.items.map((entry) => (
                <div key={entry.id} className="card p-4 flex items-center gap-4">
                  <div className="h-16 w-12 flex-shrink-0 rounded overflow-hidden bg-gray-100">
                    {entry.book.cover_url ? (
                      <img src={entry.book.cover_url} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-xl">📖</div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <Link
                      to={`/books/${entry.book_id}`}
                      className="text-sm font-semibold text-gray-900 hover:text-brand-700 line-clamp-1"
                    >
                      {entry.book.title}
                    </Link>
                    <p className="text-xs text-gray-500 truncate">{entry.book.author}</p>
                    <p className="text-xs text-gray-400 mt-0.5">
                      Viewed {new Date(entry.viewed_at).toLocaleDateString()}
                    </p>
                  </div>
                  {entry.book.avg_rating && (
                    <StarRating value={entry.book.avg_rating} readonly size="sm" />
                  )}
                  <button
                    onClick={() => deleteHistory(entry.id)}
                    className="btn-ghost text-xs text-red-500 hover:bg-red-50 px-2 py-1 h-auto flex-shrink-0"
                    title="Remove from history"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "recommended" && (
        <div>
          {!recommended ? (
            <p className="text-gray-400">Loading…</p>
          ) : recommended.length === 0 ? (
            <div className="text-center py-12 text-gray-500">
              <p>You haven't recommended any books yet.</p>
              <p className="text-sm mt-1">Hit the ♡ Recommend button on any book page.</p>
              <Link to="/browse" className="btn-primary mt-4 inline-block">Browse books</Link>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
              {recommended.map((b) => <BookCard key={b.id} book={b} />)}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
