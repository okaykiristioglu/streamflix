import { useState, useRef, useEffect } from "react";
import { useMovies } from "../../context/MoviesContext";
import { Movie, Episode } from "../../data/movies";
import {
  X, Plus, Save, Trash2, Edit3, ChevronDown, ChevronUp,
  Link, Info, CheckCircle, AlertCircle, Play, FolderOpen, Database
} from "lucide-react";
import { TMDBEpisodeFetcher, FetchedEpisode } from "./TMDBEpisodeFetcher";
import { getFile } from "../../services/fileStorage";

// IDB video önizleme
function IdbVideoPreview({ idbUrl }: { idbUrl: string }) {
  const [src, setSrc] = useState<string>("");
  useEffect(() => {
    if (!idbUrl.startsWith("idb://")) { setSrc(idbUrl); return; }
    const key = idbUrl.replace("idb://", "");
    getFile(key).then((file) => {
      if (file) setSrc(URL.createObjectURL(file));
    });
  }, [idbUrl]);
  if (!src) return (
    <div className="flex items-center justify-center h-20 rounded-xl bg-zinc-900 border border-zinc-700">
      <div className="w-4 h-4 border-2 border-purple-500 border-t-transparent rounded-full animate-spin" />
    </div>
  );
  return (
    <div className="relative w-full rounded-xl overflow-hidden bg-black border border-zinc-700">
      <video src={src} controls className="w-full" style={{ maxHeight: "180px" }} />
    </div>
  );
}

interface EpisodeManagerProps {
  movie: Movie;
  onClose: () => void;
}

const emptyEpisode = {
  seasonNumber: 1,
  episodeNumber: 1,
  title: "",
  description: "",
  duration: "",
  videoUrl: "",
  thumbnail: "",
};

function convertPreviewUrl(url: string): string {
  if (!url) return "";
  const gdriveFileMatch = url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
  const gdriveOpenMatch = url.match(/drive\.google\.com\/open\?id=([a-zA-Z0-9_-]+)/);
  const gdriveUcMatch = url.match(/drive\.google\.com\/uc\?(?:.*&)?id=([a-zA-Z0-9_-]+)/);
  if (gdriveFileMatch || gdriveOpenMatch || gdriveUcMatch) {
    const fileId = (gdriveFileMatch?.[1] || gdriveOpenMatch?.[1] || gdriveUcMatch?.[1])!;
    return `https://drive.google.com/file/d/${fileId}/preview`;
  }
  const ytMatch = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([a-zA-Z0-9_-]+)/);
  if (ytMatch) return `https://www.youtube.com/embed/${ytMatch[1]}`;
  if (url.includes("drive.google.com") && url.includes("/preview")) return url;
  if (url.includes("youtube.com/embed/")) return url;
  return url;
}

function detectUrlType(url: string) {
  if (!url) return null;
  if (url.startsWith("idb://") || url.startsWith("blob:")) return "idb";
  if (url.startsWith("\\\\") || (url.startsWith("//") && !url.startsWith("http"))) return "network";
  if (/^[A-Za-z]:[/\\]/.test(url)) return "localfile";
  if (url.startsWith("file://")) return "raidrive";
  if (url.includes("drive.google.com")) return "gdrive";
  if (url.includes("youtube.com") || url.includes("youtu.be")) return "youtube";
  if (url.match(/\.(mp4|webm|ogg|mkv|avi|mov)(\?.*)?$/i)) return "direct";
  return "other";
}

function getUrlTypeLabel(t: ReturnType<typeof detectUrlType>): string {
  if (t === "idb") return "✅ Dosya seçildi — kalıcı kaydedildi";
  if (t === "raidrive") return "☁️ RaiDrive — dosya yolu";
  if (t === "localfile") return "💾 Yerel dosya yolu";
  if (t === "network") return "🌐 Ağ sürücüsü yolu";
  if (t === "gdrive") return "📁 Google Drive — otomatik dönüştürülecek";
  if (t === "youtube") return "▶️ YouTube — otomatik dönüştürülecek";
  if (t === "direct") return "🎬 Direkt video";
  if (t === "other") return "🔗 Harici link";
  return "";
}

function getUrlTypeColor(t: ReturnType<typeof detectUrlType>): string {
  if (t === "idb") return "text-green-400";
  if (t === "raidrive" || t === "network") return "text-purple-400";
  if (t === "localfile") return "text-green-400";
  if (t === "gdrive") return "text-blue-400";
  if (t === "youtube") return "text-red-400";
  if (t === "direct") return "text-green-400";
  return "text-zinc-400";
}

