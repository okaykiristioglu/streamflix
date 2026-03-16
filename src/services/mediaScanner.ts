/**
 * Media Scanner Servisi
 * Emby/Jellyfin mantığıyla klasör tarayıp video dosyalarını tespit eder.
 * Dosya adından film/dizi adını çıkarır ve TMDB'den bilgi çeker.
 */

export interface ScannedFile {
  name: string;
  path: string;
  size: number;
  type: "movie" | "series";
  detectedTitle: string;
  detectedYear?: number;
  detectedSeason?: number;
  detectedEpisode?: number;
  fileHandle?: FileSystemFileEntry | File;
  handle?: FileSystemFileHandle;
  serverPath?: string;
}

export interface TMDBResult {
  id: number;
  title: string;
  overview: string;
  poster_path: string | null;
  backdrop_path: string | null;
  release_date?: string;
  first_air_date?: string;
  vote_average: number;
  genre_ids: number[];
  media_type?: string;
  name?: string;
  number_of_seasons?: number;
}

export interface TMDBEpisodeResult {
  id: number;
  name: string;
  overview: string;
  still_path: string | null;
  season_number: number;
  episode_number: number;
  runtime: number | null;
  air_date: string;
}

export interface ScannedMedia {
  file: ScannedFile;
  tmdbResult?: TMDBResult;
  tmdbId?: number;
  tmdbSeasons?: number;
  selected: boolean;
  status: "pending" | "searching" | "found" | "not_found" | "imported";
  error?: string;
}

const VIDEO_EXTENSIONS = [
  ".mkv", ".mp4", ".avi", ".mov", ".wmv", ".m4v", ".ts", ".webm",
  ".flv", ".ogv", ".m2ts", ".mpg", ".mpeg", ".3gp", ".divx", ".xvid"
];

const TMDB_GENRE_MAP: Record<number, string> = {
  28: "Aksiyon", 12: "Macera", 16: "Animasyon", 35: "Komedi",
  80: "Suç", 99: "Belgesel", 18: "Dram", 10751: "Aile",
  14: "Fantezi", 36: "Tarih", 27: "Korku", 10402: "Müzik",
  9648: "Gizem", 10749: "Romantik", 878: "Bilim Kurgu",
  10770: "TV Film", 53: "Gerilim", 10752: "Savaş", 37: "Kovboy",
  10759: "Aksiyon & Macera", 10762: "Çocuk", 10763: "Haber",
  10764: "Reality", 10765: "Bilim Kurgu & Fantezi", 10766: "Dizi",
  10767: "Talk Show", 10768: "Savaş & Siyaset",
};

/**
 * Dosya adından başlık, yıl, sezon, bölüm bilgisini çıkarır
 * GELİŞMİŞ YAPAY ZEKA: Türk dizilerini ve korsan etiketleri tanır (Film sorunları giderildi)
 */
