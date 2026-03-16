import { useState, useEffect, useRef } from "react";
import { Search, X, Film, Tv, Star, Calendar, ChevronRight, AlertCircle, Key, Eye, EyeOff, Loader, Check } from "lucide-react";

const TMDB_BASE = "https://api.themoviedb.org/3";
const TMDB_IMAGE = "https://image.tmdb.org/t/p";

interface TMDBResult {
  id: number;
  title?: string;
  name?: string;
  overview: string;
  poster_path: string | null;
  backdrop_path: string | null;
  vote_average: number;
  release_date?: string;
  first_air_date?: string;
  media_type?: "movie" | "tv";
  genre_ids: number[];
}

interface TMDBDetails {
  id: number;
  title?: string;
  name?: string;
  overview: string;
  poster_path: string | null;
  backdrop_path: string | null;
  vote_average: number;
  release_date?: string;
  first_air_date?: string;
  runtime?: number;
  number_of_seasons?: number;
  genres: { id: number; name: string }[];
  content_ratings?: {
    results: { iso_3166_1: string; rating: string }[];
  };
  release_dates?: {
    results: { iso_3166_1: string; release_dates: { certification: string }[] }[];
  };
}

// TMDB genre id → Türkçe
const GENRE_MAP: Record<number, string> = {
  28: "Aksiyon",
  12: "Macera",
  16: "Animasyon",
  35: "Komedi",
  80: "Suç",
  99: "Belgesel",
  18: "Dram",
  10751: "Aile",
  14: "Fantastik",
  36: "Tarih",
  27: "Korku",
  10402: "Müzik",
  9648: "Gizem",
  10749: "Romantik",
  878: "Bilim Kurgu",
  10770: "TV Film",
  53: "Gerilim",
  10752: "Savaş",
  37: "Western",
  10759: "Aksiyon",
  10762: "Çocuk",
  10763: "Haber",
  10764: "Gerçeklik",
  10765: "Bilim Kurgu",
  10766: "Telenovela",
  10767: "Talk Show",
  10768: "Savaş",
};

const VALID_GENRES = [
  "Aksiyon", "Dram", "Komedi", "Gerilim", "Korku", "Bilim Kurgu",
  "Romantik", "Macera", "Suç", "Gizem", "Tarih", "Animasyon",
  "Belgesel", "Müzik", "Aile",
];

function mapGenres(ids: number[]): string[] {
  const mapped = ids.map((id) => GENRE_MAP[id]).filter(Boolean);
  const valid = mapped.filter((g) => VALID_GENRES.includes(g));
  return valid.length > 0 ? [...new Set(valid)] : ["Dram"];
}

