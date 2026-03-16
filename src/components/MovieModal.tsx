import { X, Play, Plus, ThumbsUp, ThumbsDown, Share2, Star, PlayCircle, Clock, Calendar, Shield, Check, Crown } from "lucide-react";
import { Movie, Episode } from "../data/movies";
import { useEffect, useState } from "react";
import VideoPlayer from "./VideoPlayer";
import { useUser } from "../context/UserContext";
import { useAuth } from "../context/AuthContext";
import { useWatchHistory } from "../context/WatchHistoryContext";

interface MovieModalProps {
  movie: Movie;
  onClose: () => void;
  relatedMovies: Movie[];
  onSelect: (movie: Movie) => void;
}

export function MovieModal({ movie, onClose, relatedMovies, onSelect }: MovieModalProps) {
  const [playerOpen, setPlayerOpen] = useState(false);
  const [selectedEpisode, setSelectedEpisode] = useState<Episode | undefined>(undefined);
  const [selectedSeason, setSelectedSeason] = useState(1);
  const [shared, setShared] = useState(false);
  const [showVipWall, setShowVipWall] = useState(false);

  const { toggleWatchlist, toggleLike, toggleDislike, isInWatchlist, isLiked, isDisliked } = useUser();
  const { isVip, isAdmin, isLoggedIn } = useAuth();
  const { getProgress, isWatched, getLastEpisode, markAsWatched, unmarkWatched } = useWatchHistory();

  const handleMarkWatched = () => {
    if (movieWatched) {
      // Zaten izlendiyse → geri al
      unmarkWatched(movie.id);
    } else {
      // İzlenmemişse → izlendi işaretle
      if (movie.type === "movie") {
        markAsWatched(movie.id, movie.title, "movie");
      } else if (movie.type === "series" && movie.episodes) {
        movie.episodes.forEach(ep => {
          markAsWatched(movie.id, movie.title, "series", ep.id, ep.title, ep.seasonNumber, ep.episodeNumber);
        });
      }
    }
  };
  const movieProgress = movie.type === "movie" ? getProgress(movie.id) : null;
  const lastEpisodeEntry = movie.type === "series" ? getLastEpisode(movie.id) : null;
  const movieWatched = isWatched(movie.id);

  // Devam et butonu için
  const continueEpisode = lastEpisodeEntry
    ? movie.episodes?.find((e) => e.id === lastEpisodeEntry.episodeId)
    : undefined;
  const continuePct = movieProgress && movieProgress.duration > 0
    ? Math.round((movieProgress.progress / movieProgress.duration) * 100)
    : lastEpisodeEntry && lastEpisodeEntry.duration > 0
    ? Math.round((lastEpisodeEntry.progress / lastEpisodeEntry.duration) * 100)
    : 0;
  const hasContinue = continuePct > 5 && !movieWatched;

  const inWatchlist = isInWatchlist(movie.id);
  const liked = isLiked(movie.id);
  const disliked = isDisliked(movie.id);

  const seasons = movie.episodes
    ? Array.from(new Set(movie.episodes.map((e) => e.seasonNumber))).sort((a, b) => a - b)
    : [];

  const episodesInSeason = movie.episodes?.filter((e) => e.seasonNumber === selectedSeason) ?? [];

  const hasVideo =
    movie.type === "movie"
      ? !!movie.videoUrl
      : (movie.episodes?.some((e) => !!e.videoUrl) ?? false);

  useEffect(() => {
    document.body.style.overflow = "hidden";
    const handleKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", handleKey);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", handleKey);
    };
  }, [onClose]);

  const canWatch = isAdmin || isVip;

  const handlePlay = (episode?: Episode) => {
    if (!isLoggedIn) {
      setShowVipWall(true);
      return;
    }
    if (!canWatch) {
      setShowVipWall(true);
      return;
    }
    setSelectedEpisode(episode);
    setPlayerOpen(true);
  };

  const handleShare = () => {
    setShared(true);
    const text = `${movie.title} (${movie.year}) - StreamFlix'te izle!`;
    navigator.clipboard?.writeText(text).catch(() => {});
    setTimeout(() => setShared(false), 2500);
  };

  if (playerOpen) {
    return (
      <VideoPlayer
        url={movie.type === "series" ? (selectedEpisode?.videoUrl ?? "") : (movie.videoUrl ?? "")}
        title={movie.title}
        movieId={movie.id}
        movieType={movie.type}
        episodes={movie.type === "series" ? movie.episodes : undefined}
        initialEpisode={selectedEpisode}
        onClose={() => setPlayerOpen(false)}
      />
    );
  }

  // VIP Duvarı
  if (showVipWall) {
    return (
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4" style={{ background: "rgba(5,5,7,0.95)", backdropFilter: "blur(20px)" }}>
        <div className="w-full max-w-md rounded-3xl border overflow-hidden shadow-2xl text-center" style={{ background: "linear-gradient(135deg, #0f0a00 0%, #1a0f00 50%, #0a0010 100%)", borderColor: "rgba(234,179,8,0.25)" }}>
          {/* Backdrop blur */}
          <div className="relative h-40 overflow-hidden">
            {movie.backdrop && <img src={movie.backdrop} alt="" className="w-full h-full object-cover opacity-30 blur-sm scale-110" />}
            <div className="absolute inset-0 bg-gradient-to-b from-transparent to-[#0f0a00]" />
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-yellow-500 to-orange-500 flex items-center justify-center shadow-[0_0_40px_rgba(234,179,8,0.5)]">
                <Crown size={36} className="text-white" />
              </div>
            </div>
          </div>

          <div className="px-8 pb-8 pt-4">
            <h2 className="text-white font-black text-2xl mb-2">VIP Üyelik Gerekli</h2>
            <p className="text-yellow-500/70 text-sm leading-relaxed mb-6">
              {!isLoggedIn
                ? "Bu içeriği izlemek için giriş yapmanız ve VIP üye olmanız gerekmektedir."
                : "Bu içeriği izlemek için VIP üye olmanız gerekmektedir. Lütfen sistem yöneticinizle iletişime geçin."}
            </p>

            {/* VIP avantajları */}
            <div className="rounded-2xl border p-4 mb-6 text-left space-y-2.5" style={{ background: "rgba(234,179,8,0.05)", borderColor: "rgba(234,179,8,0.15)" }}>
              {[
                "Sınırsız film ve dizi izleme",
                "Yüksek kaliteli video akışı",
                "Tüm içeriklere tam erişim",
                "Özel VIP içerikler",
              ].map((item, i) => (
                <div key={i} className="flex items-center gap-2.5 text-sm text-yellow-200/80">
                  <div className="w-5 h-5 rounded-full bg-yellow-500/20 border border-yellow-500/30 flex items-center justify-center flex-shrink-0">
                    <Crown size={10} className="text-yellow-400" />
                  </div>
                  {item}
                </div>
              ))}
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => setShowVipWall(false)}
                className="flex-1 py-3 rounded-xl border border-white/10 text-gray-400 hover:text-white hover:bg-white/5 text-sm font-semibold transition-all"
              >
                Geri Dön
              </button>
              <button
                onClick={() => { setShowVipWall(false); onClose(); }}
                className="flex-1 py-3 rounded-xl bg-gradient-to-r from-yellow-500 to-orange-500 hover:from-yellow-400 hover:to-orange-400 text-white font-bold text-sm transition-all shadow-[0_0_20px_rgba(234,179,8,0.3)] flex items-center justify-center gap-2"
              >
                <Crown size={16} />
                Kapat
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center modal-backdrop overflow-y-auto py-8 px-4"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        className="relative w-full max-w-2xl rounded-2xl overflow-hidden shadow-[0_25px_80px_rgba(0,0,0,0.9)] my-auto"
        style={{ background: "linear-gradient(180deg, #0f0f1a 0%, #080810 100%)", border: "1px solid rgba(255,255,255,0.08)" }}
      >
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 z-20 w-9 h-9 glass rounded-xl flex items-center justify-center hover:bg-white/10 transition-all border border-white/10"
        >
          <X size={16} className="text-white" />
        </button>

        {/* Backdrop */}
        <div className="relative h-72 md:h-[360px] overflow-hidden">
          <img src={movie.backdrop} alt={movie.title} className="w-full h-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0f0f1a] via-[#0f0f1a]/20 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0f0f1a]/70 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-br from-purple-950/30 to-transparent" />

          {/* Title & Actions */}
          <div className="absolute bottom-0 left-0 right-0 p-6">
            <div className="flex items-center gap-2 mb-3 flex-wrap">
              {movie.isNew && (
                <span className="tag-new text-white text-[10px] font-bold px-2 py-0.5 rounded-md">YENİ</span>
              )}
              {movie.isTrending && (
                <span className="tag-trend text-white text-[10px] font-bold px-2 py-0.5 rounded-md">TREND</span>
              )}
              {!hasVideo && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-md text-orange-300 border border-orange-500/30 bg-orange-500/10">
                  Video Bekleniyor
                </span>
              )}
            </div>

            <h2 className="text-white font-black text-3xl md:text-4xl mb-4 drop-shadow-lg tracking-tight">
              {movie.title}
            </h2>

            <div className="flex items-center gap-3 flex-wrap">
              {/* Devam Et veya Oynat */}
              {hasContinue && canWatch ? (
                <button
                  onClick={() => {
                    if (movie.type === "series" && continueEpisode) {
                      handlePlay(continueEpisode);
                    } else {
                      handlePlay();
                    }
                  }}
                  className="flex items-center gap-2 font-bold px-6 py-2.5 rounded-xl transition-all text-sm active:scale-95 text-white shadow-[0_0_20px_rgba(124,58,237,0.4)]"
                  style={{ background: "linear-gradient(135deg,#7c3aed,#ec4899)" }}
                >
                  <Play size={16} fill="white" />
                  Devam Et · %{continuePct}
                </button>
              ) : (
                <button
                  onClick={() => { if (movie.type === "series") { handlePlay(movie.episodes?.[0]); } else { handlePlay(); } }}
                  className={`flex items-center gap-2 font-bold px-6 py-2.5 rounded-xl transition-all text-sm active:scale-95 ${
                    canWatch
                      ? "bg-white text-black hover:bg-gray-100 shadow-[0_0_20px_rgba(255,255,255,0.15)]"
                      : "bg-gradient-to-r from-yellow-500 to-orange-500 text-white hover:from-yellow-400 hover:to-orange-400 shadow-[0_0_20px_rgba(234,179,8,0.3)]"
                  }`}
                >
                  {canWatch ? <Play size={16} fill="black" /> : <Crown size={16} />}
                  {canWatch
                    ? (movie.type === "series"
                      ? (movieWatched ? "Baştan İzle" : "1. Bölümü Oynat")
                      : (movieWatched ? "Baştan İzle" : "Oynat"))
                    : "VIP ile İzle"
                  }
                </button>
              )}

              {/* Listeye Ekle */}
              <button
                onClick={() => toggleWatchlist(movie.id)}
                title={inWatchlist ? "Listeden Çıkar" : "Listeye Ekle"}
                className={`w-10 h-10 flex items-center justify-center rounded-xl border transition-all duration-200 active:scale-95 ${
                  inWatchlist
                    ? "border-purple-400 bg-purple-500/20 shadow-[0_0_12px_rgba(124,58,237,0.4)]"
                    : "glass border-white/15 hover:border-purple-400/50 hover:bg-purple-500/10"
                }`}
              >
                {inWatchlist
                  ? <Check size={17} className="text-purple-400" strokeWidth={2.5} />
                  : <Plus size={17} className="text-white" />
                }
              </button>

              {/* Beğen */}
              <button
                onClick={() => toggleLike(movie.id)}
                title={liked ? "Beğeniyi Kaldır" : "Beğen"}
                className={`w-10 h-10 flex items-center justify-center rounded-xl border transition-all duration-200 active:scale-95 ${
                  liked
                    ? "border-green-400 bg-green-500/20 shadow-[0_0_12px_rgba(34,197,94,0.4)]"
                    : "glass border-white/15 hover:border-green-400/50 hover:bg-green-500/10"
                }`}
              >
                <ThumbsUp size={15} className={liked ? "text-green-400" : "text-white"} />
              </button>

              {/* Beğenme */}
              <button
                onClick={() => toggleDislike(movie.id)}
                title={disliked ? "Beğenmemeyi Kaldır" : "Beğenme"}
                className={`w-10 h-10 flex items-center justify-center rounded-xl border transition-all duration-200 active:scale-95 ${
                  disliked
                    ? "border-red-400 bg-red-500/20 shadow-[0_0_12px_rgba(239,68,68,0.4)]"
                    : "glass border-white/15 hover:border-red-400/50 hover:bg-red-500/10"
                }`}
              >
                <ThumbsDown size={15} className={disliked ? "text-red-400" : "text-white"} />
              </button>

              {/* İzlendi İşaretle / Geri Al */}
              {isLoggedIn && (
                <button
                  onClick={handleMarkWatched}
                  title={movieWatched ? "İzlendi işaretini kaldır" : "İzlendi olarak işaretle"}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border transition-all duration-200 active:scale-95 text-xs font-semibold ${
                    movieWatched
                      ? "border-green-400 bg-green-500/20 text-green-300 shadow-[0_0_12px_rgba(34,197,94,0.3)] hover:bg-red-500/20 hover:border-red-400 hover:text-red-300"
                      : "glass border-white/15 hover:border-green-400/50 hover:bg-green-500/10 text-gray-300 hover:text-green-300"
                  }`}
                >
                  <Check size={13} className={movieWatched ? "text-green-400" : ""} />
                  {movieWatched ? "✓ İzlendi (Geri Al)" : "İzlendi İşaretle"}
                </button>
              )}

              {/* Paylaş */}
              <button
                onClick={handleShare}
                title={shared ? "Kopyalandı!" : "Paylaş"}
                className={`w-10 h-10 flex items-center justify-center rounded-xl border transition-all duration-200 ml-auto active:scale-95 ${
                  shared
                    ? "border-blue-400 bg-blue-500/20 shadow-[0_0_12px_rgba(59,130,246,0.4)]"
                    : "glass border-white/15 hover:border-blue-400/50 hover:bg-blue-500/10"
                }`}
              >
                {shared
                  ? <Check size={15} className="text-blue-400" />
                  : <Share2 size={15} className="text-white" />
                }
              </button>
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="p-6">
          {/* Paylaşım bildirimi */}
          {shared && (
            <div className="mb-4 px-4 py-2.5 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-300 text-xs flex items-center gap-2">
              <Check size={12} />
              Film bilgisi panoya kopyalandı!
            </div>
          )}

          {/* Meta Pills */}
          <div className="flex items-center gap-2 mb-5 flex-wrap">
            <div className="flex items-center gap-1.5 score-badge px-3 py-1.5 rounded-xl text-sm font-bold">
              <Star size={12} fill="#facc15" className="text-yellow-400" />
              <span className="text-white">{movie.score}</span>
              <span className="text-gray-500 font-normal text-xs">/10</span>
            </div>
            <div className="glass border border-white/8 px-3 py-1.5 rounded-xl text-xs text-gray-400 flex items-center gap-1.5">
              <Calendar size={11} />{movie.year}
            </div>
            <div className="glass border border-white/8 px-3 py-1.5 rounded-xl text-xs text-gray-400 flex items-center gap-1.5">
              <Shield size={11} />{movie.rating}
            </div>
            <div className="glass border border-white/8 px-3 py-1.5 rounded-xl text-xs text-gray-400 flex items-center gap-1.5">
              <Clock size={11} />
              {movie.type === "series" ? `${movie.seasons} Sezon` : movie.duration}
            </div>
            <div className={`px-3 py-1.5 rounded-xl text-xs font-semibold ${
              movie.type === "series"
                ? "bg-purple-500/20 text-purple-300 border border-purple-500/30"
                : "bg-pink-500/20 text-pink-300 border border-pink-500/30"
            }`}>
              {movie.type === "series" ? "Dizi" : "Film"}
            </div>
          </div>

          {/* Description */}
          <p className="text-gray-300 text-sm leading-relaxed mb-6">{movie.description}</p>

          {/* Details */}
          <div className="glass rounded-xl p-4 border border-white/5 mb-6 grid grid-cols-2 gap-3 text-sm">
            <div>
              <span className="text-gray-600 text-xs block mb-1">Türler</span>
              <div className="flex flex-wrap gap-1">
                {movie.genre.map((g) => (
                  <span key={g} className="text-gray-300 text-xs bg-white/5 px-2 py-0.5 rounded-md">{g}</span>
                ))}
              </div>
            </div>
            <div>
              <span className="text-gray-600 text-xs block mb-1">IMDb Puanı</span>
              <span className="gradient-text-gold font-bold text-lg">{movie.score}</span>
            </div>
          </div>

          {/* Watchlist durumu */}
          {inWatchlist && (
            <div className="mb-6 px-4 py-3 rounded-xl bg-purple-500/10 border border-purple-500/20 text-purple-300 text-xs flex items-center gap-2">
              <Check size={13} className="text-purple-400" />
              Bu içerik listenize ekli
            </div>
          )}

          {/* Episodes Section */}
          {movie.type === "series" && (
            <div className="mb-6">
              <h3 className="text-white font-bold text-sm mb-4 flex items-center gap-2">
                <div className="w-1 h-4 bg-gradient-to-b from-purple-500 to-pink-500 rounded-full" />
                <PlayCircle size={16} className="text-purple-400" />
                Bölümler
              </h3>

              {seasons.length === 0 ? (
                <div className="glass rounded-xl p-5 text-center border border-white/5">
                  <p className="text-gray-500 text-sm">Henüz bölüm eklenmemiş.</p>
                  <p className="text-gray-600 text-xs mt-1">Admin panelinden bölüm ekleyebilirsiniz.</p>
                </div>
              ) : (
                <>
                  {seasons.length > 1 && (
                    <div className="flex gap-2 mb-4 overflow-x-auto pb-1 scrollbar-hide">
                      {seasons.map((s) => (
                        <button
                          key={s}
                          onClick={() => setSelectedSeason(s)}
                          className={`px-4 py-1.5 rounded-xl text-sm font-medium whitespace-nowrap transition-all flex-shrink-0 ${
                            selectedSeason === s
                              ? "bg-gradient-to-r from-purple-600 to-violet-600 text-white shadow-[0_0_15px_rgba(124,58,237,0.4)]"
                              : "glass border border-white/8 text-gray-400 hover:text-white"
                          }`}
                        >
                          Sezon {s}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="space-y-2">
                    {episodesInSeason.map((ep) => {
                      const epProgress = getProgress(movie.id, ep.id);
                      const epWatched = isWatched(movie.id, ep.id);
                      const epPct = epProgress && epProgress.duration > 0
                        ? Math.round((epProgress.progress / epProgress.duration) * 100) : 0;
                      const isCurrentContinue = continueEpisode?.id === ep.id;
                      return (
                      <div
                        key={ep.id}
                        className={`flex gap-3 p-3 rounded-xl glass border transition-all group cursor-pointer ${
                          isCurrentContinue
                            ? "border-purple-500/40 bg-purple-500/10"
                            : epWatched
                            ? "border-green-500/20 bg-green-500/5"
                            : "border-white/5 hover:border-purple-500/20 hover:bg-purple-500/5"
                        }`}
                        onClick={() => canWatch ? handlePlay(ep) : setShowVipWall(true)}
                      >
                        <div className="relative w-24 h-14 rounded-lg overflow-hidden flex-shrink-0 bg-gray-900">
                          {ep.thumbnail ? (
                            <img src={ep.thumbnail} alt={ep.title} className="w-full h-full object-cover" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center">
                              <span className="text-gray-600 text-lg font-bold">{ep.episodeNumber}</span>
                            </div>
                          )}
                          <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                            <div className="w-8 h-8 bg-white/20 backdrop-blur-sm rounded-full flex items-center justify-center">
                              <Play size={14} fill="white" className="text-white ml-0.5" />
                            </div>
                          </div>
                          {!ep.videoUrl && (
                            <div className="absolute bottom-0 right-0 bg-orange-500 text-white text-[7px] font-bold px-1 rounded-tl">YOK</div>
                          )}
                          {epWatched && (
                            <div className="absolute top-1 right-1 w-5 h-5 bg-green-500/90 rounded-full flex items-center justify-center">
                              <Check size={9} className="text-white" strokeWidth={3} />
                            </div>
                          )}
                          {/* Episode progress bar */}
                          {epPct > 0 && !epWatched && (
                            <div className="absolute bottom-0 left-0 right-0 h-1 bg-black/60">
                              <div className="h-full" style={{ width: `${epPct}%`, background: "linear-gradient(to right,#7c3aed,#ec4899)" }} />
                            </div>
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-white text-xs font-semibold flex-1 min-w-0">
                              <span className="text-gray-500 mr-1">{ep.episodeNumber}.</span>
                              {ep.title}
                              {isCurrentContinue && (
                                <span className="ml-2 text-[9px] text-purple-400 font-bold">▶ Devam Et</span>
                              )}
                            </p>
                            <div className="flex items-center gap-1.5 flex-shrink-0">
                              {epPct > 0 && !epWatched && (
                                <span className="text-[9px] text-purple-400">%{epPct}</span>
                              )}
                              {ep.duration && (
                                <span className="text-gray-600 text-[10px]">{ep.duration}</span>
                              )}
                              {/* Bölüm izlendi toggle */}
                              {isLoggedIn && (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (epWatched) {
                                      unmarkWatched(movie.id, ep.id);
                                    } else {
                                      markAsWatched(movie.id, movie.title, "series", ep.id, ep.title, ep.seasonNumber, ep.episodeNumber);
                                    }
                                  }}
                                  title={epWatched ? "İzlenmedi olarak işaretle" : "İzlendi olarak işaretle"}
                                  className={`w-5 h-5 rounded-full flex items-center justify-center transition-all hover:scale-110 flex-shrink-0 ${
                                    epWatched
                                      ? "bg-green-500/30 border border-green-400/50 hover:bg-red-500/20 hover:border-red-400/50"
                                      : "bg-white/5 border border-white/10 hover:bg-green-500/20 hover:border-green-400/50"
                                  }`}
                                >
                                  <Check size={9} className={epWatched ? "text-green-400" : "text-gray-600"} strokeWidth={3} />
                                </button>
                              )}
                            </div>
                          </div>
                          {ep.description && (
                            <p className="text-gray-500 text-[11px] mt-1 line-clamp-2">{ep.description}</p>
                          )}
                        </div>
                      </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}

          {/* Related */}
          {relatedMovies.length > 0 && (
            <div>
              <h3 className="text-white font-bold text-sm mb-4 flex items-center gap-2">
                <div className="w-1 h-4 bg-gradient-to-b from-pink-500 to-rose-500 rounded-full" />
                Benzer İçerikler
              </h3>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                {relatedMovies.slice(0, 6).map((m) => (
                  <div
                    key={m.id}
                    className="cursor-pointer group/related rounded-xl overflow-hidden glass border border-white/5 hover:border-purple-500/20 transition-all"
                    onClick={() => onSelect(m)}
                  >
                    <div className="relative h-24 overflow-hidden bg-gray-900">
                      <img
                        src={m.thumbnail}
                        alt={m.title}
                        className="w-full h-full object-cover group-hover/related:scale-105 transition-transform duration-300"
                      />
                      <div className="absolute inset-0 bg-black/40 opacity-0 group-hover/related:opacity-100 transition-opacity flex items-center justify-center">
                        <div className="w-9 h-9 bg-white/20 backdrop-blur-sm rounded-full flex items-center justify-center">
                          <Play size={16} fill="white" className="text-white ml-0.5" />
                        </div>
                      </div>
                    </div>
                    <div className="p-2.5">
                      <p className="text-white text-xs font-semibold line-clamp-1">{m.title}</p>
                      <p className="text-gray-500 text-[10px] mt-0.5 flex items-center gap-1">
                        <Star size={8} fill="#facc15" className="text-yellow-400" />
                        {m.score} • {m.year}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
