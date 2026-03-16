import { createContext, useContext, useState, useEffect, useCallback, useRef, ReactNode } from "react";
import { useAuth } from "./AuthContext";

export interface WatchEntry {
  key: string;
  userId: number;
  movieId: number;
  movieTitle: string;
  movieType: "movie" | "series";
  episodeId?: number | null;
  episodeTitle?: string | null;
  seasonNumber?: number | null;
  episodeNumber?: number | null;
  progress: number;
  duration: number;
  completed: boolean;
  ip?: string;
  device?: string;
  lastWatched: string;
  firstWatched: string;
}

interface WatchHistoryContextType {
  history: WatchEntry[];
  saveProgress: (data: Omit<WatchEntry, "key" | "userId" | "ip" | "device" | "lastWatched" | "firstWatched">) => void;
  markAsWatched: (movieId: number, movieTitle: string, movieType: "movie" | "series", episodeId?: number, episodeTitle?: string, seasonNumber?: number, episodeNumber?: number) => void;
  unmarkWatched: (movieId: number, episodeId?: number) => void;
  getProgress: (movieId: number, episodeId?: number) => WatchEntry | null;
  isWatched: (movieId: number, episodeId?: number) => boolean;
  getLastEpisode: (movieId: number) => WatchEntry | null;
  getNextEpisode: (movieId: number, episodes: { id: number; seasonNumber: number; episodeNumber: number }[]) => { id: number; seasonNumber: number; episodeNumber: number } | null;
  refreshHistory: () => void;
  removeFromHistory: (movieId: number, episodeId?: number) => void;
}

const WatchHistoryContext = createContext<WatchHistoryContextType | null>(null);

const API_BASE = (() => {
  if (typeof window !== "undefined" && window.location.port !== "5173") return "";
  return "http://localhost:3001";
})();

// localStorage key — kullanıcısız mod için de çalışsın
const LS_KEY = (userId: number | string) => `streamflix_history_${userId}`;
const GUEST_ID = 0;

