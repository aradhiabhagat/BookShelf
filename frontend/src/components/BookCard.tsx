import { Link } from "react-router-dom";
import type { BookSummary } from "../types";
import StarRating from "./StarRating";

interface Props {
  book: BookSummary;
}

export default function BookCard({ book }: Props) {
  return (
    <Link
      to={`/books/${book.id}`}
      className="card flex flex-col overflow-hidden hover:shadow-md transition-shadow"
    >
      <div className="relative h-52 w-full bg-gray-100 overflow-hidden">
        {book.cover_url ? (
          <img
            src={book.cover_url}
            alt={book.title}
            className="h-full w-full object-cover"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).style.display = "none";
            }}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-brand-100 to-brand-50">
            <span className="text-4xl">📖</span>
          </div>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3">
        <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-gray-900">
          {book.title}
        </h3>
        <p className="text-xs text-gray-500 truncate">{book.author}</p>
        <div className="mt-auto pt-2 flex items-center gap-2">
          <StarRating value={book.avg_rating ?? 0} readonly size="sm" />
          <span className="text-xs text-gray-400">
            {book.review_count > 0 ? `(${book.review_count})` : "No reviews"}
          </span>
        </div>
        <div className="flex flex-wrap gap-1 mt-1">
          {book.categories.slice(0, 2).map((c) => (
            <span key={c.id} className="badge bg-brand-50 text-brand-700">
              {c.name}
            </span>
          ))}
        </div>
      </div>
    </Link>
  );
}
