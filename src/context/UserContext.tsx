import { createContext, useContext, useState, useEffect, ReactNode } from "react";
import { apiGetPreferences, apiUpdatePreferences } from "../services/api";

interface UserContextType {
  watchlist: number[];
  liked: number[];
  disliked: number[];
  toggleWatchlist: (id: number) => void;
  toggleLike: (id: number) => void;
  toggleDislike: (id: number) => void;
  isInWatchlist: (id: number) => boolean;
  isLiked: (id: number) => boolean;
  isDisliked: (id: number) => boolean;
}

const UserContext = createContext<UserContextType | null>(null);
const STORAGE_KEY = "streamflix_user";

function loadLocal() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) return JSON.parse(stored);
  } catch {}
  return { watchlist: [], liked: [], disliked: [] };
}

export function UserProvider({ children }: { children: ReactNode }) {
  const [watchlist, setWatchlist] = useState<number[]>(() => loadLocal().watchlist ?? []);
  const [liked, setLiked] = useState<number[]>(() => loadLocal().liked ?? []);
  const [disliked, setDisliked] = useState<number[]>(() => loadLocal().disliked ?? []);
  const [useAPI, setUseAPI] = useState(true);

  // Sunucudan yükle
  useEffect(() => {
    apiGetPreferences()
      .then((data) => {
        if (data.watchlist) setWatchlist(data.watchlist);
        if (data.liked) setLiked(data.liked);
      })
      .catch(() => {
        setUseAPI(false);
      });
  }, []);

  // Değişince sunucuya kaydet
  const sync = (wl: number[], lk: number[]) => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ watchlist: wl, liked: lk, disliked }));
    if (useAPI) {
      apiUpdatePreferences({ watchlist: wl, liked: lk }).catch(() => setUseAPI(false));
    }
  };

  const toggleWatchlist = (id: number) => {
    setWatchlist((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      sync(next, liked);
      return next;
    });
  };

  const toggleLike = (id: number) => {
    setLiked((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      sync(watchlist, next);
      return next;
    });
    setDisliked((prev) => prev.filter((x) => x !== id));
  };

  const toggleDislike = (id: number) => {
    setDisliked((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]);
    setLiked((prev) => prev.filter((x) => x !== id));
  };

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ watchlist, liked, disliked }));
  }, [watchlist, liked, disliked]);

  return (
    <UserContext.Provider value={{
      watchlist, liked, disliked,
      toggleWatchlist, toggleLike, toggleDislike,
      isInWatchlist: (id) => watchlist.includes(id),
      isLiked: (id) => liked.includes(id),
      isDisliked: (id) => disliked.includes(id),
    }}>
      {children}
    </UserContext.Provider>
  );
}

export function useUser() {
  const ctx = useContext(UserContext);
  if (!ctx) throw new Error("useUser must be used within UserProvider");
  return ctx;
}
