import { useState } from "react";
import { useMovies } from "../../context/MoviesContext";
import { Movie } from "../../data/movies";
import { MovieFormModal } from "./MovieFormModal";
import { AdminStats } from "./AdminStats";
import { EpisodeManager } from "./EpisodeManager";
import { MediaScanner } from "./MediaScanner";
import {
  Plus, Film, Tv, Pencil, Trash2, X, Star, Search,
  LayoutDashboard, List, ChevronDown, ChevronUp,
  ShieldCheck, ListVideo, Play, AlertCircle, RotateCcw, Sparkles,
  FolderSearch, HardDrive, Eye, Settings,
} from "lucide-react";
import { BackupRestore } from "./BackupRestore";
import { AdminWatchReport } from "./AdminWatchReport";

interface AdminPanelProps {
  onClose: () => void;
  onSettingsClick?: () => void;
}

type SortField = "title" | "year" | "score" | "type";
type SortDir = "asc" | "desc";

export function AdminPanel({ onClose, onSettingsClick }: AdminPanelProps) {
  const { movies, deleteMovie, resetToDefault, serverOnline, refreshMovies } = useMovies();
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [activeTab, setActiveTab] = useState<"dashboard" | "content" | "reports">("dashboard");
  const [showForm, setShowForm] = useState(false);
  const [editMovie, setEditMovie] = useState<Movie | null>(null);
  const [episodeMovie, setEpisodeMovie] = useState<Movie | null>(null);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "movie" | "series">("all");
  const [sortField, setSortField] = useState<SortField>("title");
  const [sortDir, setSortDir] = useState<SortDir>("asc");
  const [deleteConfirm, setDeleteConfirm] = useState<number | null>(null);
  const [showBackup, setShowBackup] = useState(false);
  const [showScanner, setShowScanner] = useState(false);

  const handleSort = (field: SortField) => {
    if (sortField === field) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else { setSortField(field); setSortDir("asc"); }
  };

  const filtered = movies
    .filter((m) => {
      const q = search.toLowerCase();
      const matchSearch = m.title.toLowerCase().includes(q) || m.genre.some((g) => g.toLowerCase().includes(q));
      const matchType = typeFilter === "all" || m.type === typeFilter;
      return matchSearch && matchType;
    })
    .sort((a, b) => {
      let valA: string | number = a[sortField] ?? "";
      let valB: string | number = b[sortField] ?? "";
      if (typeof valA === "string") valA = valA.toLowerCase();
      if (typeof valB === "string") valB = valB.toLowerCase();
      if (valA < valB) return sortDir === "asc" ? -1 : 1;
      if (valA > valB) return sortDir === "asc" ? 1 : -1;
      return 0;
    });

  const SortIcon = ({ field }: { field: SortField }) => {
    if (sortField !== field) return <ChevronDown size={12} className="text-gray-600" />;
    return sortDir === "asc"
      ? <ChevronUp size={12} className="text-purple-400" />
      : <ChevronDown size={12} className="text-purple-400" />;
  };

  const getVideoStatus = (movie: Movie) => {
    if (movie.type === "movie") {
      return movie.videoUrl
        ? { label: "Video Var", color: "text-green-400 bg-green-500/15 border-green-500/20", icon: true }
        : { label: "Video Yok", color: "text-orange-400 bg-orange-500/15 border-orange-500/20", icon: false };
    } else {
      const total = movie.episodes?.length ?? 0;
      const withVideo = movie.episodes?.filter((e) => !!e.videoUrl).length ?? 0;
      if (total === 0) return { label: "Bölüm Yok", color: "text-gray-500 bg-white/5 border-white/5", icon: false };
      if (withVideo === total) return { label: `${withVideo}/${total} Video`, color: "text-green-400 bg-green-500/15 border-green-500/20", icon: true };
      if (withVideo === 0) return { label: `0/${total} Video`, color: "text-orange-400 bg-orange-500/15 border-orange-500/20", icon: false };
      return { label: `${withVideo}/${total} Video`, color: "text-yellow-400 bg-yellow-500/15 border-yellow-500/20", icon: false };
    }
  };

  return (
    <div className="fixed inset-0 z-[200] flex" style={{ background: "rgba(5,5,7,0.9)", backdropFilter: "blur(12px)" }}>
      {/* Sidebar */}
      <aside className="w-16 md:w-60 flex flex-col flex-shrink-0 border-r"
        style={{ background: "linear-gradient(180deg, #0a0a14 0%, #080810 100%)", borderColor: "rgba(255,255,255,0.06)" }}>
        {/* Logo */}
        <div className="px-5 py-5 border-b" style={{ borderColor: "rgba(255,255,255,0.06)" }}>
          <div className="hidden md:flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-purple-600 to-pink-600 flex items-center justify-center flex-shrink-0">
              <Sparkles size={14} className="text-white" />
            </div>
            <div>
              <span className="font-black text-base tracking-tight">
                <span className="gradient-text">Stream</span>
                <span className="text-white">Flix</span>
              </span>
              <p className="text-gray-600 text-[10px] flex items-center gap-1">
                <ShieldCheck size={9} className="text-purple-500" /> Admin Paneli
              </p>
            </div>
          </div>
          <div className="md:hidden flex justify-center">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-purple-600 to-pink-600 flex items-center justify-center">
              <Sparkles size={14} className="text-white" />
            </div>
          </div>
        </div>

        {/* Nav */}
        <nav className="flex-1 p-3 space-y-1">
          {[
            { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
            { id: "content", label: "İçerikler", icon: List },
            { id: "reports", label: "İzleme Raporu", icon: Eye },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setActiveTab(id as "dashboard" | "content" | "reports")}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 ${
                activeTab === id
                  ? "bg-gradient-to-r from-purple-600/30 to-pink-600/20 text-white border border-purple-500/30 shadow-[0_0_15px_rgba(124,58,237,0.15)]"
                  : "text-gray-500 hover:text-gray-200 hover:bg-white/5"
              }`}
            >
              <Icon size={17} className={activeTab === id ? "text-purple-400" : ""} />
              <span className="hidden md:block">{label}</span>
            </button>
          ))}
        </nav>

        {/* Close */}
        <div className="p-3 border-t" style={{ borderColor: "rgba(255,255,255,0.06)" }}>
          <button
            onClick={onClose}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-gray-600 hover:text-white hover:bg-white/5 transition-all duration-200"
          >
            <X size={17} />
            <span className="hidden md:block">Paneli Kapat</span>
          </button>
        </div>
      </aside>

      {/* Main */}
      <main className="flex-1 overflow-y-auto" style={{ background: "#050507" }}>
        {/* Top Bar */}
        <div className="sticky top-0 z-10 px-6 py-4 flex items-center justify-between gap-3 border-b"
          style={{ background: "rgba(5,5,7,0.95)", backdropFilter: "blur(20px)", borderColor: "rgba(255,255,255,0.06)" }}>
          <h1 className="text-white font-bold text-lg flex items-center gap-2">
            {activeTab === "dashboard" ? (
              <><LayoutDashboard size={18} className="text-purple-400" /> Dashboard</>
            ) : activeTab === "reports" ? (
              <><Eye size={18} className="text-purple-400" /> İzleme Raporu</>
            ) : (
              <><List size={18} className="text-purple-400" /> İçerik Yönetimi</>
            )}
          </h1>
          <div className="flex items-center gap-2">
            {/* Sunucu Durumu */}
            <div
              className="hidden sm:flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-xl border cursor-pointer hover:opacity-80 transition-opacity"
              style={{
                background: serverOnline ? "rgba(34,197,94,0.08)" : "rgba(239,68,68,0.08)",
                borderColor: serverOnline ? "rgba(34,197,94,0.15)" : "rgba(239,68,68,0.15)",
                color: serverOnline ? "rgb(134,239,172)" : "rgb(252,165,165)",
              }}
              onClick={() => refreshMovies()}
              title="Yenile"
            >
              <span className="w-1.5 h-1.5 rounded-full flex-shrink-0"
                style={{ background: serverOnline ? "rgb(34,197,94)" : "rgb(239,68,68)" }} />
              {serverOnline ? "Sunucu Bağlı" : "Çevrimdışı"}
            </div>
            {/* Önbellek Temizle */}
            <button
              onClick={() => {
                if (confirm("Tarayıcı önbelleği temizlenecek ve sayfa yenilenecek. Devam?")) {
                  localStorage.clear();
                  sessionStorage.clear();
                  window.location.reload();
                }
              }}
              className="hidden sm:flex items-center gap-1.5 glass border border-orange-500/20 text-orange-400 hover:text-white hover:bg-orange-500/15 font-medium px-3 py-1.5 rounded-xl transition-all text-xs"
              title="Tarayıcı önbelleğini temizle"
            >
              <RotateCcw size={11} />
              Önbellek Temizle
            </button>
            {!showResetConfirm ? (
              <button
                onClick={() => setShowResetConfirm(true)}
                className="flex items-center gap-1.5 glass border border-white/8 text-gray-500 hover:text-white font-medium px-3 py-2 rounded-xl transition-all text-xs hover:border-white/15"
              >
                <RotateCcw size={13} />
                <span className="hidden md:block">Sıfırla</span>
              </button>
            ) : (
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl border" style={{ background: "rgba(249,115,22,0.08)", borderColor: "rgba(249,115,22,0.2)" }}>
                <span className="text-orange-300 text-xs">Tüm veriler silinecek!</span>
                <button onClick={() => { resetToDefault(); setShowResetConfirm(false); }}
                  className="bg-orange-600 hover:bg-orange-700 text-white text-[11px] font-bold px-2 py-1 rounded-lg transition-colors">
                  Evet
                </button>
                <button onClick={() => setShowResetConfirm(false)}
                  className="glass border border-white/10 text-gray-300 text-[11px] font-bold px-2 py-1 rounded-lg transition-colors">
                  İptal
                </button>
              </div>
            )}
            {onSettingsClick && (
              <button
                onClick={onSettingsClick}
                className="flex items-center gap-2 bg-gradient-to-r from-slate-700 to-gray-700 hover:from-slate-600 hover:to-gray-600 text-white font-semibold px-4 py-2 rounded-xl transition-all text-sm"
              >
                <Settings size={16} />
                <span className="hidden sm:block">Ayarlar</span>
              </button>
            )}
            <button
              onClick={() => setShowBackup(true)}
              className="flex items-center gap-2 bg-gradient-to-r from-emerald-700 to-teal-700 hover:from-emerald-600 hover:to-teal-600 text-white font-semibold px-4 py-2 rounded-xl transition-all text-sm shadow-[0_0_20px_rgba(16,185,129,0.2)] hover:shadow-[0_0_30px_rgba(16,185,129,0.3)]"
            >
              <HardDrive size={16} />
              <span className="hidden sm:block">Yedekle</span>
            </button>
            <button
              onClick={() => setShowScanner(true)}
              className="flex items-center gap-2 bg-gradient-to-r from-violet-700 to-fuchsia-700 hover:from-violet-600 hover:to-fuchsia-600 text-white font-semibold px-4 py-2 rounded-xl transition-all text-sm shadow-[0_0_20px_rgba(124,58,237,0.2)] hover:shadow-[0_0_30px_rgba(124,58,237,0.3)]"
            >
              <FolderSearch size={16} />
              <span className="hidden sm:block">Klasör Tarama</span>
            </button>
            <button
              onClick={() => { setEditMovie(null); setShowForm(true); }}
              className="flex items-center gap-2 bg-gradient-to-r from-purple-600 to-violet-600 hover:from-purple-500 hover:to-violet-500 text-white font-semibold px-4 py-2 rounded-xl transition-all text-sm shadow-[0_0_20px_rgba(124,58,237,0.3)] hover:shadow-[0_0_30px_rgba(124,58,237,0.4)]"
            >
              <Plus size={16} />
              <span className="hidden sm:block">Yeni İçerik</span>
            </button>
          </div>
        </div>

        <div className="p-6">
          {activeTab === "dashboard" && <AdminStats />}
          {activeTab === "reports" && <AdminWatchReport />}

          {activeTab === "content" && (
            <div>
              {/* Filters */}
              <div className="flex flex-col sm:flex-row gap-3 mb-6">
                <div className="relative flex-1">
                  <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-600" />
                  <input
                    type="text"
                    placeholder="İçerik veya tür ara..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="w-full glass border border-white/8 text-white placeholder-gray-600 rounded-xl pl-10 pr-4 py-2.5 text-sm outline-none focus:border-purple-500/50 transition-colors"
                    style={{ background: "rgba(255,255,255,0.03)" }}
                  />
                </div>
                <div className="flex gap-2">
                  {(["all", "movie", "series"] as const).map((t) => (
                    <button
                      key={t}
                      onClick={() => setTypeFilter(t)}
                      className={`flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-medium transition-all border ${
                        typeFilter === t
                          ? "bg-gradient-to-r from-purple-600 to-violet-600 border-purple-500/50 text-white shadow-[0_0_12px_rgba(124,58,237,0.3)]"
                          : "glass border-white/8 text-gray-400 hover:text-white hover:border-white/15"
                      }`}
                    >
                      {t === "all" ? "Tümü" : t === "movie" ? <><Film size={13} /> Film</> : <><Tv size={13} /> Dizi</>}
                    </button>
                  ))}
                </div>
              </div>

              <p className="text-gray-600 text-xs mb-4">
                <span className="text-white font-semibold">{filtered.length}</span> içerik listeleniyor
              </p>

              {/* Table */}
              <div className="rounded-2xl overflow-hidden border" style={{ background: "rgba(255,255,255,0.02)", borderColor: "rgba(255,255,255,0.06)" }}>
                {/* Header */}
                <div className="grid grid-cols-12 gap-2 px-5 py-3.5 border-b text-[10px] font-bold text-gray-600 uppercase tracking-widest"
                  style={{ borderColor: "rgba(255,255,255,0.06)", background: "rgba(255,255,255,0.02)" }}>
                  <div className="col-span-1">#</div>
                  <div className="col-span-3">
                    <button onClick={() => handleSort("title")} className="flex items-center gap-1 hover:text-gray-300 transition-colors">
                      Başlık <SortIcon field="title" />
                    </button>
                  </div>
                  <div className="col-span-2 hidden md:flex">
                    <button onClick={() => handleSort("type")} className="flex items-center gap-1 hover:text-gray-300 transition-colors">
                      Tür <SortIcon field="type" />
                    </button>
                  </div>
                  <div className="col-span-2 hidden sm:flex">
                    <button onClick={() => handleSort("score")} className="flex items-center gap-1 hover:text-gray-300 transition-colors">
                      Puan <SortIcon field="score" />
                    </button>
                  </div>
                  <div className="col-span-2 hidden lg:flex">Video</div>
                  <div className="col-span-4 md:col-span-2 text-right">İşlemler</div>
                </div>

                {/* Body */}
                {filtered.length === 0 ? (
                  <div className="py-20 text-center">
                    <div className="w-16 h-16 rounded-2xl glass border border-white/8 flex items-center justify-center mx-auto mb-4">
                      <Film size={24} className="text-gray-600" />
                    </div>
                    <p className="text-gray-500 text-sm">İçerik bulunamadı.</p>
                  </div>
                ) : (
                  <div>
                    {filtered.map((movie, idx) => {
                      const vs = getVideoStatus(movie);
                      return (
                        <div key={movie.id}>
                          <div
                            className="grid grid-cols-12 gap-2 px-5 py-3.5 items-center hover:bg-white/[0.02] transition-colors border-b"
                            style={{ borderColor: "rgba(255,255,255,0.04)" }}
                          >
                            <div className="col-span-1 text-gray-700 text-xs font-mono">{idx + 1}</div>

                            <div className="col-span-3 flex items-center gap-3">
                              <div className="w-9 h-13 rounded-lg overflow-hidden flex-shrink-0 bg-gray-900" style={{ height: "52px" }}>
                                <img src={movie.thumbnail} alt={movie.title} className="w-full h-full object-cover" />
                              </div>
                              <div className="min-w-0">
                                <p className="text-white text-sm font-semibold line-clamp-1">{movie.title}</p>
                                <div className="flex gap-1 mt-0.5 flex-wrap">
                                  {movie.isTrending && (
                                    <span className="tag-trend text-white text-[8px] font-bold px-1.5 py-0.5 rounded-md">TREND</span>
                                  )}
                                  {movie.isNew && (
                                    <span className="tag-new text-white text-[8px] font-bold px-1.5 py-0.5 rounded-md">YENİ</span>
                                  )}
                                </div>
                                <p className="text-gray-600 text-[10px] mt-0.5 md:hidden">{movie.year} • {movie.rating}</p>
                              </div>
                            </div>

                            <div className="col-span-2 hidden md:flex">
                              <span className={`flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1 rounded-lg border ${
                                movie.type === "series"
                                  ? "bg-purple-500/10 text-purple-400 border-purple-500/20"
                                  : "bg-blue-500/10 text-blue-400 border-blue-500/20"
                              }`}>
                                {movie.type === "series" ? <Tv size={10} /> : <Film size={10} />}
                                {movie.type === "series" ? "Dizi" : "Film"}
                              </span>
                            </div>

                            <div className="col-span-2 hidden sm:flex items-center gap-1 text-yellow-400 text-sm font-bold">
                              <Star size={11} fill="currentColor" />
                              {movie.score}
                            </div>

                            <div className="col-span-2 hidden lg:flex">
                              <span className={`flex items-center gap-1 text-[10px] font-medium px-2 py-1 rounded-lg border ${vs.color}`}>
                                {vs.icon ? <Play size={8} fill="currentColor" /> : <AlertCircle size={8} />}
                                {vs.label}
                              </span>
                            </div>

                            <div className="col-span-4 md:col-span-2 flex items-center justify-end gap-1.5">
                              {movie.type === "series" && (
                                <button
                                  onClick={() => setEpisodeMovie(movie)}
                                  className="flex items-center gap-1 px-2 py-1.5 rounded-lg text-purple-400 hover:text-white text-[11px] font-medium transition-all border border-purple-500/20 bg-purple-500/10 hover:bg-purple-600 hover:border-purple-600"
                                >
                                  <ListVideo size={11} />
                                  <span className="hidden xl:inline">Bölümler</span>
                                </button>
                              )}
                              <button
                                onClick={() => { setEditMovie(movie); setShowForm(true); }}
                                className="w-8 h-8 flex items-center justify-center rounded-xl glass border border-white/8 text-gray-400 hover:text-white hover:border-blue-500/40 hover:bg-blue-500/10 transition-all"
                              >
                                <Pencil size={13} />
                              </button>
                              <button
                                onClick={() => setDeleteConfirm(movie.id)}
                                className="w-8 h-8 flex items-center justify-center rounded-xl glass border border-white/8 text-gray-400 hover:text-red-400 hover:border-red-500/40 hover:bg-red-500/10 transition-all"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </div>

                          {deleteConfirm === movie.id && (
                            <div className="px-5 py-3 flex items-center justify-between gap-4 border-b"
                              style={{ background: "rgba(239,68,68,0.06)", borderColor: "rgba(239,68,68,0.15)" }}>
                              <p className="text-red-300 text-sm">
                                <span className="font-bold">"{movie.title}"</span> silinecek. Emin misiniz?
                              </p>
                              <div className="flex gap-2 flex-shrink-0">
                                <button onClick={() => setDeleteConfirm(null)}
                                  className="glass border border-white/10 text-gray-300 hover:text-white text-xs font-medium px-3 py-1.5 rounded-lg transition-all">
                                  İptal
                                </button>
                                <button onClick={() => { deleteMovie(movie.id); setDeleteConfirm(null); }}
                                  className="bg-red-600 hover:bg-red-700 text-white text-xs font-bold px-3 py-1.5 rounded-lg transition-colors">
                                  Evet, Sil
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Guide */}
              <div className="mt-6 rounded-2xl border p-5" style={{ background: "rgba(255,255,255,0.02)", borderColor: "rgba(255,255,255,0.06)" }}>
                <h3 className="text-white font-semibold text-sm mb-4 flex items-center gap-2">
                  <div className="w-1 h-4 bg-gradient-to-b from-purple-500 to-pink-500 rounded-full" />
                  Video Linki Ekleme Rehberi
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {[
                    { color: "blue", title: "📁 Google Drive", steps: ["Drive'a video yükleyin", "Sağ tık → 'Bağlantıyı paylaş'", "'Bağlantıya sahip herkes' yapın", "Linki yapıştırın — otomatik çevrilir"] },
                    { color: "red", title: "▶️ YouTube", steps: ["YouTube'da videoyu açın", "Adres çubuğunu kopyalayın", "Video URL alanına yapıştırın", "Otomatik embed'e çevrilir"] },
                    { color: "purple", title: "🖥️ RaiDrive / Yerel", steps: ["'Dosyadan Seç' butonuna tıklayın", "Bilgisayarınızdan dosya seçin", "MKV, MP4, AVI desteklenir", "Dual ses + altyazı otomatik çalışır"] },
                  ].map(({ color, title, steps }) => (
                    <div key={title} className={`rounded-xl p-4 border bg-${color}-500/8 border-${color}-500/15`}
                      style={{ background: `rgba(var(--${color}), 0.06)`, borderColor: `rgba(var(--${color}), 0.12)` }}>
                      <p className={`text-${color}-300 text-xs font-bold mb-2.5`}>{title}</p>
                      <ol className={`text-${color}-200 text-[11px] space-y-1.5 list-decimal list-inside opacity-70`}>
                        {steps.map((s, i) => <li key={i}>{s}</li>)}
                      </ol>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </main>

      {showForm && (
        <MovieFormModal movie={editMovie} onClose={() => { setShowForm(false); setEditMovie(null); }} />
      )}
      {episodeMovie && (
        <EpisodeManager movie={episodeMovie} onClose={() => setEpisodeMovie(null)} />
      )}
      {showScanner && (
        <MediaScanner onClose={() => setShowScanner(false)} />
      )}
      {showBackup && (
        <BackupRestore onClose={() => setShowBackup(false)} />
      )}
    </div>
  );
}
