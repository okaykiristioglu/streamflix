import os
import json
import time
import hashlib
import threading
import subprocess
import re
import urllib.parse
import urllib.request
import uuid
import shutil
import tempfile
from pathlib import Path
from typing import Dict, Any
from queue import Queue
from flask import Flask, request, jsonify, Response, send_file, send_from_directory
from flask_cors import CORS
from watchdog.observers import Observer
from watchdog.events import FileSystemEventHandler

# --- 1. TEMEL AYARLAR VE YAPILANDIRMA ---

app = Flask(__name__, static_folder='dist')
CORS(app)

PORT = int(os.environ.get("PORT", 3001))
BASE_DIR = Path(__file__).parent
DB_PATH = BASE_DIR / "db.json"
VIDEOS_PATH = BASE_DIR / "videos"

# HLS Klasörünü sistemin geçici dizinine alıyoruz (Rclone çakışmasını önlemek için en güvenli yerdir)
HLS_TEMP_DIR = Path(tempfile.gettempdir()) / "streamflix_hls"
HLS_TEMP_DIR.mkdir(parents=True, exist_ok=True)

VIDEOS_PATH.mkdir(parents=True, exist_ok=True)
db_lock = threading.Lock()

sse_clients = []
observer = Observer()
observer.start()
watched_folders_map = {}
active_hls_sessions = {} # Aktif yayınları takip etmek için
scan_status = {"active": {}, "logs": []}
scan_status_lock = threading.Lock()
folder_snapshot_lock = threading.Lock()
folder_snapshots: Dict[str, Dict[str, Any]] = {}
bootstrap_lock = threading.Lock()
background_bootstrapped = False


VIDEO_EXTENSIONS = {".mkv", ".mp4", ".avi", ".mov", ".wmv", ".m4v", ".ts", ".webm", ".flv", ".m2ts", ".mpg", ".mpeg"}
MIME_TYPES = {
    ".mp4": "video/mp4", ".mkv": "video/x-matroska", ".avi": "video/x-msvideo",
    ".mov": "video/quicktime", ".webm": "video/webm", ".ts": "video/mp2t", ".m4v": "video/mp4"
}

def get_ffmpeg_path():
    ext = ".exe" if os.name == 'nt' else ""
    local_ffmpeg = BASE_DIR / "node_modules" / "ffmpeg-static" / f"ffmpeg{ext}"
    if local_ffmpeg.exists(): return str(local_ffmpeg)
    return "ffmpeg"

FFMPEG_PATH = get_ffmpeg_path()


# --- HLS TEMİZLİK ROBOTU (Arka Plan İndirmesini Kesen Güvenlik Ağacı) ---
def cleanup_hls_sessions():
    while True:
        time.sleep(15) # Her 15 saniyede bir kontrol et
        now = time.time()
        for sid in list(active_hls_sessions.keys()):
            session = active_hls_sessions[sid]
            # SADECE 30 saniye boyunca erişilmeyen yayını KESİNLİKLE öldür ve indirmeyi durdur
            if now - session['last_accessed'] > 30:
                try:
                    session['process'].kill()
                except: pass
                try:
                    shutil.rmtree(session['dir'], ignore_errors=True)
                except: pass
                del active_hls_sessions[sid]

threading.Thread(target=cleanup_hls_sessions, daemon=True).start()

# --- 2. VERİTABANI İŞLEMLERİ (JSON - RAM CACHE DESTEKLİ) ---

DB_CACHE = None # Verileri sabit disk yerine RAM'de tutarak 100 kat hızlandırır!

def read_db():
    global DB_CACHE
    with db_lock:
        if DB_CACHE is not None:
            return DB_CACHE  # Eğer RAM'de varsa diski hiç okuma, anında gönder!
            
        if not DB_PATH.exists():
            default_db = {
                "movies": [], "watchlist": [], "liked": [], "tmdbApiKey": "", 
                "watchedFolders": [], "users": [], "watchHistory": [],
                "lastUpdated": time.strftime('%Y-%m-%dT%H:%M:%S.000Z', time.gmtime()),
                "unmatchedQueue": []
            }
            with open(DB_PATH, 'w', encoding='utf-8') as f:
                json.dump(default_db, f, indent=2)
            DB_CACHE = default_db
            return default_db
        try:
            with open(DB_PATH, 'r', encoding='utf-8') as f:
                data = json.load(f)
                for key in ["users", "watchedFolders", "watchHistory", "movies", "watchlist", "liked", "unmatchedQueue"]:
                    if key not in data: data[key] = []
                if "tmdbApiKey" not in data: data["tmdbApiKey"] = ""
                DB_CACHE = data
                return data
        except:
            return {"movies": [], "users": [], "watchHistory": [], "watchedFolders": [], "watchlist": [], "liked": [], "unmatchedQueue": []}

def write_db(data):
    global DB_CACHE
    with db_lock:
        try:
            data["lastUpdated"] = time.strftime('%Y-%m-%dT%H:%M:%S.000Z', time.gmtime())
            DB_CACHE = data # Yazarken RAM'deki kopyayı da anında güncelle
            with open(DB_PATH, 'w', encoding='utf-8') as f:
                json.dump(data, f, indent=2)
            return True
        except Exception as e:
            print(f"DB yazma hatası: {e}")
            return False


def migrate_watched_folder_settings(db=None):
    db = db or read_db()
    changed = False
    for folder in db.get("watchedFolders", []):
        if "active" not in folder:
            folder["active"] = True
            changed = True
        if "autoScan" not in folder:
            # Eski kayıtlar daha önce "izlenen klasör" olarak eklendiği için
            # geriye dönük uyumluluk adına otomatik taramayı açık kabul ediyoruz.
            folder["autoScan"] = True
            changed = True
        if "fileCount" not in folder:
            folder["fileCount"] = 0
            changed = True
    if changed:
        write_db(db)
    return db


def persist_folder_scan_result(folder_path, file_count=0, last_error=None):
    db = read_db()
    changed = False
    for folder in db.get("watchedFolders", []):
        if folder.get("path") == folder_path:
            if folder.get("fileCount") != file_count:
                folder["fileCount"] = file_count
                changed = True
            if last_error is not None and folder.get("lastError") != last_error:
                folder["lastError"] = last_error
                changed = True
            if last_error is None and folder.get("lastError"):
                folder["lastError"] = None
                changed = True
            folder["lastScanAt"] = time.strftime('%Y-%m-%dT%H:%M:%S.000Z', time.gmtime())
            changed = True
            break
    if changed:
        write_db(db)


def compute_folder_snapshot(folder_path):
    summary = {
        "count": 0,
        "total_size": 0,
        "latest_mtime": 0,
        "signature": "0",
    }
    hasher = hashlib.sha1()

    def walk(current_path):
        try:
            with os.scandir(current_path) as entries:
                for entry in entries:
                    if entry.name.startswith('.'):
                        continue
                    try:
                        if entry.is_dir(follow_symlinks=False):
                            walk(entry.path)
                        elif entry.is_file(follow_symlinks=False) and is_video_file(entry.name):
                            stat = entry.stat(follow_symlinks=False)
                            rel = os.path.relpath(entry.path, folder_path)
                            summary["count"] += 1
                            summary["total_size"] += int(stat.st_size)
                            summary["latest_mtime"] = max(summary["latest_mtime"], int(stat.st_mtime_ns))
                            hasher.update(rel.encode('utf-8', errors='ignore'))
                            hasher.update(str(int(stat.st_size)).encode('ascii'))
                            hasher.update(str(int(stat.st_mtime_ns)).encode('ascii'))
                        
                    except Exception:
                        continue
        except Exception:
            return

    walk(folder_path)
    summary["signature"] = hasher.hexdigest()
    return summary

