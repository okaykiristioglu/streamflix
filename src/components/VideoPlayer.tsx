import React, { useEffect, useRef, useState, useCallback } from "react";
import Hls from "hls.js";
import {
  X, Play, Pause, Volume2, VolumeX, Maximize, Minimize,
  SkipForward, RotateCcw, AlertCircle, Loader, RefreshCw,
  PictureInPicture, FileAudio, Captions
} from "lucide-react";
import { useWatchHistory } from "../context/WatchHistoryContext";

const API = window.location.port === "5173" ? "http://localhost:3001" : "";

function fmt(s: number) {
  if (!isFinite(s) || s < 0) return "0:00";
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = Math.floor(s % 60);
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}` : `${m}:${String(sec).padStart(2, "0")}`;
}

const LANGS: Record<string, string> = { tur: "🇹🇷 Türkçe", tr: "🇹🇷 Türkçe", eng: "🇬🇧 İngilizce", en: "🇬🇧 İngilizce", und: "🎵 Varsayılan" };
function langLabel(l: string, t: string, i: number) { return LANGS[l?.toLowerCase()] || t || `Ses ${i + 1}`; }

const LOCAL_SEEK_LIMIT = 45;

const VideoPlayer: React.FC<any> = ({ url, title, movieId, movieType = "movie", initialEpisode, onClose }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const activeSessionRef = useRef<string>("");
  const rawPathRef = useRef("");
  const sessionOffsetRef = useRef(0);
  const seekDragRef = useRef(false);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const subtitleBlobUrlRef = useRef<string | null>(null);

  const { saveProgress, getProgress } = useWatchHistory();
  const [phase, setPhase] = useState<"loading" | "ready" | "error">("loading");
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [displayTime, setDisplayTime] = useState(0);
  const [totalDuration, setTotalDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [showCtrl, setShowCtrl] = useState(true);
  const [audioTracks, setAudioTracks] = useState<any[]>([]);
  const [activeAudio, setActiveAudio] = useState(0);
  const [menuAudio, setMenuAudio] = useState(false);
  const [serverSubs, setServerSubs] = useState<any[]>([]);
  const [activeSubtitle, setActiveSubtitle] = useState<number | null>(null);
  const [menuSub, setMenuSub] = useState(false);
  const [fullscr, setFullscr] = useState(false);
  const [isPiP, setIsPiP] = useState(false);

  const cleanupSubtitleTrack = () => {
    const video = videoRef.current;
    if (!video) return;
    Array.from(video.querySelectorAll("track")).forEach((t) => t.remove());
    Array.from(video.textTracks).forEach((t) => { t.mode = "disabled"; });
    if (subtitleBlobUrlRef.current) {
      URL.revokeObjectURL(subtitleBlobUrlRef.current);
      subtitleBlobUrlRef.current = null;
    }
  };

  const killSession = useCallback(() => {
    if (activeSessionRef.current) {
      navigator.sendBeacon(`${API}/api/stream/hls/${activeSessionRef.current}/stop`);
      activeSessionRef.current = "";
    }
    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }
  }, []);

  useEffect(() => () => { cleanupSubtitleTrack(); killSession(); }, [killSession]);

  const resetTimer = useCallback(() => {
    setShowCtrl(true);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => {
      if (videoRef.current && !videoRef.current.paused) setShowCtrl(false);
    }, 3500);
  }, []);

  const fetchInfo = useCallback(async (fp: string) => {
    try {
      const r = await fetch(`${API}/api/stream/info?path=${encodeURIComponent(fp)}`);
      const d = await r.json();
      if (Number.isFinite(d.duration) && d.duration > 0) setTotalDuration(d.duration);
      if (d.audioStreams) setAudioTracks(d.audioStreams);
      if (d.subtitleStreams) setServerSubs(d.subtitleStreams);
    } catch { }
  }, []);

  const startStream = useCallback(async (fp: string, track: number, seek = 0) => {
    setPhase("loading");
    cleanupSubtitleTrack();
    killSession();
    sessionOffsetRef.current = Math.max(0, seek);
    setCurrentTime(Math.max(0, seek));
    setDisplayTime(Math.max(0, seek));

    try {
      const r = await fetch(`${API}/api/stream/hls/start?path=${encodeURIComponent(fp)}&audioTrack=${track}&seek=${Math.max(0, seek)}`);
      const data = await r.json();
      if (!data.streamUrl || !videoRef.current) throw new Error("stream");
      if (data.subtitleStreams) setServerSubs(data.subtitleStreams);
      const hls = new Hls({
        maxBufferLength: 45,
        backBufferLength: 60,
        manifestLoadingMaxRetry: 6,
        levelLoadingMaxRetry: 6,
        fragLoadingMaxRetry: 6,
        enableWorker: true,
      });
      hlsRef.current = hls;
      hls.loadSource(API + data.streamUrl);
      hls.attachMedia(videoRef.current);
      const match = data.streamUrl.match(/hls\/([^\/]+)\/playlist/);
      if (match) activeSessionRef.current = match[1];
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        setPhase("ready");
        const v = videoRef.current;
        if (!v) return;
        v.currentTime = 0;
        v.play().catch(() => { });
      });
      hls.on(Hls.Events.ERROR, (_e, d) => {
        if (d.fatal && hlsRef.current) {
          try {
            if (d.type === Hls.ErrorTypes.NETWORK_ERROR) hlsRef.current.startLoad();
            else if (d.type === Hls.ErrorTypes.MEDIA_ERROR) hlsRef.current.recoverMediaError();
            else setPhase("error");
          } catch {
            setPhase("error");
          }
        }
      });
    } catch {
      setPhase("error");
    }
  }, [killSession]);

  useEffect(() => {
    const fp = url.includes("path=") ? decodeURIComponent(new URL(API + url).searchParams.get("path") || "") : url;
    if (fp) {
      rawPathRef.current = fp;
      fetchInfo(fp);
      const history = getProgress(movieId, initialEpisode?.id);
      const startPoint = history && !history.completed ? history.progress : 0;
      startStream(fp, 0, startPoint);
    }
  }, [url, movieId, initialEpisode?.id, getProgress, fetchInfo, startStream]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;

    const syncTime = () => {
      const absolute = sessionOffsetRef.current + v.currentTime;
      setCurrentTime(absolute);
      if (!seekDragRef.current) setDisplayTime(absolute);
    };
    const onLoadedMeta = () => {
      if (!totalDuration && Number.isFinite(v.duration) && v.duration > 0) {
        setTotalDuration(sessionOffsetRef.current + v.duration);
      }
      syncTime();
    };
    const onDurationChange = () => {
      if (!totalDuration && Number.isFinite(v.duration) && v.duration > 0) {
        setTotalDuration(sessionOffsetRef.current + v.duration);
      }
    };
    const onEnterPiP = () => setIsPiP(true);
    const onLeavePiP = () => setIsPiP(false);

    v.addEventListener("timeupdate", syncTime);
    v.addEventListener("loadedmetadata", onLoadedMeta);
    v.addEventListener("durationchange", onDurationChange);
    v.addEventListener("enterpictureinpicture", onEnterPiP);
    v.addEventListener("leavepictureinpicture", onLeavePiP);
    return () => {
      v.removeEventListener("timeupdate", syncTime);
      v.removeEventListener("loadedmetadata", onLoadedMeta);
      v.removeEventListener("durationchange", onDurationChange);
      v.removeEventListener("enterpictureinpicture", onEnterPiP);
      v.removeEventListener("leavepictureinpicture", onLeavePiP);
    };
  }, [totalDuration]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.volume = volume;
    v.muted = muted;
  }, [volume, muted]);

  useEffect(() => {
    if (!movieId) return;
    const timer = setInterval(() => {
      if (!totalDuration || currentTime <= 5) return;
      saveProgress({
        movieId, movieTitle: title, movieType,
        episodeId: initialEpisode?.id ?? null,
        progress: Math.floor(currentTime),
        duration: Math.floor(totalDuration),
        completed: currentTime / totalDuration > 0.9
      });
    }, 8000);
    return () => clearInterval(timer);
  }, [movieId, title, movieType, initialEpisode?.id, currentTime, totalDuration, saveProgress]);

  const toggleFullscreen = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (!document.fullscreenElement) containerRef.current?.requestFullscreen(); else document.exitFullscreen();
    setTimeout(() => setFullscr(Boolean(document.fullscreenElement)), 100);
  };

  const togglePiP = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else if (document.pictureInPictureEnabled && videoRef.current) await videoRef.current.requestPictureInPicture();
    } catch { }
  };

  const performSeek = useCallback((target: number) => {
    const v = videoRef.current;
    if (!v || totalDuration <= 0 || !rawPathRef.current) return;
    const safe = Math.min(Math.max(0, target), totalDuration);
    const absoluteNow = sessionOffsetRef.current + v.currentTime;
    const delta = Math.abs(safe - absoluteNow);
    const sessionEnd = sessionOffsetRef.current + (Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 0);

    setDisplayTime(safe);

    if (safe >= sessionOffsetRef.current && (sessionEnd <= sessionOffsetRef.current || safe <= sessionEnd) && delta <= LOCAL_SEEK_LIMIT) {
      try {
        v.currentTime = Math.max(0, safe - sessionOffsetRef.current);
        setCurrentTime(safe);
        return;
      } catch { }
    }

    startStream(rawPathRef.current, activeAudio, safe);
  }, [totalDuration, activeAudio, startStream]);

  const handleSeekInput = (value: number, commit = false) => {
    const safe = Math.min(Math.max(0, value), totalDuration || value);
    setDisplayTime(safe);
    if (commit) {
      seekDragRef.current = false;
      performSeek(safe);
    }
  };

  async function loadSubtitle(idx: number | null) {
    cleanupSubtitleTrack();
    setActiveSubtitle(idx);
    setMenuSub(false);
    if (idx === null) return;
    const v = videoRef.current; if (!v) return;
    try {
      const src = `${API}/api/stream/subtitle?path=${encodeURIComponent(rawPathRef.current)}&track=${idx}&_=${Date.now()}`;
      const response = await fetch(src);
      const vttText = await response.text();
      const blob = new Blob([vttText], { type: "text/vtt" });
      const blobUrl = URL.createObjectURL(blob);
      subtitleBlobUrlRef.current = blobUrl;
      const trackEl = document.createElement("track");
      trackEl.kind = "subtitles";
      trackEl.label = `Subtitle ${idx}`;
      trackEl.src = blobUrl;
      trackEl.default = true;
      v.appendChild(trackEl);
      trackEl.addEventListener("load", () => {
        const tracks = Array.from(v.textTracks);
        tracks.forEach((t) => (t.mode = "hidden"));
        if (tracks.length > 0) tracks[tracks.length - 1].mode = "showing";
      });
    } catch { }
  }

  const retryStream = () => startStream(rawPathRef.current, activeAudio, currentTime || displayTime || 0);
  const handleClose = () => { cleanupSubtitleTrack(); killSession(); onClose(); };
  const progressPercent = totalDuration > 0 ? Math.min((displayTime / totalDuration) * 100, 100) : 0;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (["INPUT", "TEXTAREA", "SELECT"].includes((e.target as HTMLElement)?.tagName)) return;
      if (e.key === " ") { e.preventDefault(); playing ? videoRef.current?.pause() : videoRef.current?.play(); }
      if (e.key.toLowerCase() === "k") { playing ? videoRef.current?.pause() : videoRef.current?.play(); }
      if (e.key.toLowerCase() === "j") performSeek(currentTime - 10);
      if (e.key.toLowerCase() === "l") performSeek(currentTime + 10);
      if (e.key.toLowerCase() === "f") toggleFullscreen();
      if (e.key.toLowerCase() === "m") setMuted((prev) => !prev);
      resetTimer();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [playing, currentTime, resetTimer, performSeek]);

  return (
    <div ref={containerRef} className="fixed inset-0 z-[9999] bg-black flex flex-col text-white font-sans overflow-hidden select-none" onMouseMove={resetTimer}>
      <div className={`absolute top-0 left-0 right-0 z-50 p-4 flex justify-between items-center bg-gradient-to-b from-black/90 to-transparent transition-opacity duration-500 ${showCtrl ? "opacity-100" : "opacity-0"}`}>
        <button onClick={handleClose} className="p-2.5 bg-white/10 rounded-full hover:bg-red-600 transition-all"><X size={20} /></button>
        <div className="text-center"><p className="font-bold text-lg md:text-xl drop-shadow-lg">{title}</p></div>
        <div className="w-10" />
      </div>

      <div className="flex-1 relative flex items-center justify-center bg-black group" onDoubleClick={() => toggleFullscreen()}>
        {phase === "loading" && <div className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-black/60 backdrop-blur-sm"><Loader className="animate-spin text-purple-500 mb-4" size={64} /><p className="text-xl font-medium tracking-wide">Akış Hazırlanıyor...</p></div>}
        {phase === "error" && <div className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-black"><AlertCircle className="text-red-500 mb-4" size={64} /><p className="text-xl font-bold">Video Yüklenemedi</p><button onClick={retryStream} className="mt-4 px-6 py-2 bg-white/10 rounded-lg hover:bg-white/20 transition-all flex items-center gap-2"><RefreshCw size={18} /> Tekrar Dene</button></div>}
        <video ref={videoRef} crossOrigin="anonymous" className="w-full h-full max-h-screen object-contain pointer-events-none" autoPlay playsInline onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} />
        {phase === "ready" && showCtrl && (
          <div className="absolute inset-0 flex items-center justify-center z-10 pointer-events-none">
            <button onClick={(e) => { e.stopPropagation(); playing ? videoRef.current?.pause() : videoRef.current?.play(); }} className="pointer-events-auto w-20 h-20 md:w-24 md:h-24 rounded-full bg-black/40 hover:bg-purple-600/80 backdrop-blur flex items-center justify-center text-white transition-all transform hover:scale-110 shadow-2xl">
              {playing ? <Pause size={40} fill="currentColor" /> : <Play size={40} fill="currentColor" className="ml-2" />}
            </button>
          </div>
        )}
      </div>

      <div className={`absolute bottom-0 left-0 right-0 z-50 p-6 bg-gradient-to-t from-black/95 via-black/70 to-transparent transition-opacity duration-500 ${showCtrl || !playing ? "opacity-100" : "opacity-0"}`}>
        <div className="mb-4 px-2">
          <input
            type="range"
            min={0}
            max={Math.max(totalDuration, 0)}
            step={1}
            value={Math.min(displayTime, totalDuration || displayTime)}
            onMouseDown={() => { seekDragRef.current = true; }}
            onTouchStart={() => { seekDragRef.current = true; }}
            onChange={(e) => handleSeekInput(Number(e.target.value), false)}
            onMouseUp={(e) => handleSeekInput(Number((e.target as HTMLInputElement).value), true)}
            onTouchEnd={(e) => handleSeekInput(Number((e.target as HTMLInputElement).value), true)}
            className="w-full h-2 accent-purple-500 bg-white/20 rounded-lg cursor-pointer"
          />
          <div className="flex justify-between text-sm text-white/50 mt-2 font-mono"><span>{fmt(displayTime)}</span><span>{fmt(totalDuration)}</span></div>
        </div>

        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 md:gap-6">
            <button onClick={(e) => { e.stopPropagation(); playing ? videoRef.current?.pause() : videoRef.current?.play(); }} className="p-4 bg-white text-black rounded-full hover:scale-110 transition-transform shadow-xl">{playing ? <Pause fill="black" size={24} /> : <Play fill="black" size={24} className="ml-1" />}</button>
            <div className="flex items-center gap-4">
              <button onClick={(e) => { e.stopPropagation(); performSeek(currentTime - 10); }} className="text-white/70 hover:text-white transition-colors"><RotateCcw size={26} /></button>
              <button onClick={(e) => { e.stopPropagation(); performSeek(currentTime + 10); }} className="text-white/70 hover:text-white transition-colors"><SkipForward size={26} /></button>
            </div>
            <div className="flex items-center gap-2 group/vol">
              <button onClick={(e) => { e.stopPropagation(); setMuted(!muted); }} className="text-white/70 hover:text-white">{muted || volume === 0 ? <VolumeX size={24} /> : <Volume2 size={24} />}</button>
              <input type="range" min="0" max="1" step="0.05" value={muted ? 0 : volume} onChange={(e) => { const val = parseFloat(e.target.value); setVolume(val); setMuted(val === 0); }} className="w-0 opacity-0 group-hover/vol:w-24 group-hover/vol:opacity-100 transition-all accent-purple-500" onClick={(e) => e.stopPropagation()} />
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="relative">
              <button onClick={(e) => { e.stopPropagation(); setMenuAudio((v) => !v); setMenuSub(false); }} className={`flex items-center gap-2 px-4 py-2 rounded-xl transition-all border ${menuAudio ? "bg-purple-600 border-purple-400" : "bg-white/10 border-white/5 hover:bg-white/20"}`}><FileAudio size={18} /><span className="hidden md:inline font-medium">Ses</span></button>
              {menuAudio && <div className="absolute bottom-16 right-0 w-64 bg-[#171717] border border-white/10 rounded-2xl overflow-hidden shadow-2xl z-20"><div className="p-3 border-b border-white/5 bg-white/5 font-bold text-xs uppercase tracking-widest text-white/40">Ses Seçimi</div>{audioTracks.map((t, i) => <button key={i} onClick={(e) => { e.stopPropagation(); setActiveAudio(i); setMenuAudio(false); startStream(rawPathRef.current, i, currentTime); }} className={`w-full text-left px-4 py-3.5 text-sm transition-colors ${activeAudio === i ? "bg-purple-600/20 text-white" : "text-white/80 hover:bg-white/5"}`}>{langLabel(t.language, t.title, i)}</button>)}</div>}
            </div>

            <div className="relative">
              <button onClick={(e) => { e.stopPropagation(); setMenuSub((v) => !v); setMenuAudio(false); }} className={`flex items-center gap-2 px-4 py-2 rounded-xl transition-all border ${menuSub ? "bg-purple-600 border-purple-400" : "bg-white/10 border-white/5 hover:bg-white/20"}`}><Captions size={18} /><span className="hidden md:inline font-medium">Altyazı</span></button>
              {menuSub && <div className="absolute bottom-16 right-0 w-64 bg-[#171717] border border-white/10 rounded-2xl overflow-hidden shadow-2xl z-20"><div className="p-3 border-b border-white/5 bg-white/5 font-bold text-xs uppercase tracking-widest text-white/40">Altyazı Seçimi</div><button onClick={(e) => { e.stopPropagation(); loadSubtitle(null); }} className={`w-full text-left px-4 py-3.5 text-sm transition-colors ${activeSubtitle === null ? "bg-purple-600/20 text-white" : "text-white/80 hover:bg-white/5"}`}>Kapalı</button>{serverSubs.map((s, i) => <button key={i} onClick={(e) => { e.stopPropagation(); loadSubtitle(i); }} className={`w-full text-left px-4 py-3.5 text-sm transition-colors ${activeSubtitle === i ? "bg-purple-600/20 text-white" : "text-white/80 hover:bg-white/5"}`}>{langLabel(s.language, s.title, i)}</button>)}</div>}
            </div>

            <button onClick={togglePiP} className={`p-3 rounded-xl border transition-all ${isPiP ? "bg-purple-600/20 border-purple-500/40 text-white" : "bg-white/10 border-white/5 hover:bg-white/20 text-white/80"}`}><PictureInPicture size={18} /></button>
            <button onClick={(e) => toggleFullscreen(e)} className="p-3 rounded-xl border bg-white/10 border-white/5 hover:bg-white/20 transition-all text-white/80">{fullscr ? <Minimize size={18} /> : <Maximize size={18} />}</button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default VideoPlayer;