export function parseFileName(filename: string): Omit<ScannedFile, "name" | "path" | "size" | "fileHandle" | "handle"> {
  // 1. Uzantıyı kaldır
  let name = filename.replace(/\.[^/.]+$/, "");
  
  let type: "movie" | "series" = "movie";
  let detectedSeason: number | undefined;
  let detectedEpisode: number | undefined;
  let detectedYear: number | undefined;

  // İsmin nereden kesileceğini belirleyeceğimiz değişken (Önemli!)
  let titleCutIndex = name.length;

  // 2. DİZİ FORMATLARINI KONTROL ET
  const regexes = [
    { rx: /(?:^|[ \.\-\_\(\[])(?:[Ss]|Season\s*)(\d+)[ \.\-\_]*(?:[Ee]|Episode\s*)(\d+)/i, isS: true }, // S01E05
    { rx: /(?:^|[ \.\-\_\(\[])[Ss](\d+)[ \.\-\_]*[Bb](\d+)/i, isS: true }, // S01 B05
    { rx: /(?:^|[ \.\-\_\(\[])(\d+)x(\d+)/i, isS: true }, // 1x05
    { rx: /(?:^|[ \.\-\_\(\[])[Ee](\d+)[ \.\-\_]*[Bb][Ll][Mm]/i, isS: false }, // E20 Blm
    { rx: /(?:^|[ \.\-\_\(\[])(\d+)[ \.\-\_]*[Bb][Ll][Mm]/i, isS: false }, // 78 BLM
    { rx: /(?:^|[ \.\-\_\(\[])[Ee](\d+)(?:[ \.\-\_\)\]]|$)/i, isS: false }, // E05
    { rx: /(?:^|[ \.\-\_\(\[])(\d+)[ \.\-\_]*[Bb][öo]l[üu]m/i, isS: false }, // 5.Bölüm
  ];

  for (const pattern of regexes) {
    const match = name.match(pattern.rx);
    if (match) {
      type = "series";
      if (pattern.isS) {
        detectedSeason = parseInt(match[1], 10);
        detectedEpisode = parseInt(match[2], 10);
      } else {
        detectedSeason = 1; // Sadece bölüm varsa otomatik 1. Sezon say
        detectedEpisode = parseInt(match[1], 10);
      }
      titleCutIndex = Math.min(titleCutIndex, match.index!); // Diziyi bulduğu yerden kes
      break;
    }
  }

  // 3. YILI BUL (Dizi değilse veya yıl daha önce yazılmışsa yıldan itibaren kes)
  const yearMatch = name.match(/[ \.\-\_\(\[](19\d{2}|20\d{2})(?:[ \.\-\_\)\]]|$)/);
  if (yearMatch) {
    detectedYear = parseInt(yearMatch[1], 10);
    titleCutIndex = Math.min(titleCutIndex, yearMatch.index!); // Yılı bulduğu yerden kes
  }

  // 4. KALİTE ETİKETLERİNİ BUL (Eğer dosya adında yıl yoksa, kalite yazdığı yerden kes)
  const qualityMatch = name.match(/\b(1080p|720p|480p|4k|2160p|WEB-DL|Web DL|WEBRip|BluRay|BDRip|HDRip|DVDRip|HDTV|x264|x265|HEVC|AAC|AC3|DTS|REMUX|PROPER)\b/i);
  if (qualityMatch) {
    titleCutIndex = Math.min(titleCutIndex, qualityMatch.index!); // Kalite etiketini bulduğu yerden kes
  }

  // 5. BAŞLIĞI KES VE TEMİZLE
  let detectedTitle = name.substring(0, titleCutIndex);
  
  // Noktaları ve alt çizgileri boşluğa çevir
  detectedTitle = detectedTitle.replace(/[\.\_]/g, " ");

  // Baştaki ve sondaki gereksiz parantezleri, tireleri temizle
  detectedTitle = detectedTitle
    .replace(/[-\s\[\]\(\)]+$/, "") // Sondaki çöpleri at
    .replace(/^[-\s\[\]\(\)]+/, "") // Baştaki çöpleri at
    .replace(/\s{2,}/g, " ") // Çift boşlukları tek boşluk yap
    .trim();

  // Eğer kesme işleminden sonra isim tamamen silindiyse çökmemesi için isme dön
  if (!detectedTitle) {
    detectedTitle = name.replace(/[\.\_]/g, " ").replace(/\s{2,}/g, " ").trim();
  }

  return {
    detectedTitle,
    detectedSeason,
    detectedEpisode,
    type,
    detectedYear
  };
}

/** Video dosyası mı? */
export function isVideoFile(filename: string): boolean {
  const lower = filename.toLowerCase();
  return VIDEO_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

/** Klasördeki tüm video dosyalarını recursive tara */
export async function scanDirectory(
  dirHandle: FileSystemDirectoryHandle,
  basePath = ""
): Promise<ScannedFile[]> {
  const files: ScannedFile[] = [];

  for await (const [name, handle] of dirHandle as any) {
    const currentPath = basePath ? `${basePath}/${name}` : name;

    if (handle.kind === "file") {
      if (isVideoFile(name)) {
        const file = await handle.getFile();
        const parsed = parseFileName(name);
        files.push({
          name,
          path: currentPath,
          size: file.size,
          fileHandle: file,
          handle: handle as FileSystemFileHandle,
          ...parsed,
        });
      }
    } else if (handle.kind === "directory") {
      // Alt klasörü tara
      try {
        const subFiles = await scanDirectory(handle as FileSystemDirectoryHandle, currentPath);
        files.push(...subFiles);
      } catch (e) {
        console.warn(`Alt klasör taranamadı: ${currentPath}`, e);
      }
    }
  }

  return files;
}

/** TMDB'de arama yap */
export async function searchTMDB(
  title: string,
  type: "movie" | "series",
  apiKey: string,
  year?: number
): Promise<TMDBResult | null> {
  const mediaType = type === "movie" ? "movie" : "tv";
  const yearParam = year ? `&year=${year}` : "";
  const url = `https://api.themoviedb.org/3/search/${mediaType}?api_key=${apiKey}&query=${encodeURIComponent(title)}&language=tr-TR${yearParam}`;

  try {
    const res = await fetch(url);
    const data = await res.json();
    if (data.results && data.results.length > 0) {
      return data.results[0];
    }

    // Türkçe sonuç yoksa İngilizce dene
    const urlEn = `https://api.themoviedb.org/3/search/${mediaType}?api_key=${apiKey}&query=${encodeURIComponent(title)}&language=en-US${yearParam}`;
    const resEn = await fetch(urlEn);
    const dataEn = await resEn.json();
    return dataEn.results?.[0] ?? null;
  } catch (e) {
    return null;
  }
}

/** TMDB'den detaylı bilgi çek (sezon sayısı vb.) */
export async function getTMDBDetails(
  id: number,
  type: "movie" | "series",
  apiKey: string
): Promise<any> {
  const mediaType = type === "movie" ? "movie" : "tv";
  const url = `https://api.themoviedb.org/3/${mediaType}/${id}?api_key=${apiKey}&language=tr-TR&append_to_response=release_dates,content_ratings`;
  try {
    const res = await fetch(url);
    return await res.json();
  } catch (e) {
    return null;
  }
}

/** TMDB sonucundan Movie objesine dönüştür */
export function tmdbToMovie(
  result: TMDBResult,
  details: any,
  type: "movie" | "series"
): Record<string, any> {
  const title = type === "movie"
    ? (details?.title || result.title || "")
    : (details?.name || result.name || "");

  const year = type === "movie"
    ? parseInt((details?.release_date || result.release_date || "0").split("-")[0])
    : parseInt((details?.first_air_date || result.first_air_date || "0").split("-")[0]);

  const genres = (details?.genres || [])
    .map((g: any) => TMDB_GENRE_MAP[g.id] || g.name)
    .filter(Boolean)
    .slice(0, 4);

  const thumbnail = result.poster_path
    ? `https://image.tmdb.org/t/p/w500${result.poster_path}`
    : "https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?w=400&h=600&fit=crop";

  const backdrop = result.backdrop_path
    ? `https://image.tmdb.org/t/p/original${result.backdrop_path}`
    : thumbnail;

  const score = Math.round(result.vote_average * 10) / 10;

  // Yaş sınırı
  let rating = "13+";
  if (type === "movie") {
    const trCert = details?.release_dates?.results?.find((r: any) => r.iso_3166_1 === "TR");
    const usCert = details?.release_dates?.results?.find((r: any) => r.iso_3166_1 === "US");
    const cert = trCert?.release_dates?.[0]?.certification || usCert?.release_dates?.[0]?.certification;
    if (cert) {
      if (["G", "PG", "TV-Y", "TV-G"].includes(cert)) rating = "7+";
      else if (["PG-13", "TV-PG", "TV-14"].includes(cert)) rating = "13+";
      else if (["R", "TV-MA"].includes(cert)) rating = "18+";
      else if (["NC-17"].includes(cert)) rating = "18+";
    }
  }

  // Süre
  let duration = "";
  if (type === "movie" && details?.runtime) {
    const h = Math.floor(details.runtime / 60);
    const m = details.runtime % 60;
    duration = h > 0 ? `${h}s ${m}dk` : `${m}dk`;
  } else if (type === "series") {
    const seasons = details?.number_of_seasons || 1;
    duration = `${seasons} Sezon`;
  }

  return {
    title,
    description: details?.overview || result.overview || "",
    genre: genres.length > 0 ? genres : ["Dram"],
    year: year || new Date().getFullYear(),
    rating,
    score: score || 7.0,
    duration,
    thumbnail,
    backdrop,
    type,
    seasons: type === "series" ? (details?.number_of_seasons || 1) : undefined,
    isTrending: result.vote_average >= 8,
    isNew: false,
    videoUrl: "",
    episodes: type === "series" ? [] : undefined,
  };
}

/** Dosya boyutunu okunabilir formata çevir */
export function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
}
