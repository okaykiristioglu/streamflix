import os
import json
import time
import hashlib
import threading
import subprocess
import re
import urllib.parse
from pathlib import Path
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

VIDEOS_PATH.mkdir(parents=True, exist_ok=True)
db_lock = threading.Lock()

sse_clients = []
observer = Observer()
observer.start()
watched_folders_map = {}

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


# --- 2. VERİTABANI İŞLEMLERİ (JSON) ---

def read_db():
    with db_lock:
        if not DB_PATH.exists():
            default_db = {
                "movies": [], "watchlist": [], "liked": [], "tmdbApiKey": "", 
                "watchedFolders": [], "users": [], "watchHistory": [],
                "lastUpdated": time.strftime('%Y-%m-%dT%H:%M:%S.000Z', time.gmtime())
            }
            with open(DB_PATH, 'w', encoding='utf-8') as f:
                json.dump(default_db, f, indent=2)
            return default_db
        try:
            with open(DB_PATH, 'r', encoding='utf-8') as f:
                data = json.load(f)
                for key in ["users", "watchedFolders", "watchHistory", "movies", "watchlist", "liked"]:
                    if key not in data: data[key] = []
                if "tmdbApiKey" not in data: data["tmdbApiKey"] = ""
                return data
        except:
            return {"movies": [], "users": [], "watchHistory": [], "watchedFolders": [], "watchlist": [], "liked": []}

def write_db(data):
    with db_lock:
        try:
            data["lastUpdated"] = time.strftime('%Y-%m-%dT%H:%M:%S.000Z', time.gmtime())
            with open(DB_PATH, 'w', encoding='utf-8') as f:
                json.dump(data, f, indent=2)
            return True
        except Exception as e:
            print(f"DB yazma hatası: {e}")
            return False

def simple_hash(text):
    # Node.js'deki orijinal basit bitwise şifreleme ile birebir uyumlu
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
        print(f"Tarama hatası: {e}")
    return results

class FolderChangeHandler(FileSystemEventHandler):
    def __init__(self, folder_path):
        self.folder_path = folder_path
        self.debounce_timer = None

    def on_any_event(self, event):
        if event.is_directory or not is_video_file(event.src_path): return
        if self.debounce_timer: self.debounce_timer.cancel()
        def trigger_scan():
            files = scan_dir_recursive(self.folder_path, self.folder_path)
            broadcast_sse("folder-change", {"type": "scanned", "folder": self.folder_path, "fileCount": len(files)})
        self.debounce_timer = threading.Timer(2.0, trigger_scan)
        self.debounce_timer.start()

def start_watching_folder(folder_path):
    if folder_path in watched_folders_map or not os.path.exists(folder_path): return
    print(f"👁️ İzlemeye başlandı: {folder_path}")
    watch = observer.schedule(FolderChangeHandler(folder_path), folder_path, recursive=True)
    watched_folders_map[folder_path] = watch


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
        try: # VIP Tarihi geçtiyse yetkiyi al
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
    db = read_db()
    if "movies" in data: db["movies"] = data["movies"]
    if "userPreferences" in data:
        db["watchlist"] = data["userPreferences"].get("watchlist", [])
        db["liked"] = data["userPreferences"].get("liked", [])
    if "tmdbApiKey" in data: db["tmdbApiKey"] = data["tmdbApiKey"]
    if "watchedFolders" in data:
        db["watchedFolders"] = data["watchedFolders"]
        for f in data["watchedFolders"]:
            if f.get("active") and os.path.exists(f["path"]): start_watching_folder(f["path"])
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
    db = read_db()
    if request.method == 'GET':
        folders = []
        for f in db.get("watchedFolders", []):
            exists = os.path.exists(f.get("path", ""))
            folders.append({
                **f, "exists": exists, "watching": f["path"] in watched_folders_map,
                "fileCount": len(scan_dir_recursive(f["path"], f["path"])) if exists else 0
            })
        return jsonify(folders)
    
    folder_path = request.json.get("folderPath")
    if not folder_path or not os.path.exists(folder_path): return jsonify({"error": "Klasör bulunamadı"}), 404
    if any(f["path"] == folder_path for f in db.get("watchedFolders", [])): return jsonify({"error": "Zaten izleniyor"}), 409
    
    new_folder = {
        "id": int(time.time() * 1000), "path": folder_path, "name": request.json.get("name", Path(folder_path).name),
        "active": True, "addedAt": time.strftime('%Y-%m-%dT%H:%M:%S.000Z', time.gmtime())
    }
    db.setdefault("watchedFolders", []).append(new_folder)
    write_db(db)
    start_watching_folder(folder_path)
    return jsonify({**new_folder, "fileCount": len(scan_dir_recursive(folder_path, folder_path)), "exists": True, "watching": True})

