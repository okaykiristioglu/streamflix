import { useState, useMemo } from "react";
import { categories, Movie } from "./data/movies";
import type { Episode } from "./data/movies";
import { MoviesProvider, useMovies } from "./context/MoviesContext";
import { UserProvider, useUser } from "./context/UserContext";
import { useAuth } from "./context/AuthContext";
import { Navbar } from "./components/Navbar";
import { Hero } from "./components/Hero";
import { MovieRow } from "./components/MovieRow";
import { MovieModal } from "./components/MovieModal";
import { CategoryFilter } from "./components/CategoryFilter";
import { Footer } from "./components/Footer";
import { AdminPanel } from "./components/admin/AdminPanel";
import { SettingsPanel } from "./components/admin/SettingsPanel";
import { AuthModal } from "./components/auth/AuthModal";
import { Play, Star, Search, Tv, Film, Heart, TrendingUp, FolderOpen, Plus, Database } from "lucide-react";
import { ProfileModal } from "./components/ProfileModal";
import { ContinueWatchingRow } from "./components/ContinueWatchingRow";
import { useWatchHistory } from "./context/WatchHistoryContext";
import VideoPlayer from "./components/VideoPlayer";


function StreamFlixApp() {
  const { movies, serverOnline } = useMovies();
  const { watchlist } = useUser();
  const { isAdmin, isLoggedIn } = useAuth();
  const { history } = useWatchHistory();
  // Devam et — herhangi bir izleme kaydı varsa göster (ContinueWatchingRow kendi filtrelemesini yapıyor)
  const hasContinueItems = history.some((h) => h.progress > 5 && h.duration > 0);
  const [selectedMovie, setSelectedMovie] = useState<Movie | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("Tümü");
  const [showAdmin, setShowAdmin] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showAuth, setShowAuth] = useState(false);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [showAllRow, setShowAllRow] = useState<string | null>(null);
  const [activePage, setActivePage] = useState("home");
  const [showProfile, setShowProfile] = useState(false);
  // Global video player state (ContinueWatchingRow için)
  const [playerMovie, setPlayerMovie] = useState<Movie | null>(null);
  const [playerEpisode, setPlayerEpisode] = useState<Episode | undefined>(undefined);

  const handleContinuePlay = (movie: Movie, episode?: Episode) => {
    setPlayerMovie(movie);
    setPlayerEpisode(episode);
  };

  const handleAdminClick = () => {
    if (!isLoggedIn) { setAuthMode("login"); setShowAuth(true); return; }
    if (!isAdmin) { alert("Bu alana erişim için admin yetkisi gereklidir."); return; }
    setShowAdmin(true);
  };

  const trendingMovies = movies.filter((m) => m.isTrending);
  const newMovies = movies.filter((m) => m.isNew);
  const series = movies.filter((m) => m.type === "series");
  const films = movies.filter((m) => m.type === "movie");
  const topRated = [...movies].sort((a, b) => b.score - a.score).slice(0, 15);
  const watchlistMovies = movies.filter((m) => watchlist.includes(m.id));

  // Aktif sayfaya göre gösterilecek filmler
  const pageMovies = useMemo(() => {
    switch (activePage) {
      case "series": return series;
      case "movies": return films;
      case "new": return newMovies;
      case "watchlist": return watchlistMovies;
      default: return movies;
    }
  }, [activePage, movies, series, films, newMovies, watchlistMovies]);

  const filteredMovies = useMemo(() => {
    let result = pageMovies;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(
        (m) =>
          m.title.toLowerCase().includes(q) ||
          m.description.toLowerCase().includes(q) ||
          m.genre.some((g) => g.toLowerCase().includes(q))
      );
    }
    if (selectedCategory !== "Tümü") {
      result = result.filter((m) => m.genre.includes(selectedCategory));
    }
    return result;
  }, [searchQuery, selectedCategory, pageMovies]);

  const relatedMovies = selectedMovie
    ? movies
        .filter(
          (m) =>
            m.id !== selectedMovie.id &&
            m.genre.some((g) => selectedMovie.genre.includes(g))
        )
        .slice(0, 6)
    : [];

  const isSearching = searchQuery.trim() !== "" || selectedCategory !== "Tümü";

  const allRowData: Record<string, { title: string; movies: Movie[] }> = {
    trending: { title: "🔥 Trend İçerikler", movies: trendingMovies },
    new: { title: "✨ Yeni Eklenenler", movies: newMovies },
    toprated: { title: "⭐ En Yüksek Puan", movies: topRated },
    films: { title: "🎬 Filmler", movies: films },
    series: { title: "📺 Diziler", movies: series },
    all: { title: "🎭 Tüm İçerikler", movies: movies },
    watchlist: { title: "❤️ Listem", movies: watchlistMovies },
  };

  // Sayfa başlığı ve ikonu
  const pageInfo: Record<string, { icon: React.ReactNode; title: string; subtitle: string }> = {
    series: {
      icon: <Tv size={22} className="text-white" />,
      title: "Diziler",
      subtitle: `${series.length} dizi mevcut`,
    },
    movies: {
      icon: <Film size={22} className="text-white" />,
      title: "Filmler",
      subtitle: `${films.length} film mevcut`,
    },
    new: {
      icon: <TrendingUp size={22} className="text-white" />,
      title: "Yeni & Popüler",
      subtitle: `${newMovies.length} yeni içerik`,
    },
    watchlist: {
      icon: <Heart size={22} className="text-white" />,
      title: "Listem",
      subtitle: `${watchlistMovies.length} içerik kayıtlı`,
    },
  };

  const handlePageChange = (page: string) => {
    setActivePage(page);
    setSelectedCategory("Tümü");
    setSearchQuery("");
  };

  return (
    <div className="min-h-screen text-white" style={{ background: "#050507" }}>
      {/* Background decorations */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="absolute top-0 left-1/4 w-96 h-96 bg-purple-900/10 rounded-full blur-[120px]" />
        <div className="absolute top-1/3 right-1/4 w-80 h-80 bg-pink-900/8 rounded-full blur-[100px]" />
        <div className="absolute bottom-1/4 left-1/3 w-64 h-64 bg-blue-900/8 rounded-full blur-[80px]" />
        <div className="absolute inset-0 grid-pattern opacity-40" />
      </div>

      {/* Navbar */}
      <Navbar
        onSearch={(q) => { setSearchQuery(q); if (q) setActivePage("home"); }}
        searchQuery={searchQuery}
        onAdminClick={handleAdminClick}
        onSettingsClick={() => setShowSettings(true)}
        onProfileClick={() => setShowProfile(true)}
        activePage={activePage}
        onPageChange={handlePageChange}
        serverOnline={serverOnline}
        onLoginClick={() => { setAuthMode("login"); setShowAuth(true); }}
        onRegisterClick={() => { setAuthMode("register"); setShowAuth(true); }}
      />

      {/* "Tümünü Gör" tam ekran panel */}
      {showAllRow && allRowData[showAllRow] && (
        <div className="fixed inset-0 z-[90] overflow-y-auto" style={{ background: "#050507" }}>
          <div className="min-h-screen">
            <div className="sticky top-0 z-10 glass border-b border-white/5 px-6 md:px-14 py-4 flex items-center gap-4">
              <button
                onClick={() => setShowAllRow(null)}
                className="w-10 h-10 rounded-xl glass border border-white/10 flex items-center justify-center hover:border-purple-500/50 hover:bg-purple-500/10 transition-all"
              >
                <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path d="M19 12H5M5 12l7-7M5 12l7 7" />
                </svg>
              </button>
              <div>
                <h1 className="text-white font-bold text-xl">{allRowData[showAllRow].title}</h1>
                <p className="text-gray-500 text-sm">{allRowData[showAllRow].movies.length} içerik</p>
              </div>
            </div>
            <div className="px-6 md:px-14 py-8">
              {allRowData[showAllRow].movies.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-32 text-center">
                  <div className="w-20 h-20 rounded-2xl glass border border-white/8 flex items-center justify-center mb-6">
                    <span className="text-4xl">🎬</span>
                  </div>
                  <h3 className="text-white text-xl font-bold mb-2">İçerik bulunamadı</h3>
                  <p className="text-gray-500 text-sm">Bu kategoride henüz içerik yok.</p>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
                  {allRowData[showAllRow].movies.map((movie) => (
                    <MovieGridCard
                      key={movie.id}
                      movie={movie}
                      onClick={() => { setShowAllRow(null); setSelectedMovie(movie); }}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ANA SAYFA */}
      {activePage === "home" && !isSearching && movies.length > 0 && (
        <Hero movies={trendingMovies.length > 0 ? trendingMovies : movies.slice(0, 5)} onSelect={setSelectedMovie} />
      )}

      <main className={`relative z-10 ${activePage !== "home" || isSearching ? "pt-24" : ""}`}>

        {/* DİĞER SAYFALAR (Diziler, Filmler, Yeni, Listem) */}
        {activePage !== "home" && (
          <div className="px-6 md:px-14 pb-20">
            {/* Sayfa Başlığı */}
            <div className="mb-8 flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-purple-600 to-pink-600 flex items-center justify-center shadow-[0_0_20px_rgba(124,58,237,0.4)]">
                {pageInfo[activePage]?.icon}
              </div>
              <div>
                <h1 className="text-white font-black text-3xl">
                  {pageInfo[activePage]?.title}
                </h1>
                <p className="text-gray-500 text-sm mt-0.5">
                  {pageInfo[activePage]?.subtitle}
                </p>
              </div>
            </div>

            {/* Kategori Filtresi */}
            <div className="mb-6">
              <CategoryFilter
                categories={categories}
                selected={selectedCategory}
                onChange={setSelectedCategory}
              />
            </div>

            {/* İçerik Grid */}
            {filteredMovies.length > 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
                {filteredMovies.map((movie) => (
                  <MovieGridCard
                    key={movie.id}
                    movie={movie}
                    onClick={() => setSelectedMovie(movie)}
                  />
                ))}
              </div>
            ) : (
              <EmptyState
                title={activePage === "watchlist" ? "Listeniz boş" : "İçerik bulunamadı"}
                subtitle={
                  activePage === "watchlist"
                    ? "Beğendiğiniz içerikleri + butonuna tıklayarak listeye ekleyin."
                    : "Farklı bir kategori deneyin."
                }
              />
            )}
          </div>
        )}

        {/* ANA SAYFA — İÇERİK YOK EKRANI */}
        {activePage === "home" && movies.length === 0 && !isSearching && (
          <div className="flex flex-col items-center justify-center min-h-[80vh] px-6 text-center">
            <div className="relative mb-8">
              <div className="w-32 h-32 rounded-3xl bg-gradient-to-br from-purple-600/20 to-pink-600/20 border border-purple-500/20 flex items-center justify-center float-anim">
                <span className="text-6xl">🎬</span>
              </div>
              <div className="absolute -top-2 -right-2 w-8 h-8 bg-gradient-to-br from-purple-500 to-pink-500 rounded-full flex items-center justify-center animate-pulse">
                <Plus size={16} className="text-white" />
              </div>
            </div>
            <h1 className="text-white text-3xl md:text-4xl font-black mb-3">
              <span className="gradient-text">StreamFlix'e Hoş Geldiniz!</span>
            </h1>
            <p className="text-gray-400 text-base md:text-lg max-w-lg leading-relaxed mb-10">
              Henüz içerik eklenmemiş. Admin panelinden film ve dizi ekleyebilir,
              ya da medya klasörünüzü tarayarak otomatik içe aktarabilirsiniz.
            </p>
            <div className="flex flex-col sm:flex-row gap-4">
              <button
                onClick={() => setShowAdmin(true)}
                className="flex items-center gap-3 px-6 py-3.5 bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 text-white font-semibold rounded-xl transition-all duration-300 shadow-[0_0_30px_rgba(124,58,237,0.4)] hover:shadow-[0_0_40px_rgba(124,58,237,0.6)] hover:scale-105"
              >
                <Plus size={18} />
                İçerik Ekle
              </button>
              <button
                onClick={() => { setShowAdmin(true); }}
                className="flex items-center gap-3 px-6 py-3.5 glass border border-purple-500/30 hover:border-purple-500/60 text-white font-semibold rounded-xl transition-all duration-300 hover:bg-purple-500/10 hover:scale-105"
              >
                <FolderOpen size={18} />
                Klasör Tara
              </button>
              <button
                onClick={() => setShowAdmin(true)}
                className="flex items-center gap-3 px-6 py-3.5 glass border border-white/10 hover:border-white/20 text-white font-semibold rounded-xl transition-all duration-300 hover:bg-white/5 hover:scale-105"
              >
                <Database size={18} />
                Yedek Yükle
              </button>
            </div>
            <div className="mt-16 grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-2xl w-full">
              {[
                { icon: "🎯", title: "TMDB Entegrasyonu", desc: "Film/dizi bilgilerini otomatik çek" },
                { icon: "📁", title: "Klasör Tarama", desc: "Medya klasörünü otomatik tara" },
                { icon: "💾", title: "Yedekleme", desc: "Tüm verileri yedekle ve geri yükle" },
              ].map((f) => (
                <div key={f.title} className="glass border border-white/5 rounded-2xl p-5 text-left hover:border-purple-500/20 transition-all">
                  <div className="text-3xl mb-3">{f.icon}</div>
                  <h3 className="text-white font-semibold text-sm mb-1">{f.title}</h3>
                  <p className="text-gray-500 text-xs leading-relaxed">{f.desc}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ANA SAYFA İÇERİĞİ */}
        {activePage === "home" && (
          <>
            {isSearching ? (
              <div className="px-6 md:px-14 pb-20">
                <div className="mb-6">
                  <CategoryFilter
                    categories={categories}
                    selected={selectedCategory}
                    onChange={setSelectedCategory}
                  />
                </div>
                <div className="flex items-center gap-3 mb-8">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-600 to-pink-600 flex items-center justify-center">
                    <Search size={16} className="text-white" />
                  </div>
                  <div>
                    <h2 className="text-white font-bold text-lg">
                      {searchQuery ? `"${searchQuery}" için sonuçlar` : `${selectedCategory} kategorisi`}
                    </h2>
                    <p className="text-gray-500 text-sm">{filteredMovies.length} içerik bulundu</p>
                  </div>
                </div>
                {filteredMovies.length > 0 ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
                    {filteredMovies.map((movie) => (
                      <MovieGridCard
                        key={movie.id}
                        movie={movie}
                        onClick={() => setSelectedMovie(movie)}
                      />
                    ))}
                  </div>
                ) : (
                  <EmptyState
                    title="Sonuç bulunamadı"
                    subtitle="Farklı bir arama terimi veya kategori deneyin."
                  />
                )}
              </div>
            ) : (
              <div className="py-10 space-y-2">
                <div className="mb-10">
                  <CategoryFilter
                    categories={categories}
                    selected={selectedCategory}
                    onChange={setSelectedCategory}
                  />
                </div>
                {hasContinueItems && (
                  <ContinueWatchingRow
                    onPlay={handleContinuePlay}
                    onSelect={(movie) => setSelectedMovie(movie)}
                  />
                )}
                {watchlistMovies.length > 0 && (
                  <MovieRow
                    title="❤️ Listem"
                    movies={watchlistMovies}
                    onSelect={setSelectedMovie}
                    accent="pink"
                    onSeeAll={() => setShowAllRow("watchlist")}
                  />
                )}
                <MovieRow
                  title="🔥 Trend İçerikler"
                  movies={trendingMovies}
                  onSelect={setSelectedMovie}
                  accent="pink"
                  onSeeAll={() => setShowAllRow("trending")}
                />
                <MovieRow
                  title="✨ Yeni Eklenenler"
                  movies={newMovies}
                  onSelect={setSelectedMovie}
                  accent="purple"
                  onSeeAll={() => setShowAllRow("new")}
                />
                <MovieRow
                  title="⭐ En Yüksek Puan"
                  movies={topRated}
                  onSelect={setSelectedMovie}
                  accent="orange"
                  onSeeAll={() => setShowAllRow("toprated")}
                />
                <MovieRow
                  title="🎬 Filmler"
                  movies={films}
                  onSelect={setSelectedMovie}
                  accent="blue"
                  onSeeAll={() => setShowAllRow("films")}
                />
                <MovieRow
                  title="📺 Diziler"
                  movies={series}
                  onSelect={setSelectedMovie}
                  accent="green"
                  onSeeAll={() => setShowAllRow("series")}
                />
                <MovieRow
                  title="🎭 Tüm İçerikler"
                  movies={movies}
                  onSelect={setSelectedMovie}
                  accent="purple"
                  onSeeAll={() => setShowAllRow("all")}
                />
              </div>
            )}
          </>
        )}
      </main>

      <Footer />

      {selectedMovie && (
        <MovieModal
          movie={selectedMovie}
          onClose={() => setSelectedMovie(null)}
          relatedMovies={relatedMovies}
          onSelect={(m) => setSelectedMovie(m)}
        />
      )}

      {/* Global Video Player — ContinueWatchingRow'dan açılan player */}
      {playerMovie && (
        <VideoPlayer
          url={playerMovie.type === "series" ? (playerEpisode?.videoUrl ?? "") : (playerMovie.videoUrl ?? "")}
          title={playerMovie.title}
          movieId={playerMovie.id}
          movieType={playerMovie.type}
          episodes={playerMovie.type === "series" ? playerMovie.episodes : undefined}
          initialEpisode={playerEpisode}
          onClose={() => { setPlayerMovie(null); setPlayerEpisode(undefined); }}
        />
      )}

      {showAdmin && isAdmin && <AdminPanel onClose={() => setShowAdmin(false)} onSettingsClick={() => { setShowAdmin(false); setShowSettings(true); }} />}
      {showSettings && isAdmin && <SettingsPanel onClose={() => setShowSettings(false)} />}
      {showAuth && <AuthModal onClose={() => setShowAuth(false)} initialMode={authMode} />}
      {showProfile && (
        <ProfileModal
          onClose={() => setShowProfile(false)}
          onPlayMovie={(movie, epId) => {
            setShowProfile(false);
            const ep = epId ? movie.episodes?.find(e => e.id === epId) : undefined;
            setSelectedMovie(movie);
            void ep;
          }}
        />
      )}
    </div>
  );
}

// Yardımcı bileşenler
function MovieGridCard({ movie, onClick }: { movie: Movie; onClick: () => void }) {
  return (
    <div
      className="group cursor-pointer rounded-xl overflow-hidden glass border border-white/5 hover:border-purple-500/30 hover:scale-105 transition-all duration-300 hover:shadow-[0_20px_60px_rgba(0,0,0,0.6)]"
      onClick={onClick}
    >
      <div className="relative aspect-[2/3] overflow-hidden bg-gray-900">
        <img
          src={movie.thumbnail}
          alt={movie.title}
          className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
        <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
          <div className="w-12 h-12 bg-white/20 backdrop-blur-sm rounded-full flex items-center justify-center border border-white/30">
            <Play size={18} fill="white" className="text-white ml-0.5" />
          </div>
        </div>
        {movie.isNew && (
          <span className="absolute top-2 left-2 tag-new text-white text-[9px] font-bold px-2 py-0.5 rounded-md">YENİ</span>
        )}
        {movie.isTrending && !movie.isNew && (
          <span className="absolute top-2 left-2 tag-trend text-white text-[9px] font-bold px-2 py-0.5 rounded-md">TREND</span>
        )}
        <div className="absolute top-2 right-2 score-badge text-yellow-400 text-[9px] font-bold px-1.5 py-0.5 rounded-md flex items-center gap-0.5">
          <Star size={7} fill="currentColor" />
          {movie.score}
        </div>
      </div>
      <div className="p-2.5 bg-[#0f0f18]">
        <h3 className="text-white text-xs font-semibold line-clamp-1">{movie.title}</h3>
        <p className="text-gray-500 text-[10px] mt-0.5">
          {movie.year} • {movie.type === "series" ? `${movie.seasons} Sezon` : movie.duration}
        </p>
        <div className="flex flex-wrap gap-1 mt-1.5">
          {movie.genre.slice(0, 2).map((g) => (
            <span key={g} className="text-[9px] bg-white/5 text-gray-500 px-1.5 py-0.5 rounded-md">{g}</span>
          ))}
        </div>
      </div>
    </div>
  );
}

function EmptyState({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-32 text-center">
      <div className="w-24 h-24 rounded-3xl glass border border-white/8 flex items-center justify-center mb-6 float-anim">
        <span className="text-5xl">🎬</span>
      </div>
      <h3 className="text-white text-2xl font-bold mb-3">{title}</h3>
      <p className="text-gray-500 text-sm max-w-sm leading-relaxed">{subtitle}</p>
    </div>
  );
}

import { AuthProvider } from "./context/AuthContext";
import { WatchHistoryProvider } from "./context/WatchHistoryContext";

export function App() {
  return (
    <AuthProvider>
      <MoviesProvider>
        <UserProvider>
          <WatchHistoryProvider>
            <StreamFlixApp />
          </WatchHistoryProvider>
        </UserProvider>
      </MoviesProvider>
    </AuthProvider>
  );
}
