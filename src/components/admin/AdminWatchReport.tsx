import { useState, useEffect } from "react";
import { Monitor, Smartphone, Clock, Eye, Search, TrendingUp, Users, Film, Tv } from "lucide-react";

interface WatchEntry {
  key: string;
  userId: number;
  movieId: number;
  movieTitle: string;
  movieType: "movie" | "series";
  episodeTitle?: string | null;
  seasonNumber?: number | null;
  episodeNumber?: number | null;
  progress: number;
  duration: number;
  completed: boolean;
  ip?: string;
  device?: string;
  lastWatched: string;
}

const API_BASE = (() => {
  if (typeof window !== "undefined" && window.location.port !== "5173") return "";
  return "http://localhost:3001";
})();

function formatDate(iso: string) {
  return new Date(iso).toLocaleString("tr-TR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

function formatDuration(sec: number) {
  if (!sec) return "-";
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (h > 0) return `${h}s ${m}dk`;
  return `${m}dk`;
}

export function AdminWatchReport() {
  const [history, setHistory] = useState<WatchEntry[]>([]);
  const [users, setUsers] = useState<{ id: number; username: string; email: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filterUser, setFilterUser] = useState<number | "all">("all");
  const [filterType, setFilterType] = useState<"all" | "movie" | "series">("all");

  useEffect(() => {
    const load = async () => {
      try {
        const [hRes, uRes] = await Promise.all([
          fetch(`${API_BASE}/api/watch-history`),
          fetch(`${API_BASE}/api/auth/users`),
        ]);
        if (hRes.ok) setHistory(await hRes.json());
        if (uRes.ok) setUsers(await uRes.json());
      } catch {}
      setLoading(false);
    };
    load();
    const interval = setInterval(load, 30000);
    return () => clearInterval(interval);
  }, []);

  const getUserName = (id: number) => users.find(u => u.id === id)?.username || `Kullanıcı #${id}`;

  const filtered = history.filter(h => {
    if (filterUser !== "all" && h.userId !== filterUser) return false;
    if (filterType !== "all" && h.movieType !== filterType) return false;
    if (search && !h.movieTitle.toLowerCase().includes(search.toLowerCase()) && !getUserName(h.userId).toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  // İstatistikler
  const totalViews = filtered.length;
  const uniqueUsers = new Set(filtered.map(h => h.userId)).size;
  const completed = filtered.filter(h => h.completed).length;
  const topMovies = Object.entries(
    filtered.reduce((acc, h) => { acc[h.movieTitle] = (acc[h.movieTitle] || 0) + 1; return acc; }, {} as Record<string, number>)
  ).sort((a, b) => b[1] - a[1]).slice(0, 5);

  return (
    <div className="space-y-5">
      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { icon: Eye, label: "Toplam İzleme", value: totalViews, color: "text-purple-400", bg: "border-purple-500/20 bg-purple-500/5" },
          { icon: Users, label: "Aktif Kullanıcı", value: uniqueUsers, color: "text-blue-400", bg: "border-blue-500/20 bg-blue-500/5" },
          { icon: TrendingUp, label: "Tamamlanan", value: completed, color: "text-green-400", bg: "border-green-500/20 bg-green-500/5" },
          { icon: Clock, label: "Devam Eden", value: filtered.filter(h => !h.completed && h.progress > 10).length, color: "text-yellow-400", bg: "border-yellow-500/20 bg-yellow-500/5" },
        ].map((stat, i) => (
          <div key={i} className={`glass rounded-xl border p-3 ${stat.bg}`}>
            <stat.icon size={16} className={`${stat.color} mb-1.5`} />
            <p className="text-white font-bold text-xl">{stat.value}</p>
            <p className="text-gray-500 text-xs">{stat.label}</p>
          </div>
        ))}
      </div>

      {/* En Çok İzlenenler */}
      {topMovies.length > 0 && (
        <div className="glass rounded-xl border border-white/8 p-4">
          <h4 className="text-white font-bold text-sm mb-3 flex items-center gap-2">
            <TrendingUp size={14} className="text-purple-400" /> En Çok İzlenenler
          </h4>
          <div className="space-y-2">
            {topMovies.map(([title, count], i) => (
              <div key={i} className="flex items-center gap-3">
                <span className="text-gray-600 text-xs w-4">{i + 1}.</span>
                <div className="flex-1 min-w-0">
                  <p className="text-white text-xs font-medium truncate">{title}</p>
                  <div className="h-1 bg-white/10 rounded-full mt-1 overflow-hidden">
                    <div className="h-full bg-gradient-to-r from-purple-500 to-pink-500 rounded-full"
                      style={{ width: `${(count / topMovies[0][1]) * 100}%` }} />
                  </div>
                </div>
                <span className="text-purple-400 text-xs font-bold flex-shrink-0">{count}x</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filtreler */}
      <div className="flex flex-wrap gap-2">
        <div className="flex items-center gap-2 glass border border-white/10 rounded-xl px-3 py-2 flex-1 min-w-48">
          <Search size={13} className="text-gray-500" />
          <input type="text" placeholder="İçerik veya kullanıcı ara..." value={search} onChange={e => setSearch(e.target.value)}
            className="bg-transparent text-white text-xs outline-none flex-1 placeholder-gray-600" />
        </div>
        <select value={filterUser} onChange={e => setFilterUser(e.target.value === "all" ? "all" : parseInt(e.target.value))}
          className="glass border border-white/10 rounded-xl px-3 py-2 text-white text-xs bg-transparent outline-none">
          <option value="all" className="bg-gray-900">Tüm Kullanıcılar</option>
          {users.map(u => <option key={u.id} value={u.id} className="bg-gray-900">{u.username}</option>)}
        </select>
        <select value={filterType} onChange={e => setFilterType(e.target.value as typeof filterType)}
          className="glass border border-white/10 rounded-xl px-3 py-2 text-white text-xs bg-transparent outline-none">
          <option value="all" className="bg-gray-900">Tümü</option>
          <option value="movie" className="bg-gray-900">Filmler</option>
          <option value="series" className="bg-gray-900">Diziler</option>
        </select>
      </div>

      {/* Tablo */}
      {loading ? (
        <div className="text-center py-10 text-gray-500 text-sm">Yükleniyor...</div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-10 text-gray-600 text-sm">İzleme kaydı bulunamadı</div>
      ) : (
        <div className="glass rounded-xl border border-white/8 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-white/8">
                  <th className="text-left text-gray-500 text-xs font-semibold px-4 py-3">Kullanıcı</th>
                  <th className="text-left text-gray-500 text-xs font-semibold px-4 py-3">İçerik</th>
                  <th className="text-left text-gray-500 text-xs font-semibold px-4 py-3">İlerleme</th>
                  <th className="text-left text-gray-500 text-xs font-semibold px-4 py-3">Cihaz / IP</th>
                  <th className="text-left text-gray-500 text-xs font-semibold px-4 py-3">Tarih</th>
                </tr>
              </thead>
              <tbody>
                {filtered.slice(0, 100).map((entry, i) => {
                  const pct = entry.duration > 0 ? Math.round((entry.progress / entry.duration) * 100) : 0;
                  return (
                    <tr key={i} className="border-b border-white/5 hover:bg-white/3 transition-colors">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-purple-600 to-pink-600 flex items-center justify-center text-white text-[9px] font-bold flex-shrink-0">
                            {getUserName(entry.userId)[0]?.toUpperCase()}
                          </div>
                          <span className="text-white text-xs font-medium">{getUserName(entry.userId)}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          {entry.movieType === "series"
                            ? <Tv size={11} className="text-purple-400 flex-shrink-0" />
                            : <Film size={11} className="text-pink-400 flex-shrink-0" />
                          }
                          <div>
                            <p className="text-white text-xs font-medium">{entry.movieTitle}</p>
                            {entry.episodeTitle && (
                              <p className="text-gray-600 text-[10px]">S{entry.seasonNumber}E{entry.episodeNumber} · {entry.episodeTitle}</p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <div className="w-16 h-1.5 bg-white/10 rounded-full overflow-hidden">
                            <div className="h-full rounded-full"
                              style={{ width: `${pct}%`, background: entry.completed ? "linear-gradient(to right,#22c55e,#16a34a)" : "linear-gradient(to right,#7c3aed,#ec4899)" }} />
                          </div>
                          <span className={`text-[10px] font-medium ${entry.completed ? "text-green-400" : "text-gray-400"}`}>
                            {entry.completed ? "✓" : `%${pct}`}
                          </span>
                          <span className="text-gray-600 text-[10px]">{formatDuration(entry.progress)}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          {entry.device?.includes("Mobil") ? <Smartphone size={11} className="text-gray-500" /> : <Monitor size={11} className="text-gray-500" />}
                          <span className="text-gray-500 text-[10px]">{entry.device?.replace(/[📱🖥️]/g, "").trim()}</span>
                        </div>
                        <p className="text-gray-700 text-[9px] mt-0.5 font-mono">{entry.ip}</p>
                      </td>
                      <td className="px-4 py-3">
                        <span className="text-gray-500 text-[10px]">{formatDate(entry.lastWatched)}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {filtered.length > 100 && (
            <div className="px-4 py-3 border-t border-white/8 text-center text-gray-600 text-xs">
              {filtered.length - 100} kayıt daha var
            </div>
          )}
        </div>
      )}
    </div>
  );
}
