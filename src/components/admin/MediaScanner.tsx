import { useState, useRef, useEffect } from "react";
import {
  FolderOpen, X, CheckCircle, XCircle, Loader2,
  Film, Tv, HardDrive, Download, Eye, FolderSearch, Sparkles,
  Star, FileVideo, Layers, ChevronRight, Server,
  ChevronDown, Home, FolderPlus,
} from "lucide-react";
import {
  ScannedMedia, searchTMDB, getTMDBDetails,
  tmdbToMovie, parseFileName, isVideoFile, formatSize,
} from "../../services/mediaScanner";
import { Movie } from "../../data/movies";
import { API_BASE, apiGetMovies, apiBatchMovies } from "../../services/api";

interface MediaScannerProps {
  onClose: () => void;
  initialPath?: string;
}

const TMDB_KEY = "tmdb_api_key";

// ─── Server API ──────────────────────────────────────────────────────────────

async function serverListDir(dirPath: string): Promise<{ name: string; isDir: boolean; size?: number; path: string }[]> {
  const res = await fetch(`${API_BASE}/api/fs/list?path=${encodeURIComponent(dirPath)}`);
  if (!res.ok) throw new Error("Klasör listelenemedi");
  return res.json();
}

async function serverScanDir(dirPath: string): Promise<{ name: string; path: string; size: number; relativePath: string }[]> {
  const res = await fetch(`${API_BASE}/api/fs/scan?path=${encodeURIComponent(dirPath)}`);
  if (!res.ok) throw new Error("Tarama başarısız");
  return res.json();
}

async function serverGetRoots(): Promise<{ name: string; path: string }[]> {
  const res = await fetch(`${API_BASE}/api/fs/roots`);
  if (!res.ok) throw new Error("Kök dizinler alınamadı");
  return res.json();
}

// ─── Klasör Seçici Bileşeni ──────────────────────────────────────────────────

interface FolderPickerProps {
  onSelect: (path: string) => void;
  onClose: () => void;
}