function formatRuntime(minutes?: number): string {
  if (!minutes) return "";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}dk`;
  if (m === 0) return `${h}s`;
  return `${h}s ${m}dk`;
}

function getRating(details: TMDBDetails, type: "movie" | "tv"): string {
  try {
    if (type === "movie" && details.release_dates?.results) {
      const tr = details.release_dates.results.find((r) => r.iso_3166_1 === "TR");
      const us = details.release_dates.results.find((r) => r.iso_3166_1 === "US");
      const source = tr || us;
      if (source) {
        const cert = source.release_dates.find((d) => d.certification)?.certification;
        if (cert) {
          if (cert === "G" || cert === "PG" || Number(cert) <= 7) return "7+";
          if (cert === "PG-13" || Number(cert) <= 13) return "13+";
          if (Number(cert) <= 16) return "16+";
          return "18+";
        }
      }
    }
    if (type === "tv" && details.content_ratings?.results) {
      const tr = details.content_ratings.results.find((r) => r.iso_3166_1 === "TR");
      const us = details.content_ratings.results.find((r) => r.iso_3166_1 === "US");
      const cert = (tr || us)?.rating;
      if (cert) {
        if (["TV-Y", "TV-Y7", "TV-G"].includes(cert)) return "7+";
        if (["TV-PG", "TV-14"].includes(cert)) return "13+";
        if (cert === "TV-MA") return "18+";
      }
    }
  } catch { /* ignore */ }
  return "13+";
}

export interface TMDBFilledData {
  title: string;
  description: string;
  genre: string[];
  year: number;
  rating: string;
  score: number;
  duration: string;
  thumbnail: string;
  backdrop: string;
  seasons?: number;
  type: "movie" | "series";
}

interface TMDBSearchProps {
  apiKey: string;
  onFill: (data: TMDBFilledData) => void;
  onApiKeyChange: (key: string) => void;
}

export function TMDBSearch({ apiKey, onFill, onApiKeyChange }: TMDBSearchProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<TMDBResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [keyInput, setKeyInput] = useState(apiKey);
  const [keyValid, setKeyValid] = useState<boolean | null>(null);
  const [validating, setValidating] = useState(false);
  const [filledId, setFilledId] = useState<number | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Load saved key
  useEffect(() => {
    const saved = localStorage.getItem("tmdb_api_key");
    if (saved) {
      setKeyInput(saved);
      onApiKeyChange(saved);
      setKeyValid(true);
    }
  }, []);

  const validateKey = async (key: string) => {
    if (!key.trim()) return;
    setValidating(true);
    setError("");
    try {
      const res = await fetch(`${TMDB_BASE}/configuration?api_key=${key.trim()}`);
      if (res.ok) {
        localStorage.setItem("tmdb_api_key", key.trim());
        onApiKeyChange(key.trim());
        setKeyValid(true);
        setError("");
      } else {
        setKeyValid(false);
        setError("Geçersiz API anahtarı. TMDB hesabınızdan aldığınız anahtarı girin.");
      }
    } catch {
      setKeyValid(false);
      setError("Bağlantı hatası. İnternet bağlantınızı kontrol edin.");
    } finally {
      setValidating(false);
    }
  };

  const search = async (q: string, key: string) => {
    if (!q.trim() || !key) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch(
        `${TMDB_BASE}/search/multi?api_key=${key}&query=${encodeURIComponent(q)}&language=tr-TR&include_adult=false`
      );
      if (!res.ok) throw new Error("API hatası");
      const data = await res.json();
      const filtered = (data.results || []).filter(
        (r: TMDBResult) => r.media_type === "movie" || r.media_type === "tv"
      ).slice(0, 8);
      setResults(filtered);
    } catch {
      setError("Arama sırasında hata oluştu.");
      setResults([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!apiKey || !query.trim()) {
      setResults([]);
      return;
    }
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => search(query, apiKey), 500);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query, apiKey]);

  const fetchDetails = async (result: TMDBResult) => {
    if (!apiKey) return;
    const type = result.media_type === "tv" ? "tv" : "movie";
    setLoadingDetail(result.id);
    try {
      const appendix =
        type === "movie"
          ? "release_dates"
          : "content_ratings";
      const res = await fetch(
        `${TMDB_BASE}/${type}/${result.id}?api_key=${apiKey}&language=tr-TR&append_to_response=${appendix}`
      );
      if (!res.ok) throw new Error();
      const details: TMDBDetails = await res.json();

      const title = details.title || details.name || "";
      const year = new Date(details.release_date || details.first_air_date || "2000").getFullYear();
      const genres = mapGenres(details.genres.map((g) => g.id));
      const score = Math.round(details.vote_average * 10) / 10;
      const thumbnail = details.poster_path
        ? `${TMDB_IMAGE}/w500${details.poster_path}`
        : "";
      const backdrop = details.backdrop_path
        ? `${TMDB_IMAGE}/original${details.backdrop_path}`
        : "";
      const rating = getRating(details, type);

      const filled: TMDBFilledData = {
        title,
        description: details.overview || "",
        genre: genres,
        year,
        rating,
        score,
        thumbnail,
        backdrop,
        type: type === "tv" ? "series" : "movie",
        duration: type === "movie" ? formatRuntime(details.runtime) : "",
        seasons: type === "tv" ? details.number_of_seasons : undefined,
      };

      onFill(filled);
      setFilledId(result.id);
      setQuery("");
      setResults([]);
      setTimeout(() => setFilledId(null), 2000);
    } catch {
      setError("Detay bilgisi alınamadı.");
    } finally {
      setLoadingDetail(null);
    }
  };

  const isKeySet = keyValid === true && apiKey;

  return (
    <div className="bg-gradient-to-br from-blue-950/40 to-indigo-950/40 border border-blue-800/40 rounded-2xl overflow-hidden">
      {/* Header */}
      <div className="flex items-center gap-3 px-5 py-4 border-b border-blue-800/30">
        <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center flex-shrink-0">
          <img
            src="https://www.themoviedb.org/assets/2/v4/logos/v2/blue_short-8e7b30f73a4020692ccca9c88bafe5dcb6f8a62a4c6bc55cd9ba82bb2cd95f6c.svg"
            alt="TMDB"
            className="w-5 h-auto"
            onError={(e) => { e.currentTarget.style.display = "none"; }}
          />
        </div>
        <div>
          <h3 className="text-white text-sm font-bold">TMDB Otomatik Doldur</h3>
          <p className="text-blue-300/70 text-xs">Film/dizi bilgilerini otomatik çek</p>
        </div>
        {isKeySet && (
          <div className="ml-auto flex items-center gap-1.5 bg-green-500/10 border border-green-500/30 rounded-lg px-2.5 py-1">
            <Check size={11} className="text-green-400" />
            <span className="text-green-400 text-xs font-medium">Bağlı</span>
          </div>
        )}
      </div>

      <div className="p-5 space-y-4">
        {/* API Key */}
        <div>
          <label className="text-xs font-semibold text-blue-300 mb-2 flex items-center gap-1.5">
            <Key size={11} />
            TMDB API Anahtarı
            <a
              href="https://www.themoviedb.org/settings/api"
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-400 hover:text-blue-300 underline ml-1"
            >
              (Almak için tıklayın)
            </a>
          </label>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <input
                type={showKey ? "text" : "password"}
                placeholder="API anahtarınızı girin..."
                value={keyInput}
                onChange={(e) => {
                  setKeyInput(e.target.value);
                  setKeyValid(null);
                }}
                className={`w-full bg-zinc-900 border text-white placeholder-gray-600 rounded-xl px-3 py-2.5 text-xs outline-none transition-colors pr-10 ${
                  keyValid === true
                    ? "border-green-500"
                    : keyValid === false
                    ? "border-red-500"
                    : "border-zinc-700 focus:border-blue-500"
                }`}
              />
              <button
                type="button"
                onClick={() => setShowKey(!showKey)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300"
              >
                {showKey ? <EyeOff size={13} /> : <Eye size={13} />}
              </button>
            </div>
            <button
              onClick={() => validateKey(keyInput)}
              disabled={validating || !keyInput.trim()}
              className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-zinc-700 disabled:text-zinc-500 text-white text-xs font-semibold transition-all whitespace-nowrap flex items-center gap-1.5"
            >
              {validating ? <Loader size={12} className="animate-spin" /> : <Check size={12} />}
              {validating ? "..." : "Doğrula"}
            </button>
          </div>
          {keyValid === false && (
            <p className="text-red-400 text-xs mt-1.5 flex items-center gap-1">
              <AlertCircle size={11} /> {error}
            </p>
          )}
          {keyValid === true && (
            <p className="text-green-400 text-xs mt-1.5 flex items-center gap-1">
              <Check size={11} /> API anahtarı geçerli — arama yapabilirsiniz
            </p>
          )}
          {keyValid === null && !keyInput && (
            <p className="text-zinc-500 text-xs mt-1.5">
              💡 TMDB'ye ücretsiz kayıt olup API anahtarı alabilirsiniz.
            </p>
          )}
        </div>

        {/* Search */}
        {isKeySet && (
          <div className="relative">
            <label className="text-xs font-semibold text-blue-300 mb-2 flex items-center gap-1.5">
              <Search size={11} />
              Film / Dizi Ara
            </label>
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
              <input
                type="text"
                placeholder="Film veya dizi adı yazın..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="w-full bg-zinc-900 border border-zinc-700 focus:border-blue-500 text-white placeholder-gray-600 rounded-xl pl-9 pr-10 py-2.5 text-sm outline-none transition-colors"
              />
              {loading && (
                <Loader size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-blue-400 animate-spin" />
              )}
              {query && !loading && (
                <button
                  onClick={() => { setQuery(""); setResults([]); }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            {/* Results */}
            {results.length > 0 && (
              <div className="mt-2 bg-zinc-900 border border-zinc-700 rounded-xl overflow-hidden shadow-2xl">
                {results.map((r) => {
                  const isMovie = r.media_type === "movie";
                  const title = r.title || r.name || "";
                  const year = new Date(r.release_date || r.first_air_date || "").getFullYear();
                  const isFilling = loadingDetail === r.id;
                  const isFilled = filledId === r.id;

                  return (
                    <button
                      key={r.id}
                      onClick={() => fetchDetails(r)}
                      disabled={isFilling}
                      className="w-full flex items-center gap-3 px-4 py-3 hover:bg-zinc-800 transition-colors border-b border-zinc-800 last:border-0 text-left disabled:opacity-70"
                    >
                      {/* Poster */}
                      <div className="w-10 h-14 rounded-lg overflow-hidden flex-shrink-0 bg-zinc-800">
                        {r.poster_path ? (
                          <img
                            src={`${TMDB_IMAGE}/w92${r.poster_path}`}
                            alt={title}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-zinc-600">
                            {isMovie ? <Film size={16} /> : <Tv size={16} />}
                          </div>
                        )}
                      </div>

                      {/* Info */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded flex-shrink-0 ${
                              isMovie
                                ? "bg-blue-500/20 text-blue-400"
                                : "bg-purple-500/20 text-purple-400"
                            }`}
                          >
                            {isMovie ? "FİLM" : "DİZİ"}
                          </span>
                          <span className="text-white text-sm font-semibold truncate">{title}</span>
                        </div>
                        <div className="flex items-center gap-3 mt-1">
                          {year > 1900 && (
                            <span className="text-zinc-400 text-xs flex items-center gap-1">
                              <Calendar size={10} /> {year}
                            </span>
                          )}
                          <span className="text-yellow-400 text-xs flex items-center gap-1">
                            <Star size={10} /> {r.vote_average.toFixed(1)}
                          </span>
                        </div>
                        {r.overview && (
                          <p className="text-zinc-500 text-xs mt-1 line-clamp-1">{r.overview}</p>
                        )}
                      </div>

                      {/* Action */}
                      <div className="flex-shrink-0">
                        {isFilling ? (
                          <Loader size={16} className="text-blue-400 animate-spin" />
                        ) : isFilled ? (
                          <Check size={16} className="text-green-400" />
                        ) : (
                          <ChevronRight size={16} className="text-zinc-500" />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {query.trim() && !loading && results.length === 0 && (
              <div className="mt-2 bg-zinc-900 border border-zinc-700 rounded-xl p-4 text-center">
                <p className="text-zinc-500 text-sm">"{query}" için sonuç bulunamadı</p>
              </div>
            )}
          </div>
        )}

        {/* Info note */}
        {isKeySet && (
          <div className="bg-blue-500/5 border border-blue-500/20 rounded-xl p-3">
            <p className="text-blue-300/70 text-xs leading-relaxed">
              💡 <strong className="text-blue-300">Nasıl kullanılır:</strong> Arama kutusuna film/dizi adını yazın, 
              listeden istediğinize tıklayın. Başlık, açıklama, tür, puan, kapak görseli gibi tüm bilgiler 
              <strong className="text-blue-300"> otomatik olarak doldurulur</strong>. Sadece video linkini eklemeniz yeterli!
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