def simple_hash(text):
    if not text: return '0'
    hash_val = 0
    for char in text:
        hash_val = ((hash_val << 5) - hash_val) + ord(char)
        hash_val = (hash_val & 0xFFFFFFFF)
        if hash_val >= 0x80000000:
            hash_val -= 0x100000000
    if hash_val == 0: return '0'
    sign = '-' if hash_val < 0 else ''
    hash_val = abs(hash_val)
    res, chars = '', '0123456789abcdefghijklmnopqrstuvwxyz'
    while hash_val > 0:
        hash_val, rem = divmod(hash_val, 36)
        res = chars[rem] + res
    return sign + res


def normalize_title_from_filename(filename):
    name = Path(filename).stem
    name = re.sub(r'(?i)[._]+', ' ', name)
    name = re.sub(r'(?i)\b(2160p|1080p|720p|480p|x264|x265|h264|h265|hevc|aac|dts|bluray|brrip|webrip|web-dl|hdrip|dvdrip|yify|turkce|dualb|dual|multi|trsub|subbed)\b', ' ', name)
    name = re.sub(r'(?i)\bS(\d{1,2})E(\d{1,2})\b', ' ', name)
    name = re.sub(r'(?i)\b(\d{1,2})x(\d{1,2})\b', ' ', name)
    name = re.sub(r'\b\d{4}\b', ' ', name)
    name = re.sub(r'\s+', ' ', name).strip(' -_.')
    return name.strip()

def parse_series_episode(filename):
    m = re.search(r'(?i)S(\d{1,2})E(\d{1,2})', filename)
    if not m:
        m = re.search(r'(?i)(\d{1,2})x(\d{1,2})', filename)
    if not m:
        return None
    return int(m.group(1)), int(m.group(2))

def placeholder_image(kind='poster'):
    return f'https://placehold.co/{"300x450" if kind=="poster" else "1280x720"}/111827/ffffff?text=StreamFlix'

def tmdb_search_best(title, media_type='movie'):
    db = read_db()
    key = db.get('tmdbApiKey', '')
    if not key or not title:
        return None
    try:
        url = f'https://api.themoviedb.org/3/search/{"tv" if media_type=="series" else "movie"}?api_key={key}&language=tr-TR&query=' + urllib.parse.quote(title)
        with urllib.request.urlopen(url, timeout=8) as r:
            data = json.loads(r.read().decode('utf-8'))
        results = data.get('results', [])
        return results[0] if results else None
    except Exception:
        return None

def tmdb_get_details(tmdb_id, media_type='movie'):
    db = read_db()
    key = db.get('tmdbApiKey', '')
    if not key or not tmdb_id:
        return None
    try:
        media = 'tv' if media_type == 'series' else 'movie'
        url = f'https://api.themoviedb.org/3/{media}/{tmdb_id}?api_key={key}&language=tr-TR'
        with urllib.request.urlopen(url, timeout=8) as r:
            return json.loads(r.read().decode('utf-8'))
    except Exception:
        return None

def make_movie_from_match(title, file_info, media_type='movie', tmdb=None):
    year = 0
    m = re.search(r'\b(19\d{2}|20\d{2})\b', file_info.get('name', ''))
    if m:
        year = int(m.group(1))
    overview = tmdb.get('overview') if tmdb else ''
    release = (tmdb.get('release_date') or tmdb.get('first_air_date') or '') if tmdb else ''
    if release and len(release) >= 4:
        try:
            year = int(release[:4])
        except:
            pass
    return {
        'id': int(time.time() * 1000),
        'title': (tmdb.get('title') or tmdb.get('name') or title) if tmdb else title,
        'description': overview or f'{title} için otomatik içe aktarılan içerik.',
        'genre': [],
        'year': year or time.gmtime().tm_year,
        'rating': 'TMDB' if tmdb else 'Otomatik',
        'score': round(float(tmdb.get('vote_average', 0) or 0), 1) if tmdb else 0,
        'duration': '—',
        'thumbnail': f"https://image.tmdb.org/t/p/w500{tmdb.get('poster_path')}" if tmdb and tmdb.get('poster_path') else placeholder_image('poster'),
        'backdrop': f"https://image.tmdb.org/t/p/original{tmdb.get('backdrop_path')}" if tmdb and tmdb.get('backdrop_path') else placeholder_image('backdrop'),
        'type': media_type,
        'videoUrl': file_info.get('path') if media_type == 'movie' else None,
        'episodes': [] if media_type == 'series' else None,
        'autoImported': True,
        'sourcePath': file_info.get('path'),
        'tmdbId': tmdb.get('id') if tmdb else None,
    }

def enqueue_unmatched(file_info, parsed_title, media_type='movie', reason='tmdb_not_found'):
    db = read_db()
    queue = db.setdefault('unmatchedQueue', [])
    if any(item.get('filePath') == file_info.get('path') for item in queue):
        return
    queue.insert(0, {
        'id': int(time.time() * 1000),
        'title': parsed_title or Path(file_info.get('name','')).stem,
        'type': media_type,
        'filePath': file_info.get('path'),
        'fileName': file_info.get('name'),
        'reason': reason,
        'addedAt': time.strftime('%Y-%m-%dT%H:%M:%S.000Z', time.gmtime())
    })
    write_db(db)

def auto_import_files(files):
    db = read_db()
    movies = db.setdefault('movies', [])
    imported = 0
    unmatched = 0
    for file_info in files:
        if any(m.get('sourcePath') == file_info.get('path') for m in movies if m.get('type') == 'movie'):
            continue
        parsed_title = normalize_title_from_filename(file_info.get('name', ''))
        if not parsed_title:
            enqueue_unmatched(file_info, '', 'movie', 'parse_failed')
            unmatched += 1
            continue
        series_info = parse_series_episode(file_info.get('name', ''))
        media_type = 'series' if series_info else 'movie'
        tmdb = tmdb_search_best(parsed_title, media_type)
        if media_type == 'movie':
            if not tmdb:
                enqueue_unmatched(file_info, parsed_title, media_type)
                unmatched += 1
                continue
            movie = make_movie_from_match(parsed_title, file_info, media_type, tmdb)
            movies.append(movie)
            imported += 1
        else:
            season_no, episode_no = series_info
            series = next((m for m in movies if m.get('type')=='series' and ((tmdb and m.get('tmdbId') == tmdb.get('id')) or m.get('title','').lower()==(tmdb.get('name') if tmdb else parsed_title).lower())), None)
            if not tmdb and not series:
                enqueue_unmatched(file_info, parsed_title, media_type)
                unmatched += 1
                continue
            if not series:
                series = make_movie_from_match(parsed_title, file_info, media_type, tmdb)
                series['videoUrl'] = None
                series['episodes'] = []
                movies.append(series)
            episodes = series.setdefault('episodes', [])
            if any(e.get('videoUrl') == file_info.get('path') for e in episodes):
                continue
            episodes.append({
                'id': max([e.get('id',0) for e in episodes]+[0]) + 1,
                'seasonNumber': season_no,
                'episodeNumber': episode_no,
                'title': f'S{season_no:02d}E{episode_no:02d}',
                'description': '',
                'duration': '—',
                'videoUrl': file_info.get('path'),
                'thumbnail': series.get('thumbnail')
            })
            episodes.sort(key=lambda e:(e.get('seasonNumber',0), e.get('episodeNumber',0)))
            series['seasons'] = max(series.get('seasons',0), season_no)
            imported += 1
    write_db(db)
    if imported:
        broadcast_sse('movies-updated', {'action': 'auto-import', 'count': imported})
    return {'imported': imported, 'unmatched': unmatched}

