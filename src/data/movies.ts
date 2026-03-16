export interface Episode {
  id: number;
  seasonNumber: number;
  episodeNumber: number;
  title: string;
  description: string;
  duration: string;
  videoUrl: string;
  thumbnail?: string;
}

export interface Movie {
  id: number;
  title: string;
  description: string;
  genre: string[];
  year: number;
  rating: string;
  score: number;
  duration: string;
  thumbnail: string;
  backdrop: string;
  isTrending?: boolean;
  isNew?: boolean;
  type: "movie" | "series";
  seasons?: number;
  videoUrl?: string;
  episodes?: Episode[];
}

// Varsayılan içerik YOK — kullanıcı kendi ekleyecek
export const movies: Movie[] = [];

export const categories = [
  "Tümü",
  "Aksiyon",
  "Dram",
  "Komedi",
  "Gerilim",
  "Bilim Kurgu",
  "Romantik",
  "Suç",
  "Macera",
  "Korku",
];
