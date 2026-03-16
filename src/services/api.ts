// API base URL — development'ta Vite proxy üzerinden, production'da aynı origin
const API_BASE = typeof window !== "undefined"
  ? `${window.location.protocol}//${window.location.hostname}:3001`
  : "http://localhost:3001";

async function fetchAPI<T>(endpoint: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${endpoint}`, {
    headers: { "Content-Type": "application/json", ...(options?.headers || {}) },
    ...options,
  });
  if (!res.ok) throw new Error(`API Hatası: ${res.status} ${res.statusText}`);
  return res.json();
}

// ─── Movies ──────────────────────────────────────────────────────────────────
export const apiGetMovies = () => fetchAPI<any[]>("/api/movies");
export const apiAddMovie = (movie: any) => fetchAPI<any>("/api/movies", { method: "POST", body: JSON.stringify(movie) });
export const apiUpdateMovie = (movie: any) => fetchAPI<any>(`/api/movies/${movie.id}`, { method: "PUT", body: JSON.stringify(movie) });
export const apiDeleteMovie = (id: number) => fetchAPI<any>(`/api/movies/${id}`, { method: "DELETE" });
export const apiBatchMovies = (movies: any[]) => fetchAPI<any>("/api/movies/batch", { method: "POST", body: JSON.stringify({ movies }) });

// ─── Episodes ─────────────────────────────────────────────────────────────────
export const apiAddEpisode = (movieId: number, episode: any) => fetchAPI<any>(`/api/movies/${movieId}/episodes`, { method: "POST", body: JSON.stringify(episode) });
export const apiUpdateEpisode = (movieId: number, episode: any) => fetchAPI<any>(`/api/movies/${movieId}/episodes/${episode.id}`, { method: "PUT", body: JSON.stringify(episode) });
export const apiDeleteEpisode = (movieId: number, epId: number) => fetchAPI<any>(`/api/movies/${movieId}/episodes/${epId}`, { method: "DELETE" });

// ─── Preferences ──────────────────────────────────────────────────────────────
export const apiGetPreferences = () => fetchAPI<{ watchlist: any[]; liked: any[] }>("/api/preferences");
export const apiUpdatePreferences = (data: { watchlist?: any[]; liked?: any[] }) => fetchAPI<any>("/api/preferences", { method: "PUT", body: JSON.stringify(data) });

// ─── TMDB Key ─────────────────────────────────────────────────────────────────
export const apiGetTmdbKey = () => fetchAPI<{ key: string }>("/api/tmdb-key");
export const apiSetTmdbKey = (key: string) => fetchAPI<any>("/api/tmdb-key", { method: "PUT", body: JSON.stringify({ key }) });

// ─── Backup & Restore ─────────────────────────────────────────────────────────
export const apiBackup = () => fetchAPI<any>("/api/backup");
export const apiRestore = (data: any) => fetchAPI<any>("/api/restore", { method: "POST", body: JSON.stringify(data) });

// ─── Video Stream ─────────────────────────────────────────────────────────────
export const getStreamUrl = (filePath: string) =>
  `${API_BASE}/api/stream?path=${encodeURIComponent(filePath)}`;

export const getVideoUrl = (filename: string) =>
  `${API_BASE}/videos/${encodeURIComponent(filename)}`;

export { API_BASE };