def init_admin_user():
    db = read_db()
    if not db.get("users"):
        db["users"] = [{
            "id": 1, "username": "admin", "email": "admin@streamflix.local",
            "password": simple_hash("admin123"), "role": "admin",
            "createdAt": time.strftime('%Y-%m-%dT%H:%M:%S.000Z', time.gmtime())
        }]
        write_db(db)
        print("👤 Varsayılan admin oluşturuldu (admin@streamflix.local / admin123)")


# --- 3. GERÇEK ZAMANLI OLAYLAR VE DOSYA İZLEME (SSE & WATCHDOG) ---

def broadcast_sse(event, data):
    message = f"event: {event}\ndata: {json.dumps(data)}\n\n"
    for queue in sse_clients: queue.put(message)

@app.route('/api/events')
def sse_stream():
    def event_stream():
        q = Queue()
        sse_clients.append(q)
        try:
            yield f"event: connected\ndata: {json.dumps({'message': 'SSE bağlandı'})}\n\n"
            while True:
                try:
                    msg = q.get(timeout=30)
                    yield msg
                except:
                    yield ": heartbeat\n\n"
        except GeneratorExit:
            if q in sse_clients: sse_clients.remove(q)
    return Response(event_stream(), content_type='text/event-stream', headers={
        'Cache-Control': 'no-cache', 'Connection': 'keep-alive', 'Access-Control-Allow-Origin': '*'
    })



def append_scan_log(level, message, folder=None, extra=None):
    entry = {
        "id": int(time.time() * 1000),
        "time": time.strftime('%Y-%m-%dT%H:%M:%S.000Z', time.gmtime()),
        "level": level,
        "message": message,
        "folder": folder,
        "extra": extra or {}
    }
    with scan_status_lock:
        scan_status["logs"].insert(0, entry)
        scan_status["logs"] = scan_status["logs"][:200]
    return entry

def update_scan_state(folder_path, **updates):
    with scan_status_lock:
        current = scan_status["active"].get(folder_path, {
            "folder": folder_path, "running": False, "lastStarted": None,
            "lastFinished": None, "fileCount": 0, "lastError": None, "trigger": None
        })
        current.update(updates)
        scan_status["active"][folder_path] = current
        return current

def run_scan_job(folder_path, trigger='manual', folder_id=None):
    if not folder_path or not os.path.exists(folder_path):
        append_scan_log('error', 'Tarama başlatılamadı: klasör bulunamadı', folder_path)
        persist_folder_scan_result(folder_path, 0, 'Klasör bulunamadı')
        return {"success": False, "fileCount": 0, "files": []}

    with scan_status_lock:
        current = scan_status["active"].get(folder_path)
        if current and current.get('running'):
            return {"success": True, "queued": False, "alreadyRunning": True, "fileCount": current.get('fileCount', 0), "files": []}

    update_scan_state(folder_path, running=True, trigger=trigger, lastStarted=time.strftime('%Y-%m-%dT%H:%M:%S.000Z', time.gmtime()), lastError=None)
    append_scan_log('info', f'Tarama başladı ({trigger})', folder_path, {"folderId": folder_id})

    try:
        files = scan_dir_recursive(folder_path, folder_path)
        import_result = auto_import_files(files)
        snapshot = compute_folder_snapshot(folder_path)
        with folder_snapshot_lock:
            folder_snapshots[folder_path] = snapshot
        update_scan_state(folder_path, running=False, fileCount=len(files), lastFinished=time.strftime('%Y-%m-%dT%H:%M:%S.000Z', time.gmtime()))
        persist_folder_scan_result(folder_path, len(files), None)
        append_scan_log('success', f'Tarama tamamlandı: {len(files)} video bulundu, {import_result["imported"]} içeri aktarıldı, {import_result["unmatched"]} eşleşmedi', folder_path, {"folderId": folder_id, "fileCount": len(files), "imported": import_result['imported'], "unmatched": import_result['unmatched'], "trigger": trigger})
        broadcast_sse('folder-scan', {"folderId": folder_id, "folder": folder_path, "files": files, "background": trigger != 'manual', "imported": import_result['imported'], "unmatched": import_result['unmatched']})
        return {"success": True, "fileCount": len(files), "files": files, "imported": import_result['imported'], "unmatched": import_result['unmatched']}
    except Exception as e:
        update_scan_state(folder_path, running=False, lastError=str(e), lastFinished=time.strftime('%Y-%m-%dT%H:%M:%S.000Z', time.gmtime()))
        persist_folder_scan_result(folder_path, 0, str(e))
        append_scan_log('error', f'Tarama hatası: {e}', folder_path, {"folderId": folder_id})
        return {"success": False, "fileCount": 0, "files": [], "error": str(e)}

def spawn_scan_job(folder_path, trigger='manual', folder_id=None):
    thread = threading.Thread(target=run_scan_job, args=(folder_path, trigger, folder_id), daemon=True)
    thread.start()
    return thread

def periodic_folder_rescan_worker():
    while True:
        time.sleep(10)
        try:
            db = migrate_watched_folder_settings(read_db())
            for folder in db.get('watchedFolders', []):
                folder_path = folder.get('path', '')
                is_active = folder.get('active', True)
                auto_scan = folder.get('autoScan', True)
                if not folder_path:
                    continue
                if not is_active or not auto_scan:
                    stop_watching_folder(folder_path)
                    with folder_snapshot_lock:
                        folder_snapshots.pop(folder_path, None)
                    continue
                if not os.path.exists(folder_path):
                    stop_watching_folder(folder_path)
                    continue

                # Watchdog ayakta kalsın; ağ sürücülerinde polling fallback de devrede olsun.
                start_watching_folder(folder_path)
                current_snapshot = compute_folder_snapshot(folder_path)
                should_scan = False
                with folder_snapshot_lock:
                    previous_snapshot = folder_snapshots.get(folder_path)
                    if previous_snapshot is None:
                        folder_snapshots[folder_path] = current_snapshot
                        should_scan = True
                    elif previous_snapshot.get('signature') != current_snapshot.get('signature'):
                        folder_snapshots[folder_path] = current_snapshot
                        should_scan = True
                if should_scan:
                    append_scan_log('info', 'Arka plan değişiklik kontrolü içerik farkı buldu, tarama başlatılıyor', folder_path, {"folderId": folder.get('id')})
                    spawn_scan_job(folder_path, 'background', folder.get('id'))
        except Exception as e:
            append_scan_log('error', f'Arka plan tarama worker hatası: {e}')

