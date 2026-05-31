import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import api from "../api/client";
import StarRating from "../components/StarRating";
import ReviewCard from "../components/ReviewCard";
import BookCard from "../components/BookCard";
import { useAuthStore } from "../store/authStore";
import type { Book, BookSummary, Review } from "../types";

export default function BookDetail() {
  const { id } = useParams<{ id: string }>();
  const user = useAuthStore((s) => s.user);

  const [book, setBook] = useState<Book | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  // Review form state
  const [rating, setRating] = useState(0);
  const [content, setContent] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [reviewError, setReviewError] = useState("");

  // Edit state
  const [editingReview, setEditingReview] = useState<Review | null>(null);
  const [editRating, setEditRating] = useState(0);
  const [editContent, setEditContent] = useState("");

  const [similar, setSimilar] = useState<BookSummary[]>([]);

  const myReview = user ? reviews.find((r) => r.user_id === user.id) : undefined;

  // Load similar books once the user has a review for this book
  useEffect(() => {
    if (myReview && id) {
      api.get<BookSummary[]>(`/books/${id}/similar`).then((r) => setSimilar(r.data));
    }
  }, [myReview, id]);

  const handleToggleRecommend = async () => {
    if (!user || !book) return;
    const res = await api.post<Book>(`/books/${book.id}/recommend`);
    setBook(res.data);
  };

  useEffect(() => {
    const load = async () => {
      try {
        const [bookRes, revRes] = await Promise.all([
          api.get<Book>(`/books/${id}`),
          api.get<Review[]>(`/books/${id}/reviews`),
        ]);
        setBook(bookRes.data);
        setReviews(revRes.data);
      } catch (e: any) {
        if (e.response?.status === 404) setNotFound(true);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [id]);

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (rating === 0) { setReviewError("Please select a rating"); return; }
    setReviewError("");
    setSubmitting(true);
    try {
      const res = await api.post<Review>(`/books/${id}/reviews`, { rating, content });
      setReviews((prev) => [res.data, ...prev]);
      setRating(0);
      setContent("");
      // Refresh book for updated avg_rating
      const bookRes = await api.get<Book>(`/books/${id}`);
      setBook(bookRes.data);
    } catch (e: any) {
      setReviewError(e.response?.data?.detail ?? "Failed to submit review");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteReview = async (reviewId: number) => {
    await api.delete(`/reviews/${reviewId}`);
    setReviews((prev) => prev.filter((r) => r.id !== reviewId));
    const bookRes = await api.get<Book>(`/books/${id}`);
    setBook(bookRes.data);
  };

  const startEdit = (review: Review) => {
    setEditingReview(review);
    setEditRating(review.rating);
    setEditContent(review.content ?? "");
  };

  const handleSaveEdit = async () => {
    if (!editingReview) return;
    const res = await api.patch<Review>(`/reviews/${editingReview.id}`, {
      rating: editRating,
      content: editContent,
    });
    setReviews((prev) => prev.map((r) => (r.id === editingReview.id ? res.data : r)));
    setEditingReview(null);
    const bookRes = await api.get<Book>(`/books/${id}`);
    setBook(bookRes.data);
  };

  if (loading) return <div className="flex justify-center py-20 text-gray-500">Loading…</div>;
  if (notFound) return (
    <div className="text-center py-20">
      <p className="text-lg text-gray-500">Book not found.</p>
      <Link to="/browse" className="btn-primary mt-4">Back to Browse</Link>
    </div>
  );
  if (!book) return null;

  const sourceLabel = book.source === "gutenberg" ? "Project Gutenberg" : "Open Library";
  const sourceLink = book.gutenberg_id
    ? `https://www.gutenberg.org/ebooks/${book.gutenberg_id}`
    : book.openlibrary_key
    ? `https://openlibrary.org${book.openlibrary_key}`
    : undefined;

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-10">
      <div className="flex flex-col md:flex-row gap-8 mb-10">
        {/* Cover */}
        <div className="flex-shrink-0">
          <div className="w-48 h-64 rounded-lg overflow-hidden border border-gray-200 bg-gray-100 shadow">
            {book.cover_url ? (
              <img src={book.cover_url} alt={book.title} className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-brand-100 to-brand-50">
                <span className="text-6xl">📖</span>
              </div>
            )}
          </div>
        </div>

        {/* Meta */}
        <div className="flex flex-col gap-3">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">{book.title}</h1>
            <p className="text-lg text-gray-600 mt-1">{book.author}</p>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <StarRating value={book.avg_rating ?? 0} readonly size="lg" />
            <span className="text-gray-500 text-sm">
              {book.avg_rating ? book.avg_rating.toFixed(1) : "—"}
              {" · "}
              {book.review_count} review{book.review_count !== 1 ? "s" : ""}
            </span>
          </div>

          {user && (
            <button
              onClick={handleToggleRecommend}
              className={`btn w-fit gap-2 ${book.user_has_recommended ? "btn-primary" : "btn-outline"}`}
            >
              <span>{book.user_has_recommended ? "♥" : "♡"}</span>
              <span>{book.user_has_recommended ? "Recommended" : "Recommend"}</span>
              {book.recommendation_count > 0 && (
                <span className={`rounded-full px-1.5 py-0.5 text-xs font-medium ${book.user_has_recommended ? "bg-white/20" : "bg-gray-100 text-gray-600"}`}>
                  {book.recommendation_count}
                </span>
              )}
            </button>
          )}

          <div className="flex flex-wrap gap-1">
            {book.categories.map((c) => (
              <Link
                key={c.id}
                to={`/browse?category=${c.slug}`}
                className="badge bg-brand-50 text-brand-700 hover:bg-brand-100"
              >
                {c.name}
              </Link>
            ))}
          </div>

          <div className="text-sm text-gray-500 space-y-0.5">
            {book.published_year && <div>Published: {book.published_year}</div>}
            {book.language && <div>Language: {book.language.toUpperCase()}</div>}
            {book.isbn && <div>ISBN: {book.isbn}</div>}
            <div>
              Source:{" "}
              {sourceLink ? (
                <a href={sourceLink} target="_blank" rel="noopener noreferrer" className="text-brand-600 hover:underline">
                  {sourceLabel}
                </a>
              ) : sourceLabel}
            </div>
          </div>

          {book.description && (
            <p className="text-sm text-gray-700 leading-relaxed max-w-lg">{book.description}</p>
          )}
        </div>
      </div>

      {/* Reviews section */}
      <div className="space-y-6">
        <h2 className="text-2xl font-bold text-gray-900">Reviews</h2>

        {/* Write review */}
        {user && !myReview && (
          <form onSubmit={handleSubmitReview} className="card p-5 space-y-3">
            <h3 className="font-semibold text-gray-900">Write a review</h3>
            <div>
              <label className="block text-sm text-gray-700 mb-1">Your rating</label>
              <StarRating value={rating} onChange={setRating} size="lg" />
            </div>
            <div>
              <textarea
                className="input"
                rows={3}
                placeholder="Share your thoughts (optional)…"
                value={content}
                onChange={(e) => setContent(e.target.value)}
              />
            </div>
            {reviewError && <p className="text-sm text-red-600">{reviewError}</p>}
            <button type="submit" disabled={submitting} className="btn-primary">
              {submitting ? "Submitting…" : "Submit review"}
            </button>
          </form>
        )}

        {!user && (
          <div className="card p-5 text-center text-gray-500">
            <Link to="/login" className="text-brand-600 hover:underline">Sign in</Link> to leave a review.
          </div>
        )}

        {/* Edit modal */}
        {editingReview && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="card w-full max-w-md p-6 space-y-4">
              <h3 className="font-semibold text-gray-900 text-lg">Edit review</h3>
              <StarRating value={editRating} onChange={setEditRating} size="lg" />
              <textarea
                className="input"
                rows={4}
                value={editContent}
                onChange={(e) => setEditContent(e.target.value)}
              />
              <div className="flex gap-2 justify-end">
                <button className="btn-outline" onClick={() => setEditingReview(null)}>Cancel</button>
                <button className="btn-primary" onClick={handleSaveEdit}>Save</button>
              </div>
            </div>
          </div>
        )}

        {/* Review list */}
        {reviews.length === 0 ? (
          <p className="text-gray-500">No reviews yet. Be the first!</p>
        ) : (
          <div className="space-y-3">
            {reviews.map((r) => (
              <ReviewCard
                key={r.id}
                review={r}
                currentUserId={user?.id}
                isAdmin={user?.is_admin}
                onDelete={handleDeleteReview}
                onEdit={startEdit}
              />
            ))}
          </div>
        )}
      </div>

      {/* Similar books — shown after the user has reviewed this book */}
      {myReview && similar.length > 0 && (
        <div className="mt-12">
          <h2 className="text-2xl font-bold text-gray-900 mb-1">Because you reviewed this</h2>
          <p className="text-sm text-gray-500 mb-4">Books in the same genres you might enjoy</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-4">
            {similar.map((b) => <BookCard key={b.id} book={b} />)}
          </div>
        </div>
      )}
    </div>
  );
}