@app.route('/api/watched-folders/<int:folder_id>', methods=['PUT', 'DELETE'])
def modify_watched_folder(folder_id):
    db = read_db()
    if request.method == 'DELETE':
        folder = next((f for f in db.get("watchedFolders", []) if f["id"] == folder_id), None)
        if folder and folder["path"] in watched_folders_map:
            watched_folders_map[folder["path"]].unschedule()
            del watched_folders_map[folder["path"]]
        db["watchedFolders"] = [f for f in db.get("watchedFolders", []) if f["id"] != folder_id]
        write_db(db)
        return jsonify({"success": True})
        
    for f in db.get("watchedFolders", []):
        if f["id"] == folder_id:
            f.update(request.json)
            if request.json.get("active") is False and f["path"] in watched_folders_map:
                watched_folders_map[f["path"]].unschedule()
                del watched_folders_map[f["path"]]
            elif request.json.get("active") is True and f["path"] not in watched_folders_map:
                start_watching_folder(f["path"])
            write_db(db)
            return jsonify({"success": True})
    return jsonify({"error": "Klasör bulunamadı"}), 404

@app.route('/api/watched-folders/<int:folder_id>/scan', methods=['POST'])
def scan_watched_folder(folder_id):
    db = read_db()
    folder = next((f for f in db.get("watchedFolders", []) if f["id"] == folder_id), None)
    if not folder or not os.path.exists(folder["path"]): return jsonify({"error": "Klasör bulunamadı"}), 404
    files = scan_dir_recursive(folder["path"], folder["path"])
    broadcast_sse("folder-scan", {"folderId": folder_id, "folder": folder["path"], "files": files})
    return jsonify({"success": True, "fileCount": len(files), "files": files})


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

@app.route('/api/watch-history', methods=['GET'])
def get_all_history():
    history = read_db().get("watchHistory", [])
    history.sort(key=lambda x: x["lastWatched"], reverse=True)
    return jsonify(history[:500])

@app.route('/api/watch-history/<int:user_id>/<int:movie_id>', methods=['DELETE'])
@app.route('/api/watch-history/<int:user_id>/<int:movie_id>/<int:episode_id>', methods=['DELETE'])
def delete_history(user_id, movie_id, episode_id=None):
    db = read_db()
    if episode_id:
        db["watchHistory"] = [h for h in db.get("watchHistory", []) if not (h["userId"] == user_id and h["movieId"] == movie_id and h["episodeId"] == episode_id)]
    else:
        db["watchHistory"] = [h for h in db.get("watchHistory", []) if not (h["userId"] == user_id and h["movieId"] == movie_id)]
    write_db(db)
    return jsonify({"success": True})

@app.route('/api/watch-progress/<int:user_id>/<int:movie_id>', methods=['GET'])
def get_progress(user_id, movie_id):
    episode_id = request.args.get('episodeId')
    db = read_db()
    key = f"{user_id}_{movie_id}_{episode_id}" if episode_id else f"{user_id}_{movie_id}"
    entry = next((h for h in db.get("watchHistory", []) if h["key"] == key), None)
    return jsonify(entry)


# --- 9. STREAM VE FFmpeg İŞLEMLERİ (VİDEO VE ALTYAZI) ---

def stream_file_range(file_path, req):
    file_size = os.path.getsize(file_path)
    range_header = req.headers.get('Range', None)
    ext = Path(file_path).suffix.lower()
    content_type = MIME_TYPES.get(ext, "video/mp4")

    if range_header:
        match = re.search(r'bytes=(\d+)-(\d*)', range_header)
        if not match: return send_file(file_path)
        start = int(match.group(1))
        end = int(match.group(2)) if match.group(2) else file_size - 1
        end = min(end, file_size - 1)
        chunk_size = (end - start) + 1

        def generate():
            with open(file_path, 'rb') as f:
                f.seek(start)
                remaining = chunk_size
                while remaining > 0:
                    data = f.read(min(1024 * 1024, remaining))
                    if not data: break
                    yield data
                    remaining -= len(data)

        return Response(generate(), status=206, mimetype=content_type, headers={
            'Content-Range': f'bytes {start}-{end}/{file_size}',
            'Accept-Ranges': 'bytes', 'Content-Length': str(chunk_size), 'Access-Control-Allow-Origin': '*'
        })
    return send_file(file_path)

