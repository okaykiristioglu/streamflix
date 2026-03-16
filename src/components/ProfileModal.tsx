import { useState } from "react";
import { X, Crown, Shield, Clock, Play, CheckCircle, Film, Tv, LogOut, Star, Calendar } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useWatchHistory, WatchEntry } from "../context/WatchHistoryContext";
import { useMovies } from "../context/MoviesContext";
import { Movie } from "../data/movies";

interface ProfileModalProps {
  onClose: () => void;
  onPlayMovie: (movie: Movie, episodeId?: number) => void;
}



function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" });
  } catch { return iso; }
}

function getDaysLeft(expiry: string): number {
  const diff = new Date(expiry).getTime() - Date.now();
  return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
}

export function ProfileModal({ onClose, onPlayMovie }: ProfileModalProps) {
  const { user, isVip, isAdmin, logout } = useAuth();
  const { history } = useWatchHistory();
  const { movies } = useMovies();
  const [tab, setTab] = useState<"overview" | "history">("overview");

  if (!user) return null;

  const totalWatched = history.filter(h => h.completed).length;
  const totalMinutes = Math.floor(history.reduce((sum, h) => sum + (h.progress || 0), 0) / 60);
  const continueItems = history
    .filter(h => !h.completed && h.progress > 10 && h.duration > 0)
    .reduce((acc, h) => {
      if (!acc.has(h.movieId)) acc.set(h.movieId, h);
      else {
        const ex = acc.get(h.movieId)!;
        if (new Date(h.lastWatched) > new Date(ex.lastWatched)) acc.set(h.movieId, h);
      }
      return acc;
    }, new Map<number, WatchEntry>());

  const continueList = Array.from(continueItems.values())
    .sort((a, b) => new Date(b.lastWatched).getTime() - new Date(a.lastWatched).getTime())
    .slice(0, 10)
    .map(entry => {
      const movie = movies.find(m => m.id === entry.movieId);
      return movie ? { movie, entry } : null;
    })
    .filter(Boolean) as { movie: Movie; entry: WatchEntry }[];

  const recentHistory = [...history]
    .sort((a, b) => new Date(b.lastWatched).getTime() - new Date(a.lastWatched).getTime())
    .slice(0, 30)
    .map(entry => {
      const movie = movies.find(m => m.id === entry.movieId);
      return movie ? { movie, entry } : null;
    })
    .filter(Boolean) as { movie: Movie; entry: WatchEntry }[];

  const vipExpiry = user.vipExpiry;
  const daysLeft = vipExpiry ? getDaysLeft(vipExpiry) : null;
  const vipValid = isVip && !isAdmin;

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4" style={{ background: "rgba(0,0,0,0.85)", backdropFilter: "blur(12px)" }}>
      <div className="w-full max-w-2xl max-h-[90vh] rounded-2xl overflow-hidden flex flex-col shadow-2xl"
        style={{ background: "linear-gradient(180deg,#0f0f1a 0%,#080810 100%)", border: "1px solid rgba(255,255,255,0.08)" }}>

        {/* Header */}
        <div className="relative p-6 border-b border-white/8 flex items-center gap-4">
          <div className="relative">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-purple-600 to-pink-600 flex items-center justify-center text-white font-black text-2xl shadow-[0_0_30px_rgba(124,58,237,0.4)]">
              {user.username[0].toUpperCase()}
            </div>
            {isAdmin && (
              <div className="absolute -bottom-1 -right-1 w-6 h-6 bg-purple-600 rounded-full flex items-center justify-center border-2 border-[#0f0f1a]">
                <Shield size={11} className="text-white" />
              </div>
            )}
            {vipValid && (
              <div className="absolute -bottom-1 -right-1 w-6 h-6 bg-yellow-500 rounded-full flex items-center justify-center border-2 border-[#0f0f1a]">
                <Crown size={11} className="text-white" />
              </div>
            )}
          </div>

          <div className="flex-1">
            <h2 className="text-white font-black text-xl">{user.username}</h2>
            <p className="text-gray-500 text-sm">{user.email}</p>
            <div className="flex items-center gap-2 mt-1.5">
              {isAdmin && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-lg bg-purple-500/15 border border-purple-500/20 text-purple-300">
                  <Shield size={9} /> Admin
                </span>
              )}
              {vipValid && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-lg bg-yellow-500/15 border border-yellow-500/20 text-yellow-300">
                  <Crown size={9} /> VIP Üye
                </span>
              )}
              {!isAdmin && !vipValid && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-lg bg-white/5 border border-white/10 text-gray-400">
                  Üye
                </span>
              )}
              <span className="text-gray-600 text-[10px]">Üyelik: {formatDate(user.createdAt)}</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => { logout(); onClose(); }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs text-red-400 hover:text-red-300 hover:bg-red-500/10 border border-red-500/20 transition-all"
            >
              <LogOut size={13} /> Çıkış
            </button>
            <button onClick={onClose} className="w-9 h-9 glass rounded-xl flex items-center justify-center hover:bg-white/10 transition-all border border-white/10">
              <X size={16} className="text-white" />
            </button>
          </div>
        </div>

        {/* VIP Süresi */}
        {vipValid && vipExpiry && (
          <div className="mx-6 mt-4 rounded-xl border p-4 flex items-center gap-3"
            style={{ background: "rgba(234,179,8,0.05)", borderColor: "rgba(234,179,8,0.2)" }}>
            <div className="w-10 h-10 rounded-xl bg-yellow-500/20 flex items-center justify-center flex-shrink-0">
              <Crown size={18} className="text-yellow-400" />
            </div>
            <div className="flex-1">
              <p className="text-yellow-300 font-semibold text-sm">VIP Üyelik Aktif</p>
              <p className="text-yellow-500/60 text-xs mt-0.5">
                Bitiş: {formatDate(vipExpiry)}
                {daysLeft !== null && daysLeft > 0 && (
                  <span className="ml-2 text-yellow-400 font-semibold">{daysLeft} gün kaldı</span>
                )}
                {daysLeft === 0 && (
                  <span className="ml-2 text-red-400 font-semibold">Bugün bitiyor!</span>
                )}
              </p>
            </div>
            <div className="text-right">
              <div className="text-yellow-300 font-black text-2xl">{daysLeft}</div>
              <div className="text-yellow-500/50 text-[10px]">gün</div>
            </div>
          </div>
        )}

        {vipValid && !vipExpiry && (
          <div className="mx-6 mt-4 rounded-xl border p-4 flex items-center gap-3"
            style={{ background: "rgba(234,179,8,0.05)", borderColor: "rgba(234,179,8,0.2)" }}>
            <Crown size={18} className="text-yellow-400" />
            <div>
              <p className="text-yellow-300 font-semibold text-sm">VIP Üyelik Aktif — Süresiz</p>
              <p className="text-yellow-500/60 text-xs">Sınırsız erişim hakkınız mevcut</p>
            </div>
          </div>
        )}

        {/* Stats */}
        <div className="grid grid-cols-3 gap-3 px-6 mt-4">
          {[
            { icon: <CheckCircle size={16} className="text-green-400" />, label: "İzlendi", value: totalWatched, color: "green" },
            { icon: <Clock size={16} className="text-blue-400" />, label: "Toplam Süre", value: `${totalMinutes}d`, color: "blue" },
            { icon: <Play size={16} className="text-purple-400" />, label: "Devam Eden", value: continueList.length, color: "purple" },
          ].map((s) => (
            <div key={s.label} className="glass rounded-xl p-3 border border-white/5 text-center">
              <div className="flex justify-center mb-1">{s.icon}</div>
              <div className="text-white font-black text-xl">{s.value}</div>
              <div className="text-gray-500 text-[10px]">{s.label}</div>
            </div>
          ))}
        </div>

        {/* Tabs */}
        <div className="flex gap-2 px-6 mt-4">
          {[
            { key: "overview", label: "Devam Et" },
            { key: "history", label: "İzleme Geçmişi" },
          ].map(t => (
            <button key={t.key} onClick={() => setTab(t.key as any)}
              className={`px-4 py-2 rounded-xl text-sm font-semibold transition-all ${tab === t.key ? "bg-gradient-to-r from-purple-600 to-violet-600 text-white" : "glass border border-white/8 text-gray-400 hover:text-white"}`}>
              {t.label}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-2">
          {tab === "overview" && (
            <>
              {continueList.length === 0 ? (
                <div className="text-center py-12">
                  <div className="text-4xl mb-3">🎬</div>
                  <p className="text-gray-400 font-semibold">Devam eden içerik yok</p>
                  <p className="text-gray-600 text-sm mt-1">Bir şeyler izlemeye başlayın!</p>
                </div>
              ) : (
                continueList.map(({ movie, entry }) => {
                  const pct = entry.duration > 0 ? Math.round((entry.progress / entry.duration) * 100) : 0;
                  const episode = movie.episodes?.find(e => e.id === entry.episodeId);
                  // Sonraki bölümü bul
                  const nextEp = movie.type === "series" && episode
                    ? movie.episodes?.find(e =>
                        e.seasonNumber === episode.seasonNumber
                          ? e.episodeNumber === episode.episodeNumber + 1
                          : e.seasonNumber === episode.seasonNumber + 1 && e.episodeNumber === 1
                      )
                    : undefined;
                  const thumb = episode?.thumbnail || movie.backdrop || movie.thumbnail;

                  return (
                    <div key={`${movie.id}-${entry.episodeId}`}
                      className="glass rounded-xl border border-white/5 hover:border-purple-500/30 transition-all group overflow-hidden cursor-pointer"
                      onClick={() => { onPlayMovie(movie, entry.episodeId ?? undefined); onClose(); }}>
                      <div className="flex gap-3 p-3">
                        <div className="relative w-28 h-16 rounded-lg overflow-hidden flex-shrink-0 bg-gray-900">
                          <img src={thumb} alt={movie.title} className="w-full h-full object-cover" />
                          <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                            <div className="w-8 h-8 rounded-full flex items-center justify-center" style={{ background: "linear-gradient(135deg,#7c3aed,#ec4899)" }}>
                              <Play size={13} fill="white" className="text-white ml-0.5" />
                            </div>
                          </div>
                          {entry.episodeId && (
                            <div className="absolute top-1 left-1">
                              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded text-white" style={{ background: "rgba(124,58,237,0.85)" }}>
                                S{entry.seasonNumber}E{entry.episodeNumber}
                              </span>
                            </div>
                          )}
                          <div className="absolute bottom-0 left-0 right-0 h-1 bg-white/20">
                            <div className="h-full" style={{ width: `${pct}%`, background: "linear-gradient(to right,#7c3aed,#ec4899)" }} />
                          </div>
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="text-white text-sm font-bold line-clamp-1">{movie.title}</p>
                              {entry.episodeTitle && (
                                <p className="text-gray-500 text-xs mt-0.5">{entry.episodeNumber}. {entry.episodeTitle}</p>
                              )}
                            </div>
                            <span className="text-gray-500 text-[10px] flex-shrink-0">%{pct}</span>
                          </div>
                          <div className="flex items-center gap-2 mt-2">
                            <div className="flex-1 h-1 bg-white/10 rounded-full overflow-hidden">
                              <div className="h-full rounded-full" style={{ width: `${pct}%`, background: "linear-gradient(to right,#7c3aed,#ec4899)" }} />
                            </div>
                          </div>
                          {nextEp && (
                            <button
                              className="mt-2 flex items-center gap-1 text-[10px] text-purple-400 hover:text-purple-300 transition-colors"
                              onClick={(e) => { e.stopPropagation(); onPlayMovie(movie, nextEp.id); onClose(); }}
                            >
                              <Play size={9} fill="currentColor" />
                              Sonraki: {nextEp.episodeNumber}. {nextEp.title}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </>
          )}

          {tab === "history" && (
            <>
              {recentHistory.length === 0 ? (
                <div className="text-center py-12">
                  <div className="text-4xl mb-3">📺</div>
                  <p className="text-gray-400 font-semibold">Henüz izleme geçmişi yok</p>
                </div>
              ) : (
                recentHistory.map(({ movie, entry }) => {
                  const pct = entry.duration > 0 ? Math.round((entry.progress / entry.duration) * 100) : 0;
                  return (
                    <div key={entry.key}
                      className="flex items-center gap-3 p-3 glass rounded-xl border border-white/5 hover:border-purple-500/20 transition-all cursor-pointer group"
                      onClick={() => { onPlayMovie(movie, entry.episodeId ?? undefined); onClose(); }}>
                      <div className="relative w-16 h-10 rounded-lg overflow-hidden flex-shrink-0 bg-gray-900">
                        <img src={movie.thumbnail} alt={movie.title} className="w-full h-full object-cover" />
                        {entry.completed && (
                          <div className="absolute inset-0 bg-green-500/30 flex items-center justify-center">
                            <CheckCircle size={14} className="text-green-400" />
                          </div>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          {movie.type === "series" ? <Tv size={10} className="text-purple-400 flex-shrink-0" /> : <Film size={10} className="text-pink-400 flex-shrink-0" />}
                          <p className="text-white text-xs font-semibold line-clamp-1">{movie.title}</p>
                        </div>
                        {entry.episodeTitle && (
                          <p className="text-gray-600 text-[10px] mt-0.5">S{entry.seasonNumber}E{entry.episodeNumber} · {entry.episodeTitle}</p>
                        )}
                        <div className="flex items-center gap-2 mt-1">
                          {!entry.completed && (
                            <div className="flex-1 h-0.5 bg-white/10 rounded-full overflow-hidden max-w-[80px]">
                              <div className="h-full" style={{ width: `${pct}%`, background: "linear-gradient(to right,#7c3aed,#ec4899)" }} />
                            </div>
                          )}
                          <span className={`text-[9px] font-semibold ${entry.completed ? "text-green-400" : "text-gray-600"}`}>
                            {entry.completed ? "✓ İzlendi" : `%${pct}`}
                          </span>
                        </div>
                      </div>
                      <div className="text-right flex-shrink-0">
                        <div className="flex items-center gap-1 text-gray-600 text-[10px]">
                          <Calendar size={9} />
                          {formatDate(entry.lastWatched)}
                        </div>
                        <div className="flex items-center gap-1 text-gray-600 text-[10px] mt-0.5 justify-end">
                          <Star size={8} className="text-yellow-500" />
                          {movie.score}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
