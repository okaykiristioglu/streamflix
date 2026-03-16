/**
 * IndexedDB tabanlı dosya depolama servisi
 * Blob URL'ler sunucu yeniden başlayınca geçersiz olduğu için
 * dosyaları IndexedDB'de saklıyoruz.
 */

const DB_NAME = "streamflix_files";
const DB_VERSION = 1;
const STORE_NAME = "files";
const META_STORE = "file_meta";

export interface StoredFile {
  key: string;       // benzersiz anahtar (movieId_episodeId veya movieId)
  file: File;        // gerçek dosya objesi
  name: string;      // orijinal dosya adı
  size: number;      // dosya boyutu
  type: string;      // MIME type
  storedAt: number;  // timestamp
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = (e.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "key" });
      }
      if (!db.objectStoreNames.contains(META_STORE)) {
        db.createObjectStore(META_STORE, { keyPath: "key" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/** Dosyayı IndexedDB'ye kaydet, key döndür */
export async function storeFile(key: string, file: File): Promise<string> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    const record: StoredFile = {
      key,
      file,
      name: file.name,
      size: file.size,
      type: file.type || "video/mp4",
      storedAt: Date.now(),
    };
    const req = store.put(record);
    req.onsuccess = () => resolve(key);
    req.onerror = () => reject(req.error);
  });
}

/** IndexedDB'den dosyayı al ve blob URL oluştur */
export async function getFileBlobUrl(key: string): Promise<string | null> {
  if (!key.startsWith("idb://")) return null;
  const realKey = key.replace("idb://", "");
  
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(realKey);
    req.onsuccess = () => {
      if (req.result) {
        const url = URL.createObjectURL(req.result.file);
        resolve(url);
      } else {
        resolve(null);
      }
    };
    req.onerror = () => reject(req.error);
  });
}

/** IndexedDB'den dosya meta bilgisini al */
export async function getFileMeta(key: string): Promise<StoredFile | null> {
  if (!key.startsWith("idb://")) return null;
  const realKey = key.replace("idb://", "");
  
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(realKey);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

/** IndexedDB'den dosyayı al (File objesi olarak) */
export async function getFile(key: string): Promise<File | null> {
  const realKey = key.startsWith("idb://") ? key.replace("idb://", "") : key;
  
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(realKey);
    req.onsuccess = () => resolve(req.result?.file || null);
    req.onerror = () => reject(req.error);
  });
}

/** Dosyayı sil */
export async function deleteFile(key: string): Promise<void> {
  const realKey = key.startsWith("idb://") ? key.replace("idb://", "") : key;
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    const req = store.delete(realKey);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

/** Tüm saklanan dosyaları listele */
export async function listStoredFiles(): Promise<StoredFile[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const store = tx.objectStore(STORE_NAME);
    const req = store.getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

/** Dosya boyutunu okunabilir formata çevir */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

/** URL'in idb:// formatında olup olmadığını kontrol et */
export function isIdbUrl(url: string): boolean {
  return url.startsWith("idb://");
}

/** Blob URL'in geçerli olup olmadığını kontrol et (sunucu restart sonrası geçersiz olabilir) */
export function isBlobUrl(url: string): boolean {
  return url.startsWith("blob:");
}
