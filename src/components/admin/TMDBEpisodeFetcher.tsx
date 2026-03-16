import { useState, useEffect } from "react";
import {
  Search, Loader, Check, ChevronRight, Tv, Star, Calendar,
  X, Download, CheckSquare, Square, AlertCircle, RefreshCw, Eye, EyeOff
} from "lucide-react";

const TMDB_BASE = "https://api.themoviedb.org/3";
const TMDB_IMAGE = "https://image.tmdb.org/t/p";

interface TMDBSeries {
  id: number;
  name: string;
  poster_path: string | null;
  first_air_date: string;
  vote_average: number;
  overview: string;
  number_of_seasons: number;
}

interface TMDBEpisode {
  id: number;
  episode_number: number;
  name: string;
  overview: string;
  runtime: number | null;
  still_path: string | null;
  air_date: string;
  vote_average: number;
}

interface TMDBSeason {
  season_number: number;
  episode_count: number;
  episodes: TMDBEpisode[];
}

export interface FetchedEpisode {
  seasonNumber: number;
  episodeNumber: number;
  title: string;
  description: string;
  duration: string;
  thumbnail: string;
  tmdbId: number;
}

interface Props {
  seriesTitle: string;
  maxSeasons: number;
  existingEpisodeIds: string[]; // "S1E2" formatında
  onImport: (episodes: FetchedEpisode[]) => void;
  onClose: () => void;
}

function formatRuntime(min: number | null): string {
  if (!min) return "";
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h === 0) return `${m}dk`;
  if (m === 0) return `${h}s`;
  return `${h}s ${m}dk`;
}

