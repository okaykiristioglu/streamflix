import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from "react";
import { Movie, Episode } from "../data/movies";
import {
  apiGetMovies, apiAddMovie, apiUpdateMovie, apiDeleteMovie,
  apiBatchMovies, apiAddEpisode, apiUpdateEpisode, apiDeleteEpisode,
  apiRestore,
} from "../services/api";

interface MoviesContextType {
  movies: Movie[];
  loading: boolean;
  serverOnline: boolean;
  addMovie: (movie: Omit<Movie, "id">) => Promise<number>;
  addMovieBatch: (newMovies: Movie[]) => Promise<void>;
  updateMovie: (movie: Movie) => Promise<void>;
  deleteMovie: (id: number) => Promise<void>;
  addEpisode: (movieId: number, episode: Omit<Episode, "id">) => Promise<void>;
  updateEpisode: (movieId: number, episode: Episode) => Promise<void>;
  deleteEpisode: (movieId: number, episodeId: number) => Promise<void>;
  resetToDefault: () => Promise<void>;
  restoreFromBackup: (data: {
    movies: Movie[];
    tmdbApiKey?: string | null;
    userPreferences?: { watchlist: any[]; liked: any[] };
  }) => Promise<void>;
  refreshMovies: () => Promise<void>;
}

const STORAGE_KEY = "streamflix_movies";
const STORAGE_VERSION = "v2"; // Versiyon değişince eski cache temizlenir

function sortEpisodes(movies: Movie[]): Movie[] {
  return movies.map((m) => {
    if (!m.episodes || m.episodes.length === 0) return m;
    const sorted = [...m.episodes].sort((a, b) =>
      a.seasonNumber !== b.seasonNumber
        ? a.seasonNumber - b.seasonNumber
        : a.episodeNumber - b.episodeNumber
    );
    return { ...m, episodes: sorted };
  });
}

function loadLocal(): Movie[] {
  try {
    // Versiyon kontrolü — eski versiyon varsa temizle
    const storedVersion = localStorage.getItem("streamflix_version");
    if (storedVersion !== STORAGE_VERSION) {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.setItem("streamflix_version", STORAGE_VERSION);
      return [];
    }
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      const parsed = JSON.parse(stored);
      if (Array.isArray(parsed)) return sortEpisodes(parsed);
    }
  } catch {}
  return [];
}

function saveLocal(movies: Movie[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(movies));
    localStorage.setItem("streamflix_version", STORAGE_VERSION);
  } catch {}
}

function clearLocal() {
  localStorage.removeItem(STORAGE_KEY);
  localStorage.removeItem("streamflix_version");
}

const MoviesContext = createContext<MoviesContextType | null>(null);

