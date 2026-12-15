# E-Katalog KWT Sejahtera — Dusun Cepaka

Satu server Node.js yang melayani **Web Desktop**, **Web Mobile**, dan **APK Android** secara terintegrasi dan tersinkron realtime (SSE). Mendukung penyimpanan lokal (`data/db.json`) maupun **PostgreSQL Cloud permanen** (`DATABASE_URL`) untuk server 24 jam.

## Deploy Cloud 24 Jam (Gratis — Tetap Online Meski Laptop Mati)

### 1. Push ke GitHub
Buat repositori baru di GitHub (mis. `kwt-sejahtera`), lalu jalankan di folder proyek ini:
```powershell
git remote add origin https://github.com/<USERNAME_ANDA>/kwt-sejahtera.git
git push -u origin main
```

### 2. Deploy 1-Klik di Render (Web + Database PostgreSQL Otomatis)
1. Masuk ke https://dashboard.render.com (login pakai GitHub).
2. Klik **New + → Blueprint** lalu pilih repositori `kwt-sejahtera`.
3. Render otomatis membaca `render.yaml` dan membuat **Web Service + Database PostgreSQL permanen**.
4. Tunggu ~1 menit hingga mendapat URL HTTPS permanen (mis. `https://kwt-sejahtera.onrender.com`).

### 3. Pastikan Aktif 24 Jam Penuh (Tanpa Tidur)
Daftar gratis di https://cron-job.org atau https://uptimerobot.com, lalu buat monitor HTTP ke:
```
https://kwt-sejahtera.onrender.com/health
```
dengan interval **setiap 5 menit** agar server Render Free selalu terjaga 24 jam.

### 4. Hubungkan APK Secara Permanen ke Server Cloud
Jalankan 1 perintah ini di PowerShell:
```powershell
.\set-server-url.ps1 https://kwt-sejahtera.onrender.com
```
File `KWT-Sejahtera.apk` otomatis diperbarui (~30 detik) agar langsung terhubung ke server 24 jam dari kuota seluler / Wi-Fi mana saja!

## Login Admin
- **Email**: `kwtsejahtera01@gmail.com` (atau username `kwtsejahtera01`)
- Masuk lewat jendela login yang sama dengan pelanggan; tampilan otomatis berubah menjadi panel admin.

## Menjalankan Lokal (Pengembangan)
```powershell
$env:PORT=3100; npm start
```
