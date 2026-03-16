import { Play, Info, Plus, ThumbsUp, ChevronRight, Check } from "lucide-react";
import { Movie } from "../data/movies";
import { useState, useEffect } from "react";
import { useUser } from "../context/UserContext";

interface HeroProps {
  movies: Movie[];
  onSelect: (movie: Movie) => void;
}

export function Hero({ movies, onSelect }: HeroProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [transitioning, setTransitioning] = useState(false);
  const { toggleWatchlist, toggleLike, isInWatchlist, isLiked } = useUser();

  const featured = movies.filter((m) => m.isTrending).slice(0, 5);

  useEffect(() => {
    if (featured.length <= 1) return;
    const timer = setInterval(() => {
      setTransitioning(true);
      setTimeout(() => {
        setCurrentIndex((prev) => (prev + 1) % featured.length);
        setTransitioning(false);
      }, 300);
    }, 7000);
    return () => clearInterval(timer);
  }, [featured.length]);

  const goTo = (i: number) => {
    setTransitioning(true);
    setTimeout(() => {
      setCurrentIndex(i);
      setTransitioning(false);
    }, 200);
  };

  const movie = featured[currentIndex];
  if (!movie) return null;

  const inWatchlist = isInWatchlist(movie.id);
  const liked = isLiked(movie.id);

  return (
    <div className="relative w-full h-[92vh] min-h-[600px] overflow-hidden">
      {/* Background Images */}
      {featured.map((m, i) => (
        <div
          key={m.id}
          className={`absolute inset-0 transition-all duration-1000 ${
            i === currentIndex ? "opacity-100 scale-100" : "opacity-0 scale-105"
          }`}
        >
          <img src={m.backdrop} alt={m.title} className="w-full h-full object-cover" />
        </div>
      ))}

      {/* Multi-layer gradients */}
      <div className="absolute inset-0 bg-gradient-to-r from-black via-black/60 to-transparent" />
      <div className="absolute inset-0 bg-gradient-to-t from-[#050507] via-transparent to-black/40" />
      <div className="absolute inset-0 bg-gradient-to-br from-purple-950/20 via-transparent to-transparent" />
      <div className="absolute inset-0 grid-pattern opacity-30" />

      {/* Content */}
      <div
        className={`relative z-10 h-full flex flex-col justify-end pb-20 px-6 md:px-14 max-w-screen-2xl mx-auto transition-all duration-300 ${
          transitioning ? "opacity-0 translate-y-3" : "opacity-100 translate-y-0"
        }`}
      >
        <div className="max-w-2xl">
          {/* Badges */}
          <div className="flex items-center gap-3 mb-5 flex-wrap">
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full tag-trend text-white text-xs font-bold">
              <span className="w-1.5 h-1.5 bg-white rounded-full pulse-dot" />
              #{currentIndex + 1} TREND
            </div>
            <div className="glass rounded-full px-3 py-1.5 text-gray-300 text-xs font-medium flex items-center gap-1.5">
              {movie.type === "series" ? <>📺 {movie.seasons} Sezon</> : <>🎬 {movie.duration}</>}
            </div>
            <div className="glass rounded-full px-3 py-1.5 text-gray-300 text-xs font-medium">{movie.year}</div>
            <div className="glass rounded-full px-3 py-1.5 text-xs font-medium flex items-center gap-1">
              <span className="text-yellow-400">★</span>
              <span className="text-white font-bold">{movie.score}</span>
              <span className="text-gray-400">/10</span>
            </div>
          </div>

          {/* Title */}
          <h1 className="text-5xl md:text-7xl font-black text-white mb-2 leading-[1.05] tracking-tight drop-shadow-2xl">
            {movie.title}
          </h1>

          {/* Genres */}
          <div className="flex items-center gap-2 mb-5 flex-wrap">
            {movie.genre.slice(0, 4).map((g, i) => (
              <span key={g} className="flex items-center gap-2 text-gray-300 text-sm">
                {i > 0 && <span className="w-1 h-1 bg-gray-600 rounded-full" />}
                {g}
              </span>
            ))}
          </div>

          {/* Description */}
          <p className="text-gray-300 text-sm md:text-base leading-relaxed mb-8 line-clamp-2 max-w-lg">
            {movie.description}
          </p>

          {/* Buttons */}
          <div className="flex items-center gap-3 flex-wrap">
            {/* Oynat */}
            <button
              onClick={() => onSelect(movie)}
              className="group flex items-center gap-2.5 bg-white text-black font-bold px-7 py-3.5 rounded-xl hover:bg-gray-100 transition-all duration-200 text-sm md:text-base shadow-[0_0_30px_rgba(255,255,255,0.2)] hover:shadow-[0_0_40px_rgba(255,255,255,0.3)]"
            >
              <Play size={18} fill="black" />
              Oynat
              <ChevronRight size={16} className="group-hover:translate-x-0.5 transition-transform" />
            </button>

            {/* Daha Fazla */}
            <button
              onClick={() => onSelect(movie)}
              className="flex items-center gap-2.5 glass text-white font-semibold px-7 py-3.5 rounded-xl hover:bg-white/10 transition-all duration-200 text-sm md:text-base border border-white/15 hover:border-white/25"
            >
              <Info size={18} />
              Daha Fazla
            </button>

            {/* Listeye Ekle */}
            <button
              onClick={() => toggleWatchlist(movie.id)}
              className={`flex items-center justify-center w-12 h-12 rounded-xl border transition-all duration-200 ${
                inWatchlist
                  ? "bg-purple-500/30 border-purple-400 shadow-[0_0_15px_rgba(124,58,237,0.4)]"
                  : "glass border-white/15 hover:border-purple-500/50 hover:bg-purple-500/10"
              }`}
              title={inWatchlist ? "Listeden Çıkar" : "Listeye Ekle"}
            >
              {inWatchlist
                ? <Check size={20} className="text-purple-300" strokeWidth={2.5} />
                : <Plus size={20} className="text-gray-300" />
              }
            </button>

            {/* Beğen */}
            <button
              onClick={() => toggleLike(movie.id)}
              className={`flex items-center justify-center w-12 h-12 rounded-xl border transition-all duration-200 ${
                liked
                  ? "bg-green-500/30 border-green-400 shadow-[0_0_15px_rgba(34,197,94,0.4)]"
                  : "glass border-white/15 hover:border-pink-500/50 hover:bg-pink-500/10"
              }`}
              title={liked ? "Beğeniyi Kaldır" : "Beğen"}
            >
              <ThumbsUp size={18} className={liked ? "text-green-300" : "text-gray-300"} />
            </button>
          </div>
        </div>

        {/* Slide Indicators */}
        {featured.length > 1 && (
          <div className="flex items-center gap-2 mt-10">
            {featured.map((_, i) => (
              <button
                key={i}
                onClick={() => goTo(i)}
                className={`rounded-full transition-all duration-500 ${
                  i === currentIndex
                    ? "w-8 h-2 bg-purple-500 shadow-[0_0_8px_rgba(124,58,237,0.8)]"
                    : "w-2 h-2 bg-gray-600 hover:bg-gray-400"
                }`}
              />
            ))}
            <div className="ml-4 flex-1 max-w-32 h-[2px] bg-white/10 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-purple-500 to-pink-500 rounded-full"
                style={{ width: `${((currentIndex + 1) / featured.length) * 100}%`, transition: "width 0.5s ease" }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Side thumbnails */}
      <div className="absolute right-8 bottom-1/2 translate-y-1/2 hidden xl:flex flex-col gap-3 z-10">
        {featured.map((m, i) => (
          <button
            key={m.id}
            onClick={() => goTo(i)}
            className={`relative w-20 h-12 rounded-lg overflow-hidden transition-all duration-300 ${
              i === currentIndex
                ? "scale-110 ring-2 ring-purple-500 shadow-[0_0_15px_rgba(124,58,237,0.5)]"
                : "opacity-50 hover:opacity-80 hover:scale-105"
            }`}
          >
            <img src={m.thumbnail} alt={m.title} className="w-full h-full object-cover" />
            <div className={`absolute inset-0 ${i === currentIndex ? "bg-purple-500/20" : "bg-black/40"}`} />
          </button>
        ))}
      </div>
    </div>
  );
}
