import { useState, useEffect, useRef } from "react";
import { useMovies } from "../../context/MoviesContext";
import { Movie } from "../../data/movies";
import { X, Film, Tv, Save, ImageIcon, Info, Link, CheckCircle, FolderOpen, Sparkles } from "lucide-react";
import { TMDBSearch, TMDBFilledData } from "./TMDBSearch";
import { getFile } from "../../services/fileStorage";

// IDB URL'den video önizleme bileşeni
function IdbVideoPreview({ idbUrl }: { idbUrl: string }) {
  const [src, setSrc] = useState<string>("");
  useEffect(() => {
    if (!idbUrl.startsWith("idb://")) { setSrc(idbUrl); return; }
    const key = idbUrl.replace("idb://", "");
    getFile(key).then((file) => {
      if (file) setSrc(URL.createObjectURL(file));
    });
    return () => { if (src.startsWith("blob:")) URL.revokeObjectURL(src); };
  }, [idbUrl]);
  if (!src) return (
    <div className="flex items-center justify-center h-24 rounded-xl bg-zinc-900 border border-zinc-700">
      <div className="flex flex-col items-center gap-2">
        <div className="w-5 h-5 border-2 border-purple-500 border-t-transparent rounded-full animate-spin" />
        <span className="text-zinc-500 text-xs">Yükleniyor...</span>
      </div>
    </div>
  );
  return (
    <div className="relative w-full rounded-xl overflow-hidden bg-zinc-900 border border-zinc-700">
      <video src={src} controls className="w-full rounded-xl" style={{ maxHeight: "200px" }} />
    </div>
  );
}

interface MovieFormModalProps {
  movie: Movie | null;
  onClose: () => void;
}

const GENRE_OPTIONS = [
  "Aksiyon", "Dram", "Komedi", "Gerilim", "Korku", "Bilim Kurgu",
  "Romantik", "Macera", "Suç", "Gizem", "Tarih", "Animasyon",
  "Belgesel", "Müzik", "Aile",
];

const RATING_OPTIONS = ["7+", "13+", "16+", "18+"];

const emptyForm = {
  title: "",
  description: "",
  genre: [] as string[],
  year: new Date().getFullYear(),
  rating: "13+",
  score: 7.0,
  duration: "",
  thumbnail: "",
  backdrop: "",
  isTrending: false,
  isNew: false,
  type: "movie" as "movie" | "series",
  seasons: 1,
  videoUrl: "",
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
  return url;
}

function detectUrlType(url: string): "idb" | "raidrive" | "localfile" | "network" | "gdrive" | "youtube" | "direct" | "other" | null {
  if (!url) return null;
  if (url.startsWith("idb://")) return "idb";
  if (url.startsWith("blob:")) return "idb";
  if (url.startsWith("\\\\") || (url.startsWith("//") && !url.startsWith("http"))) return "network";
  if (/^[A-Za-z]:[/\\]/.test(url)) return "localfile";
  if (url.startsWith("file://")) return "raidrive";
  if (url.includes("drive.google.com")) return "gdrive";
  if (url.includes("youtube.com") || url.includes("youtu.be")) return "youtube";
  if (url.match(/\.(mp4|webm|ogg|mkv|avi|mov)(\?.*)?$/i)) return "direct";
  return "other";
}