threading.Thread(target=periodic_folder_rescan_worker, daemon=True).start()

def is_video_file(filename):
    return Path(filename).suffix.lower() in VIDEO_EXTENSIONS

def scan_dir_recursive(dir_path, base_dir):
    results = []
    try:
        for entry in os.scandir(dir_path):
            if entry.name.startswith('.'): continue
            if entry.is_dir():
                results.extend(scan_dir_recursive(entry.path, base_dir))
            elif entry.is_file() and is_video_file(entry.name):
                results.append({
                    "name": entry.name, "path": entry.path,
                    "relativePath": os.path.relpath(entry.path, base_dir),
                    "size": entry.stat().st_size
                })
    except Exception as e:
        pass
    return results

class FolderChangeHandler(FileSystemEventHandler):
    def __init__(self, folder_path):
        self.folder_path = folder_path
        self.debounce_timer = None

    def on_any_event(self, event):
        if event.is_directory or not is_video_file(event.src_path): return
        if self.debounce_timer: self.debounce_timer.cancel()
        def trigger_scan():
            append_scan_log('info', 'Dosya değişikliği algılandı, arka plan taraması kuyruğa alındı', self.folder_path)
            spawn_scan_job(self.folder_path, 'watchdog')
            broadcast_sse("folder-change", {"type": "scanned", "folder": self.folder_path, "fileCount": update_scan_state(self.folder_path).get('fileCount', 0)})
        self.debounce_timer = threading.Timer(2.0, trigger_scan)
        self.debounce_timer.start()

def stop_watching_folder(folder_path):
    if folder_path not in watched_folders_map:
        return
    try:
        observer.unschedule(watched_folders_map[folder_path])
    except Exception:
        try:
            watched_folders_map[folder_path].unschedule()
        except Exception:
            pass
    watched_folders_map.pop(folder_path, None)


def start_watching_folder(folder_path):
    if folder_path in watched_folders_map or not os.path.exists(folder_path):
        return
    try:
        print(f"👁️ İzlemeye başlandı: {folder_path}")
        watch = observer.schedule(FolderChangeHandler(folder_path), folder_path, recursive=True)
        watched_folders_map[folder_path] = watch
    except Exception as e:
        append_scan_log('warning', f'Watchdog izleyicisi başlatılamadı, polling fallback kullanılacak: {e}', folder_path)


def bootstrap_background_services(run_startup_scans=True):
    global background_bootstrapped
    with bootstrap_lock:
        if background_bootstrapped:
            return
        background_bootstrapped = True

    init_admin_user()
    db = migrate_watched_folder_settings(read_db())
    for folder in db.get("watchedFolders", []):
        folder_path = folder.get("path")
        if not folder_path or not os.path.exists(folder_path):
            continue
        if folder.get("active", True) and folder.get("autoScan", True):
            start_watching_folder(folder_path)
            with folder_snapshot_lock:
                folder_snapshots[folder_path] = compute_folder_snapshot(folder_path)
            if run_startup_scans:
                spawn_scan_job(folder_path, 'startup', folder.get('id'))


bootstrap_background_services(run_startup_scans=False)

# --- 4. AUTH VE KULLANICI YÖNETİMİ ---

@app.route('/api/auth/register', methods=['POST'])
def register():
    data = request.json
    db = read_db()
    email = data.get("email", "").strip().lower()
    if any(u["email"] == email for u in db.get("users", [])): return jsonify({"error": "Bu e-posta zaten kayıtlı"}), 409
    
    new_user = {
        "id": int(time.time() * 1000), "username": data.get("username", "").strip(),
        "email": email, "password": simple_hash(data.get("password", "")),
        "role": "admin" if len(db.get("users", [])) == 0 else "user",
        "createdAt": time.strftime('%Y-%m-%dT%H:%M:%S.000Z', time.gmtime())
    }
    db.setdefault("users", []).append(new_user)
    write_db(db)
    return jsonify({"user": {k: v for k, v in new_user.items() if k != 'password'}})

@app.route('/api/auth/login', methods=['POST'])
def login():
    data = request.json
    db = read_db()
    user = next((u for u in db.get("users", []) if u["email"] == data.get("email", "").lower()), None)
    
    if not user or user["password"] != simple_hash(data.get("password", "")):
        return jsonify({"error": "E-posta veya şifre hatalı"}), 401
    
    if user.get("isVip") and user.get("vipExpiry"):
        try:
            expiry = time.mktime(time.strptime(user["vipExpiry"], '%Y-%m-%dT%H:%M:%S.000Z'))
            if time.time() > expiry:
                user["isVip"], user["vipExpiry"] = False, None
                write_db(db)
        except: pass
            
    return jsonify({"user": {k: v for k, v in user.items() if k != 'password'}})

@app.route('/api/auth/change-password', methods=['PUT'])
def change_password():
    data = request.json
    db = read_db()
    email = data.get("email", "").lower()
    for u in db.get("users", []):
        if (email and u["email"] == email) or (not email and u["role"] == "admin"):
            if u["password"] != simple_hash(data.get("currentPassword", "")):
                return jsonify({"error": "Mevcut şifre hatalı"}), 401
            u["password"] = simple_hash(data.get("newPassword", ""))
            write_db(db)
            return jsonify({"success": True})
    return jsonify({"error": "Kullanıcı bulunamadı"}), 404

@app.route('/api/auth/users', methods=['GET'])
def get_users():
    return jsonify([{k: v for k, v in u.items() if k != 'password'} for u in read_db().get("users", [])])

@app.route('/api/auth/users/<int:user_id>/role', methods=['PUT'])
def update_role(user_id):
    db = read_db()
    for u in db.get("users", []):
        if u["id"] == user_id:
            u["role"] = request.json.get("role")
            write_db(db)
            return jsonify({"success": True})
    return jsonify({"error": "Bulunamadı"}), 404

@app.route('/api/auth/users/<int:user_id>/vip', methods=['PUT'])
def update_vip(user_id):
    db = read_db()
    for u in db.get("users", []):
        if u["id"] == user_id:
            u["isVip"] = request.json.get("isVip")
            u["vipExpiry"] = request.json.get("vipExpiry") if request.json.get("isVip") else None
            write_db(db)
            return jsonify({"success": True, "user": {k: v for k, v in u.items() if k != 'password'}})
    return jsonify({"error": "Bulunamadı"}), 404

@app.route('/api/auth/users/<int:user_id>', methods=['DELETE'])
def delete_user(user_id):
    db = read_db()
    db["users"] = [u for u in db.get("users", []) if u["id"] != user_id]
    write_db(db)
    return jsonify({"success": True})


# --- 5. TERCİHLER, TMDB VE YEDEKLEME ---

