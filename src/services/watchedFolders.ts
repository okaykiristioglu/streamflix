import { API_BASE } from "./api";

export interface ScanState {
  folder: string;
  running: boolean;
  lastStarted?: string | null;
  lastFinished?: string | null;
  fileCount?: number;
  lastError?: string | null;
  trigger?: string | null;
}

export interface SystemLog {
  id: number;
  time: string;
  level: string;
  message: string;
  folder?: string;
  extra?: any;
}

export interface WatchedFolder {
  id: number;
  path: string;
  name: string;
  active: boolean;
  autoScan?: boolean;
  addedAt: string;
  exists?: boolean;
  watching?: boolean;
  fileCount?: number;
  scan?: ScanState;
}

// API fonksiyonları
export async function getFolders(): Promise<WatchedFolder[]> {
  const res = await fetch(`${API_BASE}/api/watched-folders`);
  if (!res.ok) throw new Error("Klasörler alınamadı");
  return res.json();
}

export async function addFolder(folderPath: string, name?: string, autoScan: boolean = false): Promise<WatchedFolder> {
  const res = await fetch(`${API_BASE}/api/watched-folders`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ folderPath, name, autoScan }),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.error || "Klasör eklenemedi");
  }
  return res.json();
}

export async function updateFolder(id: number, data: Partial<WatchedFolder>): Promise<void> {
  const res = await fetch(`${API_BASE}/api/watched-folders/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error("Klasör güncellenemedi");
}

export async function deleteFolder(id: number): Promise<void> {
  const res = await fetch(`${API_BASE}/api/watched-folders/${id}`, {
    method: "DELETE",
  });
  if (!res.ok) throw new Error("Klasör silinemedi");
}

export async function scanFolder(id: number): Promise<{ fileCount: number; files: any[] }> {
  const res = await fetch(`${API_BASE}/api/watched-folders/${id}/scan`, {
    method: "POST",
  });
  if (!res.ok) throw new Error("Tarama başarısız");
  return res.json();
}

// SSE bağlantısı
export type SSEEvent = {
  type: "folder-change" | "folder-scan" | "movies-updated" | "connected";
  data: any;
};

export function connectSSE(onEvent: (event: SSEEvent) => void): () => void {
  let es: EventSource | null = null;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

  const connect = () => {
    try {
      es = new EventSource(`${API_BASE}/api/events`);

      es.addEventListener("connected", () => {
        onEvent({ type: "connected", data: {} });
      });

      es.addEventListener("folder-change", (e) => {
        onEvent({ type: "folder-change", data: JSON.parse(e.data) });
      });

      es.addEventListener("folder-scan", (e) => {
        onEvent({ type: "folder-scan", data: JSON.parse(e.data) });
      });

      es.addEventListener("movies-updated", (e) => {
        onEvent({ type: "movies-updated", data: JSON.parse(e.data) });
      });

      es.onerror = () => {
        es?.close();
        // 5 saniye sonra tekrar bağlan
        reconnectTimer = setTimeout(connect, 5000);
      };
    } catch {}
  };

  connect();

  // Cleanup fonksiyonu
  return () => {
    if (reconnectTimer) clearTimeout(reconnectTimer);
    es?.close();
  };
}


export async function getSystemStatus(): Promise<{ folders: WatchedFolder[]; logs: SystemLog[] }> {
  const res = await fetch(`${API_BASE}/api/system/status`);
  if (!res.ok) throw new Error("Sistem durumu alınamadı");
  return res.json();
}


export interface UnmatchedItem {
  id: number;
  title: string;
  type: 'movie' | 'series';
  filePath: string;
  fileName: string;
  reason: string;
  addedAt: string;
}

export async function getUnmatched(): Promise<UnmatchedItem[]> {
  const res = await fetch(`${API_BASE}/api/unmatched`);
  if (!res.ok) throw new Error('Eşleşmeyenler alınamadı');
  return res.json();
}

export async function importUnmatched(id: number, title: string, type: 'movie' | 'series'): Promise<any> {
  const res = await fetch(`${API_BASE}/api/unmatched/${id}/import`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title, type }) });
  if (!res.ok) throw new Error('Elle içe aktarma başarısız');
  return res.json();
}

export async function deleteUnmatched(id: number): Promise<any> {
  const res = await fetch(`${API_BASE}/api/unmatched/${id}`, { method: 'DELETE' });
  if (!res.ok) throw new Error('Kayıt silinemedi');
  return res.json();
}


export interface BackendTMDBResult {
  id: number;
  title?: string;
  name?: string;
  overview?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  release_date?: string;
  first_air_date?: string;
  vote_average?: number;
}

export async function searchUnmatchedTMDB(query: string, type: "movie" | "series"): Promise<BackendTMDBResult[]> {
  const res = await fetch(`${API_BASE}/api/tmdb/search?query=${encodeURIComponent(query)}&type=${type}`);
  if (!res.ok) throw new Error("TMDB araması başarısız");
  return res.json();
}

export async function importUnmatchedByTmdb(id: number, tmdbId: number, type: "movie" | "series"): Promise<any> {
  const res = await fetch(`${API_BASE}/api/unmatched/${id}/import-by-tmdb`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tmdbId, type }) });
  if (!res.ok) throw new Error("TMDB sonucu ile içe aktarma başarısız");
  return res.json();
}
