import { useMovies } from "../../context/MoviesContext";
import { Film, Tv, TrendingUp, Star, Plus, Flame } from "lucide-react";

export function AdminStats() {
  const { movies } = useMovies();

  const totalMovies = movies.filter((m) => m.type === "movie").length;
  const totalSeries = movies.filter((m) => m.type === "series").length;
  const trending = movies.filter((m) => m.isTrending).length;
  const newContent = movies.filter((m) => m.isNew).length;
  const avgScore = movies.length > 0
    ? (movies.reduce((s, m) => s + m.score, 0) / movies.length).toFixed(1)
    : "0.0";
  const topScore = movies.length > 0 ? Math.max(...movies.map((m) => m.score)) : 0;

  const stats = [
    { label: "Toplam Film", value: totalMovies, icon: Film, gradient: "from-blue-600 to-cyan-600", glow: "rgba(59,130,246,0.2)" },
    { label: "Toplam Dizi", value: totalSeries, icon: Tv, gradient: "from-purple-600 to-violet-600", glow: "rgba(124,58,237,0.2)" },
    { label: "Trend İçerik", value: trending, icon: Flame, gradient: "from-orange-600 to-amber-600", glow: "rgba(249,115,22,0.2)" },
    { label: "Yeni Eklenen", value: newContent, icon: Plus, gradient: "from-green-600 to-emerald-600", glow: "rgba(34,197,94,0.2)" },
    { label: "Ortalama Puan", value: avgScore, icon: Star, gradient: "from-yellow-500 to-amber-500", glow: "rgba(234,179,8,0.2)" },
    { label: "En Yüksek Puan", value: topScore, icon: TrendingUp, gradient: "from-pink-600 to-rose-600", glow: "rgba(236,72,153,0.2)" },
  ];

  const genreCount: Record<string, number> = {};
  movies.forEach((m) => m.genre.forEach((g) => { genreCount[g] = (genreCount[g] || 0) + 1; }));
  const topGenres = Object.entries(genreCount).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const maxGenreCount = topGenres[0]?.[1] || 1;
  const topRated = [...movies].sort((a, b) => b.score - a.score).slice(0, 5);

  return (
    <div className="space-y-6">
      {/* Stats Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
        {stats.map(({ label, value, icon: Icon, gradient, glow }) => (
          <div
            key={label}
            className="relative rounded-2xl p-5 border overflow-hidden group hover:scale-[1.02] transition-all duration-300 cursor-default"
            style={{ background: "rgba(255,255,255,0.02)", borderColor: "rgba(255,255,255,0.06)", boxShadow: `0 0 30px ${glow}` }}
          >
            {/* BG glow */}
            <div className={`absolute top-0 right-0 w-24 h-24 bg-gradient-to-br ${gradient} opacity-10 rounded-full blur-2xl -translate-y-4 translate-x-4`} />
            
            <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${gradient} flex items-center justify-center mb-4 shadow-lg`}>
              <Icon size={18} className="text-white" />
            </div>
            <p className="text-3xl font-black text-white mb-1">{value}</p>
            <p className="text-gray-500 text-xs font-medium">{label}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Genre Chart */}
        <div className="rounded-2xl border p-5" style={{ background: "rgba(255,255,255,0.02)", borderColor: "rgba(255,255,255,0.06)" }}>
          <h3 className="text-white font-bold text-sm mb-5 flex items-center gap-2">
            <div className="w-1 h-4 bg-gradient-to-b from-purple-500 to-pink-500 rounded-full" />
            Tür Dağılımı
          </h3>
          <div className="space-y-3.5">
            {topGenres.map(([genre, count], i) => {
              const pct = (count / maxGenreCount) * 100;
              const colors = [
                "from-purple-600 to-violet-600",
                "from-pink-600 to-rose-600",
                "from-blue-600 to-cyan-600",
                "from-orange-600 to-amber-600",
                "from-green-600 to-emerald-600",
                "from-yellow-500 to-amber-500",
              ];
              return (
                <div key={genre}>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="text-gray-300 font-medium">{genre}</span>
                    <span className="text-gray-600">{count} içerik</span>
                  </div>
                  <div className="h-1.5 bg-white/5 rounded-full overflow-hidden">
                    <div
                      className={`h-full bg-gradient-to-r ${colors[i % colors.length]} rounded-full transition-all duration-700`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Top Rated */}
        <div className="rounded-2xl border p-5" style={{ background: "rgba(255,255,255,0.02)", borderColor: "rgba(255,255,255,0.06)" }}>
          <h3 className="text-white font-bold text-sm mb-5 flex items-center gap-2">
            <div className="w-1 h-4 bg-gradient-to-b from-yellow-500 to-orange-500 rounded-full" />
            En Yüksek Puanlılar
          </h3>
          <div className="space-y-3">
            {topRated.map((movie, i) => (
              <div key={movie.id} className="flex items-center gap-3 p-2 rounded-xl hover:bg-white/3 transition-colors">
                <span className={`text-sm font-black w-5 text-center flex-shrink-0 ${
                  i === 0 ? "text-yellow-400" : i === 1 ? "text-gray-300" : i === 2 ? "text-orange-400" : "text-gray-600"
                }`}>
                  {i + 1}
                </span>
                <div className="w-9 rounded-lg overflow-hidden flex-shrink-0" style={{ height: "48px" }}>
                  <img src={movie.thumbnail} alt={movie.title} className="w-full h-full object-cover" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-white text-xs font-semibold line-clamp-1">{movie.title}</p>
                  <p className="text-gray-600 text-[10px]">{movie.type === "series" ? "Dizi" : "Film"} • {movie.year}</p>
                </div>
                <div className="flex items-center gap-1 text-yellow-400 font-bold text-sm flex-shrink-0">
                  <Star size={11} fill="currentColor" />
                  {movie.score}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recent */}
      <div className="rounded-2xl border p-5" style={{ background: "rgba(255,255,255,0.02)", borderColor: "rgba(255,255,255,0.06)" }}>
        <h3 className="text-white font-bold text-sm mb-5 flex items-center gap-2">
          <div className="w-1 h-4 bg-gradient-to-b from-green-500 to-cyan-500 rounded-full" />
          Son Eklenen İçerikler
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
          {[...movies].reverse().slice(0, 6).map((movie) => (
            <div key={movie.id} className="group cursor-pointer">
              <div className="relative rounded-xl overflow-hidden aspect-[2/3] mb-2 bg-gray-900 group-hover:scale-105 transition-transform duration-300 shadow-lg">
                <img src={movie.thumbnail} alt={movie.title} className="w-full h-full object-cover" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 to-transparent" />
                <div className="absolute bottom-1.5 left-1.5 right-1.5 flex items-center justify-between">
                  <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-md ${
                    movie.type === "series" ? "tag-new" : "bg-blue-600"
                  } text-white`}>
                    {movie.type === "series" ? "DİZİ" : "FİLM"}
                  </span>
                  <span className="text-[9px] text-yellow-400 font-bold flex items-center gap-0.5">
                    <Star size={7} fill="currentColor" />{movie.score}
                  </span>
                </div>
              </div>
              <p className="text-white text-[11px] font-semibold line-clamp-1">{movie.title}</p>
              <p className="text-gray-600 text-[10px]">{movie.year}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
