import { Play, Plus, ThumbsUp, ChevronDown, Star, Check, CheckCircle } from "lucide-react";
import { Movie } from "../data/movies";
import { useUser } from "../context/UserContext";
import { useWatchHistory } from "../context/WatchHistoryContext";

interface MovieCardProps {
  movie: Movie;
  onSelect: (movie: Movie) => void;
}

export function MovieCard({ movie, onSelect }: MovieCardProps) {
  const { toggleWatchlist, toggleLike, isInWatchlist, isLiked } = useUser();
  const { getProgress, isWatched, getLastEpisode } = useWatchHistory();

  const inWatchlist = isInWatchlist(movie.id);
  const liked = isLiked(movie.id);
  const watched = isWatched(movie.id);

  // Film için direkt progress, dizi için son izlenen bölüm
  const movieProgress = movie.type === "movie" ? getProgress(movie.id) : null;
  const lastEp = movie.type === "series" ? getLastEpisode(movie.id) : null;
  const activeProgress = movieProgress || lastEp;

  const progressPct = activeProgress && activeProgress.duration > 0
    ? Math.round((activeProgress.progress / activeProgress.duration) * 100)
    : 0;

  const hasContinue = !watched && progressPct > 5;

  return (
    <div
      className="group relative flex-shrink-0 w-[155px] md:w-[195px] lg:w-[215px] cursor-pointer"
      onClick={() => onSelect(movie)}
    >
      <div className="relative rounded-xl overflow-hidden transition-all duration-400 group-hover:scale-105 group-hover:-translate-y-1 group-hover:z-20 group-hover:shadow-[0_20px_60px_rgba(0,0,0,0.8)]">
        {/* Thumbnail */}
        <div className="relative aspect-[2/3] overflow-hidden bg-gray-900">
          <img
            src={movie.thumbnail}
            alt={movie.title}
            className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110"
            loading="lazy"
          />

          {/* Overlay */}
          <div className="absolute inset-0 bg-gradient-to-t from-black via-black/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />

          {/* Purple glow border on hover */}
          <div className="absolute inset-0 rounded-xl ring-0 group-hover:ring-1 ring-purple-500/40 transition-all duration-300" />

          {/* Badges */}
          <div className="absolute top-2 left-2 flex flex-col gap-1.5">
            {movie.isNew && (
              <span className="tag-new text-white text-[9px] font-bold px-2 py-0.5 rounded-md">YENİ</span>
            )}
            {movie.isTrending && !movie.isNew && (
              <span className="tag-trend text-white text-[9px] font-bold px-2 py-0.5 rounded-md">TREND</span>
            )}
          </div>

          {/* Score */}
          <div className="absolute top-2 right-2 score-badge text-yellow-400 text-[10px] font-bold px-2 py-0.5 rounded-md flex items-center gap-0.5">
            <Star size={8} fill="currentColor" />
            {movie.score}
          </div>

          {/* İzlendi rozeti */}
          {watched && (
            <div className="absolute bottom-8 left-2 flex items-center gap-1 bg-green-500/90 backdrop-blur-sm rounded-full px-1.5 py-0.5">
              <CheckCircle size={9} className="text-white" />
              <span className="text-white text-[8px] font-bold">İzlendi</span>
            </div>
          )}

          {/* Dizi bölüm bilgisi */}
          {hasContinue && lastEp && (
            <div className="absolute bottom-8 left-2 right-2 flex items-center gap-1">
              <span className="text-[8px] text-white/60 bg-black/60 px-1.5 py-0.5 rounded">
                S{lastEp.seasonNumber}E{lastEp.episodeNumber}
              </span>
            </div>
          )}

          {/* Progress bar */}
          {hasContinue && (
            <div className="absolute bottom-0 left-0 right-0 h-1 bg-white/20">
              <div
                className="h-full transition-all"
                style={{
                  width: `${progressPct}%`,
                  background: "linear-gradient(to right,#7c3aed,#ec4899)"
                }}
              />
            </div>
          )}

          {/* Watchlist indicator */}
          {inWatchlist && !movie.isNew && !movie.isTrending && (
            <div className="absolute top-2 left-2 w-5 h-5 bg-purple-500 rounded-full flex items-center justify-center shadow-[0_0_8px_rgba(124,58,237,0.6)]">
              <Check size={10} className="text-white" strokeWidth={3} />
            </div>
          )}

          {/* Hover Content */}
          <div className="absolute bottom-0 left-0 right-0 p-3 opacity-0 group-hover:opacity-100 transition-all duration-300 translate-y-1 group-hover:translate-y-0">
            <h3 className="text-white font-bold text-xs leading-tight mb-2 line-clamp-2 drop-shadow-lg">
              {movie.title}
            </h3>

            {/* Devam Et butonu */}
            {hasContinue && (
              <button
                onClick={(e) => { e.stopPropagation(); onSelect(movie); }}
                className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-[10px] font-bold text-white mb-2 transition-all hover:opacity-90"
                style={{ background: "linear-gradient(135deg,#7c3aed,#ec4899)" }}
              >
                <Play size={9} fill="white" />
                Devam Et · %{progressPct}
              </button>
            )}

            {/* Action Buttons */}
            <div className="flex items-center gap-1.5 mb-2">
              {/* Play */}
              <button
                onClick={(e) => { e.stopPropagation(); onSelect(movie); }}
                className="flex items-center justify-center w-7 h-7 bg-white rounded-full hover:bg-gray-200 transition-colors shadow-lg"
                title="Oynat"
              >
                <Play size={11} fill="black" className="ml-0.5 text-black" />
              </button>

              {/* Watchlist toggle */}
              <button
                onClick={(e) => { e.stopPropagation(); toggleWatchlist(movie.id); }}
                className={`flex items-center justify-center w-7 h-7 rounded-full border transition-all duration-200 ${
                  inWatchlist
                    ? "bg-purple-500 border-purple-400 shadow-[0_0_10px_rgba(124,58,237,0.5)]"
                    : "glass border-white/20 hover:border-purple-400 hover:bg-purple-500/20"
                }`}
                title={inWatchlist ? "Listeden Çıkar" : "Listeye Ekle"}
              >
                {inWatchlist
                  ? <Check size={11} className="text-white" strokeWidth={3} />
                  : <Plus size={12} className="text-white" />
                }
              </button>

              {/* Like toggle */}
              <button
                onClick={(e) => { e.stopPropagation(); toggleLike(movie.id); }}
                className={`flex items-center justify-center w-7 h-7 rounded-full border transition-all duration-200 ${
                  liked
                    ? "bg-green-500 border-green-400 shadow-[0_0_10px_rgba(34,197,94,0.5)]"
                    : "glass border-white/20 hover:border-green-400 hover:bg-green-500/20"
                }`}
                title={liked ? "Beğeniyi Kaldır" : "Beğen"}
              >
                <ThumbsUp size={11} className="text-white" />
              </button>

              {/* Detail */}
              <button
                onClick={(e) => { e.stopPropagation(); onSelect(movie); }}
                className="flex items-center justify-center w-7 h-7 glass border border-white/20 rounded-full hover:border-white/50 transition-all ml-auto"
                title="Detaylar"
              >
                <ChevronDown size={12} className="text-white" />
              </button>
            </div>

            {/* Meta */}
            <div className="flex items-center gap-1.5 text-[9px] text-gray-400">
              <span className="border border-gray-600 px-1.5 py-0.5 rounded text-gray-300">{movie.rating}</span>
              <span>{movie.year}</span>
              {movie.type === "series" && (
                <span className="text-purple-400">{movie.seasons} Sezon</span>
              )}
            </div>
          </div>
        </div>

        {/* Bottom info (always visible) */}
        <div className="p-2.5 bg-[#0f0f18] border-t border-white/5 group-hover:bg-[#13131f] transition-colors">
          <p className="text-white text-xs font-semibold line-clamp-1 mb-1">{movie.title}</p>
          <div className="flex items-center justify-between gap-1">
            <div className="flex items-center gap-1 flex-wrap">
              {movie.genre.slice(0, 2).map((g) => (
                <span key={g} className="text-[9px] text-gray-500 bg-white/5 px-1.5 py-0.5 rounded-md">{g}</span>
              ))}
            </div>
            {/* Mini progress göstergesi (hover dışında da görünsün) */}
            {hasContinue && (
              <span className="text-[9px] text-purple-400 font-bold flex-shrink-0">%{progressPct}</span>
            )}
            {watched && (
              <CheckCircle size={11} className="text-green-400 flex-shrink-0" />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
