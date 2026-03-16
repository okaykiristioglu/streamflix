import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Loader2, Search, Trash2, X, Film, Tv } from "lucide-react";
import { deleteUnmatched, getUnmatched, importUnmatched, importUnmatchedByTmdb, searchUnmatchedTMDB, UnmatchedItem } from "../../services/watchedFolders";

export function UnmatchedQueueModal({ onClose }: { onClose: () => void }) {
  const [items, setItems] = useState<UnmatchedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<number | null>(null);
  const [searchingId, setSearchingId] = useState<number | null>(null);
  const [edits, setEdits] = useState<Record<number, { title: string; type: "movie" | "series" }>>({});
  const [results, setResults] = useState<Record<number, any[]>>({});

  const load = async () => {
    setLoading(true);
    try {
      const data = await getUnmatched();
      setItems(data);
      const next: Record<number, { title: string; type: "movie" | "series" }> = {};
      data.forEach((item) => { next[item.id] = { title: item.title || "", type: item.type || "movie" }; });
      setEdits(next);
    } finally { setLoading(false); }
  };

  useEffect(() => { load(); }, []);

  const handleImport = async (item: UnmatchedItem) => {
    const edit = edits[item.id] || { title: item.title, type: item.type };
    setSavingId(item.id);
    try {
      await importUnmatched(item.id, edit.title, edit.type);
      await load();
    } finally { setSavingId(null); }
  };

  const handleDelete = async (item: UnmatchedItem) => {
    setSavingId(item.id);
    try {
      await deleteUnmatched(item.id);
      await load();
    } finally { setSavingId(null); }
  };

  const handleSearch = async (item: UnmatchedItem) => {
    const edit = edits[item.id] || { title: item.title, type: item.type };
    if (!edit.title?.trim()) return;
    setSearchingId(item.id);
    try {
      const found = await searchUnmatchedTMDB(edit.title, edit.type);
      setResults((prev) => ({ ...prev, [item.id]: found }));
    } finally {
      setSearchingId(null);
    }
  };

  const handleImportResult = async (item: UnmatchedItem, tmdbId: number) => {
    const edit = edits[item.id] || { title: item.title, type: item.type };
    setSavingId(item.id);
    try {
      await importUnmatchedByTmdb(item.id, tmdbId, edit.type);
      await load();
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-[500] flex items-center justify-center p-6" style={{ background: "rgba(0,0,0,0.84)" }} onClick={onClose}>
      <div className="w-full max-w-6xl rounded-2xl border overflow-hidden" style={{ background: "#0b0b14", borderColor: "rgba(255,255,255,0.08)" }} onClick={(e) => e.stopPropagation()}>
        <div className="px-6 py-4 border-b flex items-center justify-between" style={{ borderColor: "rgba(255,255,255,0.08)" }}>
          <div>
            <h2 className="text-white font-bold text-base flex items-center gap-2"><AlertTriangle size={16} className="text-yellow-400" /> Eşleşmeyenler</h2>
            <p className="text-gray-500 text-xs mt-1">İzlenen klasörlerde bulunup TMDB'de eşleşmeyen içerikler burada toplanır. Arama yapıp sonucu seçerek tek tık ekleyebilirsin.</p>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-xl flex items-center justify-center text-gray-500 hover:text-white hover:bg-white/5"><X size={16} /></button>
        </div>
        <div className="max-h-[78vh] overflow-y-auto p-4">
          {loading ? <div className="py-16 flex items-center justify-center"><Loader2 size={22} className="animate-spin text-purple-400" /></div> : items.length === 0 ? (
            <div className="py-16 text-center">
              <CheckCircle2 size={36} className="mx-auto text-green-400 mb-3" />
              <p className="text-white/90 font-semibold">Eşleşmeyen içerik yok</p>
              <p className="text-gray-500 text-sm mt-1">Yeni taramalarda TMDB bulunamayan dosyalar burada listelenecek.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {items.map((item) => {
                const edit = edits[item.id] || { title: item.title, type: item.type };
                const found = results[item.id] || [];
                return (
                  <div key={item.id} className="rounded-2xl border p-4 space-y-3" style={{ background: "rgba(255,255,255,0.02)", borderColor: "rgba(255,255,255,0.06)" }}>
                    <div className="flex flex-col lg:flex-row lg:items-center gap-3">
                      <div className="flex-1 min-w-0">
                        <p className="text-white text-sm font-semibold truncate">{item.fileName}</p>
                        <p className="text-gray-500 text-xs font-mono truncate mt-1">{item.filePath}</p>
                        <p className="text-yellow-400 text-[11px] mt-2">Sebep: {item.reason}</p>
                      </div>
                      <div className="flex flex-col sm:flex-row gap-2 w-full lg:w-auto">
                        <input value={edit.title} onChange={(e) => setEdits((prev) => ({ ...prev, [item.id]: { ...edit, title: e.target.value } }))} className="bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white min-w-[240px]" placeholder="Aranacak başlık" />
                        <select value={edit.type} onChange={(e) => setEdits((prev) => ({ ...prev, [item.id]: { ...edit, type: e.target.value as "movie" | "series" } }))} className="bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white">
                          <option value="movie">Film</option>
                          <option value="series">Dizi</option>
                        </select>
                        <button disabled={searchingId === item.id} onClick={() => handleSearch(item)} className="flex items-center justify-center gap-2 bg-gradient-to-r from-blue-600 to-cyan-600 text-white px-4 py-2 rounded-xl text-sm font-semibold disabled:opacity-40">
                          {searchingId === item.id ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />} TMDB'de Ara
                        </button>
                        <button disabled={savingId === item.id} onClick={() => handleImport(item)} className="flex items-center justify-center gap-2 bg-gradient-to-r from-purple-600 to-pink-600 text-white px-4 py-2 rounded-xl text-sm font-semibold disabled:opacity-40">
                          {savingId === item.id ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />} İlk Sonuçla Ekle
                        </button>
                        <button disabled={savingId === item.id} onClick={() => handleDelete(item)} className="flex items-center justify-center gap-2 border border-red-500/20 bg-red-500/10 text-red-300 px-4 py-2 rounded-xl text-sm font-semibold disabled:opacity-40">
                          <Trash2 size={14} /> Sil
                        </button>
                      </div>
                    </div>

                    {found.length > 0 && (
                      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3 pt-1">
                        {found.slice(0, 6).map((result) => {
                          const resultTitle = result.title || result.name || "Bilinmeyen";
                          const resultDate = result.release_date || result.first_air_date || "";
                          const resultYear = resultDate ? resultDate.slice(0, 4) : "—";
                          const poster = result.poster_path ? `https://image.tmdb.org/t/p/w154${result.poster_path}` : "";
                          return (
                            <button key={result.id} onClick={() => handleImportResult(item, result.id)} disabled={savingId === item.id} className="text-left rounded-2xl border border-white/10 bg-white/5 hover:bg-white/10 transition-all overflow-hidden disabled:opacity-40">
                              <div className="flex gap-3 p-3">
                                <div className="w-16 h-24 rounded-xl bg-black/40 overflow-hidden flex items-center justify-center flex-shrink-0">
                                  {poster ? <img src={poster} alt={resultTitle} className="w-full h-full object-cover" /> : edit.type === "movie" ? <Film size={18} className="text-white/50" /> : <Tv size={18} className="text-white/50" />}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <p className="text-white text-sm font-semibold line-clamp-2">{resultTitle}</p>
                                  <p className="text-gray-400 text-xs mt-1">{resultYear}</p>
                                  <p className="text-gray-500 text-[11px] line-clamp-4 mt-2">{result.overview || "Açıklama yok"}</p>
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
