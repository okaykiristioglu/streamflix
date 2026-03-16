import { useState } from "react";
import { Play, Clock, CheckCircle, ChevronRight, X } from "lucide-react";
import { Movie, Episode } from "../data/movies";
import { useWatchHistory } from "../context/WatchHistoryContext";
import { useMovies } from "../context/MoviesContext";

interface Props {
  onPlay: (movie: Movie, episode?: Episode) => void;
  onSelect: (movie: Movie) => void;
}

function formatRemaining(seconds: number): string {
  if (!isFinite(seconds) || seconds <= 0) return "";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (h > 0) return `${h}s ${m}d kaldı`;
  if (m > 0) return `${m}d kaldı`;
  return "";
}

export function ContinueWatchingRow({ onPlay, onSelect }: Props) {
  const { history, removeFromHistory, getNextEpisode } = useWatchHistory();
  const { movies } = useMovies();
  const [confirmKey, setConfirmKey] = useState<string | null>(null);
  const [hoverKey, setHoverKey] = useState<string | null>(null);

  // Her film için en güncel kaydı bul (completed olmayanlar)
  const movieMap = new Map<number, typeof history[0]>();
  history
    .filter(h => h.progress >= 60 && h.duration > 0) // DÜZELTME: 60 Saniye (1 Dakika) sınırı eklendi
    .sort((a, b) => new Date(b.lastWatched).getTime() - new Date(a.lastWatched).getTime())
    .forEach(h => {
      if (!movieMap.has(h.movieId)) movieMap.set(h.movieId, h);
    });

  type CardItem = {
    key: string;
    movie: Movie;
    entry: typeof history[0];
    playEpisode: Episode | undefined;
    isNext: boolean;
    pct: number;
    remaining: number;
    watchedCount: number;
  };

  const items: CardItem[] = [];

  movieMap.forEach((entry, movieId) => {
    const movie = movies.find(m => m.id === movieId);
    if (!movie) return;

    let playEpisode: Episode | undefined = undefined;
    let isNext = false;

    if (movie.type === "series" && movie.episodes && movie.episodes.length > 0) {
      const nextEp = getNextEpisode(movieId, movie.episodes);
      if (!nextEp) return; // Tüm bölümler tamamlandı

      const found = movie.episodes.find(e => e.id === nextEp.id);
      if (!found) return;

      // Son izlenen bölümün ilerleme durumunu kontrol et
      const lastEntry = history
        .filter(h => h.movieId === movieId && h.episodeId)
        .sort((a, b) => new Date(b.lastWatched).getTime() - new Date(a.lastWatched).getTime())[0];

      if (lastEntry) {
        const lastPct = lastEntry.duration > 0 ? lastEntry.progress / lastEntry.duration : 0;
        isNext = lastPct >= 0.9 && lastEntry.episodeId !== nextEp.id;
      }

      playEpisode = found;

      // Eğer bu bölüm de tamamlanmışsa gösterme
      const epPct = playEpisode
        ? (() => {
            const ep = history.find(h => h.movieId === movieId && h.episodeId === playEpisode!.id);
            return ep && ep.duration > 0 ? ep.progress / ep.duration : 0;
          })()
        : 0;
      if (epPct >= 0.9 && !isNext) return;
    } else if (movie.type === "movie") {
      // Film tamamlandıysa devam et'te gösterme
      const pct = entry.duration > 0 ? entry.progress / entry.duration : 0;
      if (pct >= 0.9 || entry.completed) return;
    }

    const epEntry = playEpisode
      ? history.find(h => h.movieId === movieId && h.episodeId === playEpisode!.id)
      : entry;

    const pct = epEntry && epEntry.duration > 0 && !isNext
      ? Math.round((epEntry.progress / epEntry.duration) * 100)
      : isNext ? 0 : Math.round((entry.progress / entry.duration) * 100);

    const remaining = epEntry && !isNext && epEntry.duration > epEntry.progress
      ? epEntry.duration - epEntry.progress : 0;

    const watchedCount = movie.type === "series"
      ? history.filter(h => h.movieId === movieId && h.completed).length
      : 0;

    const cardKey = `${movieId}_${playEpisode?.id ?? 0}`;

    items.push({ key: cardKey, movie, entry, playEpisode, isNext, pct, remaining, watchedCount });
  });

  // En son izlenene göre sırala
  items.sort((a, b) =>
    new Date(b.entry.lastWatched).getTime() - new Date(a.entry.lastWatched).getTime()
  );

  if (items.length === 0) return null;

  const handleDeleteClick = (e: React.MouseEvent, key: string, movieId: number) => {
    e.stopPropagation();
    if (confirmKey === key) {
      removeFromHistory(movieId);
      setConfirmKey(null);
      setHoverKey(null);
    } else {
      setConfirmKey(key);
      setTimeout(() => setConfirmKey(prev => prev === key ? null : prev), 3000);
    }
  };

  return (
    <div className="mb-8">
      {/* Başlık */}
      <div className="px-6 md:px-14 mb-4 flex items-center gap-3">
        <div className="w-1 h-5 rounded-full" style={{ background: "linear-gradient(to bottom, #3b82f6, #06b6d4)" }} />
        <h2 className="text-white font-bold text-lg">▶ Kaldığın Yerden Devam Et</h2>
        <span className="text-gray-500 text-sm">{items.length} içerik</span>
      </div>

      {/* Kartlar */}
      <div className="px-6 md:px-14 flex gap-4 overflow-x-auto pb-4 scrollbar-hide">
        {items.map(({ key, movie, playEpisode, isNext, pct, remaining, watchedCount }) => {
          const isHovered = hoverKey === key;
          const isConfirming = confirmKey === key;

          const thumb = isNext && playEpisode?.thumbnail
            ? playEpisode.thumbnail
            : playEpisode?.thumbnail
            ? playEpisode.thumbnail
            : movie.backdrop || movie.thumbnail;

          return (
            <div
              key={key}
              className="relative flex-shrink-0 w-72"
              onMouseEnter={() => setHoverKey(key)}
              onMouseLeave={() => { setHoverKey(null); }}
            >
              {/* Sil butonu — kart div'inin dışında z-50 ile */}
              <div
                className="absolute -top-2 -right-2 z-50"
                style={{ opacity: isHovered || isConfirming ? 1 : 0, transition: "opacity 0.2s", pointerEvents: isHovered || isConfirming ? "auto" : "none" }}
              >
                {isConfirming ? (
                  <div className="flex items-center gap-1 bg-black/90 border border-red-500/40 rounded-xl px-2 py-1 shadow-xl">
                    <span className="text-[10px] text-red-300 font-bold whitespace-nowrap">Emin misin?</span>
                    <button
                      onClick={(e) => handleDeleteClick(e, key, movie.id)}
                      className="w-6 h-6 rounded-lg bg-red-500 hover:bg-red-600 flex items-center justify-center transition-all"
                    >
                      <span className="text-white text-[10px] font-bold">✓</span>
                    </button>
                    <button
                      onClick={(e) => { e.stopPropagation(); setConfirmKey(null); }}
                      className="w-6 h-6 rounded-lg bg-gray-700 hover:bg-gray-600 flex items-center justify-center transition-all"
                    >
                      <X size={10} className="text-white" />
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={(e) => handleDeleteClick(e, key, movie.id)}
                    className="w-7 h-7 rounded-full bg-black/90 hover:bg-red-500 border border-white/20 hover:border-red-400 flex items-center justify-center shadow-xl transition-all hover:scale-110"
                    title="Listeden Kaldır"
                  >
                    <X size={12} className="text-white" />
                  </button>
                )}
              </div>

              {/* Kart */}
              <div
                className="relative rounded-xl overflow-hidden border transition-all duration-300 hover:scale-[1.02]"
                style={{
                  background: "#0f0f18",
                  borderColor: isConfirming ? "rgba(239,68,68,0.5)" : isHovered ? "rgba(124,58,237,0.4)" : "rgba(255,255,255,0.05)",
                  boxShadow: isHovered ? "0 20px 60px rgba(0,0,0,0.8)" : "none",
                }}
              >
                {/* Thumbnail */}
                <div
                  className="relative aspect-video bg-gray-900 cursor-pointer overflow-hidden"
                  onClick={() => onPlay(movie, playEpisode)}
                >
                  {thumb ? (
                    <img
                      src={thumb as string}
                      alt={movie.title}
                      className="w-full h-full object-cover transition-transform duration-500"
                      style={{ transform: isHovered ? "scale(1.05)" : "scale(1)" }}
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-gray-800">
                      <span className="text-4xl">🎬</span>
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-transparent" />

                  {/* Play overlay */}
                  <div
                    className="absolute inset-0 flex items-center justify-center transition-all duration-300"
                    style={{ opacity: isHovered ? 1 : 0 }}
                  >
                    <div
                      className="w-14 h-14 rounded-full flex items-center justify-center shadow-[0_0_30px_rgba(124,58,237,0.8)]"
                      style={{ background: "linear-gradient(135deg,#7c3aed,#ec4899)" }}
                    >
                      <Play size={22} fill="white" className="text-white ml-1" />
                    </div>
                  </div>

                  {/* Progress bar */}
                  <div className="absolute bottom-0 left-0 right-0 h-1 bg-white/10">
                    <div
                      className="h-full transition-all"
                      style={{
                        width: `${pct}%`,
                        background: isNext
                          ? "linear-gradient(to right,#3b82f6,#06b6d4)"
                          : "linear-gradient(to right,#7c3aed,#ec4899)"
                      }}
                    />
                  </div>

                  {/* Episode badge */}
                  {playEpisode && (
                    <div className="absolute top-2 left-2">
                      <span
                        className="text-[10px] font-bold px-2 py-0.5 rounded-md text-white"
                        style={{ background: isNext ? "rgba(59,130,246,0.85)" : "rgba(124,58,237,0.85)" }}
                      >
                        {isNext
                          ? `Sonraki: S${playEpisode.seasonNumber}E${playEpisode.episodeNumber}`
                          : `S${playEpisode.seasonNumber}E${playEpisode.episodeNumber}`}
                      </span>
                    </div>
                  )}

                  {/* % badge */}
                  {pct > 0 && (
                    <div className="absolute top-2 right-2">
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-md text-white bg-black/70">
                        %{pct}
                      </span>
                    </div>
                  )}

                  {/* Kalan süre */}
                  {remaining > 60 && (
                    <div className="absolute bottom-3 left-2 flex items-center gap-1">
                      <Clock size={9} className="text-white/60" />
                      <span className="text-[9px] text-white/60">{formatRemaining(remaining)}</span>
                    </div>
                  )}

                  {/* İzlendi sayısı */}
                  {watchedCount > 0 && (
                    <div className="absolute bottom-3 right-2 flex items-center gap-1">
                      <CheckCircle size={9} className="text-green-400" />
                      <span className="text-[9px] text-green-400">{watchedCount} bölüm izlendi</span>
                    </div>
                  )}
                </div>

                {/* Alt bilgi */}
                <div className="p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <p className="text-white text-xs font-bold line-clamp-1">{movie.title}</p>
                      {isNext && playEpisode ? (
                        <p className="text-blue-400 text-[10px] mt-0.5 line-clamp-1">
                          ▶ Sonraki: {playEpisode.episodeNumber}. {playEpisode.title}
                        </p>
                      ) : playEpisode ? (
                        <p className="text-purple-300 text-[10px] mt-0.5 line-clamp-1">
                          {playEpisode.episodeNumber}. {playEpisode.title}
                        </p>
                      ) : (
                        <p className="text-gray-500 text-[10px] mt-0.5">
                          {movie.year} • {movie.type === "series" ? `${movie.seasons} Sezon` : movie.duration}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1 flex-shrink-0">
                      <button
                        onClick={() => onPlay(movie, playEpisode)}
                        className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold text-white transition-all hover:scale-105"
                        style={{ background: isNext ? "linear-gradient(135deg,#3b82f6,#06b6d4)" : "linear-gradient(135deg,#7c3aed,#ec4899)" }}
                      >
                        <Play size={8} fill="white" />
                        {isNext ? "Sonraki" : "Devam"}
                      </button>
                      <button
                        onClick={() => onSelect(movie)}
                        className="p-1.5 rounded-lg text-gray-500 hover:text-white hover:bg-white/10 transition-all"
                        title="Detaylar"
                      >
                        <ChevronRight size={13} />
                      </button>
                    </div>
                  </div>

                  {/* Progress bar */}
                  {pct > 0 && (
                    <div className="flex items-center gap-2 mt-2">
                      <div className="flex-1 h-1 bg-white/10 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${pct}%`,
                            background: isNext
                              ? "linear-gradient(to right,#3b82f6,#06b6d4)"
                              : "linear-gradient(to right,#7c3aed,#ec4899)"
                          }}
                        />
                      </div>
                      <span className="text-gray-600 text-[9px] w-7 text-right">%{pct}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
