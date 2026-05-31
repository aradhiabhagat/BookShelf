interface Props {
  value: number;
  readonly?: boolean;
  size?: "sm" | "md" | "lg";
  onChange?: (rating: number) => void;
}

const sizes = { sm: "text-sm", md: "text-xl", lg: "text-2xl" };

export default function StarRating({ value, readonly = false, size = "md", onChange }: Props) {
  const stars = [1, 2, 3, 4, 5];
  const cls = sizes[size];

  return (
    <div className="flex items-center gap-0.5" role={readonly ? undefined : "radiogroup"}>
      {stars.map((s) => (
        <button
          key={s}
          type="button"
          disabled={readonly}
          aria-label={`${s} star${s !== 1 ? "s" : ""}`}
          onClick={() => !readonly && onChange?.(s)}
          className={`${cls} leading-none ${readonly ? "cursor-default" : "cursor-pointer hover:scale-110 transition-transform"} ${s <= Math.round(value) ? "text-amber-400" : "text-gray-300"}`}
        >
          ★
        </button>
      ))}
    </div>
  );
}
