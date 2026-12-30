import { ChevronLeft, ChevronRight } from "lucide-react";
export function RatingPicker({
  rating,
  rate,
}: {
  rating: number;
  rate: (n: number) => void;
}) {
  return (
    <div className="rsPicker">
      <div>
        <button
          aria-label="Lower rating"
          disabled={rating === 700}
          onClick={() => rate(rating - 100)}
        >
          <ChevronLeft />
        </button>
        <strong>{rating}</strong>
        <button
          aria-label="Higher rating"
          disabled={rating === 2500}
          onClick={() => rate(rating + 100)}
        >
          <ChevronRight />
        </button>
      </div>
      <input
        type="range"
        min={700}
        max={2500}
        step={100}
        aria-label="Lichess rating"
        value={rating}
        onChange={(e) => rate(+e.target.value)}
      />
      <div className="scale">
        <span>700</span>
        <span>2500</span>
      </div>
    </div>
  );
}