export function TMDBEpisodeFetcher({ seriesTitle, maxSeasons, existingEpisodeIds, onImport, onClose }: Props) {
  const [apiKey, setApiKey] = useState(() => localStorage.getItem("tmdb_api_key") || "");
  const [keyInput, setKeyInput] = useState(() => localStorage.getItem("tmdb_api_key") || "");
  const [keyValid, setKeyValid] = useState<boolean | null>(() => !!localStorage.getItem("tmdb_api_key"));
  const [validating, setValidating] = useState(false);
  const [showKey, setShowKey] = useState(false);

  const [query, setQuery] = useState(seriesTitle || "");
  const [searchResults, setSearchResults] = useState<TMDBSeries[]>([]);
  const [searching, setSearching] = useState(false);
  const [selectedSeries, setSelectedSeries] = useState<TMDBSeries | null>(null);

  const [selectedSeason, setSelectedSeason] = useState(1);
  const [seasonData, setSeasonData] = useState<TMDBSeason | null>(null);
  const [loadingSeason, setLoadingSeason] = useState(false);

  const [selectedEps, setSelectedEps] = useState<Set<string>>(new Set());
  const [importing, setImporting] = useState(false);
  const [step, setStep] = useState<"key" | "search" | "episodes">(
    localStorage.getItem("tmdb_api_key") ? "search" : "key"
  );

  // Auto search with series title
  useEffect(() => {
    if (seriesTitle && apiKey && keyValid) {
      handleSearch(seriesTitle);
    }
  }, []);

  const validateKey = async (key: string) => {
    if (!key.trim()) return;
    setValidating(true);
    try {
      const res = await fetch(`${TMDB_BASE}/configuration?api_key=${key.trim()}`);
      if (res.ok) {
        localStorage.setItem("tmdb_api_key", key.trim());
        setApiKey(key.trim());
        setKeyValid(true);
        setStep("search");
      } else {
        setKeyValid(false);
      }
    } catch {
      setKeyValid(false);
    } finally {
      setValidating(false);
    }
  };

  const handleSearch = async (q: string) => {
    if (!q.trim() || !apiKey) return;
    setSearching(true);
    try {
      const res = await fetch(
        `${TMDB_BASE}/search/tv?api_key=${apiKey}&query=${encodeURIComponent(q)}&language=tr-TR`
      );
      const data = await res.json();
      setSearchResults((data.results || []).slice(0, 6));
      setStep("search");
    } catch {
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  };

  const selectSeries = async (series: TMDBSeries) => {
    setSelectedSeries(series);
    setStep("episodes");
    setSelectedSeason(1);
    await loadSeason(series.id, 1);
  };

  const loadSeason = async (seriesId: number, season: number) => {
    setLoadingSeason(true);
    setSeasonData(null);
    setSelectedEps(new Set());
    try {
      const res = await fetch(
        `${TMDB_BASE}/tv/${seriesId}/season/${season}?api_key=${apiKey}&language=tr-TR`
      );
      const data = await res.json();
      setSeasonData(data);
    } catch {
      setSeasonData(null);
    } finally {
      setLoadingSeason(false);
    }
  };

  const handleSeasonChange = (season: number) => {
    setSelectedSeason(season);
    if (selectedSeries) {
      loadSeason(selectedSeries.id, season);
    }
  };

  const toggleEp = (key: string) => {
    setSelectedEps(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const selectAll = () => {
    if (!seasonData) return;
    const all = new Set(
      seasonData.episodes
        .filter(ep => !existingEpisodeIds.includes(`S${selectedSeason}E${ep.episode_number}`))
        .map(ep => `S${selectedSeason}E${ep.episode_number}`)
    );
    setSelectedEps(all);
  };

  const deselectAll = () => setSelectedEps(new Set());

  const handleImport = async () => {
    if (!seasonData || selectedEps.size === 0) return;
    setImporting(true);

    const toImport: FetchedEpisode[] = [];

    // Group by season
    const seasonGroups = new Map<number, number[]>();
    selectedEps.forEach(key => {
      const match = key.match(/S(\d+)E(\d+)/);
      if (match) {
        const s = parseInt(match[1]);
        const e = parseInt(match[2]);
        if (!seasonGroups.has(s)) seasonGroups.set(s, []);
        seasonGroups.get(s)!.push(e);
      }
    });

    // For current season data
    if (seasonData) {
      const epNums = seasonGroups.get(selectedSeason) || [];
      for (const epNum of epNums) {
        const ep = seasonData.episodes.find(e => e.episode_number === epNum);
        if (ep) {
          toImport.push({
            seasonNumber: selectedSeason,
            episodeNumber: ep.episode_number,
            title: ep.name || `Bölüm ${ep.episode_number}`,
            description: ep.overview || "",
            duration: formatRuntime(ep.runtime),
            thumbnail: ep.still_path ? `${TMDB_IMAGE}/w300${ep.still_path}` : "",
            tmdbId: ep.id,
          });
        }
      }
    }

    setImporting(false);
    onImport(toImport);
  };

  const seasonOptions = Array.from({ length: maxSeasons }, (_, i) => i + 1);

  return (
    <div
      className="fixed inset-0 z-[400] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
      onClick={e => e.target === e.currentTarget && onClose()}
    >
      <div className="w-full max-w-2xl bg-[#0f0f1a] rounded-2xl border border-purple-800/30 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-purple-800/30 bg-gradient-to-r from-purple-900/30 to-blue-900/30 flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-blue-600 rounded-xl flex items-center justify-center">
              <img
                src="https://www.themoviedb.org/assets/2/v4/logos/v2/blue_short-8e7b30f73a4020692ccca9c88bafe5dcb6f8a62a4c6bc55cd9ba82bb2cd95f6c.svg"
                alt="TMDB"
                className="w-6 h-auto"
                onError={e => { e.currentTarget.style.display = "none"; }}
              />
            </div>
            <div>
              <h2 className="text-white font-bold text-sm">TMDB'den Bölüm İçe Aktar</h2>
              <p className="text-purple-300/60 text-xs">Bölüm bilgilerini otomatik çek</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-full bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white transition-all"
          >
            <X size={16} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">
          {/* STEP: API KEY */}
          {step === "key" && (
            <div className="p-6 space-y-4">
              <div className="bg-blue-500/10 border border-blue-500/20 rounded-xl p-4">
                <p className="text-blue-300 text-sm font-semibold mb-1">🔑 TMDB API Anahtarı Gerekli</p>
                <p className="text-blue-200/60 text-xs">
                  <a href="https://www.themoviedb.org/settings/api" target="_blank" rel="noopener noreferrer" className="underline text-blue-400">themoviedb.org</a>'dan ücretsiz API anahtarı alın.
                </p>
              </div>
              <div>
                <label className="text-xs font-semibold text-purple-300 mb-2 block">API Anahtarı (v3)</label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <input
                      type={showKey ? "text" : "password"}
                      placeholder="API anahtarınızı girin..."
                      value={keyInput}
                      onChange={e => { setKeyInput(e.target.value); setKeyValid(null); }}
                      className={`w-full bg-zinc-900 border text-white placeholder-gray-600 rounded-xl px-3 py-2.5 text-sm outline-none transition-colors pr-10 ${
                        keyValid === true ? "border-green-500" : keyValid === false ? "border-red-500" : "border-zinc-700 focus:border-blue-500"
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowKey(!showKey)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300"
                    >
                      {showKey ? <EyeOff size={14} /> : <Eye size={14} />}
                    </button>
                  </div>
                  <button
                    onClick={() => validateKey(keyInput)}
                    disabled={validating || !keyInput.trim()}
                    className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-zinc-700 disabled:text-zinc-500 text-white text-sm font-semibold transition-all flex items-center gap-2"
                  >
                    {validating ? <Loader size={14} className="animate-spin" /> : <Check size={14} />}
                    {validating ? "..." : "Doğrula"}
                  </button>
                </div>
                {keyValid === false && (
                  <p className="text-red-400 text-xs mt-1.5 flex items-center gap-1">
                    <AlertCircle size={11} /> Geçersiz API anahtarı
                  </p>
                )}
              </div>
            </div>
          )}

          {/* STEP: SEARCH */}
          {step === "search" && (
            <div className="p-6 space-y-4">
              <div>
                <label className="text-xs font-semibold text-purple-300 mb-2 block flex items-center gap-1.5">
                  <Search size={11} /> Dizi Ara
                </label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
                    <input
                      type="text"
                      placeholder="Dizi adı yazın..."
                      value={query}
                      onChange={e => setQuery(e.target.value)}
                      onKeyDown={e => e.key === "Enter" && handleSearch(query)}
                      className="w-full bg-zinc-900 border border-zinc-700 focus:border-purple-500 text-white placeholder-gray-600 rounded-xl pl-9 pr-4 py-2.5 text-sm outline-none transition-colors"
                    />
                  </div>
                  <button
                    onClick={() => handleSearch(query)}
                    disabled={searching || !query.trim()}
                    className="px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:bg-zinc-700 text-white text-sm font-semibold transition-all flex items-center gap-2"
                  >
                    {searching ? <Loader size={14} className="animate-spin" /> : <Search size={14} />}
                    Ara
                  </button>
                </div>
              </div>

              {searchResults.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs text-zinc-500">{searchResults.length} sonuç bulundu</p>
                  {searchResults.map(series => (
                    <button
                      key={series.id}
                      onClick={() => selectSeries(series)}
                      className="w-full flex items-center gap-3 p-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 hover:border-purple-700/50 transition-all text-left group"
                    >
                      <div className="w-12 h-16 rounded-lg overflow-hidden flex-shrink-0 bg-zinc-800">
                        {series.poster_path ? (
                          <img
                            src={`${TMDB_IMAGE}/w92${series.poster_path}`}
                            alt={series.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-zinc-600">
                            <Tv size={20} />
                          </div>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-white font-semibold text-sm truncate">{series.name}</p>
                        <div className="flex items-center gap-3 mt-1">
                          <span className="text-zinc-400 text-xs flex items-center gap-1">
                            <Calendar size={10} />
                            {series.first_air_date ? new Date(series.first_air_date).getFullYear() : "?"}
                          </span>
                          <span className="text-yellow-400 text-xs flex items-center gap-1">
                            <Star size={10} /> {series.vote_average.toFixed(1)}
                          </span>
                          <span className="text-purple-400 text-xs">
                            {series.number_of_seasons} Sezon
                          </span>
                        </div>
                        {series.overview && (
                          <p className="text-zinc-500 text-xs mt-1 line-clamp-1">{series.overview}</p>
                        )}
                      </div>
                      <ChevronRight size={16} className="text-zinc-600 group-hover:text-purple-400 flex-shrink-0 transition-colors" />
                    </button>
                  ))}
                </div>
              )}

              {query && !searching && searchResults.length === 0 && (
                <div className="text-center py-8">
                  <AlertCircle size={32} className="text-zinc-600 mx-auto mb-2" />
                  <p className="text-zinc-500 text-sm">"{query}" için sonuç bulunamadı</p>
                </div>
              )}
            </div>
          )}

          {/* STEP: EPISODES */}
          {step === "episodes" && selectedSeries && (
            <div className="p-6 space-y-4">
              {/* Series Info */}
              <div className="flex items-center gap-3 p-3 bg-purple-500/10 border border-purple-500/20 rounded-xl">
                <div className="w-10 h-14 rounded-lg overflow-hidden flex-shrink-0 bg-zinc-800">
                  {selectedSeries.poster_path ? (
                    <img
                      src={`${TMDB_IMAGE}/w92${selectedSeries.poster_path}`}
                      alt={selectedSeries.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-zinc-600">
                      <Tv size={16} />
                    </div>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-white font-semibold text-sm truncate">{selectedSeries.name}</p>
                  <p className="text-purple-300 text-xs">{selectedSeries.number_of_seasons} Sezon</p>
                </div>
                <button
                  onClick={() => { setStep("search"); setSelectedSeries(null); setSeasonData(null); }}
                  className="text-xs text-zinc-500 hover:text-zinc-300 flex items-center gap-1 transition-colors"
                >
                  <RefreshCw size={11} /> Değiştir
                </button>
              </div>

              {/* Season Selector */}
              <div>
                <label className="text-xs font-semibold text-purple-300 mb-2 block">Sezon Seç</label>
                <div className="flex flex-wrap gap-2">
                  {seasonOptions.map(s => (
                    <button
                      key={s}
                      onClick={() => handleSeasonChange(s)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                        selectedSeason === s
                          ? "bg-purple-600 text-white"
                          : "bg-zinc-800 text-zinc-400 hover:bg-zinc-700 hover:text-white"
                      }`}
                    >
                      Sezon {s}
                    </button>
                  ))}
                </div>
              </div>

              {/* Episodes List */}
              {loadingSeason ? (
                <div className="flex items-center justify-center py-12">
                  <Loader size={28} className="text-purple-400 animate-spin" />
                </div>
              ) : seasonData && seasonData.episodes?.length > 0 ? (
                <>
                  {/* Select All / None */}
                  <div className="flex items-center justify-between">
                    <p className="text-xs text-zinc-400">
                      {seasonData.episodes.length} bölüm • <span className="text-purple-300">{selectedEps.size} seçili</span>
                    </p>
                    <div className="flex gap-2">
                      <button
                        onClick={selectAll}
                        className="text-xs text-purple-400 hover:text-purple-300 flex items-center gap-1 transition-colors"
                      >
                        <CheckSquare size={11} /> Tümünü Seç
                      </button>
                      {selectedEps.size > 0 && (
                        <button
                          onClick={deselectAll}
                          className="text-xs text-zinc-500 hover:text-zinc-300 flex items-center gap-1 transition-colors"
                        >
                          <Square size={11} /> Temizle
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                    {seasonData.episodes.map(ep => {
                      const key = `S${selectedSeason}E${ep.episode_number}`;
                      const alreadyExists = existingEpisodeIds.includes(key);
                      const isSelected = selectedEps.has(key);

                      return (
                        <button
                          key={ep.id}
                          onClick={() => !alreadyExists && toggleEp(key)}
                          disabled={alreadyExists}
                          className={`w-full flex items-center gap-3 p-3 rounded-xl border transition-all text-left ${
                            alreadyExists
                              ? "bg-zinc-900/50 border-zinc-800 opacity-50 cursor-not-allowed"
                              : isSelected
                              ? "bg-purple-600/20 border-purple-600/50"
                              : "bg-zinc-900 border-zinc-800 hover:border-zinc-700"
                          }`}
                        >
                          {/* Thumbnail */}
                          <div className="w-20 h-12 rounded-lg overflow-hidden flex-shrink-0 bg-zinc-800">
                            {ep.still_path ? (
                              <img
                                src={`${TMDB_IMAGE}/w300${ep.still_path}`}
                                alt={ep.name}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-zinc-600 text-xs font-bold">
                                {ep.episode_number}
                              </div>
                            )}
                          </div>

                          {/* Info */}
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-zinc-500 text-xs font-mono flex-shrink-0">
                                B{ep.episode_number}
                              </span>
                              <span className="text-white text-sm font-semibold truncate">{ep.name}</span>
                            </div>
                            <div className="flex items-center gap-3 mt-0.5">
                              {ep.runtime && (
                                <span className="text-zinc-500 text-xs">{formatRuntime(ep.runtime)}</span>
                              )}
                              {ep.air_date && (
                                <span className="text-zinc-600 text-xs">{ep.air_date}</span>
                              )}
                              {alreadyExists && (
                                <span className="text-green-400 text-xs font-medium">✓ Zaten mevcut</span>
                              )}
                            </div>
                            {ep.overview && (
                              <p className="text-zinc-500 text-xs mt-1 line-clamp-1">{ep.overview}</p>
                            )}
                          </div>

                          {/* Checkbox */}
                          <div className="flex-shrink-0">
                            {alreadyExists ? (
                              <Check size={16} className="text-green-500" />
                            ) : isSelected ? (
                              <CheckSquare size={16} className="text-purple-400" />
                            ) : (
                              <Square size={16} className="text-zinc-600" />
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </>
              ) : (
                <div className="text-center py-8">
                  <AlertCircle size={32} className="text-zinc-600 mx-auto mb-2" />
                  <p className="text-zinc-500 text-sm">Bu sezon için bölüm bulunamadı</p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        {step === "episodes" && (
          <div className="px-6 py-4 border-t border-purple-800/30 flex items-center justify-between flex-shrink-0 bg-zinc-950/50">
            <p className="text-zinc-500 text-xs">
              {selectedEps.size > 0
                ? `${selectedEps.size} bölüm içe aktarılacak`
                : "İçe aktarılacak bölüm seçin"}
            </p>
            <div className="flex gap-2">
              <button
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white text-sm font-medium transition-all"
              >
                İptal
              </button>
              <button
                onClick={handleImport}
                disabled={selectedEps.size === 0 || importing}
                className="px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:bg-zinc-700 disabled:text-zinc-500 text-white text-sm font-semibold transition-all flex items-center gap-2"
              >
                {importing ? (
                  <Loader size={14} className="animate-spin" />
                ) : (
                  <Download size={14} />
                )}
                {importing ? "İçe Aktarılıyor..." : `${selectedEps.size} Bölümü İçe Aktar`}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