@app.route('/api/stream')
def stream():
    file_path = urllib.parse.unquote(request.args.get('path', ''))
    transcode = request.args.get('transcode', 'true') != 'false'
    audio_track = int(request.args.get('audioTrack', '0'))
    seek_param = request.args.get('seek')

    if not file_path or not os.path.exists(file_path): return jsonify({"error": "Dosya bulunamadı"}), 404

    ext = Path(file_path).suffix.lower()
    if not transcode or ext == '.webm': return stream_file_range(file_path, request)

    start_seconds = float(seek_param) if seek_param else 0.0

    def generate_transcoded_stream():
        command = [FFMPEG_PATH, '-hide_banner', '-loglevel', 'error']
        if start_seconds > 0: command.extend(['-ss', str(start_seconds)])
        command.extend([
            '-i', file_path, '-map', '0:v:0', '-map', f'0:a:{audio_track}',
            '-c:v', 'copy', '-c:a', 'aac', '-ac', '2', '-ab', '192k',
            '-movflags', 'frag_keyframe+empty_moov+faststart', '-f', 'mp4', 'pipe:1'
        ])
        process = subprocess.Popen(command, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        try:
            while True:
                chunk = process.stdout.read(1024 * 1024)
                if not chunk: break
                yield chunk
        finally:
            process.kill()

    return Response(generate_transcoded_stream(), mimetype='video/mp4', headers={
        'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-cache',
        'X-Content-Type-Options': 'nosniff', 'Accept-Ranges': 'none'
    })

@app.route('/api/stream/info')
def stream_info():
    file_path = urllib.parse.unquote(request.args.get('path', ''))
    if not file_path or not os.path.exists(file_path): return jsonify({"error": "Dosya bulunamadı"}), 404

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
    a_idx, s_idx = 0, 0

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
                audio_streams.append({
                    "index": a_idx, "streamIndex": stream_id, "language": lang,
                    "title": f"Ses {a_idx+1} ({lang.upper()})", "codec": codec, "channels": channels
                })
                a_idx += 1
            elif stream_type == 'Subtitle':
                subtitle_streams.append({
                    "index": s_idx, "streamIndex": stream_id, "language": lang,
                    "title": f"Altyazı {s_idx+1} ({lang.upper()})", "codec": codec
                })
                s_idx += 1

    if not audio_streams:
        audio_streams.append({"index": 0, "streamIndex": 0, "language": "und", "title": "Varsayılan Ses", "codec": "unknown", "channels": 2})

    return jsonify({"audioStreams": audio_streams, "subtitleStreams": subtitle_streams, "duration": duration})

@app.route('/api/stream/subtitle')
def stream_subtitle():
    file_path = urllib.parse.unquote(request.args.get('path', ''))
    track_index = int(request.args.get('track', '0'))
    if not file_path or not os.path.exists(file_path): return "Dosya bulunamadı", 404

    def generate_vtt():
        command = [FFMPEG_PATH, '-i', file_path, '-map', f'0:s:{track_index}', '-f', 'webvtt', 'pipe:1']
        process = subprocess.Popen(command, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        try:
            while True:
                chunk = process.stdout.read(8192)
                if not chunk: break
                yield chunk
        finally:
            process.kill()

    return Response(generate_vtt(), mimetype='text/vtt', headers={
        'Access-Control-Allow-Origin': '*', 'Content-Type': 'text/vtt; charset=utf-8'
    })


# --- 10. SPA FALLBACK VE UYGULAMA BAŞLATMA ---

@app.route('/', defaults={'path': ''})
@app.route('/<path:path>')
def serve(path):
    dist_dir = os.path.join(app.root_path, 'dist')
    if path and os.path.exists(os.path.join(dist_dir, path)):
        return send_from_directory(dist_dir, path)
    return send_from_directory(dist_dir, 'index.html')

if __name__ == '__main__':
    init_admin_user()
    db = read_db()
    for folder in db.get("watchedFolders", []):
        if folder.get("active") and os.path.exists(folder.get("path")):
            start_watching_folder(folder.get("path"))

    print(f"\n🚀 StreamFlix Server (Python) çalışıyor!")
    print(f"📺 URL: http://0.0.0.0:{PORT}\n")
    
    app.run(host='0.0.0.0', port=PORT, threaded=True)
