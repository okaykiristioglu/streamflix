import { useState, useRef } from "react";
import {
  Download, Upload, X, CheckCircle, AlertCircle,
  Database, Clock, Film, Tv, HardDrive, Shield,
  RotateCcw, FileJson, Info, ChevronDown, ChevronUp
} from "lucide-react";
import { useMovies } from "../../context/MoviesContext";
import { apiBackup } from "../../services/api";

interface BackupRestoreProps {
  onClose: () => void;
}

interface BackupData {
  version: string;
  createdAt: string;
  appName: string;
  metadata: {
    movieCount: number;
    seriesCount: number;
    totalEpisodes: number;
  };
  movies: any[];
  tmdbApiKey: string | null;
  userPreferences: {
    watchlist: any[];
    liked: any[];
  };
}

type Status = "idle" | "backing-up" | "restoring" | "success" | "error";

export function BackupRestore({ onClose }: BackupRestoreProps) {
  const { movies, restoreFromBackup } = useMovies();
  const [status, setStatus] = useState<Status>("idle");
  const [message, setMessage] = useState("");
  const [backupInfo, setBackupInfo] = useState<BackupData | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [restoreConfirm, setRestoreConfirm] = useState(false);
  const [pendingRestore, setPendingRestore] = useState<BackupData | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const movieCount = movies.filter((m) => m.type === "movie").length;
  const seriesCount = movies.filter((m) => m.type === "series").length;
  const totalEpisodes = movies.reduce((acc, m) => acc + (m.episodes?.length ?? 0), 0);
  const videoCount = movies.filter((m) => m.videoUrl).length +
    movies.reduce((acc, m) => acc + (m.episodes?.filter((e) => e.videoUrl).length ?? 0), 0);

  // ─── YEDEKLEME ───────────────────────────────────────────────────────────
  const handleBackup = async () => {
    setStatus("backing-up");
    setMessage("Veriler hazırlanıyor...");

    try {
      await new Promise((r) => setTimeout(r, 300));

      let backup: BackupData;
      try {
        // Sunucu API'sinden yedek al
        backup = await apiBackup();
        // metadata yoksa hesapla
        if (!backup.metadata) {
          backup.metadata = { movieCount, seriesCount, totalEpisodes };
        }
        if (!backup.appName) backup.appName = "StreamFlix";
      } catch {
        // Sunucu yoksa localStorage'dan al
        const tmdbKey = localStorage.getItem("tmdb_api_key");
        let watchlist: any[] = [];
        let liked: any[] = [];
        try {
          watchlist = JSON.parse(localStorage.getItem("streamflix_watchlist") || "[]");
          liked = JSON.parse(localStorage.getItem("streamflix_liked") || "[]");
        } catch { }
        backup = {
          version: "1.0.0",
          createdAt: new Date().toISOString(),
          appName: "StreamFlix",
          metadata: { movieCount, seriesCount, totalEpisodes },
          movies,
          tmdbApiKey: tmdbKey,
          userPreferences: { watchlist, liked },
        };
      }

      setMessage("Dosya oluşturuluyor...");
      await new Promise((r) => setTimeout(r, 200));

      const json = JSON.stringify(backup, null, 2);
      const blob = new Blob([json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const date = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `streamflix_yedek_${date}.json`;
      a.click();
      URL.revokeObjectURL(url);

      setStatus("success");
      setMessage(`✅ Yedekleme tamamlandı! ${movieCount} film, ${seriesCount} dizi, ${totalEpisodes} bölüm kaydedildi.`);
    } catch (e: any) {
      setStatus("error");
      setMessage(`Yedekleme hatası: ${e?.message || "Bilinmeyen hata"}`);
    }
  };

  // ─── DOSYA SEÇ ───────────────────────────────────────────────────────────
  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setStatus("idle");
    setMessage("");
    setBackupInfo(null);
    setShowPreview(false);

    try {
      const text = await file.text();
      const data: BackupData = JSON.parse(text);

      // Validasyon
      if (!data.version || !data.movies || !Array.isArray(data.movies)) {
        setStatus("error");
        setMessage("Geçersiz yedek dosyası! Bu bir StreamFlix yedeği değil.");
        return;
      }
      if (data.appName !== "StreamFlix") {
        setStatus("error");
        setMessage("Bu dosya StreamFlix için oluşturulmamış.");
        return;
      }

      setBackupInfo(data);
    } catch {
      setStatus("error");
      setMessage("Dosya okunamadı. Geçerli bir JSON dosyası seçin.");
    }

    e.target.value = "";
  };

  // ─── GERİ YÜKLEME ────────────────────────────────────────────────────────
  const handleRestore = async () => {
    if (!pendingRestore) return;
    setRestoreConfirm(false);
    setStatus("restoring");

    try {
      setMessage("Film ve dizi verileri geri yükleniyor...");
      await new Promise((r) => setTimeout(r, 400));

      // restoreFromBackup: localStorage + React state günceller
      restoreFromBackup({
        movies: pendingRestore.movies,
        tmdbApiKey: pendingRestore.tmdbApiKey,
        userPreferences: pendingRestore.userPreferences,
      });

      setMessage("Veriler başarıyla geri yüklendi! Sayfa yenileniyor...");
      await new Promise((r) => setTimeout(r, 800));

      setStatus("success");
      const m = pendingRestore.metadata;
      setMessage(
        `✅ Geri yükleme tamamlandı! ${m.movieCount} film, ${m.seriesCount} dizi, ${m.totalEpisodes} bölüm yüklendi.`
      );
      setPendingRestore(null);
      setBackupInfo(null);

      // Sayfa yenile — tüm state'lerin (UserContext vs) temiz yüklenmesi için
      await new Promise((r) => setTimeout(r, 1000));
      window.location.reload();
    } catch (e: any) {
      setStatus("error");
      setMessage(`Geri yükleme hatası: ${e?.message || "Bilinmeyen hata"}`);
    }
  };

  const formatDate = (iso: string) => {
    try {
      return new Date(iso).toLocaleString("tr-TR", {
        day: "2-digit", month: "long", year: "numeric",
        hour: "2-digit", minute: "2-digit"
      });
    } catch { return iso; }
  };



  return (
    <div className="fixed inset-0 z-[400] flex items-center justify-center p-4"
      style={{ background: "rgba(0,0,0,0.85)", backdropFilter: "blur(16px)" }}>
      <div className="w-full max-w-2xl rounded-2xl border overflow-hidden"
        style={{ background: "#0a0a14", borderColor: "rgba(255,255,255,0.08)" }}>

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b"
          style={{ background: "linear-gradient(135deg, rgba(124,58,237,0.15) 0%, rgba(236,72,153,0.08) 100%)", borderColor: "rgba(255,255,255,0.08)" }}>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-600 to-pink-600 flex items-center justify-center shadow-[0_0_20px_rgba(124,58,237,0.4)]">
              <Database size={18} className="text-white" />
            </div>
            <div>
              <h2 className="text-white font-bold text-lg">Yedekleme & Geri Yükleme</h2>
              <p className="text-gray-500 text-xs">Tüm verilerinizi yedekleyin veya geri yükleyin</p>
            </div>
          </div>
          <button onClick={onClose}
            className="w-8 h-8 rounded-xl glass border border-white/8 flex items-center justify-center text-gray-400 hover:text-white transition-colors">
            <X size={16} />
          </button>
        </div>

        <div className="p-6 space-y-6 max-h-[75vh] overflow-y-auto">

          {/* Mevcut Durum */}
          <div className="rounded-2xl border p-4" style={{ background: "rgba(255,255,255,0.02)", borderColor: "rgba(255,255,255,0.06)" }}>
            <h3 className="text-white font-semibold text-sm mb-3 flex items-center gap-2">
              <Shield size={14} className="text-purple-400" />
              Mevcut Veri Durumu
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { icon: Film, label: "Film", value: movieCount, color: "blue" },
                { icon: Tv, label: "Dizi", value: seriesCount, color: "purple" },
                { icon: Database, label: "Bölüm", value: totalEpisodes, color: "pink" },
                { icon: HardDrive, label: "Videolu", value: videoCount, color: "green" },
              ].map(({ icon: Icon, label, value, color }) => (
                <div key={label} className="rounded-xl p-3 border text-center"
                  style={{ background: `rgba(var(--${color === "blue" ? "59,130,246" : color === "purple" ? "124,58,237" : color === "pink" ? "236,72,153" : "34,197,94"}), 0.06)`, borderColor: `rgba(var(--${color === "blue" ? "59,130,246" : color === "purple" ? "124,58,237" : color === "pink" ? "236,72,153" : "34,197,94"}), 0.15)` }}>
                  <Icon size={16} className={`mx-auto mb-1 ${color === "blue" ? "text-blue-400" : color === "purple" ? "text-purple-400" : color === "pink" ? "text-pink-400" : "text-green-400"}`} />
                  <p className="text-white font-bold text-lg">{value}</p>
                  <p className="text-gray-500 text-[10px]">{label}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Yedekleme */}
          <div className="rounded-2xl border p-5" style={{ background: "rgba(255,255,255,0.02)", borderColor: "rgba(255,255,255,0.06)" }}>
            <h3 className="text-white font-semibold text-sm mb-1 flex items-center gap-2">
              <Download size={14} className="text-green-400" />
              Yedek Al
            </h3>
            <p className="text-gray-600 text-xs mb-4">
              Tüm film, dizi, bölüm bilgileri ve ayarları bir JSON dosyasına kaydeder.
              Video dosyaları dahil değildir — sadece metadata ve linkler yedeklenir.
            </p>

            <div className="rounded-xl p-3 mb-4 border flex items-start gap-2"
              style={{ background: "rgba(59,130,246,0.06)", borderColor: "rgba(59,130,246,0.15)" }}>
              <Info size={13} className="text-blue-400 flex-shrink-0 mt-0.5" />
              <p className="text-blue-300 text-[11px]">
                Yedek dosyası şunları içerir: Film/dizi metadata, bölüm bilgileri,
                video URL'leri (idb:// ve file handle referansları dahil), TMDB API anahtarı,
                beğeni ve izleme listesi.
              </p>
            </div>

            <button
              onClick={handleBackup}
              disabled={status === "backing-up"}
              className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-green-600 to-emerald-600 hover:from-green-500 hover:to-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold px-6 py-3 rounded-xl transition-all text-sm shadow-[0_0_20px_rgba(34,197,94,0.2)]"
            >
              {status === "backing-up" ? (
                <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Yedekleniyor...</>
              ) : (
                <><Download size={16} /> Yedeği İndir (.json)</>
              )}
            </button>
          </div>

          {/* Geri Yükleme */}
          <div className="rounded-2xl border p-5" style={{ background: "rgba(255,255,255,0.02)", borderColor: "rgba(255,255,255,0.06)" }}>
            <h3 className="text-white font-semibold text-sm mb-1 flex items-center gap-2">
              <Upload size={14} className="text-purple-400" />
              Geri Yükle
            </h3>
            <p className="text-gray-600 text-xs mb-4">
              Daha önce aldığınız yedek dosyasını seçerek tüm verileri geri yükleyin.
              Mevcut veriler silinip yedeğinizle değiştirilecektir.
            </p>

            <input ref={fileRef} type="file" accept=".json" onChange={handleFileSelect} className="hidden" />

            <button
              onClick={() => fileRef.current?.click()}
              className="w-full flex items-center justify-center gap-2 glass border border-purple-500/30 hover:border-purple-500/60 text-purple-300 hover:text-white font-semibold px-6 py-3 rounded-xl transition-all text-sm hover:bg-purple-500/10"
            >
              <FileJson size={16} />
              Yedek Dosyası Seç (.json)
            </button>

            {/* Yedek Önizleme */}
            {backupInfo && (
              <div className="mt-4 rounded-xl border overflow-hidden"
                style={{ background: "rgba(124,58,237,0.06)", borderColor: "rgba(124,58,237,0.2)" }}>
                <button
                  onClick={() => setShowPreview(!showPreview)}
                  className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-white/5 transition-colors"
                >
                  <div className="flex items-center gap-2">
                    <CheckCircle size={14} className="text-green-400" />
                    <span className="text-white text-sm font-semibold">Yedek Dosyası Okundu</span>
                  </div>
                  {showPreview ? <ChevronUp size={14} className="text-gray-400" /> : <ChevronDown size={14} className="text-gray-400" />}
                </button>

                {showPreview && (
                  <div className="px-4 pb-4 space-y-3 border-t" style={{ borderColor: "rgba(124,58,237,0.15)" }}>
                    <div className="grid grid-cols-2 gap-2 mt-3">
                      {[
                        { label: "Oluşturulma", value: formatDate(backupInfo.createdAt), icon: Clock },
                        { label: "Versiyon", value: backupInfo.version, icon: Shield },
                        { label: "Film Sayısı", value: backupInfo.metadata.movieCount, icon: Film },
                        { label: "Dizi Sayısı", value: backupInfo.metadata.seriesCount, icon: Tv },
                        { label: "Bölüm Sayısı", value: backupInfo.metadata.totalEpisodes, icon: Database },
                        { label: "TMDB Key", value: backupInfo.tmdbApiKey ? "✅ Var" : "❌ Yok", icon: Shield },
                      ].map(({ label, value, icon: Icon }) => (
                        <div key={label} className="flex items-center gap-2 text-xs">
                          <Icon size={11} className="text-purple-400 flex-shrink-0" />
                          <span className="text-gray-500">{label}:</span>
                          <span className="text-white font-medium">{value}</span>
                        </div>
                      ))}
                    </div>

                    <div className="rounded-xl p-3 border mt-2"
                      style={{ background: "rgba(249,115,22,0.06)", borderColor: "rgba(249,115,22,0.2)" }}>
                      <p className="text-orange-300 text-[11px] flex items-start gap-1.5">
                        <AlertCircle size={11} className="flex-shrink-0 mt-0.5" />
                        Geri yükleme yapılırsa mevcut <strong>{movieCount} film</strong> ve <strong>{seriesCount} dizi</strong> verisi
                        silinip yedeğinizle değiştirilecektir.
                      </p>
                    </div>

                    <button
                      onClick={() => { setPendingRestore(backupInfo); setRestoreConfirm(true); }}
                      disabled={status === "restoring"}
                      className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-purple-600 to-violet-600 hover:from-purple-500 hover:to-violet-500 disabled:opacity-50 text-white font-semibold px-6 py-3 rounded-xl transition-all text-sm shadow-[0_0_20px_rgba(124,58,237,0.3)]"
                    >
                      {status === "restoring" ? (
                        <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Geri Yükleniyor...</>
                      ) : (
                        <><RotateCcw size={16} /> Bu Yedeği Geri Yükle</>
                      )}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Durum Mesajı */}
          {message && (
            <div className={`rounded-xl p-4 border flex items-start gap-3 ${status === "success"
              ? "bg-green-500/8 border-green-500/20"
              : status === "error"
                ? "bg-red-500/8 border-red-500/20"
                : "bg-blue-500/8 border-blue-500/20"
              }`}>
              {status === "success" ? (
                <CheckCircle size={16} className="text-green-400 flex-shrink-0 mt-0.5" />
              ) : status === "error" ? (
                <AlertCircle size={16} className="text-red-400 flex-shrink-0 mt-0.5" />
              ) : (
                <div className="w-4 h-4 border-2 border-blue-400/30 border-t-blue-400 rounded-full animate-spin flex-shrink-0 mt-0.5" />
              )}
              <p className={`text-sm ${status === "success" ? "text-green-300" : status === "error" ? "text-red-300" : "text-blue-300"}`}>
                {message}
              </p>
            </div>
          )}

          {/* Bilgi Kutusu */}
          <div className="rounded-xl p-4 border" style={{ background: "rgba(255,255,255,0.02)", borderColor: "rgba(255,255,255,0.05)" }}>
            <h4 className="text-gray-400 text-xs font-semibold mb-2 flex items-center gap-1.5">
              <Info size={11} /> Yedekleme Hakkında
            </h4>
            <div className="space-y-1.5">
              {[
                "📋 Yedek dosyası tüm film/dizi bilgilerini içerir",
                "🔑 TMDB API anahtarınız da yedeklenir",
                "❤️ Beğeni ve izleme listeniz korunur",
                "🎬 Video dosyaları yedeklenmez (sadece yol bilgileri)",
                "📁 RaiDrive/yerel dosya referansları da kaydedilir",
                "🔄 Farklı bilgisayarda kullanmak için video linklerini güncellemeniz gerekir",
              ].map((item) => (
                <p key={item} className="text-gray-600 text-[11px]">{item}</p>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Onay Modalı */}
      {restoreConfirm && pendingRestore && (
        <div className="fixed inset-0 z-[500] flex items-center justify-center p-4"
          style={{ background: "rgba(0,0,0,0.7)", backdropFilter: "blur(8px)" }}>
          <div className="w-full max-w-sm rounded-2xl border p-6"
            style={{ background: "#0d0d1a", borderColor: "rgba(249,115,22,0.3)" }}>
            <div className="w-12 h-12 rounded-xl bg-orange-500/15 border border-orange-500/25 flex items-center justify-center mx-auto mb-4">
              <AlertCircle size={22} className="text-orange-400" />
            </div>
            <h3 className="text-white font-bold text-center text-lg mb-2">Emin misiniz?</h3>
            <p className="text-gray-400 text-sm text-center mb-1">
              Mevcut <strong className="text-white">{movieCount} film</strong> ve{" "}
              <strong className="text-white">{seriesCount} dizi</strong> silinip
            </p>
            <p className="text-gray-400 text-sm text-center mb-5">
              yedeğinizdeki <strong className="text-white">{pendingRestore.metadata.movieCount} film</strong> ve{" "}
              <strong className="text-white">{pendingRestore.metadata.seriesCount} dizi</strong> ile değiştirilecek.
            </p>
            <p className="text-xs text-center text-orange-400 mb-5">
              📅 Yedek tarihi: {formatDate(pendingRestore.createdAt)}
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => { setRestoreConfirm(false); setPendingRestore(null); }}
                className="flex-1 glass border border-white/10 text-gray-300 hover:text-white font-medium py-2.5 rounded-xl transition-all text-sm"
              >
                İptal
              </button>
              <button
                onClick={handleRestore}
                className="flex-1 bg-gradient-to-r from-orange-600 to-red-600 hover:from-orange-500 hover:to-red-500 text-white font-bold py-2.5 rounded-xl transition-all text-sm"
              >
                Evet, Geri Yükle
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