@app.route('/api/preferences', methods=['GET', 'PUT'])
def preferences():
    db = read_db()
    if request.method == 'GET': return jsonify({"watchlist": db.get("watchlist", []), "liked": db.get("liked", [])})
    if "watchlist" in request.json: db["watchlist"] = request.json["watchlist"]
    if "liked" in request.json: db["liked"] = request.json["liked"]
    write_db(db)
    return jsonify({"success": True})

@app.route('/api/tmdb-key', methods=['GET', 'PUT'])
def tmdb_key():
    db = read_db()
    if request.method == 'GET': return jsonify({"key": db.get("tmdbApiKey", "")})
    db["tmdbApiKey"] = request.json.get("key", "")
    write_db(db)
    return jsonify({"success": True})

@app.route('/api/backup', methods=['GET'])
def backup():
    db = read_db()
    return jsonify({
        "version": "1.0", "timestamp": time.strftime('%Y-%m-%dT%H:%M:%S.000Z', time.gmtime()),
        "movies": db.get("movies", []), "userPreferences": {"watchlist": db.get("watchlist", []), "liked": db.get("liked", [])},
        "tmdbApiKey": db.get("tmdbApiKey", ""), "watchedFolders": db.get("watchedFolders", [])
    }), 200, {'Content-Disposition': f'attachment; filename="streamflix_yedek.json"'}

@app.route('/api/restore', methods=['POST'])
def restore():
    data = request.json
    db = migrate_watched_folder_settings(read_db())
    if "movies" in data: db["movies"] = data["movies"]
    if "userPreferences" in data:
        db["watchlist"] = data["userPreferences"].get("watchlist", [])
        db["liked"] = data["userPreferences"].get("liked", [])
    if "tmdbApiKey" in data: db["tmdbApiKey"] = data["tmdbApiKey"]
    if "watchedFolders" in data:
        db["watchedFolders"] = data["watchedFolders"]
        db = migrate_watched_folder_settings(db)
        for f in db["watchedFolders"]:
            if f.get("active", True) and f.get("autoScan", True) and os.path.exists(f["path"]): start_watching_folder(f["path"])
    write_db(db)
    return jsonify({"success": True})


# --- 6. MEDYA TARAYICI VE İZLENEN KLASÖRLER ---

@app.route('/api/fs/roots', methods=['GET'])
def fs_roots():
    roots = []
    if os.name == 'nt':
        import string
        for letter in string.ascii_uppercase:
            if os.path.exists(f"{letter}:\\"): roots.append({"name": f"{letter}:", "path": f"{letter}:\\"})
    else:
        roots.append({"name": "/", "path": "/"})
        for p in [{"name": "Home", "path": os.environ.get("HOME", "/root")}, {"name": "Media", "path": "/media"}, {"name": "Mnt", "path": "/mnt"}]:
            if os.path.exists(p["path"]) and p["path"] != "/": roots.append(p)
    if not any(r["path"] == str(VIDEOS_PATH) for r in roots): roots.append({"name": "📁 StreamFlix Videos", "path": str(VIDEOS_PATH)})
    return jsonify(roots)

@app.route('/api/fs/list', methods=['GET'])
def fs_list():
    dir_path = urllib.parse.unquote(request.args.get('path', ''))
    if not dir_path or not os.path.exists(dir_path): return jsonify({"error": "Klasör bulunamadı"}), 404
    result = []
    for entry in os.scandir(dir_path):
        if entry.is_dir() and not entry.name.startswith('.'):
            result.append({"name": entry.name, "isDir": True, "path": entry.path})
    result.sort(key=lambda x: x["name"].lower())
    return jsonify(result)

@app.route('/api/fs/scan', methods=['GET'])
def fs_scan():
    dir_path = urllib.parse.unquote(request.args.get('path', ''))
    if not dir_path or not os.path.exists(dir_path): return jsonify({"error": "Klasör bulunamadı"}), 404
    return jsonify(scan_dir_recursive(dir_path, dir_path))

@app.route('/api/watched-folders', methods=['GET', 'POST'])
def watched_folders_api():
    db = migrate_watched_folder_settings(read_db())
    if request.method == 'GET':
        folders = []
        with scan_status_lock:
            active_copy = dict(scan_status.get('active', {}))
        for f in db.get("watchedFolders", []):
            exists = os.path.exists(f.get("path", ""))
            state = active_copy.get(f.get('path', ''), {})
            folders.append({
                **f, "exists": exists, "watching": f["path"] in watched_folders_map or (exists and f.get("active", True) and f.get("autoScan", True)),
                "fileCount": state.get('fileCount', f.get('fileCount', 0)),
                "scan": state
            })
        return jsonify(folders)
    
    folder_path = request.json.get("folderPath")
    if not folder_path or not os.path.exists(folder_path): return jsonify({"error": "Klasör bulunamadı"}), 404
    if any(f["path"] == folder_path for f in db.get("watchedFolders", [])): return jsonify({"error": "Zaten izleniyor"}), 409
    
    new_folder = {
        "id": int(time.time() * 1000),
        "path": folder_path,
        "name": request.json.get("name", Path(folder_path).name),
        "active": True,
        "autoScan": bool(request.json.get("autoScan", False)),
        "addedAt": time.strftime('%Y-%m-%dT%H:%M:%S.000Z', time.gmtime())
    }
    db.setdefault("watchedFolders", []).append(new_folder)
    write_db(db)
    if new_folder.get("autoScan"):
        start_watching_folder(folder_path)
    spawn_scan_job(folder_path, 'initial', new_folder['id'])
    return jsonify({**new_folder, "fileCount": 0, "exists": True, "watching": folder_path in watched_folders_map or (new_folder.get("active", True) and new_folder.get("autoScan", False)), "scan": update_scan_state(folder_path)})

@app.route('/api/watched-folders/<int:folder_id>', methods=['PUT', 'DELETE'])
def modify_watched_folder(folder_id):
    db = migrate_watched_folder_settings(read_db())
    if request.method == 'DELETE':
        folder = next((f for f in db.get("watchedFolders", []) if f["id"] == folder_id), None)
        if folder:
            stop_watching_folder(folder["path"])
        db["watchedFolders"] = [f for f in db.get("watchedFolders", []) if f["id"] != folder_id]
        write_db(db)
        return jsonify({"success": True})
        
    for f in db.get("watchedFolders", []):
        if f["id"] == folder_id:
            old_active = f.get("active", True)
            old_auto = f.get("autoScan", False)
            f.update(request.json)
            if f.get("active") is False:
                stop_watching_folder(f["path"])
            else:
                auto_scan_enabled = bool(f.get("autoScan", False))
                if auto_scan_enabled and (not old_active or not old_auto or f["path"] not in watched_folders_map):
                    start_watching_folder(f["path"])
                elif not auto_scan_enabled:
                    stop_watching_folder(f["path"])
            write_db(db)
            return jsonify({"success": True})
    return jsonify({"error": "Klasör bulunamadı"}), 404

@app.route('/api/watched-folders/<int:folder_id>/scan', methods=['POST'])
def scan_watched_folder(folder_id):
    db = read_db()
    folder = next((f for f in db.get("watchedFolders", []) if f["id"] == folder_id), None)
    if not folder or not os.path.exists(folder["path"]): return jsonify({"error": "Klasör bulunamadı"}), 404
    spawn_scan_job(folder['path'], 'manual', folder_id)
    return jsonify({"success": True, "queued": True, "fileCount": 0, "files": []})