function readLS(userId: number | string): WatchEntry[] {
  try {
    const raw = localStorage.getItem(LS_KEY(userId));
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
}

function writeLS(userId: number | string, entries: WatchEntry[]) {
  try {
    localStorage.setItem(LS_KEY(userId), JSON.stringify(entries.slice(0, 2000)));
  } catch {}
}

function makeKey(userId: number | string, movieId: number, episodeId?: number | null) {
  return episodeId ? `${userId}_${movieId}_${episodeId}` : `${userId}_${movieId}`;
}

export function WatchHistoryProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const userId = user?.id ?? GUEST_ID;
  const [history, setHistory] = useState<WatchEntry[]>(() => readLS(user?.id ?? GUEST_ID));
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingRef = useRef<Map<string, WatchEntry>>(new Map());
  const lastUserIdRef = useRef<number | string>(userId);

  // Kullanıcı değişince localStorage'dan yükle
  useEffect(() => {
    if (lastUserIdRef.current !== userId) {
      lastUserIdRef.current = userId;
      const local = readLS(userId);
      setHistory(local);
    }
  }, [userId]);

  // API'den yükle — sadece sunucu varsa ve kullanıcı giriş yapmışsa
  const fetchHistory = useCallback(async () => {
    const local = readLS(userId);
    setHistory(local);

    if (!user || userId === GUEST_ID) return;

    try {
      const res = await fetch(`${API_BASE}/api/watch-history/${userId}`, {
        signal: AbortSignal.timeout(3000)
      });
      if (res.ok) {
        const data: WatchEntry[] = await res.json();
        // API ve localStorage'ı merge et — daha yeni olan kazanır
        const merged = mergeHistories(local, data);
        setHistory(merged);
        writeLS(userId, merged);
      }
    } catch {
      // localStorage zaten yüklendi, sorun yok
    }
  }, [user, userId]);

  // İki history'yi merge et — aynı key için daha yenisi kazanır
  function mergeHistories(local: WatchEntry[], remote: WatchEntry[]): WatchEntry[] {
    const map = new Map<string, WatchEntry>();
    // Önce remote'u ekle
    remote.forEach(e => map.set(e.key, e));
    // Sonra local'i — eğer local daha yeniyse üzerine yaz
    local.forEach(e => {
      const existing = map.get(e.key);
      if (!existing || new Date(e.lastWatched) > new Date(existing.lastWatched)) {
        map.set(e.key, e);
      }
    });
    return Array.from(map.values())
      .sort((a, b) => new Date(b.lastWatched).getTime() - new Date(a.lastWatched).getTime());
  }

  useEffect(() => { fetchHistory(); }, [fetchHistory]);

  // API'ye toplu gönder — debounced
  const flushToAPI = useCallback(() => {
    if (!user || pendingRef.current.size === 0) return;
    const entries = Array.from(pendingRef.current.values());
    pendingRef.current.clear();
    entries.forEach(entry => {
      fetch(`${API_BASE}/api/watch-history`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(entry),
      }).catch(() => {});
    });
  }, [user]);

  // Progress kaydet
  const saveProgress = useCallback((data: Omit<WatchEntry, "key" | "userId" | "ip" | "device" | "lastWatched" | "firstWatched">) => {
    const now = new Date().toISOString();
    const key = makeKey(userId, data.movieId, data.episodeId);

    const newEntry: WatchEntry = {
      ...data,
      key,
      userId: userId as number,
      ip: "",
      device: navigator.userAgent.slice(0, 100),
      lastWatched: now,
      firstWatched: now, // Sonra güncellenecek
    };

    setHistory(prev => {
      const idx = prev.findIndex(h => h.key === key);
      let updated: WatchEntry[];

      if (idx >= 0) {
        const existing = prev[idx];
        const updated_entry = { ...newEntry, firstWatched: existing.firstWatched };
        updated = [...prev];
        updated[idx] = updated_entry;
        // pendingRef'e ekle
        pendingRef.current.set(key, updated_entry);
      } else {
        updated = [newEntry, ...prev];
        pendingRef.current.set(key, newEntry);
      }

      // localStorage'a hemen yaz
      writeLS(userId, updated);

      // API'ye debounced gönder
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(flushToAPI, 5000);

      return updated;
    });
  }, [userId, flushToAPI]);

  // İzlendi işaretle
  const markAsWatched = useCallback((
    movieId: number, movieTitle: string, movieType: "movie" | "series",
    episodeId?: number, episodeTitle?: string, seasonNumber?: number, episodeNumber?: number
  ) => {
    saveProgress({
      movieId, movieTitle, movieType,
      episodeId: episodeId ?? null,
      episodeTitle: episodeTitle ?? null,
      seasonNumber: seasonNumber ?? null,
      episodeNumber: episodeNumber ?? null,
      progress: 99999,
      duration: 100000,
      completed: true,
    });
  }, [saveProgress]);

  // İzlendi geri al
  const unmarkWatched = useCallback(async (movieId: number, episodeId?: number) => {
    setHistory(prev => {
      let updated: WatchEntry[];
      if (episodeId) {
        updated = prev.filter(h => !(h.movieId === movieId && h.episodeId === episodeId));
      } else {
        updated = prev.filter(h => h.movieId !== movieId);
      }
      writeLS(userId, updated);
      return updated;
    });

    // API'den sil
    if (user) {
      try {
        if (episodeId) {
          await fetch(`${API_BASE}/api/watch-history/${userId}/${movieId}/${episodeId}`, { method: "DELETE" });
        } else {
          await fetch(`${API_BASE}/api/watch-history/${userId}/${movieId}`, { method: "DELETE" });
        }
      } catch {}
    }
  }, [user, userId]);

  // Geçmişten kaldır
  const removeFromHistory = useCallback(async (movieId: number, episodeId?: number) => {
    setHistory(prev => {
      let updated: WatchEntry[];
      if (episodeId) {
        updated = prev.filter(h => !(h.movieId === movieId && h.episodeId === episodeId));
      } else {
        updated = prev.filter(h => h.movieId !== movieId);
      }
      writeLS(userId, updated);
      return updated;
    });

    if (user) {
      try {
        if (episodeId) {
          await fetch(`${API_BASE}/api/watch-history/${userId}/${movieId}/${episodeId}`, { method: "DELETE" });
        } else {
          await fetch(`${API_BASE}/api/watch-history/${userId}/${movieId}`, { method: "DELETE" });
        }
      } catch {}
    }
  }, [user, userId]);

  // Progress getir
  const getProgress = useCallback((movieId: number, episodeId?: number): WatchEntry | null => {
    const key = makeKey(userId, movieId, episodeId);
    return history.find(h => h.key === key) ?? null;
  }, [history, userId]);

  // İzlendi mi?
  const isWatched = useCallback((movieId: number, episodeId?: number): boolean => {
    const entry = getProgress(movieId, episodeId);
    if (!entry) return false;
    if (entry.completed) return true;
    if (entry.duration > 0) return (entry.progress / entry.duration) > 0.9;
    return false;
  }, [getProgress]);

  // Son izlenen bölüm
  const getLastEpisode = useCallback((movieId: number): WatchEntry | null => {
    const entries = history
      .filter(h => h.movieId === movieId && h.movieType === "series" && h.episodeId)
      .sort((a, b) => new Date(b.lastWatched).getTime() - new Date(a.lastWatched).getTime());
    return entries[0] ?? null;
  }, [history]);

  // Sonraki bölümü bul
  const getNextEpisode = useCallback((
    movieId: number,
    episodes: { id: number; seasonNumber: number; episodeNumber: number }[]
  ) => {
    if (episodes.length === 0) return null;

    const sorted = [...episodes].sort((a, b) =>
      a.seasonNumber !== b.seasonNumber
        ? a.seasonNumber - b.seasonNumber
        : a.episodeNumber - b.episodeNumber
    );

    const watched = history
      .filter(h => h.movieId === movieId && h.movieType === "series" && h.episodeId)
      .sort((a, b) => new Date(b.lastWatched).getTime() - new Date(a.lastWatched).getTime());

    if (watched.length === 0) return sorted[0];

    const lastEntry = watched[0];
    const lastPct = lastEntry.duration > 0 ? lastEntry.progress / lastEntry.duration : 0;

    if (lastPct >= 0.85) {
      // Bölüm bitti — sonrakine geç
      const idx = sorted.findIndex(e => e.id === lastEntry.episodeId);
      if (idx >= 0 && idx < sorted.length - 1) return sorted[idx + 1];
      return null;
    } else {
      // Devam eden bölüm
      return sorted.find(e => e.id === lastEntry.episodeId) ?? sorted[0];
    }
  }, [history]);

  return (
    <WatchHistoryContext.Provider value={{
      history,
      saveProgress,
      markAsWatched,
      unmarkWatched,
      getProgress,
      isWatched,
      getLastEpisode,
      getNextEpisode,
      refreshHistory: fetchHistory,
      removeFromHistory,
    }}>
      {children}
    </WatchHistoryContext.Provider>
  );
}

export function useWatchHistory() {
  const ctx = useContext(WatchHistoryContext);
  if (!ctx) throw new Error("useWatchHistory must be used within WatchHistoryProvider");
  return ctx;
}
