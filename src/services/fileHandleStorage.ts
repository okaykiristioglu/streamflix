/**
 * FileSystemHandle kalıcı depolama servisi
 * 
 * FileSystemFileHandle ve FileSystemDirectoryHandle'ları IndexedDB'ye kaydeder.
 * Sayfa yenilenince handle'lar IndexedDB'den geri yüklenir ve
 * requestPermission() ile kullanıcıdan izin istenerek tekrar kullanılabilir.
 */

const DB_NAME = "streamflix_handles";
const DB_VERSION = 1;
const STORE_FILE = "file_handles";
const STORE_DIR = "dir_handles";

let db: IDBDatabase | null = null;

async function openDB(): Promise<IDBDatabase> {
  if (db) return db;
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const d = (e.target as IDBOpenDBRequest).result;
      if (!d.objectStoreNames.contains(STORE_FILE))
        d.createObjectStore(STORE_FILE);
      if (!d.objectStoreNames.contains(STORE_DIR))
        d.createObjectStore(STORE_DIR);
    };
    req.onsuccess = (e) => {
      db = (e.target as IDBOpenDBRequest).result;
      resolve(db);
    };
    req.onerror = () => reject(req.error);
  });
}

/* ─── FILE HANDLE ─────────────────────────────────────────────────────────── */

/** FileHandle'ı IndexedDB'ye kaydet */
export async function saveFileHandle(key: string, handle: FileSystemFileHandle): Promise<void> {
  const d = await openDB();
  return new Promise((resolve, reject) => {
    const tx = d.transaction(STORE_FILE, "readwrite");
    tx.objectStore(STORE_FILE).put(handle, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/** FileHandle'ı IndexedDB'den al */
export async function getFileHandle(key: string): Promise<FileSystemFileHandle | null> {
  try {
    const d = await openDB();
    return new Promise((resolve) => {
      const tx = d.transaction(STORE_FILE, "readonly");
      const req = tx.objectStore(STORE_FILE).get(key);
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

/** FileHandle'dan izin alarak File objesi döndür */
export async function getFileFromHandle(key: string): Promise<File | null> {
  try {
    const handle = await getFileHandle(key);
    if (!handle) return null;

    // İzin durumunu kontrol et
    let perm = await (handle as any).queryPermission({ mode: "read" });
    if (perm !== "granted") {
      perm = await (handle as any).requestPermission({ mode: "read" });
    }
    if (perm !== "granted") return null;

    return await handle.getFile();
  } catch {
    return null;
  }
}

/** FileHandle'dan Blob URL al */
export async function getHandleBlobUrl(key: string): Promise<string | null> {
  try {
    // Önce memory cache'e bak
    const cached = memoryCache.get(key);
    if (cached) return cached;

    const file = await getFileFromHandle(key);
    if (!file) return null;

    const url = URL.createObjectURL(file);
    memoryCache.set(key, url);
    return url;
  } catch {
    return null;
  }
}

/** Handle var mı kontrol et */
export async function hasFileHandle(key: string): Promise<boolean> {
  const handle = await getFileHandle(key);
  return handle !== null;
}

/* ─── DIRECTORY HANDLE ────────────────────────────────────────────────────── */

/** DirectoryHandle'ı IndexedDB'ye kaydet */
export async function saveDirectoryHandle(key: string, handle: FileSystemDirectoryHandle): Promise<void> {
  const d = await openDB();
  return new Promise((resolve, reject) => {
    const tx = d.transaction(STORE_DIR, "readwrite");
    tx.objectStore(STORE_DIR).put(handle, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/** DirectoryHandle'ı IndexedDB'den al */
export async function getDirectoryHandle(key: string): Promise<FileSystemDirectoryHandle | null> {
  try {
    const d = await openDB();
    return new Promise((resolve) => {
      const tx = d.transaction(STORE_DIR, "readonly");
      const req = tx.objectStore(STORE_DIR).get(key);
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

/** DirectoryHandle'dan izin iste */
export async function requestDirPermission(handle: FileSystemDirectoryHandle): Promise<boolean> {
  try {
    let perm = await (handle as any).queryPermission({ mode: "read" });
    if (perm !== "granted") {
      perm = await (handle as any).requestPermission({ mode: "read" });
    }
    return perm === "granted";
  } catch {
    return false;
  }
}

/* ─── MEMORY CACHE ────────────────────────────────────────────────────────── */
// Aynı oturumda tekrar tekrar IndexedDB'ye gitmemek için blob URL cache
const memoryCache = new Map<string, string>();

export function setCacheUrl(key: string, url: string): void {
  memoryCache.set(key, url);
}

export function getCacheUrl(key: string): string | null {
  return memoryCache.get(key) ?? null;
}

/* ─── SYNC STUBS (geriye dönük uyumluluk) ────────────────────────────────── */
/** Eski senkron storeHandle — artık async versiyonu kullan */
export function storeHandle(key: string, file: File): string {
  // Memory cache'e ekle (anlık oynatma için)
  const url = URL.createObjectURL(file);
  memoryCache.set(key, url);
  return key;
}

/** Eski hasHandle — sync versiyon (memory cache kontrolü) */
export function hasHandle(key: string): boolean {
  return memoryCache.has(key);
}

/** Tüm cache'i temizle */
export function clearHandles(): void {
  memoryCache.forEach((url) => {
    if (url.startsWith("blob:")) URL.revokeObjectURL(url);
  });
  memoryCache.clear();
}