@app.route('/api/system/status', methods=['GET'])
def system_status():
    db = migrate_watched_folder_settings(read_db())
    folders = []

    with scan_status_lock:
        active_copy = dict(scan_status.get('active', {}))
        logs_copy = list(scan_status.get('logs', []))

    for f in db.get('watchedFolders', []):
        path = f.get('path', '')
        state = active_copy.get(path, {})
        exists = os.path.exists(path)

        folders.append({
            'id': f.get('id'),
            'path': path,
            'name': f.get('name') or Path(path).name or path,
            'active': f.get('active', True),
            'autoScan': f.get('autoScan', False),
            'addedAt': f.get('addedAt'),
            'exists': exists,
            'watching': path in watched_folders_map or (exists and f.get('active', True) and f.get('autoScan', True)),
            'fileCount': state.get('fileCount', f.get('fileCount', 0)),
            'scan': {
                'running': state.get('running', False),
                'startedAt': state.get('lastStarted'),
                'lastFinished': state.get('lastFinished'),
                'lastError': state.get('lastError'),
                'fileCount': state.get('fileCount', f.get('fileCount', 0)),
                'trigger': state.get('trigger', 'auto'),
                'message': state.get('message', ''),
                'folder': path,
            }
        })

    return jsonify({'folders': folders, 'logs': logs_copy})


@app.route('/api/tmdb/search', methods=['GET'])
def tmdb_search_api():
    query = (request.args.get('query') or '').strip()
    media_type = request.args.get('type', 'movie')
    if media_type not in ['movie', 'series']:
        media_type = 'movie'
    if not query:
        return jsonify([])
    db = read_db()
    key = db.get('tmdbApiKey', '')
    if not key:
        return jsonify([])
    media = 'tv' if media_type == 'series' else 'movie'
    try:
        url = f'https://api.themoviedb.org/3/search/{media}?api_key={key}&language=tr-TR&query=' + urllib.parse.quote(query)
        with urllib.request.urlopen(url, timeout=8) as r:
            data = json.loads(r.read().decode('utf-8'))
        return jsonify(data.get('results', [])[:10])
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/unmatched', methods=['GET'])
def unmatched_list():
    return jsonify(read_db().get('unmatchedQueue', []))

@app.route('/api/unmatched/<int:item_id>/import', methods=['POST'])
def unmatched_import(item_id):
    db = read_db()
    item = next((x for x in db.get('unmatchedQueue', []) if x.get('id') == item_id), None)
    if not item:
        return jsonify({'error': 'Kayıt bulunamadı'}), 404
    payload = request.json or {}
    title = (payload.get('title') or item.get('title') or '').strip()
    media_type = payload.get('type') or item.get('type') or 'movie'
    if not title:
        return jsonify({'error': 'Başlık gerekli'}), 400
    file_info = {'name': item.get('fileName'), 'path': item.get('filePath')}
    tmdb = tmdb_search_best(title, media_type)
    movie = make_movie_from_match(title, file_info, media_type, tmdb)
    if media_type == 'series':
        info = parse_series_episode(item.get('fileName','')) or (1,1)
        movie['videoUrl'] = None
        movie['episodes'] = [{
            'id': 1, 'seasonNumber': info[0], 'episodeNumber': info[1],
            'title': f'S{info[0]:02d}E{info[1]:02d}', 'description': '', 'duration': '—',
            'videoUrl': item.get('filePath'), 'thumbnail': movie.get('thumbnail')
        }]
        movie['seasons'] = info[0]
    db.setdefault('movies', []).append(movie)
    db['unmatchedQueue'] = [x for x in db.get('unmatchedQueue', []) if x.get('id') != item_id]
    write_db(db)
    broadcast_sse('movies-updated', {'action': 'manual-import', 'id': movie['id']})
    return jsonify({'success': True, 'movie': movie})

@app.route('/api/unmatched/<int:item_id>/import-by-tmdb', methods=['POST'])
def unmatched_import_by_tmdb(item_id):
    db = read_db()
    item = next((x for x in db.get('unmatchedQueue', []) if x.get('id') == item_id), None)
    if not item:
        return jsonify({'error': 'Kayıt bulunamadı'}), 404
    payload = request.json or {}
    tmdb_id = payload.get('tmdbId')
    media_type = payload.get('type') or item.get('type') or 'movie'
    if not tmdb_id:
        return jsonify({'error': 'tmdbId gerekli'}), 400

    file_info = {'name': item.get('fileName'), 'path': item.get('filePath')}
    tmdb = tmdb_get_details(tmdb_id, media_type)
    if not tmdb:
        return jsonify({'error': 'TMDB detayları alınamadı'}), 404

    if media_type == 'series':
        parsed_title = tmdb.get('name') or item.get('title') or Path(item.get('fileName', '')).stem
        series = next((m for m in db.setdefault('movies', []) if m.get('type') == 'series' and m.get('tmdbId') == tmdb_id), None)
        if not series:
            series = make_movie_from_match(parsed_title, file_info, media_type, tmdb)
            series['videoUrl'] = None
            series['episodes'] = []
            db.setdefault('movies', []).append(series)
        info = parse_series_episode(item.get('fileName','')) or (1,1)
        episodes = series.setdefault('episodes', [])
        if not any(e.get('videoUrl') == item.get('filePath') for e in episodes):
            episodes.append({
                'id': max([e.get('id',0) for e in episodes] + [0]) + 1,
                'seasonNumber': info[0],
                'episodeNumber': info[1],
                'title': f'S{info[0]:02d}E{info[1]:02d}',
                'description': '',
                'duration': '—',
                'videoUrl': item.get('filePath'),
                'thumbnail': series.get('thumbnail')
            })
            episodes.sort(key=lambda e: (e.get('seasonNumber',0), e.get('episodeNumber',0)))
            series['seasons'] = max(series.get('seasons', 0), info[0])
        movie = series
    else:
        movie = make_movie_from_match(tmdb.get('title') or item.get('title') or '', file_info, media_type, tmdb)
        db.setdefault('movies', []).append(movie)

    db['unmatchedQueue'] = [x for x in db.get('unmatchedQueue', []) if x.get('id') != item_id]
    write_db(db)
    append_scan_log('success', f'Eşleşmeyen kayıt TMDB sonucu ile içe aktarıldı: {movie.get("title")}', item.get('filePath'))
    broadcast_sse('movies-updated', {'action': 'manual-import', 'id': movie['id']})
    return jsonify({'success': True, 'movie': movie})

@app.route('/api/unmatched/<int:item_id>', methods=['DELETE'])
def unmatched_delete(item_id):
    db = read_db()
    before = len(db.get('unmatchedQueue', []))
    db['unmatchedQueue'] = [x for x in db.get('unmatchedQueue', []) if x.get('id') != item_id]
    write_db(db)
    return jsonify({'success': len(db.get('unmatchedQueue', [])) != before})


# --- 7. FİLM VE BÖLÜM (EPISODES) API ---