function getUrlTypeLabel(t: ReturnType<typeof detectUrlType>): string {
  if (t === "idb") return "✅ Dosya seçildi — IndexedDB'ye kaydedildi";
  if (t === "raidrive") return "☁️ RaiDrive — dosya yolu algılandı";
  if (t === "localfile") return "💾 Yerel dosya yolu algılandı";
  if (t === "network") return "🌐 Ağ sürücüsü yolu algılandı";
  if (t === "gdrive") return "📁 Google Drive linki — otomatik dönüştürülecek";
  if (t === "youtube") return "▶️ YouTube linki — otomatik dönüştürülecek";
  if (t === "direct") return "🎬 Direkt video linki";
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

export function MovieFormModal({ movie, onClose }: MovieFormModalProps) {
  const { addMovie, updateMovie } = useMovies();
  const [form, setForm] = useState(emptyForm);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const [showVideoHelp, setShowVideoHelp] = useState(false);
  const [tmdbApiKey, setTmdbApiKey] = useState("");
  const [showTMDB, setShowTMDB] = useState(false);
  const [tmdbFilled, setTmdbFilled] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const savedKey = localStorage.getItem("tmdb_api_key");
    if (savedKey) setTmdbApiKey(savedKey);
  }, []);

  useEffect(() => {
    if (movie) {
      setForm({
        title: movie.title,
        description: movie.description,
        genre: movie.genre,
        year: movie.year,
        rating: movie.rating,
        score: movie.score,
        duration: movie.duration ?? "",
        thumbnail: movie.thumbnail,
        backdrop: movie.backdrop,
        isTrending: movie.isTrending ?? false,
        isNew: movie.isNew ?? false,
        type: movie.type,
        seasons: movie.seasons ?? 1,
        videoUrl: movie.videoUrl ?? "",
      });
    } else {
      setForm(emptyForm);
    }
  }, [movie]);

  const handleTMDBFill = (data: TMDBFilledData) => {
    setForm((prev) => ({
      ...prev,
      title: data.title,
      description: data.description,
      genre: data.genre,
      year: data.year,
      rating: data.rating,
      score: data.score,
      duration: data.duration,
      thumbnail: data.thumbnail,
      backdrop: data.backdrop,
      type: data.type,
      seasons: data.seasons ?? prev.seasons,
    }));
    setErrors({});
    setTmdbFilled(true);
    setShowTMDB(false);
    setTimeout(() => setTmdbFilled(false), 3000);
  };

  const validate = () => {
    const e: Record<string, string> = {};
    if (!form.title.trim()) e.title = "Başlık zorunlu.";
    if (!form.description.trim()) e.description = "Açıklama zorunlu.";
    if (form.genre.length === 0) e.genre = "En az bir tür seçin.";
    if (!form.thumbnail.trim()) e.thumbnail = "Kapak görseli URL zorunlu.";
    if (!form.backdrop.trim()) e.backdrop = "Arka plan görseli URL zorunlu.";
    if (form.score < 0 || form.score > 10) e.score = "Puan 0-10 arasında olmalı.";
    if (form.type === "movie" && !form.duration.trim()) e.duration = "Süre zorunlu.";
    return e;
  };

  const handleSubmit = () => {
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length > 0) return;

    // idb:// veya blob: URL'leri trim etme
    const cleanVideoUrl = form.videoUrl.startsWith("idb://") || form.videoUrl.startsWith("blob:")
      ? form.videoUrl
      : form.videoUrl.trim();

    const data = {
      title: form.title.trim(),
      description: form.description.trim(),
      genre: form.genre,
      year: form.year,
      rating: form.rating,
      score: Number(form.score),
      duration: form.type === "movie" ? form.duration.trim() : `${form.seasons} Sezon`,
      thumbnail: form.thumbnail.trim(),
      backdrop: form.backdrop.trim(),
      isTrending: form.isTrending,
      isNew: form.isNew,
      type: form.type,
      seasons: form.type === "series" ? form.seasons : undefined,
      videoUrl: form.type === "movie" ? cleanVideoUrl : undefined,
      episodes: movie?.episodes ?? (form.type === "series" ? [] : undefined),
    };

    if (movie) {
      updateMovie({ ...data, id: movie.id });
    } else {
      addMovie(data);
    }

    setSaved(true);
    setTimeout(() => {
      setSaved(false);
      onClose();
    }, 800);
  };

  const toggleGenre = (g: string) => {
    setForm((prev) => ({
      ...prev,
      genre: prev.genre.includes(g) ? prev.genre.filter((x) => x !== g) : [...prev.genre, g],
    }));
    setErrors((e) => ({ ...e, genre: "" }));
  };

  const urlType = detectUrlType(form.videoUrl);
  const embedPreview = convertPreviewUrl(form.videoUrl);

  const Field = ({
    label,
    error,
    children,
    required,
  }: {
    label: string;
    error?: string;
    children: React.ReactNode;
    required?: boolean;
  }) => (
    <div>
      <label className="block text-sm font-medium text-gray-300 mb-1.5">
        {label} {required && <span className="text-red-500">*</span>}
      </label>
      {children}
      {error && <p className="text-red-400 text-xs mt-1">{error}</p>}
    </div>
  );

  const inputClass = (err?: string) =>
    `w-full bg-zinc-800 border ${
      err ? "border-red-500" : "border-zinc-700"
    } text-white placeholder-gray-500 rounded-lg px-3 py-2.5 text-sm outline-none focus:border-red-500 transition-colors`;

  return (
    <div
      className="fixed inset-0 z-[300] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="w-full max-w-2xl bg-zinc-900 rounded-2xl border border-zinc-800 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800 flex-shrink-0">
          <div>
            <h2 className="text-white font-bold text-lg">
              {movie ? "✏️ İçeriği Düzenle" : "➕ Yeni İçerik Ekle"}
            </h2>
            <p className="text-gray-400 text-xs mt-0.5">
              {movie ? "Mevcut içeriği güncelleyin" : "Platforma yeni içerik ekleyin"}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {/* TMDB Toggle Butonu */}
            <button
              onClick={() => setShowTMDB(!showTMDB)}
              className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold transition-all border ${
                showTMDB
                  ? "bg-blue-600 border-blue-500 text-white"
                  : "bg-blue-600/10 border-blue-600/30 text-blue-400 hover:bg-blue-600/20"
              }`}
            >
              <Sparkles size={13} />
              TMDB ile Doldur
            </button>
            <button
              onClick={onClose}
              className="w-9 h-9 flex items-center justify-center rounded-full bg-zinc-800 hover:bg-zinc-700 text-gray-400 hover:text-white transition-all"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="overflow-y-auto flex-1 px-6 py-5 space-y-5">

          {/* TMDB Başarı Mesajı */}
          {tmdbFilled && (
            <div className="flex items-center gap-3 bg-green-500/10 border border-green-500/30 rounded-xl px-4 py-3">
              <div className="w-8 h-8 bg-green-500/20 rounded-full flex items-center justify-center flex-shrink-0">
                <CheckCircle size={16} className="text-green-400" />
              </div>
              <div>
                <p className="text-green-400 text-sm font-semibold">TMDB'den otomatik dolduruldu! ✨</p>
                <p className="text-green-400/70 text-xs">Bilgiler başarıyla çekildi. Sadece video linkini eklemeniz yeterli.</p>
              </div>
            </div>
          )}

          {/* TMDB Arama Paneli */}
          {showTMDB && (
            <TMDBSearch
              apiKey={tmdbApiKey}
              onFill={handleTMDBFill}
              onApiKeyChange={setTmdbApiKey}
            />
          )}

          {/* Type Switcher */}
          <Field label="İçerik Türü" required>
            <div className="flex gap-3">
              {(["movie", "series"] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setForm((f) => ({ ...f, type: t }))}
                  className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl border-2 font-semibold text-sm transition-all ${
                    form.type === t
                      ? t === "movie"
                        ? "border-blue-500 bg-blue-500/20 text-blue-400"
                        : "border-purple-500 bg-purple-500/20 text-purple-400"
                      : "border-zinc-700 text-gray-400 hover:border-zinc-500"
                  }`}
                >
                  {t === "movie" ? <Film size={18} /> : <Tv size={18} />}
                  {t === "movie" ? "Film" : "Dizi"}
                </button>
              ))}
            </div>
          </Field>

          {/* Title */}
          <Field label="Başlık" error={errors.title} required>
            <input
              type="text"
              placeholder="İçerik başlığı..."
              value={form.title}
              onChange={(e) => {
                setForm((f) => ({ ...f, title: e.target.value }));
                setErrors((er) => ({ ...er, title: "" }));
              }}
              className={inputClass(errors.title)}
            />
          </Field>

          {/* Description */}
          <Field label="Açıklama" error={errors.description} required>
            <textarea
              rows={3}
              placeholder="İçerik hakkında kısa bir açıklama..."
              value={form.description}
              onChange={(e) => {
                setForm((f) => ({ ...f, description: e.target.value }));
                setErrors((er) => ({ ...er, description: "" }));
              }}
              className={inputClass(errors.description) + " resize-none"}
            />
          </Field>

          {/* Genres */}
          <Field label="Türler" error={errors.genre} required>
            <div className="flex flex-wrap gap-2">
              {GENRE_OPTIONS.map((g) => (
                <button
                  key={g}
                  onClick={() => toggleGenre(g)}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all ${
                    form.genre.includes(g)
                      ? "bg-red-600 border-red-600 text-white"
                      : "bg-zinc-800 border-zinc-700 text-gray-300 hover:border-zinc-500"
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>
          </Field>

          {/* Row: Year + Rating + Score */}
          <div className="grid grid-cols-3 gap-4">
            <Field label="Yıl" required>
              <input
                type="number"
                min={1900}
                max={2030}
                value={form.year}
                onChange={(e) => setForm((f) => ({ ...f, year: Number(e.target.value) }))}
                className={inputClass()}
              />
            </Field>
            <Field label="Yaş Sınırı" required>
              <select
                value={form.rating}
                onChange={(e) => setForm((f) => ({ ...f, rating: e.target.value }))}
                className={inputClass() + " cursor-pointer"}
              >
                {RATING_OPTIONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="IMDb Puanı" error={errors.score} required>
              <input
                type="number"
                step={0.1}
                min={0}
                max={10}
                value={form.score}
                onChange={(e) => {
                  setForm((f) => ({ ...f, score: Number(e.target.value) }));
                  setErrors((er) => ({ ...er, score: "" }));
                }}
                className={inputClass(errors.score)}
              />
            </Field>
          </div>

          {/* Duration or Seasons */}
          {form.type === "movie" ? (
            <Field label="Süre" error={errors.duration} required>
              <input
                type="text"
                placeholder="Örn: 2s 30dk"
                value={form.duration}
                onChange={(e) => {
                  setForm((f) => ({ ...f, duration: e.target.value }));
                  setErrors((er) => ({ ...er, duration: "" }));
                }}
                className={inputClass(errors.duration)}
              />
            </Field>
          ) : (
            <Field label="Sezon Sayısı" required>
              <input
                type="number"
                min={1}
                max={50}
                value={form.seasons}
                onChange={(e) => setForm((f) => ({ ...f, seasons: Number(e.target.value) }))}
                className={inputClass()}
              />
            </Field>
          )}

          {/* ===== VIDEO URL BÖLÜMÜ ===== */}
          {form.type === "movie" && (
            <div className="bg-zinc-800/60 rounded-xl border border-zinc-700 overflow-hidden">
              {/* Video Başlık */}
              <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-700">
                <div className="flex items-center gap-2">
                  <Link size={16} className="text-red-400" />
                  <span className="text-white text-sm font-semibold">Video Linki</span>
                  <span className="text-xs text-zinc-500">(opsiyonel)</span>
                </div>
                <button
                  onClick={() => setShowVideoHelp(!showVideoHelp)}
                  className="text-xs text-blue-400 hover:text-blue-300 flex items-center gap-1 transition-colors"
                >
                  <Info size={12} />
                  Nasıl eklenir?
                </button>
              </div>

              <div className="p-4 space-y-4">
                {/* Yardım Kutusu */}
                {showVideoHelp && (
                  <div className="space-y-3">
                    <div className="bg-purple-500/10 border border-purple-500/30 rounded-xl p-4">
                      <p className="text-purple-300 text-xs font-semibold mb-2">☁️ RaiDrive / Ağ Sürücüsü (Önerilen)</p>
                      <p className="text-purple-200/70 text-xs mb-2">RaiDrive ile bulut depolamayı yerel sürücü olarak bağlayın, sonra dosya yolunu yapıştırın:</p>
                      <div className="bg-zinc-900 rounded-lg p-2.5 font-mono text-[10px] text-zinc-300 space-y-1">
                        <p>Z:\Films\Inception.mkv</p>
                        <p>\\NAS-server\media\film.mp4</p>
                        <p>file:///D:/Videos/film.mkv</p>
                      </div>
                      <p className="text-purple-200/50 text-[10px] mt-2">✓ Dual ses ✓ Altyazı ✓ MKV ✓ Tam kontrol</p>
                    </div>
                    <div className="bg-zinc-800 rounded-xl p-3">
                      <p className="text-zinc-300 text-xs font-semibold mb-1.5">🎬 Desteklenen Formatlar</p>
                      <div className="flex flex-wrap gap-1.5">
                        {["MKV", "MP4", "WebM", "AVI", "MOV", "M4V", "Google Drive", "YouTube"].map((f) => (
                          <span key={f} className="bg-zinc-700 text-zinc-300 text-[10px] px-2 py-0.5 rounded-full font-mono">{f}</span>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* URL Input */}
                <div>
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
                        const key = `movie_${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
                        await storeFile(key, file);
                        const idbUrl = `idb://${key}`;
                        setForm((f) => ({ ...f, videoUrl: idbUrl, _fileName: file.name } as any));
                      } catch (err) {
                        console.error("Dosya kaydedilemedi:", err);
                        // Fallback: blob URL kullan
                        const blobUrl = URL.createObjectURL(file);
                        setForm((f) => ({ ...f, videoUrl: blobUrl, _fileName: file.name } as any));
                      }
                      // Input'u sıfırla ki aynı dosya tekrar seçilebilsin
                      e.target.value = "";
                    }}
                  />
                  <div className="flex gap-2 mb-2">
                    <button
                      onClick={() => fileInputRef.current?.click()}
                      className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold transition-all whitespace-nowrap"
                    >
                      <FolderOpen size={14} />
                      Dosyadan Seç
                    </button>
                    <div className="relative flex-1">
                      <input
                        type="text"
                        placeholder="veya link: Z:\Films\film.mkv, https://..."
                        value={form.videoUrl.startsWith("idb://") ? `📁 ${(form as any)._fileName || form.videoUrl}` : form.videoUrl}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (!val.startsWith("📁")) setForm((f) => ({ ...f, videoUrl: val, _fileName: "" } as any));
                        }}
                        onFocus={(e) => {
                          if (form.videoUrl.startsWith("idb://")) e.target.select();
                        }}
                        className={inputClass() + " pr-8 text-xs"}
                      />
                      {form.videoUrl && (
                        <button
                          onClick={() => setForm((f) => ({ ...f, videoUrl: "", _fileName: "" } as any))}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300 transition-colors"
                        >
                          <X size={14} />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Dosya seçildi bildirimi */}
                  {form.videoUrl?.startsWith("idb://") && (
                    <div className="flex items-center gap-2 bg-green-500/10 border border-green-500/30 rounded-lg px-3 py-2 mb-2">
                      <CheckCircle size={12} className="text-green-400 flex-shrink-0" />
                      <span className="text-green-300 text-xs font-medium truncate">
                        {(form as any)._fileName || "Video dosyası seçildi"}
                      </span>
                      <span className="text-green-400/60 text-[10px] ml-auto flex-shrink-0 whitespace-nowrap">Kalıcı kaydedildi ✓</span>
                    </div>
                  )}

                  {urlType && urlType !== "idb" && (
                    <div className="flex items-center gap-2 mt-2">
                      <CheckCircle size={12} className="text-green-400" />
                      <span className={`text-xs font-medium ${getUrlTypeColor(urlType)}`}>
                        {getUrlTypeLabel(urlType)}
                      </span>
                    </div>
                  )}
                </div>

                {/* Önizleme */}
                {form.videoUrl && (
                  <div>
                    <p className="text-zinc-400 text-xs font-medium mb-2 flex items-center gap-1.5">
                      <ImageIcon size={11} /> Video Önizleme
                    </p>
                    {urlType === "idb" ? (
                      <IdbVideoPreview idbUrl={form.videoUrl} />
                    ) : (urlType === "localfile" || urlType === "raidrive" || urlType === "network" || urlType === "direct") ? (
                      <div className="relative w-full rounded-xl overflow-hidden bg-zinc-900 border border-zinc-700">
                        <video
                          src={embedPreview || form.videoUrl}
                          controls
                          className="w-full rounded-xl"
                          style={{ maxHeight: "200px" }}
                        />
                      </div>
                    ) : embedPreview ? (
                      <div className="relative w-full rounded-xl overflow-hidden bg-zinc-900 border border-zinc-700" style={{ paddingTop: "56.25%" }}>
                        <iframe
                          src={embedPreview}
                          className="absolute inset-0 w-full h-full border-0"
                          allow="autoplay; fullscreen"
                          allowFullScreen
                          title="video preview"
                        />
                      </div>
                    ) : null}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Dizi için video notu */}
          {form.type === "series" && (
            <div className="bg-purple-500/10 border border-purple-500/30 rounded-xl p-4">
              <div className="flex items-start gap-2">
                <Info size={14} className="text-purple-400 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-purple-300 text-sm font-semibold">Dizi Video Linkleri</p>
                  <p className="text-purple-200/70 text-xs mt-1">
                    Diziler için video linkleri bölüm bazında eklenir.
                    İçeriği kaydettikten sonra <strong className="text-purple-200">"Bölüm Yönetimi"</strong> sekmesinden
                    her bölüm için ayrı ayrı video linki ekleyebilirsiniz.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Thumbnail */}
          <Field label="Kapak Görseli URL (Dikey 2:3)" error={errors.thumbnail} required>
            <div className="flex gap-3">
              <input
                type="text"
                placeholder="https://image.tmdb.org/... veya https://..."
                value={form.thumbnail}
                onChange={(e) => {
                  setForm((f) => ({ ...f, thumbnail: e.target.value }));
                  setErrors((er) => ({ ...er, thumbnail: "" }));
                }}
                className={inputClass(errors.thumbnail) + " flex-1"}
              />
              {form.thumbnail && (
                <img
                  src={form.thumbnail}
                  alt="önizleme"
                  className="w-12 h-16 object-cover rounded-lg border border-zinc-700 flex-shrink-0"
                  onError={(e) => (e.currentTarget.style.display = "none")}
                />
              )}
            </div>
          </Field>

          {/* Backdrop */}
          <Field label="Arka Plan Görseli URL (Yatay 16:9)" error={errors.backdrop} required>
            <div className="flex gap-3">
              <input
                type="text"
                placeholder="https://image.tmdb.org/... veya https://..."
                value={form.backdrop}
                onChange={(e) => {
                  setForm((f) => ({ ...f, backdrop: e.target.value }));
                  setErrors((er) => ({ ...er, backdrop: "" }));
                }}
                className={inputClass(errors.backdrop) + " flex-1"}
              />
              {form.backdrop && (
                <img
                  src={form.backdrop}
                  alt="önizleme"
                  className="w-24 h-14 object-cover rounded-lg border border-zinc-700 flex-shrink-0"
                  onError={(e) => (e.currentTarget.style.display = "none")}
                />
              )}
            </div>
            <p className="text-gray-500 text-[11px] mt-1.5 flex items-center gap-1">
              <Info size={11} />
              TMDB ile doldurduğunuzda görseller otomatik eklenir.
            </p>
          </Field>

          {/* Flags */}
          <Field label="Etiketler">
            <div className="flex gap-4">
              {[
                { key: "isTrending", label: "🔥 Trend" },
                { key: "isNew", label: "✨ Yeni" },
              ].map(({ key, label }) => (
                <label key={key} className="flex items-center gap-2.5 cursor-pointer group">
                  <div
                    onClick={() =>
                      setForm((f) => ({ ...f, [key]: !f[key as keyof typeof f] }))
                    }
                    className={`w-11 h-6 rounded-full transition-all relative ${
                      form[key as keyof typeof form] ? "bg-red-600" : "bg-zinc-700"
                    }`}
                  >
                    <div
                      className={`absolute top-1 w-4 h-4 bg-white rounded-full shadow transition-all ${
                        form[key as keyof typeof form] ? "left-6" : "left-1"
                      }`}
                    />
                  </div>
                  <span className="text-gray-300 text-sm group-hover:text-white transition-colors">
                    {label}
                  </span>
                </label>
              ))}
            </div>
          </Field>

          {/* Preview Card */}
          {form.thumbnail && (
            <div className="bg-zinc-800 rounded-xl p-4 border border-zinc-700">
              <p className="text-gray-400 text-xs font-medium mb-3 flex items-center gap-1.5">
                <ImageIcon size={12} /> Kart Önizlemesi
              </p>
              <div className="flex gap-4">
                <div className="relative w-20 h-28 rounded-lg overflow-hidden flex-shrink-0">
                  <img
                    src={form.thumbnail}
                    alt="preview"
                    className="w-full h-full object-cover"
                    onError={(e) => (e.currentTarget.src = "")}
                  />
                  {form.isNew && (
                    <span className="absolute top-1 left-1 bg-red-600 text-white text-[9px] font-bold px-1 py-0.5 rounded">
                      YENİ
                    </span>
                  )}
                  {form.isTrending && !form.isNew && (
                    <span className="absolute top-1 left-1 bg-orange-500 text-white text-[9px] font-bold px-1 py-0.5 rounded">
                      TREND
                    </span>
                  )}
                  <div className="absolute top-1 right-1 bg-black/70 text-green-400 text-[9px] font-bold px-1 py-0.5 rounded">
                    ★ {form.score}
                  </div>
                  {form.videoUrl && (
                    <div className="absolute bottom-1 right-1 bg-red-600 rounded-full w-4 h-4 flex items-center justify-center">
                      <div className="w-0 h-0 border-l-[5px] border-l-white border-y-[3px] border-y-transparent ml-0.5" />
                    </div>
                  )}
                </div>
                <div>
                  <p className="text-white font-bold text-sm">{form.title || "Başlık..."}</p>
                  <p className="text-gray-400 text-xs mt-1">
                    {form.year} •{" "}
                    {form.type === "series" ? `${form.seasons} Sezon` : form.duration || "Süre"}
                  </p>
                  <div className="flex flex-wrap gap-1 mt-2">
                    {form.genre.slice(0, 2).map((g) => (
                      <span key={g} className="text-[10px] bg-zinc-700 text-gray-300 px-1.5 py-0.5 rounded">
                        {g}
                      </span>
                    ))}
                  </div>
                  <div className="flex items-center gap-2 mt-2">
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                        form.type === "series"
                          ? "bg-purple-500/20 text-purple-400"
                          : "bg-blue-500/20 text-blue-400"
                      }`}
                    >
                      {form.type === "series" ? "DİZİ" : "FİLM"}
                    </span>
                    {form.videoUrl && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-green-500/20 text-green-400">
                        ▶ Video Var
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-zinc-800 flex items-center justify-between flex-shrink-0 bg-zinc-900">
          <button
            onClick={onClose}
            className="px-5 py-2.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-gray-300 hover:text-white font-medium text-sm transition-all"
          >
            İptal
          </button>
          <button
            onClick={handleSubmit}
            className={`flex items-center gap-2 px-6 py-2.5 rounded-lg font-semibold text-sm transition-all ${
              saved
                ? "bg-green-600 text-white"
                : "bg-red-600 hover:bg-red-700 text-white"
            }`}
          >
            <Save size={16} />
            {saved ? "✓ Kaydedildi!" : movie ? "Güncelle" : "Ekle"}
          </button>
        </div>
      </div>
    </div>
  );
}
