# StreamFlix — Kurulum ve Kullanım

## 🚀 Başlatma

### 1. Bağımlılıkları Yükle
```bash
npm install
```

### 2. Frontend'i Build Al
```bash
npm run build
```

### 3. Sunucuyu Başlat
```bash
node server.js
```

### 4. Tarayıcıda Aç
- **Yerel:** http://localhost:3001
- **Ağ üzerinden:** http://[IP_ADRESİNİZ]:3001

## 📁 Klasör Yapısı
- `dist/` — Build edilmiş frontend
- `db.json` — Veritabanı (otomatik oluşturulur)
- `videos/` — Sunucuya yüklenecek video dosyaları (opsiyonel)
- `server.js` — Express backend

## 🌐 Uzaktan Erişim
Tüm cihazlar aynı sunucuya bağlandığı için veriler paylaşılır.