@app.route('/api/movies', methods=['GET', 'POST'])
def movies_api():
    db = read_db()
    if request.method == 'GET': return jsonify(db.get("movies", []))
    movie = request.json
    movie["id"] = int(time.time() * 1000)
    db.setdefault("movies", []).append(movie)
    write_db(db)
    broadcast_sse("movies-updated", {"action": "add", "id": movie["id"]})
    return jsonify(movie)

@app.route('/api/movies/<int:movie_id>', methods=['PUT', 'DELETE'])
def modify_movie(movie_id):
    db = read_db()
    if request.method == 'DELETE':
        db["movies"] = [m for m in db.get("movies", []) if m["id"] != movie_id]
        write_db(db)
        broadcast_sse("movies-updated", {"action": "delete", "id": movie_id})
        return jsonify({"success": True})
        
    for m in db.get("movies", []):
        if m["id"] == movie_id:
            m.update(request.json)
            m["id"] = movie_id
            write_db(db)
            broadcast_sse("movies-updated", {"action": "update", "id": movie_id})
            return jsonify({"success": True})
    return jsonify({"error": "Film bulunamadı"}), 404

@app.route('/api/movies/batch', methods=['POST'])
def movies_batch():
    db = read_db()
    movies = request.json.get("movies")
    if not isinstance(movies, list): return jsonify({"error": "movies array gerekli"}), 400
    db["movies"] = movies
    write_db(db)
    broadcast_sse("movies-updated", {"action": "batch", "count": len(movies)})
    return jsonify({"success": True, "count": len(movies)})

@app.route('/api/movies/<int:movie_id>/episodes', methods=['POST'])
def add_episode(movie_id):
    db = read_db()
    episode = request.json
    for m in db.get("movies", []):
        if m["id"] == movie_id:
            episodes = m.get("episodes", [])
            episode["id"] = max([e.get("id", 0) for e in episodes] + [0]) + 1
            episodes.append(episode)
            episodes.sort(key=lambda x: (x.get("seasonNumber", 0), x.get("episodeNumber", 0)))
            m["episodes"] = episodes
            write_db(db)
            broadcast_sse("movies-updated", {"action": "episode-add", "movieId": movie_id})
            return jsonify({"success": True})
    return jsonify({"error": "Film bulunamadı"}), 404

@app.route('/api/movies/<int:movie_id>/episodes/<int:ep_id>', methods=['PUT', 'DELETE'])
def modify_episode(movie_id, ep_id):
    db = read_db()
    for m in db.get("movies", []):
        if m["id"] == movie_id:
            if request.method == 'DELETE':
                m["episodes"] = [e for e in m.get("episodes", []) if e.get("id") != ep_id]
            else:
                eps = [e if e.get("id") != ep_id else {**request.json, "id": ep_id} for e in m.get("episodes", [])]
                eps.sort(key=lambda x: (x.get("seasonNumber", 0), x.get("episodeNumber", 0)))
                m["episodes"] = eps
            write_db(db)
            action = "episode-update" if request.method == 'PUT' else "episode-delete"
            broadcast_sse("movies-updated", {"action": action, "movieId": movie_id})
            return jsonify({"success": True})
    return jsonify({"error": "Bulunamadı"}), 404


# --- 8. İZLEME GEÇMİŞİ (WATCH HISTORY) ---

@app.route('/api/watch-history', methods=['POST'])
def save_watch_history():
    data = request.json
    user_id, movie_id = data.get("userId"), data.get("movieId")
    if not user_id or not movie_id: return jsonify({"error": "Eksik parametre"}), 400

    db = read_db()
    ip = request.remote_addr or "unknown"
    user_agent = request.headers.get("User-Agent", "unknown")
    device = "📱 Mobil" if "Mobile" in user_agent else "📱 Tablet" if "Tablet" in user_agent else "🖥️ Masaüstü"

    key = f"{user_id}_{movie_id}_{data.get('episodeId')}" if data.get("episodeId") else f"{user_id}_{movie_id}"
    existing_idx = next((i for i, h in enumerate(db.get("watchHistory", [])) if h["key"] == key), -1)
    
    entry = {
        "key": key, "userId": user_id, "movieId": movie_id,
        "movieTitle": data.get("movieTitle", ""), "movieType": data.get("movieType", "movie"),
        "episodeId": data.get("episodeId"), "episodeTitle": data.get("episodeTitle"),
        "seasonNumber": data.get("seasonNumber"), "episodeNumber": data.get("episodeNumber"),
        "progress": data.get("progress", 0), "duration": data.get("duration", 0),
        "completed": data.get("completed", False), "ip": ip, "device": device, "userAgent": user_agent[:100],
        "lastWatched": time.strftime('%Y-%m-%dT%H:%M:%S.000Z', time.gmtime())
    }

    if existing_idx >= 0:
        entry["firstWatched"] = db["watchHistory"][existing_idx].get("firstWatched")
        db["watchHistory"][existing_idx] = entry
    else:
        entry["firstWatched"] = entry["lastWatched"]
        db.setdefault("watchHistory", []).append(entry)

    if len(db["watchHistory"]) > 10000: db["watchHistory"] = db["watchHistory"][-10000:]
    write_db(db)
    return jsonify({"success": True})

@app.route('/api/watch-history/<int:user_id>', methods=['GET'])
def get_user_history(user_id):
    db = read_db()
    history = [h for h in db.get("watchHistory", []) if h["userId"] == user_id]
    history.sort(key=lambda x: x["lastWatched"], reverse=True)
    return jsonify(history)

@app.route('/api/watch-progress/<int:user_id>/<int:movie_id>', methods=['GET'])
def get_progress(user_id, movie_id):
    episode_id = request.args.get('episodeId')
    db = read_db()
    key = f"{user_id}_{movie_id}_{episode_id}" if episode_id else f"{user_id}_{movie_id}"
    entry = next((h for h in db.get("watchHistory", []) if h["key"] == key), None)
    return jsonify(entry)


# --- 9. STREAM VE FFmpeg İŞLEMLERİ (HLS MOTORU) ---