function FolderPicker({ onSelect, onClose }: FolderPickerProps) {
  const [currentPath, setCurrentPath] = useState("");
  const [items, setItems] = useState<{ name: string; isDir: boolean; size?: number; path: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [history, setHistory] = useState<string[]>([]);

  const loadDir = async (path: string) => {
    setLoading(true);
    setError("");
    try {
      if (!path) {
        const roots = await serverGetRoots();
        setItems(roots.map(r => ({ name: r.name, isDir: true, path: r.path })));
        setCurrentPath("");
      } else {
        const list = await serverListDir(path);
        setItems(list.filter(i => i.isDir));
        setCurrentPath(path);
      }
    } catch (e: any) {
      setError(e?.message || "Hata");
    }
    setLoading(false);
  };

  useEffect(() => { loadDir(""); }, []);

  const navigate = (path: string) => {
    setHistory(prev => [...prev, currentPath]);
    loadDir(path);
  };

  const goBack = () => {
    const prev = history[history.length - 1] ?? "";
    setHistory(h => h.slice(0, -1));
    loadDir(prev);
  };

  const pathParts = currentPath ? currentPath.replace(/\\/g, "/").split("/").filter(Boolean) : [];

  return (
    <div className="fixed inset-0 z-[500] flex items-center justify-center p-8"
      style={{ background: "rgba(0,0,0,0.85)" }} onClick={onClose}>
      <div className="rounded-2xl border overflow-hidden w-full max-w-lg"
        style={{ background: "#0d0d18", borderColor: "rgba(255,255,255,0.1)" }}
        onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 py-4 border-b" style={{ borderColor: "rgba(255,255,255,0.08)" }}>
          <div className="flex items-center gap-2">
            <Server size={16} className="text-purple-400" />
            <span className="text-white font-semibold text-sm">Sunucu Klasörü Seç</span>
          </div>
          <button onClick={onClose} className="text-gray-500 hover:text-white transition-colors"><X size={18} /></button>
        </div>
        <div className="flex items-center gap-1 px-4 py-2 border-b flex-wrap" style={{ borderColor: "rgba(255,255,255,0.06)", background: "rgba(0,0,0,0.3)" }}>
          <button onClick={() => { setHistory([]); loadDir(""); }}
            className="text-purple-400 hover:text-purple-300 transition-colors p-1 rounded"><Home size={13} /></button>
          {pathParts.map((part, i) => {
            const fullPath = pathParts.slice(0, i + 1).join("/");
            return (
              <div key={i} className="flex items-center gap-1">
                <ChevronDown size={11} className="text-gray-600 rotate-[-90deg]" />
                <button onClick={() => { setHistory(prev => [...prev, currentPath]); loadDir(fullPath); }}
                  className="text-gray-400 hover:text-white text-xs transition-colors px-1 py-0.5 rounded hover:bg-white/5">
                  {part}
                </button>
              </div>
            );
          })}
        </div>
        <div className="overflow-y-auto" style={{ maxHeight: "350px" }}>
          {loading ? (
            <div className="flex items-center justify-center py-12"><Loader2 size={20} className="text-purple-400 animate-spin" /></div>
          ) : error ? (
            <div className="p-6 text-center"><p className="text-red-400 text-sm">{error}</p></div>
          ) : items.length === 0 ? (
            <div className="p-6 text-center"><FolderPlus size={24} className="text-gray-700 mx-auto mb-2" /><p className="text-gray-500 text-sm">Bu klasörde alt klasör yok</p></div>
          ) : (
            <div className="p-2">
              {history.length > 0 && (
                <button onClick={goBack} className="w-full flex items-center gap-3 p-2.5 rounded-xl text-gray-400 hover:bg-white/5 hover:text-white transition-all text-sm">
                  <FolderOpen size={16} className="text-yellow-600" /><span>.. (Geri)</span>
                </button>
              )}
              {items.map((item) => (
                <button key={item.path} onClick={() => navigate(item.path)} className="w-full flex items-center gap-3 p-2.5 rounded-xl text-gray-300 hover:bg-white/5 hover:text-white transition-all text-sm">
                  <FolderOpen size={16} className="text-yellow-500" />
                  <span className="flex-1 text-left truncate">{item.name}</span>
                  <ChevronDown size={13} className="text-gray-600 rotate-[-90deg] flex-shrink-0" />
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="px-5 py-4 border-t flex items-center justify-between gap-3" style={{ borderColor: "rgba(255,255,255,0.08)" }}>
          <div className="flex-1 min-w-0">
            <p className="text-gray-500 text-xs mb-0.5">Seçili klasör:</p>
            <p className="text-white text-xs font-mono truncate">{currentPath || "/"}</p>
          </div>
          <button onClick={() => currentPath && onSelect(currentPath)} disabled={!currentPath}
            className="flex items-center gap-2 bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold px-4 py-2 rounded-xl transition-all text-sm flex-shrink-0">
            <CheckCircle size={14} /> Bu Klasörü Seç
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Ana MediaScanner ─────────────────────────────────────────────────────────

export function MediaScanner({ onClose, initialPath }: MediaScannerProps) {
  const [apiKey, setApiKey] = useState(() => localStorage.getItem(TMDB_KEY) || "");
  const [apiKeyInput, setApiKeyInput] = useState(apiKey);
  const [apiKeyValid, setApiKeyValid] = useState(!!apiKey);
  const [apiKeyChecking, setApiKeyChecking] = useState(false);
  const [serverAvailable, setServerAvailable] = useState(false);

  const [step, setStep] = useState<"setup" | "scanning" | "processing" | "results">("setup");
  const [scannedMedia, setScannedMedia] = useState<ScannedMedia[]>([]);
  const [scanLog, setScanLog] = useState<string[]>([]);
  const [progress, setProgress] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [filter, setFilter] = useState<"all" | "imported" | "not_found">("all");
  const [typeFilter, setTypeFilter] = useState<"all" | "movie" | "series">("all");
  const [preview, setPreview] = useState<ScannedMedia | null>(null);
  const [dirName, setDirName] = useState("");
  const [showFolderPicker, setShowFolderPicker] = useState(false);
  const [tmdbSearchItem, setTmdbSearchItem] = useState<{idx: number; item: ScannedMedia} | null>(null);
  const [tmdbSearchQuery, setTmdbSearchQuery] = useState("");
  const [tmdbSearchType, setTmdbSearchType] = useState<"movie"|"series">("movie");
  const [tmdbSearchResults, setTmdbSearchResults] = useState<any[]>([]);
  const [tmdbSearching, setTmdbSearching] = useState(false);
  const logRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetch(`${API_BASE}/api/fs/roots`)
      .then(r => r.ok ? setServerAvailable(true) : setServerAvailable(false))
      .catch(() => setServerAvailable(false));
  }, []);

  useEffect(() => {
    if (initialPath && apiKeyValid) {
      handleSelectServerFolder(initialPath);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPath, apiKeyValid]);

  const addLog = (msg: string) => {
    setScanLog((prev) => {
      const next = [...prev, msg];
      setTimeout(() => {
        if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
      }, 50);
      return next;
    });
  };

  const validateApiKey = async (key: string) => {
    setApiKeyChecking(true);
    try {
      const res = await fetch(`https://api.themoviedb.org/3/configuration?api_key=${key}`);
      if (res.ok) {
        localStorage.setItem(TMDB_KEY, key);
        setApiKey(key);
        setApiKeyValid(true);
      } else {
        setApiKeyValid(false);
        alert("Geçersiz API anahtarı!");
      }
    } catch {
      alert("TMDB'ye bağlanılamadı.");
    }
    setApiKeyChecking(false);
  };

  // 1. TARAMA VE OTOMATİK İÇERİ AKTARMA DÖNGÜSÜ
  const processFiles = async (files: { name: string; path: string; size: number; serverPath?: string }[]) => {
    if (files.length === 0) {
      addLog("❌ Video dosyası bulunamadı.");
      setStep("setup");
      return;
    }

    addLog(`\n✅ Tarama tamamlandı: ${files.length} video bulundu.`);

    const media: ScannedMedia[] = files.map((f) => {
      const parsed = parseFileName(f.name);
      return {
        file: { name: f.name, path: f.path, size: f.size, serverPath: f.serverPath || f.path, fileHandle: undefined, handle: undefined, ...parsed },
        selected: false, 
        status: "pending" as const,
      };
    });

    setScannedMedia(media);
    setStep("processing");
    setIsProcessing(true);
    addLog("\n🔍 TMDB'de aranıyor ve eşleşenler anında sisteme ekleniyor...");

    let currentMovies: Movie[] = [];
    try { currentMovies = await apiGetMovies(); } catch {}

    const detailsCache = new Map();
    let importedCount = 0;

    for (let i = 0; i < media.length; i++) {
      if (abortRef.current) break;
      setProgress(Math.round(((i + 1) / media.length) * 100));

      let skip = false;
      setScannedMedia(prev => {
        const u = [...prev];
        if (u[i].status === "imported" || u[i].status === "not_found") { skip = true; }
        else { u[i] = { ...u[i], status: "searching" as any }; }
        return u;
      });

      if (skip) continue;

      try {
        const result = await searchTMDB(media[i].file.detectedTitle, media[i].file.type, apiKey, media[i].file.detectedYear);
        
        if (result) {
          // EŞLEŞTİ -> ANINDA İÇERİ AKTAR
          let details = detailsCache.get(result.id);
          if (!details) {
            details = await getTMDBDetails(result.id, media[i].file.type, apiKey);
            detailsCache.set(result.id, details);
          }

          const contentData = tmdbToMovie(result, details, media[i].file.type);
          const serverPath = media[i].file.serverPath;
          const videoUrl = serverPath ? `${API_BASE}/api/stream?path=${encodeURIComponent(serverPath)}` : "";
          const sNum = media[i].file.detectedSeason ?? 1;
          const eNum = media[i].file.detectedEpisode ?? 1;

          if (media[i].file.type === "movie") {
            const existingIdx = currentMovies.findIndex(m => m.type === "movie" && m.title.toLowerCase() === contentData.title.toLowerCase());
            if (existingIdx !== -1) {
              currentMovies[existingIdx] = { ...currentMovies[existingIdx], ...contentData, id: currentMovies[existingIdx].id, videoUrl: videoUrl || currentMovies[existingIdx].videoUrl };
            } else {
              currentMovies.push({ ...contentData, id: Date.now() + Math.floor(Math.random() * 99999), videoUrl } as Movie);
            }
          } else {
            let seriesIdx = currentMovies.findIndex(m => m.type === "series" && m.title.toLowerCase() === contentData.title.toLowerCase());
            let seriesId: number;
            if (seriesIdx === -1) {
              seriesId = Date.now() + Math.floor(Math.random() * 99999);
              currentMovies.push({ ...contentData, id: seriesId, episodes: [] } as unknown as Movie);
              seriesIdx = currentMovies.length - 1;
            } else {
              seriesId = currentMovies[seriesIdx].id;
            }

            let epTitle = `${eNum}. Bölüm`; let epDescription = ""; let epThumbnail = ""; let epDuration = "";
            try {
              const epRes = await fetch(`https://api.themoviedb.org/3/tv/${result.id}/season/${sNum}/episode/${eNum}?api_key=${apiKey}&language=tr-TR`);
              if (epRes.ok) {
                const epData = await epRes.json();
                epTitle = epData.name || epTitle; epDescription = epData.overview || "";
                epThumbnail = epData.still_path ? `https://image.tmdb.org/t/p/w500${epData.still_path}` : "";
                epDuration = epData.runtime ? `${epData.runtime}dk` : "";
              }
            } catch {}

            const episodes = (currentMovies[seriesIdx] as any).episodes ?? [];
            const epExistsIdx = episodes.findIndex((e: any) => e.seasonNumber === sNum && e.episodeNumber === eNum);
            const maxId = episodes.length > 0 ? Math.max(...episodes.map((e: any) => e.id)) : 0;
            const newEp = { id: epExistsIdx !== -1 ? episodes[epExistsIdx].id : maxId + 1, seasonNumber: sNum, episodeNumber: eNum, title: epTitle, description: epDescription, thumbnail: epThumbnail, duration: epDuration, videoUrl };
            if (epExistsIdx !== -1) episodes[epExistsIdx] = newEp; else episodes.push(newEp);
            episodes.sort((a: any, b: any) => a.seasonNumber !== b.seasonNumber ? a.seasonNumber - b.seasonNumber : a.episodeNumber - b.episodeNumber);
            currentMovies[seriesIdx] = { ...currentMovies[seriesIdx], episodes };
          }

          setScannedMedia(prev => {
            const u = [...prev];
            u[i] = { ...u[i], status: "imported", tmdbResult: result, tmdbId: result.id, tmdbSeasons: details?.number_of_seasons };
            return u;
          });
          importedCount++;
          addLog(`  ✅ Eklendi: "${media[i].file.detectedTitle}" ${media[i].file.type === 'series' ? `(S${sNum}E${eNum})` : ""}`);
        } else {
          // BULUNAMADI
          setScannedMedia(prev => {
            const u = [...prev];
            u[i] = { ...u[i], status: "not_found" };
            return u;
          });
          addLog(`  ❌ Bulunamadı: "${media[i].file.detectedTitle}"`);
        }
      } catch {
        setScannedMedia(prev => { const u = [...prev]; u[i] = { ...u[i], status: "not_found" }; return u; });
      }
      await new Promise((r) => setTimeout(r, 5)); 
    }

    addLog(`\n💾 Toplu olarak sunucuya kaydediliyor...`);
    await apiBatchMovies(currentMovies);
    window.dispatchEvent(new CustomEvent("streamflix-reload", { detail: currentMovies }));

    setIsProcessing(false);
    setStep("results");
    addLog(`🎉 İşlem tamamlandı! Toplam ${importedCount} içerik sisteme eklendi.`);
  };

  const handleSelectServerFolder = async (folderPath: string) => {
    setShowFolderPicker(false);
    if (!apiKeyValid) { alert("Lütfen önce TMDB API anahtarını doğrulayın."); return; }

    setDirName(folderPath);
    setStep("processing");
    setIsProcessing(true);
    setScanLog([]);
    setScannedMedia([]);
    abortRef.current = false;
    addLog(`📁 Klasör: ${folderPath}`);
    addLog(`🔍 Sunucu üzerinden taranıyor...`);

    try {
      const files = await serverScanDir(folderPath);
      const videoFiles = files.filter(f => isVideoFile(f.name));
      addLog(`📊 ${files.length} dosya tarandı, ${videoFiles.length} video bulundu`);
      await processFiles(videoFiles.map(f => ({ name: f.name, path: f.relativePath, size: f.size, serverPath: f.path })));
    } catch (e: any) {
      addLog(`❌ Hata: ${e?.message}`);
      setIsProcessing(false);
      setStep("setup");
    }
  };

  const handleSelectFolderBrowser = () => {
    if (!apiKeyValid) { alert("Lütfen önce TMDB API anahtarını doğrulayın."); return; }
    fileInputRef.current?.click();
  };

  const handleFileInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    const videoFiles: { name: string; path: string; size: number }[] = [];
    for (let i = 0; i < fileList.length; i++) {
      if (isVideoFile(fileList[i].name)) {
        videoFiles.push({ name: fileList[i].name, path: (fileList[i] as any).webkitRelativePath || fileList[i].name, size: fileList[i].size });
      }
    }
    const folderName = ((fileList[0] as any).webkitRelativePath || "").split("/")[0] || "Seçilen Klasör";
    setDirName(folderName);
    setStep("processing");
    setIsProcessing(true);
    setScanLog([]);
    setScannedMedia([]);
    abortRef.current = false;
    addLog(`📁 Klasör: ${folderName}`);
    e.target.value = "";
    await processFiles(videoFiles);
  };

  const filteredMedia = scannedMedia.filter((m) => {
    if (filter !== "all" && m.status !== filter) return false;
    if (typeFilter !== "all" && m.file.type !== typeFilter) return false;
    return true;
  });

  const counts = {
    all: scannedMedia.length,
    not_found: scannedMedia.filter((m) => m.status === "not_found").length,
    imported: scannedMedia.filter((m) => m.status === "imported").length,
  };

  return (
    <div className="fixed inset-0 z-[300] flex" style={{ background: "rgba(5,5,7,0.97)", backdropFilter: "blur(20px)" }}>
      <input ref={fileInputRef} type="file" {...({ webkitdirectory: "true" } as any)} multiple accept="video/*,.mkv,.mp4,.avi,.mov,.wmv,.m4v,.ts,.webm" style={{ display: "none" }} onChange={handleFileInputChange as any} />

      {showFolderPicker && <FolderPicker onSelect={handleSelectServerFolder} onClose={() => setShowFolderPicker(false)} />}

      {/* Sol Panel — Log */}
      {step !== "setup" && (
        <div className="w-72 flex-shrink-0 border-r flex flex-col" style={{ borderColor: "rgba(255,255,255,0.06)", background: "#06060a" }}>
          <div className="px-4 py-4 border-b flex items-center gap-2" style={{ borderColor: "rgba(255,255,255,0.06)" }}>
            <FolderSearch size={16} className="text-purple-400" />
            <span className="text-white text-sm font-semibold">Sistem Logu</span>
            {dirName && <span className="text-gray-600 text-xs truncate ml-auto">{dirName.split(/[/\\]/).pop()}</span>}
          </div>
          <div ref={logRef} className="flex-1 overflow-y-auto p-3">
            <div className="space-y-0.5">
              {scanLog.map((log, i) => (
                <p key={i} className="text-[10px] font-mono leading-relaxed whitespace-pre-wrap"
                  style={{
                    color: log.includes("✅") ? "#4ade80" : log.includes("❌") ? "#f87171" : log.includes("🎉") ? "#fbbf24" : log.includes("💾") ? "#34d399" : "#6b7280"
                  }}>
                  {log}
                </p>
              ))}
              {isProcessing && (
                <div className="flex items-center gap-2 mt-2">
                  <Loader2 size={12} className="text-purple-400 animate-spin" />
                  <span className="text-purple-400 text-[10px] font-mono">İşleniyor... %{progress}</span>
                </div>
              )}
            </div>
          </div>
          {isProcessing && (
            <div className="p-3 border-t" style={{ borderColor: "rgba(255,255,255,0.06)" }}>
              <div className="w-full bg-gray-800 rounded-full h-1.5 overflow-hidden">
                <div className="h-full bg-gradient-to-r from-purple-500 to-pink-500 transition-all duration-500" style={{ width: `${progress}%` }} />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Ana Panel */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b flex items-center justify-between" style={{ borderColor: "rgba(255,255,255,0.06)", background: "rgba(6,6,10,0.8)" }}>
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-purple-600/30 to-pink-600/30 border border-purple-500/20 flex items-center justify-center">
              <Sparkles size={18} className="text-purple-400" />
            </div>
            <div>
              <h2 className="text-white font-bold text-base">Medya Tarayıcı</h2>
              <p className="text-gray-500 text-xs">
                {step === "setup" ? "Klasörü seçtiğiniz an TMDB eşleşmeleri otomatik sisteme kaydedilir."
                  : step === "processing" ? `Otomatik İşleniyor... %${progress}`
                  : `${counts.imported} aktarıldı · ${counts.not_found} bulunamadı`}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-xl glass border border-white/8 text-gray-400 hover:text-white transition-all"><X size={16} /></button>
        </div>

        <div className="flex-1 overflow-y-auto">
          {/* SETUP */}
          {step === "setup" && (
            <div className="p-6 space-y-4 max-w-2xl mx-auto">
              <div className="rounded-2xl border p-5" style={{ background: "rgba(124,58,237,0.05)", borderColor: "rgba(124,58,237,0.2)" }}>
                <p className="text-purple-300 text-xs font-semibold mb-3 flex items-center gap-2"><Star size={12} /> TMDB API Anahtarı</p>
                <div className="flex gap-2">
                  <input type="text" value={apiKeyInput} onChange={(e) => setApiKeyInput(e.target.value)} placeholder="TMDB API anahtarınız..." className="flex-1 bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-white text-sm placeholder-gray-600 focus:outline-none focus:border-purple-500/50" />
                  <button onClick={() => validateApiKey(apiKeyInput)} disabled={apiKeyChecking || !apiKeyInput.trim()} className="bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 disabled:opacity-40 text-white text-xs font-bold px-4 py-2.5 rounded-xl transition-all flex items-center gap-2">
                    {apiKeyChecking ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle size={13} />} Doğrula
                  </button>
                </div>
                {apiKeyValid && <p className="text-green-400 text-xs mt-2 flex items-center gap-1"><CheckCircle size={11} /> API anahtarı doğrulandı</p>}
              </div>

              <div className="rounded-2xl border p-5 space-y-3" style={{ background: "rgba(255,255,255,0.02)", borderColor: "rgba(255,255,255,0.06)" }}>
                <p className="text-gray-400 text-xs font-semibold mb-4">Klasör Seçim Yöntemi</p>
                <button onClick={() => { if (!apiKeyValid) { alert("Lütfen önce TMDB API anahtarını doğrulayın."); return; } setShowFolderPicker(true); }} className={`w-full flex items-center gap-4 p-4 rounded-xl border transition-all text-left ${serverAvailable ? "border-purple-500/30 bg-purple-500/10 hover:bg-purple-500/15 hover:border-purple-500/50" : "border-white/8 bg-white/3 opacity-50 cursor-not-allowed"}`} disabled={!serverAvailable}>
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-600/30 to-pink-600/30 border border-purple-500/20 flex items-center justify-center flex-shrink-0"><Server size={18} className="text-purple-400" /></div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2"><p className="text-white text-sm font-semibold">Sunucu Klasörü Seç</p><span className={`text-[9px] px-2 py-0.5 rounded-full font-bold ${serverAvailable ? "bg-green-500/20 text-green-400 border border-green-500/20" : "bg-red-500/20 text-red-400 border border-red-500/20"}`}>{serverAvailable ? "✓ ÖNERİLEN" : "✗ SUNUCU KAPALI"}</span></div>
                    <p className="text-gray-500 text-xs mt-0.5">{serverAvailable ? "Sunucunun dosya sisteminde gezinin — uzaktan bağlanırken bile çalışır" : "node server.js çalıştırıldığında aktif olur"}</p>
                  </div>
                  <ChevronRight size={16} className="text-gray-600 flex-shrink-0" />
                </button>
                <button onClick={handleSelectFolderBrowser} className="w-full flex items-center gap-4 p-4 rounded-xl border border-white/8 bg-white/2 hover:bg-white/5 hover:border-white/15 transition-all text-left">
                  <div className="w-10 h-10 rounded-xl bg-white/5 border border-white/8 flex items-center justify-center flex-shrink-0"><FolderOpen size={18} className="text-yellow-500" /></div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2"><p className="text-white text-sm font-semibold">Tarayıcıdan Klasör Seç</p><span className="text-[9px] px-2 py-0.5 rounded-full font-bold bg-yellow-500/20 text-yellow-400 border border-yellow-500/20">FALLBACK</span></div>
                    <p className="text-gray-500 text-xs mt-0.5">Bu bilgisayarın tarayıcısından seçin — dosyalar sunucuya yüklenmez, sadece referans alınır</p>
                  </div>
                  <ChevronRight size={16} className="text-gray-600 flex-shrink-0" />
                </button>
              </div>
            </div>
          )}

          {/* PROCESSING & RESULTS */}
          {(step === "processing" || step === "results") && (
            <div className="flex flex-col h-full">
              <div className="px-6 py-3 border-b flex flex-wrap items-center justify-between gap-3" style={{ borderColor: "rgba(255,255,255,0.06)", background: "rgba(6,6,10,0.6)" }}>
                <div className="flex items-center gap-2 flex-wrap">
                  {(["all", "imported", "not_found"] as const).map((f) => (
                    <button key={f} onClick={() => setFilter(f)}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all border ${filter === f ? "bg-gradient-to-r from-purple-600 to-violet-600 border-purple-500/50 text-white" : "glass border-white/8 text-gray-400 hover:text-white"}`}>
                      {f === "all" && <Layers size={11} />}
                      {f === "imported" && <Download size={11} />}
                      {f === "not_found" && <XCircle size={11} />}
                      {f === "all" ? `Tümü (${counts.all})` : f === "imported" ? `Sisteme Eklendi (${counts.imported})` : `Bulunamadı (${counts.not_found})`}
                    </button>
                  ))}
                  <div className="w-px h-5 bg-white/10" />
                  {(["all", "movie", "series"] as const).map((t) => (
                    <button key={t} onClick={() => setTypeFilter(t)}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all border ${typeFilter === t ? "border-white/20 text-white bg-white/8" : "glass border-white/8 text-gray-500 hover:text-gray-300"}`}>
                      {t === "all" ? "Hepsi" : t === "movie" ? <><Film size={10} className="mr-1" />Filmler</> : <><Tv size={10} className="mr-1" />Diziler</>}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto px-6 py-4">
                <div className="space-y-1.5">
                  {filteredMedia.length === 0 && (
                    <div className="text-center py-16">
                      <FileVideo size={32} className="text-gray-700 mx-auto mb-3" />
                      <p className="text-gray-500 text-sm">Bu filtreye uygun içerik yok.</p>
                    </div>
                  )}
                  {filteredMedia.map((item, idx) => {
                    const realIdx = scannedMedia.indexOf(item);
                    return (
                      <div key={idx}
                        className={`flex items-center gap-3 p-3 rounded-xl border transition-all ${
                          item.status === "imported" ? "border-green-500/15 bg-green-500/5" : item.status === "not_found" ? "border-red-500/10 bg-red-500/3" : "border-white/5 bg-white/2"
                        }`}>
                        <div className="w-8 h-12 rounded-lg overflow-hidden flex-shrink-0 bg-gray-900">
                          {item.tmdbResult?.poster_path ? (
                            <img src={`https://image.tmdb.org/t/p/w92${item.tmdbResult.poster_path}`} alt="" className="w-full h-full object-cover" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center">
                              {item.file.type === "movie" ? <Film size={12} className="text-gray-600" /> : <Tv size={12} className="text-gray-600" />}
                            </div>
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-0.5">
                            <p className="text-white text-xs font-semibold truncate">
                              {item.tmdbResult ? (item.tmdbResult.title || item.tmdbResult.name) : item.file.detectedTitle}
                            </p>
                            {item.file.type === "series" && item.file.detectedSeason != null && (
                              <span className="text-[9px] bg-purple-500/20 text-purple-400 border border-purple-500/20 px-1.5 py-0.5 rounded font-mono flex-shrink-0">
                                S{String(item.file.detectedSeason).padStart(2, "0")}E{String(item.file.detectedEpisode).padStart(2, "0")}
                              </span>
                            )}
                          </div>
                          <p className="text-gray-600 text-[10px] font-mono truncate">{item.file.name}</p>
                          <div className="flex items-center gap-2 mt-0.5">
                            <span className={`text-[9px] px-1.5 py-0.5 rounded font-medium border flex items-center gap-0.5 ${item.file.type === "movie" ? "bg-blue-500/10 text-blue-400 border-blue-500/20" : "bg-violet-500/10 text-violet-400 border-violet-500/20"}`}>
                              {item.file.type === "movie" ? <><Film size={8} /> Film</> : <><Tv size={8} /> Dizi</>}
                            </span>
                            <span className="text-gray-700 text-[9px]"><HardDrive size={8} className="inline mr-0.5" />{formatSize(item.file.size)}</span>
                            {item.tmdbResult && <span className="text-yellow-500 text-[9px] flex items-center gap-0.5"><Star size={8} fill="currentColor" />{item.tmdbResult.vote_average.toFixed(1)}</span>}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 flex-shrink-0">
                          {item.status === "searching" && (
                            <span className="flex items-center gap-1 text-[10px] text-purple-400 bg-purple-500/10 border border-purple-500/20 px-2 py-1 rounded-lg"><Loader2 size={9} className="animate-spin" /> Aranıyor</span>
                          )}
                          {item.status === "not_found" && (
                            <div className="flex items-center gap-1">
                              <span className="flex items-center gap-1 text-[10px] text-red-400 bg-red-500/10 border border-red-500/20 px-2 py-1 rounded-lg"><XCircle size={9} /> Bulunamadı</span>
                              <button onClick={() => { setTmdbSearchItem({idx: realIdx, item}); setTmdbSearchQuery(item.file.detectedTitle); setTmdbSearchType(item.file.type as "movie"|"series"); setTmdbSearchResults([]); }} className="flex items-center gap-1 text-[10px] text-blue-400 bg-blue-500/10 border border-blue-500/20 px-2 py-1 rounded-lg hover:bg-blue-500/20 transition-all">
                                <Sparkles size={9}/> Ara
                              </button>
                            </div>
                          )}
                          {item.status === "imported" && (
                            <span className="flex items-center gap-1 text-[10px] text-green-400 bg-green-500/10 border border-green-500/20 px-2 py-1 rounded-lg"><Download size={9} /> Eklendi</span>
                          )}
                          {item.status === "pending" && (
                            <span className="flex items-center gap-1 text-[10px] text-gray-500 bg-white/5 border border-white/8 px-2 py-1 rounded-lg"><Loader2 size={9} /> Bekliyor</span>
                          )}
                          {item.tmdbResult && (
                            <button onClick={() => setPreview(item)} className="w-7 h-7 flex items-center justify-center rounded-lg glass border border-white/8 text-gray-500 hover:text-white transition-all"><Eye size={12} /></button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* TMDB Manuel Arama Modal (BULDUN MU ANINDA SİSTEME EKLER) */}
      {tmdbSearchItem && (
        <div className="fixed inset-0 z-[400] flex items-center justify-center p-8" style={{background:"rgba(0,0,0,0.85)"}} onClick={() => setTmdbSearchItem(null)}>
          <div className="rounded-2xl border overflow-hidden w-full max-w-lg" style={{background:"#0d0d18", borderColor:"rgba(255,255,255,0.1)"}} onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between px-5 py-4 border-b" style={{borderColor:"rgba(255,255,255,0.08)"}}>
              <div><p className="text-white font-bold text-sm">TMDB'de Manuel Ara</p><p className="text-gray-500 text-xs mt-0.5 font-mono truncate">{tmdbSearchItem.item.file.name}</p></div>
              <button onClick={() => setTmdbSearchItem(null)} className="text-gray-500 hover:text-white transition-colors"><X size={18}/></button>
            </div>
            <div className="p-4 border-b" style={{borderColor:"rgba(255,255,255,0.06)"}}>
              <div className="flex gap-2 mb-3">
                <button onClick={() => setTmdbSearchType("movie")} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all border ${tmdbSearchType==="movie"?"bg-blue-600/30 border-blue-500/50 text-blue-300":"glass border-white/10 text-gray-400 hover:text-white"}`}><Film size={11}/> Film</button>
                <button onClick={() => setTmdbSearchType("series")} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all border ${tmdbSearchType==="series"?"bg-purple-600/30 border-purple-500/50 text-purple-300":"glass border-white/10 text-gray-400 hover:text-white"}`}><Tv size={11}/> Dizi</button>
              </div>
              <div className="flex gap-2">
                <input type="text" value={tmdbSearchQuery} onChange={e => setTmdbSearchQuery(e.target.value)} onKeyDown={async e => { if (e.key === "Enter") document.getElementById("tmdb-search-btn")?.click(); }} placeholder="Film/dizi adı veya TMDB ID girin..." className="flex-1 bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white text-sm placeholder-gray-600 focus:outline-none focus:border-purple-500/50" />
                <button id="tmdb-search-btn" onClick={async () => {
                    const query = tmdbSearchQuery.trim(); if (!query || !apiKey) return;
                    setTmdbSearching(true); setTmdbSearchResults([]);
                    try {
                      let results = [];
                      if (/^\d+$/.test(query)) { 
                        const r = await fetch(`https://api.themoviedb.org/3/${tmdbSearchType === "movie" ? "movie" : "tv"}/${query}?api_key=${apiKey}&language=tr-TR`);
                        if (r.ok) results = [await r.json()];
                      } else { 
                        const r = await fetch(`https://api.themoviedb.org/3/search/${tmdbSearchType === "movie" ? "movie" : "tv"}?api_key=${apiKey}&query=${encodeURIComponent(query)}&language=tr-TR`);
                        results = (await r.json()).results?.slice(0, 8) || [];
                      }
                      setTmdbSearchResults(results);
                    } catch {}
                    setTmdbSearching(false);
                  }} className="flex items-center gap-1.5 bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 text-white px-4 py-2 rounded-xl text-sm font-semibold transition-all flex-shrink-0">
                  {tmdbSearching ? <Loader2 size={14} className="animate-spin"/> : <Sparkles size={14}/>} Ara
                </button>
              </div>
            </div>
            <div className="overflow-y-auto" style={{maxHeight:"320px"}}>
              {tmdbSearching && <div className="flex items-center justify-center py-8"><Loader2 size={20} className="text-purple-400 animate-spin"/></div>}
              {!tmdbSearching && tmdbSearchResults.length === 0 && <div className="py-8 text-center text-gray-600 text-sm">Sonuç bulunamadı. ID kullanmayı deneyin.</div>}
              
              {tmdbSearchResults.map((result: any) => (
                <button key={result.id}
                  onClick={async () => {
                    setTmdbSearching(true);
                    addLog(`\n🚀 Manuel seçilen içerik sisteme ekleniyor...`);
                    const details = await getTMDBDetails(result.id, tmdbSearchType, apiKey);
                    let currentMovies = await apiGetMovies(); 
                    
                    const targetTitle = tmdbSearchItem.item.file.detectedTitle.toLowerCase();
                    const itemsToImport: ScannedMedia[] = [];

                    // 1. Tıklananı Listeye Ekle
                    setScannedMedia(prev => {
                      const updated = [...prev];
                      updated[tmdbSearchItem.idx] = { ...updated[tmdbSearchItem.idx], status: "imported", tmdbResult: result, tmdbId: result.id, tmdbSeasons: details?.number_of_seasons };
                      itemsToImport.push(updated[tmdbSearchItem.idx]);

                      // 2. Akıllı Toplu Ekleme
                      if (tmdbSearchType === "series") {
                        for (let i = 0; i < updated.length; i++) {
                          if (i !== tmdbSearchItem.idx && updated[i].status === "not_found" && updated[i].file.type === "series" && updated[i].file.detectedTitle.toLowerCase() === targetTitle) {
                            updated[i] = { ...updated[i], status: "imported", tmdbResult: result, tmdbId: result.id, tmdbSeasons: details?.number_of_seasons };
                            itemsToImport.push(updated[i]);
                          }
                        }
                      }
                      return updated;
                    });

                    // 3. Veritabanına Yaz
                    for (const item of itemsToImport) {
                      const contentData = tmdbToMovie(result, details, tmdbSearchType);
                      const serverPath = (item.file as any).serverPath;
                      const videoUrl = serverPath ? `${API_BASE}/api/stream?path=${encodeURIComponent(serverPath)}` : "";
                      const sNum = item.file.detectedSeason ?? 1;
                      const eNum = item.file.detectedEpisode ?? 1;

                      if (tmdbSearchType === "movie") {
                        const existingIdx = currentMovies.findIndex(m => m.type === "movie" && m.title.toLowerCase() === contentData.title.toLowerCase());
                        if (existingIdx !== -1) currentMovies[existingIdx] = { ...currentMovies[existingIdx], ...contentData, id: currentMovies[existingIdx].id, videoUrl: videoUrl || currentMovies[existingIdx].videoUrl };
                        else currentMovies.push({ ...contentData, id: Date.now() + Math.floor(Math.random() * 99999), videoUrl } as Movie);
                      } else {
                        let seriesIdx = currentMovies.findIndex(m => m.type === "series" && m.title.toLowerCase() === contentData.title.toLowerCase());
                        let seriesId: number;
                        if (seriesIdx === -1) {
                          seriesId = Date.now() + Math.floor(Math.random() * 99999);
                          currentMovies.push({ ...contentData, id: seriesId, episodes: [] } as unknown as Movie);
                          seriesIdx = currentMovies.length - 1;
                        } else seriesId = currentMovies[seriesIdx].id;

                        let epTitle = `${eNum}. Bölüm`; let epDescription = ""; let epThumbnail = ""; let epDuration = "";
                        try {
                          const epRes = await fetch(`https://api.themoviedb.org/3/tv/${result.id}/season/${sNum}/episode/${eNum}?api_key=${apiKey}&language=tr-TR`);
                          if (epRes.ok) {
                            const epData = await epRes.json();
                            epTitle = epData.name || epTitle; epDescription = epData.overview || "";
                            epThumbnail = epData.still_path ? `https://image.tmdb.org/t/p/w500${epData.still_path}` : "";
                            epDuration = epData.runtime ? `${epData.runtime}dk` : "";
                          }
                        } catch {}

                        const episodes = (currentMovies[seriesIdx] as any).episodes ?? [];
                        const epExistsIdx = episodes.findIndex((e: any) => e.seasonNumber === sNum && e.episodeNumber === eNum);
                        const maxId = episodes.length > 0 ? Math.max(...episodes.map((e: any) => e.id)) : 0;
                        const newEp = { id: epExistsIdx !== -1 ? episodes[epExistsIdx].id : maxId + 1, seasonNumber: sNum, episodeNumber: eNum, title: epTitle, description: epDescription, thumbnail: epThumbnail, duration: epDuration, videoUrl };
                        
                        if (epExistsIdx !== -1) episodes[epExistsIdx] = newEp; else episodes.push(newEp);
                        episodes.sort((a: any, b: any) => a.seasonNumber !== b.seasonNumber ? a.seasonNumber - b.seasonNumber : a.episodeNumber - b.episodeNumber);
                        currentMovies[seriesIdx] = { ...currentMovies[seriesIdx], episodes };
                      }
                      addLog(`  ✅ Manuel Eklendi: "${item.file.detectedTitle}"`);
                    }

                    await apiBatchMovies(currentMovies);
                    window.dispatchEvent(new CustomEvent("streamflix-reload", { detail: currentMovies }));
                    setTmdbSearching(false);
                    setTmdbSearchItem(null);
                  }}
                  className="w-full flex items-center gap-3 p-3 hover:bg-white/5 transition-all border-b text-left" style={{borderColor:"rgba(255,255,255,0.04)"}}>
                  <div className="w-10 h-14 rounded-lg overflow-hidden flex-shrink-0 bg-gray-900">
                    {result.poster_path ? <img src={`https://image.tmdb.org/t/p/w92${result.poster_path}`} alt="" className="w-full h-full object-cover"/> : <div className="w-full h-full flex items-center justify-center text-gray-700"><Film size={14}/></div>}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-white text-sm font-semibold truncate">{result.title || result.name}</p>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="text-gray-500 text-xs">{(result.release_date || result.first_air_date || "").slice(0,4)}</span>
                      {result.vote_average > 0 && <span className="text-yellow-500 text-xs flex items-center gap-0.5"><Star size={9} fill="currentColor"/> {result.vote_average.toFixed(1)}</span>}
                    </div>
                  </div>
                  <CheckCircle size={16} className="text-green-500/40 flex-shrink-0"/>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {preview && (
        <div className="fixed inset-0 z-[400] flex items-center justify-center p-8" style={{ background: "rgba(0,0,0,0.85)" }} onClick={() => setPreview(null)}>
          <div className="rounded-2xl border overflow-hidden max-w-sm w-full" style={{ background: "#0d0d18", borderColor: "rgba(255,255,255,0.1)" }} onClick={(e) => e.stopPropagation()}>
            {preview.tmdbResult?.backdrop_path && <img src={`https://image.tmdb.org/t/p/w780${preview.tmdbResult.backdrop_path}`} alt="" className="w-full h-40 object-cover" />}
            <div className="p-5">
              <div className="flex gap-4">
                {preview.tmdbResult?.poster_path && <img src={`https://image.tmdb.org/t/p/w185${preview.tmdbResult.poster_path}`} alt="" className="w-16 h-24 rounded-lg object-cover flex-shrink-0 -mt-10 ring-2 ring-purple-500/30" />}
                <div>
                  <h3 className="text-white font-bold text-base">{preview.tmdbResult?.title || preview.tmdbResult?.name}</h3>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-yellow-400 text-xs flex items-center gap-1"><Star size={10} fill="currentColor" />{preview.tmdbResult?.vote_average.toFixed(1)}</span>
                    <span className="text-gray-500 text-xs">{(preview.tmdbResult?.release_date || preview.tmdbResult?.first_air_date || "").slice(0, 4)}</span>
                  </div>
                </div>
              </div>
              <p className="text-gray-400 text-xs mt-3 leading-relaxed line-clamp-3">{preview.tmdbResult?.overview}</p>
              <div className="mt-3 pt-3 border-t flex items-center justify-between" style={{ borderColor: "rgba(255,255,255,0.06)" }}>
                <button onClick={() => setPreview(null)} className="text-gray-500 hover:text-white text-xs transition-colors w-full text-center">Kapat</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