export function EpisodeManager({ movie, onClose }: EpisodeManagerProps) {
  const { addEpisode, updateEpisode, deleteEpisode } = useMovies();
  const [editingEpisode, setEditingEpisode] = useState<Episode | null>(null);
  const [addingNew, setAddingNew] = useState(false);
  const [form, setForm] = useState(emptyEpisode);
  const [expandedSeason, setExpandedSeason] = useState<number | null>(1);
  const [showPreview, setShowPreview] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [showTMDBFetcher, setShowTMDBFetcher] = useState(false);
  const [importSuccess, setImportSuccess] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const episodes = movie.episodes ?? [];
  const maxSeason = movie.seasons ?? 1;
  const seasonOptions = Array.from({ length: maxSeason }, (_, i) => i + 1);

  const episodesInSeason = (season: number) => episodes.filter((e) => e.seasonNumber === season);

  // Mevcut bölümlerin key listesi
  const existingEpisodeIds = episodes.map(e => `S${e.seasonNumber}E${e.episodeNumber}`);

  const validateForm = () => {
    const e: Record<string, string> = {};
    if (!form.title.trim()) e.title = "Bölüm başlığı zorunlu.";
    return e;
  };

  const startEdit = (ep: Episode) => {
    setEditingEpisode(ep);
    setAddingNew(false);
    setForm({
      seasonNumber: ep.seasonNumber,
      episodeNumber: ep.episodeNumber,
      title: ep.title,
      description: ep.description ?? "",
      duration: ep.duration ?? "",
      videoUrl: ep.videoUrl ?? "",
      thumbnail: ep.thumbnail ?? "",
    });
    setErrors({});
    setSaved(false);
    setShowPreview(false);
    setExpandedSeason(ep.seasonNumber);
  };

  const startAdd = () => {
    setAddingNew(true);
    setEditingEpisode(null);
    const lastEp = episodes[episodes.length - 1];
    setForm({
      ...emptyEpisode,
      seasonNumber: lastEp?.seasonNumber ?? 1,
      episodeNumber: (lastEp?.episodeNumber ?? 0) + 1,
    });
    setErrors({});
    setSaved(false);
    setShowPreview(false);
  };

  const handleSave = () => {
    const e = validateForm();
    setErrors(e);
    if (Object.keys(e).length > 0) return;

    // idb:// veya blob: URL'leri trim etme — sadece normal URL'leri temizle
    const cleanVideoUrl = form.videoUrl.startsWith("idb://") || form.videoUrl.startsWith("blob:")
      ? form.videoUrl
      : form.videoUrl.trim();

    const data = {
      seasonNumber: form.seasonNumber,
      episodeNumber: form.episodeNumber,
      title: form.title.trim(),
      description: form.description.trim(),
      duration: form.duration.trim(),
      videoUrl: cleanVideoUrl,
      thumbnail: form.thumbnail.trim(),
    };

    if (editingEpisode) {
      updateEpisode(movie.id, { ...data, id: editingEpisode.id });
    } else {
      addEpisode(movie.id, data);
    }

    setSaved(true);
    setTimeout(() => {
      setSaved(false);
      setEditingEpisode(null);
      setAddingNew(false);
    }, 700);
  };

  const handleDelete = (ep: Episode) => {
    if (confirm(`"${ep.title}" bölümünü silmek istediğinize emin misiniz?`)) {
      deleteEpisode(movie.id, ep.id);
      if (editingEpisode?.id === ep.id) {
        setEditingEpisode(null);
        setAddingNew(false);
      }
    }
  };

  // TMDB'den toplu bölüm içe aktarma
  const handleTMDBImport = (fetched: FetchedEpisode[]) => {
    // Önce sezon ve bölüm numarasına göre sırala
    const sorted = [...fetched].sort((a, b) =>
      a.seasonNumber !== b.seasonNumber
        ? a.seasonNumber - b.seasonNumber
        : a.episodeNumber - b.episodeNumber
    );
    for (const ep of sorted) {
      addEpisode(movie.id, {
        seasonNumber: ep.seasonNumber,
        episodeNumber: ep.episodeNumber,
        title: ep.title,
        description: ep.description,
        duration: ep.duration,
        videoUrl: "",
        thumbnail: ep.thumbnail,
      });
    }
    setImportSuccess(fetched.length);
    setShowTMDBFetcher(false);
    setTimeout(() => setImportSuccess(null), 3000);
  };

  const urlType = detectUrlType(form.videoUrl);
  const embedPreview = convertPreviewUrl(form.videoUrl);

  const inputClass = (err?: string) =>
    `w-full bg-zinc-800 border ${err ? "border-red-500" : "border-zinc-700"} text-white placeholder-gray-500 rounded-lg px-3 py-2.5 text-sm outline-none focus:border-purple-500 transition-colors`;

  const isFormOpen = addingNew || editingEpisode !== null;

  return (
    <>
      <div
        className="fixed inset-0 z-[300] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
        onClick={(e) => e.target === e.currentTarget && onClose()}
      >
        <div className="w-full max-w-5xl bg-[#0f0f1a] rounded-2xl border border-purple-800/30 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
          {/* Header */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-purple-800/30 bg-gradient-to-r from-purple-900/20 to-blue-900/20 flex-shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-14 rounded-lg overflow-hidden flex-shrink-0">
                <img src={movie.thumbnail} alt={movie.title} className="w-full h-full object-cover" />
              </div>
              <div>
                <h2 className="text-white font-bold text-lg">📺 Bölüm Yönetimi</h2>
                <p className="text-zinc-400 text-xs">{movie.title} • {movie.seasons} Sezon • {episodes.length} Bölüm</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {/* TMDB İçe Aktar Butonu */}
              <button
                onClick={() => setShowTMDBFetcher(true)}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium transition-all"
              >
                <Database size={14} />
                TMDB'den Aktar
              </button>
              <button
                onClick={startAdd}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-sm font-medium transition-all"
              >
                <Plus size={14} />
                Bölüm Ekle
              </button>
              <button
                onClick={onClose}
                className="w-9 h-9 flex items-center justify-center rounded-full bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white transition-all"
              >
                <X size={18} />
              </button>
            </div>
          </div>

          {/* Import Success Banner */}
          {importSuccess !== null && (
            <div className="px-6 py-3 bg-green-600/20 border-b border-green-600/30 flex items-center gap-2">
              <CheckCircle size={16} className="text-green-400" />
              <p className="text-green-300 text-sm font-medium">
                ✅ {importSuccess} bölüm başarıyla içe aktarıldı! Video linklerini eklemek için bölümleri düzenleyin.
              </p>
            </div>
          )}

          {/* Content */}
          <div className="flex flex-1 overflow-hidden">
            {/* Episode List */}
            <div className={`overflow-y-auto border-r border-purple-800/20 ${isFormOpen ? "w-[45%] flex-shrink-0" : "flex-1"}`}>
              {episodes.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full py-16 text-center px-6">
                  <div className="w-16 h-16 rounded-full bg-purple-500/10 border border-purple-500/20 flex items-center justify-center mb-4">
                    <AlertCircle size={28} className="text-purple-400" />
                  </div>
                  <p className="text-zinc-300 font-semibold mb-1">Henüz bölüm yok</p>
                  <p className="text-zinc-500 text-sm mb-4">TMDB'den otomatik çekin veya manuel ekleyin</p>
                  <div className="flex gap-2">
                    <button
                      onClick={() => setShowTMDBFetcher(true)}
                      className="flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium transition-all"
                    >
                      <Database size={14} />
                      TMDB'den Aktar
                    </button>
                    <button
                      onClick={startAdd}
                      className="flex items-center gap-2 px-4 py-2 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-sm font-medium transition-all"
                    >
                      <Plus size={14} />
                      Manuel Ekle
                    </button>
                  </div>
                </div>
              ) : (
                <div className="p-3 space-y-2">
                  {seasonOptions.map((season) => {
                    const sEps = episodesInSeason(season);
                    const isExpanded = expandedSeason === season;
                    return (
                      <div key={season} className="rounded-xl border border-purple-800/20 overflow-hidden">
                        {/* Season Header */}
                        <button
                          onClick={() => setExpandedSeason(isExpanded ? null : season)}
                          className="w-full flex items-center justify-between px-4 py-3 bg-purple-900/20 hover:bg-purple-900/30 transition-colors"
                        >
                          <div className="flex items-center gap-2">
                            <span className="text-white font-semibold text-sm">Sezon {season}</span>
                            <span className="bg-purple-900/40 text-purple-300 text-[10px] px-2 py-0.5 rounded-full">
                              {sEps.length} bölüm
                            </span>
                            <span className="text-[10px] text-green-400">
                              {sEps.filter((e) => e.videoUrl).length} video
                            </span>
                          </div>
                          {isExpanded ? <ChevronUp size={16} className="text-zinc-400" /> : <ChevronDown size={16} className="text-zinc-400" />}
                        </button>

                        {/* Episodes */}
                        {isExpanded && (
                          <div className="divide-y divide-purple-800/10">
                            {sEps.length === 0 ? (
                              <div className="px-4 py-3 text-zinc-500 text-xs text-center">
                                Bu sezonda bölüm yok
                              </div>
                            ) : (
                              sEps.map((ep) => (
                                <div
                                  key={ep.id}
                                  className={`flex items-center gap-3 px-3 py-3 hover:bg-purple-900/10 transition-colors ${
                                    editingEpisode?.id === ep.id ? "bg-purple-600/10 border-l-2 border-purple-600" : ""
                                  }`}
                                >
                                  {/* Thumbnail */}
                                  <div className="relative w-16 h-10 rounded-lg overflow-hidden flex-shrink-0 bg-zinc-800">
                                    {ep.thumbnail ? (
                                      <img src={ep.thumbnail} alt={ep.title} className="w-full h-full object-cover" />
                                    ) : (
                                      <div className="w-full h-full flex items-center justify-center text-zinc-600 text-sm font-bold">
                                        {ep.episodeNumber}
                                      </div>
                                    )}
                                    {ep.videoUrl ? (
                                      <div className="absolute bottom-0 right-0 w-4 h-4 bg-green-500 rounded-tl flex items-center justify-center">
                                        <Play size={8} fill="white" className="text-white ml-px" />
                                      </div>
                                    ) : (
                                      <div className="absolute bottom-0 right-0 w-4 h-4 bg-orange-500 rounded-tl flex items-center justify-center">
                                        <AlertCircle size={8} className="text-white" />
                                      </div>
                                    )}
                                  </div>

                                  {/* Info */}
                                  <div className="flex-1 min-w-0">
                                    <p className="text-white text-xs font-semibold truncate">
                                      {ep.episodeNumber}. {ep.title}
                                    </p>
                                    <div className="flex items-center gap-2 mt-0.5">
                                      {ep.duration && <span className="text-zinc-500 text-[10px]">{ep.duration}</span>}
                                      <span className={`text-[10px] font-medium ${ep.videoUrl ? "text-green-400" : "text-orange-400"}`}>
                                        {ep.videoUrl ? "✓ Video var" : "⚠ Link yok"}
                                      </span>
                                    </div>
                                  </div>

                                  {/* Actions */}
                                  <div className="flex items-center gap-1 flex-shrink-0">
                                    <button
                                      onClick={() => startEdit(ep)}
                                      className="w-7 h-7 flex items-center justify-center rounded-lg bg-purple-900/30 hover:bg-purple-600/40 text-zinc-300 hover:text-white transition-all"
                                    >
                                      <Edit3 size={12} />
                                    </button>
                                    <button
                                      onClick={() => handleDelete(ep)}
                                      className="w-7 h-7 flex items-center justify-center rounded-lg bg-zinc-800 hover:bg-red-600 text-zinc-300 hover:text-white transition-all"
                                    >
                                      <Trash2 size={12} />
                                    </button>
                                  </div>
                                </div>
                              ))
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Episode Form */}
            {isFormOpen && (
              <div className="flex-1 overflow-y-auto p-5 space-y-4">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-white font-bold text-sm">
                    {editingEpisode ? "✏️ Bölümü Düzenle" : "➕ Yeni Bölüm"}
                  </h3>
                  <button
                    onClick={() => { setEditingEpisode(null); setAddingNew(false); }}
                    className="w-7 h-7 flex items-center justify-center rounded-full bg-white/5 hover:bg-white/10 text-zinc-400 hover:text-white transition-all"
                  >
                    <X size={14} />
                  </button>
                </div>

                {/* Season & Episode Number */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-gray-300 mb-1.5">Sezon <span className="text-purple-400">*</span></label>
                    <select
                      value={form.seasonNumber}
                      onChange={(e) => setForm((f) => ({ ...f, seasonNumber: Number(e.target.value) }))}
                      className={inputClass()}
                    >
                      {seasonOptions.map((s) => (
                        <option key={s} value={s}>Sezon {s}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-300 mb-1.5">Bölüm No <span className="text-purple-400">*</span></label>
                    <input
                      type="number"
                      min={1}
                      value={form.episodeNumber}
                      onChange={(e) => setForm((f) => ({ ...f, episodeNumber: Number(e.target.value) }))}
                      className={inputClass()}
                    />
                  </div>
                </div>

                {/* Title */}
                <div>
                  <label className="block text-xs font-medium text-gray-300 mb-1.5">Bölüm Başlığı <span className="text-purple-400">*</span></label>
                  <input
                    type="text"
                    placeholder="Bölüm adı..."
                    value={form.title}
                    onChange={(e) => {
                      setForm((f) => ({ ...f, title: e.target.value }));
                      setErrors((er) => ({ ...er, title: "" }));
                    }}
                    className={inputClass(errors.title)}
                  />
                  {errors.title && <p className="text-red-400 text-xs mt-1">{errors.title}</p>}
                </div>

                {/* Description */}
                <div>
                  <label className="block text-xs font-medium text-gray-300 mb-1.5">Açıklama</label>
                  <textarea
                    rows={2}
                    placeholder="Bölüm özeti..."
                    value={form.description}
                    onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                    className={inputClass() + " resize-none"}
                  />
                </div>

                {/* Duration */}
                <div>
                  <label className="block text-xs font-medium text-gray-300 mb-1.5">Süre</label>
                  <input
                    type="text"
                    placeholder="Örn: 45dk"
                    value={form.duration}
                    onChange={(e) => setForm((f) => ({ ...f, duration: e.target.value }))}
                    className={inputClass()}
                  />
                </div>

                {/* Thumbnail URL */}
                <div>
                  <label className="block text-xs font-medium text-gray-300 mb-1.5">Bölüm Kapak Görseli URL</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="https://..."
                      value={form.thumbnail}
                      onChange={(e) => setForm((f) => ({ ...f, thumbnail: e.target.value }))}
                      className={inputClass() + " flex-1"}
                    />
                    {form.thumbnail && (
                      <img
                        src={form.thumbnail}
                        alt="preview"
                        className="w-16 h-10 object-cover rounded-lg border border-zinc-700 flex-shrink-0"
                        onError={(e) => (e.currentTarget.style.display = "none")}
                      />
                    )}
                  </div>
                </div>

                {/* ===== VIDEO URL ===== */}
                <div className="bg-purple-900/10 rounded-xl border border-purple-800/30 overflow-hidden">
                  <div className="flex items-center justify-between px-3 py-2.5 border-b border-purple-800/20">
                    <div className="flex items-center gap-2">
                      <Link size={14} className="text-purple-400" />
                      <span className="text-white text-xs font-semibold">Video Linki</span>
                    </div>
                    <button
                      onClick={() => setShowHelp(!showHelp)}
                      className="text-[10px] text-blue-400 hover:text-blue-300 flex items-center gap-1"
                    >
                      <Info size={10} />
                      Yardım
                    </button>
                  </div>

                  <div className="p-3 space-y-3">
                    {showHelp && (
                      <div className="space-y-2">
                        <div className="bg-purple-500/10 border border-purple-500/30 rounded-lg p-3">
                          <p className="text-purple-300 text-[10px] font-semibold mb-1.5">☁️ RaiDrive / Yerel Dosya:</p>
                          <div className="bg-zinc-900 rounded p-2 font-mono text-[9px] text-zinc-300 space-y-0.5">
                            <p>Z:\Series\S01E01.mkv</p>
                            <p>\\server\media\ep1.mp4</p>
                            <p>file:///D:/Videos/ep.mkv</p>
                          </div>
                          <p className="text-purple-200/50 text-[9px] mt-1.5">✓ Dual ses ✓ Altyazı ✓ MKV</p>
                        </div>
                      </div>
                    )}

                    {/* Gizli dosya input */}
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="video/*,.mkv,.avi,.mov,.m4v,.ts,.wmv"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        try {
                          const { storeFile } = await import("../../services/fileStorage");
                          const key = `ep_${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
                          await storeFile(key, file);
                          const idbUrl = `idb://${key}`;
                          setForm((f) => ({ ...f, videoUrl: idbUrl, _fileName: file.name } as any));
                        } catch {
                          const blobUrl = URL.createObjectURL(file);
                          setForm((f) => ({ ...f, videoUrl: blobUrl, _fileName: file.name } as any));
                        }
                        e.target.value = "";
                      }}
                    />
                    {/* Dosyadan Seç + Link girişi yan yana */}
                    <div className="flex gap-2">
                      <button
                        onClick={() => fileInputRef.current?.click()}
                        className="flex items-center gap-1.5 px-3 py-2.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-[11px] font-semibold transition-all whitespace-nowrap flex-shrink-0"
                      >
                        <FolderOpen size={12} />
                        Dosyadan Seç
                      </button>
                      <div className="relative flex-1">
                        <input
                          type="text"
                          placeholder="veya link: Z:\Series\S01E01.mkv, https://..."
                          value={form.videoUrl.startsWith("idb://") ? `📁 ${(form as any)._fileName || "video dosyası"}` : form.videoUrl}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (!val.startsWith("📁")) setForm((f) => ({ ...f, videoUrl: val, _fileName: "" } as any));
                          }}
                          className={inputClass() + " pr-8 text-xs"}
                        />
                        {form.videoUrl && (
                          <button
                            onClick={() => setForm((f) => ({ ...f, videoUrl: "", _fileName: "" } as any))}
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300"
                          >
                            <X size={12} />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Dosya kaydedildi bildirimi */}
                    {form.videoUrl?.startsWith("idb://") && (
                      <div className="flex items-center gap-2 bg-green-500/10 border border-green-500/30 rounded-lg px-2.5 py-1.5">
                        <CheckCircle size={10} className="text-green-400 flex-shrink-0" />
                        <span className="text-green-300 text-[10px] font-medium truncate">
                          {(form as any)._fileName || "Dosya seçildi"} — kalıcı kaydedildi ✓
                        </span>
                      </div>
                    )}

                    {urlType && urlType !== "idb" && (
                      <div className="flex items-center gap-1.5">
                        <CheckCircle size={11} className="text-green-400" />
                        <span className={`text-[10px] font-medium ${getUrlTypeColor(urlType)}`}>
                          {getUrlTypeLabel(urlType)}
                        </span>
                      </div>
                    )}

                    {/* Preview Toggle */}
                    {form.videoUrl && (
                      <button
                        onClick={() => setShowPreview(!showPreview)}
                        className="text-[10px] text-zinc-400 hover:text-zinc-200 flex items-center gap-1 transition-colors"
                      >
                        <Play size={10} />
                        {showPreview ? "Önizlemeyi Gizle" : "Videoyu Önizle"}
                      </button>
                    )}

                    {showPreview && form.videoUrl && (
                      <div className="rounded-xl overflow-hidden border border-zinc-700">
                        {urlType === "idb" ? (
                          <IdbVideoPreview idbUrl={form.videoUrl} />
                        ) : (urlType === "localfile" || urlType === "raidrive" || urlType === "network" || urlType === "direct") ? (
                          <video
                            src={embedPreview || form.videoUrl}
                            controls
                            className="w-full bg-black"
                            style={{ maxHeight: "180px" }}
                          />
                        ) : embedPreview ? (
                          <div className="relative w-full" style={{ paddingTop: "56.25%" }}>
                            <iframe
                              src={embedPreview}
                              className="absolute inset-0 w-full h-full border-0"
                              allow="autoplay; fullscreen"
                              allowFullScreen
                              title="episode preview"
                            />
                          </div>
                        ) : null}
                      </div>
                    )}
                  </div>
                </div>

                {/* Save Button */}
                <button
                  onClick={handleSave}
                  className={`w-full flex items-center justify-center gap-2 py-3 rounded-xl font-semibold text-sm transition-all ${
                    saved
                      ? "bg-green-600 text-white"
                      : "bg-purple-600 hover:bg-purple-700 text-white"
                  }`}
                >
                  <Save size={15} />
                  {saved ? "✓ Kaydedildi!" : editingEpisode ? "Bölümü Güncelle" : "Bölümü Ekle"}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* TMDB Episode Fetcher Modal */}
      {showTMDBFetcher && (
        <TMDBEpisodeFetcher
          seriesTitle={movie.title}
          maxSeasons={movie.seasons ?? 1}
          existingEpisodeIds={existingEpisodeIds}
          onImport={handleTMDBImport}
          onClose={() => setShowTMDBFetcher(false)}
        />
      )}
    </>
  );
}