def get_media_info(file_path):
    command = [FFMPEG_PATH, '-i', file_path, '-hide_banner']
    process = subprocess.Popen(command, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    _, stderr = process.communicate()
    output = stderr.decode('utf-8', errors='ignore')

    duration = 0
    dur_match = re.search(r'Duration:\s*(\d+):(\d+):(\d+)\.(\d+)', output)
    if dur_match:
        h, m, s, ms = map(int, dur_match.groups())
        duration = h * 3600 + m * 60 + s + ms / 100.0

    audio_streams, subtitle_streams = [], []
    a_phys, s_phys = 0, 0

    for line in output.split('\n'):
        match = re.search(r'Stream #0:(\d+)(?:\(([a-zA-Z0-9_]+)\))?.*?:\s+(Audio|Subtitle):\s+(.*)', line)
        if match:
            stream_id = match.group(1)
            lang = match.group(2) if match.group(2) else "und"
            stream_type = match.group(3)
            details = match.group(4)
            codec = details.split(',')[0].strip()

            if stream_type == 'Audio':
                channels = 6 if '5.1' in details else 8 if '7.1' in details else 1 if 'mono' in details else 2
                audio_streams.append({"physical_idx": a_phys, "streamIndex": stream_id, "language": lang, "codec": codec, "channels": channels})
                a_phys += 1
            elif stream_type == 'Subtitle':
                subtitle_streams.append({"physical_idx": s_phys, "streamIndex": stream_id, "language": lang, "codec": codec})
                s_phys += 1

    def get_lang_score(l):
        l = l.lower()
        if l in ['tr', 'tur', 'turkic']: return 2
        if l in ['en', 'eng', 'english']: return 1
        return 0

    audio_streams.sort(key=lambda x: get_lang_score(x['language']), reverse=True)
    subtitle_streams.sort(key=lambda x: get_lang_score(x['language']), reverse=True)

    for i, s in enumerate(audio_streams):
        s['index'] = i
        flag = '🇹🇷' if get_lang_score(s['language'])==2 else '🇬🇧' if get_lang_score(s['language'])==1 else '🌐'
        s['title'] = f"{flag} Ses {i+1} ({s['codec'].upper()})"

    for i, s in enumerate(subtitle_streams):
        s['index'] = i
        flag = '🇹🇷' if get_lang_score(s['language'])==2 else '🇬🇧' if get_lang_score(s['language'])==1 else '📝'
        s['title'] = f"{flag} Altyazı {i+1} ({s['codec'].upper()})"

    if not audio_streams:
        audio_streams.append({"index": 0, "physical_idx": 0, "streamIndex": 0, "language": "und", "title": "Varsayılan Ses", "codec": "unknown", "channels": 2})

    return audio_streams, subtitle_streams, duration


@app.route('/api/stream/hls/start')
def start_hls():
    file_path = urllib.parse.unquote(request.args.get('path', ''))
    audio_track = int(request.args.get('audioTrack', '0'))
    start_seconds = request.args.get('seek', '0')

    if not file_path or not os.path.exists(file_path):
        return jsonify({"error": "Dosya bulunamadı"}), 404

    session_id = str(uuid.uuid4())
    session_dir = HLS_TEMP_DIR / session_id
    session_dir.mkdir(parents=True, exist_ok=True)

    audio_streams, subtitle_streams, _ = get_media_info(file_path)
    physical_audio_idx = audio_streams[audio_track]["physical_idx"] if audio_track < len(audio_streams) else 0

    command = [FFMPEG_PATH, '-hide_banner', '-loglevel', 'error']
    
    # Zaman Çizelgesi Sabitleyici: -ss girişte olmalı
    if float(start_seconds) > 0:
        command.extend(['-ss', str(start_seconds)])

    # DÜZELTME: -re silindi (Maksimum hızda okuyacak). -hls_time 3 yapıldı (Daha hızlı başlayacak)
    command.extend([
        '-i', file_path,
        '-map', '0:v:0', '-map', f'0:a:{physical_audio_idx}',
        '-c:v', 'copy', '-c:a', 'aac', '-ac', '2', '-ab', '192k',
        '-f', 'hls',
        '-hls_time', '3',
        '-hls_list_size', '0',
        '-hls_flags', 'split_by_time+independent_segments',
        '-hls_segment_filename', str(session_dir / 'segment_%05d.ts'),
        str(session_dir / 'playlist.m3u8')
    ])

    process = subprocess.Popen(command)
    active_hls_sessions[session_id] = {"process": process, "dir": str(session_dir), "last_accessed": time.time()}

    start_wait = time.time()
    playlist_path = session_dir / 'playlist.m3u8'
    while not playlist_path.exists() and time.time() - start_wait < 15:
        time.sleep(0.5)

    return jsonify({"streamUrl": f"/api/stream/hls/{session_id}/playlist.m3u8", "offset": float(start_seconds)})

@app.route('/api/stream/hls/<session_id>/<filename>')
def serve_hls_file(session_id, filename):
    if session_id in active_hls_sessions:
        active_hls_sessions[session_id]['last_accessed'] = time.time()
    
    file_path = HLS_TEMP_DIR / session_id / filename
    if not file_path.exists():
        return "Dosya bulunamadı", 404
    
    # Mime type ayarı
    mimetype = 'application/vnd.apple.mpegurl' if filename.endswith('.m3u8') else 'video/MP2T'
    return send_file(str(file_path), mimetype=mimetype)


# GÜVENLİK DÜZELTMESİ: POST ve GET İSTEKLERİNİ GARANTİ ALTINA ALIR
@app.route('/api/stream/hls/<session_id>/stop', methods=['POST', 'GET'])
def stop_hls(session_id):
    if session_id in active_hls_sessions:
        session = active_hls_sessions.pop(session_id)
        try: session['process'].kill()
        except: pass
        try: shutil.rmtree(session['dir'], ignore_errors=True)
        except: pass
    return jsonify({"success": True})

@app.route('/api/stream/info')
def stream_info():
    file_path = urllib.parse.unquote(request.args.get('path', ''))
    if not file_path or not os.path.exists(file_path): return jsonify({"error": "Dosya bulunamadı"}), 404
    audio_streams, subtitle_streams, duration = get_media_info(file_path)
    return jsonify({"audioStreams": audio_streams, "subtitleStreams": subtitle_streams, "duration": duration})

# ALTYAZI DÜZELTMESİ: ALTYAZILAR ARTIK BLOKLAMADAN (STREAM OLARAK) AKAR, KAPATINCA ANINDA KESİLİR
@app.route('/api/stream/subtitle')
def stream_subtitle():
    file_path = urllib.parse.unquote(request.args.get('path', ''))
    track_frontend = int(request.args.get('track', '0'))
    if not file_path or not os.path.exists(file_path): return "Dosya bulunamadı", 404

    _, subtitle_streams, _ = get_media_info(file_path)
    physical_sub_idx = 0
    if track_frontend < len(subtitle_streams):
        physical_sub_idx = subtitle_streams[track_frontend]["physical_idx"]

    def generate():
        command = [FFMPEG_PATH, '-i', file_path, '-map', f'0:s:{physical_sub_idx}', '-f', 'webvtt', 'pipe:1']
        process = subprocess.Popen(command, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
        try:
            while True:
                chunk = process.stdout.read(8192)
                if not chunk:
                    break
                yield chunk
        finally:
            process.kill()

    return Response(generate(), mimetype='text/vtt', headers={'Access-Control-Allow-Origin': '*'})


# --- 10. SPA FALLBACK VE UYGULAMA BAŞLATMA ---

@app.route('/', defaults={'path': ''})
@app.route('/<path:path>')
def serve(path):
    dist_dir = os.path.join(app.root_path, 'dist')
    if path and os.path.exists(os.path.join(dist_dir, path)):
        return send_from_directory(dist_dir, path)
    return send_from_directory(dist_dir, 'index.html')

if __name__ == '__main__':
    bootstrap_background_services(run_startup_scans=True)

    print()
    print('🚀 StreamFlix Server (HLS Engine) çalışıyor!')
    print(f'📺 URL: http://0.0.0.0:{PORT}')
    print()

    app.run(host='0.0.0.0', port=PORT, threaded=True)