export function MoviesProvider({ children }: { children: ReactNode }) {
  const [movies, setMovies] = useState<Movie[]>([]);
  const [loading, setLoading] = useState(true);
  const [serverOnline, setServerOnline] = useState(false);
  const [initialized, setInitialized] = useState(false);

  const refreshMovies = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiGetMovies();
      const sorted = sortEpisodes(data);
      setMovies(sorted);
      setServerOnline(true);
      // Sunucu çalışıyorsa localStorage'ı temizle — sunucu ana kaynak
      clearLocal();
      setLoading(false);
    } catch (e) {
      console.warn("Sunucu bağlantısı yok, localStorage kullanılıyor:", e);
      setServerOnline(false);
      // Sunucu yoksa localStorage'dan yükle
      const local = loadLocal();
      setMovies(local);
      setLoading(false);
    }
  }, []);

  // İlk yükleme
  useEffect(() => {
    if (!initialized) {
      setInitialized(true);
      refreshMovies();
    }
  }, [initialized, refreshMovies]);

  // Sunucu yokken movies değişince localStorage'a kaydet
  useEffect(() => {
    if (!serverOnline && initialized && !loading) {
      saveLocal(movies);
    }
  }, [movies, serverOnline, initialized, loading]);

  // MediaScanner reload event
  useEffect(() => {
    const handler = async () => { await refreshMovies(); };
    window.addEventListener("streamflix-reload", handler);
    return () => window.removeEventListener("streamflix-reload", handler);
  }, [refreshMovies]);

  // Periyodik sunucu kontrolü (30 saniyede bir)
  useEffect(() => {
    const interval = setInterval(async () => {
      if (!serverOnline) {
        try {
          await apiGetMovies();
          // Sunucu tekrar açıldı — verileri yenile
          await refreshMovies();
        } catch {}
      }
    }, 30000);
    return () => clearInterval(interval);
  }, [serverOnline, refreshMovies]);

  const addMovie = async (movie: Omit<Movie, "id">): Promise<number> => {
    if (serverOnline) {
      try {
        const newMovie = await apiAddMovie(movie);
        await refreshMovies();
        return newMovie.id;
      } catch (e) {
        console.warn("API hatası:", e);
      }
    }
    const newId = Date.now() + Math.floor(Math.random() * 1000);
    setMovies((prev) => {
      const updated = [...prev, { ...movie, id: newId }];
      saveLocal(updated);
      return updated;
    });
    return newId;
  };

  const addMovieBatch = async (newMovies: Movie[]): Promise<void> => {
    const sorted = sortEpisodes(newMovies);
    if (serverOnline) {
      try {
        await apiBatchMovies(sorted);
        await refreshMovies();
        return;
      } catch (e) {
        console.warn("API hatası:", e);
      }
    }
    setMovies(sorted);
    saveLocal(sorted);
  };

  const updateMovie = async (updated: Movie): Promise<void> => {
    if (serverOnline) {
      try {
        await apiUpdateMovie(updated);
        await refreshMovies();
        return;
      } catch (e) {
        console.warn("API hatası:", e);
      }
    }
    setMovies((prev) => {
      const updated2 = prev.map((m) => (m.id === updated.id ? updated : m));
      saveLocal(updated2);
      return updated2;
    });
  };

  const deleteMovie = async (id: number): Promise<void> => {
    if (serverOnline) {
      try {
        await apiDeleteMovie(id);
        await refreshMovies();
        return;
      } catch (e) {
        console.warn("API hatası:", e);
      }
    }
    setMovies((prev) => {
      const updated = prev.filter((m) => m.id !== id);
      saveLocal(updated);
      return updated;
    });
  };

  const addEpisode = async (movieId: number, episode: Omit<Episode, "id">): Promise<void> => {
    if (serverOnline) {
      try {
        await apiAddEpisode(movieId, episode);
        await refreshMovies();
        return;
      } catch (e) {
        console.warn("API hatası:", e);
      }
    }
    setMovies((prev) => {
      const updated = prev.map((m) => {
        if (m.id !== movieId) return m;
        const episodes = m.episodes ?? [];
        const newId = Math.max(...episodes.map((e) => e.id), 0) + 1;
        const newEps = [...episodes, { ...episode, id: newId }].sort((a, b) =>
          a.seasonNumber !== b.seasonNumber
            ? a.seasonNumber - b.seasonNumber
            : a.episodeNumber - b.episodeNumber
        );
        return { ...m, episodes: newEps };
      });
      saveLocal(updated);
      return updated;
    });
  };

  const updateEpisode = async (movieId: number, episode: Episode): Promise<void> => {
    if (serverOnline) {
      try {
        await apiUpdateEpisode(movieId, episode);
        await refreshMovies();
        return;
      } catch (e) {
        console.warn("API hatası:", e);
      }
    }
    setMovies((prev) => {
      const updated = prev.map((m) => {
        if (m.id !== movieId) return m;
        const eps = (m.episodes ?? []).map((e) =>
          e.id === episode.id ? episode : e
        );
        eps.sort((a, b) =>
          a.seasonNumber !== b.seasonNumber
            ? a.seasonNumber - b.seasonNumber
            : a.episodeNumber - b.episodeNumber
        );
        return { ...m, episodes: eps };
      });
      saveLocal(updated);
      return updated;
    });
  };

  const deleteEpisode = async (movieId: number, episodeId: number): Promise<void> => {
    if (serverOnline) {
      try {
        await apiDeleteEpisode(movieId, episodeId);
        await refreshMovies();
        return;
      } catch (e) {
        console.warn("API hatası:", e);
      }
    }
    setMovies((prev) => {
      const updated = prev.map((m) => {
        if (m.id !== movieId) return m;
        return {
          ...m,
          episodes: (m.episodes ?? []).filter((e) => e.id !== episodeId),
        };
      });
      saveLocal(updated);
      return updated;
    });
  };

  const resetToDefault = async (): Promise<void> => {
    if (serverOnline) {
      try {
        await apiBatchMovies([]);
        await refreshMovies();
        return;
      } catch {}
    }
    clearLocal();
    setMovies([]);
  };

  const restoreFromBackup = async (data: {
    movies: Movie[];
    tmdbApiKey?: string | null;
    userPreferences?: { watchlist: any[]; liked: any[] };
  }): Promise<void> => {
    if (serverOnline) {
      try {
        await apiRestore(data);
        if (data.tmdbApiKey)
          localStorage.setItem("tmdb_api_key", data.tmdbApiKey);
        if (data.userPreferences?.watchlist)
          localStorage.setItem(
            "streamflix_watchlist",
            JSON.stringify(data.userPreferences.watchlist)
          );
        if (data.userPreferences?.liked)
          localStorage.setItem(
            "streamflix_liked",
            JSON.stringify(data.userPreferences.liked)
          );
        window.location.reload();
        return;
      } catch (e) {
        console.warn("API hatası, local kullanılıyor:", e);
      }
    }
    const sorted = sortEpisodes(data.movies);
    saveLocal(sorted);
    if (data.tmdbApiKey)
      localStorage.setItem("tmdb_api_key", data.tmdbApiKey);
    if (data.userPreferences?.watchlist)
      localStorage.setItem(
        "streamflix_watchlist",
        JSON.stringify(data.userPreferences.watchlist)
      );
    if (data.userPreferences?.liked)
      localStorage.setItem(
        "streamflix_liked",
        JSON.stringify(data.userPreferences.liked)
      );
    window.location.reload();
  };

  return (
    <MoviesContext.Provider
      value={{
        movies,
        loading,
        serverOnline,
        addMovie,
        addMovieBatch,
        updateMovie,
        deleteMovie,
        addEpisode,
        updateEpisode,
        deleteEpisode,
        resetToDefault,
        restoreFromBackup,
        refreshMovies,
      }}
    >
      {children}
    </MoviesContext.Provider>
  );
}

export function useMovies() {
  const ctx = useContext(MoviesContext);
  if (!ctx) throw new Error("useMovies must be used within MoviesProvider");
  return ctx;
}
