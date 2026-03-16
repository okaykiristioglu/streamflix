import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  CheckCircle2,
  Clock3,
  FileSearch,
  FileVideo,
  FolderOpen,
  Home,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Server,
  Sparkles,
  Trash2,
  Tv,
  Film,
  X,
  Wifi,
  WifiOff,
  ChevronDown,
  ScanSearch,
  ListChecks,
  AlertTriangle,
} from "lucide-react";
import {
  addFolder,
  connectSSE,
  deleteFolder,
  getFolders,
  deleteUnmatched,
  getSystemStatus,
  getUnmatched,
  importUnmatchedByTmdb,
  searchUnmatchedTMDB,
  updateFolder,
  scanFolder,
  type BackendTMDBResult,
  type SystemLog,
  type UnmatchedItem,
  type WatchedFolder,
} from "../../services/watchedFolders";
import { API_BASE } from "../../services/api";

type TabKey = "folders" | "results" | "unmatched";

interface Props {
  onClose: () => void;
}

function FolderPicker({ onSelect, onClose }: { onSelect: (p: string) => void; onClose: () => void }) {
  const [currentPath, setCurrentPath] = useState("");
  const [items, setItems] = useState<{ name: string; path: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [history, setHistory] = useState<string[]>([]);

  const loadDir = async (p: string) => {
    setLoading(true);
    setError("");
    try {
      if (!p) {
        const res = await fetch(`${API_BASE}/api/fs/roots`);
        const roots = await res.json();
        setItems(roots.map((r: any) => ({ name: r.name, path: r.path })));
        setCurrentPath("");
      } else {
        const res = await fetch(`${API_BASE}/api/fs/list?path=${encodeURIComponent(p)}`);
        const list = await res.json();
        setItems(list.filter((i: any) => i.isDir));
        setCurrentPath(p);
      }
    } catch (e: any) {
      setError(e?.message || "Hata");
    }
    setLoading(false);
  };

  useEffect(() => { loadDir(""); }, []);

  const navigate = (p: string) => {
    setHistory((h) => [...h, currentPath]);
    loadDir(p);
  };

  const goBack = () => {
    const prev = history[history.length - 1] ?? "";
    setHistory((h) => h.slice(0, -1));
    loadDir(prev);
  };

  const pathParts = currentPath ? currentPath.replace(/\\/g, "/").split("/").filter(Boolean) : [];

  return (
    <div className="fixed inset-0 z-[700] flex items-center justify-center p-8" style={{ background: "rgba(0,0,0,0.85)" }} onClick={onClose}>
      <div className="w-full max-w-lg overflow-hidden rounded-3xl border" style={{ background: "#0d0d18", borderColor: "rgba(255,255,255,0.1)" }} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b px-5 py-4" style={{ borderColor: "rgba(255,255,255,0.08)" }}>
          <div className="flex items-center gap-2 text-white text-sm font-semibold"><Server size={16} className="text-purple-400" /> Sunucu Klasörü Seç</div>
          <button onClick={onClose} className="text-gray-500 hover:text-white"><X size={18} /></button>
        </div>
        <div className="flex flex-wrap items-center gap-1 border-b px-4 py-2" style={{ borderColor: "rgba(255,255,255,0.06)", background: "rgba(0,0,0,0.3)" }}>
          <button onClick={() => { setHistory([]); loadDir(""); }} className="rounded p-1 text-purple-400 hover:text-purple-300"><Home size={13} /></button>
          {pathParts.map((part, i) => (
            <div key={i} className="flex items-center gap-1">
              <ChevronDown size={11} className="rotate-[-90deg] text-gray-600" />
              <button onClick={() => { setHistory((h) => [...h, currentPath]); loadDir(pathParts.slice(0, i + 1).join("/")); }} className="rounded px-1 py-0.5 text-xs text-gray-400 hover:bg-white/5 hover:text-white">{part}</button>
            </div>
          ))}
        </div>
        <div className="max-h-[350px] overflow-y-auto">
          {loading ? <div className="flex justify-center py-12"><Loader2 size={20} className="animate-spin text-purple-400" /></div> : error ? <div className="p-6 text-center text-sm text-red-400">{error}</div> : items.length === 0 ? <div className="p-6 text-center text-sm text-gray-500">Alt klasör yok</div> : (
            <div className="p-2">
              {history.length > 0 && <button onClick={goBack} className="flex w-full items-center gap-3 rounded-xl p-2.5 text-sm text-gray-400 hover:bg-white/5 hover:text-white"><FolderOpen size={16} className="text-yellow-600" /> .. (Geri)</button>}
              {items.map((item) => (
                <button key={item.path} onClick={() => navigate(item.path)} className="flex w-full items-center gap-3 rounded-xl p-2.5 text-sm text-gray-300 hover:bg-white/5 hover:text-white">
                  <FolderOpen size={16} className="text-yellow-500" />
                  <span className="flex-1 truncate text-left">{item.name}</span>
                  <ChevronDown size={13} className="rotate-[-90deg] text-gray-600" />
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="flex items-center justify-between gap-3 border-t px-5 py-4" style={{ borderColor: "rgba(255,255,255,0.08)" }}>
          <div className="min-w-0 flex-1">
            <p className="mb-0.5 text-xs text-gray-500">Seçili:</p>
            <p className="truncate font-mono text-xs text-white">{currentPath || "/"}</p>
          </div>
          <button onClick={() => currentPath && onSelect(currentPath)} disabled={!currentPath} className="flex flex-shrink-0 items-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-pink-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"><CheckCircle2 size={14} /> Seç</button>
        </div>
      </div>
    </div>
  );
}

export function WatchedFoldersManager({ onClose }: Props) {
  const [tab, setTab] = useState<TabKey>("folders");
  const [folders, setFolders] = useState<WatchedFolder[]>([]);
  const [logs, setLogs] = useState<SystemLog[]>([]);
  const [unmatched, setUnmatched] = useState<UnmatchedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showPicker, setShowPicker] = useState(false);
  const [addingPath, setAddingPath] = useState("");
  const [addingName, setAddingName] = useState("");
  const [adding, setAdding] = useState(false);
  const [addingAutoScan, setAddingAutoScan] = useState(true);
  const [manualScanningId, setManualScanningId] = useState<number | null>(null);
  const [sseConnected, setSseConnected] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [savingUnmatchedId, setSavingUnmatchedId] = useState<number | null>(null);
  const [searchingUnmatchedId, setSearchingUnmatchedId] = useState<number | null>(null);
  const [edits, setEdits] = useState<Record<number, { title: string; type: "movie" | "series" }>>({});
  const [results, setResults] = useState<Record<number, BackendTMDBResult[]>>({});

  const syncStatus = useCallback(async () => {
    setLoading(true);
    const [statusRes, unmatchedRes] = await Promise.allSettled([getSystemStatus(), getUnmatched()]);
    if (statusRes.status === "fulfilled") {
      setFolders(statusRes.value.folders || []);
      setLogs(statusRes.value.logs || []);
    } else {
      const fallbackFolders = await getFolders().catch(() => []);
      setFolders(fallbackFolders);
      setLogs([]);
    }
    const unmatchedItems = unmatchedRes.status === "fulfilled" ? (unmatchedRes.value || []) : [];
    setUnmatched(unmatchedItems);
    const next: Record<number, { title: string; type: "movie" | "series" }> = {};
    unmatchedItems.forEach((item) => { next[item.id] = { title: item.title || item.fileName.replace(/\.[^.]+$/, ""), type: item.type || "movie" }; });
    setEdits((prev) => ({ ...prev, ...next }));
    setLoading(false);
  }, []);

  useEffect(() => { syncStatus().catch(() => setLoading(false)); }, [syncStatus]);

  useEffect(() => {
    const disconnect = connectSSE((event) => {
      if (event.type === "connected") { setSseConnected(true); return; }
      syncStatus().catch(() => {});
    });
    return disconnect;
  }, [syncStatus]);

  const stats = useMemo(() => {
    const activeCount = folders.filter((f) => f.active).length;
    const runningCount = folders.filter((f) => f.scan?.running).length;
    const totalFiles = folders.reduce((acc, f) => acc + (f.scan?.fileCount ?? f.fileCount ?? 0), 0);
    const importedCount = logs.reduce((acc, log) => acc + Number(log.extra?.imported || 0), 0);
    return { activeCount, runningCount, totalFiles, importedCount };
  }, [folders, logs]);

  const filteredFolders = useMemo(() => {
    const q = searchText.toLowerCase().trim();
    if (!q) return folders;
    return folders.filter((folder) => (folder.name || folder.path || "").toLowerCase().includes(q) || (folder.path || "").toLowerCase().includes(q));
  }, [folders, searchText]);

  const filteredUnmatched = useMemo(() => {
    const q = searchText.toLowerCase().trim();
    if (!q) return unmatched;
    return unmatched.filter((item) => item.fileName.toLowerCase().includes(q) || item.filePath.toLowerCase().includes(q) || (edits[item.id]?.title || "").toLowerCase().includes(q));
  }, [unmatched, searchText, edits]);

  const resultEntries = useMemo(() => logs.filter((log) => ["success", "error", "info"].includes(log.level || "")).slice(0, 50), [logs]);

  const handlePickerSelect = (path: string) => {
    setShowPicker(false);
    setAddingPath(path);
    setAddingName(path.split(/[\\/]/).filter(Boolean).pop() || "");
  };

  const handleAdd = async () => {
    if (!addingPath.trim()) return;
    setAdding(true);
    try {
      await addFolder(addingPath.trim(), addingName.trim() || undefined, addingAutoScan);
      setAddingPath("");
      setAddingName("");
      setAddingAutoScan(true);
      setTab("results");
      await syncStatus();
    } catch (e: any) {
      alert(e?.message || "Klasör eklenemedi");
    } finally {
      setAdding(false);
    }
  };

  const handleToggle = async (folder: WatchedFolder) => {
    try { await updateFolder(folder.id, { active: !folder.active }); await syncStatus(); } catch {}
  };
  const handleToggleAutoScan = async (folder: WatchedFolder) => {
    try { await updateFolder(folder.id, { autoScan: !folder.autoScan }); await syncStatus(); } catch {}
  };
  const handleDeleteFolder = async (folder: WatchedFolder) => {
    if (!confirm(`"${folder.name}" klasörünü kaldırmak istiyor musun?`)) return;
    try { await deleteFolder(folder.id); await syncStatus(); } catch {}
  };
  const handleScan = async (folder: WatchedFolder) => {
    setManualScanningId(folder.id);
    try { await scanFolder(folder.id); setTab("results"); await syncStatus(); } catch {}
    setManualScanningId(null);
  };
  const handleSearchTMDB = async (item: UnmatchedItem) => {
    const edit = edits[item.id];
    if (!edit?.title?.trim()) return;
    setSearchingUnmatchedId(item.id);
    try { const found = await searchUnmatchedTMDB(edit.title, edit.type); setResults((prev) => ({ ...prev, [item.id]: found })); } finally { setSearchingUnmatchedId(item.id === searchingUnmatchedId ? null : null); }
  };
  const handleImportResult = async (item: UnmatchedItem, tmdbId: number) => {
    const edit = edits[item.id] || { title: item.title, type: item.type };
    setSavingUnmatchedId(item.id);
    try { await importUnmatchedByTmdb(item.id, tmdbId, edit.type); await syncStatus(); } finally { setSavingUnmatchedId(null); }
  };
  const handleDeleteUnmatched = async (item: UnmatchedItem) => {
    setSavingUnmatchedId(item.id);
    try { await deleteUnmatched(item.id); await syncStatus(); } finally { setSavingUnmatchedId(null); }
  };

  return (
    <div className="fixed inset-0 z-[300] flex items-center justify-center p-4" style={{ background: "rgba(0,0,0,0.86)" }} onClick={onClose}>
      <div className="flex h-[92vh] w-full max-w-7xl flex-col overflow-hidden rounded-[30px] border" style={{ background: "#07070d", borderColor: "rgba(255,255,255,0.08)" }} onClick={(e) => e.stopPropagation()}>
        <div className="border-b px-6 py-5" style={{ background: "linear-gradient(180deg, rgba(255,255,255,0.03), rgba(255,255,255,0))", borderColor: "rgba(255,255,255,0.06)" }}>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-purple-500/20 bg-purple-500/10 px-3 py-1 text-[11px] font-semibold text-purple-300"><Sparkles size={12} /> Klasör Tarama</div>
              <h2 className="text-xl font-black tracking-tight text-white">Eski tarama mantığı korunarak klasör izleme ekranı</h2>
              <p className="mt-1 text-sm text-gray-500">Klasör ilk eklendiğinde hemen taranır. Arka planda otomatik tara işaretliyse yeni dosya gelince sayfa kapalı olsa bile tekrar taranır ve bulunan içerikler ya eklenir ya da bulunamadı listesinde kalır.</p>
            </div>
            <div className="flex items-center gap-3">
              <div className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold ${sseConnected ? "border-green-500/20 bg-green-500/10 text-green-300" : "border-red-500/20 bg-red-500/10 text-red-300"}`}>
                {sseConnected ? <Wifi size={13} /> : <WifiOff size={13} />}
                {sseConnected ? "Canlı güncelleniyor" : "Canlı bağlantı yok"}
              </div>
              <button onClick={onClose} className="flex h-10 w-10 items-center justify-center rounded-2xl border border-white/10 text-gray-500 hover:bg-white/5 hover:text-white"><X size={16} /></button>
            </div>
          </div>
          <div className="mt-5 grid gap-3 md:grid-cols-4">
            {[
              { label: "Tarama klasörü", value: stats.activeCount, hint: "Aktif klasör sayısı", icon: FolderOpen },
              { label: "Şu an çalışan", value: stats.runningCount, hint: "Panel kapalı olsa da sürer", icon: Activity },
              { label: "Bulunan video", value: stats.totalFiles, hint: "Taranan toplam dosya", icon: FileVideo },
              { label: "İçe aktarılan", value: stats.importedCount, hint: "Son loglardan hesaplandı", icon: CheckCircle2 },
            ].map(({ label, value, hint, icon: Icon }) => (
              <div key={label} className="rounded-2xl border p-4" style={{ background: "rgba(255,255,255,0.03)", borderColor: "rgba(255,255,255,0.06)" }}>
                <div className="flex items-center justify-between"><div><p className="text-xs font-semibold uppercase tracking-wider text-gray-500">{label}</p><p className="mt-2 text-3xl font-black text-white">{value}</p></div><div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/5 text-purple-300"><Icon size={18} /></div></div>
                <p className="mt-2 text-xs text-gray-500">{hint}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-1 overflow-hidden">
          <aside className="w-full max-w-[320px] border-r p-5" style={{ borderColor: "rgba(255,255,255,0.06)", background: "rgba(255,255,255,0.02)" }}>
            <div className="rounded-3xl border p-4" style={{ background: "rgba(255,255,255,0.03)", borderColor: "rgba(255,255,255,0.06)" }}>
              <p className="mb-3 text-xs font-bold uppercase tracking-[0.18em] text-gray-500">Klasör ekle</p>
              <div className="space-y-2.5">
                <div className="flex gap-2">
                  <input value={addingPath} onChange={(e) => setAddingPath(e.target.value)} placeholder="Örn: Z:\\Filmler" className="flex-1 rounded-2xl border border-white/10 bg-white/5 px-3 py-3 text-sm text-white outline-none placeholder:text-gray-600 focus:border-purple-500/40 font-mono" />
                  <button onClick={() => setShowPicker(true)} className="flex h-[46px] w-[46px] items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-gray-400 hover:text-white"><Server size={16} /></button>
                </div>
                <input value={addingName} onChange={(e) => setAddingName(e.target.value)} placeholder="Görünen ad" className="w-full rounded-2xl border border-white/10 bg-white/5 px-3 py-3 text-sm text-white outline-none placeholder:text-gray-600 focus:border-purple-500/40" />
                <label className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 px-3 py-3 text-sm text-white cursor-pointer">
                  <input type="checkbox" checked={addingAutoScan} onChange={(e) => setAddingAutoScan(e.target.checked)} className="h-4 w-4 rounded border-white/20 bg-transparent" />
                  <div>
                    <div className="font-medium">Arka planda otomatik tara</div>
                    <div className="text-xs text-gray-500">Yeni dosya gelirse sunucu bu klasörü tekrar tarasın</div>
                  </div>
                </label>
                <button onClick={handleAdd} disabled={!addingPath.trim() || adding} className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-purple-600 to-pink-600 px-4 py-3 text-sm font-semibold text-white disabled:opacity-40">
                  {adding ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />} Klasörü ekle
                </button>
              </div>
            </div>

            <div className="mt-4 rounded-3xl border p-2" style={{ background: "rgba(255,255,255,0.02)", borderColor: "rgba(255,255,255,0.06)" }}>
              {[
                { key: "folders", label: "Klasörler", badge: folders.length, icon: ScanSearch },
                { key: "results", label: "Sonuçlar", badge: resultEntries.length, icon: ListChecks },
                { key: "unmatched", label: "Bulunamayanlar", badge: unmatched.length, icon: AlertTriangle },
              ].map((item) => {
                const Icon = item.icon;
                return <button key={item.key} onClick={() => setTab(item.key as TabKey)} className={`mb-1 flex w-full items-center justify-between rounded-2xl px-4 py-3 text-sm font-semibold transition-all ${tab === item.key ? "bg-gradient-to-r from-purple-600/25 to-pink-600/20 text-white" : "text-gray-400 hover:bg-white/5 hover:text-white"}`}><span className="inline-flex items-center gap-2"><Icon size={15} /> {item.label}</span><span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[11px]">{item.badge}</span></button>;
              })}
            </div>

            <div className="mt-4 rounded-3xl border p-4" style={{ background: "rgba(255,255,255,0.02)", borderColor: "rgba(255,255,255,0.06)" }}>
              <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-gray-500"><Search size={12} /> Filtrele</div>
              <input value={searchText} onChange={(e) => setSearchText(e.target.value)} placeholder={tab === "folders" ? "Klasör adı veya yol" : tab === "results" ? "Log veya klasör" : "Dosya adı veya başlık"} className="w-full rounded-2xl border border-white/10 bg-white/5 px-3 py-3 text-sm text-white outline-none placeholder:text-gray-600 focus:border-purple-500/40" />
            </div>
          </aside>

          <section className="flex-1 overflow-y-auto p-5">
            {loading ? <div className="flex h-full items-center justify-center"><Loader2 size={24} className="animate-spin text-purple-400" /></div> : tab === "folders" ? (
              <div className="space-y-4">
                {filteredFolders.length === 0 ? <div className="rounded-3xl border px-6 py-16 text-center" style={{ background: "rgba(255,255,255,0.02)", borderColor: "rgba(255,255,255,0.06)" }}><FolderOpen size={32} className="mx-auto mb-3 text-gray-700" /><p className="text-lg font-semibold text-white">Henüz klasör yok</p><p className="mt-1 text-sm text-gray-500">Yeni klasör eklediğinde ilk tarama hemen başlar. Otomatik tarama seçiliyse yeni eklemeler de kendiliğinden işlenir.</p></div> : filteredFolders.map((folder) => (
                  <div key={folder.id} className="rounded-[28px] border p-5" style={{ background: "linear-gradient(180deg, rgba(255,255,255,0.03), rgba(255,255,255,0.015))", borderColor: "rgba(255,255,255,0.06)" }}>
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-lg font-bold text-white">{folder.name || folder.path}</h3>
                          <span className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${folder.active ? "border-green-500/20 bg-green-500/10 text-green-300" : "border-white/10 bg-white/5 text-gray-400"}`}>{folder.active ? "Aktif" : "Pasif"}</span>
                          <span className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${folder.autoScan ? "border-cyan-500/20 bg-cyan-500/10 text-cyan-300" : "border-white/10 bg-white/5 text-gray-400"}`}>{folder.autoScan ? "Otomatik tarama açık" : "Otomatik tarama kapalı"}</span>
                          {folder.scan?.running && <span className="rounded-full border border-yellow-500/20 bg-yellow-500/10 px-2.5 py-1 text-[11px] font-semibold text-yellow-300">Arka planda sürüyor</span>}
                          {!folder.exists && <span className="rounded-full border border-red-500/20 bg-red-500/10 px-2.5 py-1 text-[11px] font-semibold text-red-300">Klasöre erişilemiyor</span>}
                        </div>
                        <p className="mt-2 truncate font-mono text-xs text-gray-500">{folder.path}</p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button onClick={() => handleToggle(folder)} className="rounded-2xl border border-white/10 bg-white/5 px-4 py-2 text-sm font-semibold text-white hover:bg-white/10">{folder.active ? "Duraklat" : "Aktifleştir"}</button>
                        <button onClick={() => handleToggleAutoScan(folder)} disabled={!folder.active || !folder.exists} className="rounded-2xl border border-cyan-500/20 bg-cyan-500/10 px-4 py-2 text-sm font-semibold text-cyan-200 disabled:opacity-40">{folder.autoScan ? "Otomatik taramayı kapat" : "Otomatik taramayı aç"}</button>
                        <button onClick={() => handleScan(folder)} disabled={manualScanningId === folder.id || folder.scan?.running || !folder.exists} className="rounded-2xl border border-purple-500/20 bg-purple-500/10 px-4 py-2 text-sm font-semibold text-purple-200 disabled:opacity-40">
                          {manualScanningId === folder.id || folder.scan?.running ? <span className="inline-flex items-center gap-2"><Loader2 size={14} className="animate-spin" /> Taranıyor</span> : <span className="inline-flex items-center gap-2"><RefreshCw size={14} /> Şimdi tara</span>}
                        </button>
                        <button onClick={() => handleDeleteFolder(folder)} className="rounded-2xl border border-red-500/20 bg-red-500/10 px-4 py-2 text-sm font-semibold text-red-300">Kaldır</button>
                      </div>
                    </div>
                    <div className="mt-4 grid gap-3 md:grid-cols-4">
                      <div className="rounded-2xl border p-4" style={{ background: "rgba(255,255,255,0.02)", borderColor: "rgba(255,255,255,0.05)" }}><p className="text-xs text-gray-500">Video sayısı</p><p className="mt-2 text-2xl font-black text-white">{folder.scan?.fileCount ?? folder.fileCount ?? 0}</p></div>
                      <div className="rounded-2xl border p-4" style={{ background: "rgba(255,255,255,0.02)", borderColor: "rgba(255,255,255,0.05)" }}><p className="text-xs text-gray-500">Son başlama</p><p className="mt-2 text-sm font-semibold text-white">{folder.scan?.lastStarted ? new Date(folder.scan.lastStarted).toLocaleString("tr-TR") : "Henüz yok"}</p></div>
                      <div className="rounded-2xl border p-4" style={{ background: "rgba(255,255,255,0.02)", borderColor: "rgba(255,255,255,0.05)" }}><p className="text-xs text-gray-500">Son bitiş</p><p className="mt-2 text-sm font-semibold text-white">{folder.scan?.lastFinished ? new Date(folder.scan.lastFinished).toLocaleString("tr-TR") : "Devam ediyor / yok"}</p></div>
                      <div className="rounded-2xl border p-4" style={{ background: "rgba(255,255,255,0.02)", borderColor: "rgba(255,255,255,0.05)" }}><p className="text-xs text-gray-500">Durum</p><p className={`mt-2 text-sm font-semibold ${folder.scan?.lastError ? "text-red-300" : folder.scan?.running ? "text-yellow-300" : "text-green-300"}`}>{folder.scan?.lastError || (folder.scan?.running ? "Taranıyor" : "Hazır")}</p></div>
                    </div>
                  </div>
                ))}
              </div>
            ) : tab === "results" ? (
              <div className="space-y-4">
                {resultEntries.length === 0 ? <div className="rounded-3xl border px-6 py-16 text-center" style={{ background: "rgba(255,255,255,0.02)", borderColor: "rgba(255,255,255,0.06)" }}><Clock3 size={32} className="mx-auto mb-3 text-gray-700" /><p className="text-lg font-semibold text-white">Henüz sonuç yok</p><p className="mt-1 text-sm text-gray-500">Bir klasör tarandığında sonuç özeti burada kalır. Pencereyi kapatıp açsan bile tekrar görebilirsin.</p></div> : resultEntries.filter((log) => {
                  const q = searchText.toLowerCase().trim();
                  if (!q) return true;
                  return `${log.message} ${log.folder || ""}`.toLowerCase().includes(q);
                }).map((log) => (
                  <div key={log.id} className="rounded-[28px] border p-5" style={{ background: "linear-gradient(180deg, rgba(255,255,255,0.03), rgba(255,255,255,0.015))", borderColor: "rgba(255,255,255,0.06)" }}>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[11px] font-semibold text-white/90">
                          {log.level === "success" ? <CheckCircle2 size={12} className="text-green-400" /> : log.level === "error" ? <AlertTriangle size={12} className="text-red-400" /> : <Activity size={12} className="text-blue-400" />}
                          {log.level === "success" ? "Tamamlandı" : log.level === "error" ? "Hata" : "Bilgi"}
                        </div>
                        <p className="mt-3 text-base font-semibold text-white">{log.message}</p>
                        {log.folder && <p className="mt-2 font-mono text-xs text-gray-500">{log.folder}</p>}
                      </div>
                      <div className="text-right text-xs text-gray-500">{new Date(log.time).toLocaleString("tr-TR")}</div>
                    </div>
                    <div className="mt-4 grid gap-3 md:grid-cols-3">
                      <div className="rounded-2xl border p-4" style={{ background: "rgba(255,255,255,0.02)", borderColor: "rgba(255,255,255,0.05)" }}><p className="text-xs text-gray-500">Bulunan video</p><p className="mt-2 text-2xl font-black text-white">{Number(log.extra?.fileCount || 0)}</p></div>
                      <div className="rounded-2xl border p-4" style={{ background: "rgba(255,255,255,0.02)", borderColor: "rgba(255,255,255,0.05)" }}><p className="text-xs text-gray-500">İçe aktarılan</p><p className="mt-2 text-2xl font-black text-green-300">{Number(log.extra?.imported || 0)}</p></div>
                      <div className="rounded-2xl border p-4" style={{ background: "rgba(255,255,255,0.02)", borderColor: "rgba(255,255,255,0.05)" }}><p className="text-xs text-gray-500">Bulunamayan</p><p className="mt-2 text-2xl font-black text-amber-300">{Number(log.extra?.unmatched || 0)}</p></div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-4">
                {filteredUnmatched.length === 0 ? <div className="rounded-3xl border px-6 py-16 text-center" style={{ background: "rgba(255,255,255,0.02)", borderColor: "rgba(255,255,255,0.06)" }}><CheckCircle2 size={32} className="mx-auto mb-3 text-green-400" /><p className="text-lg font-semibold text-white">Bulunamayan içerik yok</p><p className="mt-1 text-sm text-gray-500">TMDB bulunamayan dosyalar burada toplanacak.</p></div> : filteredUnmatched.map((item) => {
                  const edit = edits[item.id] || { title: item.title || "", type: item.type || "movie" };
                  const found = results[item.id] || [];
                  return <div key={item.id} className="rounded-[28px] border p-5" style={{ background: "linear-gradient(180deg, rgba(255,255,255,0.03), rgba(255,255,255,0.015))", borderColor: "rgba(255,255,255,0.06)" }}>
                    <div className="flex flex-wrap items-start gap-4">
                      <div className="min-w-0 flex-1"><div className="flex items-center gap-2"><span className="rounded-full border border-amber-500/20 bg-amber-500/10 px-2.5 py-1 text-[11px] font-semibold text-amber-300">Bulunamadı</span><span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-white/80">{item.type === "series" ? "Dizi" : "Film"}</span></div><p className="mt-3 text-base font-semibold text-white">{item.fileName}</p><p className="mt-1 truncate font-mono text-xs text-gray-500">{item.filePath}</p><p className="mt-2 text-xs text-amber-300">Sebep: {item.reason}</p></div>
                      <button onClick={() => handleDeleteUnmatched(item)} disabled={savingUnmatchedId === item.id} className="rounded-2xl border border-red-500/20 bg-red-500/10 px-4 py-2 text-sm font-semibold text-red-300 disabled:opacity-40"><span className="inline-flex items-center gap-2"><Trash2 size={14} /> Kaldır</span></button>
                    </div>
                    <div className="mt-4 grid gap-3 lg:grid-cols-[1fr_140px_160px]">
                      <input value={edit.title} onChange={(e) => setEdits((prev) => ({ ...prev, [item.id]: { ...edit, title: e.target.value } }))} placeholder="TMDB'de aranacak başlık" className="rounded-2xl border border-white/10 bg-white/5 px-3 py-3 text-sm text-white outline-none placeholder:text-gray-600 focus:border-purple-500/40" />
                      <select value={edit.type} onChange={(e) => setEdits((prev) => ({ ...prev, [item.id]: { ...edit, type: e.target.value as "movie" | "series" } }))} className="rounded-2xl border border-white/10 bg-white/5 px-3 py-3 text-sm text-white outline-none focus:border-purple-500/40"><option value="movie">Film</option><option value="series">Dizi</option></select>
                      <button onClick={() => handleSearchTMDB(item)} disabled={searchingUnmatchedId === item.id} className="rounded-2xl bg-gradient-to-r from-blue-600 to-cyan-600 px-4 py-3 text-sm font-semibold text-white disabled:opacity-40">{searchingUnmatchedId === item.id ? <span className="inline-flex items-center gap-2"><Loader2 size={14} className="animate-spin" /> Aranıyor</span> : <span className="inline-flex items-center gap-2"><Search size={14} /> TMDB'de ara</span>}</button>
                    </div>
                    {found.length > 0 && <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">{found.slice(0, 6).map((result) => {
                      const title = result.title || result.name || "Bilinmeyen";
                      const date = result.release_date || result.first_air_date || "";
                      const year = date ? date.slice(0, 4) : "—";
                      const poster = result.poster_path ? `https://image.tmdb.org/t/p/w154${result.poster_path}` : "";
                      return <button key={result.id} onClick={() => handleImportResult(item, result.id)} disabled={savingUnmatchedId === item.id} className="overflow-hidden rounded-3xl border border-white/10 bg-white/5 text-left transition-all hover:bg-white/10 disabled:opacity-40"><div className="flex gap-3 p-3"><div className="flex h-24 w-16 flex-shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-black/40">{poster ? <img src={poster} alt={title} className="h-full w-full object-cover" /> : edit.type === "movie" ? <Film size={18} className="text-white/50" /> : <Tv size={18} className="text-white/50" />}</div><div className="min-w-0 flex-1"><p className="line-clamp-2 text-sm font-semibold text-white">{title}</p><p className="mt-1 text-xs text-gray-400">{year}</p><p className="mt-2 line-clamp-4 text-[11px] text-gray-500">{result.overview || "Açıklama yok"}</p></div></div></button>;
                    })}</div>}
                  </div>;
                })}
              </div>
            )}
          </section>
        </div>
      </div>
      {showPicker && <FolderPicker onSelect={handlePickerSelect} onClose={() => setShowPicker(false)} />}
    </div>
  );
}
