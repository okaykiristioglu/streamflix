import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight, ArrowRight } from "lucide-react";
import { Movie } from "../data/movies";
import { MovieCard } from "./MovieCard";

interface MovieRowProps {
  title: string;
  movies: Movie[];
  onSelect: (movie: Movie) => void;
  accent?: string;
  onSeeAll?: () => void;
}

export function MovieRow({ title, movies, onSelect, accent = "purple", onSeeAll }: MovieRowProps) {
  const rowRef = useRef<HTMLDivElement>(null);
  const [showLeft, setShowLeft] = useState(false);
  const [showRight, setShowRight] = useState(true);

  const scroll = (direction: "left" | "right") => {
    if (!rowRef.current) return;
    const scrollAmount = rowRef.current.clientWidth * 0.8;
    rowRef.current.scrollBy({
      left: direction === "left" ? -scrollAmount : scrollAmount,
      behavior: "smooth",
    });
  };

  const handleScroll = () => {
    if (!rowRef.current) return;
    setShowLeft(rowRef.current.scrollLeft > 0);
    setShowRight(
      rowRef.current.scrollLeft + rowRef.current.clientWidth <
        rowRef.current.scrollWidth - 10
    );
  };

  if (movies.length === 0) return null;

  const accentColors: Record<string, string> = {
    purple: "from-purple-500 to-violet-600",
    pink: "from-pink-500 to-rose-600",
    blue: "from-blue-500 to-cyan-600",
    orange: "from-orange-500 to-amber-600",
    green: "from-green-500 to-emerald-600",
  };
  const gradClass = accentColors[accent] || accentColors.purple;

  return (
    <div className="group/row relative mb-10 md:mb-14">
      {/* Title */}
      <div className="flex items-center justify-between px-6 md:px-14 mb-5">
        <div className="flex items-center gap-3">
          <div className={`w-1 h-6 rounded-full bg-gradient-to-b ${gradClass}`} />
          <h2 className="text-white font-bold text-base md:text-lg tracking-tight">
            {title}
          </h2>
          <span className="text-gray-600 text-xs bg-white/5 px-2 py-0.5 rounded-full">
            {movies.length}
          </span>
        </div>
        {onSeeAll && (
          <button
            onClick={onSeeAll}
            className="flex items-center gap-1.5 text-purple-400 hover:text-purple-300 text-xs font-medium transition-all duration-200 hover:gap-2.5 group/btn"
          >
            Tümünü Gör
            <ArrowRight size={12} className="group-hover/btn:translate-x-0.5 transition-transform" />
          </button>
        )}
      </div>

      {/* Scroll Container */}
      <div className="relative">
        {/* Left Arrow */}
        {showLeft && (
          <button
            onClick={() => scroll("left")}
            className="absolute left-0 top-0 bottom-0 z-10 w-14 md:w-16 bg-gradient-to-r from-[#050507] via-[#050507]/80 to-transparent flex items-center justify-start pl-3 opacity-0 group-hover/row:opacity-100 transition-opacity duration-300"
          >
            <div className="w-9 h-9 flex items-center justify-center rounded-xl glass border border-white/15 hover:border-purple-500/50 hover:bg-purple-500/10 hover:shadow-[0_0_15px_rgba(124,58,237,0.3)] transition-all duration-200">
              <ChevronLeft size={18} className="text-white" />
            </div>
          </button>
        )}

        {/* Right Arrow */}
        {showRight && (
          <button
            onClick={() => scroll("right")}
            className="absolute right-0 top-0 bottom-0 z-10 w-14 md:w-16 bg-gradient-to-l from-[#050507] via-[#050507]/80 to-transparent flex items-center justify-end pr-3 opacity-0 group-hover/row:opacity-100 transition-opacity duration-300"
          >
            <div className="w-9 h-9 flex items-center justify-center rounded-xl glass border border-white/15 hover:border-purple-500/50 hover:bg-purple-500/10 hover:shadow-[0_0_15px_rgba(124,58,237,0.3)] transition-all duration-200">
              <ChevronRight size={18} className="text-white" />
            </div>
          </button>
        )}

        {/* Cards */}
        <div
          ref={rowRef}
          onScroll={handleScroll}
          className="flex gap-3 overflow-x-auto scrollbar-hide px-6 md:px-14 pb-2"
          style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
        >
          {movies.map((movie) => (
            <MovieCard key={movie.id} movie={movie} onSelect={onSelect} />
          ))}
        </div>
      </div>
    </div>
  );
}
