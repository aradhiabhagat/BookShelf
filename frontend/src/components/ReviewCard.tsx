import type { Review } from "../types";
import StarRating from "./StarRating";

interface Props {
  review: Review;
  currentUserId?: number;
  isAdmin?: boolean;
  onDelete?: (id: number) => void;
  onEdit?: (review: Review) => void;
}

export default function ReviewCard({ review, currentUserId, isAdmin, onDelete, onEdit }: Props) {
  const isOwner = currentUserId === review.user_id;
  const canDelete = isOwner || isAdmin;

  return (
    <div className="card p-4 flex flex-col gap-2">
      <div className="flex items-start justify-between gap-2">
        <div>
          <span className="font-semibold text-sm text-gray-900">{review.user.username}</span>
          <span className="text-xs text-gray-400 ml-2">
            {new Date(review.created_at).toLocaleDateString()}
          </span>
        </div>
        <StarRating value={review.rating} readonly size="sm" />
      </div>
      {review.content && (
        <p className="text-sm text-gray-700 leading-relaxed">{review.content}</p>
      )}
      {(isOwner || canDelete) && (
        <div className="flex gap-2 pt-1">
          {isOwner && onEdit && (
            <button onClick={() => onEdit(review)} className="btn-ghost text-xs px-2 py-1 h-auto">
              Edit
            </button>
          )}
          {canDelete && onDelete && (
            <button onClick={() => onDelete(review.id)} className="btn-ghost text-xs px-2 py-1 h-auto text-red-600 hover:bg-red-50">
              Delete
            </button>
          )}
        </div>
      )}
    </div>
  );
}
